<script lang="ts">
  import { onMount } from "svelte";
  import { comex } from "../stores/comex.svelte";
  import GoldChart from "./GoldChart.svelte";
  import GenesisWaferCard from "./GenesisWaferCard.svelte";

  let editingProfile = $state(false);
  let fullName = $state("");
  let phone = $state("");
  let shippingAddress = $state("");
  let walletInput = $state("");
  let savingProfile = $state(false);

  const myOrders = $derived(
    comex.pioneer
      ? comex.orders.filter((o) => o.pi_username.toLowerCase() === comex.pioneer.toLowerCase())
      : []
  );
  const loyaltyCmx = $derived(Number(comex.profile?.loyalty_cmx || 0));
  const loyaltyUsd = $derived(loyaltyCmx * comex.unitUsd);
  const totalGrams = $derived(Number(comex.profile?.total_grams || comex.mySavedGrams || 0));
  const curTier = $derived((comex.profile?.tier || "MEMBER").toUpperCase());
  const nextTier = $derived(
    curTier === "SOVEREIGN" || totalGrams >= 100 ? { name: "MAX TIER", target: 100, pct: 100 }
    : curTier === "GOLD" || totalGrams >= 25 ? { name: "SOVEREIGN", target: 100, pct: Math.min(100, (totalGrams / 100) * 100) }
    : curTier === "SILVER" || totalGrams >= 5 ? { name: "GOLD", target: 25, pct: Math.min(100, (totalGrams / 25) * 100) }
    : { name: "SILVER", target: 5, pct: Math.min(100, (totalGrams / 5) * 100) }
  );

  onMount(async () => {
    if (comex.pioneer) {
      await comex.loadMyProfile();
      syncForm();
    }
  });

  function syncForm() {
    fullName = comex.profile?.full_name || "";
    phone = comex.profile?.phone || "";
    shippingAddress = comex.profile?.shipping_address || "";
    walletInput = comex.wallet || comex.profile?.wallet_pubkey || "";
  }

  async function saveProfile() {
    savingProfile = true;
    const ok = await comex.saveMyProfile({
      full_name: fullName,
      phone,
      shipping_address: shippingAddress,
      wallet_pubkey: walletInput.trim().toUpperCase()
    });
    savingProfile = false;
    if (ok) editingProfile = false;
  }
</script>

{#if comex.pioneer}
  <div class="panel" style="background: linear-gradient(135deg, #064e3b 0%, #022c22 100%); color: #fef3c7; border-color: #b45309; position: relative; overflow: hidden;">
    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 10px;">
      <div style="display: flex; align-items: center; gap: 10px;">
        <div style="width: 42px; height: 42px; border-radius: 999px; background: linear-gradient(135deg, #fde68a, #d97706); color: #1c1917; font-weight: 800; font-size: 1rem; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          {comex.pioneer.slice(0, 2).toUpperCase()}
        </div>
        <div>
          <div style="font-size: 0.65rem; letter-spacing: 0.12em; text-transform: uppercase; color: #fde68a;">COMEX Pioneer Membership Card</div>
          <div style="font-size: 1.05rem; font-weight: 700; color: #fff;">@{comex.pioneer}</div>
          {#if comex.profile?.full_name}
            <div style="font-size: 0.72rem; color: #a7f3d0;">{comex.profile.full_name}</div>
          {/if}
        </div>
      </div>
      <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
        <span class="tag-verified" style="background: rgba(251, 191, 36, 0.2); color: #fde68a; border: 1px solid #d97706;">
          {comex.profile?.tier || "MEMBER"} TIER
        </span>
        <button type="button" onclick={() => { syncForm(); editingProfile = !editingProfile; }} style="font-size: 0.66rem; padding: 3px 8px; border-radius: 6px; border: 1px solid rgba(253, 230, 138, 0.4); background: rgba(2, 44, 34, 0.75); color: #fde68a; cursor: pointer;">
          {editingProfile ? "Close Profile" : "Edit Profile & Address"}
        </button>
      </div>
    </div>

    <div style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; font-size: 0.66rem; color: #d1fae5; margin-bottom: 4px;">
        <span>Tier Progress ({totalGrams.toFixed(2)}g / {nextTier.target}g)</span>
        <span>Next: {nextTier.name}</span>
      </div>
      <div style="height: 6px; border-radius: 999px; background: rgba(255,255,255,0.14); overflow: hidden;">
        <div style="height: 100%; width: {nextTier.pct}%; background: linear-gradient(90deg, #fbbf24, #f59e0b);"></div>
      </div>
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
        <div style="font-size: 1.05rem; font-weight: 700; color: #fff;">{totalGrams.toFixed(3)}g</div>
        <div style="font-size: 0.7rem; color: #a7f3d0;">{comex.profile?.total_orders || myOrders.length} Total Orders</div>
      </div>
    </div>

    {#if editingProfile}
      <div style="margin-top: 12px; padding: 10px; border-radius: 10px; background: rgba(2, 44, 34, 0.9); border: 1px solid rgba(251, 191, 36, 0.45);">
        <div style="font-size: 0.72rem; font-weight: 700; color: #fde68a; margin-bottom: 6px;">Pioneer KYC & Insured Delivery Profile</div>
        <input bind:value={fullName} placeholder="Full Legal Name (for insured bullion dispatch)" style="background: #064e3b; color: #fff; border-color: #b45309; margin-bottom: 6px;" />
        <input bind:value={phone} placeholder="WhatsApp / Mobile (+60...)" style="background: #064e3b; color: #fff; border-color: #b45309; margin-bottom: 6px;" />
        <input bind:value={shippingAddress} placeholder="Saved Delivery Address (auto-fills checkout)" style="background: #064e3b; color: #fff; border-color: #b45309; margin-bottom: 6px;" />
        <input bind:value={walletInput} placeholder="Linked Pi Wallet Public Key (G...)" style="background: #064e3b; color: #fff; border-color: #b45309; margin-bottom: 8px;" />
        <button type="button" class="cta-gold" disabled={savingProfile} onclick={saveProfile}>
          {savingProfile ? "Saving..." : "Save Pioneer Card Details"}
        </button>
      </div>
    {/if}
  </div>
{/if}

<div class="panel">
  <div class="panel-head" style="display: flex; align-items: center; gap: 8px;">
    <img src="/cmxgold-icon.png" alt="CMXGOLD" width="22" height="22" style="border-radius: 999px;" />
    <span>CMXGOLD On-Chain Wallet Trustline</span>
  </div>
  <div style="font-size: 0.75rem; color: #57534e; margin-bottom: 8px;">
    Verify your Pi wallet's live <strong>CMXGOLD</strong> balance or build a <code>changeTrust</code> XDR.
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
          {#if o.bar_serial}<br /><span style="color: #064e3b;"><strong>Assay Serial:</strong> {o.bar_serial}</span>{/if}
          {#if o.tracking_number}<br /><span style="color: #92400e;"><strong>Tracking #:</strong> {o.tracking_number}</span>{/if}
          {#if o.fulfillment_note}<br /><span style="color: #57534e;">{o.fulfillment_note}</span>{/if}
        </div>
      </div>
    {/each}
  </div>
{/if}
