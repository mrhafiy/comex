<script lang="ts">
  import { onMount } from "svelte";
  import { session, api } from "../stores/session.svelte";
  import { RULES } from "../lib/money";

  const WENT_WRONG = "Something went wrong. Please try again.";

  let mintPricePi = $state(3.14);
  let busy = $state(false);
  let statusMsg = $state("");
  let statusOk = $state(false);
  let showInfo = $state(false);
  const ownedIds = $derived(session.passes);
  const times = (n: number) => (n === 2 ? "Double" : `${n}×`);
  const perks = [
    "No COMEX fee when you sell gold to a member",
    `${Math.round(RULES.holderFeeDiscount * 100)}% off workmanship on COMEX pieces`,
    "Pieces made for pass holders only",
    `${times(RULES.holderRewardTimes)} reward points`,
    `${times(RULES.holderVoteTimes)} voting power`
  ];

  const padded = (id: number) => String(id).padStart(4, "0");
  const serial = $derived(ownedIds.length ? padded(ownedIds[0]) : "----");

  function validWallet() {
    const w = session.wallet.trim();
    return /^G[A-Z2-7]{55}$/.test(w) ? w : "";
  }

  function say(ok: boolean, message: string) {
    statusOk = ok;
    statusMsg = message;
  }

  onMount(async () => {
    try {
      const r = await api.get("/api/perks");
      if (r.ok) {
        const cfg = await r.json();
        if (typeof cfg.mintPricePi === "number") mintPricePi = cfg.mintPricePi;
      }
    } catch {}
  });

  async function deliver(body: Record<string, unknown>) {
    try {
      const res = await api.post("/api/perks", body);
      const data = await res.json().catch(() => ({ error: WENT_WRONG }));
      if (!res.ok) {
        if (data.pending) session.passPending = true;
        say(false, data.error || WENT_WRONG);
        return;
      }
      const id = Number(data.tokenId);
      if (id && !session.passes.includes(id)) session.passes = [id, ...session.passes];
      session.passPending = false;
      session.loadPerks();
      say(true, id ? "Pass NO. " + padded(id) + " is yours." : "Your pass is ready.");
    } catch {
      session.passPending = true;
      say(false, "Your payment is safe. Tap Finish My Pass to get your pass.");
    } finally {
      busy = false;
    }
  }

  function mintPass() {
    const wallet = validWallet();
    if (!session.pioneer) return say(false, "Sign in with Pi first.");
    if (!wallet) return say(false, "Add your wallet under My Details first.");
    if (!window.Pi) return say(false, "Open inside Pi Browser to pay with Pi.");

    busy = true;
    statusMsg = "";
    window.Pi.createPayment(
      { amount: mintPricePi, memo: "COMEX Genesis 3.14K Wafer Pass", metadata: { type: "GENESIS_314K_MINT", userWallet: wallet } },
      {
        onReadyForServerApproval: async (paymentId: string) => {
          try {
            const r = await api.post("/api/perks", { action: "approve", paymentId });
            if (!r.ok) { busy = false; say(false, (await r.json()).error || WENT_WRONG); }
          } catch {
            busy = false;
            say(false, WENT_WRONG);
          }
        },
        onReadyForServerCompletion: (paymentId: string, txid: string) =>
          deliver({ action: "complete", paymentId, txid, userWallet: wallet }),
        onCancel: () => { busy = false; say(false, "Payment cancelled."); },
        onError: () => { busy = false; say(false, WENT_WRONG); }
      }
    );
  }

  function finishPass() {
    busy = true;
    statusMsg = "";
    deliver({ action: "finish", userWallet: validWallet() });
  }
</script>

<div class="panel u-mt-12 u-gold-tint" style="background:linear-gradient(135deg, var(--green) 0%, var(--green-deep) 100%); border-color:var(--gold);">
  <div class="u-row-between u-mb-10">
    <div>
      <div class="u-fs-68 u-upper u-gold-soft" style="letter-spacing:0.12em;">Genesis 3.14K Wafer Pass</div>
      <div class="u-bold" style="font-size:0.98rem; color:#fff;">NO. {serial} / 3,140</div>
    </div>
    <div class="u-flex u-items-center u-gap-6">
      <span class="tag-verified u-nowrap u-gold-soft" style="background:rgba(251, 191, 36, 0.2); border:1px solid var(--amber);">3,140 EDITION</span>
      <button type="button" onclick={() => (showInfo = !showInfo)} class="u-fs-70 u-bold u-gold-soft" style="width:20px; height:20px; border-radius:999px; border:1px solid var(--amber); background:rgba(251, 191, 36, 0.15); cursor:pointer;">?</button>
    </div>
  </div>
  {#if showInfo}
    <div class="u-mb-10 u-fs-68 u-gold-soft" style="background:rgba(2, 44, 34, 0.85); border:1px solid rgba(217, 119, 6, 0.5); border-radius:6px; padding:6px 8px; line-height:1.4;">
      Your key to member perks. It is not gold or an investment, and perks stay while the pass is in your wallet.
    </div>
  {/if}
  <div class="u-flex u-items-center u-wrap u-gap-12">
    <svg viewBox="0 0 240 320" width="108" height="144" shape-rendering="crispEdges" class="u-noshrink" style="border-radius:8px; border:1px solid var(--amber);">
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
    <div class="u-flex u-gap-8" style="flex:1; min-width:190px; flex-direction:column;">
      <div class="u-fs-76 u-semibold u-gold-soft">
        {ownedIds.length ? "Your member perks" : "Unlock member perks"}
        {#if ownedIds.length > 0}
          <span class="u-fs-65" style="margin-left:6px; background:rgba(16,185,129,0.25); color:#a7f3d0; padding:2px 6px; border-radius:4px;">YOURS ({ownedIds.map((id) => "#" + padded(id)).join(", ")})</span>
        {/if}
      </div>
      <ul class="u-m-0 u-fs-70 u-gold-tint" style="padding-left:16px; line-height:1.5;">
        {#each perks as perk}<li>{perk}</li>{/each}
      </ul>
      {#if session.passPending}
        <div class="u-fs-70 u-gold-soft">You've paid for a pass that isn't ready yet.</div>
        <button type="button" onclick={finishPass} disabled={busy} class="gold-wide-btn">{busy ? "Loading..." : "Finish My Pass"}</button>
      {:else}
        <div class="u-fs-70 u-gold-soft">{mintPricePi.toLocaleString()} π, paid once</div>
        <button type="button" onclick={mintPass} disabled={busy} class="gold-wide-btn">{busy ? "Loading..." : "Get Pass"}</button>
      {/if}
      {#if statusMsg}
        <div style="font-size: 0.72rem; padding: 6px 8px; border-radius: 6px; background: {statusOk ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)'}; color: {statusOk ? '#a7f3d0' : '#fecaca'}; border: 1px solid {statusOk ? '#10b981' : '#ef4444'};">{statusMsg}</div>
      {/if}
    </div>
  </div>
</div>
