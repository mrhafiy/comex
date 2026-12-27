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

<div class="list-card" style="margin-bottom:8px;">
  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
    <span style="font-size:0.62rem;font-weight:700;padding:2px 6px;border-radius:5px;background:#fef3c7;color:#92400e;">{proposal.category || "PERK"}</span>
    <span style="font-size:0.65rem;color:#78716c;">{proposal.status === "OPEN" ? `${totalWeight.toLocaleString()} CMX voted` : "CLOSED"}</span>
  </div>
  <div style="font-weight:700;font-size:0.84rem;color:#1c1917;margin-bottom:8px;">{proposal.title}</div>
  <div style="display:grid;gap:6px;">
    {#each options as opt, idx}
      <button
        type="button"
        disabled={busy || proposal.status !== "OPEN"}
        onclick={() => onVote(proposal.id, idx)}
        style="position:relative;overflow:hidden;text-align:left;padding:7px 9px;border-radius:8px;border:1px solid {isPicked(idx) ? "#059669" : "#d6cbb5"};background:#fffdf9;cursor:{proposal.status === "OPEN" ? "pointer" : "default"};"
      >
        <div style="position:absolute;inset:0;width:{optionPct(idx)}%;background:{isPicked(idx) ? "rgba(5,150,105,0.14)" : "rgba(217,119,6,0.09)"};pointer-events:none;"></div>
        <div style="position:relative;display:flex;justify-content:space-between;align-items:center;font-size:0.74rem;">
          <span style="font-weight:{isPicked(idx) ? "700" : "500"};color:#1c1917;">{isPicked(idx) ? "✓ " : ""}{opt}</span>
          <span class="stat-val" style="font-weight:700;color:#065f46;">{optionPct(idx)}%</span>
        </div>
      </button>
    {/each}
  </div>
  {#if isAdmin && proposal.status === "OPEN" && onClose}
    <div style="margin-top:6px;text-align:right;">
      <button type="button" onclick={() => onClose?.(proposal.id)} style="background:none;border:none;color:#991b1b;font-size:0.65rem;font-weight:700;cursor:pointer;">Close Poll</button>
    </div>
  {/if}
</div>
