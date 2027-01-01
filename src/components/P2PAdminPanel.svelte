<script lang="ts">
  import { session } from "../stores/session.svelte";
  import { offers } from "../stores/offers.svelte";
  import { offerLabel } from "../lib/labels";
</script>

<div class="panel">
  <div class="u-row-between u-mb-10">
    <div class="panel-head u-mb-0">P2P ({offers.p2pList.length})</div>
    <button type="button" class="act-btn" onclick={() => offers.loadP2p()}>Refresh</button>
  </div>
  {#if offers.p2pList.length === 0}
    <div class="u-fs-78 u-muted">No active P2P listings.</div>
  {/if}
  {#each offers.p2pList as item (item.id)}
    <div class="list-card">
      <div class="u-row-between u-mb-4">
        <strong class="u-green" style="font-size:0.85rem;">{item.listing_code} • @{item.seller_username}</strong>
        <span class="tag-verified">{offerLabel(item.status)}</span>
      </div>
      <div class="u-fs-74 u-ink-soft" style="line-height:1.45;">
        <div>Held: <strong>{item.cmxgold_amount} CMXGOLD</strong> ({(Number(item.cmxgold_amount) * 0.01).toFixed(2)}g) @ {item.currency === "PI" ? `${Number(item.price_per_cmx_usd).toFixed(2)} π` : `$${Number(item.price_per_cmx_usd).toFixed(2)}`} each</div>
        {#if item.buyer_username}
          <div>Buyer: <strong>@{item.buyer_username}</strong> {item.payment_ref ? `• Ref: ${item.payment_ref}` : ""}</div>
        {/if}
      </div>
      {#if session.isManager}
        <div class="u-grid-2 u-gap-6 u-mt-8">
          <button type="button" class="act-btn" onclick={() => offers.handleP2pAction(item.id, "RELEASE")}>Release Gold</button>
          <button type="button" class="act-btn btn-grey" onclick={() => offers.handleP2pAction(item.id, "CANCEL")}>Cancel Offer</button>
        </div>
      {:else}
        <div class="u-mt-6 u-fs-68 u-muted">Only a manager or the owner can release gold.</div>
      {/if}
    </div>
  {/each}
</div>
