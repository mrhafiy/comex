import type { ComexOrder } from "../types/comex";
import { ui } from "./ui.svelte";
import { session, api } from "./session.svelte";
import { market } from "./market.svelte";

class OrderStore {
  constructor() {
    session.afterSignIn.push(() => this.loadOrders());
  }
  orders = $state<ComexOrder[]>([]);
  loading = $state(false);
  failed = $state(false);
  mySavedGrams = $derived(
    this.orders.filter((o) => o.order_type === "BUY_GOLD" && o.status !== "AWAITING_PAYMENT_CHECK" && o.status !== "CANCELLED").reduce((s, o) => s + Number(o.cmxgold_amount) * 0.01, 0)
  );
  async loadOrders() {
    if (!session.pioneer) return;
    this.loading = true;
    const r = await api.get("/api/orders");
    this.loading = false;
    this.failed = !r.ok;
    if (r.ok) { const d = await r.json(); this.orders = d.orders || []; if (d.profile) session.profile = d.profile; if (d.role && d.role !== "USER") session.userRole = d.role; }
  }
  async updateOrderStatus(id: number, status: string, meta?: { tracking_number?: string; bar_serial?: string; fulfillment_note?: string }) {
    const r = await api.patch("/api/orders", { id, status, ...(meta || {}) });
    const d = await r.json();
    await Promise.all([this.loadOrders(), market.loadVault()]);
    if (Number(d.vaultDeductedGrams) > 0) ui.notify(`Fulfilled! Deducted ${d.vaultDeductedGrams}g from Vault reserve.`);
    else if (r.ok) ui.notify("Order updated.");
    else ui.notify(d.error || "Something went wrong. Please try again.");
  }
}
export const orderStore = new OrderStore();
