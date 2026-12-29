const crypto = require("crypto");
const { neon } = require("@neondatabase/serverless");
const { verifyPiSession, cleanText, encryptPII } = require("./_auth");
const { recordAction } = require("./_audit");
const pi = require("./_pi");
const { claimPayment, releasePayment } = require("./_ledger");
const { rules } = require("./_money");
const { quote } = require("./_checkout");
const plans = require("../shared/plans.json");

const VALID_STOCK_STATES = new Set([
  "DRAFT",
  "WAITING_ISSUER",
  "IN_STOCK",
  "RESERVED_ESCROW",
  "SOLD_PENDING_HANDOVER",
  "OUT_OF_STOCK",
  "REDEEMED"
]);

const hashPin = (pin, salt) =>
  crypto.createHash("sha256").update(`${String(pin).trim()}:${String(salt)}`).digest("hex");

const UNCONFIRMED = "We couldn't confirm your payment. Please contact the store.";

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

      if (mode === "my_guild") {
        const guilds = await sql`
          SELECT v.*, vm.role AS my_role, vm.branch_id AS my_branch_id
          FROM vendors v
          JOIN vendor_members vm ON vm.vendor_id = v.id
          WHERE LOWER(vm.pi_username) = LOWER(${session.username}) AND vm.is_active = TRUE
        `;
        return res.status(200).json({ ok: true, isAdmin: isPlatformAdmin(session.username), guilds });
      }

      if (mode === "admin_queue") {
        if (!isPlatformAdmin(session.username)) return res.status(403).json({ error: "Admin only" });
        const pendingVendors = await sql`SELECT * FROM vendors WHERE status = 'PENDING' ORDER BY created_at ASC`;
        const waitingIssuer = await sql`SELECT * FROM catalog_items WHERE stock_state = 'WAITING_ISSUER' ORDER BY updated_at ASC`;
        const openDisputes = await sql`
          SELECT d.*, o.order_code, o.gross_pi, o.buyer_pi_username, o.packing_video_url, o.unboxing_video_url
          FROM order_disputes d JOIN vendor_escrow_orders o ON o.id = d.order_id
          WHERE d.resolution = 'OPEN_FROZEN' ORDER BY d.created_at ASC
        `;
        return res.status(200).json({ ok: true, pendingVendors, waitingIssuer, openDisputes });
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
        await sql`UPDATE vendors SET commission_bps = ${nextBps}, updated_at = NOW() WHERE id = ${vendorId}`;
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
        await sql`UPDATE vendors SET status = ${nextStatus}, verified_by = ${session.username}, updated_at = NOW() WHERE id = ${vendorId}`;
        await logAudit({ vendorId, actor: session.username, role: "PLATFORM_ADMIN", action: "VENDOR_STATUS_" + nextStatus });
        return res.status(200).json({ ok: true });
      }

      if (action === "invite_staff") {
        const vendorId = Number(body.vendor_id);
        const member = await getMembership(vendorId, session.username);
        if (!member || !["VENDOR_OWNER", "PLATFORM_ADMIN"].includes(member.role)) {
          return res.status(403).json({ error: "Only VENDOR_OWNER can manage staff" });
        }
        const staffUser = cleanText(body.pi_username, 50).replace(/^@/, "");
        const role = cleanText(body.role || "COUNTER_STAFF", 24);
        const branchId = body.branch_id ? Number(body.branch_id) : null;
        if (!staffUser || !["BRANCH_MANAGER", "COUNTER_STAFF"].includes(role)) {
          return res.status(400).json({ error: "Valid pi_username and role required" });
        }
        await sql`
          INSERT INTO vendor_members (vendor_id, branch_id, pi_username, role, is_active, invited_by)
          VALUES (${vendorId}, ${branchId}, ${staffUser}, ${role}, TRUE, ${session.username})
          ON CONFLICT (vendor_id, pi_username) DO UPDATE SET branch_id = EXCLUDED.branch_id, role = EXCLUDED.role, is_active = TRUE
        `;
        await logAudit({ vendorId, branchId, actor: session.username, role: member.role, action: "STAFF_ASSIGNED", target: `${staffUser}:${role}` });
        return res.status(200).json({ ok: true });
      }

      if (action === "set_stock_state") {
        const itemId = cleanText(body.item_id, 80);
        const nextState = cleanText(body.stock_state, 32);
        if (!VALID_STOCK_STATES.has(nextState)) return res.status(400).json({ error: "Invalid stock_state" });
        const items = await sql`SELECT * FROM catalog_items WHERE id = ${itemId}`;
        const item = items.at(0);
        if (!item) return res.status(404).json({ error: "Item not found" });

        const member = await getMembership(item.vendor_id, session.username);
        if (!member) return res.status(403).json({ error: "Not authorized for this vendor item" });
        if (member.role === "COUNTER_STAFF" && !["RESERVED_ESCROW", "SOLD_PENDING_HANDOVER"].includes(nextState)) {
          return res.status(403).json({ error: "Counter staff cannot alter catalog stock states directly" });
        }
        if (nextState === "IN_STOCK" && item.stock_state === "WAITING_ISSUER" && !isPlatformAdmin(session.username)) {
          return res.status(403).json({ error: "WAITING_ISSUER items require COMEX Issuer NFT approval first" });
        }

        const nftCode = isPlatformAdmin(session.username) && body.nft_asset_code
          ? cleanText(body.nft_asset_code, 32)
          : item.nft_asset_code;
        const barSerial = isPlatformAdmin(session.username) && body.vault_bar_serial
          ? cleanText(body.vault_bar_serial, 48)
          : item.vault_bar_serial;

        await sql`
          UPDATE catalog_items
          SET stock_state = ${nextState}, nft_asset_code = ${nftCode}, vault_bar_serial = ${barSerial},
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
          meta: { nftCode, barSerial }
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
        if (!member || !["VENDOR_OWNER", "BRANCH_MANAGER", "PLATFORM_ADMIN"].includes(member.role)) {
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
        const badge = body.request_nft ? "NFT PENDING" : cleanText(body.badge, 24) || "916 STORE";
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
        const itemId = cleanText(body.item_id, 80);
        const paymentId = body.payment_id;

        const found = await pi.getPayment(paymentId);
        if (!found.ok || !pi.isSettled(found.data, session.uid) || found.data.metadata?.item !== itemId) {
          return res.status(400).json({ error: UNCONFIRMED });
        }
        // /api/orders must already have checked that this payment covers the price.
        const checked = await sql`
          SELECT 1 AS ok FROM used_payments
          WHERE payment_id = ${paymentId} AND purpose = 'ORDER' AND verified = TRUE AND pi_username = ${session.username}
        `;
        if (!checked.length) return res.status(400).json({ error: UNCONFIRMED });

        const items = await sql`SELECT * FROM catalog_items WHERE id = ${itemId}`;
        const item = items.at(0);
        if (!item || !item.vendor_id) return res.status(404).json({ error: "Store product not found" });
        // Delivery only if its fee was part of the payment, whatever the request says.
        const mode = found.data.metadata.courier ? "DELIVERY" : "COUNTER_PICKUP";

        // The courier fee isn't the store's money, so it comes off before the store's share.
        // Without a Pi price the fee can't be worked out, so nothing is reserved yet.
        const paidFor = found.data.metadata?.courier ? await quote(sql, found.data.metadata, session.username) : null;
        if (paidFor?.paused) return res.status(503).json({ error: "Something went wrong. Please try again." });

        if (!(await claimPayment(sql, paymentId, "ESCROW", session.username))) {
          return res.status(409).json({ error: "This payment has already been used." });
        }
        // One statement, so two buyers cannot both reserve the same piece.
        const reserved = await sql`
          UPDATE catalog_items SET stock_state = 'SOLD_PENDING_HANDOVER', is_active = FALSE, updated_at = NOW()
          WHERE id = ${itemId} AND stock_state = 'IN_STOCK' RETURNING id
        `;
        if (!reserved.length) {
          await releasePayment(sql, paymentId, "ESCROW");
          return res.status(409).json({ error: "Sorry, this piece has just sold. Please contact the store." });
        }

        const vRows = await sql`SELECT commission_bps FROM vendors WHERE id = ${item.vendor_id}`;
        const bps = Number(vRows.at(0)?.commission_bps || 350);
        const grossPi = Number(Math.max(0, Number(found.data.amount) - (paidFor?.courierPi || 0)).toFixed(6));
        const feePi = Number(((grossPi * bps) / 10000).toFixed(6));
        const netPi = Number((grossPi - feePi).toFixed(6));
        const orderCode = "ESC-" + crypto.randomBytes(3).toString("hex").toUpperCase();
        const rawPin = String(crypto.randomInt(100000, 999999));
        const pinHash = hashPin(rawPin, orderCode);
        const txid = cleanText(found.data.transaction?.txid, 90);

        await sql`
          INSERT INTO vendor_escrow_orders (order_code, vendor_id, branch_id, item_id, buyer_pi_uid, buyer_pi_username, fulfillment_mode, gross_pi, platform_fee_pi, vendor_net_pi, payment_txid, handover_pin_hash, escrow_status)
          VALUES (${orderCode}, ${item.vendor_id}, ${item.branch_id}, ${itemId}, ${session.uid || ""}, ${session.username}, ${mode}, ${grossPi}, ${feePi}, ${netPi}, ${txid}, ${pinHash}, 'PAID_ESCROW')
        `;
        return res.status(200).json({ ok: true, order_code: orderCode, handover_pin: rawPin, vendor_net_pi: netPi, platform_fee_pi: feePi });
      }

      if (action === "resolve_dispute") {
        if (!isPlatformAdmin(session.username)) return res.status(403).json({ error: "Admin only" });
        const disputeId = Number(body.dispute_id);
        const verdict = cleanText(body.verdict || "RELEASE_VENDOR", 24);
        const dRows = await sql`SELECT * FROM order_disputes WHERE id = ${disputeId}`;
        const disp = dRows.at(0);
        if (!disp) return res.status(404).json({ error: "Dispute not found" });
        const nextEscrow = verdict === "REFUND_BUYER" ? "REFUNDED" : "RELEASED";
        const closed = await sql`UPDATE order_disputes SET resolution = ${verdict}, arbiter_username = ${session.username}, resolved_at = NOW() WHERE id = ${disputeId} AND resolution = 'OPEN_FROZEN' RETURNING id`;
        if (!closed.length) return res.status(409).json({ error: "This dispute is already closed." });
        await sql`UPDATE vendor_escrow_orders SET escrow_status = ${nextEscrow}, released_at = NOW() WHERE id = ${disp.order_id}`;
        await recordAction(sql, { actor: session.username, role: "PLATFORM_ADMIN", action: "DISPUTE_RESOLVED", target: String(disputeId), detail: { verdict } });
        return res.status(200).json({ ok: true, dispute_id: disputeId, resolution: verdict });
      }

      return res.status(400).json({ error: "Unknown POST action" });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (e) {
    console.error("vendors", e);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
