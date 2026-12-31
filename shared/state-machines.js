// Explicit state-transition tables for order and P2P escrow lifecycles.
// Keeps allowed transitions centralized so illegal jumps fail loudly instead of silently corrupting state.

const ORDER_TRANSITIONS = Object.freeze({
  PENDING: Object.freeze(["PAID_ESCROW", "AWAITING_PAYMENT_CHECK", "SHIPPED", "COMPLETED", "CANCELLED"]),
  PAID_ESCROW: Object.freeze(["AWAITING_PAYMENT_CHECK", "SHIPPED", "COMPLETED", "CANCELLED"]),
  AWAITING_PAYMENT_CHECK: Object.freeze(["PENDING", "CANCELLED"]),
  SHIPPED: Object.freeze(["COMPLETED", "CANCELLED"]),
  COMPLETED: Object.freeze([]),
  CANCELLED: Object.freeze([])
});

const P2P_TRANSITIONS = Object.freeze({
  OPEN: Object.freeze(["ESCROW_LOCKED", "RELEASING", "CANCELLED"]),
  ESCROW_LOCKED: Object.freeze(["PAID_PENDING_RELEASE", "RELEASING", "DISPUTED", "OPEN", "CANCELLED"]),
  PAID_PENDING_RELEASE: Object.freeze(["RELEASING", "DISPUTED", "ESCROW_LOCKED"]),
  RELEASING: Object.freeze(["COMPLETED", "RELEASED", "ESCROW_LOCKED", "PAID_PENDING_RELEASE", "DISPUTED", "CANCELLED"]),
  DISPUTED: Object.freeze(["RELEASING", "COMPLETED", "RELEASED", "OPEN", "CANCELLED"]),
  COMPLETED: Object.freeze([]),
  RELEASED: Object.freeze([]),
  CANCELLED: Object.freeze([])
});

function canTransition(machine, from, to) {
  if (!machine || typeof from !== "string" || typeof to !== "string") return false;
  const allowed = machine[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

function assertTransition(machine, from, to, label = "state") {
  if (!canTransition(machine, from, to)) {
    const err = new Error(`Invalid ${label} transition: ${String(from)} -> ${String(to)}`);
    err.code = "INVALID_TRANSITION";
    err.from = from;
    err.to = to;
    throw err;
  }
  return to;
}

module.exports = {
  ORDER_TRANSITIONS,
  P2P_TRANSITIONS,
  canTransition,
  assertTransition
};
