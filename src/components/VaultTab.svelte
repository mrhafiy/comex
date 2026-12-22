<script lang="ts">
  import { comex } from "../stores/comex.svelte";
  import GoldChart from "./GoldChart.svelte";
</script>

<GoldChart spotGram={comex.spotGram} fmtLocal={comex.fmtLocal} />

<div class="panel">
  <div class="panel-head">Shop Gold Reserve ({comex.totalGrams.toLocaleString()}g)</div>
  {#each comex.bars as b, idx (b.bar_code + idx)}
    <div class="list-card">
      <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
        <strong style="color: #064e3b; font-size: 0.9rem;">Bar #{idx + 1} • {b.grams}g</strong>
        <span class="tag-verified">100% VERIFIED</span>
      </div>
      <div style="font-size: 0.76rem; color: #94a3b8; line-height: 1.45;">
        {b.refinery} • Serial: {b.serial_number}<br />
        Backs {Number(b.tokens_issued).toLocaleString()} CMXGOLD • {b.vault_location}
      </div>
    </div>
  {/each}
</div>
