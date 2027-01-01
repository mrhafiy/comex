<script lang="ts">
  import HelpLink from "./HelpLink.svelte";
  import CopyButton from "./CopyButton.svelte";
  import { session } from "../stores/session.svelte";
  import { market } from "../stores/market.svelte";
  import { offers } from "../stores/offers.svelte";
  import { shop } from "../stores/shop.svelte";
  import { CATALOG } from "../lib/comexCatalog";
  import type { CatalogItem } from "../types/comex";
  import PieceThumb from "./PieceThumb.svelte";
  import PopUpDropEvent from "./PopUpDropEvent.svelte";
  import VendorTab from "./VendorTab.svelte";
  import SelectSheet from "./SelectSheet.svelte";
  import { shopCharge, courierUsd, COURIERS } from "../lib/money";
  let category = $state<"ALL" | "BULLION" | "JEWELLERY">("ALL");
  let weightFilter = $state<"ALL" | 1 | 2 | 5>("ALL");
  let styleFilter = $state<"ALL" | "CHARM" | "RING" | "BRACELET">("ALL");
  let checkoutOpen = $state(false);
  let shopView = $state<"boutique" | "vendors">(typeof window !== "undefined" && window.location.hash === "#/stores" ? "vendors" : "boutique");
  let search = $state("");
  const filteredItems = $derived(
    shop.mergedCatalog.filter((i) => {
      if (shop.selectedAutoSaveVendor === "COMEX_VAULT" && (i as any).vendor_id) return false;
      if (shop.selectedAutoSaveVendor) {
        const vMatch = shop.verifiedVendors.find((v) => v.slug === shop.selectedAutoSaveVendor);
        if (vMatch && Number((i as any).vendor_id) !== Number(vMatch.id)) return false;
      }
      const words = search.trim().toLowerCase();
      if (words && !`${i.name} ${i.desc} ${(i as any).vendor_name || ""}`.toLowerCase().includes(words)) return false;
      if (category !== "ALL" && i.category !== category) return false;
      if (weightFilter !== "ALL" && i.grams !== weightFilter) return false;
      if (category === "JEWELLERY" && styleFilter !== "ALL" && i.style !== styleFilter) return false;
      return true;
    })
  );
  const totalCmx = $derived(shop.selectedPiece.cmx * shop.pieceQty);
  const totalGrams = $derived((shop.selectedPiece.grams * shop.pieceQty).toFixed(2));
  const totalFeeUsd = $derived(shop.selectedPiece.fee * shop.pieceQty);
  const availLoyaltyCmx = $derived(Number(session.profile?.loyalty_cmx || 0));
  const price = (loyaltyCmx: number) =>
    shopCharge({ mode: shop.shopPayMode, cmx: shop.selectedPiece.cmx, fee: shop.pieceFee, qty: shop.pieceQty, unit: market.unitUsd, loyaltyCmx });
  const usableLoyaltyCmx = $derived(price(availLoyaltyCmx).redeemCmx);
  const loyaltyDiscountUsd = $derived(shop.useLoyaltyDiscount ? usableLoyaltyCmx * market.unitUsd : 0);
  const finalPayableUsd = $derived(price(shop.useLoyaltyDiscount ? availLoyaltyCmx : 0).chargeUsd);
  const couriers = $derived(COURIERS.map((c) => ({ ...c, usd: courierUsd(c, { cmx: shop.selectedPiece.cmx, fee: shop.selectedPiece.fee, qty: shop.pieceQty, unit: market.unitUsd }) })));
  const deliveryUsd = $derived(shop.fulfillMode === "DELIVERY" ? (couriers.find((c) => c.id === shop.courierId)?.usd ?? 0) : 0);
  const totalUsd = $derived(finalPayableUsd + deliveryUsd);
  const passSavingUsd = $derived((shop.selectedPiece.fee - shop.pieceFee) * shop.pieceQty);
  function openCheckout(item: CatalogItem) {
    shop.selectedPiece = item;
    shop.pieceQty = 1;
    shop.useLoyaltyDiscount = false;
    checkoutOpen = true;
  }
</script>

<div class="u-grid-2 u-gap-6 u-mb-10" style="background:#efe7d6; padding:4px; border-radius:10px;">
  <button type="button" class="seg-btn {shopView === 'boutique' ? 'active' : ''} u-fs-76" style="padding:7px;" data-tour="shop-boutique" onclick={() => (shopView = "boutique")}>Boutique</button>
  <button type="button" class="seg-btn {shopView === 'vendors' ? 'active' : ''} u-fs-76" style="padding:7px;" data-tour="shop-vendors" onclick={() => (shopView = "vendors")}>Vendors ({shop.verifiedVendors.length})</button>
</div>

<HelpLink topic={shopView === "vendors" ? "stores" : "shop"} />
{#if shopView === "vendors"}
  <VendorTab />
{:else}
<div class="panel" style="padding: 16px 14px;">
  <div class="u-mb-12" style="padding:0 2px;">
    <div class="panel-head u-mb-4" style="font-size:1.05rem;">Boutique</div>
    <div class="u-fs-76 u-text-soft" style="line-height:1.35;">999.9 Assay Wafers & 916 (22K) Hallmarked Pieces</div>
  </div>
  <PopUpDropEvent mode="banner" />
  <input type="search" bind:value={search} placeholder="Search pieces..." aria-label="Search pieces" class="u-mb-10" />
  <div class="u-mb-10">
    <SelectSheet title="Filter Boutique Store" bind:value={shop.selectedAutoSaveVendor} options={[{ value: "", label: "All Stores & COMEX Vault" }, { value: "COMEX_VAULT", label: "COMEX Vault Direct" }, ...shop.verifiedVendors.map((v) => ({ value: v.slug, label: v.shop_name, sub: v.city || "Verified Vendor" }))]} />
  </div>
  <div class="seg-grid u-gap-8 u-mb-10" style="grid-template-columns:1fr 1fr 1fr;">
    <button type="button" class="seg-btn {category === 'ALL' ? 'active' : ''}" style="padding: 9px 6px;" onclick={() => { category = "ALL"; styleFilter = "ALL"; }}>
      All ({shop.mergedCatalog.length})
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
        style="padding: 5px 10px; border-radius: 999px; font-size: 0.7rem; font-weight: 600; cursor: pointer; border: 1px solid {weightFilter === wVal ? 'var(--green-soft)' : 'var(--line-strong)'}; background: {weightFilter === wVal ? 'var(--green)' : 'var(--ivory)'}; color: {weightFilter === wVal ? 'var(--gold-tint)' : 'var(--text-soft)'};"
      >
        {wLabel}
      </button>
    {/each}
  </div>
  {#if category === "JEWELLERY"}
    <div class="u-flex u-wrap u-gap-6 u-mb-14">
      {#each [["ALL", "All 916"], ["CHARM", "Charms"], ["RING", "Rings"], ["BRACELET", "Bracelets"]] as [sVal, sLabel]}
        <button
          type="button"
          onclick={() => (styleFilter = sVal as "ALL" | "CHARM" | "RING" | "BRACELET")}
          style="padding: 5px 10px; border-radius: 999px; font-size: 0.7rem; font-weight: 600; cursor: pointer; border: 1px solid {styleFilter === sVal ? 'var(--gold)' : 'var(--line-strong)'}; background: {styleFilter === sVal ? 'var(--gold-tint)' : '#fff'}; color: {styleFilter === sVal ? 'var(--bronze)' : 'var(--text-soft)'};"
        >
          {sLabel}
        </button>
      {/each}
    </div>
  {/if}
  {#if filteredItems.length === 0}
    <div class="list-card u-fs-78 u-center u-muted" style="padding:18px;">
      No matching items.
      <button type="button" class="act-btn u-mt-8" style="display:inline-block;" onclick={() => { search = ""; category = "ALL"; weightFilter = "ALL"; styleFilter = "ALL"; }}>
        Reset Filters
      </button>
    </div>
  {/if}
  <div class="u-flex u-column u-gap-12">
    {#each filteredItems as item (item.id)}
      <div class="list-card u-flex u-column u-gap-10 u-mb-0" style="padding:14px;">
        <div class="u-flex u-gap-12" style="align-items:flex-start;">
          <PieceThumb {item} />
          <div style="flex: 1; min-width: 0;">
            <div class="u-flex u-between u-gap-6" style="align-items:flex-start;">
              <div class="u-bold u-green" style="font-size:0.92rem; line-height:1.25;">{item.name}</div>
              <span class="tag-verified u-noshrink u-nowrap">{item.badge}</span>
            </div>
            <div class="u-mt-4 u-muted" style="font-size:0.73rem; line-height:1.38;">{item.desc}</div>
            {#if (item as any).vendor_name}<div class="u-mt-4 u-fs-70 u-semibold u-green-soft">Store: {(item as any).vendor_name}{(item as any).nft_asset_code ? ` • NFT ${(item as any).nft_asset_code}` : ""}</div>{/if}
          </div>
        </div>
        <div class="u-row-between u-gap-10" style="padding-top:10px; border-top:1px solid #ede4d3;">
          <div class="u-fs-75 u-ink-soft" style="line-height:1.45;">
            <div>{item.purity} • <strong>{item.grams.toFixed(2)}g</strong> ({item.cmx} CMX)</div>
            <div>
              <span class="u-bold u-gold">{market.fmtPi(item.cmx * market.unitUsd + item.fee)}</span>
              <span class="u-muted">≈ ${(item.cmx * market.unitUsd + item.fee).toFixed(2)} {market.fmtLocal(item.cmx * market.unitUsd + item.fee)} (incl. ${item.fee} upah)</span>
            </div>
          </div>
          <button class="act-btn u-noshrink u-nowrap" style="padding:10px 14px;" data-tour="shop-select" onclick={() => openCheckout(item)}>Select</button>
        </div>
      </div>
    {/each}
  </div>
</div>
{#if checkoutOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) checkoutOpen = false; }}>
    <div class="modal-sheet">
      <div class="u-row-between u-mb-14">
        <div>
          <div class="panel-head u-mb-2">{shop.selectedPiece.name}</div>
          <div class="u-fs-72 u-semibold u-green-soft">
            Sold by: {(shop.selectedPiece as any).vendor_name ? `${(shop.selectedPiece as any).vendor_name} • Protected by a 6-digit code` : "COMEX Official Vault"}
          </div>
        </div>
        <button class="act-btn btn-quiet" data-tour="close" onclick={() => (checkoutOpen = false)}>Close</button>
      </div>
      <div class="seg-grid u-cols-2 u-gap-8 u-mb-12" data-tour="checkout-pay">
        <button type="button" class="seg-btn {shop.shopPayMode === 'REDEEM_CMX' ? 'active' : ''}" onclick={() => (shop.shopPayMode = "REDEEM_CMX")}>
          Redeem CMXGOLD
        </button>
        <button type="button" class="seg-btn {shop.shopPayMode === 'DIRECT_ORDER' ? 'active' : ''}" onclick={() => (shop.shopPayMode = "DIRECT_ORDER")}>
          Buy with Pi
        </button>
      </div>
      <div class="seg-grid u-cols-2 u-gap-8 u-mb-14" data-tour="checkout-way">
        <button type="button" class="seg-btn {shop.fulfillMode === 'COUNTER_PICKUP' ? 'active' : ''}" onclick={() => (shop.fulfillMode = "COUNTER_PICKUP")}>
          Shop Pickup
        </button>
        <button type="button" class="seg-btn {shop.fulfillMode === 'DELIVERY' ? 'active' : ''}" onclick={() => (shop.fulfillMode = "DELIVERY")}>
          Delivery
        </button>
      </div>
      {#if shop.fulfillMode === "DELIVERY"}
        <label for="shop-name">Recipient Full Name</label>
        <input id="shop-name" bind:value={session.custName} placeholder="Full name on ID" />
        <label for="shop-phone">Contact Number</label>
        <input id="shop-phone" bind:value={session.custPhone} placeholder="+ country code and number" />
        <label for="shop-addr">Shipping Address</label>
        <input id="shop-addr" bind:value={session.custAddr} placeholder="Street, Postcode, City, State" />
        <span class="field-label">Choose courier</span>
        <div class="choice-list">
          {#each couriers as c (c.id)}
            <button type="button" class="choice {shop.courierId === c.id ? 'active' : ''}" aria-pressed={shop.courierId === c.id} onclick={() => (shop.courierId = c.id)}>
              <span><strong>{c.name}</strong><small>{c.insuranceRate > 0 ? "Insured" : "Not insured"}</small></span>
              <span><strong>{market.fmtPi(c.usd)}</strong><small>≈ ${c.usd.toFixed(2)} {market.fmtLocal(c.usd)}</small></span>
            </button>
          {/each}
        </div>
      {/if}
      <label for="shop-qty">Piece Quantity</label>
      <div class="u-flex u-items-center u-gap-10 u-mb-10"><button type="button" class="act-btn u-ink" style="padding:6px 12px; background:var(--line);" onclick={() => (shop.pieceQty = Math.max(1, shop.pieceQty - 1))}>-</button><strong class="u-center" style="min-width:24px;">{shop.pieceQty}</strong><button type="button" class="act-btn" style="padding:6px 12px;" onclick={() => (shop.pieceQty = (shop.selectedPiece as any).vendor_id ? 1 : shop.pieceQty + 1)}>+</button></div>
      {#if session.pioneer && usableLoyaltyCmx > 0}
        <button
          type="button"
          onclick={() => (shop.useLoyaltyDiscount = !shop.useLoyaltyDiscount)}
          style="width: 100%; text-align: left; margin-top: 4px; padding: 10px 12px; border-radius: 10px; border: 1px solid {shop.useLoyaltyDiscount ? 'var(--green-soft)' : 'var(--line-strong)'}; background: {shop.useLoyaltyDiscount ? 'var(--green-tint)' : 'var(--ivory)'}; color: var(--green); display: flex; justify-content: space-between; align-items: center; cursor: pointer;"
        >
          <span class="u-fs-75 u-semibold">
            {shop.useLoyaltyDiscount ? "✓ Loyalty Discount Applied" : "Apply Loyalty CMXGOLD Rebate"}
            <span class="u-block u-fs-68 u-text-soft" style="font-weight:400;">
              Use {usableLoyaltyCmx.toFixed(4)} CMX (-${(usableLoyaltyCmx * market.unitUsd).toFixed(2)} {market.fmtLocal(usableLoyaltyCmx * market.unitUsd)})
            </span>
          </span>
          <span class="tag-verified">{shop.useLoyaltyDiscount ? "APPLIED" : "USE"}</span>
        </button>
      {/if}
      {#if shop.shopPayMode === "REDEEM_CMX"}
        <div class="u-fs-72 u-break u-text-soft" style="margin:10px 0 8px;">
          First send {totalCmx} CMXGOLD to <strong>{market.escrowAddr}</strong> <CopyButton text={market.escrowAddr} />
          {#if offers.depositNote} with the note <strong>{offers.depositNote}</strong>{/if}
        </div>
        <label for="redeem-wallet">Your wallet</label>
        <input id="redeem-wallet" bind:value={session.wallet} placeholder="Wallet you sent from" />
        <label for="redeem-ref">Transfer reference</label>
        <input id="redeem-ref" bind:value={shop.redeemRef} placeholder="Paste reference" />
      {/if}
      <div class="cost-list">
        {#if shop.shopPayMode === "REDEEM_CMX"}
          <div><span>You redeem</span><span>{totalCmx} CMX ({totalGrams}g)</span></div>
          <div><span>Workmanship</span><span>{market.fmtPi(finalPayableUsd)}</span></div>
        {:else}
          <div><span>{totalGrams}g ({shop.selectedPiece.purity})</span><span>{market.fmtPi(finalPayableUsd)}</span></div>
        {/if}
        {#if deliveryUsd > 0}
          <div><span>Delivery</span><span>{market.fmtPi(deliveryUsd)}</span></div>
        {/if}
        {#if passSavingUsd > 0}
          <div><span>Pass discount</span><span>{market.fmtPi(passSavingUsd)} off</span></div>
        {/if}
        <div class="total"><span>Total</span><span>{market.fmtPi(totalUsd)} <small>≈ ${totalUsd.toFixed(2)} {market.fmtLocal(totalUsd)}</small></span></div>
      </div>
      {#if session.pioneer && shop.passOnly}
        <div class="u-mb-8 u-fs-74 u-gold">For Genesis pass holders only.</div>
      {/if}
      <button class="cta-gold" data-tour="checkout-confirm" disabled={Boolean(session.pioneer) && shop.passOnly} onclick={() => { checkoutOpen = false; shop.handleShopCheckout(); }}>
        {!session.pioneer ? "Sign In" : shop.shopPayMode === "REDEEM_CMX" ? "Redeem" : "Pay Now"}
      </button>
    </div>
  </div>
{/if}


{/if}
