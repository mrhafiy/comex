// Buying, selling back and Auto-Save.
import type { TradeSide, AutoSavePlan } from "../types/comex";
import { ui } from "./ui.svelte";
import { session, api } from "./session.svelte";
import { market } from "./market.svelte";
import { orderStore } from "./orders.svelte";
import { shop } from "./shop.svelte";
import { requestPiPayment, PAID_NOT_SAVED, PRICE_MOVED } from "./pay";

class TradeStore {
  buyQty = $state(10);
  goalGrams = $state(1.0);
  tradeSide = $state<TradeSide>("BUY");
  payoutNote = $state("");
  selectedPlanId = $state<number>(664);
  activeSubServiceId = $state<number | null>(null);
  p2pDepositTx = $state("");
  async handleSubscribe(plan: AutoSavePlan) {
    if (!session.pioneer) { ui.notify("Sign in with Pi first."); return; }
    try {
      let subRef = "SUB_SRV_" + plan.serviceId;
      const targetStore = shop.verifiedVendors.find((v) => v.slug === shop.selectedAutoSaveVendor);
      const storeTag = targetStore ? ` • Store: ${targetStore.shop_name}` : "";
      let paymentId = "";
      if ((window.Pi as any)?.createSubscription) {
        const subRes = await (window.Pi as any).createSubscription({ serviceId: plan.serviceId, autoRenew: true });
        subRef = subRes?.subscriptionId || subRes?.txid || subRef;
      } else {
        const paid = await requestPiPayment(
          plan.piMonthly * (market.piUsdRate || 1),
          `COMEX Auto-Save #${plan.serviceId} (${plan.gramsMonthly}g/mo)${storeTag}`,
          { type: "SUBSCRIPTION", serviceId: plan.serviceId, cmx: plan.cmxMonthly, vendor_slug: targetStore?.slug || "COMEX_VAULT" }
        );
        subRef = paid.ref;
        paymentId = paid.paymentId;
      }
      const res = await api.post("/api/orders", {
          wallet_address: session.wallet.trim() || "PI_VERIFIED_WALLET",
          order_type: "BUY_GOLD",
          cmxgold_amount: plan.cmxMonthly,
          item_label: `Auto-Save Plan #${plan.serviceId} (${plan.piMonthly} Pi/mo -> ${plan.gramsMonthly}g)${storeTag}`,
          fulfillment_mode: "AUTO_SAVE_VAULT",
          tx_hash: subRef,
          payment_id: paymentId
        });
      const data = await res.json();
      if (paymentId && !data.order_code && (res.status === 0 || res.status >= 500)) {
        await orderStore.loadOrders();
        return ui.notify(PAID_NOT_SAVED);
      }
      this.activeSubServiceId = plan.serviceId;
      await Promise.all([orderStore.loadOrders(), session.loadMyProfile()]);
      if (data.status === "held") return ui.notify(`Order ${data.order_code} received. We're checking your payment.`);
      ui.notify(data.order_code ? `Auto-Save active! First ${plan.gramsMonthly}g saved (${data.order_code})` : data.error || "Something went wrong. Please try again.");
    } catch (e: unknown) {
      ui.notify((e as Error)?.message || "Auto-Save cancelled.");
    }
  }
  async handleBuy() {
    if (!session.pioneer) await session.handleLogin();
    if (!session.pioneer) return;
    const w = session.wallet.trim();
    if (w && (!w.startsWith("G") || w.length !== 56)) return ui.notify("Wallet address must be 56 chars starting with G.");
    let txRef = this.p2pDepositTx.trim();
    let paymentId = "";
    if (this.tradeSide === "SELL") {
      if (!session.wallet.trim()) return ui.notify("Please add your wallet address first.");
      if (!txRef) return ui.notify("Send your gold to the COMEX vault first, then add the transfer reference.");
    }
    if (this.tradeSide === "BUY") {
      if (market.checkingPrice) return;
      if (!(await market.priceStillHolds())) return ui.notify(PRICE_MOVED);
      try {
        const usdTotal = this.buyQty * market.unitUsd;
        const paid = await requestPiPayment(
          usdTotal,
          `COMEX ${(this.buyQty * 0.01).toFixed(2)}g 999 Gold (${this.buyQty} CMX)`,
          { type: "BUY_GOLD", cmx: this.buyQty, pioneer: session.pioneer }
        );
        txRef = paid.ref;
        paymentId = paid.paymentId;
      } catch (e) {
        return ui.notify((e as Error).message || "Payment not completed.");
      }
    }
    const res = await api.post("/api/orders", {
        pi_username: session.pioneer,
        wallet_address: w || "PI_VERIFIED_WALLET",
        order_type: this.tradeSide === "BUY" ? "BUY_GOLD" : "SELL_GOLD",
        cmxgold_amount: this.buyQty,
        item_label: (this.tradeSide === "BUY" ? `${(this.buyQty * 0.01).toFixed(3)}g Bullion Buy` : `${(this.buyQty * 0.01).toFixed(3)}g Buyback (${this.payoutNote || "Pi Wallet"})`) + (shop.verifiedVendors.some((v) => v.slug === shop.selectedAutoSaveVendor) ? ` • Store: ${shop.verifiedVendors.find((v) => v.slug === shop.selectedAutoSaveVendor).shop_name}` : ""),
        fulfillment_mode: this.tradeSide === "BUY" ? "WALLET_MINT" : "BUYBACK_PAYOUT",
        tx_hash: txRef,
        payment_id: paymentId
      });
    const data = await res.json();
    if (paymentId && !data.order_code && (res.status === 0 || res.status >= 500)) {
      await orderStore.loadOrders();
      return ui.notify(PAID_NOT_SAVED);
    }
    shop.useLoyaltyDiscount = false;
    await orderStore.loadOrders();
    const reb = Number(data.loyalty_earned) > 0 ? ` (+${Number(data.loyalty_earned).toFixed(4)} CMX loyalty)` : "";
    if (data.order_code) this.p2pDepositTx = "";
    if (data.status === "held") {
      return ui.notify(this.tradeSide === "SELL"
        ? `Request ${data.order_code} received. We'll check your transfer before paying you.`
        : `Order ${data.order_code} received. We're checking your payment.`);
    }
    ui.notify(data.order_code ? `Order ${data.order_code} confirmed!${reb}` : data.error || "Something went wrong. Please try again.");
  }
}
export const trade = new TradeStore();
