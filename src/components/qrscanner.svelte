<script lang="ts">
import { onDestroy } from "svelte";
import jsQR from "jsqr";
import { comex } from "../stores/comex.svelte";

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
  } catch { comex.toast = "Camera blocked — paste QR text below."; }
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
  const res = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json", ...comex.authHeaders() }, body: JSON.stringify({ action: "award_stamps", pi_username: scannedUser, stamps: stampQty, bonus_cmx: bonus }) });
  const d = await res.json().catch(() => ({}));
  busy = false;
  if (res.ok && d.ok) { doneMsg = "@" + scannedUser + " +" + stampQty + " stamp(s) (+" + bonus + " CMX)"; await comex.refreshAll(); }
  else { comex.toast = d.error || "Award failed"; }
}

async function confirmPickup() {
  if (!scannedOrder) return;
  busy = true;
  const res = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json", ...comex.authHeaders() }, body: JSON.stringify({ action: "fulfill_order", order_code: scannedOrder, fulfillment_note: "Counter QR Pickup by @" + (comex.pioneer || "staff") }) });
  const d = await res.json().catch(() => ({}));
  busy = false;
  if (res.ok && d.ok) { doneMsg = "Pickup confirmed: " + scannedOrder; await comex.refreshAll(); }
  else { comex.toast = d.error || "Pickup failed"; }
}

function reset() { stopCam(); step = "IDLE"; scanInput = ""; doneMsg = ""; }
onDestroy(stopCam);
</script>

<div class="panel" style="border-color:#d97706;background:#fffdf9;">
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
    <span class="panel-head" style="margin:0;">Counter QR Scanner</span>
    {#if step !== "IDLE" || scanning}<button type="button" onclick={reset} style="font-size:0.68rem;padding:3px 8px;border-radius:6px;border:1px solid #d6cbb5;background:#faf6ee;color:#57534e;cursor:pointer;">Reset</button>{/if}
  </div>
  {#if step === "IDLE"}
    {#if scanning}
      <div style="border-radius:10px;overflow:hidden;background:#022c22;margin-bottom:8px;border:2px solid #d97706;">
        <video bind:this={videoEl} playsinline muted style="width:100%;max-height:210px;object-fit:cover;display:block;"></video>
        <canvas bind:this={canvasEl} style="display:none;"></canvas>
      </div>
      <button type="button" class="act-btn" style="width:100%;background:#78716c;margin-bottom:8px;" onclick={stopCam}>Stop Camera</button>
    {:else}
      <button type="button" class="cta-gold" style="margin-bottom:8px;" onclick={startCam}>Scan QR Code</button>
    {/if}
    <div style="display:flex;gap:6px;">
      <input bind:value={scanInput} placeholder="Or paste QR / @username / CMX-..." style="margin:0;font-size:0.78rem;" />
      <button type="button" class="act-btn" style="flex-shrink:0;" onclick={() => parseRaw(scanInput)}>Load</button>
    </div>
  {:else if doneMsg}
    <div style="text-align:center;padding:12px;border-radius:10px;background:#ecfdf5;border:1px solid #059669;color:#064e3b;">
      <strong>Success</strong>
      <div style="font-size:0.78rem;margin:4px 0 8px;">{doneMsg}</div>
      <button type="button" class="act-btn" style="width:100%;" onclick={reset}>Back</button>
    </div>
  {:else if step === "PIONEER"}
    <div style="padding:10px;border-radius:10px;background:#faf6ee;border:1px solid #d6cbb5;">
      <div style="font-size:0.7rem;color:#78716c;">AWARD STAMPS</div>
      <div style="font-size:0.94rem;font-weight:800;color:#064e3b;margin:2px 0 8px;">@{scannedUser} ({scannedTier})</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:0.75rem;">Stamps (+{(stampQty * 0.25).toFixed(2)} CMX)</span>
        <div style="display:flex;align-items:center;gap:10px;">
          <button type="button" class="act-btn" style="padding:4px 11px;background:#e7dec8;color:#1c1917;" onclick={() => (stampQty = Math.max(1, stampQty - 1))}>-</button>
          <strong>{stampQty}</strong>
          <button type="button" class="act-btn" style="padding:4px 11px;" onclick={() => (stampQty += 1)}>+</button>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button type="button" class="cta-gold" disabled={busy} onclick={awardStamps}>{busy ? "Saving..." : "Award"}</button>
        <button type="button" class="act-btn" style="background:#78716c;" onclick={reset}>Cancel</button>
      </div>
    </div>
  {:else if step === "ORDER"}
    <div style="padding:10px;border-radius:10px;background:#faf6ee;border:1px solid #d6cbb5;">
      <div style="font-size:0.7rem;color:#78716c;">ORDER PICKUP</div>
      <div style="font-size:0.94rem;font-weight:800;color:#064e3b;margin:2px 0 8px;">{scannedOrder}{#if scannedUser} (@{scannedUser}){/if}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button type="button" class="cta-gold" disabled={busy} onclick={confirmPickup}>{busy ? "Saving..." : "Confirm Pickup"}</button>
        <button type="button" class="act-btn" style="background:#78716c;" onclick={reset}>Cancel</button>
      </div>
    </div>
  {/if}
</div>
