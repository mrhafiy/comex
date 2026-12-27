import type {
  TabId, TradeSide, UserRole, FulfillMode,
  GoldBar, CatalogItem, ComexOrder, P2PListing, StaffMember, PioneerProfile, AutoSavePlan
} from "../types/comex";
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
export const AUTOSAVE_PLANS: AutoSavePlan[] = [
  { serviceId: 663, label: "Micro Auto-Save", piMonthly: 1.2, cmxMonthly: 1, gramsMonthly: 0.01, monthsTo1g: 100 },
  { serviceId: 664, label: "Starter Auto-Save", piMonthly: 6, cmxMonthly: 5, gramsMonthly: 0.05, monthsTo1g: 20 },
  { serviceId: 665, label: "Saver Auto-Save", piMonthly: 12, cmxMonthly: 10, gramsMonthly: 0.1, monthsTo1g: 10 }
];

export const CATALOG: CatalogItem[] = [
  { id: "wafer1", name: "1g 999.9 Gold Wafer", purity: "999 (24K)", category: "BULLION", style: "WAFER", cmx: 100, grams: 1.0, fee: 12, badge: "LBMA ASSAY", desc: "Tamper-evident serialized 24K investment wafer." },
  { id: "wafer5", name: "5g 999.9 Sovereign Ingot", purity: "999 (24K)", category: "BULLION", style: "INGOT", cmx: 500, grams: 5.0, fee: 22, badge: "LOW PREMIUM", desc: "Minted 5.00g 999.9 fine bullion bar with assay card." },
  { id: "charm1", name: "1g 916 Heritage Charm", purity: "916 (22K)", category: "JEWELLERY", style: "CHARM", cmx: 100, grams: 1.0, fee: 18, badge: "GIFT EDITION", desc: "Hand-finished 22K gold pendant charm in velvet box." },
  { id: "ring2", name: "2g 916 Classic Band Ring", purity: "916 (22K)", category: "JEWELLERY", style: "RING", cmx: 200, grams: 2.0, fee: 28, badge: "BESTSELLER", desc: "Solid 22K everyday signet band crafted in Malaysia." },
  { id: "ring5", name: "5g 916 Floral Lintang Ring", purity: "916 (22K)", category: "JEWELLERY", style: "RING", cmx: 500, grams: 5.0, fee: 38, badge: "ARTISAN 916", desc: "Traditional Terengganu-inspired filigree 22K statement ring." },
  { id: "brace5", name: "5g 916 Fine Chain Bracelet", purity: "916 (22K)", category: "JEWELLERY", style: "BRACELET", cmx: 500, grams: 5.0, fee: 45, badge: "SIGNATURE", desc: "Artisan-linked 916 gold bracelet with hallmarked clasp." }
];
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
  payRefInput = $state("");
  trustInfo = $state<Record<string, unknown> | null>(null);
  newBarCode = $state("BAR003");
  newSerial = $state("LBMA-9999-MY03");
  newRefinery = $state("PAMP Suisse 999.9");
  newGrams = $state(500);
  newStaffUser = $state("");
  newStaffRole = $state<"MANAGER" | "ACCOUNTANT" | "STAFF">("STAFF");
  shipName = $state("");
  shipPhone = $state("");
  shipAddress = $state("");
  genesisMintedCount = $state(0);
  payoutsList = $state<any[]>([]);
  isAccountant = $state(false);
  isOwner = $derived(this.userRole === "OWNER");
  isManager = $derived(this.userRole === "OWNER" || this.userRole === "MANAGER");
  isAdmin = $derived(this.userRole === "OWNER" || this.userRole === "MANAGER" || this.userRole === "ACCOUNTANT" || this.userRole === "STAFF");
  buybackUsd = $derived(Number((this.unitUsd * 0.97).toFixed(2)));
  totalGrams = $derived(this.bars.reduce((a, b) => a + Number(b.grams), 0));
  mySavedGrams = $derived(
    this.orders.filter((o) => o.order_type === "BUY_GOLD").reduce((s, o) => s + Number(o.cmxgold_amount) * 0.01, 0)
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
        this.saveMyProfile({ full_name: this.shipName, phone: this.shipPhone, shipping_address: this.shipAddress, wallet_pubkey: auth.user.wallet_address });
      }
      await Promise.all([this.loadStaff(), this.loadOrders()]);
    } catch { this.notify("Sign-in cancelled."); }
  }
  requestPiPayment(usdAmount: number, memo: string, metadata: Record<string, unknown>, mintAmount = 0): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!window.Pi) return reject(new Error("Pi SDK unavailable"));
      const piAmount = Math.max(0.01, Number((usdAmount / (this.piUsdRate || 1)).toFixed(4)));
      window.Pi.createPayment(
        { amount: piAmount, memo, metadata },
        {
          onReadyForServerApproval: async (paymentId) => {
            await fetch("/api/payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "approve", paymentId })
            });
          },
          onReadyForServerCompletion: async (paymentId, txid) => {
            const r = await fetch("/api/payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "complete",
                paymentId,
                txid,
                userWallet: this.wallet.trim(),
                mintAmount
              })
            });
            const d = await r.json();
            resolve(d.mintTxHash && d.mintTxHash !== "PI_PAID_PENDING_WALLET" ? d.mintTxHash : txid);
          },
          onCancel: () => reject(new Error("Pi payment cancelled.")),
          onError: (err) => reject(err)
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
          if (!this.shipName && d.profile.full_name) this.shipName = d.profile.full_name;
          if (!this.shipPhone && d.profile.phone) this.shipPhone = d.profile.phone;
          if (!this.shipAddress && d.profile.shipping_address) this.shipAddress = d.profile.shipping_address;
        }
      }
    } catch {}
  }
  async saveMyProfile(payload: { full_name: string; phone: string; shipping_address: string; wallet_pubkey: string }) {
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
    this.notify("Pioneer profile & delivery details saved!");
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
  async loadVault() {
    const r = await fetch("/api/vault");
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
  async loadOrders() {
    if (!this.pioneer) return;
    const r = await fetch("/api/orders", { headers: this.authHeaders() });
    if (r.ok) { const d = await r.json(); this.orders = d.orders || []; if (d.profile) this.profile = d.profile; if (d.role && d.role !== "USER") this.userRole = d.role; }
  }
  async loadP2p() {
    const r = await fetch("/api/p2p");
    if (r.ok) { const d = await r.json(); this.p2pList = d.listings || []; }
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
      if ((window.Pi as any)?.createSubscription) {
        const subRes = await (window.Pi as any).createSubscription({ serviceId: plan.serviceId, autoRenew: true });
        subRef = subRes?.subscriptionId || subRes?.txid || subRef;
      } else {
        subRef = await this.requestPiPayment(
          plan.piMonthly * (this.piUsdRate || 1),
          `COMEX Auto-Save #${plan.serviceId} (${plan.gramsMonthly}g/mo)${storeTag}`,
          { type: "SUBSCRIPTION", serviceId: plan.serviceId, cmx: plan.cmxMonthly, vendor_slug: targetStore?.slug || "COMEX_VAULT" },
          plan.cmxMonthly
        );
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
          tx_hash: subRef
        })
      });
      const data = await res.json();
      this.activeSubServiceId = plan.serviceId;
      await Promise.all([this.loadOrders(), this.loadMyProfile()]);
      this.notify(data.order_code ? `Auto-Save #${plan.serviceId} active! First ${plan.gramsMonthly}g credited (${data.order_code})` : "Auto-Save activated!");
    } catch (e: unknown) {
      this.notify((e as Error)?.message || "Subscription cancelled.");
    }
  }
  async handleBuy() {
    if (!this.pioneer) await this.handleLogin();
    if (!this.pioneer) return;
    const w = this.wallet.trim();
    if (w && (!w.startsWith("G") || w.length !== 56)) return this.notify("Wallet address must be 56 chars starting with G.");
    let txRef = this.p2pDepositTx.trim() || "BUYBACK_PENDING";
    if (this.tradeSide === "BUY") {
      try {
        const usdTotal = this.buyQty * this.unitUsd;
        txRef = await this.requestPiPayment(
          usdTotal,
          `COMEX ${(this.buyQty * 0.01).toFixed(2)}g 999 Gold (${this.buyQty} CMX)`,
          { type: "BUY_GOLD", cmx: this.buyQty, pioneer: this.pioneer },
          this.buyQty
        );
      } catch (e) {
        return this.notify((e as Error).message || "Pi payment not completed.");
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
        tx_hash: txRef
      })
    });
    const data = await res.json();
    this.useLoyaltyDiscount = false;
    await this.loadOrders();
    const reb = Number(data.loyalty_earned) > 0 ? ` (+${Number(data.loyalty_earned).toFixed(4)} CMX loyalty)` : "";
    this.notify(data.order_code ? `Order ${data.order_code} confirmed!${reb}` : `Order Error: ${data.error || "Check logs"}`);
  }
  async handleShopCheckout() {
    if (!this.pioneer) await this.handleLogin();
    if (!this.pioneer) return;
    if (this.fulfillMode === "DELIVERY" && (!this.custName || !this.custPhone || !this.custAddr)) return this.notify("Enter Name, Phone, and Delivery Address.");
    const totalCmx = this.selectedPiece.cmx * this.pieceQty;
    const totalFeeUsd = this.selectedPiece.fee * this.pieceQty;
    const rawChargeUsd = this.shopPayMode === "REDEEM_CMX" ? totalFeeUsd : totalCmx * this.unitUsd + totalFeeUsd;
    const availLoyaltyCmx = Number(this.profile?.loyalty_cmx || 0);
    const maxDiscountUsd = Math.max(0, rawChargeUsd - 0.5);
    const redeemCmx = this.useLoyaltyDiscount && availLoyaltyCmx > 0
      ? Number(Math.min(availLoyaltyCmx, maxDiscountUsd / (this.unitUsd || 1)).toFixed(4))
      : 0;
    const discountUsd = redeemCmx * this.unitUsd;
    const chargeUsd = Math.max(0.5, Number((rawChargeUsd - discountUsd).toFixed(2)));
    let txRef = "SHOP_PAID";
    try {
      txRef = await this.requestPiPayment(
        chargeUsd,
        `COMEX ${this.pieceQty}x ${this.selectedPiece.name} (${this.shopPayMode === "REDEEM_CMX" ? "Upah" : "Direct"})`,
        { type: this.shopPayMode, item: this.selectedPiece.id, qty: this.pieceQty, pioneer: this.pioneer },
        0
      );
    } catch (e) {
      return this.notify((e as Error).message || "Pi payment not completed.");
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
        redeem_loyalty_cmx: redeemCmx
      })
    });
    const data = await res.json();
    let pinText = "";
    const selVendorId = (this.selectedPiece as any)?.vendor_id;
    if (selVendorId) {
      const piPaid = Math.max(0.01, Number((chargeUsd / (this.piUsdRate || 1)).toFixed(4)));
      const er = await fetch("/api/vendors", {
        method: "POST",
        headers: this.authHeaders(),
        body: JSON.stringify({
          action: "create_escrow_order",
          item_id: this.selectedPiece.id,
          gross_pi: piPaid,
          payment_txid: txRef,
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
      }
    }
    await this.loadOrders();
    const reb = Number(data.loyalty_earned) > 0 ? ` (+${Number(data.loyalty_earned).toFixed(4)} CMX loyalty)` : "";
    this.notify(data.order_code ? `Order ${data.order_code} confirmed!${pinText}${reb}` : `Order Error: ${data.error || "Check Neon env"}`);
  }
  async handlePostP2p() {
    if (!this.pioneer) await this.handleLogin();
    if (!this.pioneer) return;
    if (!this.p2pPayDetails.trim()) return this.notify("Enter your DuitNow / Bank / Pi payout details.");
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
        deposit_tx_hash: this.p2pDepositTx.trim() || "INSTANT_ESCROW"
      })
    });
    const d = await res.json();
    await this.loadP2p();
    this.p2pSubTab = "browse";
    this.notify(d.listing_code ? `Offer ${d.listing_code} posted to P2P Market!` : `Error: ${d.error}`);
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
    if (!res.ok) return this.notify(d.error || "Action failed");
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
    else if (r.ok) this.notify(`Order marked ${status}!`);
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
