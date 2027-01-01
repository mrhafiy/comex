<script lang="ts">
  import { onMount } from "svelte";
  import { session, api } from "../stores/session.svelte";
  import { orderStore } from "../stores/orders.svelte";
  import DaoFeatureCard from "./DaoFeatureCard.svelte";
  import SelectSheet from "./SelectSheet.svelte";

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

  const isAdmin = $derived(session.isAdmin);
  const userWeight = $derived(Math.max(0, orderStore.orders.filter((o) => ["BUY_GOLD", "SELL_GOLD", "PHYSICAL_CLAIM"].includes(o.order_type) && ["PENDING", "COMPLETED", "SHIPPED"].includes(o.status)).reduce((s, o) => s + (o.order_type === "BUY_GOLD" ? 1 : -1) * Number(o.cmxgold_amount || 0), 0)));

  async function loadDao() {
    try {
      const r = await api.get("/api/dao");
      if (!r.ok) return;
      const d = await r.json();
      proposals = d.proposals || [];
      votes = d.votes || [];
      myVotes = d.myVotes || {};
    } catch {}
  }

  async function handleVote(proposalId: number, optionIdx: number) {
    if (!session.pioneer) { msg = "Sign in with Pi to vote."; return; }
    busy = true; msg = "";
    try {
      const r = await api.post("/api/dao", { action: "vote", proposalId, optionIdx });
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
      const r = await api.post("/api/dao", { action: "create", title: title.trim(), category, options });
      const d = await r.json();
      if (!r.ok) { msg = d.error || "Create failed"; return; }
      title = ""; opt1 = ""; opt2 = ""; opt3 = ""; showNew = false;
      await loadDao();
    } finally { busy = false; }
  }

  async function handleClose(proposalId: number) {
    busy = true;
    try {
      await api.post("/api/dao", { action: "close", proposalId });
      await loadDao();
    } finally { busy = false; }
  }

  onMount(loadDao);
</script>

<div class="panel">
  <div class="u-row-between u-mb-6">
    <div class="panel-head u-m-0">Genesis DAO Governance</div>
    <span class="u-fs-66 u-bold u-green-soft" style="background:var(--green-tint); padding:2px 7px; border-radius:6px;">1 CMX = 1 Vote • Pass holders ×2</span>
  </div>
  <div class="u-mb-8 u-fs-72 u-text-soft">
    Vote on marketplace perks, Pop-Up Event drops, and new features. Tradeable anytime via P2P.
    {#if isAdmin}
      <button type="button" onclick={() => (showNew = !showNew)} class="u-fs-65 u-bold u-gold-tint" style="margin-left:6px; background:var(--green-soft); border:none; border-radius:5px; padding:2px 7px; cursor:pointer;">{showNew ? "Cancel" : "+ Proposal"}</button>
    {/if}
  </div>

  {#if showNew}
    <div class="list-card u-mb-8" style="background:var(--ivory);">
      <input bind:value={title} placeholder="Proposal question (e.g. Next Drop Perk?)" class="u-mb-6 u-fs-76" />
      <div class="u-grid-2 u-gap-6 u-mb-6">
        <SelectSheet title="Proposal Category" bind:value={category} style="padding:7px 9px;font-size:0.74rem;" options={[{ value: "PERK", label: "PERK" }, { value: "UTILITY", label: "UTILITY" }, { value: "FEATURE", label: "FEATURE" }]} />
        <input bind:value={opt1} placeholder="Option 1" class="u-fs-74" />
      </div>
      <div class="u-grid-2 u-gap-6 u-mb-6">
        <input bind:value={opt2} placeholder="Option 2" class="u-fs-74" />
        <input bind:value={opt3} placeholder="Option 3 (optional)" class="u-fs-74" />
      </div>
      <button type="button" class="cta-gold" disabled={busy} onclick={handleCreate}>Publish DAO Proposal</button>
    </div>
  {/if}

  {#if msg}
    <div class="u-mb-6 u-fs-70 u-semibold u-green-soft">{msg}</div>
  {/if}

  {#each proposals as p (p.id)}
    <DaoFeatureCard
      proposal={p}
      votes={votes.filter((v) => Number(v.proposal_id) === Number(p.id))}
      myVote={myVotes[p.id] || null}
      canVote={Boolean(session.pioneer)}
      {isAdmin}
      {busy}
      onVote={handleVote}
      onClose={handleClose}
    />
  {/each}
</div>
