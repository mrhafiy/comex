<script lang="ts">
  import { team } from "../stores/team.svelte";
  import { activityView, whenText } from "../lib/labels";
</script>

<div class="list-card u-mb-10">
  <div class="u-row-between u-gap-8">
    <div>
      <div class="u-fs-80 u-bold u-ink">Activity Log</div>
      <div class="u-fs-70 u-muted">See who changed orders, gold and your team.</div>
    </div>
    <button type="button" class="act-btn" disabled={team.activityState === "loading"} onclick={() => team.loadActivity()}>{team.activity ? "Refresh" : "View Log"}</button>
  </div>

  {#if team.activityState === "loading"}
    <div class="u-mt-8 u-fs-74 u-muted">Loading...</div>
  {:else if team.activityState === "failed"}
    <div class="u-mt-8 u-fs-74" style="color:var(--danger);">Something went wrong. Please try again.</div>
  {:else if team.activity && team.activity.length === 0}
    <div class="u-mt-8 u-fs-74 u-text-soft">No records yet</div>
  {:else if team.activity}
    <div class="u-mt-8" style="max-height:340px; overflow-y:auto;">
      {#each team.activity as row (row.id)}
        {@render entry(activityView(row), row.created_at)}
      {/each}
    </div>
  {/if}
</div>

{#snippet entry(view: ReturnType<typeof activityView>, at: string)}
  <div style="border-top:1px solid var(--line);padding:7px 0;">
    <div class="u-flex u-between u-gap-8">
      <strong style="font-size:0.76rem;color:{view.warn ? 'var(--danger)' : 'var(--green)'};">{view.title}</strong>
      <span class="u-fs-66 u-nowrap u-muted">{whenText(at)}</span>
    </div>
    {#if view.detail}
      <div class="u-fs-72 u-ink-soft" style="overflow-wrap:anywhere;">{view.detail}</div>
    {/if}
    <div class="u-fs-66 u-muted">{view.by}</div>
  </div>
{/snippet}
