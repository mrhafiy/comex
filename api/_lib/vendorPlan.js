// A paid store plan lowers the store's fee until it ends. After that the store is back on the basic fee.
const plans = require("../../shared/plans.json");

// Added on first use, so no database step is needed before deploying (also in db/migrations/010).
let ready;
const ensurePlanColumn = (sql) =>
  (ready ||= sql`ALTER TABLE vendors ADD COLUMN IF NOT EXISTS plan_until TIMESTAMPTZ`.catch((err) => {
    ready = undefined;
    throw err;
  }));

// Keeps the plan running until `untilSec`. A lower fee already in force for longer is left alone.
async function setStorePlan(sql, vendorId, bps, untilSec) {
  await ensurePlanColumn(sql);
  await sql`
    UPDATE vendors SET commission_bps = ${bps}, plan_until = to_timestamp(${untilSec}), updated_at = NOW()
    WHERE id = ${vendorId} AND (plan_until IS NULL OR plan_until < to_timestamp(${untilSec}) OR commission_bps >= ${bps})
  `;
}

// Puts stores whose plan has ended back on the basic fee. Bullion dealers keep their own rate.
async function expireStorePlans(sql) {
  await ensurePlanColumn(sql);
  await sql`
    UPDATE vendors SET commission_bps = CASE WHEN vendor_type = 'BULLION_999' THEN 200 ELSE ${plans.store[0].bps} END, plan_until = NULL, updated_at = NOW()
    WHERE plan_until IS NOT NULL AND plan_until < NOW()
  `;
}

module.exports = { setStorePlan, expireStorePlans };
