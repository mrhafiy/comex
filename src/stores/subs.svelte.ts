// Monthly plans paid from the customer's Pi Wallet.
import { ui } from "./ui.svelte";
import { session, api } from "./session.svelte";
import { orderStore } from "./orders.svelte";

export interface PlanOffer { kind: "save" | "store"; planId: number; serviceId: number; pricePi: number; periodSec: number }
export interface MyPlan extends PlanOffer { subId: string; wallet: string; autoRenew: boolean; createdAt: number; endsAt: number; vendorId: number }

const WENT_WRONG = "Something went wrong. Please try again.";
const isWallet = (w: string) => /^G[A-Z2-7]{55}$/.test(w);
// Pi lets an approval run for a little under 180 days.
const periodsFor = (periodSec: number) => String(Math.max(1, Math.floor((170 * 86400) / periodSec)));

export const everyText = (periodSec: number) =>
  periodSec === 604800 ? "a week" : periodSec === 2629746 ? "a month" : `every ${Math.round(periodSec / 86400)} days`;
export const dayText = (sec: number) => new Date(sec * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

class SubStore {
  offers = $state<PlanOffer[]>([]);
  mine = $state<MyPlan[]>([]);
  checking = $state(false);
  busy = $state(false);

  offer(kind: "save" | "store", planId: number) {
    return this.offers.find((o) => o.kind === kind && o.planId === planId);
  }

  // The running plan, or one still waiting to renew.
  plan(kind: "save" | "store", planId: number, vendorId = 0) {
    return this.mine.find((p) => p.kind === kind && p.planId === planId && p.vendorId === vendorId && (p.autoRenew || p.endsAt * 1000 > Date.now()));
  }

  async load() {
    try {
      const r = await api.post("/api/payment", { action: "subs" });
      if (!r.ok) return;
      const d = await r.json();
      this.offers = d.offers || [];
      this.mine = d.mine || [];
      this.checking = Boolean(d.waiting || d.unread);
      if (d.added > 0) {
        ui.notify("Your plan payment has been added to your gold savings.");
        await Promise.all([orderStore.loadOrders(), session.loadMyProfile()]);
      }
    } catch {}
  }

  private wallet() {
    const sdk = window.Pi?.SmartContract?.Subscription;
    if (!sdk) ui.notify("Please open in the latest Pi Browser to use monthly plans.");
    return sdk;
  }

  private async run(work: (sdk: PiSubscriptionSdk) => Promise<unknown>, done: string) {
    const sdk = this.wallet();
    if (!sdk || this.busy) return false;
    this.busy = true;
    try {
      await work(sdk);
      await this.load();
      ui.notify(done);
      return true;
    } catch (e) {
      console.error("plan", e);
      ui.notify(WENT_WRONG);
      return false;
    } finally {
      this.busy = false;
    }
  }

  async subscribe(offer: PlanOffer, vendorId = 0) {
    if (!session.pioneer) await session.handleLogin();
    if (!session.pioneer) return false;
    const wallet = session.wallet.trim();
    if (!isWallet(wallet)) { ui.notify("Add your wallet under My Details first."); return false; }
    return this.run(async (sdk) => {
      const r = await api.post("/api/payment", { action: "sub_start", serviceId: offer.serviceId, wallet, vendor_id: vendorId });
      if (!r.ok) throw new Error((await r.json()).error || WENT_WRONG);
      await sdk.subscribe(wallet, String(offer.serviceId), true, periodsFor(offer.periodSec));
    }, "You're subscribed.");
  }

  stop(p: MyPlan) {
    return this.run((sdk) => sdk.cancel(p.wallet, p.subId), `Stopped. Your plan stays until ${dayText(p.endsAt)}.`);
  }

  resume(p: MyPlan) {
    return this.run((sdk) => sdk.toggleAutoRenew(p.wallet, p.subId, periodsFor(p.periodSec)), "Your plan will renew again.");
  }

  extend(p: MyPlan) {
    return this.run((sdk) => sdk.extendSubscription(p.wallet, p.subId, periodsFor(p.periodSec)), "Your plan is extended.");
  }

  // Owner only: collect the renewals that are due, then add them to customers' savings.
  async collect() {
    const ask = async () => {
      const r = await api.post("/api/payment", { action: "sub_collect" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || WENT_WRONG);
      return d as { merchant: string; added: number; services: { serviceId: number; due: number; total: number }[] };
    };
    const sdk = this.wallet();
    if (!sdk || this.busy) return;
    this.busy = true;
    try {
      const before = await ask();
      const due = before.services.filter((s) => s.due > 0);
      for (const s of due) {
        for (let offset = 0; offset < s.total; offset += 20) {
          await sdk.process(before.merchant, String(s.serviceId), String(offset), "20");
        }
      }
      const added = before.added + (due.length ? (await ask()).added : 0);
      ui.notify(due.length || added ? `Renewals collected. Payments added: ${added}.` : "No renewals are due.");
    } catch (e) {
      console.error("collect", e);
      ui.notify("Collecting didn't finish. Use the Pi Wallet that receives your plan payments.");
    } finally {
      this.busy = false;
    }
  }
}
export const subs = new SubStore();
