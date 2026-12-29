<script lang="ts">
  import { team } from "../stores/team.svelte";
  import { activityView } from "../lib/labels";

  const when = (iso: string) => new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
</script>

<div class="list-card" style="margin-bottom:10px;">
  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
    <div>
      <div style="font-weight:700;font-size:0.8rem;color:#1c1917;">Activity Log</div>
      <div style="font-size:0.7rem;color:#78716c;">See who changed orders, gold and your team.</div>
    </div>
    <button type="button" class="act-btn" disabled={team.activityState === "loading"} onclick={() => team.loadActivity()}>{team.activity ? "Refresh" : "View Log"}</button>
  </div>

  {#if team.activityState === "loading"}
    <div style="font-size:0.74rem;color:#78716c;margin-top:8px;">Loading...</div>
  {:else if team.activityState === "failed"}
    <div style="font-size:0.74rem;color:#991b1b;margin-top:8px;">Something went wrong. Please try again.</div>
  {:else if team.activity && team.activity.length === 0}
    <div style="font-size:0.74rem;color:#57534e;margin-top:8px;">No records yet</div>
  {:else if team.activity}
    <div style="max-height:340px;overflow-y:auto;margin-top:8px;">
      {#each team.activity as row (row.id)}
        {@render entry(activityView(row), row.created_at)}
      {/each}
    </div>
  {/if}
</div>

{#snippet entry(view: ReturnType<typeof activityView>, at: string)}
  <div style="border-top:1px solid #e7dec8;padding:7px 0;">
    <div style="display:flex;justify-content:space-between;gap:8px;">
      <strong style="font-size:0.76rem;color:{view.warn ? '#991b1b' : '#064e3b'};">{view.title}</strong>
      <span style="font-size:0.66rem;color:#78716c;white-space:nowrap;">{when(at)}</span>
    </div>
    {#if view.detail}
      <div style="font-size:0.72rem;color:#44403c;overflow-wrap:anywhere;">{view.detail}</div>
    {/if}
    <div style="font-size:0.66rem;color:#78716c;">{view.by}</div>
  </div>
{/snippet}
