// Turns the codes the server stores into words a customer understands.
import type { ComexOrder } from "../types/comex";

export interface OrderView {
  status: string;
  way: string;
  steps: string[];
  /** How many of the steps are finished. */
  done: number;
}

const WAYS: Record<string, string> = {
  COUNTER_PICKUP: "Store pickup",
  DELIVERY: "Delivery",
  WALLET_MINT: "Gold savings",
  AUTO_SAVE_VAULT: "Auto-Save",
  BUYBACK_PAYOUT: "Sell back"
};

function stepsFor(order: Pick<ComexOrder, "order_type" | "fulfillment_mode">): string[] {
  if (order.order_type === "SELL_GOLD") return ["Received", "Checking", "Paid"];
  if (order.fulfillment_mode === "DELIVERY") return ["Received", "Preparing", "Sent", "Delivered"];
  if (order.fulfillment_mode === "COUNTER_PICKUP") return ["Received", "Preparing", "Collected"];
  return ["Received", "Processing", "Done"];
}

export function orderView(order: Pick<ComexOrder, "order_type" | "fulfillment_mode" | "status">): OrderView {
  const way = WAYS[order.fulfillment_mode] || "";
  const steps = stepsFor(order);
  switch (order.status) {
    case "AWAITING_PAYMENT_CHECK":
      return { status: order.order_type === "SELL_GOLD" ? "Checking your transfer" : "Checking your payment", way, steps, done: 0 };
    case "PENDING":
      return { status: "In progress", way, steps, done: 1 };
    case "SHIPPED":
      return { status: "On the way", way, steps, done: steps.length - 1 };
    case "COMPLETED":
      return { status: "Done", way, steps, done: steps.length };
    case "CANCELLED":
      return { status: "Cancelled", way, steps: [], done: 0 };
    default:
      return { status: "In progress", way, steps: [], done: 0 };
  }
}

const OFFERS: Record<string, string> = {
  OPEN: "Available",
  ESCROW_LOCKED: "Reserved",
  PAID_PENDING_RELEASE: "Payment sent",
  RELEASING: "Sending gold",
  COMPLETED: "Sold",
  CANCELLED: "Cancelled"
};
export const offerLabel = (status: string): string => OFFERS[status] || "In progress";

const PICKUPS: Record<string, string> = {
  PAID_ESCROW: "Awaiting pickup",
  PIN_VERIFIED: "Collected",
  DISPUTED_FROZEN: "Under review",
  REFUNDED: "Refund approved",
  RELEASED: "Closed"
};
export const pickupLabel = (status: string): string => PICKUPS[status] || "In progress";

const ROLES: Record<string, string> = {
  OWNER: "Owner",
  PLATFORM_ADMIN: "Admin",
  MANAGER: "Manager",
  ACCOUNTANT: "Accountant",
  STAFF: "Staff",
  VENDOR_OWNER: "Store owner",
  BRANCH_MANAGER: "Branch manager",
  COUNTER_STAFF: "Counter staff"
};
const words = (code: string): string => code.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

const ORDER_WORDS: Record<string, string> = {
  AWAITING_PAYMENT_CHECK: "Checking payment",
  PENDING: "In progress",
  SHIPPED: "On the way",
  COMPLETED: "Done",
  CANCELLED: "Cancelled"
};

const STOCK: Record<string, string> = {
  DRAFT: "Draft",
  WAITING_ISSUER: "Waiting for approval",
  IN_STOCK: "In stock",
  RESERVED_ESCROW: "Reserved",
  SOLD_PENDING_HANDOVER: "Sold, awaiting pickup",
  OUT_OF_STOCK: "Out of stock",
  REDEEMED: "Collected"
};

const TITLES: Record<string, string> = {
  LOYALTY_BONUS: "Gave a reward",
  CUSTOMER_UPDATED: "Updated a customer",
  ORDER_STATUS: "Updated an order",
  ORDER_HANDED_OVER: "Handed over an order",
  HANDOVER_PIN_VERIFIED: "Confirmed a pickup",
  PIN_FAILED: "Wrong pickup PIN",
  OFFER_RELEASED: "Released gold for an offer",
  OFFER_CANCELLED: "Cancelled an offer",
  DISPUTE_RESOLVED: "Settled a dispute",
  TEAM_SAVED: "Saved a team member",
  TEAM_REMOVED: "Removed a team member",
  TEAM_PAYMENT_RECORDED: "Recorded a team payment",
  STAFF_ASSIGNED: "Added store staff",
  STAFF_REMOVED: "Removed store staff",
  STORE_PAYOUT_RECORDED: "Recorded a store or refund payment",
  BAR_ADDED: "Added a gold bar",
  BARS_RESET: "Changed gold bar weights",
  ITEM_SAVED: "Saved a shop piece",
  ITEM_DELETED: "Removed a shop piece",
  VENDOR_APPLIED: "Store applied to join",
  BRANCH_PIN_UPDATED: "Moved a store on the map"
};

export interface ActivityView {
  title: string;
  detail: string;
  by: string;
  /** Worth a second look. */
  warn: boolean;
}

/** One line of the owner's activity log, in shop words. */
export function activityView(row: {
  action: string;
  actor_pi_username: string;
  actor_role: string;
  target_ref?: string | null;
  meta_json?: string | null;
  shop_name?: string | null;
}): ActivityView {
  let meta: Record<string, any> = {};
  try {
    meta = JSON.parse(row.meta_json || "{}") || {};
  } catch {}
  const action = row.action;
  const target = row.target_ref || "";
  const person = target ? "@" + target : "";
  let title = TITLES[action] || "Other team action";
  let parts: unknown[] = [];

  if (action.startsWith("VENDOR_STATUS_")) {
    title = "Changed a store's status";
    parts = [words(action.slice("VENDOR_STATUS_".length))];
  } else if (action.startsWith("PLAN_UPGRADED_")) {
    title = "Changed a store's plan";
    parts = [words(action.slice("PLAN_UPGRADED_".length))];
  } else if (action.startsWith("PRODUCT_ADDED_") || action.startsWith("STOCK_STATE_")) {
    title = action.startsWith("PRODUCT") ? "Added a store product" : "Updated store stock";
    parts = [target, STOCK[action.replace(/^(PRODUCT_ADDED_|STOCK_STATE_)/, "")]];
  } else if (action === "LOYALTY_BONUS") {
    parts = [person, meta.bonusCmx && `+${meta.bonusCmx} CMX`];
  } else if (action === "CUSTOMER_UPDATED") {
    parts = [person, meta.bonusCmx ? `+${meta.bonusCmx} CMX` : "", meta.newTier && `${words(String(meta.newTier))} level`];
  } else if (action === "ORDER_STATUS") {
    parts = [target, meta.to && `${ORDER_WORDS[meta.from] || "New"} → ${ORDER_WORDS[meta.to] || words(String(meta.to))}`];
  } else if (action === "TEAM_SAVED" || action === "TEAM_REMOVED") {
    parts = [person, ROLES[meta.role], Number(meta.salaryPi) > 0 && `${meta.salaryPi} π monthly`, Number(meta.sharePct) > 0 && `${meta.sharePct}% share`];
  } else if (action === "TEAM_PAYMENT_RECORDED") {
    parts = [person, meta.amountPi && `${meta.amountPi} π`, meta.note];
  } else if (action === "STAFF_ASSIGNED") {
    const [name, role] = target.split(":");
    parts = [name && "@" + name, ROLES[role]];
  } else if (action === "STAFF_REMOVED") {
    parts = [target && "@" + target];
  } else if (action === "BAR_ADDED") {
    parts = [meta.grams && `${meta.grams}g`, meta.refinery, meta.serial && `serial ${meta.serial}`];
  } else if (action === "DISPUTE_RESOLVED") {
    parts = [meta.verdict === "REFUND_BUYER" ? "Refund the buyer" : "Pay the store"];
  } else if (!["BARS_RESET", "BRANCH_PIN_UPDATED", "VENDOR_APPLIED"].includes(action)) {
    parts = [target];
  }

  if (row.shop_name) parts.unshift(row.shop_name);
  return {
    title,
    detail: parts.filter(Boolean).join(" · "),
    by: `@${row.actor_pi_username} (${ROLES[row.actor_role] || "Team"})`,
    warn: action === "PIN_FAILED"
  };
}

/** When something happened, in this phone's own date style and time zone. */
export function whenText(at: unknown, locale?: string, timeZone?: string): string {
  const date = new Date(String(at || ""));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone });
}
