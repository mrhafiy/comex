<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import type { TabId } from "../types/comex";
  import { ui } from "../stores/ui.svelte";
  import { session } from "../stores/session.svelte";
  import { orderStore } from "../stores/orders.svelte";
  import { offers } from "../stores/offers.svelte";
  import { startApp } from "../stores/app";
  import VaultProofStrip from "../components/VaultProofStrip.svelte";
  import HelpSheet from "../components/HelpSheet.svelte";
  import Welcome from "../components/Welcome.svelte";
  import IntroCard from "../components/IntroCard.svelte";
  import "../global.css";

  let { children } = $props();

  const NAV_ITEMS = [
    { id: "buy", href: "/buy", label: "Buy", icon: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>' },
    { id: "shop", href: "/shop", label: "Shop", icon: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>' },
    { id: "p2p", href: "/p2p", label: "P2P", icon: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>' },
    { id: "vault", href: "/vault", label: "Vault", icon: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>' },
    { id: "admin", href: "/admin", label: "Admin", adminOnly: true, icon: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>' }
  ] as const;

  const isActive = (href: string) => {
    const path = page.url.pathname;
    if (href === "/buy") return path === "/" || path.startsWith("/buy");
    if (href === "/shop") return path.startsWith("/shop") || path.startsWith("/stores");
    return path.startsWith(href);
  };

  function pathToTab(path: string): TabId {
    if (path.startsWith("/shop") || path.startsWith("/stores")) return "shop";
    if (path.startsWith("/p2p")) return "p2p";
    if (path.startsWith("/vault")) return "vault";
    if (path.startsWith("/admin")) return "desk";
    return "buy";
  }

  onMount(() => {
    ui.loadPrefs();
    ui.setNavigator((tab) => {
      const target = tab === "desk" ? "/admin" : `/${tab}`;
      if (page.url.pathname !== target) void goto(target);
    });
    startApp();
    return () => ui.setNavigator(null);
  });

  $effect(() => {
    const path = page.url.pathname;
    ui.tab = pathToTab(path);
    if (path.startsWith("/p2p")) offers.loadP2p();
    if (path.startsWith("/vault") || path.startsWith("/admin")) orderStore.loadOrders();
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
    <button type="button" class="help-btn" data-tour="help" aria-label="Help" onclick={() => (ui.helpOpen = true)}>?</button>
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

  <svelte:boundary onerror={(e) => console.error("screen", e)}>
    {@render children()}
    {#snippet failed(_error, reset)}
      <div class="panel">
        <p class="note">Something went wrong. Please try again.</p>
        <button type="button" class="cta-gold" onclick={reset}>Try Again</button>
      </div>
    {/snippet}
  </svelte:boundary>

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
  <IntroCard />

  <div class="dock-wrap">
    <nav class="dock" aria-label="Main navigation">
      {#each NAV_ITEMS as item (item.id)}
        {#if !("adminOnly" in item && item.adminOnly) || session.isAdmin}
          <a
            href={item.href}
            data-tour={"nav-" + item.id}
            class={["dock-tab", isActive(item.href) && "active"]}
            aria-current={isActive(item.href) ? "page" : undefined}
          >
            <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">{@html item.icon}</svg>
            {item.label}
          </a>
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
  .toast-body {
    font-size: 0.82rem;
    line-height: 1.4;
    letter-spacing: 0.01em;
  }
  .toast-star {
    color: var(--gold-soft);
    font-weight: 700;
    margin-right: 6px;
  }
  .toast-ok {
    background: rgba(254, 243, 199, 0.16);
    border: 1px solid var(--amber);
    color: var(--gold-tint);
    border-radius: 4px;
    padding: 5px 10px;
    font-size: 0.68rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    cursor: pointer;
    flex-shrink: 0;
  }
  a.dock-tab {
    text-decoration: none;
  }
</style>
