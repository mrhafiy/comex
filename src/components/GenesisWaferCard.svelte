<script lang="ts">
  import { onMount } from "svelte";
  import { comex } from "../stores/comex.svelte";

  let tokenId = $state(1);
  let mintPricePi = $state(3.14);
  let isTestnet = $state(true);
  let busy = $state(false);
  let statusMsg = $state("");
  let statusOk = $state(false);
  let showInfo = $state(false);
  let ownedIds = $state<number[]>([]);

  const serial = $derived(String(Math.min(3140, Math.max(1, Number(tokenId) || 1))).padStart(4, "0"));
  const priceText = $derived(isTestnet ? `${mintPricePi} π (Testnet)` : `${mintPricePi.toLocaleString()} π (3.14K)`);

  $effect(() => {
    const w = validWallet();
    if (!w) { ownedIds = []; return; }
    fetch("/api/perks?wallet=" + encodeURIComponent(w))
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d?.ownedTokenIds?.length) {
          ownedIds = d.ownedTokenIds;
          tokenId = d.ownedTokenIds[0];
        } else {
          ownedIds = [];
        }
      }).catch(() => {});
  });

  onMount(async () => {
    try {
      const r = await fetch("/api/perks");
      if (r.ok) {
        const cfg = await r.json();
        if (typeof cfg.mintPricePi === "number") mintPricePi = cfg.mintPricePi;
        if (typeof cfg.isTestnet === "boolean") isTestnet = cfg.isTestnet;
      }
    } catch {}
  });

  function validWallet() {
    const w = comex.wallet.trim();
    return /^G[A-Z2-7]{55}$/.test(w) ? w : "";
  }

  async function mintPass() {
    const wallet = validWallet();
    if (!comex.pioneer) { statusOk = false; statusMsg = "Sign in with Pi first."; return; }
    if (!wallet) { statusOk = false; statusMsg = "Enter your Pi wallet address (G...) in Vault first."; return; }
    if (!window.Pi) { statusOk = false; statusMsg = "Open inside Pi Browser to pay with Pi."; return; }

    busy = true;
    statusMsg = "";
    window.Pi.createPayment(
      { amount: mintPricePi, memo: "COMEX Genesis 3.14K Wafer Pass", metadata: { type: "GENESIS_314K_MINT", userWallet: wallet } },
      {
        onReadyForServerApproval: async (paymentId: string) => {
          await fetch("/api/perks", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...comex.authHeaders() },
            body: JSON.stringify({ action: "approve", paymentId })
          });
        },
        onReadyForServerCompletion: async (paymentId: string, txid: string) => {
          const res = await fetch("/api/perks", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...comex.authHeaders() },
            body: JSON.stringify({ action: "complete", paymentId, txid, userWallet: wallet })
          });
          const data = await res.json();
          busy = false;
          if (!res.ok) { statusOk = false; statusMsg = data.error || "Mint failed"; return; }
          tokenId = Number(data.tokenId) || tokenId;
          statusOk = true;
          statusMsg = "Minted Wafer NO. " + String(data.tokenId).padStart(4, "0") + " to your Pi wallet!";
        },
        onCancel: () => { busy = false; statusOk = false; statusMsg = "Mint payment cancelled."; },
        onError: () => { busy = false; statusOk = false; statusMsg = "Pi payment error."; }
      }
    );
  }

  async function claimPerk() {
    const id = Math.min(3140, Math.max(1, Math.floor(Number(tokenId) || 1)));
    const wallet = validWallet();
    if (!comex.pioneer) { statusOk = false; statusMsg = "Sign in with Pi first."; return; }
    if (!wallet) { statusOk = false; statusMsg = "Enter your Pi wallet address (G...) in Vault first."; return; }
    busy = true;
    statusMsg = "";
    try {
      const res = await fetch("/api/perks", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...comex.authHeaders() },
        body: JSON.stringify({ action: "claim", eventId: "GENESIS-314K-LAUNCH", tokenId: id, walletPublicKey: wallet })
      });
      const data = await res.json();
      statusOk = res.ok;
      statusMsg = res.ok
        ? "Unlocked! " + (data.perk?.title || "Zero-Spread Mint Pass") + " activated for NO. " + serial
        : (data.error || "Claim rejected");
    } catch {
      statusOk = false;
      statusMsg = "Network error contacting /api/perks";
    } finally {
      busy = false;
    }
  }
</script>

<div class="panel" style="background: linear-gradient(135deg, #064e3b 0%, #022c22 100%); color: #fef3c7; border-color: #b45309; margin-top: 12px;">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
    <div>
      <div style="font-size: 0.68rem; letter-spacing: 0.12em; text-transform: uppercase; color: #fde68a;">Genesis 3.14K Wafer Pass</div>
      <div style="font-size: 0.98rem; font-weight: 700; color: #fff;">NO. {serial} / 3,140</div>
    </div>
    <div style="display: flex; align-items: center; gap: 6px;">
      <span class="tag-verified" style="background: rgba(251, 191, 36, 0.2); color: #fde68a; border: 1px solid #d97706;">
        {isTestnet ? "TESTNET • 3.14 π" : "PI GENESIS 3.14K"}
      </span>
      <button type="button" onclick={() => (showInfo = !showInfo)} title="Pass details" style="width: 20px; height: 20px; border-radius: 999px; border: 1px solid #d97706; background: rgba(251, 191, 36, 0.15); color: #fde68a; font-size: 0.7rem; font-weight: 700; cursor: pointer; line-height: 1;">?</button>
    </div>
  </div>

  {#if showInfo}
    <div style="font-size: 0.68rem; color: #fde68a; background: rgba(2, 44, 34, 0.85); border: 1px solid rgba(217, 119, 6, 0.5); border-radius: 6px; padding: 6px 8px; margin-bottom: 10px; line-height: 1.4;">
      Commemorative 3,140 edition pass on Pi Network (<code>CAQMA7...Q7US</code>). Mint price is <strong>3.14 π</strong> on Pi Testnet (compatible with the 100 π Testnet faucet) and <strong>3,140 π (3.14K)</strong> on Mainnet. Separate from 1:1 physical CMXGOLD bullion.
    </div>
  {/if}

  <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap;">
    <svg viewBox="0 0 240 320" width="112" height="150" shape-rendering="crispEdges" style="border-radius: 8px; border: 1px solid #d97706; flex-shrink: 0;">
      <rect width="240" height="320" rx="12" fill="#064E3B" stroke="#F59E0B" stroke-width="6"/>
      <rect x="14" y="14" width="212" height="292" fill="none" stroke="#FBBF24" stroke-width="3" stroke-dasharray="4 2"/>
      <text x="120" y="48" fill="#FDE68A" font-family="monospace" font-size="22" font-weight="bold" text-anchor="middle">COMEX</text>
      <text x="120" y="66" fill="#FCD34D" font-family="monospace" font-size="10" text-anchor="middle">GENESIS 3.14K EDITION</text>
      <rect x="68" y="84" width="104" height="144" rx="10" fill="#043927" stroke="#94A3B8" stroke-width="4"/>
      <rect x="78" y="94" width="84" height="124" rx="6" fill="#F59E0B" stroke="#FDE68A" stroke-width="3"/>
      <path d="M96 122h48v8h-10v32h-8v-32h-12v32h-8v-32h-10z" fill="#78350F"/>
      <text x="120" y="188" fill="#451A03" font-family="monospace" font-size="11" font-weight="bold" text-anchor="middle">NO. {serial}</text>
      <text x="120" y="203" fill="#78350F" font-family="monospace" font-size="8" text-anchor="middle">3.14K GENESIS</text>
      <rect x="74" y="252" width="92" height="26" rx="4" fill="#FBBF24" stroke="#92400E" stroke-width="2"/>
      <text x="120" y="269" fill="#451A03" font-family="monospace" font-size="12" font-weight="bold" text-anchor="middle">NO. {serial}</text>
    </svg>
    <div style="flex: 1; min-width: 190px; display: flex; flex-direction: column; gap: 8px;">
            <div style="font-size: 0.76rem; font-weight: 600; color: #fde68a;">
        Launch Perk: Zero-Spread Gold Mint Pass
        {#if ownedIds.length > 0}
          <span style="margin-left: 6px; font-size: 0.66rem; background: rgba(16,185,129,0.25); color: #a7f3d0; padding: 2px 6px; border-radius: 4px;">OWNED ({ownedIds.map(id => "#" + String(id).padStart(4, "0")).join(", ")})</span>
        {/if}
      </div>
      <div style="font-size: 0.71rem; color: #d1fae5; line-height: 1.4;">
        Holders enjoy 100% minting fee waiver &amp; priority access on limited COMEX 999.9 gold drops.
      </div>
      <button onclick={mintPass} disabled={busy} style="width: 100%; padding: 7px 10px; border-radius: 6px; border: 1px solid #fbbf24; background: linear-gradient(135deg, #f59e0b, #d97706); color: #1c1917; font-weight: 800; font-size: 0.76rem; cursor: pointer;">
        {busy ? "Processing..." : `Mint Genesis Pass • ${priceText}`}
      </button>
      <div style="display: flex; gap: 6px; align-items: center;">
        <label for="wafer-id" style="font-size: 0.7rem; color: #fde68a;">Wafer #</label>
        <input id="wafer-id" type="number" min="1" max="3140" bind:value={tokenId} style="width: 72px; padding: 5px 8px; border-radius: 6px; border: 1px solid #b45309; background: #022c22; color: #fff; font-size: 0.8rem;" />
        <button onclick={claimPerk} disabled={busy} style="flex: 1; padding: 6px 10px; border-radius: 6px; border: 1px solid #10b981; background: rgba(16, 185, 129, 0.2); color: #a7f3d0; font-weight: 700; font-size: 0.72rem; cursor: pointer;">
          Claim Launch Perk
        </button>
      </div>
      {#if statusMsg}
        <div style="font-size: 0.72rem; padding: 6px 8px; border-radius: 6px; background: {statusOk ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)'}; color: {statusOk ? '#a7f3d0' : '#fecaca'}; border: 1px solid {statusOk ? '#10b981' : '#ef4444'};">
          {statusMsg}
        </div>
      {/if}
    </div>
  </div>
</div>
