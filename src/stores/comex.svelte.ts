import type {
  TabId, TradeSide, UserRole, FulfillMode,
  GoldBar, CatalogItem, ComexOrder, P2PListing, StaffMember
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
export const CATALOG: CatalogItem[] = [
  { id: "wafer1", name: "1g 999.9 Gold Wafer", purity: "999 (24K)", category: "BULLION", cmx: 100, grams: 1.0, fee: 12, badge: "LBMA ASSAY", desc: "Tamper-evident serialized 24K investment wafer." },
  { id: "wafer5", name: "5g 999.9 Sovereign Ingot", purity: "999 (24K)", category: "BULLION", cmx: 500, grams: 5.0, fee: 22, badge: "LOW PREMIUM", desc: "Minted 5.00g 999.9 fine bullion bar with assay card." },
  { id: "charm1", name: "1g 916 Heritage Charm", purity: "916 (22K)", category: "JEWELLERY", cmx: 100, grams: 1.0, fee: 18, badge: "GIFT EDITION", desc: "Hand-finished 22K gold pendant charm in velvet box." },
  { id: "ring2", name: "2g 916 Classic Band Ring", purity: "916 (22K)", category: "JEWELLERY", cmx: 200, grams: 2.0, fee: 28, badge: "BESTSELLER", desc: "Solid 22K everyday signet band crafted in Malaysia." },
  { id: "brace5", name: "5g 916 Fine Chain Bracelet", purity: "916 (22K)", category: "JEWELLERY", cmx: 500, grams: 5.0, fee: 45, badge: "SIGNATURE", desc: "Artisan-linked 916 gold bracelet with hallmarked clasp." }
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
  userRole = $state<UserRole>("USER");
  spotGram = $state(117.05);
  piUsdRate = $state(1.0);
  unitUsd = $state(1.17);
  fxRate = $state(1);
  localCcy = $state("USD");
  escrowAddr = $state("");
  wallet = $state("");
  buyQty = $state(10);
  goalGrams = $state(1.0);
  tradeSide = $state<TradeSide>("BUY");
  payoutNote = $state("");
  selectedPiece = $state<CatalogItem>(CATALOG[0]);
  pieceQty = $state(1);
  shopPayMode = $state<"REDEEM_CMX" | "DIRECT_ORDER">("REDEEM_CMX");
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
  isOwner = $derived(this.userRole === "OWNER");
  isAdmin = $derived(this.userRole === "OWNER" || this.userRole === "STAFF");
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
    this.loadP2p();
    if (window.Pi) { window.Pi.init({ version: "2.0", sandbox: true }); this.piReady = true; return; }
    const s = document.createElement("script");
    s.src = "https://sdk." + "minepi" + ".com/pi-sdk.js";
    s.onload = () => { window.Pi?.init({ version: "2.0", sandbox: true }); this.piReady = true; };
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
      const auth = await window.Pi.authenticate(["username", "payments"], this.handleIncompletePayment);
      this.pioneer = auth.user.username;
      this.piToken = auth.accessToken || "";
      if (auth.user.wallet_address) this.wallet = auth.user.wallet_address;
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
  async loadVault() {
    const r = await fetch("/api/vault");
    if (!r.ok) return;
    const d = await r.json();
    this.spotGram = d.goldUsdPerGram;
    if (d.piUsdRate) this.piUsdRate = Number(d.piUsdRate);
    this.unitUsd = d.unitUsd;
    this.p2pAskUsd = d.unitUsd;
    this.fxRate = d.fxRate || 1;
    this.localCcy = d.localCurrency || "USD";
    this.escrowAddr = d.escrowWallet || "";
    this.bars = d.bars || [];
  }
  async loadOrders() {
    if (!this.pioneer) return;
    const r = await fetch("/api/orders", { headers: this.authHeaders() });
    if (r.ok) { const d = await r.json(); this.orders = d.orders || []; }
  }
  async loadP2p() {
    const r = await fetch("/api/p2p");
    if (r.ok) { const d = await r.json(); this.p2pList = d.listings || []; }
  }
  async loadStaff() {
    if (!this.pioneer) return;
    const r = await fetch("/api/staff", { headers: this.authHeaders() });
    if (r.ok) { const d = await r.json(); this.userRole = d.role || "USER"; this.staffList = d.staff || []; }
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
        item_label: this.tradeSide === "BUY" ? `${(this.buyQty * 0.01).toFixed(3)}g Bullion Buy` : `${(this.buyQty * 0.01).toFixed(3)}g Buyback (${this.payoutNote || "Pi Wallet"})`,
        fulfillment_mode: this.tradeSide === "BUY" ? "WALLET_MINT" : "BUYBACK_PAYOUT",
        tx_hash: txRef
      })
    });
    const data = await res.json();
    await this.loadOrders();
    this.notify(data.order_code ? `Order ${data.order_code} confirmed for @${this.pioneer}!` : `Order Error: ${data.error || "Check logs"}`);
  }
  async handleShopCheckout() {
    if (!this.pioneer) await this.handleLogin();
    if (!this.pioneer) return;
    if (this.fulfillMode === "DELIVERY" && (!this.custName || !this.custPhone || !this.custAddr)) return this.notify("Enter Name, Phone, and Delivery Address.");
    const totalCmx = this.selectedPiece.cmx * this.pieceQty;
    const totalFeeUsd = this.selectedPiece.fee * this.pieceQty;
    const chargeUsd = this.shopPayMode === "REDEEM_CMX" ? totalFeeUsd : totalCmx * this.unitUsd + totalFeeUsd;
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
        tx_hash: txRef
      })
    });
    const data = await res.json();
    await this.loadOrders();
    this.notify(data.order_code ? `Boutique Order Paid & Created: ${data.order_code}` : `Order Error: ${data.error || "Check Neon env"}`);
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
  async updateOrderStatus(id: number, status: string) {
    await fetch("/api/orders", { method: "PATCH", headers: this.authHeaders(), body: JSON.stringify({ id, status }) });
    await this.loadOrders();
  }
  async handleAddBar() {
    const r = await fetch("/api/vault", {
      method: "POST",
      headers: this.authHeaders(),
      body: JSON.stringify({ bar_code: this.newBarCode, serial_number: this.newSerial, refinery: this.newRefinery, grams: this.newGrams })
    });
    if (r.ok) { await this.loadVault(); this.notify("New gold bar added to vault!"); }
  }
  async handleAddStaff() {
    if (!this.newStaffUser.trim()) return;
    await fetch("/api/staff", { method: "POST", headers: this.authHeaders(), body: JSON.stringify({ pi_username: this.newStaffUser }) });
    this.newStaffUser = "";
    await this.loadStaff();
  }
  async handleRemoveStaff(id: number) {
    await fetch("/api/staff", { method: "DELETE", headers: this.authHeaders(), body: JSON.stringify({ id }) });
    await this.loadStaff();
  }
}
export const comex = new ComexStore();
