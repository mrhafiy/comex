<script lang="ts">
  import { onMount } from "svelte";
  import { comex } from "../stores/comex.svelte";
  import DaoFeatureCard from "./DaoFeatureCard.svelte";

  let proposals = $state<any[]>([]);
  let votes = $state<any[]>([]);
  let myVotes = $state<Record<number, { option_idx: number; weight_cmx: number }>>({});
  let busy = $state(false);
  let msg = $state("");
  let showNew = $state(false);
  let title = $state("");
  let category = $state("PERK");
  let opt1 = $state("");
  let opt2 = $state("");
  let opt3 = $state("");

  const isAdmin = $derived(Boolean((comex as any).isAdmin || (comex as any).isStaff));
  const userWeight = $derived(Number((comex as any).cmxBalance || comex.orders.reduce((s, o) => s + Number(o.cmxgold_amount || 0), 0)));

  async function loadDao() {
    try {
      const r = await fetch("/api/dao", { headers: comex.pioneer ? { "x-pi-user": comex.pioneer } : {} });
      if (!r.ok) return;
      const d = await r.json();
      proposals = d.proposals || [];
      votes = d.votes || [];
      myVotes = d.myVotes || {};
    } catch {}
  }

  async function handleVote(proposalId: number, optionIdx: number) {
    if (!comex.pioneer) { msg = "Sign in with Pi to vote."; return; }
    busy = true; msg = "";
    try {
      const r = await fetch("/api/dao", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-pi-user": comex.pioneer, "x-pi-token": (comex as any).piAccessToken || "" },
        body: JSON.stringify({ action: "vote", proposalId, optionIdx, weightCmx: userWeight })
      });
      const d = await r.json();
      if (!r.ok) { msg = d.error || "Vote failed"; return; }
      msg = `Vote recorded (${Number(d.weight || userWeight).toLocaleString()} CMX weight)`;
      await loadDao();
    } finally { busy = false; }
  }

  async function handleCreate() {
    const options = [opt1, opt2, opt3].map((x) => x.trim()).filter(Boolean);
    if (!title.trim() || options.length < 2) { msg = "Enter title & 2+ options."; return; }
    busy = true; msg = "";
    try {
      const r = await fetch("/api/dao", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-pi-user": comex.pioneer || "", "x-pi-token": (comex as any).piAccessToken || "" },
        body: JSON.stringify({ action: "create", title: title.trim(), category, options })
      });
      const d = await r.json();
      if (!r.ok) { msg = d.error || "Create failed"; return; }
      title = ""; opt1 = ""; opt2 = ""; opt3 = ""; showNew = false;
      await loadDao();
    } finally { busy = false; }
  }

  async function handleClose(proposalId: number) {
    busy = true;
    try {
      await fetch("/api/dao", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-pi-user": comex.pioneer || "", "x-pi-token": (comex as any).piAccessToken || "" },
        body: JSON.stringify({ action: "close", proposalId })
      });
      await loadDao();
    } finally { busy = false; }
  }

  onMount(loadDao);
</script>

<div class="panel">
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
    <div class="panel-head" style="margin:0;">Genesis DAO Governance</div>
    <span style="font-size:0.66rem;font-weight:700;color:#065f46;background:#ecfdf5;padding:2px 7px;border-radius:6px;">1 CMX = 1 Vote</span>
  </div>
  <div style="font-size:0.72rem;color:#57534e;margin-bottom:8px;">
    Vote on marketplace perks, Pop-Up Event drops, and new features. Tradeable anytime via P2P.
    {#if isAdmin}
      <button type="button" onclick={() => (showNew = !showNew)} style="margin-left:6px;background:#065f46;color:#fef3c7;border:none;border-radius:5px;padding:2px 7px;font-size:0.65rem;font-weight:700;cursor:pointer;">{showNew ? "Cancel" : "+ Proposal"}</button>
    {/if}
  </div>

  {#if showNew}
    <div class="list-card" style="margin-bottom:8px;background:#faf6ee;">
      <input bind:value={title} placeholder="Proposal question (e.g. Next Drop Perk?)" style="margin-bottom:6px;font-size:0.76rem;" />
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
        <select bind:value={category} style="font-size:0.74rem;"><option value="PERK">PERK</option><option value="UTILITY">UTILITY</option><option value="FEATURE">FEATURE</option></select>
        <input bind:value={opt1} placeholder="Option 1" style="font-size:0.74rem;" />
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
        <input bind:value={opt2} placeholder="Option 2" style="font-size:0.74rem;" />
        <input bind:value={opt3} placeholder="Option 3 (optional)" style="font-size:0.74rem;" />
      </div>
      <button type="button" class="cta-gold" disabled={busy} onclick={handleCreate}>Publish DAO Proposal</button>
    </div>
  {/if}

  {#if msg}
    <div style="font-size:0.7rem;color:#065f46;margin-bottom:6px;font-weight:600;">{msg}</div>
  {/if}

  {#each proposals as p (p.id)}
    <DaoFeatureCard
      proposal={p}
      votes={votes.filter((v) => Number(v.proposal_id) === Number(p.id))}
      myVote={myVotes[p.id] || null}
      canVote={Boolean(comex.pioneer)}
      {isAdmin}
      {busy}
      onVote={handleVote}
      onClose={handleClose}
    />
  {/each}
</div>
