<script lang="ts">
  import { comex } from "../stores/comex.svelte";
  import { PROTOCOL } from "../lib/constants";
  let open = $state(false);
  const backed = $derived(Math.round(comex.totalGrams * PROTOCOL.CMX_PER_GRAM));
</script>
<div style="margin:0 0 10px;padding:8px 11px;border-radius:10px;border:1px solid #d6cbb5;background:rgba(255,252,245,0.92);font-size:0.72rem;">
  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
    <button type="button" onclick={() => (open = !open)} style="background:none;border:none;padding:0;text-align:left;cursor:pointer;display:flex;align-items:center;gap:6px;color:#1c1917;">
      <span style="width:7px;height:7px;border-radius:50%;background:#059669;display:inline-block;"></span>
      <span><strong>1:1 Reserve:</strong> <span class="stat-val">{comex.totalGrams.toFixed(2)}g</span> ({backed.toLocaleString()} CMX)</span>
    </button>
    <button type="button" onclick={() => (open = !open)} style="background:#f5efe2;border:1px solid #d6cbb5;color:#78350f;border-radius:6px;padding:2px 7px;font-size:0.65rem;font-weight:700;cursor:pointer;">
      {comex.bars.length} Bars {open ? "▲" : "▼"}
    </button>
  </div>
  {#if open}
    <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #d6cbb5;display:grid;gap:4px;">
      {#each comex.bars as b}
        <div style="display:flex;justify-content:space-between;font-size:0.68rem;color:#44403c;">
          <span><strong>{b.bar_code}</strong> • {b.refinery} ({b.serial_number})</span>
          <span class="stat-val" style="font-weight:700;color:#065f46;">{Number(b.grams).toFixed(2)}g</span>
        </div>
      {/each}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
        <span style="font-size:0.64rem;color:#78716c;">S(t) ≤ 100 × W_vault</span>
        <button type="button" onclick={() => { open = false; comex.tab = "vault"; window.location.hash = "#/vault"; comex.loadOrders(); }} style="background:#065f46;color:#fef3c7;border:none;border-radius:6px;padding:4px 8px;font-size:0.65rem;font-weight:700;cursor:pointer;">Full Vault →</button>
      </div>
    </div>
  {/if}
</div>
