<script lang="ts">
  import { onMount } from "svelte";
  import QRCode from "qrcode";
  import { session } from "../stores/session.svelte";
  import { market } from "../stores/market.svelte";
  import { orderStore } from "../stores/orders.svelte";

  let showSettings = $state(false);
  let showQr = $state(false);
  let fullName = $state("");
  let phone = $state("");
  let shippingAddress = $state("");
  let walletInput = $state("");
  let saving = $state(false);

  const loyaltyCmx = $derived(Number(session.profile?.loyalty_cmx || 0));
  const loyaltyUsd = $derived(loyaltyCmx * market.unitUsd);
  const totalGrams = $derived(Number(session.profile?.total_grams || orderStore.mySavedGrams || 0));
  const curTier = $derived((session.profile?.tier || "MEMBER").toUpperCase());
  const nextTier = $derived(
    curTier === "SOVEREIGN" || totalGrams >= 100 ? { name: "MAX", target: 100, pct: 100 }
    : curTier === "GOLD" || totalGrams >= 25 ? { name: "SOVEREIGN", target: 100, pct: Math.min(100, (totalGrams / 100) * 100) }
    : curTier === "SILVER" || totalGrams >= 5 ? { name: "GOLD", target: 25, pct: Math.min(100, (totalGrams / 25) * 100) }
    : { name: "SILVER", target: 5, pct: Math.min(100, (totalGrams / 5) * 100) }
  );

  onMount(async () => {
    if (session.pioneer) {
      await session.loadMyProfile();
      syncForm();
    }
  });

  let qrSrc = $state("");
  $effect(() => {
    if (showQr && session.pioneer) {
      QRCode.toDataURL("COMEX|@" + session.pioneer + "|" + curTier, { margin: 1, width: 156, color: { dark: "#064e3b", light: "#ffffff" } })
        .then((u: string) => (qrSrc = u)).catch(() => {});
    }
  });

  function syncForm() {
    fullName = session.profile?.full_name || "";
    phone = session.profile?.phone || "";
    shippingAddress = session.profile?.shipping_address || "";
    walletInput = session.wallet || session.profile?.wallet_pubkey || "";
  }

  async function saveSettings() {
    saving = true;
    const cleanWallet = walletInput.trim().toUpperCase();
    const ok = await session.saveMyProfile({
      full_name: fullName,
      phone,
      shipping_address: shippingAddress,
      wallet_pubkey: cleanWallet
    });
    if (ok && /^G[A-Z2-7]{55}$/.test(cleanWallet)) {
      session.wallet = cleanWallet;
      await session.checkTrustline();
    }
    saving = false;
    if (ok) showSettings = false;
  }
</script>

{#if session.pioneer}
  <div class="panel" style="background: linear-gradient(135deg, #064e3b 0%, #022c22 100%); color: #fef3c7; border-color: #b45309; position: relative; overflow: hidden;">
    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 10px;">
      <div style="display: flex; align-items: center; gap: 10px;">
        <div style="width: 42px; height: 42px; border-radius: 999px; background: linear-gradient(135deg, #fde68a, #d97706); color: #1c1917; font-weight: 800; font-size: 1rem; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
          {session.pioneer.slice(0, 2).toUpperCase()}
        </div>
        <div>
          <div style="font-size: 0.65rem; letter-spacing: 0.12em; text-transform: uppercase; color: #fde68a;">Pioneer Card</div>
          <div style="font-size: 1.05rem; font-weight: 700; color: #fff;">@{session.pioneer}</div>
          {#if session.profile?.full_name}
            <div style="font-size: 0.72rem; color: #a7f3d0;">{session.profile.full_name}</div>
          {/if}
        </div>
      </div>
      <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
        <span class="tag-verified" style="background: rgba(251, 191, 36, 0.2); color: #fde68a; border: 1px solid #d97706;">
          {curTier}
        </span>
        <button type="button" onclick={() => { showQr = !showQr; if (showQr) showSettings = false; }} style="font-size: 0.66rem; padding: 3px 8px; border-radius: 6px; border: 1px solid rgba(253, 230, 138, 0.4); background: rgba(2, 44, 34, 0.75); color: #fde68a; cursor: pointer;">
          {showQr ? "Hide QR" : "QR Pass"}</button> <button type="button" onclick={() => { syncForm(); showSettings = !showSettings; if (showSettings) showQr = false; }} style="font-size:0.66rem;padding:4px 8px;border-radius:6px;border:1px solid rgba(253,230,138,0.4);background:rgba(2,44,34,0.75);color:#fde68a;cursor:pointer;">{showSettings ? "Close" : "Settings"}
        </button>
      </div>
    </div>

    <div style="margin-bottom: 10px;">
      <div style="display: flex; justify-content: space-between; font-size: 0.66rem; color: #d1fae5; margin-bottom: 4px;">
        <span>{totalGrams.toFixed(2)}g / {nextTier.target}g</span>
        <span>Next: {nextTier.name}</span>
      </div>
      <div style="height: 6px; border-radius: 999px; background: rgba(255,255,255,0.14); overflow: hidden;">
        <div style="height: 100%; width: {nextTier.pct}%; background: linear-gradient(90deg, #fbbf24, #f59e0b);"></div>
      </div>
    </div>

    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding-top: 10px; border-top: 1px solid rgba(253, 230, 138, 0.2);">
      <div>
        <div style="font-size: 0.68rem; color: #cbd5e1;">Rebate (0.25%)</div>
        <div style="font-size: 1.05rem; font-weight: 700; color: #fde68a;">{loyaltyCmx.toFixed(4)} CMX</div>
        <div style="font-size: 0.7rem; color: #a7f3d0;">
          {(loyaltyCmx * 0.01).toFixed(5)}g • ${loyaltyUsd.toFixed(3)} {market.fmtLocal(loyaltyUsd)}
        </div>
      </div>
      <div>
        <div style="font-size: 0.68rem; color: #cbd5e1;">Gold Acquired</div>
        <div style="font-size: 1.05rem; font-weight: 700; color: #fff;">{totalGrams.toFixed(3)}g</div>
        <div style="font-size: 0.7rem; color: #a7f3d0;">{session.profile?.total_orders || 0} Orders</div>
      </div>
    </div>

    {#if session.wallet || session.profile?.wallet_pubkey}
      <div style="margin-top: 8px; font-size: 0.66rem; font-family: monospace; color: #a7f3d0; word-break: break-all;">
        Wallet: {(session.wallet || session.profile?.wallet_pubkey || "").slice(0, 8)}...{(session.wallet || session.profile?.wallet_pubkey || "").slice(-6)}
        {#if session.trustInfo?.hasTrustline}
          • <span style="color: #fde68a; font-weight: 700;">{session.trustInfo.balance} CMXGOLD (On-Chain)</span>
        {:else if session.trustInfo?.configured === false}
          • <span style="color: #fca5a5;">Token Env Not Set (ISSUER_PUBLIC)</span>
        {:else if session.trustInfo?.unfundedAccount}
          • <span style="color: #fca5a5;">Unfunded Testnet Wallet</span>
        {:else if session.trustInfo?.hasTrustline === false}
          • <span style="color: #fcd34d;">No CMXGOLD Trustline (Off-Chain Ledger)</span>
          <div style="margin-top:6px;padding:8px;border-radius:8px;background:rgba(2,44,34,0.85);border:1px solid rgba(251,191,36,0.4);color:#ecfdf5;font-size:0.65rem;line-height:1.45;">
            <div style="color:#fde68a;font-weight:700;margin-bottom:3px;">Enable CMXGOLD in Pi Wallet:</div>
            <div>Asset: <strong>CMXGOLD</strong></div>
            <div style="word-break:break-all;">Issuer: <strong>{session.trustInfo.issuerPublic}</strong></div>
            <div style="display:flex;gap:6px;margin-top:6px;">
              <button type="button" onclick={() => navigator.clipboard?.writeText(String(session.trustInfo?.issuerPublic || ""))} style="padding:3px 8px;border-radius:6px;border:1px solid #d97706;background:#064e3b;color:#fde68a;font-size:0.64rem;cursor:pointer;">Copy Issuer</button>
              <button type="button" onclick={() => navigator.clipboard?.writeText(String(session.trustInfo?.unsignedXdr || ""))} style="padding:3px 8px;border-radius:6px;border:1px solid #d97706;background:#064e3b;color:#fde68a;font-size:0.64rem;cursor:pointer;">Copy Trustline XDR</button>
            </div>
          </div>
        {/if}
      </div>
    {/if}

    {#if showQr}<div style="margin-top:12px;padding:12px;border-radius:12px;background:#fcfaf6;color:#1c1917;text-align:center;border:1px solid #d97706;"><img src={qrSrc} alt="QR" width="148" height="148" style="border-radius:8px;padding:4px;background:#fff;" /><div style="font-size:0.68rem;font-family:monospace;color:#57534e;margin-top:6px;">@{session.pioneer} | {curTier}</div></div>{/if}

    {#if showSettings}
      <div style="margin-top: 12px; padding: 10px; border-radius: 10px; background: rgba(2, 44, 34, 0.9); border: 1px solid rgba(251, 191, 36, 0.45);">
        <div style="font-size: 0.72rem; font-weight: 700; color: #fde68a; margin-bottom: 6px;">User Settings</div>
        <input bind:value={walletInput} placeholder="Pi Wallet (G...)" style="background: #064e3b; color: #fff; border-color: #b45309; margin-bottom: 6px;" />
        <input bind:value={fullName} placeholder="Full Name" style="background: #064e3b; color: #fff; border-color: #b45309; margin-bottom: 6px;" />
        <input bind:value={phone} placeholder="Phone (+60...)" style="background: #064e3b; color: #fff; border-color: #b45309; margin-bottom: 6px;" />
        <input bind:value={shippingAddress} placeholder="Delivery Address" style="background: #064e3b; color: #fff; border-color: #b45309; margin-bottom: 8px;" />
        <button type="button" class="cta-gold" disabled={saving} onclick={saveSettings}>
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </div>
    {/if}
  </div>
{/if}
