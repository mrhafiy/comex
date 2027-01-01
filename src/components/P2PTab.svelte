<script lang="ts">
  import HelpLink from "./HelpLink.svelte";
  import CopyButton from "./CopyButton.svelte";
  import QRCode from "qrcode";
  import { ui } from "../stores/ui.svelte";
  import { session } from "../stores/session.svelte";
  import { market } from "../stores/market.svelte";
  import { offers } from "../stores/offers.svelte";
  import { offerLabel, whenText } from "../lib/labels";
  import { RULES } from "../lib/money";
  const keep = $derived(offers.feeWaived ? 1 : 1 - RULES.p2pFeeRate);
  const totalOf = (item: any) => Number(item.cmxgold_amount) * Number(item.price_per_cmx_usd);
  const inUsd = (pi: number) => (market.piUsdRate ? `≈ $${(pi * market.piUsdRate).toFixed(2)}` : "");
  const buyerGets = (item: any) => (Number(item.cmxgold_amount) * (item.no_fee ? 1 : 1 - RULES.p2pFeeRate) * 0.01).toFixed(4);
  const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => ui.notify("Copied."), () => {});
  const isSellerOf = (item: any) => session.pioneer.toLowerCase() === item.seller_username.toLowerCase();
  const isBuyerOf = (item: any) => session.pioneer.toLowerCase() === (item.buyer_username || "").toLowerCase();
</script>

<HelpLink topic="p2p" />
<div class="panel">
  <div class="panel-head">P2P Market</div>
  <div class="seg-grid" style="grid-template-columns: 1fr 1fr; margin-bottom: 14px;">
    <button type="button" class="seg-btn {offers.p2pSubTab === 'browse' ? 'active' : ''}" onclick={() => { offers.p2pSubTab = "browse"; offers.loadP2p(); }}>
      Offers ({offers.p2pList.length})
    </button>
    <button type="button" class="seg-btn {offers.p2pSubTab === 'post' ? 'active' : ''}" onclick={() => offers.openPostForm()}>
      Post Offer
    </button>
  </div>

  {#if offers.p2pSubTab === "browse"}
    {#if offers.p2pList.length === 0}
      <div style="font-size: 0.82rem; color: #78716c; padding: 12px 0;">
        {#if offers.loading}
          Loading...
        {:else if offers.failed}
          Something went wrong. <button type="button" class="link-btn" onclick={() => offers.loadP2p()}>Try again</button>
        {:else}
          No open offers yet.
        {/if}
      </div>
    {/if}

    {#each offers.p2pList as item (item.id)}

      <div class="list-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <strong style="color: #064e3b; font-size: 0.9rem;">
            @{item.seller_username} • {(Number(item.cmxgold_amount) * 0.01).toFixed(2)}g
          </strong>
          <span class="tag-verified">{offerLabel(item.status)}</span>
        </div>
        <div class="when">{whenText(item.created_at)}</div>

        <div style="font-size: 0.78rem; color: #44403c; line-height: 1.5; margin-bottom: 8px;">
          {#if item.currency === "PI"}
            <div>Price: <strong style="color: #b45309;">{totalOf(item).toFixed(2)} π</strong> {inUsd(totalOf(item))}</div>
            <div>Buyer gets {buyerGets(item)}g {item.no_fee ? "with no COMEX fee." : "after our 1% fee."}</div>
          {:else}
            <div>Price: <strong style="color: #b45309;">${totalOf(item).toFixed(2)}</strong> • {item.payment_method}</div>
            {#if item.status !== "OPEN" && (isSellerOf(item) || isBuyerOf(item) || session.isAdmin)}
              <div>Pay To: <strong>{item.payment_details}</strong> {item.payment_ref ? `• Ref: ${item.payment_ref}` : ""}</div>
            {/if}
          {/if}
        </div>

        {#if item.pay}
          <div style="font-size: 0.78rem; color: #44403c; line-height: 1.6; margin-bottom: 8px; text-align: center; word-break: break-all;">
            <div>Send <strong>{item.pay.amount} π</strong> from your Pi Wallet with this note.</div>
            {#await QRCode.toDataURL(item.pay.to, { margin: 1, width: 156 }) then src}
              <img {src} alt="Seller wallet code" width="156" height="156" />
            {/await}
            <div>To: <strong>{item.pay.to}</strong> <button type="button" class="link-btn" onclick={() => copy(item.pay!.to)}>Copy</button></div>
            <div>Note: <strong>{item.pay.note}</strong> <button type="button" class="link-btn" onclick={() => copy(item.pay!.note)}>Copy</button></div>
          </div>
        {/if}

        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          {#if item.status === "OPEN" && !isSellerOf(item)}
            <button class="act-btn" onclick={() => offers.handleP2pAction(item.id, "LOCK_BUY")}>Buy</button>
          {/if}
          {#if item.pay}
            <button class="act-btn" onclick={() => offers.handleP2pAction(item.id, "CHECK_PAYMENT")}>Check Payment</button>
            {#if item.status === "ESCROW_LOCKED"}
              <button class="act-btn" style="background: #78716c;" onclick={() => offers.handleP2pAction(item.id, "BACK_OUT")}>Cancel</button>
              <button type="button" class="link-btn" onclick={() => offers.handleP2pAction(item.id, "MARK_PAID")}>Get Help</button>
            {/if}
          {/if}
          {#if item.currency !== "PI" && item.status === "ESCROW_LOCKED" && isBuyerOf(item)}
            <input bind:value={offers.payRefInput} placeholder="Payment Ref / TxID" style="margin-bottom: 6px; padding: 8px 10px; font-size: 0.8rem;" />
            <button class="act-btn" onclick={() => offers.handleP2pAction(item.id, "MARK_PAID")}>Mark Paid</button>
          {/if}
          {#if (item.status === "PAID_PENDING_RELEASE" || item.status === "ESCROW_LOCKED") && (isSellerOf(item) || session.isAdmin)}
            <button class="act-btn" onclick={() => offers.handleP2pAction(item.id, "RELEASE")}>Release</button>
          {/if}
          {#if item.status === "OPEN" && (isSellerOf(item) || session.isAdmin)}
            <button class="act-btn" style="background: #78716c;" onclick={() => offers.handleP2pAction(item.id, "CANCEL")}>Cancel</button>
          {/if}
        </div>
      </div>
    {/each}
  {/if}

  {#if offers.p2pSubTab === "post"}
    <label for="p2p-qty">CMXGOLD (100 CMX = 1.00g)</label>
    <input id="p2p-qty" type="number" bind:value={offers.p2pQty} min="1" step="1" />

    <label for="p2p-ask">Price per CMXGOLD (π)</label>
    <input id="p2p-ask" type="number" bind:value={offers.p2pAskPi} step="0.01" min="0" />

    <label for="p2p-ref">Transfer reference</label>
    <input id="p2p-ref" bind:value={offers.p2pDepositRef} placeholder="Paste reference" />
    <div style="font-size: 0.72rem; color: #57534e; margin-bottom: 10px; word-break: break-all;">
      First send {offers.p2pQty} CMXGOLD to <strong>{market.escrowAddr}</strong> <CopyButton text={market.escrowAddr} />
      {#if offers.depositNote} with the note <strong>{offers.depositNote}</strong>{/if}
    </div>

    <div class="quote-strip">
      <span>Buyer pays you</span>
      <strong>{(offers.p2pQty * offers.p2pAskPi).toFixed(2)} π {inUsd(offers.p2pQty * offers.p2pAskPi)}</strong>
    </div>
    <div style="font-size:0.68rem;color:#78716c;margin:-4px 0 8px;">
      {offers.feeWaived ? "No COMEX fee for Genesis holders." : `The buyer gets ${(offers.p2pQty * keep * 0.01).toFixed(4)}g after our 1% fee.`}
    </div>
    <button class="cta-gold" onclick={() => offers.handlePostP2p()}>Post Offer</button>
  {/if}
</div>
