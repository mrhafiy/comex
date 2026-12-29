<script lang="ts">
  import { onMount } from "svelte";
  import { ui } from "./stores/ui.svelte";
  import { session } from "./stores/session.svelte";
  import { orderStore } from "./stores/orders.svelte";
  import { offers } from "./stores/offers.svelte";
  import { startApp } from "./stores/app";
  import BuyTab from "./components/BuyTab.svelte";
  import ShopTab from "./components/ShopTab.svelte";
  import P2PTab from "./components/P2PTab.svelte";
  import VaultTab from "./components/VaultTab.svelte";
  import VaultProofStrip from "./components/VaultProofStrip.svelte";
  import HelpSheet from "./components/HelpSheet.svelte";
  import Welcome from "./components/Welcome.svelte";

  onMount(() => {
    ui.loadPrefs();
    startApp();
    const sync = () => { const h = window.location.hash.replace(/^#\/?/, ""); if (h === "stores") { ui.tab = "shop"; return; } if (["buy","shop","p2p","vault","desk"].includes(h)) ui.tab = h as any; };
    sync(); window.addEventListener("hashchange", sync);
  });
</script>

<div class="shell">
  <div class="topbar">
    <div class="brand">
      <div class="crest"><img src="/icon-192.png" alt="COMEX" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" /></div>
      <div>
        <div class="brand-name">COMEX Jewellers</div>
        <div class="brand-tag">999 Gold • 916 Fine Jewellery • v{__APP_VERSION__}</div>
      </div>
    </div>
    <button type="button" class="help-btn" aria-label="Help" onclick={() => (ui.helpOpen = true)}>?</button>
    {#if session.pioneer}
      <span class="user-pill">● @{session.pioneer}</span>
    {:else}
      <button class="auth-btn" onclick={() => session.handleLogin()}><span style="display:inline-flex;align-items:center;gap:5px;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span>Pi Login</span></span></button>
    {/if}
  </div>

  <VaultProofStrip />

  {#if ui.tab === "buy"}
    <BuyTab />
  {:else if ui.tab === "shop"}
    <ShopTab />
  {:else if ui.tab === "p2p"}
    <P2PTab />
  {:else if ui.tab === "vault"}
    <VaultTab />
  {:else if ui.tab === "desk" && session.isAdmin}
    <!-- Loaded only for the team, so customers don't download the admin desk. -->
    {#await import("./components/AdminTab.svelte")}
      <div style="padding: 24px 0; text-align: center; color: #78716c; font-size: 0.82rem;">Loading...</div>
    {:then { default: AdminTab }}
      <AdminTab />
    {:catch}
      <div style="padding: 24px 0; text-align: center; color: #78716c; font-size: 0.82rem;">Something went wrong. Please try again.</div>
    {/await}
  {/if}

  {#if ui.notice}
    <div class="boutique-toast-wrap">
      <div class="boutique-toast">
        <div style="font-size: 0.82rem; line-height: 1.4; letter-spacing: 0.01em;">
          <span style="color: #fde68a; font-weight: 700; margin-right: 6px;">✦</span>{ui.notice}
        </div>
        <button
          type="button"
          onclick={() => (ui.notice = "")}
          style="background: rgba(254, 243, 199, 0.16); border: 1px solid #d97706; color: #fef3c7; border-radius: 4px; padding: 5px 10px; font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.08em; cursor: pointer; flex-shrink: 0;"
        >
          OK
        </button>
      </div>
    </div>
  {/if}

  <HelpSheet />
  <Welcome />

  <div class="dock-wrap">
    <nav class="dock">
      <button class="dock-tab {ui.tab === 'buy' ? 'active' : ''}" onclick={() => { ui.tab = "buy"; window.location.hash = "#/buy"; }}>
        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>
        Buy
      </button>
      <button class="dock-tab {ui.tab === 'shop' ? 'active' : ''}" onclick={() => { ui.tab = "shop"; window.location.hash = "#/shop"; }}>
        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
        Shop
      </button>
      <button class="dock-tab {ui.tab === 'p2p' ? 'active' : ''}" onclick={() => { ui.tab = "p2p"; window.location.hash = "#/p2p"; offers.loadP2p(); }}>
        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
        P2P
      </button>
      <button class="dock-tab {ui.tab === 'vault' ? 'active' : ''}" onclick={() => { ui.tab = "vault"; window.location.hash = "#/vault"; orderStore.loadOrders(); }}>
        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        Vault
      </button>
      {#if session.isAdmin}
        <button class="dock-tab {ui.tab === 'desk' ? 'active' : ''}" onclick={() => { ui.tab = "desk"; window.location.hash = "#/desk"; orderStore.loadOrders(); }}>
          <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
          Admin
        </button>
      {/if}
    </nav>
  </div>
</div>
