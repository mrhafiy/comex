<script lang="ts">
  import { comex, CATALOG } from "../stores/comex.svelte";
  import type { CatalogItem } from "../types/comex";

  let category = $state<"ALL" | "BULLION" | "JEWELLERY">("ALL");
  let checkoutOpen = $state(false);

  const filteredItems = $derived(
    category === "ALL" ? CATALOG : CATALOG.filter((i) => i.category === category)
  );

  const totalCmx = $derived(comex.selectedPiece.cmx * comex.pieceQty);
  const totalGrams = $derived((comex.selectedPiece.grams * comex.pieceQty).toFixed(2));
  const totalFeeUsd = $derived(comex.selectedPiece.fee * comex.pieceQty);
  const directGoldUsd = $derived(totalCmx * comex.unitUsd + totalFeeUsd);

  function openCheckout(item: CatalogItem) {
    comex.selectedPiece = item;
    comex.pieceQty = 1;
    checkoutOpen = true;
  }
</script>

<div class="panel">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
    <div>
      <div class="panel-head" style="margin-bottom: 2px;">COMEX Jewellery Boutique</div>
      <div style="font-size: 0.75rem; color: #57534e;">999.9 Assay Wafers & 916 (22K) Hallmarked Pieces</div>
    </div>
  </div>

  <div class="seg-grid" style="grid-template-columns: 1fr 1fr 1fr; margin-bottom: 14px;">
    <button type="button" class="seg-btn {category === 'ALL' ? 'active' : ''}" onclick={() => (category = "ALL")}>All ({CATALOG.length})</button>
    <button type="button" class="seg-btn {category === 'BULLION' ? 'active' : ''}" onclick={() => (category = "BULLION")}>999 Wafers</button>
    <button type="button" class="seg-btn {category === 'JEWELLERY' ? 'active' : ''}" onclick={() => (category = "JEWELLERY")}>916 Jewellery</button>
  </div>

  {#each filteredItems as item (item.id)}
    
    <div class="list-card" style="display: flex; flex-direction: column; gap: 8px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
        <div>
          <div style="font-weight: 700; color: #064e3b; font-size: 0.92rem;">{item.name}</div>
          <div style="font-size: 0.72rem; color: #78716c; margin-top: 2px;">{item.desc}</div>
        </div>
        <span class="tag-verified" style="white-space: nowrap;">{item.badge}</span>
      </div>

      <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 6px; border-top: 1px solid #ede4d3;">
        <div style="font-size: 0.76rem; color: #44403c; line-height: 1.4;">
          <span>{item.purity} • <strong>{item.grams.toFixed(2)}g</strong> ({item.cmx} CMX)</span><br />
          <span style="color: #b45309; font-weight: 700;">Est. ${(item.cmx * comex.unitUsd + item.fee).toFixed(2)} {comex.fmtLocal((item.cmx * comex.unitUsd + item.fee))}</span>
          <span style="color: #78716c;"> (incl. ${item.fee} upah)</span>
        </div>
        <button class="act-btn" onclick={() => openCheckout(item)}>Select Piece</button>
      </div>
    </div>
  {/each}
</div>

{#if checkoutOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) checkoutOpen = false; }}>
    <div class="modal-sheet">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
        <div class="panel-head" style="margin-bottom: 0;">{comex.selectedPiece.name}</div>
        <button class="act-btn" style="background: #e7dec8; color: #44403c;" onclick={() => (checkoutOpen = false)}>Close</button>
      </div>

      <div class="seg-grid" style="grid-template-columns: 1fr 1fr; margin-bottom: 12px;">
        <button type="button" class="seg-btn {comex.shopPayMode === 'REDEEM_CMX' ? 'active' : ''}" onclick={() => (comex.shopPayMode = "REDEEM_CMX")}>
          Redeem CMXGOLD
        </button>
        <button type="button" class="seg-btn {comex.shopPayMode === 'DIRECT_ORDER' ? 'active' : ''}" onclick={() => (comex.shopPayMode = "DIRECT_ORDER")}>
          Direct Purchase
        </button>
      </div>

      <div class="seg-grid" style="grid-template-columns: 1fr 1fr; margin-bottom: 12px;">
        <button type="button" class="seg-btn {comex.fulfillMode === 'COUNTER_PICKUP' ? 'active' : ''}" onclick={() => (comex.fulfillMode = "COUNTER_PICKUP")}>
          Shop Pickup
        </button>
        <button type="button" class="seg-btn {comex.fulfillMode === 'DELIVERY' ? 'active' : ''}" onclick={() => (comex.fulfillMode = "DELIVERY")}>
          Insured Courier
        </button>
      </div>

      {#if comex.fulfillMode === "DELIVERY"}
        <label for="shop-name">Recipient Full Name</label>
        <input id="shop-name" bind:value={comex.custName} placeholder="Full name on ID" />
        <label for="shop-phone">Contact Number</label>
        <input id="shop-phone" bind:value={comex.custPhone} placeholder="+60..." />
        <label for="shop-addr">Shipping Address</label>
        <input id="shop-addr" bind:value={comex.custAddr} placeholder="Street, Postcode, City, State" />
      {/if}

      <label for="shop-qty">Piece Quantity</label>
      <input id="shop-qty" type="number" bind:value={comex.pieceQty} min="1" step="1" />

      <div class="quote-strip">
        {#if comex.shopPayMode === "REDEEM_CMX"}
          <span>Redeem: <strong>{totalCmx} CMX ({totalGrams}g)</strong></span>
          <span>Workmanship: <strong>+${totalFeeUsd} {comex.fmtLocal(totalFeeUsd)}</strong></span>
        {:else}
          <span>Weight: <strong>{totalGrams}g ({comex.selectedPiece.purity})</strong></span>
          <span>Total: <strong>${directGoldUsd.toFixed(2)} {comex.fmtLocal(directGoldUsd)}</strong></span>
        {/if}
      </div>

      <button class="cta-gold" onclick={() => { checkoutOpen = false; comex.handleShopCheckout(); }}>
        {!comex.pioneer
          ? "Sign in with Pi to Order"
          : comex.shopPayMode === "REDEEM_CMX"
            ? `Redeem ${comex.pieceQty} × ${comex.selectedPiece.name}`
            : `Order ${comex.pieceQty} × ${comex.selectedPiece.name}`}
      </button>
    </div>
  </div>
{/if}
