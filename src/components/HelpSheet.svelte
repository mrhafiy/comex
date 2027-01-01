<script lang="ts">
  import { ui } from "../stores/ui.svelte";
  import { market } from "../stores/market.svelte";
  import { session } from "../stores/session.svelte";
  import { helpForScreen, helpTopics } from "../lib/help";

  const gramInPi = $derived(market.fmtPi(market.unitUsd * 100));
  const topics = $derived(helpTopics(session.isAdmin));
  // Opens on the screen being looked at, unless a link or a tap picked another guide.
  const wanted = $derived(ui.helpTopic ?? helpForScreen(ui.tab));
  const guide = $derived(topics.find((t) => t.id === wanted) ?? topics[0]);
  const SIZES = [
    { size: "small", label: "A-", name: "Smaller text" },
    { size: "normal", label: "A", name: "Normal text" },
    { size: "large", label: "A+", name: "Larger text" }
  ] as const;

  function replay() {
    ui.closeHelp();
    ui.guideOpen = true;
  }
</script>

{#if ui.helpOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) ui.closeHelp(); }}>
    <div class="modal-sheet help-sheet" role="dialog" aria-modal="true" aria-label="Help">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div class="panel-head" style="margin-bottom:0;">Help</div>
        <button type="button" class="act-btn" style="background:#e7dec8;color:#44403c;" onclick={() => ui.closeHelp()}>Close</button>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
        {#each topics as t (t.id)}
          <button type="button" class="seg-btn {guide.id === t.id ? 'active' : ''}" style="padding:6px 12px;min-height:36px;" aria-pressed={guide.id === t.id} onclick={() => (ui.helpTopic = t.id)}>{t.label}</button>
        {/each}
      </div>

      {#key guide.id}
        <div style="font-weight:700;font-size:0.95rem;color:#064e3b;margin-bottom:6px;">{guide.title}</div>
        <ol style="margin:0 0 12px;padding-left:1.3rem;font-size:0.82rem;line-height:1.5;">
          {#each guide.steps as step (step)}
            <li>{step}</li>
          {/each}
        </ol>

        {#each guide.faqs as faq (faq.q)}
          <details>
            <summary>{faq.q}</summary>
            {#each faq.a as line (line)}
              <p>{line}</p>
            {/each}
          </details>
        {/each}

        {#if guide.id === "buy" && market.piUsdRate}
          <p style="font-size:0.76rem;color:#57534e;margin:10px 0 0;">1g is about {gramInPi} today. Gold prices go up and down.</p>
        {/if}
      {/key}

      <details>
        <summary>What if something goes wrong?</summary>
        <p>Your order number is in your Vault.</p>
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
