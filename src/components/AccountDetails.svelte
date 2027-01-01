<script lang="ts">
  // Delivery details and the Pi wallet. Saved details are filled in at checkout.
  import { onMount } from "svelte";
  import { session } from "../stores/session.svelte";

  let fullName = $state("");
  let phone = $state("");
  let address = $state("");
  let wallet = $state("");
  let saving = $state(false);
  let ready = $state(false);
  let failed = $state(false);

  // Saving stays off until the saved details are in, so an empty form can't wipe them.
  async function load() {
    failed = false;
    await session.loadMyProfile();
    if (!session.profile) {
      failed = true;
      return;
    }
    fullName = session.profile.full_name || "";
    phone = session.profile.phone || "";
    address = session.profile.shipping_address || "";
    wallet = session.wallet || session.profile.wallet_pubkey || "";
    ready = true;
    // So a wallet that can't hold gold yet shows how to set it up, without saving first.
    if (/^G[A-Z2-7]{55}$/.test(session.wallet.trim())) await session.checkTrustline();
  }
  onMount(load);

  async function save() {
    saving = true;
    const clean = wallet.trim().toUpperCase();
    const ok = await session.saveMyProfile({ full_name: fullName, phone, shipping_address: address, wallet_pubkey: clean });
    if (ok) {
      session.custName = fullName;
      session.custPhone = phone;
      session.custAddr = address;
    }
    if (ok && /^G[A-Z2-7]{55}$/.test(clean)) {
      session.wallet = clean;
      await session.checkTrustline();
    }
    saving = false;
  }
</script>

<div class="panel">
  <div class="panel-head">My Details</div>
  {#if failed}
    <div class="u-fs-80 u-muted">Something went wrong. <button type="button" class="link-btn" onclick={load}>Try again</button></div>
  {:else if !ready}
    <div class="u-fs-80 u-muted">Loading...</div>
  {:else}
    <label for="me-name">Full name</label>
    <input id="me-name" bind:value={fullName} placeholder="Name on your ID" autocomplete="name" />
    <label for="me-phone">Phone</label>
    <input id="me-phone" type="tel" bind:value={phone} placeholder="+ country code and number" autocomplete="tel" />
    <label for="me-address">Delivery address</label>
    <input id="me-address" bind:value={address} placeholder="Street, postcode, city, state" autocomplete="street-address" />
    <label for="me-wallet">Pi Wallet address</label>
    <input id="me-wallet" bind:value={wallet} placeholder="Starts with G" />

    {#if session.trustInfo && !session.trustInfo.hasTrustline}
      {#if session.trustInfo.configured === false}
        <div class="note">Holding gold in your wallet isn't available yet.</div>
      {:else if session.trustInfo.unfundedAccount}
        <div class="note">Add a little Pi to this wallet to start using it.</div>
      {:else if session.trustInfo.hasTrustline === false}
        <div class="note">
          To hold gold in your Pi Wallet, add CMXGOLD with this code:<br />
          <strong>{session.trustInfo.issuerPublic}</strong><br />
          <button type="button" class="link-btn" onclick={() => navigator.clipboard?.writeText(String(session.trustInfo?.issuerPublic || ""))}>Copy Code</button>
        </div>
      {/if}
    {/if}

    <button type="button" class="cta-gold" disabled={saving} onclick={save}>{saving ? "Saving..." : "Save"}</button>
  {/if}
</div>
