<script lang="ts">
  import { comex } from "../stores/comex.svelte";
  import { RULES } from "../lib/money";
  const keep = $derived(comex.feeWaived ? 1 : 1 - RULES.p2pFeeRate);
  const totalUsdOf = (item: any) => Number(item.cmxgold_amount) * Number(item.price_per_cmx_usd);
  const isSellerOf = (item: any) => comex.pioneer.toLowerCase() === item.seller_username.toLowerCase();
  const isBuyerOf = (item: any) => comex.pioneer.toLowerCase() === (item.buyer_username || "").toLowerCase();
</script>

<div class="panel">
  <div class="panel-head">P2P Market</div>
  <div class="seg-grid" style="grid-template-columns: 1fr 1fr; margin-bottom: 14px;">
    <button type="button" class="seg-btn {comex.p2pSubTab === 'browse' ? 'active' : ''}" onclick={() => { comex.p2pSubTab = "browse"; comex.loadP2p(); }}>
      Offers ({comex.p2pList.length})
    </button>
    <button type="button" class="seg-btn {comex.p2pSubTab === 'post' ? 'active' : ''}" onclick={() => { comex.p2pSubTab = "post"; comex.p2pAskUsd = comex.unitUsd; }}>
      Post Offer
    </button>
  </div>

  {#if comex.p2pSubTab === "browse"}
    {#if comex.p2pList.length === 0}
      <div style="font-size: 0.82rem; color: #78716c; padding: 12px 0;">No open offers yet.</div>
    {/if}

    {#each comex.p2pList as item (item.id)}

      <div class="list-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <strong style="color: #064e3b; font-size: 0.9rem;">
            @{item.seller_username} • {(Number(item.cmxgold_amount) * 0.01).toFixed(2)}g
          </strong>
          <span class="tag-verified">{item.status}</span>
        </div>

        <div style="font-size: 0.78rem; color: #44403c; line-height: 1.5; margin-bottom: 8px;">
          <div><strong>{item.cmxgold_amount} CMXGOLD</strong> @ ${Number(item.price_per_cmx_usd).toFixed(2)}/CMX</div>
          <div>Total: <strong style="color: #b45309;">${totalUsdOf(item).toFixed(2)} {comex.fmtLocal(totalUsdOf(item))}</strong> • {item.payment_method}</div>
          {#if item.status !== "OPEN" && (isSellerOf(item) || isBuyerOf(item) || comex.isAdmin)}
            <div>Pay To: <strong>{item.payment_details}</strong> {item.payment_ref ? `• Ref: ${item.payment_ref}` : ""}</div>
          {/if}
        </div>

        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          {#if item.status === "OPEN" && !isSellerOf(item)}
            <button class="act-btn" onclick={() => comex.handleP2pAction(item.id, "LOCK_BUY")}>Buy</button>
          {/if}
          {#if item.status === "ESCROW_LOCKED" && isBuyerOf(item)}
            <input bind:value={comex.payRefInput} placeholder="Payment Ref / TxID" style="margin-bottom: 6px; padding: 8px 10px; font-size: 0.8rem;" />
            <button class="act-btn" onclick={() => comex.handleP2pAction(item.id, "MARK_PAID")}>Mark Paid</button>
          {/if}
          {#if (item.status === "PAID_PENDING_RELEASE" || item.status === "ESCROW_LOCKED") && (isSellerOf(item) || comex.isAdmin)}
            <button class="act-btn" onclick={() => comex.handleP2pAction(item.id, "RELEASE")}>Release</button>
          {/if}
          {#if item.status === "OPEN" && (isSellerOf(item) || comex.isAdmin)}
            <button class="act-btn" style="background: #78716c;" onclick={() => comex.handleP2pAction(item.id, "CANCEL")}>Cancel</button>
          {/if}
        </div>
      </div>
    {/each}
  {/if}

  {#if comex.p2pSubTab === "post"}
    <label for="p2p-qty">CMXGOLD (100 CMX = 1.00g)</label>
    <input id="p2p-qty" type="number" bind:value={comex.p2pQty} min="1" step="1" />

    <label for="p2p-ask">Price per CMXGOLD (USD)</label>
    <input id="p2p-ask" type="number" bind:value={comex.p2pAskUsd} step="0.01" />

    <span style="display: block; font-size: 0.72rem; color: #57534e; margin-bottom: 6px;">Payment Method</span>
    <div class="seg-grid" style="grid-template-columns: 1fr 1fr 1fr;">
      <button type="button" class="seg-btn {comex.p2pPayMethod === 'Pi Wallet Transfer (Global)' ? 'active' : ''}" onclick={() => (comex.p2pPayMethod = "Pi Wallet Transfer (Global)")}>Pi</button>
      <button type="button" class="seg-btn {comex.p2pPayMethod === 'Local Bank / E-Wallet' ? 'active' : ''}" onclick={() => (comex.p2pPayMethod = "Local Bank / E-Wallet")}>Bank</button>
      <button type="button" class="seg-btn {comex.p2pPayMethod === 'Wise / International' ? 'active' : ''}" onclick={() => (comex.p2pPayMethod = "Wise / International")}>Wise</button>
    </div>

    <label for="p2p-details">Payment Account / Pi Address</label>
    <input id="p2p-details" bind:value={comex.p2pPayDetails} placeholder="Account / Pi Address" />

    <label for="p2p-ref">Transfer reference</label>
    <input id="p2p-ref" bind:value={comex.p2pDepositRef} placeholder="Paste reference" />
    <div style="font-size: 0.72rem; color: #57534e; margin-bottom: 10px; word-break: break-all;">
      First send {comex.p2pQty} CMXGOLD to <strong>{comex.escrowAddr}</strong>
      {#if comex.depositNote} with the note <strong>{comex.depositNote}</strong>{/if}
    </div>

    <div class="quote-strip">
      <span>{comex.feeWaived ? "Net Payout (0% Genesis Perk):" : "Net Payout (-1% COMEX Fee):"}</span>
      <strong>${(comex.p2pQty * comex.p2pAskUsd * keep).toFixed(2)} {comex.fmtLocal(comex.p2pQty * comex.p2pAskUsd * keep)}</strong>
    </div>
    <div style="font-size:0.68rem;color:#78716c;margin:-4px 0 8px;">0% COMEX fee for Genesis holders • Standard 0.01 PI Pi Wallet transfer fee applies directly between buyer &amp; seller.</div>
    <button class="cta-gold" onclick={() => comex.handlePostP2p()}>Post Offer</button>
  {/if}
</div>
