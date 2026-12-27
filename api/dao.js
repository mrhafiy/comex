const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText } = require("./_auth");
const { rateLimit } = require("./_guard");

module.exports = async function handler(req, res) {
  if (!rateLimit(req, res, { key: req.method === "GET" ? "dao_read" : "dao_write", max: req.method === "GET" ? 60 : 25, windowMs: 60000 })) return;
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ proposals: [], myVotes: {} });
  const sql = neon(dbUrl);
  const ADMIN_USER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {
    await sql`CREATE TABLE IF NOT EXISTS dao_proposals (id SERIAL PRIMARY KEY, title TEXT NOT NULL, category TEXT DEFAULT 'PERK', options JSONB NOT NULL, status TEXT DEFAULT 'OPEN', created_at TIMESTAMPTZ DEFAULT NOW())`;
    await sql`CREATE TABLE IF NOT EXISTS dao_votes (id SERIAL PRIMARY KEY, proposal_id INT NOT NULL, pi_username TEXT NOT NULL, option_idx INT NOT NULL, weight_cmx NUMERIC(18,4) NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW(), UNIQUE(proposal_id, pi_username))`;

    const existing = await sql`SELECT COUNT(*)::int AS c FROM dao_proposals`;
    if ((existing[0]?.c || 0) === 0) {
      await sql`INSERT INTO dao_proposals (title, category, options) VALUES (${"Next Pop-Up Event Genesis Perk"}, ${"PERK"}, ${JSON.stringify(["2x CMX Loyalty Rebate", "Early 24h Drop Access", "Free Insured Courier"])}::jsonb)`;
      await sql`INSERT INTO dao_proposals (title, category, options) VALUES (${"Next Marketplace Feature Priority"}, ${"FEATURE"}, ${JSON.stringify(["P2P Price History Chart", "Auto-Save Target Alerts", "Vendor Custom Bundles"])}::jsonb)`;
    }

    if (req.method === "GET") {
      const user = String(req.headers["x-pi-user"] || "").trim().toLowerCase();
      const proposals = await sql`SELECT * FROM dao_proposals ORDER BY status DESC, id DESC LIMIT 10`;
      const votes = await sql`SELECT proposal_id, option_idx, SUM(weight_cmx)::float AS total_cmx, COUNT(*)::int AS voters FROM dao_votes GROUP BY proposal_id, option_idx`;
      const myRows = user ? await sql`SELECT proposal_id, option_idx, weight_cmx::float AS weight_cmx FROM dao_votes WHERE LOWER(pi_username) = ${user}` : [];
      const myVotes = Object.fromEntries(myRows.map((r) => [r.proposal_id, { option_idx: r.option_idx, weight_cmx: r.weight_cmx }]));
      return res.status(200).json({ proposals, votes, myVotes });
    }

    if (req.method === "POST") {
      const auth = await verifyPiUser(req);
      if (!auth.ok) return res.status(401).json({ error: auth.error || "Sign in required" });
      const user = auth.username.toLowerCase();
      const action = String(req.body?.action || "vote");

      if (action === "create" || action === "close") {
        if (user !== ADMIN_USER) return res.status(403).json({ error: "Operator admin only" });
        if (action === "close") {
          const pid = Number(req.body?.proposalId);
          await sql`UPDATE dao_proposals SET status = 'CLOSED' WHERE id = ${pid}`;
          return res.status(200).json({ status: "closed" });
        }
        const title = cleanText(req.body?.title, 120);
        const category = cleanText(req.body?.category || "PERK", 24).toUpperCase();
        const opts = Array.isArray(req.body?.options) ? req.body.options.map((o) => cleanText(o, 60)).filter(Boolean).slice(0, 4) : [];
        if (!title || opts.length < 2) return res.status(400).json({ error: "Title and at least 2 options required" });
        await sql`INSERT INTO dao_proposals (title, category, options) VALUES (${title}, ${category}, ${JSON.stringify(opts)}::jsonb)`;
        return res.status(200).json({ status: "created" });
      }

      const proposalId = Number(req.body?.proposalId);
      const optionIdx = Number(req.body?.optionIdx);
      const clientWeight = Math.max(0, Number(req.body?.weightCmx || 0));
      const pRows = await sql`SELECT status, options FROM dao_proposals WHERE id = ${proposalId}`;
      if (!pRows.length || pRows[0].status !== "OPEN") return res.status(400).json({ error: "Proposal closed" });
      if (!Number.isInteger(optionIdx) || optionIdx < 0 || optionIdx >= pRows[0].options.length) return res.status(400).json({ error: "Invalid option" });

      let dbWeight = 0;
      try {
        const oRows = await sql`SELECT COALESCE(SUM(cmxgold_amount), 0)::float AS s FROM orders WHERE LOWER(pi_username) = ${user} AND status IN ('PAID', 'COMPLETED', 'MINTED')`;
        dbWeight = Number(oRows[0]?.s || 0);
      } catch {}
      const weight = Math.max(dbWeight, clientWeight);
      if (weight <= 0) return res.status(400).json({ error: "Hold CMXGOLD to vote (1 CMX = 1 Vote)" });

      await sql`INSERT INTO dao_votes (proposal_id, pi_username, option_idx, weight_cmx, updated_at) VALUES (${proposalId}, ${user}, ${optionIdx}, ${weight}, NOW()) ON CONFLICT (proposal_id, pi_username) DO UPDATE SET option_idx = EXCLUDED.option_idx, weight_cmx = EXCLUDED.weight_cmx, updated_at = NOW()`;
      return res.status(200).json({ status: "voted", weight });
    }
    return res.status(405).end();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
