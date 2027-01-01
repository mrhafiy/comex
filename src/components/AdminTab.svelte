<script lang="ts">
  import HelpLink from "./HelpLink.svelte";
  import { whenText } from "../lib/labels";
  import { onMount } from "svelte";
  import { session } from "../stores/session.svelte";
  import { subs } from "../stores/subs.svelte";
  import { HOLDERS_ONLY } from "../lib/money";
  import { untrack } from "svelte";
  import { market } from "../stores/market.svelte";
  import { orderStore } from "../stores/orders.svelte";
  import { team } from "../stores/team.svelte";
  import { offers } from "../stores/offers.svelte";
  import { shop } from "../stores/shop.svelte";
  import QrScanner from "./qrscanner.svelte";
  import type { CatalogItem } from "../types/comex";
  import PieceThumb from "./PieceThumb.svelte";
  import TeamVaultPanel from "./TeamVaultPanel.svelte";
  import ActivityLog from "./ActivityLog.svelte";
  import P2PAdminPanel from "./P2PAdminPanel.svelte";
  onMount(() => { if (session.pioneer) { team.loadCustomers(); offers.loadP2p(); team.loadStaff(); } });
  let deskSection = $state<"ORDERS" | "P2P" | "CATALOG" | "CUSTOMERS" | "VAULT">("ORDERS");
  type OrderFilter = "ALL" | "PENDING" | "COMPLETED" | "SHIPPED" | "AWAITING_PAYMENT_CHECK";
  let orderFilter = $state<OrderFilter>("ALL");
  const statusLabel = (status: string) => (status === "AWAITING_PAYMENT_CHECK" ? "TO CHECK" : status);
  let activeOrderId = $state<number | null>(null);
  let trackDraft = $state("");
  let serialDraft = $state("");
  let noteDraft = $state("");
  let custSearch = $state("");
  let tierFilter = $state<"ALL" | "MEMBER" | "SILVER" | "GOLD" | "SOVEREIGN">("ALL");
  let activeCrmUser = $state("");
  let crmNoteDraft = $state("");
  let crmTagDraft = $state("");
  const totalGmvGrams = $derived((orderStore.orders || []).filter((o) => o.status !== "AWAITING_PAYMENT_CHECK" && o.status !== "CANCELLED").reduce((acc, o) => acc + Number(o.cmxgold_amount || 0) * 0.01, 0));
  const pendingOrdersCount = $derived((orderStore.orders || []).filter((o) => o.status === "PENDING").length);
  let editId = $state("");
  let editorEl = $state<HTMLElement | null>(null);
  let flashForm = $state(false);
  let prodName = $state("");
  let prodPurity = $state<"916 (22K)" | "999 (24K)">("916 (22K)");
  let prodCategory = $state<"JEWELLERY" | "BULLION">("JEWELLERY");
  let prodStyle = $state<"RING" | "CHARM" | "BRACELET" | "WAFER" | "INGOT">("RING");
  let prodGrams = $state(2.0);
  let prodFee = $state(28);
  let prodBadge = $state("916 ARTISAN");
  let prodDesc = $state("");
  let prodImg = $state("");
  function getFilteredOrders() {
    const list = Array.isArray(orderStore.orders) ? orderStore.orders : [];
    return orderFilter === "ALL" ? list : list.filter((o) => o.status === orderFilter);
  }
  function getFilteredCustomers() {
    const list = Array.isArray(team.customers) ? team.customers : [];
    const q = custSearch.toLowerCase().trim();
    return list.filter((c) => {
      const matchTier = tierFilter === "ALL" || (c.tier || "MEMBER") === tierFilter;
      const hay = `${c.pi_username || ""} ${c.full_name || ""} ${c.wallet_pubkey || ""} ${c.crm_tags || ""}`.toLowerCase();
      return matchTier && (!q || hay.includes(q));
    });
  }
  function startEdit(item: CatalogItem) {
    editorEl?.scrollIntoView({ behavior: "smooth", block: "start" });
    flashForm = true; setTimeout(() => (flashForm = false), 1200);
    editId = item.id; prodName = item.name; prodPurity = item.purity;
    prodCategory = item.category; prodStyle = item.style; prodGrams = item.grams;
    prodFee = item.fee; prodBadge = item.badge; prodDesc = item.desc; prodImg = item.imageUrl || "";
  }
  function resetForm() {
    editId = ""; prodName = ""; prodPurity = "916 (22K)"; prodCategory = "JEWELLERY";
    prodStyle = "RING"; prodGrams = 2.0; prodFee = 28; prodBadge = "916 ARTISAN"; prodDesc = ""; prodImg = "";
  }
  function handlePhotoFile(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 360; canvas.height = 360;
      const ctx = canvas.getContext("2d");
      const minSide = Math.min(img.width, img.height);
      ctx?.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, 360, 360);
      prodImg = canvas.toDataURL("image/jpeg", 0.82);
    };
    img.src = URL.createObjectURL(file);
  }
  async function submitProduct() {
    const ok = await shop.saveCatalogItem({
      id: editId, name: prodName, purity: prodPurity, category: prodCategory, style: prodStyle,
      grams: prodGrams, fee: prodFee, badge: prodBadge, description: prodDesc, image_data: prodImg
    });
    if (ok) resetForm();
  }
  $effect(() => {
    if (session.isOwner) untrack(() => subs.load());
  });
</script>

<QrScanner />
<HelpLink topic="desk" />
<div class="panel" style="padding: 14px;">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
    <div>
      <div class="panel-head" style="margin-bottom: 2px;">Store Desk</div>
      <div style="font-size: 0.72rem; color: #57534e;">Role: <strong>{session.userRole}</strong> • @{session.pioneer}</div>
    </div>
    <span class="tag-verified">WEB3 POS</span>
  </div>
  <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 10px;">
    <div style="background: #faf6ee; border: 1px solid #e7dec8; border-radius: 8px; padding: 7px 6px; text-align: center;">
      <div style="font-size: 0.6rem; color: #78716c; text-transform: uppercase;">Gold Sold</div>
      <div style="font-size: 0.82rem; font-weight: 800; color: #064e3b;">{totalGmvGrams.toFixed(2)}g</div>
    </div>
    <div style="background: #faf6ee; border: 1px solid #e7dec8; border-radius: 8px; padding: 7px 6px; text-align: center;">
      <div style="font-size: 0.6rem; color: #78716c; text-transform: uppercase;">Pending</div>
      <div style="font-size: 0.82rem; font-weight: 800; color: #b45309;">{pendingOrdersCount}</div>
    </div>
    <div style="background: #faf6ee; border: 1px solid #e7dec8; border-radius: 8px; padding: 7px 6px; text-align: center;">
      <div style="font-size: 0.6rem; color: #78716c; text-transform: uppercase;">Pioneers</div>
      <div style="font-size: 0.82rem; font-weight: 800; color: #064e3b;">{team.customers.length}</div>
    </div>
    <div style="background: #faf6ee; border: 1px solid #e7dec8; border-radius: 8px; padding: 7px 6px; text-align: center;">
      <div style="font-size: 0.6rem; color: #78716c; text-transform: uppercase;">3.14K Mints</div>
      <div style="font-size: 0.82rem; font-weight: 800; color: #92400e;">{team.genesisMintedCount ?? 0}/3140</div>
    </div>
  </div>
  <div class="seg-grid" style="grid-template-columns: repeat(5, 1fr); gap: 4px; margin-bottom: 0;">
    <button type="button" class="seg-btn {deskSection === 'ORDERS' ? 'active' : ''}" style="padding: 7px 2px; font-size: 0.68rem;" onclick={() => (deskSection = "ORDERS")}>Orders</button>
    <button type="button" class="seg-btn {deskSection === 'P2P' ? 'active' : ''}" style="padding: 7px 2px; font-size: 0.68rem;" onclick={() => { deskSection = "P2P"; offers.loadP2p(); }}>P2P</button>
    <button type="button" class="seg-btn {deskSection === 'CATALOG' ? 'active' : ''}" style="padding: 7px 2px; font-size: 0.68rem;" onclick={() => (deskSection = "CATALOG")}>Catalog</button>
    <button type="button" class="seg-btn {deskSection === 'CUSTOMERS' ? 'active' : ''}" style="padding: 7px 2px; font-size: 0.68rem;" onclick={() => { deskSection = "CUSTOMERS"; team.loadCustomers(); }}>CRM</button>
    <button type="button" class="seg-btn {deskSection === 'VAULT' ? 'active' : ''}" style="padding: 7px 2px; font-size: 0.68rem;" onclick={() => { deskSection = "VAULT"; team.loadStaff(); }}>Team</button>
  </div>
</div>
{#if deskSection === "ORDERS"}
  <div class="panel">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
      <div class="panel-head" style="margin-bottom: 0;">Customer Orders</div>
      <button class="act-btn" onclick={() => orderStore.loadOrders()}>Refresh</button>
    </div>
    <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px;">
      {#each ["ALL", "AWAITING_PAYMENT_CHECK", "PENDING", "COMPLETED", "SHIPPED"] as st}
        <button type="button" onclick={() => (orderFilter = st as OrderFilter)} style="padding: 4px 10px; border-radius: 999px; font-size: 0.68rem; font-weight: 700; cursor: pointer; border: 1px solid {orderFilter === st ? '#065f46' : '#d6cbb5'}; background: {orderFilter === st ? '#064e3b' : '#faf6ee'}; color: {orderFilter === st ? '#fef3c7' : '#57534e'};">{statusLabel(st)}</button>
      {/each}
    </div>
    {#if getFilteredOrders().length === 0}
      <div style="font-size: 0.8rem; color: #78716c;">No orders in this status.</div>
    {/if}
    {#each getFilteredOrders() as o (o.id)}
      <div class="list-card">
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <strong style="color: #064e3b; font-size: 0.84rem;">{o.order_code} (@{o.pi_username})</strong>
          <span class="tag-verified">{statusLabel(o.status)}</span>
        </div>
        <div class="when">{whenText(o.created_at)}</div>
        <div style="font-size: 0.76rem; color: #44403c;">{o.item_label || o.order_type} • <strong>{o.cmxgold_amount} CMX</strong> ({(Number(o.cmxgold_amount) * 0.01).toFixed(2)}g)</div>
        {#if o.recipient_name || o.delivery_address}
          <div style="font-size: 0.72rem; color: #78716c; margin-top: 4px;">Ship to: {o.recipient_name} ({o.recipient_phone}) — {o.delivery_address}</div>
        {/if}
        {#if o.tracking_number || o.bar_serial || o.fulfillment_note}
          <div style="font-size: 0.7rem; color: #064e3b; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 5px 8px; border-radius: 6px; margin-top: 6px; line-height: 1.4;">
            {#if o.bar_serial}<div><strong>Assay / Bar Serial:</strong> {o.bar_serial}</div>{/if}
            {#if o.tracking_number}<div><strong>Courier Tracking:</strong> {o.tracking_number}</div>{/if}
            {#if o.fulfillment_note}<div><strong>Note:</strong> {o.fulfillment_note}</div>{/if}
          </div>
        {/if}
        {#if o.status === "AWAITING_PAYMENT_CHECK"}
          <div style="font-size: 0.72rem; color: #b45309; margin-top: 6px;">Payment not confirmed. Check it before handing over gold.</div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px;">
            {#if session.userRole === "OWNER"}
              <button type="button" class="act-btn" style="padding: 7px 8px;" onclick={() => orderStore.updateOrderStatus(o.id, "PENDING")}>Payment OK</button>
            {/if}
            <button type="button" class="act-btn" style="background: #e7dec8; color: #44403c; padding: 7px 8px;" onclick={() => orderStore.updateOrderStatus(o.id, "CANCELLED")}>Cancel Order</button>
          </div>
        {:else if activeOrderId !== o.id}
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px;">
            <button type="button" class="act-btn" style="background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; padding: 7px 8px;" onclick={() => {
              activeOrderId = o.id; trackDraft = o.tracking_number || ""; serialDraft = o.bar_serial || ""; noteDraft = o.fulfillment_note || "";
            }}>
              Dispatch
            </button>
            <button type="button" class="act-btn" style="padding: 7px 8px;" onclick={() => orderStore.updateOrderStatus(o.id, "COMPLETED")}>
              Done
            </button>
          </div>
        {:else}
          <div style="margin-top: 8px; padding: 9px; border-radius: 8px; background: #faf6ee; border: 1px solid #d6cbb5;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <span style="font-size: 0.7rem; font-weight: 700; color: #064e3b;">Dispatch & Assay ({o.order_code})</span>
              <button type="button" onclick={() => (activeOrderId = null)} style="font-size: 0.68rem; color: #78716c; background: transparent; border: none; cursor: pointer; font-weight: 700;">✕ Close</button>
            </div>
            <input bind:value={serialDraft} placeholder="Vault Bar / Assay Serial (e.g. LBMA-9999-MY01)" style="margin-bottom: 6px; font-size: 0.78rem;" />
            <input bind:value={trackDraft} placeholder="Courier Tracking # (e.g. DHL / J&T / PosLaju)" style="margin-bottom: 6px; font-size: 0.78rem;" />
            <input bind:value={noteDraft} placeholder="Dispatch / Counter pickup notes..." style="margin-bottom: 8px; font-size: 0.78rem;" />
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
              <button type="button" class="cta-gold" style="margin: 0; padding: 9px 6px; font-size: 0.74rem;" onclick={async () => {
                await orderStore.updateOrderStatus(o.id, "SHIPPED", { tracking_number: trackDraft, bar_serial: serialDraft, fulfillment_note: noteDraft });
                activeOrderId = null;
              }}>Ship Order</button>
              <button type="button" class="act-btn" style="margin: 0; padding: 9px 6px; font-size: 0.74rem;" onclick={async () => {
                await orderStore.updateOrderStatus(o.id, "COMPLETED", { tracking_number: trackDraft, bar_serial: serialDraft, fulfillment_note: noteDraft });
                activeOrderId = null;
              }}>Complete Order</button>
            </div>
          </div>
        {/if}
      </div>
    {/each}
  </div>
{/if}
{#if deskSection === "P2P"}
  <P2PAdminPanel />
{/if}
{#if deskSection === "CATALOG"}
  <div class="panel" bind:this={editorEl} style="scroll-margin-top: 14px; transition: box-shadow 0.3s ease; {flashForm ? 'box-shadow: 0 0 0 2px #d97706, 0 12px 24px rgba(217, 119, 6, 0.18);' : ''}">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
      <div class="panel-head" style="margin-bottom: 0;">{editId ? `Editing: ${prodName}` : "Add New 916 / 999 Piece"}</div>
      {#if editId}
        <button type="button" class="act-btn" style="background: #e7dec8; color: #44403c;" onclick={resetForm}>Cancel Edit</button>
      {/if}
    </div>
    <label for="prod-name">Piece Title</label>
    <input id="prod-name" bind:value={prodName} placeholder="e.g. 3g 916 Pulut Dakap Bracelet" />
    <div style="margin-bottom: 10px;">
      <label for="prod-cat">Category & Purity</label>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px;">
        <button
          type="button"
          class="seg-btn {prodCategory === 'JEWELLERY' ? 'active' : ''}"
          style="padding: 9px 6px; font-size: 0.76rem;"
          onclick={() => { prodCategory = "JEWELLERY"; prodPurity = "916 (22K)"; if (prodStyle === "WAFER" || prodStyle === "INGOT") prodStyle = "RING"; }}
        >
          916 Jewellery (22K)
        </button>
        <button
          type="button"
          class="seg-btn {prodCategory === 'BULLION' ? 'active' : ''}"
          style="padding: 9px 6px; font-size: 0.76rem;"
          onclick={() => { prodCategory = "BULLION"; prodPurity = "999 (24K)"; prodStyle = "WAFER"; }}
        >
          999 Bullion (24K)
        </button>
      </div>
      <label for="prod-style">Design Style</label>
      <div style="display: flex; gap: 6px; flex-wrap: wrap;">
        {#each (prodCategory === "JEWELLERY" ? ["RING", "BRACELET", "CHARM"] : ["WAFER", "INGOT"]) as st}
          <button
            type="button"
            class="seg-btn {prodStyle === st ? 'active' : ''}"
            style="padding: 7px 12px; font-size: 0.72rem; flex: 1;"
            onclick={() => (prodStyle = st as "RING" | "CHARM" | "BRACELET" | "WAFER" | "INGOT")}
          >
            {st}
          </button>
        {/each}
      </div>
    </div>
    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px;">
      <div><label for="prod-g">Weight (g)</label><input id="prod-g" type="number" step="0.1" min="0.1" bind:value={prodGrams} /></div>
      <div><label for="prod-fee">Workmanship (USD)</label><input id="prod-fee" type="number" step="1" min="0" bind:value={prodFee} /></div>
      <div><label for="prod-badge">Tag Badge</label><input id="prod-badge" bind:value={prodBadge} placeholder="916 NEW" /></div>
    </div>
    <label style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px; font-size: 0.74rem;">
      <input type="checkbox" style="width: auto; margin: 0;" checked={prodBadge === HOLDERS_ONLY} onchange={(e) => (prodBadge = e.currentTarget.checked ? HOLDERS_ONLY : "916 ARTISAN")} />
      For Genesis pass holders only
    </label>
    <label for="prod-desc">Craftsmanship & Hallmark Notes</label>
    <input id="prod-desc" bind:value={prodDesc} placeholder="Solid 22K 916 hallmarked piece" />
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; padding: 10px; border: 1px dashed #d97706; border-radius: 10px; background: #faf6ee;">
      <div style="font-size: 0.74rem; color: #44403c;">
        <strong>Product Photo:</strong> {prodImg ? "✓ Photo attached (360×360)" : "Optional camera/gallery upload"}
      </div>
      <label class="act-btn" style="margin: 0; cursor: pointer;">
        {prodImg ? "Change Photo" : "Upload Photo"}
        <input type="file" accept="image/*" style="display: none;" onchange={handlePhotoFile} />
      </label>
    </div>
    <button type="button" class="cta-gold" onclick={submitProduct}>{editId ? "Save Changes to Boutique" : "Publish Piece to Boutique"}</button>
  </div>
  <div class="panel">
    <div class="panel-head">Active Boutique Catalogue ({shop.mergedCatalog.length})</div>
    {#each shop.mergedCatalog as item (item.id)}
      <div class="list-card" style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
        <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
          <PieceThumb {item} />
          <div style="min-width: 0;">
            <div style="font-weight: 700; color: #064e3b; font-size: 0.84rem;">{item.name}</div>
            <div style="font-size: 0.7rem; color: #57534e;">{item.purity} • {item.grams}g • Workmanship ${item.fee}</div>
          </div>
        </div>
        <div style="display: flex; flex-direction: column; gap: 4px; flex-shrink: 0;">
          <button type="button" class="act-btn" onclick={() => startEdit(item)}>Edit / Photo</button>
          {#if item.id.startsWith("item_")}
            <button type="button" class="act-btn" style="background: #fee2e2; color: #991b1b;" onclick={() => shop.deleteCatalogItem(item.id)}>Delete</button>
          {/if}
        </div>
      </div>
    {/each}
  </div>
{/if}
{#if deskSection === "CUSTOMERS"}
  <div class="panel">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
      <div class="panel-head" style="margin-bottom: 0;">CRM ({team.customers.length})</div>
      <button type="button" class="act-btn" onclick={() => team.loadCustomers()}>Sync</button>
    </div>
    <input bind:value={custSearch} placeholder="Search @username, name, wallet..." />
    <div style="display: flex; gap: 5px; flex-wrap: wrap; margin-bottom: 10px;">
      {#each ["ALL", "MEMBER", "SILVER", "GOLD", "SOVEREIGN"] as tf}
        <button type="button" onclick={() => (tierFilter = tf as "ALL" | "MEMBER" | "SILVER" | "GOLD" | "SOVEREIGN")} style="padding: 3px 9px; border-radius: 999px; font-size: 0.65rem; font-weight: 700; cursor: pointer; border: 1px solid {tierFilter === tf ? '#065f46' : '#d6cbb5'}; background: {tierFilter === tf ? '#064e3b' : '#faf6ee'}; color: {tierFilter === tf ? '#fef3c7' : '#57534e'};">{tf}</button>
      {/each}
    </div>
    {#if getFilteredCustomers().length === 0}
      <div style="font-size: 0.78rem; color: #78716c;">No Pioneer profiles match this filter.</div>
    {/if}
    {#each getFilteredCustomers() as c (c.pi_username)}
      <div class="list-card">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px;">
          <div>
            <strong style="color: #064e3b; font-size: 0.86rem;">@{c.pi_username}</strong>
            {#if c.full_name}
              <span style="font-size: 0.74rem; color: #57534e;"> ({c.full_name})</span>
            {/if}
            {#if Array.isArray(c.genesis_tokens) && c.genesis_tokens.length > 0}
              <span style="margin-left: 5px; font-size: 0.64rem; background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; padding: 1px 6px; border-radius: 4px; font-weight: 700;">
                3.14K #{c.genesis_tokens.map((id: number) => String(id).padStart(4, "0")).join(", #")}
              </span>
            {/if}
          </div>
          <span class="tag-verified">{c.tier || "MEMBER"}</span>
        </div>
        <div style="font-size: 0.73rem; color: #44403c; margin-top: 4px;">
          LTV: <strong>{Number(c.total_grams || 0).toFixed(3)}g</strong> (${(Number(c.total_grams || 0) * market.spotGram).toFixed(2)}) • Orders: <strong>{c.total_orders}</strong> • Rebate: <strong>{Number(c.loyalty_cmx || 0).toFixed(4)} CMX</strong>
        </div>
        {#if c.phone || c.shipping_address}
          <div style="font-size: 0.7rem; color: #57534e; margin-top: 3px;">
            Contact: {c.phone || "—"} • {c.shipping_address || "No saved address"}
          </div>
        {/if}
        {#if c.wallet_pubkey}
          <div style="font-size: 0.67rem; font-family: monospace; color: #78716c; margin-top: 3px;">
            Wallet: {c.wallet_pubkey.slice(0, 8)}...{c.wallet_pubkey.slice(-8)}
          </div>
        {/if}
        {#if c.crm_notes}
          <div style="font-size: 0.7rem; color: #92400e; background: #fffbeb; padding: 4px 7px; border-radius: 6px; margin-top: 4px;">
            Note: {c.crm_notes}
          </div>
        {/if}
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 8px;">
          <button type="button" class="act-btn" onclick={() => team.updateCustomerCrm(c.pi_username, { bonus_cmx: 0.5 })}>+0.5 CMX</button>
          <button type="button" class="act-btn" style="background: #fef3c7; color: #92400e;" onclick={() => team.updateCustomerCrm(c.pi_username, { tier: c.tier === "GOLD" ? "SOVEREIGN" : "GOLD" })}>Upgrade</button>
          <button type="button" class="act-btn" style="background: #e7dec8; color: #1c1917;" onclick={() => { activeCrmUser = activeCrmUser === c.pi_username ? "" : c.pi_username; crmNoteDraft = c.crm_notes || ""; crmTagDraft = c.crm_tags || "PIONEER"; }}>
            {activeCrmUser === c.pi_username ? "Close" : "Notes"}
          </button>
        </div>
        {#if activeCrmUser === c.pi_username}
          <div style="margin-top: 8px; padding: 8px; border-radius: 8px; background: #faf6ee; border: 1px solid #d6cbb5;">
            <input bind:value={crmTagDraft} placeholder="CRM Tags (e.g. VIP, BULLION_COLLECTOR)" style="margin-bottom: 6px;" />
            <input bind:value={crmNoteDraft} placeholder="Internal staff note about this Pioneer..." style="margin-bottom: 6px;" />
            <button type="button" class="cta-gold" onclick={async () => { await team.updateCustomerCrm(c.pi_username, { crm_tags: crmTagDraft, crm_notes: crmNoteDraft }); activeCrmUser = ""; }}>
              Save
            </button>
          </div>
        {/if}
      </div>
    {/each}
  </div>
{/if}
{#if deskSection === "VAULT"}
  {#if session.isOwner}
    <div class="panel">
      <div class="panel-head">Monthly Plans</div>
      {#if subs.offers.length}
        <div style="font-size: 0.74rem; color: #57534e; margin-bottom: 10px;">Collect once a week. A plan collected too late stops renewing.</div>
        <button type="button" class="cta-gold" disabled={subs.busy} onclick={() => subs.collect()}>{subs.busy ? "Loading..." : "Collect Renewals"}</button>
      {:else}
        <div style="font-size: 0.74rem; color: #57534e;">Monthly plans aren't set up yet.</div>
      {/if}
    </div>
    <ActivityLog />
  {/if}
  <TeamVaultPanel />
{/if}
