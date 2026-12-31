// Catalogue, partner stores and boutique checkout.
import type { FulfillMode, CatalogItem } from "../types/comex";
import { shopCharge, courierUsd, COURIERS, holderFee, HOLDERS_ONLY } from "../lib/money";
import { CATALOG } from "../lib/comexCatalog";
import { mergeCatalog } from "../lib/catalogMerge";
import { ui } from "./ui.svelte";
import { session, api } from "./session.svelte";
import { market } from "./market.svelte";
import { orderStore } from "./orders.svelte";
import { requestPiPayment, PAID_NOT_SAVED, PRICE_MOVED } from "./pay";

class ShopStore {
  selectedPiece = $state<CatalogItem>(CATALOG[0]);
  pieceQty = $state(1);
  shopPayMode = $state<"REDEEM_CMX" | "DIRECT_ORDER">("REDEEM_CMX");
  useLoyaltyDiscount = $state(false);
  piecePhotos = $state<Record<string, string>>({});
  dbCatalog = $state<CatalogItem[]>([]);
  verifiedVendors = $state<any[]>([]);
  selectedAutoSaveVendor = $state<string>("");
  fulfillMode = $state<FulfillMode>("COUNTER_PICKUP");
  courierId = $state(COURIERS[0]?.id ?? "");
  redeemRef = $state("");
  get mergedCatalog(): CatalogItem[] {
    return mergeCatalog(CATALOG, this.dbCatalog as any[], this.piecePhotos);
  }
  async loadCatalog() {
    try {
      const r = await api.get("/api/catalog");
      if (r.ok) { const d = await r.json(); this.dbCatalog = d.items || []; }
    } catch {}
  }
  async loadVendors() {
    try {
      const r = await api.get("/api/vendors?mode=directory");
      if (r.ok) { const d = await r.json(); this.verifiedVendors = d.vendors || []; }
    } catch {}
  }
  async saveCatalogItem(payload: Record<string, unknown>) {
    const r = await api.post("/api/catalog", payload);
    if (r.ok) {
      await this.loadCatalog();
      ui.notify("Catalogue item saved!");
      return true;
    }
    const d = await r.json();
    ui.notify(d.error || "Failed to save item");
    return false;
  }
  async deleteCatalogItem(id: string) {
    const r = await api.del("/api/catalog", { id });
    if (r.ok) { await this.loadCatalog(); ui.notify("Removed custom item."); }
  }
  // Workmanship after the pass discount, which covers COMEX's own pieces (the server checks the same).
  get pieceFee() {
    return holderFee(this.selectedPiece.fee, session.holder && !(this.selectedPiece as any).vendor_id);
  }
  get passOnly() {
    return this.selectedPiece.badge === HOLDERS_ONLY && !session.holder;
  }
  async handleShopCheckout() {
    if (!session.pioneer) await session.handleLogin();
    if (!session.pioneer) return;
    if (this.passOnly) return ui.notify("This piece is for Genesis pass holders only.");
    if (this.fulfillMode === "DELIVERY" && (!session.custName || !session.custPhone || !session.custAddr)) return ui.notify("Enter Name, Phone, and Delivery Address.");
    const courier = this.fulfillMode === "DELIVERY" ? COURIERS.find((c) => c.id === this.courierId) : undefined;
    if (this.fulfillMode === "DELIVERY" && !courier) return ui.notify("Please choose a courier.");
    const totalCmx = this.selectedPiece.cmx * this.pieceQty;
    const redeeming = this.shopPayMode === "REDEEM_CMX";
    const sentRef = this.redeemRef.trim();
    if (redeeming && (!session.wallet.trim() || !sentRef)) return ui.notify("Send your gold to the COMEX vault first, then add the transfer reference.");
    if (market.checkingPrice) return;
    if (!(await market.priceStillHolds())) return ui.notify(PRICE_MOVED);
    const { chargeUsd, redeemCmx } = shopCharge({
      mode: this.shopPayMode,
      cmx: this.selectedPiece.cmx,
      fee: this.pieceFee,
      qty: this.pieceQty,
      unit: market.unitUsd,
      loyaltyCmx: this.useLoyaltyDiscount ? Number(session.profile?.loyalty_cmx || 0) : 0
    });
    const deliveryUsd = courier ? courierUsd(courier, { cmx: this.selectedPiece.cmx, fee: this.selectedPiece.fee, qty: this.pieceQty, unit: market.unitUsd }) : 0;
    let txRef = "";
    let paymentId = "";
    try {
      const paid = await requestPiPayment(
        Number((chargeUsd + deliveryUsd).toFixed(2)),
        `COMEX ${this.pieceQty}x ${this.selectedPiece.name} (${this.shopPayMode === "REDEEM_CMX" ? "Workmanship" : "Direct"})`,
        { type: this.shopPayMode, item: this.selectedPiece.id, qty: this.pieceQty, redeem_cmx: redeemCmx, pioneer: session.pioneer, courier: courier?.id, ...(redeeming ? { deposit: sentRef, wallet: session.wallet.trim() } : {}) }
      );
      txRef = paid.ref;
      paymentId = paid.paymentId;
    } catch (e) {
      return ui.notify((e as Error).message || "Payment not completed.");
    }
    const res = await api.post("/api/orders", {
        pi_username: session.pioneer,
        wallet_address: session.wallet.trim() || "PI_VERIFIED_WALLET",
        order_type: this.shopPayMode === "REDEEM_CMX" ? "PHYSICAL_CLAIM" : "BUY_GOLD",
        cmxgold_amount: totalCmx,
        item_label: `${this.pieceQty} x ${this.selectedPiece.name} (${this.shopPayMode === "REDEEM_CMX" ? "Redeem" : "Shop"})`,
        fulfillment_mode: this.fulfillMode,
        recipient_name: session.custName,
        recipient_phone: session.custPhone,
        delivery_address: session.custAddr,
        tx_hash: txRef,
        payment_id: paymentId,
        deposit_tx_hash: redeeming ? sentRef : undefined
      });
    const data = await res.json();
    if (paymentId && !data.order_code && (res.status === 0 || res.status >= 500)) {
      await orderStore.loadOrders();
      return ui.notify(PAID_NOT_SAVED);
    }
    if (data.order_code) this.redeemRef = "";
    let pinText = "";
    const selVendorId = (this.selectedPiece as any)?.vendor_id;
    // The server reserves a partner-store piece along with the order.
    if (data.store_order?.handover_pin) {
      const { order_code, handover_pin } = data.store_order;
      pinText = ` • Pickup PIN: ${handover_pin} (${order_code})`;
      try {
        const prev = JSON.parse(localStorage.getItem("cmx_escrow_pins") || "[]");
        prev.unshift({ order_code, handover_pin, item_name: this.selectedPiece.name });
        localStorage.setItem("cmx_escrow_pins", JSON.stringify(prev.slice(0, 20)));
      } catch {}
    } else if (data.store_error) {
      pinText = ` • ${data.store_error}`;
    }
    if (selVendorId) await this.loadCatalog();
    await orderStore.loadOrders();
    const reb = Number(data.loyalty_earned) > 0 ? ` (+${Number(data.loyalty_earned).toFixed(4)} CMX loyalty)` : "";
    if (data.status === "held") return ui.notify(`Order ${data.order_code} received. We're checking your payment.`);
    ui.notify(data.order_code ? `Order ${data.order_code} confirmed!${pinText}${reb}` : data.error || "Something went wrong. Please try again.");
  }
}
export const shop = new ShopStore();
