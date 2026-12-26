<script lang="ts">
  import { comex, AUTOSAVE_PLANS } from "../stores/comex.svelte";
  import GoldBar3D from "./GoldBar3D.svelte";

  let tradeModal = $state(false);
  let subModal = $state(false);
  let showAdv = $state(false);

  const unitRate = $derived(comex.tradeSide === "BUY" ? comex.unitUsd : comex.buybackUsd);
  const estTotal = $derived(comex.buyQty * unitRate);
  const goalPct = $derived(Math.min(100, Math.round((comex.mySavedGrams / comex.goalGrams) * 100)));
  const activePlan = $derived(AUTOSAVE_PLANS.find((p) => p.serviceId === comex.selectedPlanId) || AUTOSAVE_PLANS[1]);
</script>

<div class="vault-hero">
  <GoldBar3D />
  <div style="text-align: center;">
    <div class="price-eyebrow">999 Gold Savings • 0.01g Unit</div>
    <div class="price-main">
      ${comex.unitUsd.toFixed(2)} <span style="font-size: 1rem; -webkit-text-fill-color: #cbd5e1;">USD</span>
    </div>
    <div class="price-sub">
      {comex.fmtLocal(comex.unitUsd)} {comex.localCcy !== "USD" ? "•" : ""} Spot ${comex.spotGram.toFixed(2)}/g
    </div>
  </div>
  <div class="metrics">
    <div class="metric-box"><span>999 Gold (24K)</span><strong>${comex.spotGram.toFixed(2)}/g</strong></div>
    <div class="metric-box"><span>916 Jewellery (22K)</span><strong>${(comex.spotGram * 0.935).toFixed(2)}/g</strong></div>
  </div>
</div>

<div class="panel">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
    <div class="panel-head" style="margin-bottom: 0;">My Gold Savings Goal</div>
    <div style="display: flex; gap: 6px;">
      {#each [1, 5, 10] as g}
        <button
          class="act-btn"
          style="background: {comex.goalGrams === g ? '#064e3b' : '#e7dec8'}; color: {comex.goalGrams === g ? '#fef3c7' : '#44403c'};"
          onclick={() => (comex.goalGrams = g)}
        >
          {g}g
        </button>
      {/each}
    </div>
  </div>
  <div style="font-size: 0.78rem; color: #57534e; margin-bottom: 8px;">
    Accumulated: <strong style="color: #064e3b;">{comex.mySavedGrams.toFixed(3)}g</strong> / <strong>{comex.goalGrams.toFixed(2)}g</strong> ({goalPct}%)
  </div>
  <div style="width: 100%; height: 10px; background: #efe7d6; border-radius: 999px; overflow: hidden;">
    <div style="width: {goalPct}%; height: 100%; background: linear-gradient(90deg, #065f46, #d97706); transition: width 0.3s ease;"></div>
  </div>

  {#if comex.mySavedGrams >= 1}
    <div style="margin-top: 12px; padding-top: 10px; border-top: 1px solid #ede4d3;">
      <div style="font-size: 0.72rem; font-weight: 700; color: #064e3b; margin-bottom: 8px;">
        🎉 {comex.mySavedGrams.toFixed(2)}g Matured — Choose Exit Path:
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px;">
        <button type="button" class="act-btn" style="padding: 8px 4px;" onclick={() => (comex.tab = "shop")}>Redeem 1g</button>
        <button type="button" class="act-btn" style="padding: 8px 4px; background: #fef3c7; color: #92400e;" onclick={() => { comex.tradeSide = "SELL"; tradeModal = true; }}>Sell Back</button>
        <button type="button" class="act-btn" style="padding: 8px 4px; background: #e7dec8; color: #1c1917;" onclick={() => (comex.tab = "p2p")}>List P2P</button>
      </div>
    </div>
  {/if}
</div>

<div class="panel">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
    <div class="panel-head" style="margin-bottom: 0;">Monthly Gold Auto-Save</div>
    <span class="tag-verified">ON-CHAIN SUB</span>
  </div>
  <div style="font-size: 0.74rem; color: #57534e; margin-bottom: 12px; line-height: 1.4;">
    Recurring Pi savings into 999 gold. Redeem 1g wafers, sell back, or trade P2P upon maturity.
  </div>
  <div class="seg-grid" style="grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 12px;">
    {#each AUTOSAVE_PLANS as plan (plan.serviceId)}
      <button
        type="button"
        class="seg-btn {comex.selectedPlanId === plan.serviceId ? 'active' : ''}"
        style="padding: 10px 6px;"
        onclick={() => (comex.selectedPlanId = plan.serviceId)}
      >
        <div style="font-size: 0.86rem; font-weight: 700;">{plan.piMonthly} π/mo</div>
        <div style="font-size: 0.66rem; color: #b45309; margin-top: 2px;">+{plan.gramsMonthly}g ({plan.cmxMonthly} CMX)</div>
        <div style="font-size: 0.6rem; color: #78716c; margin-top: 2px;">ID #{plan.serviceId}</div>
      </button>
    {/each}
  </div>

  <div class="quote-strip" style="margin-bottom: 12px;">
    <span>1g Milestone: <strong>{activePlan.monthsTo1g} months</strong></span>
    <span>Monthly: <strong>{activePlan.piMonthly} Test-Pi</strong></span>
  </div>

  <button
    type="button"
    class="cta-gold"
    style="background: linear-gradient(135deg, #065f46 0%, #022c22 100%); color: #fef3c7; border: 1px solid #d97706;"
    onclick={() => (subModal = true)}
  >
    {comex.activeSubServiceId === activePlan.serviceId
      ? `✓ Subscribed to #${activePlan.serviceId} (${activePlan.piMonthly} π/mo)`
      : `Subscribe ${activePlan.piMonthly} π/mo (Service #${activePlan.serviceId})`}
  </button>
</div>

<div class="panel">
  <div class="seg-grid" style="grid-template-columns: 1fr 1fr; margin-bottom: 14px;">
    <button type="button" class="seg-btn {comex.tradeSide === 'BUY' ? 'active' : ''}" onclick={() => (comex.tradeSide = "BUY")}>Buy Gold</button>
    <button type="button" class="seg-btn {comex.tradeSide === 'SELL' ? 'active' : ''}" onclick={() => (comex.tradeSide = "SELL")}>Sell Back (-3%)</button>
  </div>
  <div class="seg-grid">
    {#each [1, 10, 50, 100] as q}
      <button type="button" class="seg-btn {comex.buyQty === q ? 'active' : ''}" onclick={() => (comex.buyQty = q)}>
        {(q * 0.01).toFixed(2)}g<br /><span style="font-size: 0.66rem; color: #94a3b8;">{q} CMX</span>
      </button>
    {/each}
  </div>
  <div class="quote-strip">
    <span>Allocation: <strong>{(comex.buyQty * 0.01).toFixed(2)}g ({comex.buyQty} CMX)</strong></span>
    <span>Est. Value: <strong>${estTotal.toFixed(2)} {comex.fmtLocal(estTotal)}</strong></span>
  </div>
  <button class="cta-gold" onclick={() => (tradeModal = true)}>
    {comex.tradeSide === "BUY" ? `Acquire ${(comex.buyQty * 0.01).toFixed(2)}g Gold` : `Sell Back ${(comex.buyQty * 0.01).toFixed(2)}g Gold`}
  </button>
</div>

{#if tradeModal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) tradeModal = false; }}>
    <div class="modal-sheet">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
        <div class="panel-head" style="margin-bottom: 0;">
          {comex.tradeSide === "BUY" ? "Private Bullion Acquisition" : "Instant Shop Buyback (-3%)"}
        </div>
        <button class="act-btn" style="background: #e7dec8; color: #44403c;" onclick={() => (tradeModal = false)}>Close</button>
      </div>

      <div style="margin-bottom: 10px;">
        <label for="buy-store">Store / Shop</label>
        <select
          id="buy-store"
          bind:value={comex.selectedAutoSaveVendor}
          style="width: 100%; padding: 9px 10px; border-radius: 8px; border: 1px solid #d6cbb5; background: #faf6ee; color: #1c1917; font-size: 0.8rem; font-weight: 600; margin-bottom: 6px;"
        >
          <option value="">COMEX Vault (Default)</option>
          {#each comex.verifiedVendors as v}
            <option value={v.slug}>{v.shop_name} ({v.vendor_type === "BULLION_999" ? "999 Bullion" : "916 Jewellery"})</option>
          {/each}
        </select>
      </div>

      <div style="margin-bottom: 10px;">
        <label for="buy-store">Store / Shop</label>
        <select
          id="buy-store"
          bind:value={comex.selectedAutoSaveVendor}
          style="width: 100%; padding: 9px 10px; border-radius: 8px; border: 1px solid #d6cbb5; background: #faf6ee; color: #1c1917; font-size: 0.8rem; font-weight: 600; margin-bottom: 6px;"
        >
          <option value="">COMEX Vault (Default)</option>
          {#each comex.verifiedVendors as v}
            <option value={v.slug}>{v.shop_name} ({v.vendor_type === "BULLION_999" ? "999 Bullion" : "916 Jewellery"})</option>
          {/each}
        </select>
      </div>

      <label for="buy-qty">Custom Quantity (1 CMXGOLD = 0.01g)</label>
      <input id="buy-qty" type="number" bind:value={comex.buyQty} min="1" step="1" />

      {#if comex.tradeSide === "SELL"}
        <label for="payout-note">Payout Destination (DuitNow / Bank / Pi Wallet)</label>
        <input id="payout-note" bind:value={comex.payoutNote} placeholder="e.g. DuitNow +6012... or Maybank 162..." />
      {/if}

      <div style="margin-bottom: 12px;">
        <button type="button" onclick={() => (showAdv = !showAdv)} style="background: none; border: none; color: #065f46; font-size: 0.72rem; font-weight: 600; cursor: pointer; padding: 0;">
          {showAdv ? "▾ Hide Wallet & TxHash Options" : "▸ Custom Pi Wallet & TxHash (Optional)"}
        </button>
      </div>

      {#if showAdv}
        <label for="adv-wallet">Pi Wallet Address (G...)</label>
        <input id="adv-wallet" bind:value={comex.wallet} placeholder="Auto-linked to your Pi Wallet" />
        <label for="adv-tx">Transfer Reference (Optional Horizon TxHash)</label>
        <input id="adv-tx" bind:value={comex.p2pDepositTx} placeholder="64-char Horizon TxHash" />
      {/if}

      <div class="quote-strip">
        <span>Weight: <strong>{(comex.buyQty * 0.01).toFixed(3)}g</strong></span>
        <span>Total: <strong>${estTotal.toFixed(2)} {comex.fmtLocal(estTotal)}</strong></span>
      </div>

      <button class="cta-gold" onclick={() => { tradeModal = false; comex.handleBuy(); }}>
        {!comex.pioneer ? "Sign in with Pi to Confirm" : comex.tradeSide === "BUY" ? `Confirm ${(comex.buyQty * 0.01).toFixed(2)}g Gold Order` : `Confirm ${(comex.buyQty * 0.01).toFixed(2)}g Buyback`}
      </button>
    </div>
  </div>
{/if}

{#if subModal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) subModal = false; }}>
    <div class="modal-sheet">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
        <div class="panel-head" style="margin-bottom: 0;">Monthly Gold Auto-Save</div>
        <button type="button" class="act-btn" style="background: #e7dec8; color: #44403c;" onclick={() => (subModal = false)}>Close</button>
      </div>
      <div style="margin-bottom: 12px;">
        <label for="autosave-store" style="display: block; font-size: 0.7rem; font-weight: 700; color: #57534e; margin-bottom: 4px; text-transform: uppercase;">
          Save Toward Store
        </label>
        <select
          id="autosave-store"
          bind:value={comex.selectedAutoSaveVendor}
          style="width: 100%; padding: 9px 10px; border-radius: 8px; border: 1px solid #d6cbb5; background: #faf6ee; color: #1c1917; font-size: 0.8rem; font-weight: 600;"
        >
          <option value="">COMEX Vault (Any Store)</option>
          {#each comex.verifiedVendors as v}
            <option value={v.slug}>{v.shop_name} ({v.vendor_type === "BULLION_999" ? "999 Bullion" : "916 Jewellery"})</option>
          {/each}
        </select>
      </div>
      <div class="quote-strip" style="margin-bottom: 14px;">
        <span>Plan <strong>#{activePlan.serviceId}</strong> (+{activePlan.gramsMonthly}g/mo)</span>
        <span><strong>{activePlan.piMonthly} π/mo</strong></span>
      </div>
      <button
        type="button"
        class="cta-gold"
        style="background: linear-gradient(135deg, #065f46 0%, #022c22 100%); color: #fef3c7; border: 1px solid #d97706;"
        onclick={async () => { await comex.handleSubscribe(activePlan); subModal = false; }}
      >
        {comex.pioneer ? `Confirm ${activePlan.piMonthly} π/mo Auto-Save` : "Sign In With Pi To Confirm"}
      </button>
    </div>
  </div>
{/if}
