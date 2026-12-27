// Test stand-in for @neondatabase/serverless: runs the real SQL on a local Postgres via psql.
const { execFileSync } = require("node:child_process");

const literal = (v) => {
  if (v === null || v === undefined) return "NULL";
  return "'" + String(v).replace(/'/g, "''") + "'";
};

const run = (query) =>
  execFileSync("psql", ["-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-d", process.env.TEST_PG_URL, "-c", query], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  });

exports.neon = () => async (strings, ...values) => {
  const query = strings.reduce((out, part, i) => out + part + (i < values.length ? literal(values[i]) : ""), "");
  const returnsRows = /^\s*SELECT/i.test(query) || /\bRETURNING\b/i.test(query);
  if (!returnsRows) {
    run(query);
    return [];
  }
  return JSON.parse(run(`WITH q AS (${query}) SELECT coalesce(json_agg(q), '[]') FROM q`) || "[]");
};

exports.run = run;
