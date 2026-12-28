import type { FulfillMode, CatalogItem } from "../types/comex";
import { shopCharge } from "../lib/money";
import { CATALOG } from "../lib/comexCatalog";
import { mergeCatalog } from "../lib/catalogMerge";
import { ui } from "./ui.svelte";
import { session, api } from "./session.svelte";
import { market } from "./market.svelte";
import { orderStore } from "./orders.svelte";
import { requestPiPayment, PAID_NOT_SAVED } from "./pay";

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
  redeemRef = $state("");

  get mergedCatalog(): CatalogItem[] {
    return mergeCatalog(CATALOG, this.dbCatalog as any[], this.piecePhotos);
  }
  async loadCatalog() {
    const r = await api.get("/api/catalog");
    if (r.ok) { const d = await r.json(); this.dbCatalog = d.items || []; }
  }
  async loadVendors() {
    const r = await api.get("/api/vendors?mode=directory");
    if (r.ok) { const d = await r.json(); this.verifiedVendors = d.vendors || []; }
  }
  async saveCatalogItem(payload: Record<string, unknown>) {
    const r = await api.post("/api/catalog", payload);
    if (r.ok) { await this.loadCatalog(); ui.notify("Catalogue item saved!"); return true; }
    const d = await r.json();
    ui.notify(d.error || "Failed to save item");
    return false;
  }
  async deleteCatalogItem(id: string) {
    const r = await api.del("/api/catalog", { id });
    if (r.ok) { await this.loadCatalog(); ui.notify("Removed custom item."); }
  }
  async handleShopCheckout() {
    if (!session.pioneer) await session.handleLogin();
    if (!session.pioneer) return;
    if (this.fulfillMode === "DELIVERY" && (!session.custName || !session.custPhone || !session.custAddr)) {
      return ui.notify("Enter Name, Phone, and Delivery Address.");
    }
    const totalCmx = this.selectedPiece.cmx * this.pieceQty;
    const redeeming = this.shopPayMode === "REDEEM_CMX";
    const sentRef = this.redeemRef.trim();
    if (redeeming && (!session.wallet.trim() || !sentRef)) {
      return ui.notify("Send your gold to the COMEX vault first.");
    }
    const { chargeUsd, redeemCmx } = shopCharge({
      mode: this.shopPayMode, cmx: this.selectedPiece.cmx, fee: this.selectedPiece.fee,
      qty: this.pieceQty, unit: market.unitUsd,
      loyaltyCmx: this.useLoyaltyDiscount ? Number(session.profile?.loyalty_cmx || 0) : 0
    });
    let txRef = "", paymentId = "";
    try {
      const paid = await requestPiPayment(
        chargeUsd,
        `COMEX ${this.pieceQty}x ${this.selectedPiece.name}`,
        { type: this.shopPayMode, item: this.selectedPiece.id, qty: this.pieceQty, redeem_cmx: redeemCmx }
      );
      txRef = paid.ref; paymentId = paid.paymentId;
    } catch (e) { return ui.notify((e as Error).message || "Payment failed."); }
    const res = await api.post("/api/orders", {
      pi_username: session.pioneer, wallet_address: session.wallet.trim() || "PI_VERIFIED_WALLET",
      order_type: redeeming ? "PHYSICAL_CLAIM" : "BUY_GOLD", cmxgold_amount: totalCmx,
      item_label: `${this.pieceQty} x ${this.selectedPiece.name}`, fulfillment_mode: this.fulfillMode,
      recipient_name: session.custName, recipient_phone: session.custPhone,
      delivery_address: session.custAddr, tx_hash: txRef, payment_id: paymentId,
      deposit_tx_hash: redeeming ? sentRef : undefined
    });
    const data = await res.json();
    if (paymentId && !data.order_code && (res.status === 0 || res.status >= 500)) {
      await orderStore.loadOrders(); return ui.notify(PAID_NOT_SAVED);
    }
    if (data.order_code) this.redeemRef = "";
    let pinText = "";
    if ((this.selectedPiece as any)?.vendor_id && data.status === "created") {
      const er = await api.post("/api/vendors", {
        action: "create_escrow_order", item_id: this.selectedPiece.id,
        payment_id: paymentId, fulfillment_mode: this.fulfillMode
      });
      if (er.ok) {
        const ed = await er.json();
        if (ed.handover_pin) pinText = ` • Handover PIN: ${ed.handover_pin}`;
        await this.loadCatalog();
      }
    }
    await orderStore.loadOrders();
    ui.notify(data.order_code ? `Order ${data.order_code} confirmed!${pinText}` : data.error || "Order failed.");
  }
}
export const shop = new ShopStore();
