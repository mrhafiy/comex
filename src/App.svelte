<script lang="ts">
  import { onMount, type Component } from "svelte";
  import { ui } from "./stores/ui.svelte";
  import { session } from "./stores/session.svelte";
  import { orderStore } from "./stores/orders.svelte";
  import { offers } from "./stores/offers.svelte";
  import { startApp } from "./stores/app";
  import VaultProofStrip from "./components/VaultProofStrip.svelte";
  import HelpSheet from "./components/HelpSheet.svelte";
  import Welcome from "./components/Welcome.svelte";

  const NAV_ITEMS = [
    { id: "buy", label: "Buy", icon: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>' },
    { id: "shop", label: "Shop", icon: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>' },
    { id: "p2p", label: "P2P", icon: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>' },
    { id: "vault", label: "Vault", icon: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>' },
    { id: "desk", label: "Admin", adminOnly: true, icon: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>' }
  ] as const;

  type ScreenId = (typeof NAV_ITEMS)[number]["id"];
  const SCREEN_IDS = NAV_ITEMS.map((item) => item.id) as readonly ScreenId[];
  const TAB_LOADERS = {
    buy: () => import("./components/BuyTab.svelte"),
    shop: () => import("./components/ShopTab.svelte"),
    p2p: () => import("./components/P2PTab.svelte"),
    vault: () => import("./components/VaultTab.svelte"),
    desk: () => import("./components/AdminTab.svelte")
  } satisfies Record<ScreenId, () => Promise<{ default: Component }>>;

  const scrollByTab = new Map<ScreenId, number>();
  let retryTick = $state(0);

  function parseRoute(hash: string): { tab: ScreenId; param?: string } | null {
    const clean = hash.replace(/^#\/?/, "");
    if (clean === "") return { tab: "buy" };
    const [rawTab, ...rest] = clean.split("/");
    const mapped = rawTab === "stores" ? "shop" : rawTab;
    const tab = SCREEN_IDS.find((s) => s === mapped);
    if (!tab) return null;
    return { tab, param: rest.length ? rest.join("/") : undefined };
  }

  /** Fetch what a screen shows, however the person got there. */
  function refresh(tab: ScreenId) {
    if (tab === "p2p") offers.loadP2p();
    if (tab === "vault" || tab === "desk") orderStore.loadOrders();
  }

  // Tapping the screen you're already on refreshes it.
  function open(tab: ScreenId) {
    if (parseRoute(window.location.hash)?.tab === tab) refresh(tab);
    else ui.go(tab);
  }

  function retryLoad() {
    retryTick += 1;
  }

  onMount(() => {
    ui.loadPrefs();
    startApp();
    const sync = () => {
      const route = parseRoute(window.location.hash);
      if (!route) return;
      if (route.tab !== ui.tab) {
        scrollByTab.set(ui.tab as ScreenId, window.scrollY);
        ui.tab = route.tab;
        const savedY = scrollByTab.get(route.tab) ?? 0;
        requestAnimationFrame(() => window.scrollTo(0, savedY));
      }
      refresh(route.tab);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  });
</script>

<div class="shell">
  <div class="topbar">
    <div class="brand">
      <div class="crest"><img class="crest-img" src="/icon-192.png" alt="COMEX" /></div>
      <div>
        <div class="brand-name">COMEX Jewellers</div>
        <div class="brand-tag">999 Gold • 916 Jewellery</div>
      </div>
    </div>
    <button type="button" class="help-btn" aria-label="Help" onclick={() => (ui.helpOpen = true)}>?</button>
    {#if session.pioneer}
      <span class="user-pill">● @{session.pioneer}</span>
    {:else}
      <button type="button" class="auth-btn" onclick={() => session.handleLogin()}>
        <span class="auth-btn-inner">
          <svg class="auth-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <span>Pi Login</span>
        </span>
      </button>
    {/if}
  </div>

  <VaultProofStrip />

  <!-- A screen that fails shows a retry button instead of blanking the app. Changing tabs starts afresh. -->
  {#key `${ui.tab}:${retryTick}`}
    <svelte:boundary onerror={(e) => console.error("screen", e)}>
      {#if ui.tab === "desk" && !session.isAdmin}
        <div class="panel">
          <div class="panel-head">Team Area</div>
          {#if session.pioneer}
            <p class="note">This page is for the shop team.</p>
            <button type="button" class="cta-gold" onclick={() => ui.go("buy")}>Buy Gold</button>
          {:else}
            <p class="note">Sign in to continue.</p>
            <button type="button" class="cta-gold" onclick={() => session.handleLogin()}>Sign In</button>
          {/if}
        </div>
      {:else if SCREEN_IDS.includes(ui.tab as ScreenId)}
        {#await TAB_LOADERS[ui.tab as ScreenId]()}
          <div class="screen-status">Loading...</div>
        {:then { default: ActiveTab }}
          <ActiveTab />
        {:catch}
          <div class="panel">
            <p class="note">Something went wrong. Please try again.</p>
            <button type="button" class="cta-gold" onclick={retryLoad}>Try Again</button>
          </div>
        {/await}
      {/if}

      {#snippet failed(_error, reset)}
        <div class="panel">
          <p class="note">Something went wrong. Please try again.</p>
          <button type="button" class="cta-gold" onclick={reset}>Try Again</button>
        </div>
      {/snippet}
    </svelte:boundary>
  {/key}

  {#if ui.notice}
    <div class="boutique-toast-wrap" role="status" aria-live="polite">
      <div class="boutique-toast">
        <div class="toast-body">
          <span class="toast-star" aria-hidden="true">✦</span>{ui.notice}
        </div>
        <button type="button" class="toast-ok" onclick={() => (ui.notice = "")}>OK</button>
      </div>
    </div>
  {/if}

  <HelpSheet />
  <Welcome />

  <div class="dock-wrap">
    <nav class="dock" aria-label="Main navigation">
      {#each NAV_ITEMS as item (item.id)}
        {#if !("adminOnly" in item && item.adminOnly) || session.isAdmin}
          <button
            type="button"
            class="dock-tab {ui.tab === item.id ? 'active' : ''}"
            aria-current={ui.tab === item.id ? "page" : undefined}
            onclick={() => open(item.id)}
          >
            <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">{@html item.icon}</svg>
            {item.label}
          </button>
        {/if}
      {/each}
    </nav>
  </div>
</div>

<style>
  .crest-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: inherit;
    display: block;
  }
  .auth-btn-inner {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .auth-icon {
    flex-shrink: 0;
  }
  .screen-status {
    padding: 24px 0;
    text-align: center;
    color: #78716c;
    font-size: 0.82rem;
  }
  .toast-body {
    font-size: 0.82rem;
    line-height: 1.4;
    letter-spacing: 0.01em;
  }
  .toast-star {
    color: #fde68a;
    font-weight: 700;
    margin-right: 6px;
  }
  .toast-ok {
    background: rgba(254, 243, 199, 0.16);
    border: 1px solid #d97706;
    color: #fef3c7;
    border-radius: 4px;
    padding: 5px 10px;
    font-size: 0.68rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    cursor: pointer;
    flex-shrink: 0;
  }
</style>
