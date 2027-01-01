<script lang="ts">
  import { ui } from "../stores/ui.svelte";

  type Step = {
    title: string;
    text: string;
    selector: string;
    pad?: number;
    radius?: number;
  };

  const STEPS: Step[] = [
    {
      title: "Save in real gold",
      text: "Start from 0.01g and track live gold and Pi prices right inside COMEX.",
      selector: ".topbar",
      pad: 6,
      radius: 14
    },
    {
      title: "Your Pi account",
      text: "Sign in with Pi to buy gold, check your orders, and unlock holder perks.",
      selector: ".auth-btn, .user-pill",
      pad: 6,
      radius: 999
    },
    {
      title: "Quick navigation",
      text: "Switch between Buy, Shop, P2P escrow, and your Vault from the bottom dock.",
      selector: ".dock",
      pad: 6,
      radius: 18
    },
    {
      title: "Replay the tour",
      text: "Tap this button anytime for help, prices, or to replay this guide.",
      selector: ".help-btn",
      pad: 6,
      radius: 999
    }
  ];

  let step = $state(0);
  let rect = $state<{ top: number; left: number; width: number; height: number; radius: number } | null>(null);
  const current = $derived(STEPS[step]);
  const last = $derived(step === STEPS.length - 1);

  function measure() {
    if (!ui.guideOpen || typeof document === "undefined") {
      rect = null;
      return;
    }
    const el = document.querySelector(current.selector) as HTMLElement | null;
    if (!el) {
      rect = null;
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = current.pad ?? 6;
    rect = {
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: Math.min(window.innerHeight - 8, r.height + pad * 2),
      radius: current.radius ?? 14
    };
  }

  $effect(() => {
    void ui.guideOpen;
    void step;
    if (!ui.guideOpen || typeof window === "undefined") {
      rect = null;
      return;
    }
    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  });

  function close() {
    ui.closeGuide();
    step = 0;
  }
</script>

{#if ui.guideOpen}
  <div class="tour-root" role="presentation">
    {#if rect}
      <div
        class="tour-spotlight"
        style={`top:${rect.top}px;left:${rect.left}px;width:${rect.width}px;height:${rect.height}px;border-radius:${rect.radius}px;`}
        aria-hidden="true"
      ></div>
    {:else}
      <div class="tour-backdrop" aria-hidden="true"></div>
    {/if}

    <div
      class={["tour-card", current.selector === ".dock" && "above-dock"]}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome guide"
    >
      <div class="tour-head">
        <div class="tour-dots" aria-hidden="true">
          {#each STEPS as s, i (s.title)}
            <span class={["tour-dot", i === step && "active"]}></span>
          {/each}
        </div>
        <button type="button" class="tour-skip" onclick={close}>Skip ×</button>
      </div>

      <div class="tour-title">{current.title}</div>
      <p class="tour-text">{current.text}</p>

      <div class="tour-actions">
        {#if step > 0}
          <button type="button" class="tour-back" onclick={() => (step -= 1)}>‹ Back</button>
        {/if}
        <button type="button" class="tour-next" onclick={() => (last ? close() : (step += 1))}>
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
    z-index: 1200;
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
    border: 2px solid rgba(251, 191, 36, 0.85);
    transition:
      top 220ms ease,
      left 220ms ease,
      width 220ms ease,
      height 220ms ease,
      border-radius 220ms ease;
    pointer-events: none;
  }
  .tour-card {
    position: fixed;
    left: 50%;
    bottom: max(16px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    width: min(calc(100vw - 24px), 420px);
    background: #fffdf8;
    color: var(--ink);
    border-radius: 20px;
    padding: 18px 18px 16px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
    border: 1px solid var(--line);
  }
  .tour-card.above-dock {
    bottom: max(92px, calc(env(safe-area-inset-bottom) + 84px));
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
