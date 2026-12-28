import type { GoldBar } from "../types/comex";
import { RULES } from "../lib/money";
import { ui } from "./ui.svelte";
import { api } from "./session.svelte";

class MarketStore {
  afterLoad: Array<() => void> = [];
  bars = $state<GoldBar[]>([]);
  spotGram = $state(117.05);
  piUsdRate = $state(1.0);
  unitUsd = $state(1.17);
  fxRate = $state(1);
  localCcy = $state("USD");
  escrowAddr = $state("GAKTT32OLPS5Y6OG6UEJN6624PMS4J4SP75LLDQS5ASABEER5PQZPLK3");
  newBarCode = $state("BAR003");
  newSerial = $state("LBMA-9999-MY03");
  newRefinery = $state("PAMP Suisse 999.9");
  newGrams = $state(10);
  buybackUsd = $derived(Number((this.unitUsd * RULES.buybackRate).toFixed(2)));
  totalGrams = $derived(this.bars.reduce((a, b) => a + Number(b.grams), 0));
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
  chosenCcy = "";
  async loadVault(ccy?: string) {
    if (ccy) this.chosenCcy = ccy;
    const q = this.chosenCcy ? "?ccy=" + encodeURIComponent(this.chosenCcy) : "";
    const r = await api.get("/api/vault" + q);
    if (!r.ok) return;
    const d = await r.json();
    this.spotGram = Number(d.goldUsdPerGram) || 117.05;
    if (d.piUsdRate) this.piUsdRate = Number(d.piUsdRate);
    this.unitUsd = Number(d.usdPerToken) || 1.17;
    if (d.fxRate) this.fxRate = Number(d.fxRate);
    if (d.localCcy) this.localCcy = d.localCcy;
    if (d.distributorPublic) this.escrowAddr = d.distributorPublic;
    this.bars = d.bars || [];
    for (const update of this.afterLoad) update();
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
    }
  }
}
export const market = new MarketStore();
