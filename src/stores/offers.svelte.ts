// Person-to-person gold offers.
import type { P2PListing } from "../types/comex";
import { ui } from "./ui.svelte";
import { session, api } from "./session.svelte";
import { market } from "./market.svelte";

class OffersStore {
  constructor() {
    session.afterSignIn.push(() => this.loadP2p());
    market.afterLoad.push(() => { this.p2pAskUsd = market.unitUsd; });
  }
  p2pList = $state<P2PListing[]>([]);
  p2pSubTab = $state<"browse" | "post" | "setup">("browse");
  p2pQty = $state(20);
  p2pAskUsd = $state(1.18);
  p2pPayMethod = $state("Pi Wallet Transfer (Global)");
  p2pPayDetails = $state("");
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
  async handlePostP2p() {
    if (!session.pioneer) await session.handleLogin();
    if (!session.pioneer) return;
    if (!this.p2pPayDetails.trim()) return ui.notify("Enter your DuitNow / Bank / Pi payout details.");
    if (!this.p2pDepositRef.trim()) return ui.notify("Send your gold to the COMEX vault first, then add the transfer reference.");
    const res = await api.post("/api/p2p", {
        seller_username: session.pioneer,
        seller_wallet: session.wallet.trim() || "PI_VERIFIED_WALLET",
        cmxgold_amount: this.p2pQty,
        price_per_cmx_usd: this.p2pAskUsd,
        currency: market.localCcy,
        payment_method: this.p2pPayMethod,
        payment_details: this.p2pPayDetails,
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
    await this.loadP2p();
  }
}
export const offers = new OffersStore();
