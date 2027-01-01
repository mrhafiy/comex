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
  <div class="u-row-between u-mb-10">
    <div>
      <div class="panel-head u-mb-2">Store Desk</div>
      <div class="u-fs-72 u-text-soft">Role: <strong>{session.userRole}</strong> • @{session.pioneer}</div>
    </div>
    <span class="tag-verified">WEB3 POS</span>
  </div>
  <div class="u-grid u-gap-6 u-mb-10" style="grid-template-columns:repeat(4, 1fr);">
    <div class="stat-box">
      <div class="u-fs-60 u-upper u-muted">Gold Sold</div>
      <div class="u-fs-82 u-heavy u-green">{totalGmvGrams.toFixed(2)}g</div>
    </div>
    <div class="stat-box">
      <div class="u-fs-60 u-upper u-muted">Pending</div>
      <div class="u-fs-82 u-heavy u-gold">{pendingOrdersCount}</div>
    </div>
    <div class="stat-box">
      <div class="u-fs-60 u-upper u-muted">Pioneers</div>
      <div class="u-fs-82 u-heavy u-green">{team.customers.length}</div>
    </div>
    <div class="stat-box">
      <div class="u-fs-60 u-upper u-muted">3.14K Mints</div>
      <div class="u-fs-82 u-heavy u-bronze">{team.genesisMintedCount ?? 0}/3140</div>
    </div>
  </div>
  <div class="seg-grid u-gap-4 u-mb-0" style="grid-template-columns:repeat(5, 1fr);">
    <button type="button" class="seg-btn {deskSection === 'ORDERS' ? 'active' : ''} u-fs-68" style="padding:7px 2px;" data-tour="desk-tab-orders" onclick={() => (deskSection = "ORDERS")}>Orders</button>
    <button type="button" class="seg-btn {deskSection === 'P2P' ? 'active' : ''} u-fs-68" style="padding:7px 2px;" onclick={() => { deskSection = "P2P"; offers.loadP2p(); }}>P2P</button>
    <button type="button" class="seg-btn {deskSection === 'CATALOG' ? 'active' : ''} u-fs-68" style="padding:7px 2px;" data-tour="desk-tab-catalog" onclick={() => (deskSection = "CATALOG")}>Catalog</button>
    <button type="button" class="seg-btn {deskSection === 'CUSTOMERS' ? 'active' : ''} u-fs-68" style="padding:7px 2px;" onclick={() => { deskSection = "CUSTOMERS"; team.loadCustomers(); }}>CRM</button>
    <button type="button" class="seg-btn {deskSection === 'VAULT' ? 'active' : ''} u-fs-68" style="padding:7px 2px;" onclick={() => { deskSection = "VAULT"; team.loadStaff(); }}>Team</button>
  </div>
</div>
{#if deskSection === "ORDERS"}
  <div class="panel" data-tour="desk-orders">
    <div class="u-row-between u-mb-10">
      <div class="panel-head u-mb-0">Customer Orders</div>
      <button class="act-btn" onclick={() => orderStore.loadOrders()}>Refresh</button>
    </div>
    <div class="u-flex u-wrap u-gap-6 u-mb-12">
      {#each ["ALL", "AWAITING_PAYMENT_CHECK", "PENDING", "COMPLETED", "SHIPPED"] as st}
        <button type="button" onclick={() => (orderFilter = st as OrderFilter)} style="padding: 4px 10px; border-radius: 999px; font-size: 0.68rem; font-weight: 700; cursor: pointer; border: 1px solid {orderFilter === st ? 'var(--green-soft)' : 'var(--line-strong)'}; background: {orderFilter === st ? 'var(--green)' : 'var(--ivory)'}; color: {orderFilter === st ? 'var(--gold-tint)' : 'var(--text-soft)'};">{statusLabel(st)}</button>
      {/each}
    </div>
    {#if getFilteredOrders().length === 0}
      <div class="u-fs-80 u-muted">No orders in this status.</div>
    {/if}
    {#each getFilteredOrders() as o (o.id)}
      <div class="list-card">
        <div class="u-flex u-between u-mb-4">
          <strong class="u-fs-84 u-green">{o.order_code} (@{o.pi_username})</strong>
          <span class="tag-verified">{statusLabel(o.status)}</span>
        </div>
        <div class="when">{whenText(o.created_at)}</div>
        <div class="u-fs-76 u-ink-soft">{o.item_label || o.order_type} • <strong>{o.cmxgold_amount} CMX</strong> ({(Number(o.cmxgold_amount) * 0.01).toFixed(2)}g)</div>
        {#if o.recipient_name || o.delivery_address}
          <div class="u-mt-4 u-fs-72 u-muted">Ship to: {o.recipient_name} ({o.recipient_phone}) — {o.delivery_address}</div>
        {/if}
        {#if o.tracking_number || o.bar_serial || o.fulfillment_note}
          <div class="u-mt-6 u-fs-70 u-green" style="background:var(--green-tint); border:1px solid #a7f3d0; padding:5px 8px; border-radius:6px; line-height:1.4;">
            {#if o.bar_serial}<div><strong>Assay / Bar Serial:</strong> {o.bar_serial}</div>{/if}
            {#if o.tracking_number}<div><strong>Courier Tracking:</strong> {o.tracking_number}</div>{/if}
            {#if o.fulfillment_note}<div><strong>Note:</strong> {o.fulfillment_note}</div>{/if}
          </div>
        {/if}
        {#if o.status === "AWAITING_PAYMENT_CHECK"}
          <div class="u-mt-6 u-fs-72 u-gold">Payment not confirmed. Check it before handing over gold.</div>
          <div class="u-grid-2 u-gap-6 u-mt-8">
            {#if session.userRole === "OWNER"}
              <button type="button" class="act-btn" style="padding: 7px 8px;" onclick={() => orderStore.updateOrderStatus(o.id, "PENDING")}>Payment OK</button>
            {/if}
            <button type="button" class="act-btn btn-quiet" style="padding:7px 8px;" onclick={() => orderStore.updateOrderStatus(o.id, "CANCELLED")}>Cancel Order</button>
          </div>
        {:else if activeOrderId !== o.id}
          <div class="u-grid-2 u-gap-6 u-mt-8">
            <button type="button" class="act-btn u-bronze" style="background:var(--gold-tint); border:1px solid #f59e0b; padding:7px 8px;" onclick={() => {
              activeOrderId = o.id; trackDraft = o.tracking_number || ""; serialDraft = o.bar_serial || ""; noteDraft = o.fulfillment_note || "";
            }}>
              Dispatch
            </button>
            <button type="button" class="act-btn" style="padding: 7px 8px;" onclick={() => orderStore.updateOrderStatus(o.id, "COMPLETED")}>
              Done
            </button>
          </div>
        {:else}
          <div class="u-mt-8" style="padding:9px; border-radius:8px; background:var(--ivory); border:1px solid var(--line-strong);">
            <div class="u-row-between u-mb-6">
              <span class="u-fs-70 u-bold u-green">Dispatch & Assay ({o.order_code})</span>
              <button type="button" onclick={() => (activeOrderId = null)} class="u-fs-68 u-bold u-muted" style="background:transparent; border:none; cursor:pointer;">✕ Close</button>
            </div>
            <input bind:value={serialDraft} placeholder="Vault Bar / Assay Serial (e.g. LBMA-9999-MY01)" class="u-mb-6 u-fs-78" />
            <input bind:value={trackDraft} placeholder="Courier Tracking # (e.g. DHL / J&T / PosLaju)" class="u-mb-6 u-fs-78" />
            <input bind:value={noteDraft} placeholder="Dispatch / Counter pickup notes..." class="u-mb-8 u-fs-78" />
            <div class="u-grid-2 u-gap-6">
              <button type="button" class="cta-gold u-m-0 u-fs-74" style="padding:9px 6px;" onclick={async () => {
                await orderStore.updateOrderStatus(o.id, "SHIPPED", { tracking_number: trackDraft, bar_serial: serialDraft, fulfillment_note: noteDraft });
                activeOrderId = null;
              }}>Ship Order</button>
              <button type="button" class="act-btn u-m-0 u-fs-74" data-tour="desk-complete" style="padding:9px 6px;" onclick={async () => {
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
  <div class="panel" data-tour="desk-add" bind:this={editorEl} style="scroll-margin-top: 14px; transition: box-shadow 0.3s ease; {flashForm ? 'box-shadow: 0 0 0 2px var(--amber), 0 12px 24px rgba(217, 119, 6, 0.18);' : ''}">
    <div class="u-row-between u-mb-10">
      <div class="panel-head u-mb-0">{editId ? `Editing: ${prodName}` : "Add New 916 / 999 Piece"}</div>
      {#if editId}
        <button type="button" class="act-btn btn-quiet" onclick={resetForm}>Cancel Edit</button>
      {/if}
    </div>
    <label for="prod-name">Piece Title</label>
    <input id="prod-name" bind:value={prodName} placeholder="e.g. 3g 916 Pulut Dakap Bracelet" />
    <div class="u-mb-10">
      <label for="prod-cat">Category & Purity</label>
      <div class="u-grid-2 u-gap-8 u-mb-10">
        <button
          type="button"
          class="seg-btn {prodCategory === 'JEWELLERY' ? 'active' : ''} u-fs-76"
          style="padding:9px 6px;"
          onclick={() => { prodCategory = "JEWELLERY"; prodPurity = "916 (22K)"; if (prodStyle === "WAFER" || prodStyle === "INGOT") prodStyle = "RING"; }}
        >
          916 Jewellery (22K)
        </button>
        <button
          type="button"
          class="seg-btn {prodCategory === 'BULLION' ? 'active' : ''} u-fs-76"
          style="padding:9px 6px;"
          onclick={() => { prodCategory = "BULLION"; prodPurity = "999 (24K)"; prodStyle = "WAFER"; }}
        >
          999 Bullion (24K)
        </button>
      </div>
      <label for="prod-style">Design Style</label>
      <div class="u-flex u-wrap u-gap-6">
        {#each (prodCategory === "JEWELLERY" ? ["RING", "BRACELET", "CHARM"] : ["WAFER", "INGOT"]) as st}
          <button
            type="button"
            class="seg-btn {prodStyle === st ? 'active' : ''} u-fs-72"
            style="padding:7px 12px; flex:1;"
            onclick={() => (prodStyle = st as "RING" | "CHARM" | "BRACELET" | "WAFER" | "INGOT")}
          >
            {st}
          </button>
        {/each}
      </div>
    </div>
    <div class="u-grid-3 u-gap-8">
      <div><label for="prod-g">Weight (g)</label><input id="prod-g" type="number" step="0.1" min="0.1" bind:value={prodGrams} /></div>
      <div><label for="prod-fee">Workmanship (USD)</label><input id="prod-fee" type="number" step="1" min="0" bind:value={prodFee} /></div>
      <div><label for="prod-badge">Tag Badge</label><input id="prod-badge" bind:value={prodBadge} placeholder="916 NEW" /></div>
    </div>
    <label class="u-flex u-items-center u-gap-8 u-mb-8 u-fs-74">
      <input type="checkbox" class="u-m-0" style="width:auto;" checked={prodBadge === HOLDERS_ONLY} onchange={(e) => (prodBadge = e.currentTarget.checked ? HOLDERS_ONLY : "916 ARTISAN")} />
      For Genesis pass holders only
    </label>
    <label for="prod-desc">Craftsmanship & Hallmark Notes</label>
    <input id="prod-desc" bind:value={prodDesc} placeholder="Solid 22K 916 hallmarked piece" />
    <div class="u-row-between u-gap-8 u-mb-12" style="padding:10px; border:1px dashed var(--amber); border-radius:10px; background:var(--ivory);">
      <div class="u-fs-74 u-ink-soft">
        <strong>Product Photo:</strong> {prodImg ? "✓ Photo attached (360×360)" : "Optional camera/gallery upload"}
      </div>
      <label class="act-btn u-m-0" style="cursor:pointer;">
        {prodImg ? "Change Photo" : "Upload Photo"}
        <input type="file" accept="image/*" style="display: none;" onchange={handlePhotoFile} />
      </label>
    </div>
    <button type="button" class="cta-gold" onclick={submitProduct}>{editId ? "Save Changes to Boutique" : "Publish Piece to Boutique"}</button>
  </div>
  <div class="panel">
    <div class="panel-head">Active Boutique Catalogue ({shop.mergedCatalog.length})</div>
    {#each shop.mergedCatalog as item (item.id)}
      <div class="list-card u-row-between u-gap-10">
        <div class="u-flex u-items-center u-gap-10" style="min-width:0;">
          <PieceThumb {item} />
          <div style="min-width: 0;">
            <div class="u-fs-84 u-bold u-green">{item.name}</div>
            <div class="u-fs-70 u-text-soft">{item.purity} • {item.grams}g • Workmanship ${item.fee}</div>
          </div>
        </div>
        <div class="u-flex u-column u-noshrink u-gap-4">
          <button type="button" class="act-btn" onclick={() => startEdit(item)}>Edit / Photo</button>
          {#if item.id.startsWith("item_")}
            <button type="button" class="act-btn" style="background: #fee2e2; color: var(--danger);" onclick={() => shop.deleteCatalogItem(item.id)}>Delete</button>
          {/if}
        </div>
      </div>
    {/each}
  </div>
{/if}
{#if deskSection === "CUSTOMERS"}
  <div class="panel">
    <div class="u-row-between u-mb-10">
      <div class="panel-head u-mb-0">CRM ({team.customers.length})</div>
      <button type="button" class="act-btn" onclick={() => team.loadCustomers()}>Sync</button>
    </div>
    <input bind:value={custSearch} placeholder="Search @username, name, wallet..." />
    <div class="u-flex u-wrap u-mb-10" style="gap:5px;">
      {#each ["ALL", "MEMBER", "SILVER", "GOLD", "SOVEREIGN"] as tf}
        <button type="button" onclick={() => (tierFilter = tf as "ALL" | "MEMBER" | "SILVER" | "GOLD" | "SOVEREIGN")} style="padding: 3px 9px; border-radius: 999px; font-size: 0.65rem; font-weight: 700; cursor: pointer; border: 1px solid {tierFilter === tf ? 'var(--green-soft)' : 'var(--line-strong)'}; background: {tierFilter === tf ? 'var(--green)' : 'var(--ivory)'}; color: {tierFilter === tf ? 'var(--gold-tint)' : 'var(--text-soft)'};">{tf}</button>
      {/each}
    </div>
    {#if getFilteredCustomers().length === 0}
      <div class="u-fs-78 u-muted">No Pioneer profiles match this filter.</div>
    {/if}
    {#each getFilteredCustomers() as c (c.pi_username)}
      <div class="list-card">
        <div class="u-flex u-between u-gap-6" style="align-items:flex-start;">
          <div>
            <strong class="u-fs-86 u-green">@{c.pi_username}</strong>
            {#if c.full_name}
              <span class="u-fs-74 u-text-soft"> ({c.full_name})</span>
            {/if}
            {#if Array.isArray(c.genesis_tokens) && c.genesis_tokens.length > 0}
              <span class="u-bold u-bronze" style="margin-left:5px; font-size:0.64rem; background:var(--gold-tint); border:1px solid #f59e0b; padding:1px 6px; border-radius:4px;">
                3.14K #{c.genesis_tokens.map((id: number) => String(id).padStart(4, "0")).join(", #")}
              </span>
            {/if}
          </div>
          <span class="tag-verified">{c.tier || "MEMBER"}</span>
        </div>
        <div class="u-mt-4 u-ink-soft" style="font-size:0.73rem;">
          LTV: <strong>{Number(c.total_grams || 0).toFixed(3)}g</strong> (${(Number(c.total_grams || 0) * market.spotGram).toFixed(2)}) • Orders: <strong>{c.total_orders}</strong> • Rebate: <strong>{Number(c.loyalty_cmx || 0).toFixed(4)} CMX</strong>
        </div>
        {#if c.phone || c.shipping_address}
          <div class="u-fs-70 u-text-soft" style="margin-top:3px;">
            Contact: {c.phone || "—"} • {c.shipping_address || "No saved address"}
          </div>
        {/if}
        {#if c.wallet_pubkey}
          <div class="u-muted" style="font-size:0.67rem; font-family:monospace; margin-top:3px;">
            Wallet: {c.wallet_pubkey.slice(0, 8)}...{c.wallet_pubkey.slice(-8)}
          </div>
        {/if}
        {#if c.crm_notes}
          <div class="u-mt-4 u-fs-70 u-bronze" style="background:#fffbeb; padding:4px 7px; border-radius:6px;">
            Note: {c.crm_notes}
          </div>
        {/if}
        <div class="u-grid u-gap-6 u-mt-8" style="grid-template-columns:repeat(3, 1fr);">
          <button type="button" class="act-btn" onclick={() => team.updateCustomerCrm(c.pi_username, { bonus_cmx: 0.5 })}>+0.5 CMX</button>
          <button type="button" class="act-btn u-bronze" style="background:var(--gold-tint);" onclick={() => team.updateCustomerCrm(c.pi_username, { tier: c.tier === "GOLD" ? "SOVEREIGN" : "GOLD" })}>Upgrade</button>
          <button type="button" class="act-btn u-ink" style="background:var(--line);" onclick={() => { activeCrmUser = activeCrmUser === c.pi_username ? "" : c.pi_username; crmNoteDraft = c.crm_notes || ""; crmTagDraft = c.crm_tags || "PIONEER"; }}>
            {activeCrmUser === c.pi_username ? "Close" : "Notes"}
          </button>
        </div>
        {#if activeCrmUser === c.pi_username}
          <div class="u-mt-8" style="padding:8px; border-radius:8px; background:var(--ivory); border:1px solid var(--line-strong);">
            <input bind:value={crmTagDraft} placeholder="CRM Tags (e.g. VIP, BULLION_COLLECTOR)" class="u-mb-6" />
            <input bind:value={crmNoteDraft} placeholder="Internal staff note about this Pioneer..." class="u-mb-6" />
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
        <div class="u-mb-10 u-fs-74 u-text-soft">Collect once a week. A plan collected too late stops renewing.</div>
        <button type="button" class="cta-gold" disabled={subs.busy} onclick={() => subs.collect()}>{subs.busy ? "Loading..." : "Collect Renewals"}</button>
      {:else}
        <div class="u-fs-74 u-text-soft">Monthly plans aren't set up yet.</div>
      {/if}
    </div>
    <ActivityLog />
  {/if}
  <TeamVaultPanel />
{/if}
