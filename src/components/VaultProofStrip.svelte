<script lang="ts">
  import { ui } from "../stores/ui.svelte";
  import { market } from "../stores/market.svelte";
  import { orderStore } from "../stores/orders.svelte";
  import { shop } from "../stores/shop.svelte";
  import { PROTOCOL } from "../lib/constants";
  let open = $state(false);
  const backed = $derived(Math.round(market.totalGrams * PROTOCOL.CMX_PER_GRAM));
  const totalBond = $derived(shop.verifiedVendors.reduce((s, v) => s + Number(v.security_bond_cmx || 0), 0));
  function openVendorShop(slug: string) {
    open = false;
    shop.selectedAutoSaveVendor = slug;
    ui.tab = "shop";
    window.location.hash = "#/shop";
  }
</script>
<div style="margin:0 0 10px;padding:8px 11px;border-radius:10px;border:1px solid #d6cbb5;background:rgba(255,252,245,0.92);font-size:0.72rem;">
  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
    <button type="button" onclick={() => (open = !open)} style="background:none;border:none;padding:0;text-align:left;cursor:pointer;display:flex;align-items:center;gap:6px;color:#1c1917;">
      <span style="width:7px;height:7px;border-radius:50%;background:#059669;display:inline-block;"></span>
      <div style="display:flex;flex-direction:column;gap:2px;min-width:0;">
        <strong style="color:#064e3b;font-size:0.8rem;line-height:1.2;">Our Gold Vault</strong>
        <span style="font-size:0.74rem;color:#57534e;line-height:1.25;"><span class="stat-val">{market.totalGrams.toFixed(2)}g</span> ({backed.toLocaleString()} CMX) • <strong style="color:#1c1917;">{shop.verifiedVendors.length}</strong> {shop.verifiedVendors.length === 1 ? "Vendor" : "Vendors"}</span>
      </div>
    </button>
    <button type="button" onclick={() => (open = !open)} style="background:#f5efe2;border:1px solid #d6cbb5;color:#78350f;border-radius:6px;padding:2px 7px;font-size:0.65rem;font-weight:700;cursor:pointer;white-space:nowrap;">
      {open ? "Hide" : "View Bars"}
    </button>
  </div>
  {#if open}
    <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #d6cbb5;display:grid;gap:6px;">
      <div style="font-size:0.66rem;font-weight:700;color:#78350f;text-transform:uppercase;">Verified Vendors (Bond: {totalBond.toLocaleString()} CMX)</div>
      {#if shop.verifiedVendors.length === 0}
        <div style="font-size:0.68rem;color:#57534e;">No verified vendors active yet.</div>
      {:else}
        {#each shop.verifiedVendors as v}
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.68rem;color:#1c1917;background:#faf6ee;padding:5px 7px;border-radius:6px;">
            <span><strong>{v.shop_name}</strong> <span style="color:#78716c;">• Bond {Number(v.security_bond_cmx || 0)} CMX</span></span>
            <button type="button" onclick={() => openVendorShop(v.slug)} style="background:#065f46;color:#fef3c7;border:none;border-radius:5px;padding:3px 7px;font-size:0.63rem;font-weight:700;cursor:pointer;">Shop →</button>
          </div>
        {/each}
      {/if}
      <div style="font-size:0.66rem;font-weight:700;color:#78350f;text-transform:uppercase;margin-top:2px;">1:1 CMXGOLD Bullion Backing</div>
      {#each market.bars as b}
        <div style="display:flex;justify-content:space-between;font-size:0.68rem;color:#44403c;">
          <span><strong>{b.bar_code}</strong> • {b.refinery} ({b.serial_number})</span>
          <span class="stat-val" style="font-weight:700;color:#065f46;">{Number(b.grams).toFixed(2)}g</span>
        </div>
      {/each}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
        <span style="font-size:0.64rem;color:#78716c;">Non-redeemable physical • Tradeable via P2P</span>
        <button type="button" onclick={() => { open = false; ui.tab = "vault"; window.location.hash = "#/vault"; orderStore.loadOrders(); }} style="background:#e7dec8;color:#1c1917;border:none;border-radius:6px;padding:4px 8px;font-size:0.65rem;font-weight:700;cursor:pointer;">DAO & Vault →</button>
      </div>
    </div>
  {/if}
</div>
