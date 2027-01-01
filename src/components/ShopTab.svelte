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

<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;background:#efe7d6;padding:4px;border-radius:10px;">
  <button type="button" class="seg-btn {shopView === 'boutique' ? 'active' : ''}" style="padding:7px;font-size:0.76rem;" onclick={() => (shopView = "boutique")}>Boutique</button>
  <button type="button" class="seg-btn {shopView === 'vendors' ? 'active' : ''}" style="padding:7px;font-size:0.76rem;" onclick={() => (shopView = "vendors")}>Vendors ({shop.verifiedVendors.length})</button>
</div>

<HelpLink topic={shopView === "vendors" ? "stores" : "shop"} />
{#if shopView === "vendors"}
  <VendorTab />
{:else}
<div class="panel" style="padding: 16px 14px;">
  <div style="margin-bottom: 12px; padding: 0 2px;">
    <div class="panel-head" style="margin-bottom: 4px; font-size: 1.05rem;">Boutique</div>
    <div style="font-size: 0.76rem; color: #57534e; line-height: 1.35;">999.9 Assay Wafers & 916 (22K) Hallmarked Pieces</div>
  </div>
  <PopUpDropEvent mode="banner" />
  <input type="search" bind:value={search} placeholder="Search pieces..." aria-label="Search pieces" style="margin-bottom:10px;" />
  <div style="margin-bottom: 10px;">
    <SelectSheet title="Filter Boutique Store" bind:value={shop.selectedAutoSaveVendor} options={[{ value: "", label: "All Stores & COMEX Vault" }, { value: "COMEX_VAULT", label: "COMEX Vault Direct" }, ...shop.verifiedVendors.map((v) => ({ value: v.slug, label: v.shop_name, sub: v.city || "Verified Vendor" }))]} />
  </div>
  <div class="seg-grid" style="grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 10px;">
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
      <button type="button" class="act-btn" style="margin-top: 8px; display: inline-block;" onclick={() => { search = ""; category = "ALL"; weightFilter = "ALL"; styleFilter = "ALL"; }}>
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
              <span style="color: #b45309; font-weight: 700;">{market.fmtPi(item.cmx * market.unitUsd + item.fee)}</span>
              <span style="color: #78716c;">≈ ${(item.cmx * market.unitUsd + item.fee).toFixed(2)} {market.fmtLocal(item.cmx * market.unitUsd + item.fee)} (incl. ${item.fee} upah)</span>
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
          <div class="panel-head" style="margin-bottom: 2px;">{shop.selectedPiece.name}</div>
          <div style="font-size: 0.72rem; font-weight: 600; color: #065f46;">
            Sold by: {(shop.selectedPiece as any).vendor_name ? `${(shop.selectedPiece as any).vendor_name} • Protected by a 6-digit code` : "COMEX Official Vault"}
          </div>
        </div>
        <button class="act-btn" style="background: #e7dec8; color: #44403c;" onclick={() => (checkoutOpen = false)}>Close</button>
      </div>
      <div class="seg-grid" style="grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px;">
        <button type="button" class="seg-btn {shop.shopPayMode === 'REDEEM_CMX' ? 'active' : ''}" onclick={() => (shop.shopPayMode = "REDEEM_CMX")}>
          Redeem CMXGOLD
        </button>
        <button type="button" class="seg-btn {shop.shopPayMode === 'DIRECT_ORDER' ? 'active' : ''}" onclick={() => (shop.shopPayMode = "DIRECT_ORDER")}>
          Buy with Pi
        </button>
      </div>
      <div class="seg-grid" style="grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px;">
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
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;"><button type="button" class="act-btn" style="padding:6px 12px;background:#e7dec8;color:#1c1917;" onclick={() => (shop.pieceQty = Math.max(1, shop.pieceQty - 1))}>-</button><strong style="min-width:24px;text-align:center;">{shop.pieceQty}</strong><button type="button" class="act-btn" style="padding:6px 12px;" onclick={() => (shop.pieceQty = (shop.selectedPiece as any).vendor_id ? 1 : shop.pieceQty + 1)}>+</button></div>
      {#if session.pioneer && usableLoyaltyCmx > 0}
        <button
          type="button"
          onclick={() => (shop.useLoyaltyDiscount = !shop.useLoyaltyDiscount)}
          style="width: 100%; text-align: left; margin-top: 4px; padding: 10px 12px; border-radius: 10px; border: 1px solid {shop.useLoyaltyDiscount ? '#065f46' : '#d6cbb5'}; background: {shop.useLoyaltyDiscount ? '#ecfdf5' : '#faf6ee'}; color: #064e3b; display: flex; justify-content: space-between; align-items: center; cursor: pointer;"
        >
          <span style="font-size: 0.75rem; font-weight: 600;">
            {shop.useLoyaltyDiscount ? "✓ Loyalty Discount Applied" : "Apply Loyalty CMXGOLD Rebate"}
            <span style="display: block; font-size: 0.68rem; color: #57534e; font-weight: 400;">
              Use {usableLoyaltyCmx.toFixed(4)} CMX (-${(usableLoyaltyCmx * market.unitUsd).toFixed(2)} {market.fmtLocal(usableLoyaltyCmx * market.unitUsd)})
            </span>
          </span>
          <span class="tag-verified">{shop.useLoyaltyDiscount ? "APPLIED" : "USE"}</span>
        </button>
      {/if}
      {#if shop.shopPayMode === "REDEEM_CMX"}
        <div style="font-size: 0.72rem; color: #57534e; margin: 10px 0 8px; word-break: break-all;">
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
        <div style="font-size: 0.74rem; color: #b45309; margin-bottom: 8px;">For Genesis pass holders only.</div>
      {/if}
      <button class="cta-gold" disabled={Boolean(session.pioneer) && shop.passOnly} onclick={() => { checkoutOpen = false; shop.handleShopCheckout(); }}>
        {!session.pioneer ? "Sign In" : shop.shopPayMode === "REDEEM_CMX" ? "Redeem" : "Pay Now"}
      </button>
    </div>
  </div>
{/if}


{/if}
