<script lang="ts">
  import { comex } from "../stores/comex.svelte";
</script>

<div class="panel">
  <div class="panel-head">Customer Orders</div>
  {#if comex.orders.length === 0}
    <div style="font-size: 0.8rem; color: #78716c;">No customer orders yet.</div>
  {/if}
  {#each comex.orders as o (o.id)}
    <div class="list-card">
      <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
        <strong style="color: #064e3b; font-size: 0.86rem;">{o.order_code} • @{o.pi_username}</strong>
        <span class="tag-verified">{o.status}</span>
      </div>
      <div style="font-size: 0.76rem; color: #44403c; margin-bottom: 8px;">
        {o.item_label} ({o.cmxgold_amount} CMX) • {o.fulfillment_mode}
        {#if o.fulfillment_mode === "DELIVERY"}
          <br />Ship: {o.recipient_name} ({o.recipient_phone}) — {o.delivery_address}
        {/if}
      </div>
      <div style="display: flex; gap: 8px;">
        <button class="act-btn" onclick={() => comex.updateOrderStatus(o.id, "COMPLETED")}>Mark Fulfilled</button>
        <button class="act-btn" onclick={() => comex.updateOrderStatus(o.id, "SHIPPED")}>Mark Shipped</button>
      </div>
    </div>
  {/each}
</div>

{#if comex.isOwner}
  <div class="panel">
    <div class="panel-head">Vault Restock</div>
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
      <input bind:value={comex.newBarCode} placeholder="BAR003" />
      <input bind:value={comex.newSerial} placeholder="Serial" />
    </div>
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
      <input bind:value={comex.newRefinery} placeholder="Refinery" />
      <input type="number" bind:value={comex.newGrams} placeholder="Grams" />
    </div>
    <button class="cta-gold" onclick={() => comex.handleAddBar()}>Register New Vault Bar</button>
  </div>

  <div class="panel">
    <div class="panel-head">Shop Staff Access</div>
    <div style="display: flex; gap: 8px; margin-bottom: 10px;">
      <input bind:value={comex.newStaffUser} placeholder="Staff Pi @username" style="margin-bottom: 0;" />
      <button class="act-btn" onclick={() => comex.handleAddStaff()} style="white-space: nowrap;">Add Staff</button>
    </div>
    {#each comex.staffList as s (s.id)}
      <div class="list-card" style="display: flex; justify-content: space-between; align-items: center;">
        <div><strong>@{s.pi_username}</strong> • <span class="tag-verified">{s.role}</span></div>
        <button class="act-btn" style="background: #78716c;" onclick={() => comex.handleRemoveStaff(s.id)}>Remove</button>
      </div>
    {/each}
  </div>
{/if}
