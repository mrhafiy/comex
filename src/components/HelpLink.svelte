<script lang="ts">
  import { ui } from "../stores/ui.svelte";
  import type { HelpId } from "../lib/help";

  let { topic }: { topic: HelpId } = $props();
</script>

<div class="help-link-row">
  <button type="button" class="help-link" onclick={() => ui.startTour(topic)}>How it works</button>
</div>

<style>
  .help-link-row {
    display: flex;
    justify-content: flex-end;
    margin: 0 0 6px;
  }
  .help-link {
    background: none;
    border: none;
    padding: 6px 4px;
    font: inherit;
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--bronze);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
</style>
