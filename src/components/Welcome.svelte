<script lang="ts">
  import { untrack } from "svelte";
  import { ui } from "../stores/ui.svelte";
  import { TOURS } from "../lib/tours";
  import { bringIntoView, closeWindows, placeSpot, reveal, type Spot } from "../lib/tourDriver";
  import type { TabId } from "../types/comex";

  let step = $state(0);
  let spot = $state<Spot | null>(null);
  let busy = $state(false);
  let cardHeight = $state(0);
  let target: HTMLElement | null = null;
  let home: TabId = "buy"; // where the guide was opened, to go back to
  let turn = 0; // drops the result of a step that was closed before it appeared
  const steps = $derived(TOURS[ui.tour]);
  const current = $derived(steps[Math.min(step, steps.length - 1)]);
  const last = $derived(step >= steps.length - 1);

  function measure() {
    spot = target?.isConnected ? placeSpot(target.getBoundingClientRect(), window.innerWidth, window.innerHeight, cardHeight) : null;
  }

  // Steps whose button isn't there (signed out, no offers yet) are passed over.
  async function show(from: number, by: 1 | -1) {
    const mine = ++turn;
    busy = true;
    for (let i = from; i >= 0 && i < steps.length; i += by) {
      const el = await reveal(steps[i], { tab: () => ui.tab, go: (tab) => ui.go(tab), alive: () => mine === turn });
      if (mine !== turn) return;
      if (!el) continue;
      step = i;
      target = el;
      bringIntoView(el);
      measure();
      busy = false;
      // Pictures and fonts can still shift the page a moment later.
      setTimeout(() => { if (mine === turn) measure(); }, 350);
      return;
    }
    busy = false;
    if (by === 1) close();
    else void show(step, 1);
  }

  function close() {
    turn++;
    closeWindows();
    ui.closeGuide();
    if (ui.tab !== home) ui.go(home);
    window.scrollTo(0, 0);
    step = 0;
    spot = null;
    target = null;
    busy = false;
  }

  $effect(() => {
    if (!ui.guideOpen) return;
    void ui.tour;
    untrack(() => {
      home = ui.tab;
      step = 0;
      spot = null;
      void show(0, 1);
    });
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  });
</script>

{#if ui.guideOpen}
  <div class="tour-root" role="presentation">
    {#if spot}
      <div
        class="tour-spotlight"
        style={`top:${spot.top}px;left:${spot.left}px;width:${spot.width}px;height:${spot.height}px;`}
        aria-hidden="true"
      ></div>
      {#if spot.arrow}
        <div class={["tour-arrow", spot.cardOnTop && "down"]} style={`top:${spot.arrow.top}px;left:${spot.arrow.left}px;`} aria-hidden="true">
          <svg width="28" height="32" viewBox="0 0 28 32"><path d="M14 2 26 16h-7v14H9V16H2Z" fill="#fbbf24" stroke="#78350f" stroke-width="1.5" stroke-linejoin="round" /></svg>
        </div>
      {/if}
    {:else}
      <div class="tour-backdrop" aria-hidden="true"></div>
    {/if}

    <div
      class={["tour-card", spot?.cardOnTop && "on-top"]}
      bind:clientHeight={cardHeight}
      role="dialog"
      aria-modal="true"
      aria-label="Guide"
    >
      <div class="tour-head">
        <div class="tour-dots" aria-hidden="true">
          {#each steps as s, i (s.title)}
            <span class={["tour-dot", i === step && "active"]}></span>
          {/each}
        </div>
        <button type="button" class="tour-skip" onclick={close}>Skip ×</button>
      </div>

      <div class="tour-title">{current.title}</div>
      <p class="tour-text">{current.text}</p>

      <div class="tour-actions">
        {#if step > 0}
          <button type="button" class="tour-back" disabled={busy} onclick={() => show(step - 1, -1)}>‹ Back</button>
        {/if}
        <button type="button" class="tour-next" disabled={busy} onclick={() => (last ? close() : show(step + 1, 1))}>
          {last ? "Done" : "Next ›"}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .tour-root {
    position: fixed;
    inset: 0;
    z-index: 10000; /* above open windows, which the guide also walks through */
    pointer-events: auto;
  }
  .tour-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.62);
  }
  .tour-spotlight {
    position: fixed;
    box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.62);
    border: 3px solid #fbbf24;
    border-radius: 14px;
    transition:
      top 220ms ease,
      left 220ms ease,
      width 220ms ease,
      height 220ms ease;
    pointer-events: none;
  }
  .tour-card {
    position: fixed;
    left: 50%;
    bottom: max(28px, env(safe-area-inset-bottom)); /* clear of the phone's own buttons */
    transform: translateX(-50%);
    width: min(calc(100vw - 24px), 420px);
    background: #fffdf8;
    color: var(--ink);
    border-radius: 20px;
    padding: 18px 18px 16px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
    border: 1px solid var(--line);
  }
  .tour-card.on-top {
    top: max(12px, env(safe-area-inset-top));
    bottom: auto;
  }
  .tour-arrow {
    position: fixed;
    width: 28px;
    height: 32px;
    pointer-events: none;
    animation: tour-nudge 0.9s ease-in-out infinite alternate;
  }
  .tour-arrow.down svg {
    transform: rotate(180deg);
  }
  @keyframes tour-nudge {
    to {
      translate: 0 5px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .tour-arrow {
      animation: none;
    }
  }
  .tour-back:disabled,
  .tour-next:disabled {
    opacity: 0.6;
  }
  .tour-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }
  .tour-dots {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .tour-dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--line-strong);
    transition: width 200ms ease, background 200ms ease;
  }
  .tour-dot.active {
    width: 22px;
    background: var(--green-soft);
  }
  .tour-skip {
    background: none;
    border: none;
    color: var(--text-soft);
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
    padding: 4px 6px;
  }
  .tour-title {
    font-size: 1.05rem;
    font-weight: 700;
    margin: 0 0 4px;
    color: var(--green);
  }
  .tour-text {
    font-size: 0.86rem;
    line-height: 1.45;
    color: var(--ink-soft);
    margin: 0 0 16px;
  }
  .tour-actions {
    display: flex;
    gap: 10px;
  }
  .tour-back {
    background: #f5efe0;
    color: var(--ink);
    border: 1px solid var(--line-strong);
    border-radius: 12px;
    padding: 11px 16px;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
  }
  .tour-next {
    flex: 1;
    background: var(--green-soft);
    color: var(--gold-tint);
    border: none;
    border-radius: 12px;
    padding: 11px 16px;
    font-size: 0.9rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>
