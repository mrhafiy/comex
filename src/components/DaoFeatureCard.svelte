<script lang="ts">
  let {
    proposal,
    votes = [],
    myVote = null,
    canVote = false,
    isAdmin = false,
    busy = false,
    onVote,
    onClose
  }: {
    proposal: any;
    votes: any[];
    myVote?: { option_idx: number; weight_cmx: number } | null;
    canVote?: boolean;
    isAdmin?: boolean;
    busy?: boolean;
    onVote: (proposalId: number, optionIdx: number) => void;
    onClose?: (proposalId: number) => void;
  } = $props();

  const options = $derived(Array.isArray(proposal.options) ? proposal.options : []);
  const totalWeight = $derived(
    votes.reduce((acc, v) => acc + Number(v.total_cmx || 0), 0)
  );
  function optionPct(idx: number) {
    const row = votes.find((v) => Number(v.option_idx) === idx);
    const w = Number(row?.total_cmx || 0);
    return totalWeight > 0 ? Math.round((w / totalWeight) * 100) : 0;
  }
  const isPicked = (idx: number) => myVote?.option_idx === idx;
</script>

<div class="list-card u-mb-8">
  <div class="u-row-between u-gap-6 u-mb-6">
    <span class="u-bold u-bronze" style="font-size:0.62rem; padding:2px 6px; border-radius:5px; background:var(--gold-tint);">{proposal.category || "PERK"}</span>
    <span class="u-fs-65 u-muted">{proposal.status === "OPEN" ? `${totalWeight.toLocaleString()} CMX voted` : "CLOSED"}</span>
  </div>
  <div class="u-mb-8 u-fs-84 u-bold u-ink">{proposal.title}</div>
  <div class="u-grid u-gap-6">
    {#each options as opt, idx}
      <button
        type="button"
        disabled={busy || proposal.status !== "OPEN"}
        onclick={() => onVote(proposal.id, idx)}
        style="position:relative;overflow:hidden;text-align:left;padding:7px 9px;border-radius:8px;border:1px solid {isPicked(idx) ? "#059669" : "#d6cbb5"};background:#fffdf9;cursor:{proposal.status === "OPEN" ? "pointer" : "default"};"
      >
        <div style="position:absolute;inset:0;width:{optionPct(idx)}%;background:{isPicked(idx) ? "rgba(5,150,105,0.14)" : "rgba(217,119,6,0.09)"};pointer-events:none;"></div>
        <div class="u-row-between u-fs-74" style="position:relative;">
          <span style="font-weight:{isPicked(idx) ? "700" : "500"};color:var(--ink);">{isPicked(idx) ? "✓ " : ""}{opt}</span>
          <span class="stat-val u-bold u-green-soft">{optionPct(idx)}%</span>
        </div>
      </button>
    {/each}
  </div>
  {#if isAdmin && proposal.status === "OPEN" && onClose}
    <div class="u-mt-6" style="text-align:right;">
      <button type="button" onclick={() => onClose?.(proposal.id)} class="u-fs-65 u-bold" style="background:none; border:none; color:var(--danger); cursor:pointer;">Close Poll</button>
    </div>
  {/if}
</div>
