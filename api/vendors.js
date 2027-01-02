const crypto = require("crypto");
const { neon } = require("@neondatabase/serverless");
const { verifyPiSession, cleanText, encryptPII, decryptPII } = require("./_lib/auth");
const { recordAction } = require("./_lib/audit");
const pi = require("./_lib/pi");
const { claimPayment } = require("./_lib/ledger");
const { rules } = require("./_lib/money");
const { rateLimit } = require("./_lib/guard");
const { createStoreOrder, reissuePin, hashPin } = require("./_lib/storeOrder");
const plans = require("../shared/plans.json");
const { setStorePlan, expireStorePlans } = require("./_lib/vendorPlan");

const VALID_STOCK_STATES = new Set([
  "DRAFT",
  "WAITING_ISSUER",
  "IN_STOCK",
  "RESERVED_ESCROW",
  "SOLD_PENDING_HANDOVER",
  "OUT_OF_STOCK",
  "REDEEMED"
]);

const MANAGES = ["VENDOR_OWNER", "BRANCH_MANAGER", "PLATFORM_ADMIN"];
const OWNS = ["VENDOR_OWNER", "PLATFORM_ADMIN"];
// Money is settled by hand, so these stay listed until a payment reference is recorded.
const OWED_STATES = ["PIN_VERIFIED", "RELEASED", "REFUNDED"];

const isPlatformAdmin = (username) => {
  const mainAdmin = (process.env.ADMIN_PI_USERNAME || "mrhafiy").toLowerCase().trim();
  const extra = String(process.env.ADMIN_USERNAMES || "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const u = String(username || "").toLowerCase().trim();
  return Boolean(u) && (u === mainAdmin || extra.includes(u));
};

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();

  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(500).json({ error: "Something went wrong. Please try again." });
  const sql = neon(dbUrl);

  const logAudit = async ({ vendorId, branchId = null, actor, role, action, target = "", meta = {} }) => {
    await sql`
      INSERT INTO staff_audit_logs (vendor_id, branch_id, actor_pi_username, actor_role, action, target_ref, meta_json)
      VALUES (${vendorId}, ${branchId}, ${actor}, ${role}, ${action}, ${cleanText(target, 120)}, ${JSON.stringify(meta).slice(0, 1000)})
    `;
  };

  const getMembership = async (vendorId, username) => {
    if (isPlatformAdmin(username)) return { role: "PLATFORM_ADMIN", branch_id: null };
    const rows = await sql`
      SELECT role, branch_id FROM vendor_members
      WHERE vendor_id = ${vendorId} AND LOWER(pi_username) = LOWER(${username}) AND is_active = TRUE LIMIT 1
    `;
    return rows.at(0) || null;
  };

  try {
    if (req.method === "GET") {
      const mode = cleanText(req.query?.mode || "directory", 32);
      await expireStorePlans(sql);
      if (mode === "directory") {
        const vendors = await sql`
          SELECT v.id, v.slug, v.shop_name, v.vendor_type, v.owner_pi_username, v.commission_bps,
                 v.security_bond_cmx, v.status,
                 COALESCE(json_agg(json_build_object(
                   'id', b.id, 'branch_name', b.branch_name, 'address_label', b.address_label,
                   'lat', b.lat, 'lng', b.lng, 'counter_qr_token', b.counter_qr_token
                 )) FILTER (WHERE b.id IS NOT NULL), '[]') AS branches
          FROM vendors v
          LEFT JOIN vendor_branches b ON b.vendor_id = v.id AND b.is_active = TRUE
          WHERE v.status = 'VERIFIED'
          GROUP BY v.id ORDER BY v.id ASC
        `;
        return res.status(200).json({ ok: true, vendors });
      }

      const session = await verifyPiSession(req);
      if (!session) return res.status(401).json({ error: "Pi authentication required" });

      if (mode === "store") {
        const vendorId = Number(req.query?.vendor_id);
        const member = Number.isInteger(vendorId) && (await getMembership(vendorId, session.username));
        if (!member) return res.status(403).json({ error: "This store isn't yours." });
        const orders = await sql`
          SELECT o.id, o.order_code, o.escrow_status, o.fulfillment_mode, o.vendor_net_pi, o.buyer_pi_username,
                 COALESCE(o.a2u_payout_txid, '') <> '' AS paid_out, o.created_at, c.name AS item_name
          FROM vendor_escrow_orders o JOIN catalog_items c ON c.id = o.item_id
          WHERE o.vendor_id = ${vendorId}
          ORDER BY o.created_at DESC LIMIT 50
        `;
        const staff = MANAGES.includes(member.role)
          ? await sql`SELECT pi_username, role FROM vendor_members WHERE vendor_id = ${vendorId} AND is_active = TRUE ORDER BY id`
          : [];
        return res.status(200).json({ ok: true, my_role: member.role, orders, staff });
      }

      if (mode === "my_guild") {
        const guilds = await sql`
          SELECT v.*, vm.role AS my_role, vm.branch_id AS my_branch_id
          FROM vendors v
          JOIN vendor_members vm ON vm.vendor_id = v.id
          WHERE LOWER(vm.pi_username) = LOWER(${session.username}) AND vm.is_active = TRUE
        `;
        for (const g of guilds) { delete g.ssm_reg_encrypted; delete g.whatsapp_encrypted; }
        return res.status(200).json({ ok: true, isAdmin: isPlatformAdmin(session.username), guilds });
      }

      if (mode === "admin_queue") {
        if (!isPlatformAdmin(session.username)) return res.status(403).json({ error: "Admin only" });
        const applications = await sql`SELECT * FROM vendors WHERE status = 'PENDING' ORDER BY created_at ASC`;
        // Opened here only, so the owner can check who is applying.
        const pendingVendors = applications.map(({ ssm_reg_encrypted, whatsapp_encrypted, ...v }) => ({
          ...v, registration_no: decryptPII(ssm_reg_encrypted), contact: decryptPII(whatsapp_encrypted)
        }));
        const stores = await sql`SELECT id, shop_name, owner_pi_username, status FROM vendors WHERE status IN ('VERIFIED', 'SUSPENDED') ORDER BY shop_name`;
        const owed = await sql`
          SELECT o.id, o.order_code, o.escrow_status, o.gross_pi, o.vendor_net_pi, o.buyer_pi_username,
                 v.shop_name, v.payout_wallet, c.name AS item_name
          FROM vendor_escrow_orders o JOIN vendors v ON v.id = o.vendor_id JOIN catalog_items c ON c.id = o.item_id
          WHERE o.escrow_status IN ('PIN_VERIFIED', 'RELEASED', 'REFUNDED') AND COALESCE(o.a2u_payout_txid, '') = ''
          ORDER BY o.created_at ASC LIMIT 50
        `;
        const waitingIssuer = await sql`SELECT * FROM catalog_items WHERE stock_state = 'WAITING_ISSUER' ORDER BY updated_at ASC`;
        const openDisputes = await sql`
          SELECT d.id, d.reason_code, d.notes, o.order_code, o.gross_pi, o.buyer_pi_username, o.unboxing_video_url
          FROM order_disputes d JOIN vendor_escrow_orders o ON o.id = d.order_id
          WHERE d.resolution = 'OPEN_FROZEN' ORDER BY d.created_at ASC
        `;
        return res.status(200).json({ ok: true, pendingVendors, waitingIssuer, openDisputes, stores, owed });
      }

      if (mode === "my_orders") {
        const orders = await sql`
          SELECT o.id, o.order_code, o.gross_pi, o.escrow_status, o.created_at,
                 c.name AS item_name, v.shop_name AS vendor_name
          FROM vendor_escrow_orders o
          JOIN catalog_items c ON c.id = o.item_id
          JOIN vendors v ON v.id = o.vendor_id
          WHERE LOWER(o.buyer_pi_username) = LOWER(${session.username})
          ORDER BY o.created_at DESC LIMIT 25
        `;
        return res.status(200).json({ ok: true, orders });
      }

      return res.status(400).json({ error: "Unknown GET mode" });
    }
    if (req.method === "POST") {
      if (!rateLimit(req, res, { key: "vendors", max: 40, windowMs: 60000 })) return;
      const session = await verifyPiSession(req);
      if (!session) return res.status(401).json({ error: "Pi authentication required" });
      const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
      const action = cleanText(body.action, 40);

      if (action === "apply_vendor") {
        const shopName = cleanText(body.shop_name, 90);
        const vendorType = cleanText(body.vendor_type || "GOLDSMITH_916", 32);
        const payoutWallet = cleanText(body.payout_wallet, 64);
        const ssmReg = cleanText(body.ssm_reg, 60);
        const whatsapp = cleanText(body.whatsapp, 40);
        const branchAddr = cleanText(body.branch_address || "Flagship Counter", 140);
        if (!shopName || !/^G[A-Z2-7]{55}$/.test(payoutWallet)) {
          return res.status(400).json({ error: "Valid shop_name and 56-char Pi G-wallet required" });
        }
        const open = await sql`SELECT 1 AS ok FROM vendors WHERE LOWER(owner_pi_username) = LOWER(${session.username}) AND status = 'PENDING' LIMIT 1`;
        if (open.length) return res.status(409).json({ error: "We're still checking your last application." });
        const slug = shopName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") + "-" + crypto.randomBytes(2).toString("hex");
        // Lower fees are unlocked by paying for a plan (upgrade_plan), never by asking.
        const commissionBps = vendorType === "BULLION_999" ? 200 : plans.store[0].bps;

        const ins = await sql`
          INSERT INTO vendors (slug, shop_name, vendor_type, owner_pi_uid, owner_pi_username, payout_wallet, ssm_reg_encrypted, whatsapp_encrypted, commission_bps)
          VALUES (${slug}, ${shopName}, ${vendorType}, ${session.uid || ""}, ${session.username}, ${payoutWallet}, ${encryptPII(ssmReg)}, ${encryptPII(whatsapp)}, ${commissionBps})
          RETURNING id, slug, status
        `;
        const vendorRow = ins.at(0);
        await sql`
          INSERT INTO vendor_members (vendor_id, pi_uid, pi_username, role, invited_by)
          VALUES (${vendorRow.id}, ${session.uid || ""}, ${session.username}, 'VENDOR_OWNER', ${session.username})
        `;
        const qrToken = "CMX-QR-" + crypto.randomBytes(5).toString("hex").toUpperCase();
        const lat = Number.isFinite(Number(body.lat)) && body.lat !== "" ? Number(body.lat) : null;
        const lng = Number.isFinite(Number(body.lng)) && body.lng !== "" ? Number(body.lng) : null;
        await sql`
          INSERT INTO vendor_branches (vendor_id, branch_name, address_label, lat, lng, counter_qr_token)
          VALUES (${vendorRow.id}, 'Main Showroom', ${branchAddr}, ${lat}, ${lng}, ${qrToken})
        `;
        await logAudit({ vendorId: vendorRow.id, actor: session.username, role: "VENDOR_OWNER", action: "VENDOR_APPLIED", target: slug });
        return res.status(200).json({ ok: true, vendor: vendorRow, counterQrToken: qrToken });
      }

      if (action === "upgrade_plan") {
        const vendorId = Number(body.vendor_id);
        const planId = Number(body.plan_service_id);
        const plan = plans.store.find((p) => p.id === planId);
        if (!plan) return res.status(400).json({ error: "Please choose a plan." });
        const member = await getMembership(vendorId, session.username);
        if (!member || !["VENDOR_OWNER", "PLATFORM_ADMIN"].includes(member.role)) {
          return res.status(403).json({ error: "Only Store Owner can upgrade plan" });
        }
        const paymentId = body.payment_id;
        const found = await pi.getPayment(paymentId);
        const meta = found.data?.metadata;
        if (
          !found.ok || !pi.isSettled(found.data, session.uid) ||
          meta?.type !== "VENDOR_PLAN" || Number(meta.serviceId) !== planId || Number(meta.vendor_id) !== vendorId ||
          !pi.covers(found.data.amount, plan.pi, rules.settleTolerance)
        ) return res.status(400).json({ error: "We couldn't confirm your payment. Please contact us." });
        if (!(await claimPayment(sql, paymentId, "PLAN", session.username))) {
          return res.status(409).json({ error: "This payment has already been used." });
        }
        const nextBps = plan.bps;
        // One payment buys 30 days. Monthly plans that renew are handled in _lib/subs.js.
        await setStorePlan(sql, vendorId, nextBps, Math.floor(Date.now() / 1000) + 30 * 86400);
        await logAudit({ vendorId, actor: session.username, role: member.role, action: "PLAN_UPGRADED_" + planId, target: paymentId, meta: { nextBps } });
        return res.status(200).json({ ok: true, plan_service_id: planId, commission_bps: nextBps });
      }

      if (action === "update_branch_pin") {
        const vendorId = Number(body.vendor_id);
        const lat = Number(body.lat);
        const lng = Number(body.lng);
        const addr = cleanText(body.address_label, 140);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return res.status(400).json({ error: "Valid lat and lng coordinates required" });
        }
        const member = await getMembership(vendorId, session.username);
        if (!member || !["VENDOR_OWNER", "BRANCH_MANAGER", "PLATFORM_ADMIN"].includes(member.role)) {
          return res.status(403).json({ error: "Owner or Manager required" });
        }
        await sql`
          UPDATE vendor_branches
          SET lat = ${lat}, lng = ${lng}, address_label = COALESCE(NULLIF(${addr}, ''), address_label)
          WHERE vendor_id = ${vendorId}
        `;
        await logAudit({ vendorId, actor: session.username, role: member.role, action: "BRANCH_PIN_UPDATED", target: `${lat},${lng}` });
        return res.status(200).json({ ok: true, lat, lng });
      }

      if (action === "approve_vendor") {
        if (!isPlatformAdmin(session.username)) return res.status(403).json({ error: "Admin only" });
        const vendorId = Number(body.vendor_id);
        const nextStatus = cleanText(body.status || "VERIFIED", 20);
        if (!["VERIFIED", "REJECTED", "SUSPENDED"].includes(nextStatus)) return res.status(400).json({ error: "Please choose approve, reject or pause." });
        const changed = await sql`UPDATE vendors SET status = ${nextStatus}, verified_by = ${session.username}, updated_at = NOW() WHERE id = ${vendorId} RETURNING id`;
        if (!changed.length) return res.status(404).json({ error: "Store not found" });
        // A paused or rejected store's pieces come off sale with it.
        await sql`UPDATE catalog_items SET is_active = (${nextStatus} = 'VERIFIED' AND stock_state = 'IN_STOCK'), updated_at = NOW() WHERE vendor_id = ${vendorId}`;
        await logAudit({ vendorId, actor: session.username, role: "PLATFORM_ADMIN", action: "VENDOR_STATUS_" + nextStatus });
        return res.status(200).json({ ok: true });
      }

      if (action === "invite_staff" || action === "remove_staff") {
        const vendorId = Number(body.vendor_id);
        const member = await getMembership(vendorId, session.username);
        if (!member || !OWNS.includes(member.role)) {
          return res.status(403).json({ error: "Only the store owner can manage staff." });
        }
        const staffUser = cleanText(body.pi_username, 50).replace(/^@/, "");
        if (!staffUser) return res.status(400).json({ error: "Please enter their Pi username." });
        const rows = await sql`SELECT role FROM vendor_members WHERE vendor_id = ${vendorId} AND LOWER(pi_username) = LOWER(${staffUser})`;
        if (rows.some((r) => r.role === "VENDOR_OWNER")) return res.status(400).json({ error: "That's the store owner." });

        if (action === "remove_staff") {
          const gone = await sql`UPDATE vendor_members SET is_active = FALSE WHERE vendor_id = ${vendorId} AND LOWER(pi_username) = LOWER(${staffUser}) AND is_active = TRUE RETURNING id`;
          if (!gone.length) return res.status(404).json({ error: "They're not on your team." });
          await logAudit({ vendorId, actor: session.username, role: member.role, action: "STAFF_REMOVED", target: staffUser });
          return res.status(200).json({ ok: true });
        }

        const role = cleanText(body.role || "COUNTER_STAFF", 24);
        if (!["BRANCH_MANAGER", "COUNTER_STAFF"].includes(role)) return res.status(400).json({ error: "Please choose a role." });
        const branchId = body.branch_id ? Number(body.branch_id) : null;
        if (branchId !== null) {
          const branch = await sql`SELECT 1 AS ok FROM vendor_branches WHERE id = ${branchId} AND vendor_id = ${vendorId}`;
          if (!branch.length) return res.status(400).json({ error: "Please choose one of your branches." });
        }
        if (rows.length) {
          await sql`UPDATE vendor_members SET branch_id = ${branchId}, role = ${role}, is_active = TRUE WHERE vendor_id = ${vendorId} AND LOWER(pi_username) = LOWER(${staffUser})`;
        } else {
          await sql`
            INSERT INTO vendor_members (vendor_id, branch_id, pi_username, role, is_active, invited_by)
            VALUES (${vendorId}, ${branchId}, ${staffUser}, ${role}, TRUE, ${session.username})
            ON CONFLICT (vendor_id, pi_username) DO NOTHING
          `;
        }
        await logAudit({ vendorId, branchId, actor: session.username, role: member.role, action: "STAFF_ASSIGNED", target: `${staffUser}:${role}` });
        return res.status(200).json({ ok: true });
      }

      if (action === "set_stock_state") {
        const itemId = cleanText(body.item_id, 80);
        const nextState = cleanText(body.stock_state, 32);
        if (!VALID_STOCK_STATES.has(nextState)) return res.status(400).json({ error: "Invalid stock_state" });
        const [item] = await sql`SELECT * FROM catalog_items WHERE id = ${itemId}`;
        if (!item) return res.status(404).json({ error: "Item not found" });

        const member = await getMembership(item.vendor_id, session.username);
        if (!member || !MANAGES.includes(member.role)) return res.status(403).json({ error: "Manager or Owner required" });
        const admin = isPlatformAdmin(session.username);
        const awaitingCheck = item.stock_state === "WAITING_ISSUER";
        if (awaitingCheck && !admin) return res.status(403).json({ error: "COMEX is still checking this piece." });
        const sold = await sql`SELECT 1 AS ok FROM vendor_escrow_orders WHERE item_id = ${itemId} AND escrow_status IN ('PAID_ESCROW', 'DISPUTED_FROZEN') LIMIT 1`;
        if (sold.length) return res.status(409).json({ error: "This piece is sold and waiting for its buyer." });
        if (nextState === "IN_STOCK" && item.vendor_id) {
          const [vendor] = await sql`SELECT status FROM vendors WHERE id = ${item.vendor_id}`;
          if (vendor?.status !== "VERIFIED") return res.status(403).json({ error: "Store must be verified before listing products" });
        }

        const barSerial = admin && body.vault_bar_serial ? cleanText(body.vault_bar_serial, 48) : item.vault_bar_serial;
        const badge = awaitingCheck && nextState === "IN_STOCK" ? "COMEX APPROVED" : item.badge;
        await sql`
          UPDATE catalog_items
          SET stock_state = ${nextState}, badge = ${badge}, vault_bar_serial = ${barSerial},
              is_active = (${nextState} = 'IN_STOCK'), updated_at = NOW()
          WHERE id = ${itemId}
        `;
        await logAudit({
          vendorId: item.vendor_id || 0,
          branchId: item.branch_id,
          actor: session.username,
          role: member.role,
          action: "STOCK_STATE_" + nextState,
          target: itemId,
          meta: { barSerial }
        });
        return res.status(200).json({ ok: true, item_id: itemId, stock_state: nextState });
      }

      if (action === "verify_handover_pin") {
        const orderCode = cleanText(body.order_code, 40);
        const pin = cleanText(body.pin, 10);
        const ords = await sql`SELECT * FROM vendor_escrow_orders WHERE order_code = ${orderCode}`;
        const ord = ords.at(0);
        if (!ord) return res.status(404).json({ error: "Order not found" });
        if (ord.escrow_status === "DISPUTED_FROZEN") {
          return res.status(409).json({ error: "Order is frozen under active dispute arbitration" });
        }
        const member = await getMembership(ord.vendor_id, session.username);
        if (!member) return res.status(403).json({ error: "Unauthorized staff" });

        const wrong = await sql`
          SELECT COUNT(*)::int AS n FROM staff_audit_logs
          WHERE action = 'PIN_FAILED' AND target_ref = ${orderCode} AND created_at > NOW() - INTERVAL '24 hours'
        `;
        if (wrong[0].n >= 5) return res.status(429).json({ error: "Too many wrong PINs. Please contact COMEX." });
        if (hashPin(pin, ord.order_code) !== ord.handover_pin_hash) {
          await logAudit({ vendorId: ord.vendor_id, branchId: ord.branch_id, actor: session.username, role: member.role, action: "PIN_FAILED", target: orderCode });
          return res.status(400).json({ error: "Invalid 6-digit Handover PIN" });
        }
        const released = await sql`UPDATE vendor_escrow_orders SET escrow_status = 'PIN_VERIFIED', released_at = NOW() WHERE id = ${ord.id} AND escrow_status = 'PAID_ESCROW' RETURNING id`;
        if (!released.length) return res.status(409).json({ error: "This order is already closed." });
        await sql`UPDATE catalog_items SET stock_state = 'OUT_OF_STOCK', is_active = FALSE WHERE id = ${ord.item_id}`;
        await logAudit({ vendorId: ord.vendor_id, branchId: ord.branch_id, actor: session.username, role: member.role, action: "HANDOVER_PIN_VERIFIED", target: orderCode });
        return res.status(200).json({ ok: true, order_code: orderCode, escrow_status: "PIN_VERIFIED", vendor_net_pi: ord.vendor_net_pi });
      }

      if (action === "open_dispute") {
        const orderCode = cleanText(body.order_code, 40);
        const reasonCode = cleanText(body.reason_code || "WEIGHT_OR_SEAL_MISMATCH", 40);
        const evidenceUrl = cleanText(body.unboxing_video_url, 240);
        const notes = cleanText(body.notes, 500);
        const ords = await sql`SELECT * FROM vendor_escrow_orders WHERE order_code = ${orderCode}`;
        const ord = ords.at(0);
        if (!ord) return res.status(404).json({ error: "Order not found" });
        if (ord.buyer_pi_username.toLowerCase() !== session.username.toLowerCase()) {
          return res.status(403).json({ error: "Only the buyer can open a dispute on this order" });
        }
        if (ord.escrow_status !== "PAID_ESCROW") {
          return res.status(400).json({ error: "This order can no longer be disputed." });
        }
        const frozen = await sql`UPDATE vendor_escrow_orders SET escrow_status = 'DISPUTED_FROZEN', unboxing_video_url = ${evidenceUrl} WHERE id = ${ord.id} AND escrow_status = 'PAID_ESCROW' RETURNING id`;
        if (!frozen.length) return res.status(409).json({ error: "This order can no longer be disputed." });
        await sql`
          INSERT INTO order_disputes (order_id, opened_by_username, reason_code, buyer_evidence_url, notes)
          VALUES (${ord.id}, ${session.username}, ${reasonCode}, ${evidenceUrl}, ${notes})
        `;
        return res.status(200).json({ ok: true, order_code: orderCode, escrow_status: "DISPUTED_FROZEN" });
      }

      if (action === "add_product") {
        const vendorId = Number(body.vendor_id);
        const member = await getMembership(vendorId, session.username);
        if (!member || !MANAGES.includes(member.role)) {
          return res.status(403).json({ error: "Manager or Owner required to add products" });
        }
        const vRows = await sql`SELECT status FROM vendors WHERE id = ${vendorId}`;
        if (!vRows.at(0) || vRows.at(0).status !== "VERIFIED") {
          return res.status(403).json({ error: "Store must be verified before listing products" });
        }
        const id = "v" + vendorId + "_" + Date.now().toString(36);
        const name = cleanText(body.name, 80);
        if (!name) return res.status(400).json({ error: "Product name required" });
        const purity = ["999 (24K)", "750 (18K)"].includes(body.purity) ? body.purity : "916 (22K)";
        const category = body.category === "BULLION" ? "BULLION" : "JEWELLERY";
        const allowedStyles = ["WAFER", "INGOT", "CHARM", "RING", "BRACELET"];
        const style = allowedStyles.includes(body.style) ? body.style : "RING";
        const grams = Math.max(0.1, Number(body.grams) || 1);
        const cmx = Math.max(10, Math.round(grams * 100));
        const fee = Math.max(0, Number(body.fee) || 0);
        const stockState = body.request_nft ? "WAITING_ISSUER" : "IN_STOCK";
        const badge = body.request_nft ? "AWAITING CHECK" : cleanText(body.badge, 24) || "916 STORE";
        const desc = cleanText(body.description, 180);
        const barSerial = cleanText(body.vault_bar_serial, 48);

        await sql`
          INSERT INTO catalog_items (id, vendor_id, name, purity, category, style, cmx, grams, fee, badge, description, stock_state, vault_bar_serial, is_active, updated_at)
          VALUES (${id}, ${vendorId}, ${name}, ${purity}, ${category}, ${style}, ${cmx}, ${grams}, ${fee}, ${badge}, ${desc}, ${stockState}, ${barSerial}, ${stockState === "IN_STOCK"}, NOW())
        `;
        await logAudit({ vendorId, actor: session.username, role: member.role, action: "PRODUCT_ADDED_" + stockState, target: id });
        return res.status(200).json({ ok: true, id, stock_state: stockState });
      }

      if (action === "create_escrow_order") {
        const out = await createStoreOrder(sql, { paymentId: body.payment_id, itemId: cleanText(body.item_id, 80), session });
        return res.status(out.status).json(out.body);
      }

      if (action === "new_pin") {
        const orderCode = cleanText(body.order_code, 40);
        const [ord] = await sql`SELECT buyer_pi_username, escrow_status FROM vendor_escrow_orders WHERE order_code = ${orderCode}`;
        if (!ord || ord.buyer_pi_username.toLowerCase() !== session.username.toLowerCase()) return res.status(404).json({ error: "Order not found" });
        if (ord.escrow_status !== "PAID_ESCROW") return res.status(409).json({ error: "This order is already closed." });
        return res.status(200).json({ ok: true, order_code: orderCode, handover_pin: await reissuePin(sql, orderCode) });
      }

      if (action === "resolve_dispute") {
        if (!isPlatformAdmin(session.username)) return res.status(403).json({ error: "Admin only" });
        const disputeId = Number(body.dispute_id);
        const verdict = cleanText(body.verdict, 24);
        if (!["RELEASE_VENDOR", "REFUND_BUYER"].includes(verdict)) return res.status(400).json({ error: "Please choose who to pay." });
        const [disp] = await sql`SELECT * FROM order_disputes WHERE id = ${disputeId}`;
        if (!disp) return res.status(404).json({ error: "Dispute not found" });
        const nextEscrow = verdict === "REFUND_BUYER" ? "REFUNDED" : "RELEASED";
        const closed = await sql`UPDATE order_disputes SET resolution = ${verdict}, arbiter_username = ${session.username}, resolved_at = NOW() WHERE id = ${disputeId} AND resolution = 'OPEN_FROZEN' RETURNING id`;
        if (!closed.length) return res.status(409).json({ error: "This dispute is already closed." });
        const [ord] = await sql`UPDATE vendor_escrow_orders SET escrow_status = ${nextEscrow}, released_at = NOW() WHERE id = ${disp.order_id} RETURNING item_id`;
        // A refunded piece stays off sale until the store lists it again.
        if (ord) await sql`UPDATE catalog_items SET stock_state = ${verdict === "REFUND_BUYER" ? "DRAFT" : "OUT_OF_STOCK"}, is_active = FALSE WHERE id = ${ord.item_id}`;
        await recordAction(sql, { actor: session.username, role: "PLATFORM_ADMIN", action: "DISPUTE_RESOLVED", target: String(disputeId), detail: { verdict } });
        return res.status(200).json({ ok: true, dispute_id: disputeId, resolution: verdict });
      }

      if (action === "record_payout") {
        if (!isPlatformAdmin(session.username)) return res.status(403).json({ error: "Admin only" });
        const orderId = Number(body.order_id);
        const reference = cleanText(body.reference, 90);
        if (!Number.isInteger(orderId) || reference.length < 6) return res.status(400).json({ error: "Please paste the payment reference." });
        const [state] = await sql`SELECT escrow_status FROM vendor_escrow_orders WHERE id = ${orderId}`;
        if (!state || !OWED_STATES.includes(state.escrow_status)) return res.status(409).json({ error: "Nothing is owed on this order." });
        const saved = await sql`
          UPDATE vendor_escrow_orders SET a2u_payout_txid = ${reference}
          WHERE id = ${orderId} AND COALESCE(a2u_payout_txid, '') = '' RETURNING order_code
        `;
        if (!saved.length) return res.status(409).json({ error: "This payment is already recorded." });
        await recordAction(sql, { actor: session.username, role: "PLATFORM_ADMIN", action: "STORE_PAYOUT_RECORDED", target: saved[0].order_code, detail: { reference } });
        return res.status(200).json({ ok: true, order_code: saved[0].order_code });
      }

      return res.status(400).json({ error: "Unknown POST action" });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (e) {
    console.error("vendors", e);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
