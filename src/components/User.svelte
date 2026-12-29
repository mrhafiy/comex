<script lang="ts">
  // The account card at the top of the Vault: who you are, what you've bought, and shortcuts.
  import { onMount } from "svelte";
  import QRCode from "qrcode";
  import { ui } from "../stores/ui.svelte";
  import { session } from "../stores/session.svelte";
  import { orderStore } from "../stores/orders.svelte";

  let showQr = $state(false);
  let qrSrc = $state("");

  const rewardCmx = $derived(Number(session.profile?.loyalty_cmx || 0));
  const totalGrams = $derived(Number(session.profile?.total_grams || orderStore.mySavedGrams || 0));
  const curTier = $derived((session.profile?.tier || "MEMBER").toUpperCase());
  const next = $derived(
    curTier === "SOVEREIGN" || totalGrams >= 100 ? { name: "", target: 100 }
    : curTier === "GOLD" || totalGrams >= 25 ? { name: "Sovereign", target: 100 }
    : curTier === "SILVER" || totalGrams >= 5 ? { name: "Gold", target: 25 }
    : { name: "Silver", target: 5 }
  );
  const tierName = $derived(curTier.charAt(0) + curTier.slice(1).toLowerCase());

  onMount(() => {
    if (session.pioneer) session.loadMyProfile();
  });

  $effect(() => {
    if (showQr && session.pioneer) {
      QRCode.toDataURL("COMEX|@" + session.pioneer + "|" + curTier, { margin: 1, width: 156, color: { dark: "#064e3b", light: "#ffffff" } })
        .then((u: string) => (qrSrc = u)).catch(() => {});
    }
  });

  function buy() {
    ui.tab = "buy";
    window.location.hash = "#/buy";
  }
</script>

<div class="account-card">
  <div class="account-top">
    <div class="avatar">{session.pioneer.slice(0, 2).toUpperCase()}</div>
    <div class="account-name">
      <strong>@{session.pioneer}</strong>
      {#if session.profile?.full_name}<small>{session.profile.full_name}</small>{/if}
    </div>
    <span class="tier-badge">{tierName}</span>
  </div>

  <div class="account-figure">
    <small>Gold bought</small>
    <strong>{totalGrams.toFixed(3)}g</strong>
  </div>
  <div class="progress"><span style="width:{Math.min(100, (totalGrams / next.target) * 100)}%;"></span></div>
  <small>{next.name ? `${(next.target - totalGrams).toFixed(2)}g more to reach ${next.name}` : "You're at our top level"}</small>

  <div class="stat-row">
    <div><small>Rewards</small><strong>{rewardCmx.toFixed(4)} CMX</strong></div>
    <div><small>Orders</small><strong>{session.profile?.total_orders || 0}</strong></div>
    {#if session.trustInfo?.hasTrustline}
      <div><small>In your wallet</small><strong>{(Number(session.trustInfo.balance) * 0.01).toFixed(3)}g</strong></div>
    {/if}
  </div>
</div>

<div class="tile-grid">
  <button type="button" class="tile" onclick={buy}><span aria-hidden="true">＋</span>Buy Gold</button>
  <button type="button" class="tile" aria-pressed={showQr} onclick={() => (showQr = !showQr)}><span aria-hidden="true">▦</span>{showQr ? "Hide QR" : "My QR"}</button>
  <button type="button" class="tile" onclick={() => (ui.helpOpen = true)}><span aria-hidden="true">?</span>Help</button>
  <a class="tile" href="/contact.html"><span aria-hidden="true">✉</span>Contact Us</a>
</div>

{#if showQr}
  <div class="panel" style="text-align:center;">
    <img src={qrSrc} alt="Your member code" width="156" height="156" />
    <div style="font-size:0.76rem;color:#57534e;">Show this at the counter.</div>
  </div>
{/if}
