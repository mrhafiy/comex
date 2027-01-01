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
      <div class="u-row-between u-mb-10">
        <div class="panel-head u-mb-0">Help</div>
        <button type="button" class="act-btn btn-quiet" onclick={() => ui.closeHelp()}>Close</button>
      </div>

      <div class="u-flex u-wrap u-gap-6 u-mb-12">
        {#each topics as t (t.id)}
          <button type="button" class="seg-btn {guide.id === t.id ? 'active' : ''}" style="padding:6px 12px;min-height:36px;" aria-pressed={guide.id === t.id} onclick={() => (ui.helpTopic = t.id)}>{t.label}</button>
        {/each}
      </div>

      {#key guide.id}
        <div class="u-mb-6 u-bold u-green" style="font-size:0.95rem;">{guide.title}</div>
        <ol class="u-fs-82" style="margin:0 0 12px; padding-left:1.3rem; line-height:1.5;">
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
          <p style="font-size:0.76rem;color:var(--text-soft);margin:10px 0 0;">1g is about {gramInPi} today. Gold prices go up and down.</p>
        {/if}
      {/key}

      <details>
        <summary>What if something goes wrong?</summary>
        <p>Your order number is in your Vault.</p>
        <p><a href="/contact.html">Contact us</a> with your order number.</p>
      </details>

      <div class="u-row-between u-gap-8" style="margin:14px 0 12px;">
        <span class="u-fs-76 u-semibold">Text size</span>
        <div class="u-flex u-gap-6">
          {#each SIZES as s (s.size)}
            <button type="button" class="seg-btn {ui.textSize === s.size ? 'active' : ''}" style="padding:6px 12px;" aria-label={s.name} aria-pressed={ui.textSize === s.size} onclick={() => ui.setTextSize(s.size)}>{s.label}</button>
          {/each}
        </div>
      </div>
      <button type="button" class="act-btn" onclick={replay}>Show Guide</button>

      <div class="u-flex u-fs-74" style="gap:16px; margin-top:14px;">
        <a href="/contact.html">Contact Us</a>
        <a href="/terms.html">Terms</a>
        <a href="/privacy.html">Privacy</a>
        <a href="/risk.html">Risks</a>
      </div>
      <div class="u-mt-12 u-fs-66 u-muted">
        Version {__APP_VERSION__} · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>
      </div>
    </div>
  </div>
{/if}
