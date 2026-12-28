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
  REFUNDED: "Refunded",
  RELEASED: "Closed"
};
export const pickupLabel = (status: string): string => PICKUPS[status] || "In progress";
