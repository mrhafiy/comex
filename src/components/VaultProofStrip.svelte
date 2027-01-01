<script lang="ts">
  import { ui } from "../stores/ui.svelte";
  import { market } from "../stores/market.svelte";
  import { shop } from "../stores/shop.svelte";
  import { PROTOCOL } from "../lib/constants";
  let open = $state(false);
  const backed = $derived(Math.round(market.totalGrams * PROTOCOL.CMX_PER_GRAM));
  const totalBond = $derived(shop.verifiedVendors.reduce((s, v) => s + Number(v.security_bond_cmx || 0), 0));
  function openVendorShop(slug: string) {
    open = false;
    shop.selectedAutoSaveVendor = slug;
    ui.go("shop");
  }
</script>
<div class="u-fs-72" style="margin:0 0 10px; padding:8px 11px; border-radius:10px; border:1px solid var(--line-strong); background:rgba(255,252,245,0.92);">
  <div class="u-row-between u-gap-8">
    <button type="button" onclick={() => (open = !open)} class="u-flex u-items-center u-gap-6 u-ink" style="background:none; border:none; padding:0; text-align:left; cursor:pointer;">
      <span style="width:7px;height:7px;border-radius:50%;background:#059669;display:inline-block;"></span>
      <div class="u-flex u-column" style="gap:2px; min-width:0;">
        <strong class="u-fs-80 u-green" style="line-height:1.2;">Our Gold Vault</strong>
        <span class="u-fs-74 u-text-soft" style="line-height:1.25;"><span class="stat-val">{market.totalGrams.toFixed(2)}g</span> ({backed.toLocaleString()} CMX) • <strong class="u-ink">{shop.verifiedVendors.length}</strong> {shop.verifiedVendors.length === 1 ? "Vendor" : "Vendors"}</span>
      </div>
    </button>
    <button type="button" onclick={() => (open = !open)} class="u-fs-65 u-bold u-nowrap" style="background:#f5efe2; border:1px solid var(--line-strong); color:#78350f; border-radius:6px; padding:2px 7px; cursor:pointer;">
      {open ? "Hide" : "View Bars"}
    </button>
  </div>
  {#if open}
    <div class="u-grid u-gap-6 u-mt-8" style="padding-top:8px; border-top:1px dashed var(--line-strong);">
      <div class="u-fs-66 u-bold u-upper" style="color:#78350f;">Verified Vendors (Bond: {totalBond.toLocaleString()} CMX)</div>
      {#if shop.verifiedVendors.length === 0}
        <div class="u-fs-68 u-text-soft">No verified vendors active yet.</div>
      {:else}
        {#each shop.verifiedVendors as v}
          <div class="u-row-between u-fs-68 u-ink" style="background:var(--ivory); padding:5px 7px; border-radius:6px;">
            <span><strong>{v.shop_name}</strong> <span class="u-muted">• Bond {Number(v.security_bond_cmx || 0)} CMX</span></span>
            <button type="button" onclick={() => openVendorShop(v.slug)} class="u-bold u-gold-tint" style="background:var(--green-soft); border:none; border-radius:5px; padding:3px 7px; font-size:0.63rem; cursor:pointer;">Shop →</button>
          </div>
        {/each}
      {/if}
      <div class="u-mt-2 u-fs-66 u-bold u-upper" style="color:#78350f;">Community AMM DAO Pool</div>
      {#each market.bars as b}
        <div class="u-flex u-between u-fs-68 u-ink-soft">
          <span><strong>{b.bar_code}</strong> • {b.refinery} ({b.serial_number})</span>
          <span class="stat-val u-bold u-green-soft">{Number(b.grams).toFixed(2)}g</span>
        </div>
      {/each}
      <div class="u-row-between u-mt-4">
        <span class="u-muted" style="font-size:0.64rem;">Pi Wallet DAO Governed · P2P & AMM Liquidity</span>
        <button type="button" onclick={() => { open = false; ui.go("vault"); }} class="u-fs-65 u-bold u-ink" style="background:var(--line); border:none; border-radius:6px; padding:4px 8px; cursor:pointer;">DAO & Vault →</button>
      </div>
    </div>
  {/if}
</div>
