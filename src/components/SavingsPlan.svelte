<script lang="ts">
  import { subs, everyText, dayText } from "../stores/subs.svelte";
  import { market } from "../stores/market.svelte";
  import { session } from "../stores/session.svelte";
  import { gramsForPi } from "../lib/money";

  let chosen = $state(0);
  const choices = $derived(subs.offers.filter((o) => o.kind === "save"));
  const offer = $derived(choices.find((o) => o.serviceId === chosen) || choices[0]);
  const mine = $derived(offer ? subs.plan("save", offer.planId) : undefined);
  const goldText = (pi: number) => {
    const grams = gramsForPi(pi, market.piUsdRate, market.unitUsd);
    return grams ? `About ${grams.toFixed(4)}g` : "";
  };
  // Approvals run out after about five months, so offer to extend near the end.
  const nearEnd = $derived(Boolean(mine?.autoRenew && Date.now() / 1000 - mine.createdAt > 4 * mine.periodSec));
</script>

{#if offer}
  <div class="panel">
    <div class="panel-head">Monthly Gold Savings</div>
    <div style="font-size: 0.74rem; color: #57534e; margin-bottom: 12px; line-height: 1.4;">
      Each payment adds gold worth what you paid, at that day's price.
    </div>
    <div class="seg-grid" style="grid-template-columns: repeat({choices.length}, 1fr); gap: 8px; margin-bottom: 12px;">
      {#each choices as o (o.serviceId)}
        <button type="button" class="seg-btn {offer.serviceId === o.serviceId ? 'active' : ''}" style="padding: 10px 6px;" onclick={() => (chosen = o.serviceId)}>
          <div style="font-size: 0.86rem; font-weight: 700;">{o.pricePi} π {everyText(o.periodSec)}</div>
          <div style="font-size: 0.66rem; color: #b45309; margin-top: 2px;">{goldText(o.pricePi)}</div>
        </button>
      {/each}
    </div>

    {#if mine}
      <div class="quote-strip" style="margin-bottom: 12px;">
        <span>Your plan: <strong>{mine.pricePi} π</strong></span>
        <span>
          {#if mine.endsAt * 1000 <= Date.now()}Renewal due{:else if mine.autoRenew}Renews {dayText(mine.endsAt)}{:else}Ends {dayText(mine.endsAt)}{/if}
        </span>
      </div>
      {#if mine.autoRenew}
        {#if nearEnd}
          <button type="button" class="cta-gold" disabled={subs.busy} onclick={() => mine && subs.extend(mine)}>Extend Plan</button>
        {/if}
        <button type="button" class="act-btn" style="width: 100%; margin-top: 8px; background: #e7dec8; color: #44403c;" disabled={subs.busy} onclick={() => mine && subs.stop(mine)}>{subs.busy ? "Loading..." : "Stop Plan"}</button>
      {:else}
        <button type="button" class="cta-gold" disabled={subs.busy} onclick={() => mine && subs.resume(mine)}>{subs.busy ? "Loading..." : "Turn On"}</button>
      {/if}
    {:else}
      <button type="button" class="cta-gold" disabled={subs.busy} onclick={() => offer && subs.subscribe(offer)}>
        {subs.busy ? "Loading..." : session.pioneer ? "Subscribe" : "Sign In"}
      </button>
      <div style="font-size: 0.66rem; color: #78716c; margin-top: 6px;">The first payment is taken now. Stop anytime.</div>
    {/if}
    {#if subs.checking}
      <div style="font-size: 0.7rem; color: #b45309; margin-top: 8px;">We're checking your plan.</div>
    {/if}
  </div>
{/if}
