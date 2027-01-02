const { P2P_TRANSITIONS, assertTransition } = require("../shared/state-machines");
const { neon } = require("@neondatabase/serverless");
const { walletHoldsPass } = require("./_lib/holder");
const { verifyPiUser, cleanText, depositNote } = require("./_lib/auth");
const { recordAction } = require("./_lib/audit");
const { canHoldGold } = require("./_lib/sendGold");
const { claimDeposit, releaseDeposit, holdsGold, findPiPayment } = require("./_lib/deposit");
const { rules } = require("./_lib/money");
const { rateLimit } = require("./_lib/guard");

// An offer's life: OPEN -> ESCROW_LOCKED -> PAID_PENDING_RELEASE -> RELEASING -> COMPLETED
// (or RELEASING -> CANCELLED, which returns the gold to the seller). Every step is one UPDATE
// that names the state it expects, so a step can never happen twice or out of order.

const isWallet = (w) => /^G[A-Z2-7]{55}$/.test(w);
const WENT_WRONG = "Something went wrong. Please try again.";
const MOVED_ON = "This offer has changed. Please refresh and try again.";
const NEEDS_HELP = "This trade needs our help. Please contact COMEX.";
const CANT_CHECK = "We couldn't check the payment. Please try again shortly.";

// Buyers pay sellers in Pi, wallet to wallet. COMEX holds only the gold. For these offers
// (currency "PI") the price_per_cmx_usd column holds π; older rows are bank offers in dollars.
const isPiOffer = (l) => l.currency === "PI";
const paymentDue = (l) => ({
  to: l.seller_wallet,
  amount: Number((Number(l.cmxgold_amount) * Number(l.price_per_cmx_usd)).toFixed(7)),
  // Tied to this offer and this buyer, so no other payment can be passed off as this one.
  note: depositNote(`pay:${l.listing_code}:${l.buyer_username}`)
});

async function sendGold(dest, amount, memo) {
  const StellarSdk = require("@stellar/stellar-sdk");
  const server = new StellarSdk.Horizon.Server("https://api.testnet." + "minepi" + ".com");
  const escrowKeypair = StellarSdk.Keypair.fromSecret(process.env.DIST_SECRET);
  const cmxGold = new StellarSdk.Asset("CMXGOLD", process.env.ISSUER_PUBLIC);
  const escrowAccount = await server.loadAccount(escrowKeypair.publicKey());
  const tx = new StellarSdk.TransactionBuilder(escrowAccount, { fee: StellarSdk.BASE_FEE, networkPassphrase: "Pi Testnet" })
    .addOperation(StellarSdk.Operation.payment({ destination: dest, asset: cmxGold, amount }))
    .addMemo(StellarSdk.Memo.text(memo))
    .setTimeout(30)
    .build();
  tx.sign(escrowKeypair);
  return (await server.submitTransaction(tx)).hash;
}

// Sends an offer's gold out once. The caller has already checked who is asking.
async function payOut(sql, res, item, { from, dest, amount, finalStatus }) {
  if (!isWallet(dest) || !process.env.ISSUER_PUBLIC || !process.env.DIST_SECRET || !(await holdsGold(sql, item))) {
    return res.status(409).json({ error: NEEDS_HELP });
  }
  assertTransition(P2P_TRANSITIONS, from, "RELEASING", "p2p");
  assertTransition(P2P_TRANSITIONS, "RELEASING", finalStatus, "p2p");
  const claimed = await sql`
    UPDATE p2p_listings SET status = 'RELEASING' WHERE id = ${item.id} AND status = ${from} RETURNING id
  `;
  if (!claimed.length) return res.status(409).json({ error: MOVED_ON });

  let releaseTxHash;
  try {
    releaseTxHash = await sendGold(dest, amount, item.listing_code);
  } catch (err) {
    console.error("p2p transfer failed", item.listing_code, err.response?.data?.extras?.result_codes || err);
    // Only a clear rejection is safe to retry. After a timeout the gold may have moved.
    if (err.response?.data?.extras?.result_codes) {
      await sql`UPDATE p2p_listings SET status = ${from} WHERE id = ${item.id} AND status = 'RELEASING'`;
      return res.status(500).json({ error: WENT_WRONG });
    }
    return res.status(500).json({ error: "We're checking this trade. Please contact COMEX." });
  }

  await sql`UPDATE p2p_listings SET status = ${finalStatus}, release_tx_hash = ${releaseTxHash} WHERE id = ${item.id}`;
  return res.status(200).json({ status: finalStatus, releaseTxHash });
}

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ listings: [] });
  const sql = neon(dbUrl);
  const ADMIN_USER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  const isAdmin = async (user) => {
    if (!user) return false;
    if (user === ADMIN_USER) return true;
    const rows = await sql`SELECT id FROM shop_staff WHERE LOWER(pi_username) = ${user} AND role = 'MANAGER'`;
    return rows.length > 0;
  };

  const reading = req.method === "GET";
  if (!rateLimit(req, res, { key: reading ? "p2p_read" : "p2p_write", max: reading ? 60 : 20, windowMs: 60000 })) return;

  // Genesis pass holders pay no COMEX fee. Judged by the wallet the gold was sent from.
  const holdsPass = async (wallet) => {
    try {
      return await walletHoldsPass(sql, wallet);
    } catch {
      return false;
    }
  };

  try {
    if (req.method === "GET") {
      const viewer = ((await verifyPiUser(req)) || "").toLowerCase();
      const admin = await isAdmin(viewer);
      const rows = await sql`
        SELECT id, listing_code, seller_username, seller_wallet, cmxgold_amount, price_per_cmx_usd, currency, payment_method, payment_details, buyer_username, payment_ref, status, created_at
        FROM p2p_listings
        WHERE status IN ('OPEN', 'ESCROW_LOCKED', 'PAID_PENDING_RELEASE', 'RELEASING')
        ORDER BY created_at DESC LIMIT 50
      `;
      const passes = new Set((await sql`SELECT wallet_pubkey FROM genesis_mints`.catch(() => [])).map((r) => r.wallet_pubkey));
      // Payment details are only for the two people in the trade (and admins).
      const listings = rows.map(({ seller_wallet, ...l }) => {
        const is = (n) => Boolean(viewer) && (n || "").toLowerCase() === viewer;
        const own = is(l.seller_username) || is(l.buyer_username) || admin ? l : { ...l, payment_details: "", payment_ref: "" };
        const seen = { ...own, no_fee: passes.has(seller_wallet) };
        const paying = isPiOffer(l) && is(l.buyer_username) && ["ESCROW_LOCKED", "PAID_PENDING_RELEASE"].includes(l.status);
        return paying ? { ...seen, pay: paymentDue({ ...l, seller_wallet }) } : seen;
      });
      const mine = viewer ? await sql`SELECT wallet_pubkey FROM pioneer_profiles WHERE LOWER(pi_username) = ${viewer}` : [];
      const fee_waived = Boolean(mine[0]?.wallet_pubkey) && (await holdsPass(mine[0].wallet_pubkey));
      return res.status(200).json({ listings, deposit_note: viewer ? depositNote(viewer) : "", fee_waived });
    }

    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Please sign in again." });
    const user = verifiedUser.toLowerCase();

    if (req.method === "POST") {
      const amt = Number(req.body?.cmxgold_amount);
      const ask = Number(Number(req.body?.price_per_cmx_pi).toFixed(4));
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000 || !(ask > 0 && ask <= 100000)) {
        return res.status(400).json({ error: "Please check the amount and price." });
      }
      const sellerWallet = cleanText(req.body?.seller_wallet, 64);
      if (!isWallet(sellerWallet)) return res.status(400).json({ error: "Please add your wallet address first." });

      const deposit = await claimDeposit(sql, { txHash: req.body?.deposit_tx_hash, amount: amt, wallet: sellerWallet, username: verifiedUser });
      if (!deposit.ok) return res.status(400).json({ error: deposit.error });

      const listing_code = "P2P-" + Math.floor(100000 + Math.random() * 900000);
      try {
        await sql`
          INSERT INTO p2p_listings (listing_code, seller_username, seller_wallet, cmxgold_amount, price_per_cmx_usd, currency, payment_method, payment_details, deposit_tx_hash)
          VALUES (
            ${listing_code},
            ${verifiedUser},
            ${sellerWallet},
            ${amt},
            ${ask},
            ${"PI"},
            ${"Pi"},
            ${""},
            ${deposit.hash}
          )
        `;
      } catch (err) {
        await releaseDeposit(sql, deposit.hash);
        throw err;
      }
      return res.status(200).json({ status: "listed", listing_code });
    }

    if (req.method !== "PATCH") return res.status(405).json({ error: WENT_WRONG });

    const id = Number(req.body?.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: WENT_WRONG });
    const rows = await sql`SELECT * FROM p2p_listings WHERE id = ${id}`;
    if (!rows.length) return res.status(404).json({ error: "This offer is no longer available." });
    const item = rows[0];
    const isSeller = item.seller_username.toLowerCase() === user;
    const action = req.body?.action;
    const isBuyer = item.buyer_username?.toLowerCase() === user;
    const buyersShare = async () => (Number(item.cmxgold_amount) * ((await holdsPass(item.seller_wallet)) ? 1 : 1 - rules.p2pFeeRate)).toFixed(7);
    // A reference if the buyer's payment is on the blockchain, null if not, undefined if unknown.
    const lookForPayment = () => findPiPayment(paymentDue(item)).catch((err) => console.error("p2p payment check", item.listing_code, err.message));

    if (action === "LOCK_BUY") {
      if (isSeller) return res.status(400).json({ error: "You can't buy your own offer." });
      const buyerWallet = cleanText(req.body?.buyer_wallet, 64);
      if (!isWallet(buyerWallet)) return res.status(400).json({ error: "Please add your wallet address first." });
      if (!(await holdsGold(sql, item))) return res.status(400).json({ error: "This offer is no longer available." });
      if (!isPiOffer(item)) return res.status(400).json({ error: "This offer uses bank transfer, which is no longer available." });
      // The buyer pays the seller directly, so make sure the gold can reach them before they do.
      const ready = await canHoldGold(buyerWallet);
      if (ready === null) return res.status(503).json({ error: "We can't check your wallet right now. Please try again." });
      if (!ready) return res.status(409).json({ error: "Your wallet can't hold gold yet. Set it up in your Vault, under My Details." });
      // One at a time, so nobody can tie up every offer without paying.
      const busy = await sql`SELECT 1 AS ok FROM p2p_listings WHERE LOWER(buyer_username) = ${user} AND status IN ('ESCROW_LOCKED', 'PAID_PENDING_RELEASE')`;
      if (busy.length) return res.status(409).json({ error: "Please finish your other purchase first." });
      const locked = await sql`
        UPDATE p2p_listings SET status = 'ESCROW_LOCKED', buyer_username = ${verifiedUser}, buyer_wallet = ${buyerWallet}
        WHERE id = ${id} AND status = 'OPEN' RETURNING id
      `;
      if (!locked.length) return res.status(409).json({ error: "Offer already taken" });
      return res.status(200).json({ status: "ESCROW_LOCKED" });
    }

    const waiting = ["ESCROW_LOCKED", "PAID_PENDING_RELEASE"].includes(item.status);

    if (action === "CHECK_PAYMENT") {
      if (!isBuyer && !isSeller) return res.status(403).json({ error: "Only the buyer or seller can do this." });
      if (!isPiOffer(item) || !waiting) return res.status(409).json({ error: MOVED_ON });
      const paymentRef = await lookForPayment();
      if (paymentRef === undefined) return res.status(503).json({ error: CANT_CHECK });
      if (!paymentRef) return res.status(409).json({ error: "We haven't seen the payment yet. Please check the amount and note." });
      await sql`UPDATE p2p_listings SET payment_ref = ${paymentRef} WHERE id = ${id}`;
      // If the wallet stopped being ready after reserving, say what to do; the payment stays on record.
      if ((await canHoldGold((item.buyer_wallet || "").trim())) === false) {
        return res.status(409).json({
          error: isBuyer
            ? "We found your payment. Set up your wallet in your Vault, under My Details, then tap Check Payment again."
            : "The payment arrived, but the buyer's wallet can't hold gold yet."
        });
      }
      return payOut(sql, res, item, { from: item.status, dest: (item.buyer_wallet || "").trim(), amount: await buyersShare(), finalStatus: "COMPLETED" });
    }

    // The buyer changes their mind before paying.
    if (action === "BACK_OUT") {
      if (!isBuyer) return res.status(403).json({ error: "Only the buyer can do this." });
      if (!isPiOffer(item) || item.status !== "ESCROW_LOCKED") return res.status(409).json({ error: MOVED_ON });
      const paymentRef = await lookForPayment();
      if (paymentRef === undefined) return res.status(503).json({ error: CANT_CHECK });
      if (paymentRef) return res.status(409).json({ error: "We found your payment. Tap Check Payment to get your gold." });
      const reopened = await sql`UPDATE p2p_listings SET status = 'OPEN', buyer_username = NULL, buyer_wallet = NULL WHERE id = ${id} AND status = 'ESCROW_LOCKED' RETURNING id`;
      if (!reopened.length) return res.status(409).json({ error: MOVED_ON });
      return res.status(200).json({ status: "OPEN" });
    }

    if (action === "MARK_PAID") {
      if (item.buyer_username?.toLowerCase() !== user) return res.status(403).json({ error: "Only the buyer can do this." });
      const paid = await sql`
        UPDATE p2p_listings SET status = 'PAID_PENDING_RELEASE', payment_ref = ${cleanText(req.body?.payment_ref, 80) || "PAID_VIA_APP"}
        WHERE id = ${id} AND status = 'ESCROW_LOCKED' RETURNING id
      `;
      if (!paid.length) return res.status(409).json({ error: MOVED_ON });
      return res.status(200).json({ status: "PAID_PENDING_RELEASE" });
    }

    if (action === "RELEASE") {
      if (!isSeller && !(await isAdmin(user))) return res.status(403).json({ error: "Only the seller can do this." });
      if (!["ESCROW_LOCKED", "PAID_PENDING_RELEASE"].includes(item.status)) return res.status(409).json({ error: MOVED_ON });
      // Someone else may release only after the buyer says they paid, and never to themselves.
      if (!isSeller && (item.status !== "PAID_PENDING_RELEASE" || item.buyer_username?.toLowerCase() === user)) {
        return res.status(403).json({ error: "Only the seller can do this." });
      }
      if (!isSeller) await recordAction(sql, { actor: user, role: "ADMIN", action: "OFFER_RELEASED", target: item.listing_code, detail: { from: item.status } });
      return payOut(sql, res, item, {
        from: item.status,
        dest: (item.buyer_wallet || "").trim(),
        amount: await buyersShare(),
        finalStatus: "COMPLETED"
      });
    }

    if (action === "CANCEL") {
      const admin = await isAdmin(user);
      if (!isSeller && !admin) return res.status(403).json({ error: "Only the seller can do this." });
      // Once a buyer is in, only an admin can cancel.
      const allowed = admin ? ["OPEN", "ESCROW_LOCKED", "PAID_PENDING_RELEASE"] : ["OPEN"];
      if (!allowed.includes(item.status)) return res.status(409).json({ error: MOVED_ON });
      // Never hand the gold back to a seller who has already been paid.
      if (isPiOffer(item) && waiting) {
        const paymentRef = await lookForPayment();
        if (paymentRef === undefined) return res.status(503).json({ error: CANT_CHECK });
        if (paymentRef) return res.status(409).json({ error: "The buyer has paid. Release the gold instead." });
      }
      if (!isSeller) await recordAction(sql, { actor: user, role: "ADMIN", action: "OFFER_CANCELLED", target: item.listing_code, detail: { from: item.status } });
      if (await holdsGold(sql, item)) {
        return payOut(sql, res, item, {
          from: item.status,
          dest: item.seller_wallet,
          amount: Number(item.cmxgold_amount).toFixed(7),
          finalStatus: "CANCELLED"
        });
      }
      // Older offers with no checked deposit have nothing to send back.
      const cancelled = await sql`UPDATE p2p_listings SET status = 'CANCELLED' WHERE id = ${id} AND status = ${item.status} RETURNING id`;
      if (!cancelled.length) return res.status(409).json({ error: MOVED_ON });
      return res.status(200).json({ status: "CANCELLED" });
    }

    return res.status(400).json({ error: WENT_WRONG });
  } catch (err) {
    console.error("p2p", err);
    return res.status(500).json({ error: WENT_WRONG });
  }
};
