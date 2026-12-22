<script lang="ts">
  import { comex } from "../stores/comex.svelte";
</script>

<div class="panel">
  <div class="panel-head">P2P Gold Marketplace</div>
  <div class="seg-grid" style="grid-template-columns: 1fr 1fr 1fr; margin-bottom: 14px;">
    <button type="button" class="seg-btn {comex.p2pSubTab === 'browse' ? 'active' : ''}" onclick={() => { comex.p2pSubTab = "browse"; comex.loadP2p(); }}>
      Offers ({comex.p2pList.length})
    </button>
    <button type="button" class="seg-btn {comex.p2pSubTab === 'post' ? 'active' : ''}" onclick={() => { comex.p2pSubTab = "post"; comex.p2pAskUsd = comex.unitUsd; }}>
      Post Offer
    </button>
    <button type="button" class="seg-btn {comex.p2pSubTab === 'setup' ? 'active' : ''}" onclick={() => (comex.p2pSubTab = "setup")}>
      Escrow & Setup
    </button>
  </div>

  {#if comex.p2pSubTab === "browse"}
    {#if comex.p2pList.length === 0}
      <div style="font-size: 0.82rem; color: #78716c; padding: 12px 0;">
        No open P2P offers yet. Tap "Post Offer" to list your CMXGOLD!
      </div>
    {/if}

    {#each comex.p2pList as item (item.id)}
      {@const totalUsd = Number(item.cmxgold_amount) * Number(item.price_per_cmx_usd)}
      {@const isSeller = comex.pioneer.toLowerCase() === item.seller_username.toLowerCase()}
      {@const isBuyer = comex.pioneer.toLowerCase() === (item.buyer_username || "").toLowerCase()}

      <div class="list-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <strong style="color: #064e3b; font-size: 0.9rem;">
            @{item.seller_username} • {(Number(item.cmxgold_amount) * 0.01).toFixed(2)}g
          </strong>
          <span class="tag-verified">{item.status}</span>
        </div>

        <div style="font-size: 0.78rem; color: #44403c; line-height: 1.5; margin-bottom: 8px;">
          Amount: <strong>{item.cmxgold_amount} CMXGOLD</strong> @ ${Number(item.price_per_cmx_usd).toFixed(2)}/CMX<br />
          Total: <strong style="color: #b45309;">${totalUsd.toFixed(2)} {comex.fmtLocal(totalUsd)}</strong> • {item.payment_method} ({item.currency})
          {#if item.status !== "OPEN" && (isSeller || isBuyer || comex.isAdmin)}
            <br />Pay To: <strong>{item.payment_details}</strong> {item.payment_ref ? `• Ref: ${item.payment_ref}` : ""}
          {/if}
        </div>

        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          {#if item.status === "OPEN" && !isSeller}
            <button class="act-btn" onclick={() => comex.handleP2pAction(item.id, "LOCK_BUY")}>
              Buy from @{item.seller_username}
            </button>
          {/if}
          {#if item.status === "ESCROW_LOCKED" && isBuyer}
            <input bind:value={comex.payRefInput} placeholder="Payment Ref / TxID" style="margin-bottom: 6px; padding: 8px 10px; font-size: 0.8rem;" />
            <button class="act-btn" onclick={() => comex.handleP2pAction(item.id, "MARK_PAID")}>I Have Paid</button>
          {/if}
          {#if (item.status === "PAID_PENDING_RELEASE" || item.status === "ESCROW_LOCKED") && (isSeller || comex.isAdmin)}
            <button class="act-btn" onclick={() => comex.handleP2pAction(item.id, "RELEASE")}>Release CMXGOLD</button>
          {/if}
          {#if item.status === "OPEN" && (isSeller || comex.isAdmin)}
            <button class="act-btn" style="background: #78716c;" onclick={() => comex.handleP2pAction(item.id, "CANCEL")}>Cancel</button>
          {/if}
        </div>
      </div>
    {/each}
  {/if}

  {#if comex.p2pSubTab === "post"}
    <label for="p2p-qty">CMXGOLD to Sell (100 CMX = 1.00g)</label>
    <input id="p2p-qty" type="number" bind:value={comex.p2pQty} min="1" step="1" />

    <label for="p2p-ask">Your Asking Price per CMXGOLD (USD)</label>
    <input id="p2p-ask" type="number" bind:value={comex.p2pAskUsd} step="0.01" />

    <span style="display: block; font-size: 0.72rem; color: #57534e; margin-bottom: 6px;">Accepted Payment Method</span>
    <div class="seg-grid" style="grid-template-columns: 1fr 1fr 1fr;">
      <button type="button" class="seg-btn {comex.p2pPayMethod === 'Pi Wallet Transfer (Global)' ? 'active' : ''}" onclick={() => (comex.p2pPayMethod = "Pi Wallet Transfer (Global)")}>Pi (Global)</button>
      <button type="button" class="seg-btn {comex.p2pPayMethod === 'Local Bank / E-Wallet' ? 'active' : ''}" onclick={() => (comex.p2pPayMethod = "Local Bank / E-Wallet")}>Local Bank</button>
      <button type="button" class="seg-btn {comex.p2pPayMethod === 'Wise / International' ? 'active' : ''}" onclick={() => (comex.p2pPayMethod = "Wise / International")}>Wise / FX</button>
    </div>

    <label for="p2p-details">Your Payment Account / Pi Address</label>
    <input id="p2p-details" bind:value={comex.p2pPayDetails} placeholder="e.g. DuitNow +6012... or Maybank 162..." />

    <div class="quote-strip">
      <span>Net Payout (-1% Fee):</span>
      <strong>${(comex.p2pQty * comex.p2pAskUsd * 0.99).toFixed(2)} {comex.fmtLocal(comex.p2pQty * comex.p2pAskUsd * 0.99)}</strong>
    </div>
    <button class="cta-gold" onclick={() => comex.handlePostP2p()}>Publish P2P Gold Offer</button>
  {/if}

  {#if comex.p2pSubTab === "setup"}
    <div class="list-card">
      <div style="font-weight: 700; color: #064e3b; margin-bottom: 4px;">1. Shop Escrow Deposit Address</div>
      <div style="font-size: 0.75rem; color: #57534e; margin-bottom: 8px; word-break: break-all;">
        Sellers deposit CMXGOLD here before releasing:<br />
        <strong>{comex.escrowAddr || "Configure DIST_PUBLIC in Vercel"}</strong>
      </div>
      {#if comex.escrowAddr.startsWith("G")}
        <button class="act-btn" onclick={() => { navigator.clipboard?.writeText(comex.escrowAddr); comex.notify("Escrow address copied!"); }}>
          Copy Escrow Address
        </button>
      {/if}
    </div>

    <div class="list-card">
      <div style="font-weight: 700; color: #064e3b; margin-bottom: 4px;">2. Check / Enable CMXGOLD Trustline</div>
      <div style="font-size: 0.75rem; color: #57534e; margin-bottom: 8px;">
        Buyers need the CMXGOLD trustline enabled to receive tokens on-chain.
      </div>
      <input bind:value={comex.wallet} placeholder="Enter your G... Pi Wallet Address" />
      <button class="cta-gold" onclick={() => comex.checkTrustline()}>Verify Wallet & Build Trustline</button>

      {#if comex.trustInfo}
        <div style="margin-top: 10px; font-size: 0.76rem; color: #1c1917; word-break: break-all;">
          {#if comex.trustInfo.hasTrustline}
            <span class="tag-verified">ACTIVE</span> Balance: <strong>{comex.trustInfo.balance} CMXGOLD</strong>
          {:else if comex.trustInfo.unsignedXdr}
            <div style="margin-bottom: 6px; color: #b45309; font-weight: 600;">
              Trustline not yet enabled. Sign this XDR in your Pi/Stellar Testnet wallet:
            </div>
            <div style="background: #fff; padding: 8px; border-radius: 8px; border: 1px solid #d6cbb5; font-family: monospace; font-size: 0.68rem; margin-bottom: 6px;">
              {comex.trustInfo.unsignedXdr}
            </div>
            <button class="act-btn" onclick={() => { navigator.clipboard?.writeText(String(comex.trustInfo?.unsignedXdr || "")); comex.notify("Unsigned Trustline XDR copied!"); }}>
              Copy Trustline XDR
            </button>
          {:else if comex.trustInfo.message || comex.trustInfo.error}
            <div style="color: #b45309;">{comex.trustInfo.message || comex.trustInfo.error}</div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>
