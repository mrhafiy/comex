<script lang="ts">
  import { session } from "../stores/session.svelte";
  import { market } from "../stores/market.svelte";
  import { orderStore } from "../stores/orders.svelte";
  import QRCode from "qrcode";
  import { orderView } from "../lib/labels";
  import User from "./User.svelte";
  import GoldChart from "./GoldChart.svelte";
  import GenesisWaferCard from "./GenesisWaferCard.svelte";
  import Dao from "./Dao.svelte";
  import PopUpDropEvent from "./PopUpDropEvent.svelte";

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

<User />

<PopUpDropEvent mode="owner" />

<GenesisWaferCard />

<Dao />

<GoldChart spotGram={market.spotGram} fmtLocal={market.fmtLocal} />

{#if session.pioneer}
  <div class="panel">
    <div class="panel-head">Orders ({myOrders.length})</div>
    {#if myOrders.length === 0}
      {#if orderStore.loading}
        <div style="font-size: 0.8rem; color: #78716c;">Loading...</div>
      {:else if orderStore.failed}
        <div style="font-size: 0.8rem; color: #78716c;">Something went wrong. <button type="button" class="link-btn" onclick={() => orderStore.loadOrders()}>Try again</button></div>
      {:else}
        <div style="font-size: 0.8rem; color: #78716c;">No orders yet.</div>
      {/if}
    {/if}
    {#each myOrders as o (o.id)}
      {const view = $derived(orderView(o));}
      <div class="list-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
          <strong style="color: #064e3b; font-size: 0.86rem;">{o.order_code}</strong>
          <button type="button" onclick={() => toggleOrderQr(o.order_code, o.pi_username)} style="font-size:0.65rem;padding:3px 7px;border-radius:6px;border:1px solid #d6cbb5;background:#faf6ee;color:#064e3b;font-weight:700;cursor:pointer;">{openOrderQr === o.order_code ? "Hide QR" : "QR"}</button> <span class="tag-verified">{view.status}</span>
        </div>
        <div style="font-size: 0.76rem; color: #44403c; line-height: 1.45;">
          {o.item_label} • <strong>{o.cmxgold_amount} CMX</strong> ({(Number(o.cmxgold_amount) * 0.01).toFixed(2)}g)<br />
          <span style="color: #78716c;">{view.way}</span>
          {#if view.steps.length}
            <ol class="order-steps">
              {#each view.steps as step, i}
                <li class={i < view.done ? "done" : ""}>{step}</li>
              {/each}
            </ol>
          {/if}
          {#if o.bar_serial}<br /><span style="color: #064e3b;"><strong>Assay Serial:</strong> {o.bar_serial}</span>{/if}
          {#if o.tracking_number}<br /><span style="color: #92400e;"><strong>Tracking #:</strong> {o.tracking_number}</span>{/if}
          {#if openOrderQr === o.order_code}<div style="margin-top:8px;text-align:center;padding:8px;background:#fff;border-radius:8px;border:1px solid #d6cbb5;">{@html orderQrSvg}</div>{/if}{#if o.fulfillment_note}<br /><span style="color:#57534e;">{o.fulfillment_note}</span>{/if}
        </div>
      </div>
    {/each}
  </div>
{/if}
