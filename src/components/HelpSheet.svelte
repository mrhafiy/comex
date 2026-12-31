<script lang="ts">
  import { ui } from "../stores/ui.svelte";
  import { market } from "../stores/market.svelte";
  import { RULES } from "../lib/money";

  const sellBelow = Math.round((1 - RULES.buybackRate) * 100);
  const memberFee = Math.round(RULES.p2pFeeRate * 100);
  const gramInPi = $derived(market.fmtPi(market.unitUsd * 100));
  const SIZES = [
    { size: "small", label: "A-", name: "Smaller text" },
    { size: "normal", label: "A", name: "Normal text" },
    { size: "large", label: "A+", name: "Larger text" }
  ] as const;

  function replay() {
    ui.helpOpen = false;
    ui.guideOpen = true;
  }
</script>

{#if ui.helpOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) ui.helpOpen = false; }}>
    <div class="modal-sheet help-sheet" role="dialog" aria-modal="true" aria-label="Help">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div class="panel-head" style="margin-bottom:0;">Help</div>
        <button type="button" class="act-btn" style="background:#e7dec8;color:#44403c;" onclick={() => (ui.helpOpen = false)}>Close</button>
      </div>

      <details>
        <summary>What are the fees?</summary>
        <p>You buy at today's gold price and sell back {sellBelow}% below it.</p>
        <p>Selling to a member costs {memberFee}% of the gold, and nothing for Genesis holders.</p>
        <p>Shop pieces add workmanship, shown before you pay.</p>
      </details>
      <details>
        <summary>What does the Genesis pass give me?</summary>
        <p>10% off workmanship on COMEX pieces, double reward points and votes, and pieces made for holders.</p>
        <p>Selling your gold to a member has no COMEX fee.</p>
      </details>
      <details>
        <summary>How do monthly plans work?</summary>
        <p>You approve the plan in your Pi Wallet, and each payment adds gold worth what you paid.</p>
        <p>Stop anytime; your plan stays until the date shown.</p>
      </details>
      <details>
        <summary>How do I buy gold?</summary>
        <p>Pick an amount on Buy, confirm in Pi, and it shows in your Vault.</p>
        {#if market.piUsdRate}<p>1g is about {gramInPi} today. Gold prices go up and down.</p>{/if}
      </details>
      <details>
        <summary>How do I sell back?</summary>
        <p>Choose Sell Back, send your gold to the COMEX vault and add the reference.</p>
        <p>We check it, then send your payout.</p>
      </details>
      <details>
        <summary>How do I get real gold?</summary>
        <p>In Shop, pick a piece and choose Redeem CMXGOLD.</p>
        <p>Pay the workmanship, then collect it for free or pick a courier and see the delivery fee.</p>
      </details>
      <details>
        <summary>What if something goes wrong?</summary>
        <p>Your order number is in your Vault.</p>
        <p>On a member offer, tap Get Help and our team checks the payment.</p>
        <p><a href="/contact.html">Contact us</a> with your order number.</p>
      </details>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:14px 0 12px;">
        <span style="font-size:0.76rem;font-weight:600;">Text size</span>
        <div style="display:flex;gap:6px;">
          {#each SIZES as s (s.size)}
            <button type="button" class="seg-btn {ui.textSize === s.size ? 'active' : ''}" style="padding:6px 12px;" aria-label={s.name} aria-pressed={ui.textSize === s.size} onclick={() => ui.setTextSize(s.size)}>{s.label}</button>
          {/each}
        </div>
      </div>
      <button type="button" class="act-btn" onclick={replay}>Show Guide</button>

      <div style="display:flex;gap:16px;margin-top:14px;font-size:0.74rem;">
        <a href="/contact.html">Contact Us</a>
        <a href="/terms.html">Terms</a>
        <a href="/privacy.html">Privacy</a>
        <a href="/risk.html">Risks</a>
      </div>
      <div style="margin-top:12px;font-size:0.66rem;color:#78716c;">
        Version {__APP_VERSION__} · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>
      </div>
    </div>
  </div>
{/if}
