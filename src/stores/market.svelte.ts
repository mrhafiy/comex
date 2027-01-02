import type { GoldBar } from "../types/comex";
import { RULES, piFromUsd } from "../lib/money";
import { ui } from "./ui.svelte";
import { api } from "./session.svelte";

/** The currency this person picked before. Empty means follow where they are. */
function savedCcy(): string {
  try { return localStorage.getItem("cmx_ccy") || ""; } catch { return ""; }
}

class MarketStore {
  afterLoad: Array<() => void> = [];
  bars = $state<GoldBar[]>([]);
  spotGram = $state(117.05);
  // US dollars for 1 Pi. 0 until known, and nothing can be bought without it.
  piUsdRate = $state(0);
  piDown = $state(false);
  unitUsd = $state(1.17);
  liveFeed = $state(true);
  fxRate = $state(1);
  localCcy = $state("USD");
  escrowAddr = $state("GAKTT32OLPS5Y6OG6UEJN6624PMS4J4SP75LLDQS5ASABEER5PQZPLK3");
  newBarCode = $state("BAR003");
  newSerial = $state("");
  newRefinery = $state("PAMP Suisse 999.9");
  newGrams = $state(10);
  buybackUsd = $derived(Number((this.unitUsd * RULES.buybackRate).toFixed(2)));
  totalGrams = $derived(this.bars.reduce((a, b) => a + Number(b.grams), 0));
  /** A dollar amount in Pi at today's rate. */
  fmtPi = (usd: number): string => (this.piUsdRate ? `${piFromUsd(usd, this.piUsdRate).toFixed(2)} π` : "… π");
  fmtLocal = (usd: number): string => {
    if (this.localCcy === "USD") return "";
    return (
      "≈ " +
      new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: this.localCcy,
        maximumFractionDigits: 2
      }).format(usd * this.fxRate)
    );
  };
  chosenCcy = savedCcy();
  async loadVault(ccy?: string, fresh = false) {
    if (ccy) {
      this.chosenCcy = ccy;
      try { localStorage.setItem("cmx_ccy", ccy); } catch {}
    }
    const q = new URLSearchParams();
    if (this.chosenCcy) q.set("ccy", this.chosenCcy);
    // A new address each time skips the stored copy.
    if (fresh) q.set("now", String(Date.now()));
    const query = q.toString();
    const r = await api.get("/api/vault" + (query ? "?" + query : ""));
    if (!r.ok) return;
    const d = await r.json();
    this.spotGram = Number(d.goldUsdPerGram) || 117.05;
    if ("piUsdRate" in d) {
      this.piUsdRate = Number(d.piUsdRate) || 0;
      this.piDown = !this.piUsdRate;
    }
    this.unitUsd = Number(d.usdPerToken) || 1.17;
    this.liveFeed = d.liveFeed !== false;
    if (d.fxRate) this.fxRate = Number(d.fxRate);
    if (d.localCcy) this.localCcy = d.localCcy;
    if (d.distributorPublic) this.escrowAddr = d.distributorPublic;
    this.bars = d.bars || [];
    for (const update of this.afterLoad) update();
  }
  checkingPrice = false;
  // Called right before a payment: false means it got dearer, so show the new price first.
  async priceStillHolds() {
    const usd = this.unitUsd;
    const rate = this.piUsdRate;
    this.checkingPrice = true;
    try {
      await this.loadVault(undefined, true);
    } finally {
      this.checkingPrice = false;
    }
    // Pi's price moves all day, so only a rise of more than 1% in the Pi total stops the payment.
    const piDearer = rate > 0 && this.piUsdRate > 0 && this.unitUsd / this.piUsdRate > (usd / rate) * 1.01;
    return this.unitUsd <= usd && !piDearer;
  }
  async handleAddBar() {
    const r = await api.post("/api/vault", {
      bar_code: this.newBarCode,
      serial_number: this.newSerial,
      refinery: this.newRefinery,
      grams: this.newGrams
    });
    if (r.ok) {
      await this.loadVault();
      ui.notify("New gold bar added to vault!");
    } else {
      ui.notify(r.data.error || "Something went wrong. Please try again.");
    }
  }
}
export const market = new MarketStore();
