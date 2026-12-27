<script lang="ts">
  import { comex, CATALOG } from "../stores/comex.svelte";
  import type { CatalogItem } from "../types/comex";
  import PieceThumb from "./PieceThumb.svelte";
  import PopUpDropEvent from "./PopUpDropEvent.svelte";
  import VendorTab from "./VendorTab.svelte";
  import { shopCharge } from "../lib/money";
  let category = $state<"ALL" | "BULLION" | "JEWELLERY">("ALL");
  let weightFilter = $state<"ALL" | 1 | 2 | 5>("ALL");
  let styleFilter = $state<"ALL" | "CHARM" | "RING" | "BRACELET">("ALL");
  let checkoutOpen = $state(false);
  let shopView = $state<"boutique" | "vendors">(typeof window !== "undefined" && window.location.hash === "#/stores" ? "vendors" : "boutique");
  const filteredItems = $derived(
    comex.mergedCatalog.filter((i) => {
      if (comex.selectedAutoSaveVendor) {
        const vMatch = comex.verifiedVendors.find((v) => v.slug === comex.selectedAutoSaveVendor);
        if (vMatch && Number((i as any).vendor_id) !== Number(vMatch.id)) return false;
      }
      if (category !== "ALL" && i.category !== category) return false;
      if (weightFilter !== "ALL" && i.grams !== weightFilter) return false;
      if (category === "JEWELLERY" && styleFilter !== "ALL" && i.style !== styleFilter) return false;
      return true;
    })
  );
  const totalCmx = $derived(comex.selectedPiece.cmx * comex.pieceQty);
  const totalGrams = $derived((comex.selectedPiece.grams * comex.pieceQty).toFixed(2));
  const totalFeeUsd = $derived(comex.selectedPiece.fee * comex.pieceQty);
  const availLoyaltyCmx = $derived(Number(comex.profile?.loyalty_cmx || 0));
  const price = (loyaltyCmx: number) =>
    shopCharge({ mode: comex.shopPayMode, cmx: comex.selectedPiece.cmx, fee: comex.selectedPiece.fee, qty: comex.pieceQty, unit: comex.unitUsd, loyaltyCmx });
  const usableLoyaltyCmx = $derived(price(availLoyaltyCmx).redeemCmx);
  const loyaltyDiscountUsd = $derived(comex.useLoyaltyDiscount ? usableLoyaltyCmx * comex.unitUsd : 0);
  const finalPayableUsd = $derived(price(comex.useLoyaltyDiscount ? availLoyaltyCmx : 0).chargeUsd);
  function openCheckout(item: CatalogItem) {
    comex.selectedPiece = item;
    comex.pieceQty = 1;
    comex.useLoyaltyDiscount = false;
    checkoutOpen = true;
  }
</script>

<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;background:#efe7d6;padding:4px;border-radius:10px;">
  <button type="button" class="seg-btn {shopView === 'boutique' ? 'active' : ''}" style="padding:7px;font-size:0.76rem;" onclick={() => (shopView = "boutique")}>Boutique</button>
  <button type="button" class="seg-btn {shopView === 'vendors' ? 'active' : ''}" style="padding:7px;font-size:0.76rem;" onclick={() => (shopView = "vendors")}>Vendors ({comex.verifiedVendors.length})</button>
</div>

{#if shopView === "vendors"}
  <VendorTab />
{:else}
<div class="panel" style="padding: 16px 14px;">
  <div style="margin-bottom: 12px; padding: 0 2px;">
    <div class="panel-head" style="margin-bottom: 4px; font-size: 1.05rem;">Boutique</div>
    <div style="font-size: 0.76rem; color: #57534e; line-height: 1.35;">999.9 Assay Wafers & 916 (22K) Hallmarked Pieces</div>
  </div>
  <PopUpDropEvent mode="banner" />
  <div style="margin-bottom: 10px;">
    <select
      aria-label="Filter by Store"
      bind:value={comex.selectedAutoSaveVendor}
      style="width: 100%; padding: 8px 10px; border-radius: 8px; border: 1px solid #d6cbb5; background: #faf6ee; color: #1c1917; font-size: 0.78rem; font-weight: 600;"
    >
      <option value="">All Stores & COMEX Vault</option>
      {#each comex.verifiedVendors as v}
        <option value={v.slug}>{v.shop_name} ({v.vendor_type === "BULLION_999" ? "999 Bullion" : "916 Jewellery"})</option>
      {/each}
    </select>
  </div>
  <div class="seg-grid" style="grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 10px;">
    <button type="button" class="seg-btn {category === 'ALL' ? 'active' : ''}" style="padding: 9px 6px;" onclick={() => { category = "ALL"; styleFilter = "ALL"; }}>
      All ({comex.mergedCatalog.length})
    </button>
    <button type="button" class="seg-btn {category === 'BULLION' ? 'active' : ''}" style="padding: 9px 6px;" onclick={() => { category = "BULLION"; styleFilter = "ALL"; }}>
      999 Wafers
    </button>
    <button type="button" class="seg-btn {category === 'JEWELLERY' ? 'active' : ''}" style="padding: 9px 6px;" onclick={() => (category = "JEWELLERY")}>
      916 Jewellery
    </button>
  </div>
  <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: {category === 'JEWELLERY' ? '8px' : '14px'};">
    {#each [["ALL", "Any Weight"], [1, "1g"], [2, "2g"], [5, "5g"]] as [wVal, wLabel]}
      <button
        type="button"
        onclick={() => (weightFilter = wVal as "ALL" | 1 | 2 | 5)}
        style="padding: 5px 10px; border-radius: 999px; font-size: 0.7rem; font-weight: 600; cursor: pointer; border: 1px solid {weightFilter === wVal ? '#065f46' : '#d6cbb5'}; background: {weightFilter === wVal ? '#064e3b' : '#faf6ee'}; color: {weightFilter === wVal ? '#fef3c7' : '#57534e'};"
      >
        {wLabel}
      </button>
    {/each}
  </div>
  {#if category === "JEWELLERY"}
    <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px;">
      {#each [["ALL", "All 916"], ["CHARM", "Charms"], ["RING", "Rings"], ["BRACELET", "Bracelets"]] as [sVal, sLabel]}
        <button
          type="button"
          onclick={() => (styleFilter = sVal as "ALL" | "CHARM" | "RING" | "BRACELET")}
          style="padding: 5px 10px; border-radius: 999px; font-size: 0.7rem; font-weight: 600; cursor: pointer; border: 1px solid {styleFilter === sVal ? '#b45309' : '#d6cbb5'}; background: {styleFilter === sVal ? '#fef3c7' : '#fff'}; color: {styleFilter === sVal ? '#92400e' : '#57534e'};"
        >
          {sLabel}
        </button>
      {/each}
    </div>
  {/if}
  {#if filteredItems.length === 0}
    <div class="list-card" style="text-align: center; padding: 18px; font-size: 0.78rem; color: #78716c;">
      No matching items.
      <button type="button" class="act-btn" style="margin-top: 8px; display: inline-block;" onclick={() => { category = "ALL"; weightFilter = "ALL"; styleFilter = "ALL"; }}>
        Reset Filters
      </button>
    </div>
  {/if}
  <div style="display: flex; flex-direction: column; gap: 12px;">
    {#each filteredItems as item (item.id)}
      <div class="list-card" style="margin-bottom: 0; padding: 14px; display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; align-items: flex-start; gap: 12px;">
          <PieceThumb {item} />
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px;">
              <div style="font-weight: 700; color: #064e3b; font-size: 0.92rem; line-height: 1.25;">{item.name}</div>
              <span class="tag-verified" style="white-space: nowrap; flex-shrink: 0;">{item.badge}</span>
            </div>
            <div style="font-size: 0.73rem; color: #78716c; margin-top: 4px; line-height: 1.38;">{item.desc}</div>
            {#if (item as any).vendor_name}<div style="font-size: 0.7rem; color: #065f46; font-weight: 600; margin-top: 4px;">Store: {(item as any).vendor_name}{(item as any).nft_asset_code ? ` • NFT ${(item as any).nft_asset_code}` : ""}</div>{/if}
          </div>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 10px; border-top: 1px solid #ede4d3;">
          <div style="font-size: 0.75rem; color: #44403c; line-height: 1.45;">
            <div>{item.purity} • <strong>{item.grams.toFixed(2)}g</strong> ({item.cmx} CMX)</div>
            <div>
              <span style="color: #b45309; font-weight: 700;">Est. ${(item.cmx * comex.unitUsd + item.fee).toFixed(2)} {comex.fmtLocal(item.cmx * comex.unitUsd + item.fee)}</span>
              <span style="color: #78716c;"> (incl. ${item.fee} upah)</span>
            </div>
          </div>
          <button class="act-btn" style="white-space: nowrap; flex-shrink: 0; padding: 10px 14px;" onclick={() => openCheckout(item)}>Select</button>
        </div>
      </div>
    {/each}
  </div>
</div>
{#if checkoutOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) checkoutOpen = false; }}>
    <div class="modal-sheet">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
        <div>
          <div class="panel-head" style="margin-bottom: 2px;">{comex.selectedPiece.name}</div>
          <div style="font-size: 0.72rem; font-weight: 600; color: #065f46;">
            Sold by: {(comex.selectedPiece as any).vendor_name ? `${(comex.selectedPiece as any).vendor_name} • 6-Digit PIN Escrow` : "COMEX Official Vault"}
          </div>
        </div>
        <button class="act-btn" style="background: #e7dec8; color: #44403c;" onclick={() => (checkoutOpen = false)}>Close</button>
      </div>
      <div class="seg-grid" style="grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px;">
        <button type="button" class="seg-btn {comex.shopPayMode === 'REDEEM_CMX' ? 'active' : ''}" onclick={() => (comex.shopPayMode = "REDEEM_CMX")}>
          Redeem CMXGOLD
        </button>
        <button type="button" class="seg-btn {comex.shopPayMode === 'DIRECT_ORDER' ? 'active' : ''}" onclick={() => (comex.shopPayMode = "DIRECT_ORDER")}>
          Direct Purchase
        </button>
      </div>
      <div class="seg-grid" style="grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px;">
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
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;"><button type="button" class="act-btn" style="padding:6px 12px;background:#e7dec8;color:#1c1917;" onclick={() => (comex.pieceQty = Math.max(1, comex.pieceQty - 1))}>-</button><strong style="min-width:24px;text-align:center;">{comex.pieceQty}</strong><button type="button" class="act-btn" style="padding:6px 12px;" onclick={() => (comex.pieceQty = (comex.selectedPiece as any).vendor_id ? 1 : comex.pieceQty + 1)}>+</button></div>
      {#if comex.pioneer && usableLoyaltyCmx > 0}
        <button
          type="button"
          onclick={() => (comex.useLoyaltyDiscount = !comex.useLoyaltyDiscount)}
          style="width: 100%; text-align: left; margin-top: 4px; padding: 10px 12px; border-radius: 10px; border: 1px solid {comex.useLoyaltyDiscount ? '#065f46' : '#d6cbb5'}; background: {comex.useLoyaltyDiscount ? '#ecfdf5' : '#faf6ee'}; color: #064e3b; display: flex; justify-content: space-between; align-items: center; cursor: pointer;"
        >
          <span style="font-size: 0.75rem; font-weight: 600;">
            {comex.useLoyaltyDiscount ? "✓ Loyalty Discount Applied" : "Apply Loyalty CMXGOLD Rebate"}
            <span style="display: block; font-size: 0.68rem; color: #57534e; font-weight: 400;">
              Use {usableLoyaltyCmx.toFixed(4)} CMX (-${(usableLoyaltyCmx * comex.unitUsd).toFixed(2)} {comex.fmtLocal(usableLoyaltyCmx * comex.unitUsd)})
            </span>
          </span>
          <span class="tag-verified">{comex.useLoyaltyDiscount ? "APPLIED" : "USE"}</span>
        </button>
      {/if}
      {#if comex.shopPayMode === "REDEEM_CMX"}
        <div style="font-size: 0.72rem; color: #57534e; margin: 10px 0 8px; word-break: break-all;">
          First send {totalCmx} CMXGOLD to <strong>{comex.escrowAddr}</strong>
          {#if comex.depositNote} with the note <strong>{comex.depositNote}</strong>{/if}
        </div>
        <label for="redeem-wallet">Your wallet</label>
        <input id="redeem-wallet" bind:value={comex.wallet} placeholder="Wallet you sent from" />
        <label for="redeem-ref">Transfer reference</label>
        <input id="redeem-ref" bind:value={comex.redeemRef} placeholder="Paste reference" />
      {/if}
      <div class="quote-strip" style="margin: 14px 0;">
        {#if comex.shopPayMode === "REDEEM_CMX"}
          <span>Redeem: <strong>{totalCmx} CMX ({totalGrams}g)</strong></span>
          <span>Workmanship: <strong>${finalPayableUsd.toFixed(2)} {comex.fmtLocal(finalPayableUsd)}</strong></span>
        {:else}
          <span>Weight: <strong>{totalGrams}g ({comex.selectedPiece.purity})</strong></span>
          <span>Total: <strong>${finalPayableUsd.toFixed(2)} {comex.fmtLocal(finalPayableUsd)}</strong></span>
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


{/if}
