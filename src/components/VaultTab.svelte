<script lang="ts">
  import { comex } from "../stores/comex.svelte";
  import GoldChart from "./GoldChart.svelte";
  import GenesisWaferCard from "./GenesisWaferCard.svelte";

  const myOrders = $derived(
    comex.pioneer
      ? comex.orders.filter((o) => o.pi_username.toLowerCase() === comex.pioneer.toLowerCase())
      : []
  );
  const loyaltyCmx = $derived(Number(comex.profile?.loyalty_cmx || 0));
  const loyaltyUsd = $derived(loyaltyCmx * comex.unitUsd);
</script>

{#if comex.pioneer}
  <div class="panel" style="background: linear-gradient(135deg, #064e3b 0%, #022c22 100%); color: #fef3c7; border-color: #b45309;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
      <div>
        <div style="font-size: 0.68rem; letter-spacing: 0.12em; text-transform: uppercase; color: #fde68a;">COMEX Loyalty Membership</div>
        <div style="font-size: 1.05rem; font-weight: 700; color: #fff; margin-top: 2px;">@{comex.pioneer}</div>
      </div>
      <span class="tag-verified" style="background: rgba(251, 191, 36, 0.2); color: #fde68a; border: 1px solid #d97706;">
        {comex.profile?.tier || "MEMBER"} TIER
      </span>
    </div>

    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding-top: 10px; border-top: 1px solid rgba(253, 230, 138, 0.2);">
      <div>
        <div style="font-size: 0.68rem; color: #cbd5e1;">Loyalty Gold Rebate (0.25%)</div>
        <div style="font-size: 1.05rem; font-weight: 700; color: #fde68a;">{loyaltyCmx.toFixed(4)} CMX</div>
        <div style="font-size: 0.7rem; color: #a7f3d0;">
          {(loyaltyCmx * 0.01).toFixed(5)}g • ${loyaltyUsd.toFixed(3)} {comex.fmtLocal(loyaltyUsd)}
        </div>
      </div>
      <div>
        <div style="font-size: 0.68rem; color: #cbd5e1;">Lifetime Gold Acquired</div>
        <div style="font-size: 1.05rem; font-weight: 700; color: #fff;">{Number(comex.profile?.total_grams || comex.mySavedGrams).toFixed(3)}g</div>
        <div style="font-size: 0.7rem; color: #a7f3d0;">{comex.profile?.total_orders || myOrders.length} Total Orders</div>
      </div>
    </div>
  </div>
{/if}

<GoldChart spotGram={comex.spotGram} fmtLocal={comex.fmtLocal} />

{#if comex.pioneer}
  <div class="panel">
    <div class="panel-head">My Orders & Receipts ({myOrders.length})</div>
    {#if myOrders.length === 0}
      <div style="font-size: 0.8rem; color: #78716c;">No orders yet. Start saving 999 gold or pick a piece in the Shop!</div>
    {/if}
    {#each myOrders as o (o.id)}
      <div class="list-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
          <strong style="color: #064e3b; font-size: 0.86rem;">{o.order_code}</strong>
          <span class="tag-verified">{o.status}</span>
        </div>
        <div style="font-size: 0.76rem; color: #44403c; line-height: 1.45;">
          {o.item_label} • <strong>{o.cmxgold_amount} CMX</strong> ({(Number(o.cmxgold_amount) * 0.01).toFixed(2)}g)<br />
          <span style="color: #78716c;">Mode: {o.fulfillment_mode}</span>
        </div>
      </div>
    {/each}
  </div>
{/if}

<div class="panel">
  <div class="panel-head">Shop Gold Reserve ({comex.totalGrams.toLocaleString()}g)</div>
  {#each comex.bars as b, idx (b.bar_code + idx)}
    <div class="list-card">
      <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
        <strong style="color: #064e3b; font-size: 0.9rem;">Bar #{idx + 1} • {b.grams}g</strong>
        <span class="tag-verified">100% VERIFIED</span>
      </div>
      <div style="font-size: 0.76rem; color: #94a3b8; line-height: 1.45;">
        {b.refinery} • Serial: {b.serial_number}<br />
        Backs {Number(b.tokens_issued).toLocaleString()} CMXGOLD • {b.vault_location}
      </div>
    </div>
  {/each}
</div>


<div class="panel">
  <div class="panel-head" style="display: flex; align-items: center; gap: 8px;">
    <img src="/cmxgold-icon.png" alt="CMXGOLD" width="22" height="22" style="border-radius: 999px;" />
    <span>CMXGOLD On-Chain Wallet Trustline</span>
  </div>
  <div style="font-size: 0.75rem; color: #57534e; margin-bottom: 8px;">
    Link your Pi wallet address to verify your live <strong>CMXGOLD</strong> balance or generate a trustline XDR.
  </div>
  <input bind:value={comex.wallet} placeholder="Enter your G... Pi Wallet Address" />
  <button class="cta-gold" onclick={() => comex.checkTrustline()}>Verify Wallet & Build Trustline</button>
  {#if comex.trustInfo}
    <div style="margin-top: 8px; font-size: 0.75rem; word-break: break-all;">
      {#if comex.trustInfo.hasTrustline}
        <span class="tag-verified">ACTIVE</span> Balance: <strong>{comex.trustInfo.balance} CMXGOLD</strong>
      {:else if comex.trustInfo.unsignedXdr}
        <div style="color: #b45309; font-weight: 600; margin-bottom: 4px;">Trustline not enabled yet:</div>
        <button class="act-btn" onclick={() => { navigator.clipboard?.writeText(String(comex.trustInfo?.unsignedXdr || "")); comex.notify("Unsigned Trustline XDR copied!"); }}>
          Copy Trustline XDR
        </button>
      {:else if comex.trustInfo.message || comex.trustInfo.error}
        <div style="color: #b45309;">{comex.trustInfo.message || comex.trustInfo.error}</div>
      {/if}
    </div>
  {/if}
</div>

<GenesisWaferCard />
