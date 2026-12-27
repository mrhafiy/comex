const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText, verifyHorizonDeposit } = require("./_auth");
const { rateLimit } = require("./_guard");

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ listings: [] });
  const sql = neon(dbUrl);
  const ADMIN_USER = (process.env.ADMIN_PI_USERNAME).toLowerCase();

  if (!rateLimit(req, res, { key: req.method === "GET" ? "p2p_read" : "p2p_write", max: req.method === "GET" ? 60 : 20, windowMs: 60000 })) return;
  try {
    if (req.method === "GET") {
      const listings = await sql`
        SELECT id, listing_code, seller_username, cmxgold_amount, price_per_cmx_usd, currency, payment_method, payment_details, buyer_username, payment_ref, status, created_at
        FROM p2p_listings
        WHERE status IN ('OPEN', 'ESCROW_LOCKED', 'PAID_PENDING_RELEASE')
        ORDER BY created_at DESC LIMIT 50
      `;
      return res.status(200).json({ listings });
    }

    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Valid Pi session required" });

    if (req.method === "POST") {
      const country = (req.headers["x-vercel-ip-country"] || "INTL").toUpperCase();
      const amt = Number(req.body?.cmxgold_amount);
      const ask = Number(req.body?.price_per_cmx_usd);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000 || !Number.isFinite(ask) || ask <= 0) {
        return res.status(400).json({ error: "Invalid P2P offer numbers" });
      }

      const rawTx = cleanText(req.body?.deposit_tx_hash, 80) || "INSTANT_ESCROW";
      if (rawTx !== "INSTANT_ESCROW") {
        const dup = await sql`SELECT id FROM p2p_listings WHERE deposit_tx_hash = ${rawTx}`;
        if (dup.length > 0) return res.status(400).json({ error: "Deposit TxHash already used for another listing." });
      }

      const check = await verifyHorizonDeposit(rawTx, amt);
      if (!check.valid) return res.status(400).json({ error: check.error });

      const listing_code = "P2P-" + Math.floor(100000 + Math.random() * 900000);
      const ccyTag = `${country} • ${cleanText(req.body?.currency, 10) || "USD"}`;
      await sql`
        INSERT INTO p2p_listings (listing_code, seller_username, seller_wallet, cmxgold_amount, price_per_cmx_usd, currency, payment_method, payment_details, deposit_tx_hash)
        VALUES (
          ${listing_code},
          ${verifiedUser},
          ${cleanText(req.body?.seller_wallet, 64) || "PI_VERIFIED_WALLET"},
          ${amt},
          ${ask},
          ${ccyTag},
          ${cleanText(req.body?.payment_method, 50)},
          ${cleanText(req.body?.payment_details, 140)},
          ${check.hash}
        )
      `;
      return res.status(200).json({ status: "listed", listing_code, verification: check.mode });
    }

    if (req.method === "PATCH") {
      const id = Number(req.body?.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid listing ID" });

      const rows = await sql`SELECT * FROM p2p_listings WHERE id = ${id}`;
      if (!rows.length) return res.status(404).json({ error: "Listing not found" });
      const item = rows[0];
      const user = verifiedUser.toLowerCase();
      const action = req.body?.action;

      if (action === "LOCK_BUY") {
        if (item.status !== "OPEN") return res.status(400).json({ error: "Offer already taken" });
        if (item.seller_username.toLowerCase() === user) return res.status(400).json({ error: "Cannot buy your own offer" });
        await sql`
          UPDATE p2p_listings
          SET status = 'ESCROW_LOCKED', buyer_username = ${verifiedUser}, buyer_wallet = ${cleanText(req.body?.buyer_wallet, 64) || "PI_VERIFIED_WALLET"}
          WHERE id = ${id}
        `;
        return res.status(200).json({ status: "ESCROW_LOCKED" });
      }

      if (action === "MARK_PAID") {
        if (item.buyer_username?.toLowerCase() !== user) return res.status(403).json({ error: "Buyer only" });
        await sql`UPDATE p2p_listings SET status = 'PAID_PENDING_RELEASE', payment_ref = ${cleanText(req.body?.payment_ref, 80) || "PAID_VIA_APP"} WHERE id = ${id}`;
        return res.status(200).json({ status: "PAID_PENDING_RELEASE" });
      }

      if (action === "RELEASE") {
        const isSeller = item.seller_username.toLowerCase() === user;
        const mgrRows = await sql`SELECT id FROM shop_staff WHERE LOWER(pi_username) = ${user} AND role = 'MANAGER'`;
        const isAdmin = user === ADMIN_USER || mgrRows.length > 0;
        if (!isSeller && !isAdmin) return res.status(403).json({ error: "Seller or Admin only" });

        let releaseTxHash = "VERIFIED_ESCROW_RELEASE";
        const dest = (item.buyer_wallet || "").trim();
        const isValidG = dest.startsWith("G") && dest.length === 56;

        if (isValidG && process.env.ISSUER_PUBLIC && process.env.DIST_SECRET) {
          const StellarSdk = await import("@stellar/stellar-sdk");
          const RPC_URL = "https://api.testnet." + "minepi" + ".com";
          const server = new (await import("@stellar/stellar-sdk")).Horizon.Server(RPC_URL);
          const escrowKeypair = (await import("@stellar/stellar-sdk")).Keypair.fromSecret(process.env.DIST_SECRET);
          const cmxGold = new (await import("@stellar/stellar-sdk")).Asset("CMXGOLD", process.env.ISSUER_PUBLIC);
          let isGenesis = false;
          try {
            const gRows = await sql`SELECT id FROM orders WHERE LOWER(pi_username) = ${item.seller_username.toLowerCase()} AND (item_id ILIKE ${"%genesis%"} OR item_name ILIKE ${"%genesis%"}) LIMIT 1`;
            isGenesis = gRows.length > 0;
          } catch {}
          const feeFactor = isGenesis ? 1.0 : 0.99;
          const netAmount = (Number(item.cmxgold_amount) * feeFactor).toFixed(7);

          const escrowAccount = await server.loadAccount(escrowKeypair.publicKey());
          const tx = new (await import("@stellar/stellar-sdk")).TransactionBuilder(escrowAccount, {
            fee: StellarSdk.BASE_FEE,
            networkPassphrase: "Pi Testnet"
          })
            .addOperation((await import("@stellar/stellar-sdk")).Operation.payment({ destination: dest, asset: cmxGold, amount: netAmount }))
            .addMemo((await import("@stellar/stellar-sdk")).Memo.text(item.listing_code))
            .setTimeout(30)
            .build();

          tx.sign(escrowKeypair);
          const result = await server.submitTransaction(tx);
          releaseTxHash = result.hash;
        }

        await sql`UPDATE p2p_listings SET status = 'COMPLETED', release_tx_hash = ${releaseTxHash} WHERE id = ${id}`;
        return res.status(200).json({ status: "COMPLETED", releaseTxHash });
      }

      if (action === "CANCEL") {
        const isSeller = item.seller_username.toLowerCase() === user;
        const mgrRows = await sql`SELECT id FROM shop_staff WHERE LOWER(pi_username) = ${user} AND role = 'MANAGER'`;
        const isAdmin = user === ADMIN_USER || mgrRows.length > 0;
        if (!isSeller && !isAdmin) return res.status(403).json({ error: "Seller or Admin only" });
        await sql`UPDATE p2p_listings SET status = 'CANCELLED' WHERE id = ${id}`;
        return res.status(200).json({ status: "CANCELLED" });
      }
    }
  } catch (err) {
    const horizonErr = err.response?.data?.extras?.result_codes;
    return res.status(500).json({ error: horizonErr ? JSON.stringify(horizonErr) : err.message });
  }
};
