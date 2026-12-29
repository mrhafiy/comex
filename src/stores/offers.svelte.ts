// Person-to-person gold offers.
import type { P2PListing } from "../types/comex";
import { ui } from "./ui.svelte";
import { session, api } from "./session.svelte";
import { market } from "./market.svelte";

class OffersStore {
  constructor() {
    session.afterSignIn.push(() => this.loadP2p());
  }
  p2pList = $state<P2PListing[]>([]);
  p2pSubTab = $state<"browse" | "post" | "setup">("browse");
  p2pQty = $state(20);
  // Asking price in π for one CMXGOLD. 0 until the seller opens the form or types one.
  p2pAskPi = $state(0);
  p2pDepositRef = $state("");
  depositNote = $state("");
  feeWaived = $state(false);
  payRefInput = $state("");
  loading = $state(false);
  failed = $state(false);
  async loadP2p() {
    this.loading = true;
    const r = await api.get("/api/p2p");
    this.loading = false;
    this.failed = !r.ok;
    if (r.ok) { const d = await r.json(); this.p2pList = d.listings || []; this.depositNote = d.deposit_note || ""; this.feeWaived = Boolean(d.fee_waived); }
  }
  openPostForm() {
    this.p2pSubTab = "post";
    if (!this.p2pAskPi && market.piUsdRate) this.p2pAskPi = Number((market.unitUsd / market.piUsdRate).toFixed(2));
  }
  async handlePostP2p() {
    if (!session.pioneer) await session.handleLogin();
    if (!session.pioneer) return;
    if (!(this.p2pAskPi > 0)) return ui.notify("Enter your price in π.");
    if (!session.wallet.trim()) return ui.notify("Please add your wallet address first.");
    if (!this.p2pDepositRef.trim()) return ui.notify("Send your gold to the COMEX vault first, then add the transfer reference.");
    const res = await api.post("/api/p2p", {
        seller_username: session.pioneer,
        seller_wallet: session.wallet.trim(),
        cmxgold_amount: this.p2pQty,
        price_per_cmx_pi: this.p2pAskPi,
        deposit_tx_hash: this.p2pDepositRef.trim()
      });
    const d = await res.json();
    if (!d.listing_code) return ui.notify(d.error || "Something went wrong. Please try again.");
    this.p2pDepositRef = "";
    await this.loadP2p();
    this.p2pSubTab = "browse";
    ui.notify(`Offer ${d.listing_code} posted.`);
  }
  async handleP2pAction(id: number, action: string) {
    if (!session.pioneer) await session.handleLogin();
    if (!session.pioneer) return;
    const res = await api.patch("/api/p2p", { id, action, actor: session.pioneer, buyer_wallet: session.wallet.trim() || "PI_VERIFIED_WALLET", payment_ref: this.payRefInput || "PAID_CONFIRMED" });
    const d = await res.json();
    if (!res.ok) ui.notify(d.error || "Something went wrong. Please try again.");
    else if (action === "CHECK_PAYMENT") ui.notify("Payment found. Your gold is on its way.");
    await this.loadP2p();
  }
}
export const offers = new OffersStore();
