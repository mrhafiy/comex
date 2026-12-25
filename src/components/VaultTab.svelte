<script lang="ts">
  import { comex } from "../stores/comex.svelte";
  import User from "./User.svelte";
  import GoldChart from "./GoldChart.svelte";
  import GenesisWaferCard from "./GenesisWaferCard.svelte";

  const myOrders = $derived(
    comex.pioneer
      ? comex.orders.filter((o) => o.pi_username.toLowerCase() === comex.pioneer.toLowerCase())
      : []
  );
</script>

<User />

<GenesisWaferCard />

<GoldChart spotGram={comex.spotGram} fmtLocal={comex.fmtLocal} />

{#if comex.pioneer}
  <div class="panel">
    <div class="panel-head">My Orders & Receipts ({myOrders.length})</div>
    {#if myOrders.length === 0}
      <div style="font-size: 0.8rem; color: #78716c;">No orders yet. Start saving 999 gold or pick a piece in the Shop!</div>
    {/if}
    {#each myOrders as o (o.id)}
      <div class="list-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
          <strong style="color: #064e3b; font-size: 0.86rem;">{o.order_code}</strong>
          <span class="tag-verified">{o.status}</span>
        </div>
        <div style="font-size: 0.76rem; color: #44403c; line-height: 1.45;">
          {o.item_label} • <strong>{o.cmxgold_amount} CMX</strong> ({(Number(o.cmxgold_amount) * 0.01).toFixed(2)}g)<br />
          <span style="color: #78716c;">Mode: {o.fulfillment_mode}</span>
          {#if o.bar_serial}<br /><span style="color: #064e3b;"><strong>Assay Serial:</strong> {o.bar_serial}</span>{/if}
          {#if o.tracking_number}<br /><span style="color: #92400e;"><strong>Tracking #:</strong> {o.tracking_number}</span>{/if}
          {#if o.fulfillment_note}<br /><span style="color: #57534e;">{o.fulfillment_note}</span>{/if}
        </div>
      </div>
    {/each}
  </div>
{/if}
