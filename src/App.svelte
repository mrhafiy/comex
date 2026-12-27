<script lang="ts">
  import { onMount } from "svelte";
  import { comex } from "./stores/comex.svelte";
  import BuyTab from "./components/BuyTab.svelte";
  import ShopTab from "./components/ShopTab.svelte";
  import VendorTab from "./components/VendorTab.svelte";
  import P2PTab from "./components/P2PTab.svelte";
  import VaultTab from "./components/VaultTab.svelte";
  import AdminTab from "./components/AdminTab.svelte";
  import VaultProofStrip from "./components/VaultProofStrip.svelte";

  onMount(() => {
    comex.initPiSdk();
    const sync = () => { const h = window.location.hash.replace(/^#\/?/, ""); if (["buy","shop","stores","p2p","vault","desk"].includes(h)) comex.tab = h as any; };
    sync(); window.addEventListener("hashchange", sync);
  });
</script>

<div class="shell">
  <div class="topbar">
    <div class="brand">
      <div class="crest">Au</div>
      <div>
        <div class="brand-name">COMEX Jewellers</div>
        <div class="brand-tag">999 Gold • 916 Fine Jewellery • v{__APP_VERSION__}</div>
      </div>
    </div>
    {#if comex.pioneer}
      <span class="user-pill">● @{comex.pioneer}</span>
    {:else}
      <button class="auth-btn" onclick={() => comex.handleLogin()}>Sign in with Pi</button>
    {/if}
  </div>

  <VaultProofStrip />

  {#if comex.tab === "buy"}
    <BuyTab />
  {:else if comex.tab === "shop"}
    <ShopTab />
  {:else if comex.tab === "stores"}
    <VendorTab />
  {:else if comex.tab === "p2p"}
    <P2PTab />
  {:else if comex.tab === "vault"}
    <VaultTab />
  {:else if comex.tab === "desk" && comex.isAdmin}
    <AdminTab />
  {/if}

  {#if comex.notice}
    <div class="boutique-toast-wrap">
      <div class="boutique-toast">
        <div style="font-size: 0.82rem; line-height: 1.4; letter-spacing: 0.01em;">
          <span style="color: #fde68a; font-weight: 700; margin-right: 6px;">✦</span>{comex.notice}
        </div>
        <button
          type="button"
          onclick={() => (comex.notice = "")}
          style="background: rgba(254, 243, 199, 0.16); border: 1px solid #d97706; color: #fef3c7; border-radius: 4px; padding: 5px 10px; font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.08em; cursor: pointer; flex-shrink: 0;"
        >
          OK
        </button>
      </div>
    </div>
  {/if}

  <div class="dock-wrap">
    <nav class="dock">
      <button class="dock-tab {comex.tab === 'buy' ? 'active' : ''}" onclick={() => { comex.tab = "buy"; window.location.hash = "#/buy"; }}>
        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>
        Buy
      </button>
      <button class="dock-tab {comex.tab === 'shop' ? 'active' : ''}" onclick={() => { comex.tab = "shop"; window.location.hash = "#/shop"; }}>
        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
        Shop
      </button>
      <button class="dock-tab {comex.tab === 'stores' ? 'active' : ''}" onclick={() => { comex.tab = "stores"; window.location.hash = "#/stores"; }}>
        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        Stores
      </button>
      <button class="dock-tab {comex.tab === 'p2p' ? 'active' : ''}" onclick={() => { comex.tab = "p2p"; window.location.hash = "#/p2p"; comex.loadP2p(); }}>
        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
        P2P
      </button>
      <button class="dock-tab {comex.tab === 'vault' ? 'active' : ''}" onclick={() => { comex.tab = "vault"; window.location.hash = "#/vault"; comex.loadOrders(); }}>
        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        Vault
      </button>
      {#if comex.isAdmin}
        <button class="dock-tab {comex.tab === 'desk' ? 'active' : ''}" onclick={() => { comex.tab = "desk"; window.location.hash = "#/desk"; comex.loadOrders(); }}>
          <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
          Admin
        </button>
      {/if}
    </nav>
  </div>
</div>
