<script lang="ts">
  import HelpLink from "./HelpLink.svelte";
  import { ui } from "../stores/ui.svelte";
  import { session } from "../stores/session.svelte";
  import { market } from "../stores/market.svelte";
  import { orderStore } from "../stores/orders.svelte";
  import QRCode from "qrcode";
  import { orderView, whenText } from "../lib/labels";
  import User from "./User.svelte";
  import AccountDetails from "./AccountDetails.svelte";
  import GoldChart from "./GoldChart.svelte";
  import GenesisWaferCard from "./GenesisWaferCard.svelte";
  import Dao from "./Dao.svelte";
  import PopUpDropEvent from "./PopUpDropEvent.svelte";

  let section = $state<"orders" | "details" | "rewards">("orders");
  // How many delivery details are still blank.
  const missing = $derived(
    session.profile ? [session.profile.full_name, session.profile.phone, session.profile.shipping_address].filter((v) => !v).length : 0
  );
  let openOrderQr = $state("");
  let orderQrSvg = $state("");
  async function toggleOrderQr(code: string, user: string) {
    if (openOrderQr === code) { openOrderQr = ""; orderQrSvg = ""; return; }
    openOrderQr = code;
    orderQrSvg = await QRCode.toString("COMEX_ORDER|" + code + "|@" + user, { type: "svg", margin: 1, width: 140, color: { dark: "#064e3b", light: "#ffffff" } });
  }
  const myOrders = $derived(
    session.pioneer
      ? orderStore.orders.filter((o) => o.pi_username.toLowerCase() === session.pioneer.toLowerCase())
      : []
  );
</script>

<HelpLink topic="vault" />
{#if session.pioneer}
  <User />

  <div class="tabs" data-tour="vault-tabs">
    <button type="button" class="tab {section === 'orders' ? 'active' : ''}" data-tour="vault-orders" aria-pressed={section === "orders"} onclick={() => (section = "orders")}>Orders ({myOrders.length})</button>
    <button type="button" class="tab {section === 'details' ? 'active' : ''}" data-tour="vault-details" aria-pressed={section === "details"} onclick={() => (section = "details")}>My Details{#if missing}<span class="badge">{missing}</span>{/if}</button>
    <button type="button" class="tab {section === 'rewards' ? 'active' : ''}" data-tour="vault-rewards" aria-pressed={section === "rewards"} onclick={() => (section = "rewards")}>Rewards</button>
  </div>

  <!-- A team control; shows nothing to customers. -->
  <PopUpDropEvent mode="owner" />

  {#if section === "details"}
    <AccountDetails />
  {:else if section === "rewards"}
    <GenesisWaferCard />
    <Dao />
  {:else}
    <div class="panel">
      <div class="panel-head">Orders ({myOrders.length})</div>
      {#if myOrders.length === 0}
        {#if orderStore.loading}
          <div class="u-fs-80 u-muted">Loading...</div>
        {:else if orderStore.failed}
          <div class="u-fs-80 u-muted">Something went wrong. <button type="button" class="link-btn" onclick={() => orderStore.loadOrders()}>Try again</button></div>
        {:else}
          <div class="u-fs-80 u-muted">No orders yet.</div>
          <button type="button" class="act-btn u-mt-8" onclick={() => ui.go("buy")}>Buy Gold</button>
        {/if}
      {/if}
      {#each myOrders as o (o.id)}
        {const view = $derived(orderView(o));}
        <div class="list-card">
          <div class="u-row-between u-mb-4">
            <strong class="u-fs-86 u-green">{o.order_code}</strong>
            <button type="button" onclick={() => toggleOrderQr(o.order_code, o.pi_username)} class="u-fs-65 u-bold u-green" style="padding:3px 7px; border-radius:6px; border:1px solid var(--line-strong); background:var(--ivory); cursor:pointer;">{openOrderQr === o.order_code ? "Hide QR" : "QR"}</button> <span class="tag-verified">{view.status}</span>
          </div>
          <div class="when">{whenText(o.created_at)}</div>
          <div class="u-fs-76 u-ink-soft" style="line-height:1.45;">
            {o.item_label} • <strong>{o.cmxgold_amount} CMX</strong> ({(Number(o.cmxgold_amount) * 0.01).toFixed(2)}g)<br />
            <span class="u-muted">{view.way}</span>
            {#if view.steps.length}
              <ol class="order-steps">
                {#each view.steps as step, i}
                  <li class={i < view.done ? "done" : ""}>{step}</li>
                {/each}
              </ol>
            {/if}
            {#if o.bar_serial}<br /><span class="u-green"><strong>Assay Serial:</strong> {o.bar_serial}</span>{/if}
            {#if o.tracking_number}<br /><span class="u-bronze"><strong>Tracking #:</strong> {o.tracking_number}</span>{/if}
            {#if openOrderQr === o.order_code}<div class="u-mt-8 u-center" style="padding:8px; background:#fff; border-radius:8px; border:1px solid var(--line-strong);">{@html orderQrSvg}</div>{/if}{#if o.fulfillment_note}<br /><span class="u-text-soft">{o.fulfillment_note}</span>{/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}
{:else}
  <div class="panel" data-tour="vault-signin">
    <div class="panel-head">My Account</div>
    <p class="u-mb-12 u-fs-80 u-text-soft">Sign in to see your gold and orders.</p>
    <button type="button" class="cta-gold" onclick={() => session.handleLogin()}>Sign In</button>
  </div>
  <GenesisWaferCard />
  <Dao />
{/if}

<GoldChart spotGram={market.spotGram} fmtLocal={market.fmtLocal} />
