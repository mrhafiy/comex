<script lang="ts">
  import { ui } from "../stores/ui.svelte";
</script>

{#if ui.introOpen && !ui.guideOpen}
  <!-- Room to scroll, so the card never hides the end of a screen. -->
  <div class="intro-room" aria-hidden="true"></div>
  <aside class="intro-card" aria-label="New here">
    <span>New to COMEX?</span>
    <button type="button" class="intro-go" onclick={() => ui.startTour("welcome")}>How It Works</button>
    <button type="button" class="intro-close" aria-label="Close" onclick={() => ui.closeIntro()}>×</button>
  </aside>
{/if}

<style>
  .intro-room {
    height: 56px;
  }
  .intro-card {
    position: fixed;
    left: 16px;
    right: 16px;
    bottom: calc(92px + env(safe-area-inset-bottom, 0px));
    max-width: 428px;
    margin: 0 auto;
    min-height: 48px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 6px 6px 14px;
    background: linear-gradient(155deg, var(--green) 0%, var(--green-deep) 100%);
    color: #fffbeb;
    border: 1px solid var(--amber);
    border-radius: 12px;
    box-shadow: 0 10px 24px rgba(2, 44, 34, 0.3);
    font-size: 0.8rem;
    z-index: 60;
    animation: toastDrop 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .intro-card span {
    flex: 1;
  }
  .intro-go,
  .intro-close {
    border: none;
    min-height: 34px;
    cursor: pointer;
    font: inherit;
  }
  .intro-go {
    flex-shrink: 0;
    padding: 0 12px;
    border-radius: 8px;
    background: var(--amber);
    color: var(--green-deep);
    font-weight: 700;
  }
  .intro-close {
    flex-shrink: 0;
    width: 34px;
    background: none;
    color: inherit;
    font-size: 1.2rem;
    line-height: 1;
  }
</style>
