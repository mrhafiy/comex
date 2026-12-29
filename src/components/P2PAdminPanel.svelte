<script lang="ts">
  import { session } from "../stores/session.svelte";
  import { offers } from "../stores/offers.svelte";
  import { offerLabel } from "../lib/labels";
</script>

<div class="panel">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
    <div class="panel-head" style="margin-bottom: 0;">P2P ({offers.p2pList.length})</div>
    <button type="button" class="act-btn" onclick={() => offers.loadP2p()}>Refresh</button>
  </div>
  {#if offers.p2pList.length === 0}
    <div style="font-size: 0.78rem; color: #78716c;">No active P2P listings.</div>
  {/if}
  {#each offers.p2pList as item (item.id)}
    <div class="list-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
        <strong style="color: #064e3b; font-size: 0.85rem;">{item.listing_code} • @{item.seller_username}</strong>
        <span class="tag-verified">{offerLabel(item.status)}</span>
      </div>
      <div style="font-size: 0.74rem; color: #44403c; line-height: 1.45;">
        <div>Held: <strong>{item.cmxgold_amount} CMXGOLD</strong> ({(Number(item.cmxgold_amount) * 0.01).toFixed(2)}g) @ {item.currency === "PI" ? `${Number(item.price_per_cmx_usd).toFixed(2)} π` : `$${Number(item.price_per_cmx_usd).toFixed(2)}`} each</div>
        {#if item.buyer_username}
          <div>Buyer: <strong>@{item.buyer_username}</strong> {item.payment_ref ? `• Ref: ${item.payment_ref}` : ""}</div>
        {/if}
      </div>
      {#if session.isManager}
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px;">
          <button type="button" class="act-btn" onclick={() => offers.handleP2pAction(item.id, "RELEASE")}>Release Gold</button>
          <button type="button" class="act-btn" style="background: #78716c;" onclick={() => offers.handleP2pAction(item.id, "CANCEL")}>Cancel Offer</button>
        </div>
      {:else}
        <div style="font-size: 0.68rem; color: #78716c; margin-top: 6px;">Only a manager or the owner can release gold.</div>
      {/if}
    </div>
  {/each}
</div>
