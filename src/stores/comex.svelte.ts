import type {
  TabId, TradeSide, UserRole, FulfillMode,
  GoldBar, CatalogItem, ComexOrder, P2PListing, StaffMember, StaffPayout, PioneerProfile, AutoSavePlan
} from "../types/comex";
import plans from "../../shared/plans.json";
import { RULES, piFromUsd, shopCharge } from "../lib/money";
declare global {
  interface PiPaymentCallbacks {
    onReadyForServerApproval: (paymentId: string) => void;
    onReadyForServerCompletion: (paymentId: string, txid: string) => void;
    onCancel: (paymentId: string) => void;
    onError: (error: Error, payment?: unknown) => void;
  }
  interface Window {
    Pi?: {
      init: (opts: { version: string; sandbox: boolean }) => void;
      authenticate: (
        scopes: string[],
        onIncomplete: (p: { identifier?: string; transaction?: { txid?: string } }) => void
      ) => Promise<{ user: { username: string; wallet_address?: string }; accessToken?: string }>;
      createPayment: (
        data: { amount: number; memo: string; metadata: Record<string, unknown> },
        callbacks: PiPaymentCallbacks
      ) => void;
    };
  }
}
import { AUTOSAVE_PLANS, CATALOG } from "../lib/comexCatalog";
export { AUTOSAVE_PLANS, CATALOG };
export const STORE_PLANS = plans.store;
class ComexStore {
  tab = $state<TabId>("buy");
  piReady = $state(false);
  pioneer = $state("");
  piToken = $state("");
  notice = $state("");
  bars = $state<GoldBar[]>([]);
  orders = $state<ComexOrder[]>([]);
  p2pList = $state<P2PListing[]>([]);
  staffList = $state<StaffMember[]>([]);
  payoutsList = $state<StaffPayout[]>([]);
  isAccountant = $state(false);
  genesisMintedCount = $state(0);
  userRole = $state<UserRole>((typeof sessionStorage !== "undefined" && (localStorage.getItem("cmx_role") as UserRole)) || "USER");
  profile = $state<PioneerProfile | null>(null);
  spotGram = $state(117.05);
  piUsdRate = $state(1.0);
  unitUsd = $state(1.17);
  fxRate = $state(1);
  localCcy = $state("USD");
  escrowAddr = $state("GAKTT32OLPS5Y6OG6UEJN6624PMS4J4SP75LLDQS5ASABEER5PQZPLK3");
  wallet = $state("");
  buyQty = $state(10);
  goalGrams = $state(1.0);
  tradeSide = $state<TradeSide>("BUY");
  payoutNote = $state("");
  selectedPiece = $state<CatalogItem>(CATALOG[0]);
  pieceQty = $state(1);
  shopPayMode = $state<"REDEEM_CMX" | "DIRECT_ORDER">("REDEEM_CMX");
  useLoyaltyDiscount = $state(false);
  piecePhotos = $state<Record<string, string>>({});
  dbCatalog = $state<CatalogItem[]>([]);
  customers = $state<PioneerProfile[]>([]);
  selectedPlanId = $state<number>(664);
  verifiedVendors = $state<any[]>([]);
  selectedAutoSaveVendor = $state<string>("");
  activeSubServiceId = $state<number | null>(null);
  fulfillMode = $state<FulfillMode>("COUNTER_PICKUP");
  custName = $state("");
  custPhone = $state("");
  custAddr = $state("");
  p2pSubTab = $state<"browse" | "post" | "setup">("browse");
  p2pQty = $state(20);
  p2pAskUsd = $state(1.18);
  p2pPayMethod = $state("Pi Wallet Transfer (Global)");
  p2pPayDetails = $state("");
  p2pDepositTx = $state("");
  p2pDepositRef = $state("");
  redeemRef = $state("");
  depositNote = $state("");
  feeWaived = $state(false);
  payRefInput = $state("");
  trustInfo = $state<Record<string, unknown> | null>(null);
  newBarCode = $state("BAR003");
  newSerial = $state("LBMA-9999-MY03");
  newRefinery = $state("PAMP Suisse 999.9");
  newGrams = $state(10);
  newStaffUser = $state("");
  newStaffRole = $state<"MANAGER" | "ACCOUNTANT" | "STAFF">("STAFF");
  isOwner = $derived(this.userRole === "OWNER");
  isManager = $derived(this.userRole === "OWNER" || this.userRole === "MANAGER");
  isAdmin = $derived(this.userRole === "OWNER" || this.userRole === "MANAGER" || this.userRole === "ACCOUNTANT" || this.userRole === "STAFF");
  buybackUsd = $derived(Number((this.unitUsd * RULES.buybackRate).toFixed(2)));
  totalGrams = $derived(this.bars.reduce((a, b) => a + Number(b.grams), 0));
  mySavedGrams = $derived(
    this.orders.filter((o) => o.order_type === "BUY_GOLD" && o.status !== "AWAITING_PAYMENT_CHECK" && o.status !== "CANCELLED").reduce((s, o) => s + Number(o.cmxgold_amount) * 0.01, 0)
  );
  authHeaders() {
    return { "Content-Type": "application/json", Authorization: "Bearer " + this.piToken };
  }
  notify(msg: string) {
    this.notice = msg;
    setTimeout(() => { if (this.notice === msg) this.notice = ""; }, 5000);
  }
  fmtLocal = (usd: number): string => {
    if (this.localCcy === "USD") return "";
    return "≈ " + new Intl.NumberFormat(undefined, { style: "currency", currency: this.localCcy, maximumFractionDigits: 2 }).format(usd * this.fxRate);
  };
  initPiSdk() {
    this.loadVault();
    this.loadCatalog();
    this.loadP2p();
    this.loadVendors();
    if (window.Pi) { window.Pi.init({ version: "2.0", sandbox: false }); this.piReady = true; return; }
    const s = document.createElement("script");
    s.src = "https://sdk." + "minepi" + ".com/pi-sdk.js";
    s.onload = () => { window.Pi?.init({ version: "2.0", sandbox: false }); this.piReady = true; };
    document.head.appendChild(s);
  }
  handleIncompletePayment = async (payment: { identifier?: string; transaction?: { txid?: string } }) => {
    if (!payment?.identifier) return;
    await fetch("/api/payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "complete",
        paymentId: payment.identifier,
        txid: payment.transaction?.txid || ""
      })
    });
  };
  async handleLogin() {
    if (!this.piReady || !window.Pi) return this.notify("Open inside Pi Browser to sign in.");
    try {
      let auth;
      try {
        auth = await window.Pi.authenticate(["username", "payments", "wallet_address"], this.handleIncompletePayment);
      } catch {
        auth = await window.Pi.authenticate(["username", "payments"], this.handleIncompletePayment);
      }
      this.pioneer = auth.user.username;
      this.piToken = auth.accessToken || "";
      if (auth.user.wallet_address) {
        this.wallet = auth.user.wallet_address;
        this.saveMyProfile({ wallet_pubkey: auth.user.wallet_address });
      }
      // P2P is reloaded so the signed-in buyer or seller can see the payment details.
      await Promise.all([this.loadStaff(), this.loadOrders(), this.loadP2p()]);
    } catch { this.notify("Sign-in cancelled."); }
  }
  requestPiPayment(usdAmount: number, memo: string, metadata: Record<string, unknown>): Promise<{ ref: string; paymentId: string }> {
    return new Promise((resolve, reject) => {
      if (!window.Pi) return reject(new Error("Open inside Pi Browser to pay."));
      const post = (body: Record<string, unknown>) =>
        fetch("/api/payment", { method: "POST", headers: this.authHeaders(), body: JSON.stringify(body) });
      window.Pi.createPayment(
        { amount: piFromUsd(usdAmount, this.piUsdRate), memo, metadata },
        {
          onReadyForServerApproval: async (paymentId) => {
            try {
              const r = await post({ action: "approve", paymentId });
              if (!r.ok) reject(new Error((await r.json()).error || "Something went wrong. Please try again."));
            } catch {
              reject(new Error("Something went wrong. Please try again."));
            }
          },
          onReadyForServerCompletion: async (paymentId, txid) => {
            // The customer has paid by now, so always carry on and record the order.
            // The server checks the payment again before giving any credit.
            let ref = txid;
            try {
              const r = await post({ action: "complete", paymentId, txid, userWallet: this.wallet.trim() });
              const d = await r.json();
              if (d.mintTxHash && d.mintTxHash !== "PI_PAID_PENDING_WALLET") ref = d.mintTxHash;
            } catch {}
            resolve({ ref, paymentId });
          },
          onCancel: () => reject(new Error("Payment cancelled.")),
          onError: () => reject(new Error("Something went wrong. Please try again."))
        }
      );
    });
  }
  get mergedCatalog(): CatalogItem[] {
    const map = new Map<string, CatalogItem>();
    for (const item of CATALOG) {
      map.set(item.id, { ...item, imageUrl: this.piecePhotos[item.id] || item.imageUrl });
    }
    for (const row of this.dbCatalog as any[]) {
      if (row.is_active === false) { map.delete(row.id); continue; }
      map.set(row.id, {
        id: row.id,
        name: row.name,
        purity: row.purity,
        category: row.category,
        style: row.style,
        cmx: Number(row.cmx),
        grams: Number(row.grams),
        fee: Number(row.fee),
        badge: row.badge,
        desc: row.description || "",
        imageUrl: row.image_data || this.piecePhotos[row.id] || map.get(row.id)?.imageUrl,
        vendor_id: row.vendor_id || null,
        vendor_name: row.vendor_name || "",
        stock_state: row.stock_state || "IN_STOCK",
        nft_asset_code: row.nft_asset_code || ""
      } as CatalogItem);
    }
    return [...map.values()];
  }
  async loadCatalog() {
    try {
      const r = await fetch("/api/catalog");
      if (r.ok) { const d = await r.json(); this.dbCatalog = d.items || []; }
    } catch {}
  }
  async loadVendors() {
    try {
      const r = await fetch("/api/vendors?mode=directory");
      if (r.ok) { const d = await r.json(); this.verifiedVendors = d.vendors || []; }
    } catch {}
  }
  async saveCatalogItem(payload: Record<string, unknown>) {
    const r = await fetch("/api/catalog", {
      method: "POST",
      headers: this.authHeaders(),
      body: JSON.stringify(payload)
    });
    if (r.ok) {
      await this.loadCatalog();
      this.notify("Catalogue item saved!");
      return true;
    }
    const d = await r.json();
    this.notify(d.error || "Failed to save item");
    return false;
  }
  async deleteCatalogItem(id: string) {
    const r = await fetch("/api/catalog", {
      method: "DELETE",
      headers: this.authHeaders(),
      body: JSON.stringify({ id })
    });
    if (r.ok) { await this.loadCatalog(); this.notify("Removed custom item."); }
  }
  async loadMyProfile() {
    if (!this.pioneer) return;
    try {
      const r = await fetch("/api/customers?me=1", { headers: this.authHeaders() });
      if (r.ok) {
        const d = await r.json();
        if (d.profile) {
          this.profile = d.profile;
          if (!this.wallet && d.profile.wallet_pubkey) this.wallet = d.profile.wallet_pubkey;
          if (!this.custName && d.profile.full_name) this.custName = d.profile.full_name;
          if (!this.custPhone && d.profile.phone) this.custPhone = d.profile.phone;
          if (!this.custAddr && d.profile.shipping_address) this.custAddr = d.profile.shipping_address;
        }
      }
    } catch {}
  }
  async saveMyProfile(payload: { full_name?: string; phone?: string; shipping_address?: string; wallet_pubkey?: string }) {
    if (!this.pioneer) return false;
    const r = await fetch("/api/customers", {
      method: "PUT",
      headers: this.authHeaders(),
      body: JSON.stringify(payload)
    });
    const d = await r.json();
    if (!r.ok) { this.notify(d.error || "Could not save profile"); return false; }
    if (d.profile) this.profile = d.profile;
    if (payload.wallet_pubkey) this.wallet = payload.wallet_pubkey;
    this.notify("Your details are saved.");
    return true;
  }
  async loadCustomers() {
    if (!this.pioneer) return;
    try {
      const r = await fetch("/api/customers", { headers: this.authHeaders() });
      if (r.ok) {
        const d = await r.json();
        this.customers = d.customers || [];
        if (typeof d.genesisMintedCount === "number") this.genesisMintedCount = d.genesisMintedCount;
      }
    } catch {}
  }
  async updateCustomerCrm(pi_username: string, patch: { bonus_cmx?: number; tier?: string; crm_notes?: string; crm_tags?: string }) {
    const r = await fetch("/api/customers", {
      method: "POST",
      headers: this.authHeaders(),
      body: JSON.stringify({ pi_username, ...patch })
    });
    if (r.ok) {
      await this.loadCustomers();
      this.notify(`CRM updated for @${pi_username}`);
    }
  }
  async rewardCustomer(pi_username: string, bonus_cmx: number, tier?: string) {
    const r = await fetch("/api/customers", {
      method: "POST",
      headers: this.authHeaders(),
      body: JSON.stringify({ pi_username, bonus_cmx, tier })
    });
    if (r.ok) {
      await this.loadCustomers();
      this.notify(`Updated @${pi_username} loyalty profile!`);
    }
  }
  chosenCcy = "";
  async loadVault(ccy?: string) {
    if (ccy) this.chosenCcy = ccy;
    const r = await fetch("/api/vault" + (this.chosenCcy ? "?ccy=" + encodeURIComponent(this.chosenCcy) : ""));
    if (!r.ok) return;
    const d = await r.json();
    this.spotGram = Number(d.goldUsdPerGram) || 117.05;
    if (d.piUsdRate) this.piUsdRate = Number(d.piUsdRate);
    this.unitUsd = Number(d.usdPerToken) || 1.17;
    this.p2pAskUsd = this.unitUsd;
    if (d.fxRate) this.fxRate = Number(d.fxRate);
    if (d.localCcy) this.localCcy = d.localCcy;
    if (d.distributorPublic) this.escrowAddr = d.distributorPublic;
    this.bars = d.bars || [];
  }
  async refreshAll() {
    await Promise.all([this.loadOrders(), this.loadCustomers()]);
  }
  async loadOrders() {
    if (!this.pioneer) return;
    const r = await fetch("/api/orders", { headers: this.authHeaders() });
    if (r.ok) { const d = await r.json(); this.orders = d.orders || []; if (d.profile) this.profile = d.profile; if (d.role && d.role !== "USER") this.userRole = d.role; }
  }
  async loadP2p() {
    const r = await fetch("/api/p2p", this.piToken ? { headers: this.authHeaders() } : undefined);
    if (r.ok) { const d = await r.json(); this.p2pList = d.listings || []; this.depositNote = d.deposit_note || ""; this.feeWaived = Boolean(d.fee_waived); }
  }
  async loadStaff() {
    if (!this.pioneer) return;
    const r = await fetch("/api/staff", { headers: this.authHeaders() });
    if (r.ok) { const d = await r.json(); if (d.role) this.userRole = d.role; this.staffList = d.staff || []; this.payoutsList = d.payouts || []; this.isAccountant = Boolean(d.isAccountant); try { localStorage.setItem("cmx_role", this.userRole); } catch {} }
  }
  async handleSubscribe(plan: AutoSavePlan) {
    if (!this.pioneer) { this.notify("Sign in with Pi first."); return; }
    try {
      let subRef = "SUB_SRV_" + plan.serviceId;
      const targetStore = this.verifiedVendors.find((v) => v.slug === this.selectedAutoSaveVendor);
      const storeTag = targetStore ? ` • Store: ${targetStore.shop_name}` : "";
      let paymentId = "";
      if ((window.Pi as any)?.createSubscription) {
        const subRes = await (window.Pi as any).createSubscription({ serviceId: plan.serviceId, autoRenew: true });
        subRef = subRes?.subscriptionId || subRes?.txid || subRef;
      } else {
        const paid = await this.requestPiPayment(
          plan.piMonthly * (this.piUsdRate || 1),
          `COMEX Auto-Save #${plan.serviceId} (${plan.gramsMonthly}g/mo)${storeTag}`,
          { type: "SUBSCRIPTION", serviceId: plan.serviceId, cmx: plan.cmxMonthly, vendor_slug: targetStore?.slug || "COMEX_VAULT" }
        );
        subRef = paid.ref;
        paymentId = paid.paymentId;
      }
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: this.authHeaders(),
        body: JSON.stringify({
          wallet_address: this.wallet.trim() || "PI_VERIFIED_WALLET",
          order_type: "BUY_GOLD",
          cmxgold_amount: plan.cmxMonthly,
          item_label: `Auto-Save Plan #${plan.serviceId} (${plan.piMonthly} Pi/mo -> ${plan.gramsMonthly}g)${storeTag}`,
          fulfillment_mode: "AUTO_SAVE_VAULT",
          tx_hash: subRef,
          payment_id: paymentId
        })
      });
      const data = await res.json();
      this.activeSubServiceId = plan.serviceId;
      await Promise.all([this.loadOrders(), this.loadMyProfile()]);
      if (data.status === "held") return this.notify(`Order ${data.order_code} received. We're checking your payment.`);
      this.notify(data.order_code ? `Auto-Save active! First ${plan.gramsMonthly}g saved (${data.order_code})` : data.error || "Something went wrong. Please try again.");
    } catch (e: unknown) {
      this.notify((e as Error)?.message || "Auto-Save cancelled.");
    }
  }
  async handleBuy() {
    if (!this.pioneer) await this.handleLogin();
    if (!this.pioneer) return;
    const w = this.wallet.trim();
    if (w && (!w.startsWith("G") || w.length !== 56)) return this.notify("Wallet address must be 56 chars starting with G.");
    let txRef = this.p2pDepositTx.trim();
    let paymentId = "";
    if (this.tradeSide === "SELL") {
      if (!this.wallet.trim()) return this.notify("Please add your wallet address first.");
      if (!txRef) return this.notify("Send your gold to the COMEX vault first, then add the transfer reference.");
    }
    if (this.tradeSide === "BUY") {
      try {
        const usdTotal = this.buyQty * this.unitUsd;
        const paid = await this.requestPiPayment(
          usdTotal,
          `COMEX ${(this.buyQty * 0.01).toFixed(2)}g 999 Gold (${this.buyQty} CMX)`,
          { type: "BUY_GOLD", cmx: this.buyQty, pioneer: this.pioneer }
        );
        txRef = paid.ref;
        paymentId = paid.paymentId;
      } catch (e) {
        return this.notify((e as Error).message || "Payment not completed.");
      }
    }
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: this.authHeaders(),
      body: JSON.stringify({
        pi_username: this.pioneer,
        wallet_address: w || "PI_VERIFIED_WALLET",
        order_type: this.tradeSide === "BUY" ? "BUY_GOLD" : "SELL_GOLD",
        cmxgold_amount: this.buyQty,
        item_label: (this.tradeSide === "BUY" ? `${(this.buyQty * 0.01).toFixed(3)}g Bullion Buy` : `${(this.buyQty * 0.01).toFixed(3)}g Buyback (${this.payoutNote || "Pi Wallet"})`) + (this.selectedAutoSaveVendor ? ` • Store: ${this.verifiedVendors.find((v) => v.slug === this.selectedAutoSaveVendor)?.shop_name || this.selectedAutoSaveVendor}` : ""),
        fulfillment_mode: this.tradeSide === "BUY" ? "WALLET_MINT" : "BUYBACK_PAYOUT",
        tx_hash: txRef,
        payment_id: paymentId
      })
    });
    const data = await res.json();
    this.useLoyaltyDiscount = false;
    await this.loadOrders();
    const reb = Number(data.loyalty_earned) > 0 ? ` (+${Number(data.loyalty_earned).toFixed(4)} CMX loyalty)` : "";
    if (data.order_code) this.p2pDepositTx = "";
    if (data.status === "held") {
      return this.notify(this.tradeSide === "SELL"
        ? `Request ${data.order_code} received. We'll check your transfer before paying you.`
        : `Order ${data.order_code} received. We're checking your payment.`);
    }
    this.notify(data.order_code ? `Order ${data.order_code} confirmed!${reb}` : data.error || "Something went wrong. Please try again.");
  }
  async handleShopCheckout() {
    if (!this.pioneer) await this.handleLogin();
    if (!this.pioneer) return;
    if (this.fulfillMode === "DELIVERY" && (!this.custName || !this.custPhone || !this.custAddr)) return this.notify("Enter Name, Phone, and Delivery Address.");
    const totalCmx = this.selectedPiece.cmx * this.pieceQty;
    const redeeming = this.shopPayMode === "REDEEM_CMX";
    const sentRef = this.redeemRef.trim();
    if (redeeming && (!this.wallet.trim() || !sentRef)) return this.notify("Send your gold to the COMEX vault first, then add the transfer reference.");
    const { chargeUsd, redeemCmx } = shopCharge({
      mode: this.shopPayMode,
      cmx: this.selectedPiece.cmx,
      fee: this.selectedPiece.fee,
      qty: this.pieceQty,
      unit: this.unitUsd,
      loyaltyCmx: this.useLoyaltyDiscount ? Number(this.profile?.loyalty_cmx || 0) : 0
    });
    let txRef = "";
    let paymentId = "";
    try {
      const paid = await this.requestPiPayment(
        chargeUsd,
        `COMEX ${this.pieceQty}x ${this.selectedPiece.name} (${this.shopPayMode === "REDEEM_CMX" ? "Upah" : "Direct"})`,
        { type: this.shopPayMode, item: this.selectedPiece.id, qty: this.pieceQty, redeem_cmx: redeemCmx, pioneer: this.pioneer, ...(redeeming ? { deposit: sentRef, wallet: this.wallet.trim() } : {}) }
      );
      txRef = paid.ref;
      paymentId = paid.paymentId;
    } catch (e) {
      return this.notify((e as Error).message || "Payment not completed.");
    }
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: this.authHeaders(),
      body: JSON.stringify({
        pi_username: this.pioneer,
        wallet_address: this.wallet.trim() || "PI_VERIFIED_WALLET",
        order_type: this.shopPayMode === "REDEEM_CMX" ? "PHYSICAL_CLAIM" : "BUY_GOLD",
        cmxgold_amount: totalCmx,
        item_label: `${this.pieceQty} x ${this.selectedPiece.name} (${this.shopPayMode === "REDEEM_CMX" ? "Redeem" : "Shop"})`,
        fulfillment_mode: this.fulfillMode,
        recipient_name: this.custName,
        recipient_phone: this.custPhone,
        delivery_address: this.custAddr,
        tx_hash: txRef,
        payment_id: paymentId,
        deposit_tx_hash: redeeming ? sentRef : undefined
      })
    });
    const data = await res.json();
    if (data.order_code) this.redeemRef = "";
    let pinText = "";
    const selVendorId = (this.selectedPiece as any)?.vendor_id;
    if (selVendorId && data.status === "created") {
      const er = await fetch("/api/vendors", {
        method: "POST",
        headers: this.authHeaders(),
        body: JSON.stringify({
          action: "create_escrow_order",
          item_id: this.selectedPiece.id,
          payment_id: paymentId,
          fulfillment_mode: this.fulfillMode
        })
      });
      if (er.ok) {
        const ed = await er.json();
        if (ed.handover_pin) {
          pinText = ` • Handover PIN: ${ed.handover_pin} (${ed.order_code})`;
          try {
            const prev = JSON.parse(localStorage.getItem("cmx_escrow_pins") || "[]");
            prev.unshift({ order_code: ed.order_code, handover_pin: ed.handover_pin, item_name: this.selectedPiece.name });
            localStorage.setItem("cmx_escrow_pins", JSON.stringify(prev.slice(0, 20)));
          } catch {}
        }
        await this.loadCatalog();
      } else {
        pinText = " • Pickup PIN not issued. Please contact the store.";
      }
    }
    await this.loadOrders();
    const reb = Number(data.loyalty_earned) > 0 ? ` (+${Number(data.loyalty_earned).toFixed(4)} CMX loyalty)` : "";
    if (data.status === "held") return this.notify(`Order ${data.order_code} received. We're checking your payment.`);
    this.notify(data.order_code ? `Order ${data.order_code} confirmed!${pinText}${reb}` : data.error || "Something went wrong. Please try again.");
  }
  async handlePostP2p() {
    if (!this.pioneer) await this.handleLogin();
    if (!this.pioneer) return;
    if (!this.p2pPayDetails.trim()) return this.notify("Enter your DuitNow / Bank / Pi payout details.");
    if (!this.p2pDepositRef.trim()) return this.notify("Send your gold to the COMEX vault first, then add the transfer reference.");
    const res = await fetch("/api/p2p", {
      method: "POST",
      headers: this.authHeaders(),
      body: JSON.stringify({
        seller_username: this.pioneer,
        seller_wallet: this.wallet.trim() || "PI_VERIFIED_WALLET",
        cmxgold_amount: this.p2pQty,
        price_per_cmx_usd: this.p2pAskUsd,
        currency: this.localCcy,
        payment_method: this.p2pPayMethod,
        payment_details: this.p2pPayDetails,
        deposit_tx_hash: this.p2pDepositRef.trim()
      })
    });
    const d = await res.json();
    if (!d.listing_code) return this.notify(d.error || "Something went wrong. Please try again.");
    this.p2pDepositRef = "";
    await this.loadP2p();
    this.p2pSubTab = "browse";
    this.notify(`Offer ${d.listing_code} posted.`);
  }
  async handleP2pAction(id: number, action: string) {
    if (!this.pioneer) await this.handleLogin();
    if (!this.pioneer) return;
    const res = await fetch("/api/p2p", {
      method: "PATCH",
      headers: this.authHeaders(),
      body: JSON.stringify({ id, action, actor: this.pioneer, buyer_wallet: this.wallet.trim() || "PI_VERIFIED_WALLET", payment_ref: this.payRefInput || "PAID_CONFIRMED" })
    });
    const d = await res.json();
    if (!res.ok) this.notify(d.error || "Something went wrong. Please try again.");
    await this.loadP2p();
  }
  async checkTrustline() {
    const w = this.wallet.trim();
    if (!w.startsWith("G") || w.length !== 56) return this.notify("Enter a valid 56-character G... wallet address first.");
    const r = await fetch("/api/trustline?wallet=" + encodeURIComponent(w));
    this.trustInfo = await r.json();
  }
  async updateOrderStatus(id: number, status: string, meta?: { tracking_number?: string; bar_serial?: string; fulfillment_note?: string }) {
    const r = await fetch("/api/orders", { method: "PATCH", headers: this.authHeaders(), body: JSON.stringify({ id, status, ...(meta || {}) }) });
    const d = await r.json();
    await Promise.all([this.loadOrders(), this.loadVault()]);
    if (Number(d.vaultDeductedGrams) > 0) this.notify(`Fulfilled! Deducted ${d.vaultDeductedGrams}g from Vault reserve.`);
    else if (r.ok) this.notify("Order updated.");
    else this.notify(d.error || "Something went wrong. Please try again.");
  }
  async handleAddBar() {
    const r = await fetch("/api/vault", {
      method: "POST",
      headers: this.authHeaders(),
      body: JSON.stringify({ bar_code: this.newBarCode, serial_number: this.newSerial, refinery: this.newRefinery, grams: this.newGrams })
    });
    if (r.ok) { await this.loadVault(); this.notify("New gold bar added to vault!"); }
  }
  async handleAddStaff(opts?: { is_accountant?: boolean; profit_share_pct?: number; salary_pi?: number }) {
    if (!this.newStaffUser.trim()) return;
    const r = await fetch("/api/staff", { method: "POST", headers: this.authHeaders(), body: JSON.stringify({ pi_username: this.newStaffUser, role: this.newStaffRole, ...(opts || {}) }) });
    const d = await r.json();
    if (!r.ok) return this.notify(d.error || "Failed to assign role");
    this.newStaffUser = "";
    await this.loadStaff();
    this.notify("Team role & compensation saved!");
  }
  async payStaffPi(staff_id: number, amount_pi: number, payout_type: "SALARY" | "PROFIT_SHARE", note = "") {
    const r = await fetch("/api/staff", { method: "POST", headers: this.authHeaders(), body: JSON.stringify({ action: "PAY_PI", staff_id, amount_pi, payout_type, note }) });
    const d = await r.json();
    if (!r.ok) return this.notify(d.error || "Pi payout failed");
    await this.loadStaff();
    this.notify(`Paid ${amount_pi} π (${payout_type}) via Pi Wallet!`);
  }
  async handleRemoveStaff(id: number) {
    await fetch("/api/staff", { method: "DELETE", headers: this.authHeaders(), body: JSON.stringify({ id }) });
    await this.loadStaff();
  }
}
export const comex = new ComexStore();
