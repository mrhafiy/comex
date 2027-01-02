// Customers read words, never the codes the server stores.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { orderView, offerLabel, pickupLabel, activityView, whenText } from "../src/lib/labels.ts";
import { HELP, helpTopics, helpForScreen } from "../src/lib/help.ts";
import { TOURS } from "../src/lib/tours.ts";
import { placeSpot } from "../src/lib/tourDriver.ts";

const code = /_|[A-Z]{3,}/;
const ORDER_STATUSES = ["AWAITING_PAYMENT_CHECK", "PENDING", "SHIPPED", "COMPLETED", "CANCELLED"];
const WAYS = ["COUNTER_PICKUP", "DELIVERY", "WALLET_MINT", "AUTO_SAVE_VAULT", "BUYBACK_PAYOUT"];

test("every order reads in plain words", () => {
  for (const status of ORDER_STATUSES)
    for (const fulfillment_mode of WAYS)
      for (const order_type of ["BUY_GOLD", "SELL_GOLD", "PHYSICAL_CLAIM"]) {
        const view = orderView({ status, fulfillment_mode, order_type });
        for (const text of [view.status, view.way, ...view.steps]) assert.doesNotMatch(text, code, `${status} ${fulfillment_mode}`);
        assert.ok(view.way, fulfillment_mode);
        assert.ok(view.done <= view.steps.length);
      }
});

test("order progress moves forward and finishes only when done", () => {
  const done = (status) => orderView({ status, fulfillment_mode: "DELIVERY", order_type: "PHYSICAL_CLAIM" }).done;
  assert.deepEqual(["AWAITING_PAYMENT_CHECK", "PENDING", "SHIPPED", "COMPLETED"].map(done), [0, 1, 3, 4]);
});

test("offers and store pickups read in plain words", () => {
  for (const s of ["OPEN", "ESCROW_LOCKED", "PAID_PENDING_RELEASE", "RELEASING", "COMPLETED", "CANCELLED"]) assert.doesNotMatch(offerLabel(s), code, s);
  for (const s of ["PAID_ESCROW", "PIN_VERIFIED", "DISPUTED_FROZEN", "REFUNDED", "RELEASED"]) assert.doesNotMatch(pickupLabel(s), code, s);
});

test("customer screens do not print the raw codes", () => {
  for (const screen of ["VaultTab", "P2PTab", "VendorTab"]) {
    const markup = readFileSync(new URL(`../src/components/${screen}.svelte`, import.meta.url), "utf8");
    assert.doesNotMatch(markup, />[^<>]*\{(?!view\.)\w+\.(status|escrow_status|fulfillment_mode)\}/, screen);
  }
});

test("every team action has a plain title in the activity log", () => {
  const api = new URL("../api/", import.meta.url);
  const source = readdirSync(api, { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => readFileSync(new URL(f, api), "utf8")).join("\n");
  const actions = [...source.matchAll(/action: "([A-Z_]+)"( \+)?/g)].map(([, code, more]) => (more ? code + "IN_STOCK" : code));
  assert.ok(actions.length > 15);
  for (const action of actions) {
    const view = activityView({ action, actor_pi_username: "boss", actor_role: "OWNER", target_ref: "x", meta_json: "not json" });
    assert.notEqual(view.title, "Other team action", action);
    assert.doesNotMatch(view.title + view.by, /_|ESCROW/, action);
  }
});

test("an order's date and time follow the visitor's own place", () => {
  const at = "2026-12-29T23:30:00.000Z";
  assert.match(whenText(at, "en-US", "America/New_York"), /Dec 29, 2026.*6:30/);
  assert.match(whenText(at, "en-GB", "Asia/Tokyo"), /30 Dec 2026.*8:30/);
  assert.equal(whenText(undefined), "");
  assert.equal(whenText("not a date"), "");
});

test("the help guides cover each screen in shop words, and the team guide is for the team", () => {
  for (const screen of ["buy", "shop", "p2p", "vault", "desk"]) assert.equal(helpForScreen(screen), screen);
  assert.ok(!helpTopics(false).some((t) => t.id === "desk"));
  assert.ok(helpTopics(true).some((t) => t.id === "desk"));
  const words = HELP.flatMap((t) => [t.label, t.title, ...t.faqs.flatMap((f) => [f.q, ...f.a])]).join(" ");
  assert.doesNotMatch(words, /\b(mint|burn|escrow|blockchain|on-chain|smart contract|ledger|transaction|authenticate|execute|payload|sync)\w*|_|undefined|NaN/i);
});

test("every picture guide step points at a real button, and the guide never taps one that pays", () => {
  const root = new URL("../src/", import.meta.url);
  const markup = readdirSync(root, { recursive: true })
    .filter((f) => f.endsWith(".svelte"))
    .map((f) => readFileSync(new URL(f, root), "utf8"))
    .join("\n");
  const marked = (name) => markup.includes(`data-tour="${name}"`) || (name.startsWith("nav-") && markup.includes('data-tour={"nav-" + item.id}'));
  // Only buttons that switch a view or open a window to look at.
  const harmless = ["buy-go", "shop-boutique", "shop-select", "shop-vendors", "desk-tab-orders", "desk-tab-catalog"];
  for (const id of ["welcome", ...HELP.map((t) => t.id)]) assert.ok(TOURS[id]?.length, `${id} has a guide`);
  // The dots are keyed by title, so two steps in one guide can't share one.
  for (const [id, steps] of Object.entries(TOURS)) assert.equal(new Set(steps.map((s) => s.title)).size, steps.length, id);
  for (const step of Object.values(TOURS).flat()) {
    for (const name of [...step.find, ...(step.open ?? [])]) assert.ok(marked(name), `${name} is on a screen`);
    for (const name of step.open ?? []) assert.ok(harmless.includes(name), `${name} is safe to tap`);
    assert.doesNotMatch(`${step.title} ${step.text}`, /\b(mint|burn|escrow|blockchain|on-chain|smart contract|ledger|transaction|authenticate|execute|payload|sync)\w*|_|undefined|NaN/i);
  }
});

test("the guide's light, arrow and card stay on the screen and apart", () => {
  const [vw, vh, card] = [360, 700, 180];
  for (const [top, height] of [[10, 40], [320, 60], [600, 70], [4, 900]]) {
    const spot = placeSpot({ top, left: 20, width: 320, height }, vw, vh, card);
    assert.ok(spot.top >= 0 && spot.top + spot.height <= vh && spot.left + spot.width <= vw);
    assert.equal(spot.cardOnTop, top === 600);
    if (spot.arrow) {
      const free = spot.cardOnTop ? spot.arrow.top >= card + 28 : spot.arrow.top + 32 <= vh - card - 28;
      assert.ok(free, "arrow is clear of the card");
    }
  }
});

