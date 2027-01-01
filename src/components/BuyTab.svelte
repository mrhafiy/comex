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
    <div class="u-flex u-items-center u-fs-75" style="height:150px; justify-content:center; color:var(--amber); letter-spacing:0.08em;">999.9 BULLION VAULT</div>
  {:then { default: GoldBar3D }}
    <GoldBar3D />
  {/await}
  <div class="u-center">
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
  <div class="u-row-between u-mb-8">
    <div class="panel-head u-mb-0">My Gold Savings Goal</div>
    <div class="u-flex u-gap-6">
      {#each [1, 5, 10] as g}
        <button
          class="act-btn"
          style="background: {trade.goalGrams === g ? 'var(--green)' : 'var(--line)'}; color: {trade.goalGrams === g ? 'var(--gold-tint)' : 'var(--ink-soft)'};"
          onclick={() => (trade.goalGrams = g)}
        >
          {g}g
        </button>
      {/each}
    </div>
  </div>
  <div class="u-mb-8 u-fs-78 u-text-soft">
    Accumulated: <strong class="u-green">{orderStore.mySavedGrams.toFixed(3)}g</strong> / <strong>{trade.goalGrams.toFixed(2)}g</strong> ({goalPct}%)
  </div>
  <div style="width: 100%; height: 10px; background: #efe7d6; border-radius: 999px; overflow: hidden;">
    <div style="width: {goalPct}%; height: 100%; background: linear-gradient(90deg, var(--green-soft), var(--amber)); transition: width 0.3s ease;"></div>
  </div>

  {#if orderStore.mySavedGrams >= 1}
    <div class="u-mt-12" style="padding-top:10px; border-top:1px solid #ede4d3;">
      <div class="u-mb-8 u-fs-72 u-bold u-green">
        🎉 {orderStore.mySavedGrams.toFixed(2)}g Matured — Choose Exit Path:
      </div>
      <div class="u-grid-3 u-gap-6">
        <button type="button" class="act-btn" style="padding: 8px 4px;" onclick={() => ui.go("shop")}>Redeem 1g</button>
        <button type="button" class="act-btn u-bronze" style="padding:8px 4px; background:var(--gold-tint);" onclick={() => { trade.tradeSide = "SELL"; tradeModal = true; }}>Sell Back</button>
        <button type="button" class="act-btn u-ink" style="padding:8px 4px; background:var(--line);" onclick={() => ui.go("p2p")}>List P2P</button>
      </div>
    </div>
  {/if}
</div>

{#if hasMonthly}
  <SavingsPlan />
{:else}
<div class="panel" data-tour="buy-plan">
  <div class="u-row-between u-mb-6">
    <div class="panel-head u-mb-0">Gold Savings</div>
    <span class="tag-verified">ONE PAYMENT</span>
  </div>
  <div class="u-mb-12 u-fs-74 u-text-soft" style="line-height:1.4;">
    Add to your 999 gold savings whenever you like.
  </div>
  <div class="seg-grid u-gap-8 u-mb-12" style="grid-template-columns:1fr 1fr 1fr;">
    {#each AUTOSAVE_PLANS as plan (plan.serviceId)}
      <button
        type="button"
        class="seg-btn {trade.selectedPlanId === plan.serviceId ? 'active' : ''}"
        style="padding: 10px 6px;"
        onclick={() => (trade.selectedPlanId = plan.serviceId)}
      >
        <div class="item-title">{inPi(plan.cmxMonthly * market.unitUsd)}</div>
        <div class="u-mt-2 u-fs-66 u-gold">+{plan.gramsMonthly}g ({plan.cmxMonthly} CMX)</div>
      </button>
    {/each}
  </div>

  <div class="quote-strip u-mb-12">
    <span>1g Milestone: <strong>{activePlan.monthsTo1g} saves</strong></span>
    <span>You pay: <strong>{inPi(activePlan.cmxMonthly * market.unitUsd)}</strong></span>
  </div>

  <button
    type="button"
    class="cta-gold green-card"
    onclick={() => (subModal = true)}
  >
    {trade.activeSubServiceId === activePlan.serviceId ? "✓ Saved" : "Save Now"}
  </button>
</div>
{/if}

<div class="panel">
  <div class="seg-grid u-cols-2 u-mb-14" data-tour="buy-side">
    <button type="button" class="seg-btn {trade.tradeSide === 'BUY' ? 'active' : ''}" onclick={() => (trade.tradeSide = "BUY")}>Buy Gold</button>
    <button type="button" class="seg-btn {trade.tradeSide === 'SELL' ? 'active' : ''}" onclick={() => (trade.tradeSide = "SELL")}>Sell Back (-3%)</button>
  </div>
  <div class="seg-grid" data-tour="buy-qty">
    {#each [1, 10, 50, 100] as q}
      <button type="button" class="seg-btn {trade.buyQty === q ? 'active' : ''}" onclick={() => (trade.buyQty = q)}>
        {(q * 0.01).toFixed(2)}g<br /><span class="u-fs-66" style="color:#94a3b8;">{q} CMX</span>
      </button>
    {/each}
  </div>
  <div class="quote-strip">
    <span>Allocation: <strong>{(trade.buyQty * 0.01).toFixed(2)}g ({trade.buyQty} CMX)</strong></span>
    <span>Est. Value: <strong>${estTotal.toFixed(2)} {market.fmtLocal(estTotal)}</strong></span>
  </div>
  <button class="cta-gold" data-tour="buy-go" onclick={() => (tradeModal = true)}>
    {trade.tradeSide === "BUY" ? `Buy ${(trade.buyQty * 0.01).toFixed(2)}g Gold` : `Sell Back ${(trade.buyQty * 0.01).toFixed(2)}g Gold`}
  </button>
</div>

{#if tradeModal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) tradeModal = false; }}>
    <div class="modal-sheet">
      <div class="u-row-between u-mb-14">
        <div class="panel-head u-mb-0">
          {trade.tradeSide === "BUY" ? "Buy Gold" : "Sell Gold"}
        </div>
        <button class="act-btn btn-quiet" data-tour="close" onclick={() => (tradeModal = false)}>Close</button>
      </div>

      <div class="u-mb-10">
        <label for="buy-store">Store / Shop</label>
        <SelectSheet title="Choose Store" bind:value={shop.selectedAutoSaveVendor} options={[{ value: shop.selectedAutoSaveVendor === "COMEX_VAULT" ? "COMEX_VAULT" : "", label: "COMEX Vault (Direct Reserve)" }, ...shop.verifiedVendors.map((v) => ({ value: v.slug, label: v.shop_name, sub: v.city || "Verified Vendor" }))]} />
      </div>

      <label for="buy-qty">Custom Quantity (1 CMXGOLD = 0.01g)</label>
      <input id="buy-qty" type="number" bind:value={trade.buyQty} min="1" step="1" />

      {#if trade.tradeSide === "SELL"}
        <label for="payout-note">Pi Wallet / Pioneer Payout (π Only)</label>
        <input id="payout-note" bind:value={trade.payoutNote} placeholder="e.g. @pioneer_username or G... Pi Wallet" />
        <div class="u-mb-8 u-fs-72 u-break u-text-soft">
          First send {trade.buyQty} CMXGOLD to <strong>{market.escrowAddr}</strong> <CopyButton text={market.escrowAddr} />
          {#if offers.depositNote} with the note <strong>{offers.depositNote}</strong>{/if}
        </div>
        <label for="sell-ref">Transfer reference</label>
        <input id="sell-ref" bind:value={trade.p2pDepositTx} placeholder="Paste reference" />
      {/if}

      <div class="u-mb-12">
        <button type="button" onclick={() => (showAdv = !showAdv)} class="u-fs-72 u-semibold u-green-soft" style="background:none; border:none; cursor:pointer; padding:0;">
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

      <button class="cta-gold" data-tour="trade-pay" onclick={() => { tradeModal = false; trade.handleBuy(); }}>
        {!session.pioneer ? "Sign In" : trade.tradeSide === "BUY" ? "Pay Now" : "Confirm Sale"}
      </button>
    </div>
  </div>
{/if}

{#if subModal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) subModal = false; }}>
    <div class="modal-sheet">
      <div class="u-row-between u-mb-12">
        <div class="panel-head u-mb-0">Gold Savings</div>
        <button type="button" class="act-btn btn-quiet" onclick={() => (subModal = false)}>Close</button>
      </div>
      <div class="u-mb-12">
        <label for="autosave-store" class="u-block u-mb-4 u-fs-70 u-bold u-upper u-text-soft">
          Store / Shop
        </label>
        <SelectSheet title="Choose Store" bind:value={shop.selectedAutoSaveVendor} options={[{ value: shop.selectedAutoSaveVendor === "COMEX_VAULT" ? "COMEX_VAULT" : "", label: "COMEX Vault (Direct Reserve)" }, ...shop.verifiedVendors.map((v) => ({ value: v.slug, label: v.shop_name, sub: v.city || "Verified Vendor" }))]} />
      </div>
      <div class="u-mb-10">
        <span class="u-block u-mb-4 u-fs-70 u-bold u-upper u-text-soft">Show prices in</span>
        <SelectSheet title="Show prices in" value={market.localCcy} options={currencyOptions(market.localCcy)} onchange={(c) => market.loadVault(c)} />
      </div>
      <div class="quote-strip u-mb-14">
        <span>You get <strong>{activePlan.gramsMonthly}g</strong></span>
        <span><strong>{inPi(activePlan.cmxMonthly * market.unitUsd)}</strong></span>
      </div>
      <button
        type="button"
        class="cta-gold green-card"
        onclick={async () => { await trade.handleSubscribe(activePlan); subModal = false; }}
      >
        {session.pioneer ? "Pay Now" : "Sign In"}
      </button>
    </div>
  </div>
{/if}
