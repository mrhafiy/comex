import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { recordAction } = createRequire(import.meta.url)("../api/_lib/audit.js");

test("a log that cannot be written never blocks the shop", async () => {
  const noTable = () => Promise.reject(new Error("relation does not exist"));
  const complain = console.error;
  console.error = () => {};
  try {
    await assert.doesNotReject(recordAction(noTable, { actor: "boss", role: "OWNER", action: "TEST" }));
  } finally {
    console.error = complain;
  }
});
