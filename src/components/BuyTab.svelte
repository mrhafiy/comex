<script lang="ts">
  import HelpLink from "./HelpLink.svelte";
  import { currencyOptions } from "../lib/currencies";
  import CopyButton from "./CopyButton.svelte";
  import SelectSheet from "./SelectSheet.svelte";
  import { ui } from "../stores/ui.svelte";
  import { session } from "../stores/session.svelte";
  import { market } from "../stores/market.svelte";
  import { orderStore } from "../stores/orders.svelte";
  import { offers } from "../stores/offers.svelte";
  import { shop } from "../stores/shop.svelte";
  import { trade } from "../stores/trade.svelte";
  import { AUTOSAVE_PLANS } from "../lib/comexCatalog";
  import { piFromUsd } from "../lib/money";
  import { untrack } from "svelte";
  import { subs } from "../stores/subs.svelte";
  import SavingsPlan from "./SavingsPlan.svelte";

  let tradeModal = $state(false);
  let subModal = $state(false);
  let showAdv = $state(false);

  const unitRate = $derived(trade.tradeSide === "BUY" ? market.unitUsd : market.buybackUsd);
  const estTotal = $derived(trade.buyQty * unitRate);
  const goalPct = $derived(Math.min(100, Math.round((orderStore.mySavedGrams / trade.goalGrams) * 100)));
  const activePlan = $derived(AUTOSAVE_PLANS.find((p) => p.serviceId === trade.selectedPlanId) || AUTOSAVE_PLANS[1]);
  // Monthly plans show only when the owner has set them up; sign-in loads the customer's own.
  $effect(() => {
    void session.pioneer;
    untrack(() => subs.load());
  });
  const hasMonthly = $derived(subs.offers.some((o) => o.kind === "save"));
  const inPi = (usd: number) => (market.piUsdRate ? piFromUsd(usd, market.piUsdRate).toFixed(2) + " π" : "… π");
</script>

<HelpLink topic="buy" />
<div class="vault-hero">
  {#await import("./GoldBar3D.svelte")}
    <div style="height:150px;display:flex;align-items:center;justify-content:center;color:#d97706;font-size:0.75rem;letter-spacing:0.08em;">999.9 BULLION VAULT</div>
  {:then { default: GoldBar3D }}
    <GoldBar3D />
  {/await}
  <div style="text-align: center;">
    <div class="price-eyebrow">999 Gold Savings • 0.01g Unit</div>
    <div class="price-main">
      ${market.unitUsd.toFixed(2)} <span style="font-size: 1rem; -webkit-text-fill-color: #cbd5e1;">USD</span>
    </div>
    <div class="price-sub">
      {market.fmtLocal(market.unitUsd)} {market.localCcy !== "USD" ? "•" : ""} Spot ${market.spotGram.toFixed(2)}/g
    </div>
    {#if !market.liveFeed}
      <div class="price-sub">Live price is unavailable. Showing our reference price.</div>
    {/if}
    {#if market.piUsdRate}
      <div class="price-sub">≈ {inPi(market.unitUsd)} for 0.01g • 1 π = ${market.piUsdRate.toFixed(4)}</div>
    {:else if market.piDown}
      <div class="price-sub">Pi price is unavailable. Please try again shortly.</div>
    {/if}
  </div>
  <div class="metrics">
    <div class="metric-box"><span>999 Gold (24K)</span><strong>${market.spotGram.toFixed(2)}/g</strong></div>
    <div class="metric-box"><span>916 Jewellery (22K)</span><strong>${(market.spotGram * 0.935).toFixed(2)}/g</strong></div>
  </div>
</div>

<div class="panel">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
    <div class="panel-head" style="margin-bottom: 0;">My Gold Savings Goal</div>
    <div style="display: flex; gap: 6px;">
      {#each [1, 5, 10] as g}
        <button
          class="act-btn"
          style="background: {trade.goalGrams === g ? '#064e3b' : '#e7dec8'}; color: {trade.goalGrams === g ? '#fef3c7' : '#44403c'};"
          onclick={() => (trade.goalGrams = g)}
        >
          {g}g
        </button>
      {/each}
    </div>
  </div>
  <div style="font-size: 0.78rem; color: #57534e; margin-bottom: 8px;">
    Accumulated: <strong style="color: #064e3b;">{orderStore.mySavedGrams.toFixed(3)}g</strong> / <strong>{trade.goalGrams.toFixed(2)}g</strong> ({goalPct}%)
  </div>
  <div style="width: 100%; height: 10px; background: #efe7d6; border-radius: 999px; overflow: hidden;">
    <div style="width: {goalPct}%; height: 100%; background: linear-gradient(90deg, #065f46, #d97706); transition: width 0.3s ease;"></div>
  </div>

  {#if orderStore.mySavedGrams >= 1}
    <div style="margin-top: 12px; padding-top: 10px; border-top: 1px solid #ede4d3;">
      <div style="font-size: 0.72rem; font-weight: 700; color: #064e3b; margin-bottom: 8px;">
        🎉 {orderStore.mySavedGrams.toFixed(2)}g Matured — Choose Exit Path:
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px;">
        <button type="button" class="act-btn" style="padding: 8px 4px;" onclick={() => ui.go("shop")}>Redeem 1g</button>
        <button type="button" class="act-btn" style="padding: 8px 4px; background: #fef3c7; color: #92400e;" onclick={() => { trade.tradeSide = "SELL"; tradeModal = true; }}>Sell Back</button>
        <button type="button" class="act-btn" style="padding: 8px 4px; background: #e7dec8; color: #1c1917;" onclick={() => ui.go("p2p")}>List P2P</button>
      </div>
    </div>
  {/if}
</div>

{#if hasMonthly}
  <SavingsPlan />
{:else}
<div class="panel">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
    <div class="panel-head" style="margin-bottom: 0;">Gold Savings</div>
    <span class="tag-verified">ONE PAYMENT</span>
  </div>
  <div style="font-size: 0.74rem; color: #57534e; margin-bottom: 12px; line-height: 1.4;">
    Add to your 999 gold savings whenever you like.
  </div>
  <div class="seg-grid" style="grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 12px;">
    {#each AUTOSAVE_PLANS as plan (plan.serviceId)}
      <button
        type="button"
        class="seg-btn {trade.selectedPlanId === plan.serviceId ? 'active' : ''}"
        style="padding: 10px 6px;"
        onclick={() => (trade.selectedPlanId = plan.serviceId)}
      >
        <div style="font-size: 0.86rem; font-weight: 700;">{inPi(plan.cmxMonthly * market.unitUsd)}</div>
        <div style="font-size: 0.66rem; color: #b45309; margin-top: 2px;">+{plan.gramsMonthly}g ({plan.cmxMonthly} CMX)</div>
      </button>
    {/each}
  </div>

  <div class="quote-strip" style="margin-bottom: 12px;">
    <span>1g Milestone: <strong>{activePlan.monthsTo1g} saves</strong></span>
    <span>You pay: <strong>{inPi(activePlan.cmxMonthly * market.unitUsd)}</strong></span>
  </div>

  <button
    type="button"
    class="cta-gold"
    style="background: linear-gradient(135deg, #065f46 0%, #022c22 100%); color: #fef3c7; border: 1px solid #d97706;"
    onclick={() => (subModal = true)}
  >
    {trade.activeSubServiceId === activePlan.serviceId ? "✓ Saved" : "Save Now"}
  </button>
</div>
{/if}

<div class="panel">
  <div class="seg-grid" style="grid-template-columns: 1fr 1fr; margin-bottom: 14px;">
    <button type="button" class="seg-btn {trade.tradeSide === 'BUY' ? 'active' : ''}" onclick={() => (trade.tradeSide = "BUY")}>Buy Gold</button>
    <button type="button" class="seg-btn {trade.tradeSide === 'SELL' ? 'active' : ''}" onclick={() => (trade.tradeSide = "SELL")}>Sell Back (-3%)</button>
  </div>
  <div class="seg-grid">
    {#each [1, 10, 50, 100] as q}
      <button type="button" class="seg-btn {trade.buyQty === q ? 'active' : ''}" onclick={() => (trade.buyQty = q)}>
        {(q * 0.01).toFixed(2)}g<br /><span style="font-size: 0.66rem; color: #94a3b8;">{q} CMX</span>
      </button>
    {/each}
  </div>
  <div class="quote-strip">
    <span>Allocation: <strong>{(trade.buyQty * 0.01).toFixed(2)}g ({trade.buyQty} CMX)</strong></span>
    <span>Est. Value: <strong>${estTotal.toFixed(2)} {market.fmtLocal(estTotal)}</strong></span>
  </div>
  <button class="cta-gold" onclick={() => (tradeModal = true)}>
    {trade.tradeSide === "BUY" ? `Buy ${(trade.buyQty * 0.01).toFixed(2)}g Gold` : `Sell Back ${(trade.buyQty * 0.01).toFixed(2)}g Gold`}
  </button>
</div>

{#if tradeModal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) tradeModal = false; }}>
    <div class="modal-sheet">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
        <div class="panel-head" style="margin-bottom: 0;">
          {trade.tradeSide === "BUY" ? "Buy Gold" : "Sell Gold"}
        </div>
        <button class="act-btn" style="background: #e7dec8; color: #44403c;" onclick={() => (tradeModal = false)}>Close</button>
      </div>

      <div style="margin-bottom: 10px;">
        <label for="buy-store">Store / Shop</label>
        <SelectSheet title="Choose Store" bind:value={shop.selectedAutoSaveVendor} options={[{ value: shop.selectedAutoSaveVendor === "COMEX_VAULT" ? "COMEX_VAULT" : "", label: "COMEX Vault (Direct Reserve)" }, ...shop.verifiedVendors.map((v) => ({ value: v.slug, label: v.shop_name, sub: v.city || "Verified Vendor" }))]} />
      </div>

      <label for="buy-qty">Custom Quantity (1 CMXGOLD = 0.01g)</label>
      <input id="buy-qty" type="number" bind:value={trade.buyQty} min="1" step="1" />

      {#if trade.tradeSide === "SELL"}
        <label for="payout-note">Pi Wallet / Pioneer Payout (π Only)</label>
        <input id="payout-note" bind:value={trade.payoutNote} placeholder="e.g. @pioneer_username or G... Pi Wallet" />
        <div style="font-size: 0.72rem; color: #57534e; margin-bottom: 8px; word-break: break-all;">
          First send {trade.buyQty} CMXGOLD to <strong>{market.escrowAddr}</strong> <CopyButton text={market.escrowAddr} />
          {#if offers.depositNote} with the note <strong>{offers.depositNote}</strong>{/if}
        </div>
        <label for="sell-ref">Transfer reference</label>
        <input id="sell-ref" bind:value={trade.p2pDepositTx} placeholder="Paste reference" />
      {/if}

      <div style="margin-bottom: 12px;">
        <button type="button" onclick={() => (showAdv = !showAdv)} style="background: none; border: none; color: #065f46; font-size: 0.72rem; font-weight: 600; cursor: pointer; padding: 0;">
          {showAdv ? "▾ Hide wallet" : "▸ Change wallet"}
        </button>
      </div>

      {#if showAdv}
        <label for="adv-wallet">Pi Wallet Address (G...)</label>
        <input id="adv-wallet" bind:value={session.wallet} placeholder="Auto-linked to your Pi Wallet" />
      {/if}

      <div class="cost-list">
        <div><span>Gold ({(trade.buyQty * 0.01).toFixed(2)}g)</span><span>${(trade.buyQty * market.unitUsd).toFixed(2)}</span></div>
        {#if trade.tradeSide === "SELL"}
          <div><span>Sell-back difference</span><span>-${(trade.buyQty * (market.unitUsd - market.buybackUsd)).toFixed(2)}</span></div>
        {/if}
        <div class="total"><span>{trade.tradeSide === "BUY" ? "Total" : "You get"}</span><span>{inPi(estTotal)}</span></div>
        <div><small>About ${estTotal.toFixed(2)} {market.fmtLocal(estTotal)}</small></div>
      </div>

      <button class="cta-gold" onclick={() => { tradeModal = false; trade.handleBuy(); }}>
        {!session.pioneer ? "Sign In" : trade.tradeSide === "BUY" ? "Pay Now" : "Confirm Sale"}
      </button>
    </div>
  </div>
{/if}

{#if subModal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) subModal = false; }}>
    <div class="modal-sheet">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
        <div class="panel-head" style="margin-bottom: 0;">Gold Savings</div>
        <button type="button" class="act-btn" style="background: #e7dec8; color: #44403c;" onclick={() => (subModal = false)}>Close</button>
      </div>
      <div style="margin-bottom: 12px;">
        <label for="autosave-store" style="display: block; font-size: 0.7rem; font-weight: 700; color: #57534e; margin-bottom: 4px; text-transform: uppercase;">
          Store / Shop
        </label>
        <SelectSheet title="Choose Store" bind:value={shop.selectedAutoSaveVendor} options={[{ value: shop.selectedAutoSaveVendor === "COMEX_VAULT" ? "COMEX_VAULT" : "", label: "COMEX Vault (Direct Reserve)" }, ...shop.verifiedVendors.map((v) => ({ value: v.slug, label: v.shop_name, sub: v.city || "Verified Vendor" }))]} />
      </div>
      <div style="margin-bottom: 10px;">
        <span style="display: block; font-size: 0.7rem; font-weight: 700; color: #57534e; margin-bottom: 4px; text-transform: uppercase;">Show prices in</span>
        <SelectSheet title="Show prices in" value={market.localCcy} options={currencyOptions(market.localCcy)} onchange={(c) => market.loadVault(c)} />
      </div>
      <div class="quote-strip" style="margin-bottom: 14px;">
        <span>You get <strong>{activePlan.gramsMonthly}g</strong></span>
        <span><strong>{inPi(activePlan.cmxMonthly * market.unitUsd)}</strong></span>
      </div>
      <button
        type="button"
        class="cta-gold"
        style="background: linear-gradient(135deg, #065f46 0%, #022c22 100%); color: #fef3c7; border: 1px solid #d97706;"
        onclick={async () => { await trade.handleSubscribe(activePlan); subModal = false; }}
      >
        {session.pioneer ? "Pay Now" : "Sign In"}
      </button>
    </div>
  </div>
{/if}
