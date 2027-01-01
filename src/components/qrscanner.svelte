<script lang="ts">
import { onDestroy } from "svelte";
import jsQR from "jsqr";
import { ui } from "../stores/ui.svelte";
import { session, api } from "../stores/session.svelte";
import { refreshAll } from "../stores/app";

let scanning = $state(false);
let scanInput = $state("");
let videoEl = $state<HTMLVideoElement | null>(null);
let canvasEl = $state<HTMLCanvasElement | null>(null);
let stream: MediaStream | null = null;
let rafId = 0;

let step = $state<"IDLE" | "PIONEER" | "ORDER">("IDLE");
let scannedUser = $state("");
let scannedTier = $state("MEMBER");
let scannedOrder = $state("");
let stampQty = $state(1);
let busy = $state(false);
let doneMsg = $state("");

async function startCam() {
  doneMsg = "";
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    scanning = true;
    await new Promise((r) => setTimeout(r, 60));
    if (videoEl) { videoEl.srcObject = stream; await videoEl.play(); rafId = requestAnimationFrame(tick); }
  } catch { ui.notify("Camera blocked — paste QR text below."); }
}

function stopCam() {
  scanning = false;
  if (rafId) cancelAnimationFrame(rafId);
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
}

function tick() {
  if (!scanning || !videoEl || !canvasEl) return;
  if (videoEl.readyState === videoEl.HAVE_ENOUGH_DATA) {
    canvasEl.width = videoEl.videoWidth; canvasEl.height = videoEl.videoHeight;
    const ctx = canvasEl.getContext("2d");
    if (ctx) {
      ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
      const img = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
      const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
      if (hit && hit.data) { stopCam(); parseRaw(hit.data); return; }
    }
  }
  rafId = requestAnimationFrame(tick);
}

function parseRaw(raw: string) {
  const s = raw.trim(); scanInput = s; doneMsg = "";
  if (s.startsWith("COMEX_ORDER|")) { const p = s.split("|"); scannedOrder = p[1] || ""; scannedUser = (p[2] || "").replace(/^@/, ""); step = "ORDER"; }
  else if (s.startsWith("COMEX|")) { const p = s.split("|"); scannedUser = (p[1] || "").replace(/^@/, ""); scannedTier = p[2] || "MEMBER"; stampQty = 1; step = "PIONEER"; }
  else if (s.startsWith("CMX-")) { scannedOrder = s; step = "ORDER"; }
  else if (s) { scannedUser = s.replace(/^@/, ""); scannedTier = "MEMBER"; stampQty = 1; step = "PIONEER"; }
}

async function awardStamps() {
  if (!scannedUser) return;
  busy = true;
  const bonus = Number((stampQty * 0.25).toFixed(4));
  const res = await api.post("/api/orders", { action: "award_stamps", pi_username: scannedUser, stamps: stampQty, bonus_cmx: bonus });
  const d = await res.json().catch(() => ({}));
  busy = false;
  if (res.ok && d.ok) { doneMsg = "@" + scannedUser + " +" + stampQty + " stamp(s) (+" + bonus + " CMX)"; await refreshAll(); }
  else { ui.notify(d.error || "Award failed"); }
}

async function confirmPickup() {
  if (!scannedOrder) return;
  busy = true;
  const res = await api.post("/api/orders", { action: "fulfill_order", order_code: scannedOrder, fulfillment_note: "Counter QR Pickup by @" + (session.pioneer || "staff") });
  const d = await res.json().catch(() => ({}));
  busy = false;
  if (res.ok && d.ok) { doneMsg = "Pickup confirmed: " + scannedOrder; await refreshAll(); }
  else { ui.notify(d.error || "Pickup failed"); }
}

function reset() { stopCam(); step = "IDLE"; scanInput = ""; doneMsg = ""; }
onDestroy(stopCam);
</script>

<div class="panel" style="border-color:var(--amber);background:#fffdf9;">
  <div class="u-row-between u-mb-8">
    <span class="panel-head u-m-0">Counter QR Scanner</span>
    {#if step !== "IDLE" || scanning}<button type="button" onclick={reset} class="u-fs-68 u-text-soft" style="padding:3px 8px; border-radius:6px; border:1px solid var(--line-strong); background:var(--ivory); cursor:pointer;">Reset</button>{/if}
  </div>
  {#if step === "IDLE"}
    {#if scanning}
      <div class="u-mb-8" style="border-radius:10px; overflow:hidden; background:var(--green-deep); border:2px solid var(--amber);">
        <video bind:this={videoEl} playsinline muted class="u-block" style="width:100%; max-height:210px; object-fit:cover;"></video>
        <canvas bind:this={canvasEl} style="display:none;"></canvas>
      </div>
      <button type="button" class="act-btn btn-grey u-mb-8" style="width:100%;" onclick={stopCam}>Stop Camera</button>
    {:else}
      <button type="button" class="cta-gold u-mb-8" onclick={startCam}>Scan QR Code</button>
    {/if}
    <div class="u-flex u-gap-6">
      <input bind:value={scanInput} placeholder="Or paste QR / @username / CMX-..." class="u-m-0 u-fs-78" />
      <button type="button" class="act-btn u-noshrink" onclick={() => parseRaw(scanInput)}>Load</button>
    </div>
  {:else if doneMsg}
    <div class="u-center u-green" style="padding:12px; border-radius:10px; background:var(--green-tint); border:1px solid #059669;">
      <strong>Success</strong>
      <div class="u-fs-78" style="margin:4px 0 8px;">{doneMsg}</div>
      <button type="button" class="act-btn" style="width:100%;" onclick={reset}>Back</button>
    </div>
  {:else if step === "PIONEER"}
    <div class="ivory-card">
      <div class="u-fs-70 u-muted">AWARD STAMPS</div>
      <div class="u-heavy u-green" style="font-size:0.94rem; margin:2px 0 8px;">@{scannedUser} ({scannedTier})</div>
      <div class="u-row-between u-mb-8">
        <span class="u-fs-75">Stamps (+{(stampQty * 0.25).toFixed(2)} CMX)</span>
        <div class="u-flex u-items-center u-gap-10">
          <button type="button" class="act-btn u-ink" style="padding:4px 11px; background:var(--line);" onclick={() => (stampQty = Math.max(1, stampQty - 1))}>-</button>
          <strong>{stampQty}</strong>
          <button type="button" class="act-btn" style="padding:4px 11px;" onclick={() => (stampQty = Math.min(4, stampQty + 1))}>+</button>
        </div>
      </div>
      <div class="u-grid-2 u-gap-8">
        <button type="button" class="cta-gold" disabled={busy} onclick={awardStamps}>{busy ? "Saving..." : "Award"}</button>
        <button type="button" class="act-btn btn-grey" onclick={reset}>Cancel</button>
      </div>
    </div>
  {:else if step === "ORDER"}
    <div class="ivory-card">
      <div class="u-fs-70 u-muted">ORDER PICKUP</div>
      <div class="u-heavy u-green" style="font-size:0.94rem; margin:2px 0 8px;">{scannedOrder}{#if scannedUser} (@{scannedUser}){/if}</div>
      <div class="u-grid-2 u-gap-8">
        <button type="button" class="cta-gold" disabled={busy} onclick={confirmPickup}>{busy ? "Saving..." : "Confirm Pickup"}</button>
        <button type="button" class="act-btn btn-grey" onclick={reset}>Cancel</button>
      </div>
    </div>
  {/if}
</div>
