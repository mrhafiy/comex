<script lang="ts">
  import { ui } from "../stores/ui.svelte";
  import { session } from "../stores/session.svelte";
  import { shop } from "../stores/shop.svelte";

  interface Props {
    mode?: "owner" | "banner";
    title?: string;
    subtitle?: string;
  }

  let {
    mode = "banner",
    title = "COMEX Vault Pop-Up Drop",
    subtitle = "Limited-time direct vault wafers & 916 house pieces"
  }: Props = $props();

  let infoModal = $state(false);
</script>

{#if mode === "owner"}
  {#if session.isOwner}
    <div class="panel" style="padding:12px 14px; border:1px solid var(--amber);">
      <div class="u-row-between u-gap-8">
        <div>
          <div class="item-title u-green">{title} (Event)</div>
          <div class="u-fs-72 u-text-soft">
            {ui.comexPopUpEvent ? "Live in Shop alongside verified vendors" : "Off — only verified vendors sell physical items"}
          </div>
        </div>
        <button
          type="button"
          class="act-btn"
          style="background:{ui.comexPopUpEvent ? 'var(--green-soft)' : 'var(--line)'}; color:{ui.comexPopUpEvent ? 'var(--gold-tint)' : 'var(--ink)'}; white-space:nowrap;"
          onclick={() => ui.togglePopUpEvent()}
        >
          {ui.comexPopUpEvent ? "LIVE • Turn Off" : "Launch Event"}
        </button>
      </div>
    </div>
  {/if}
{:else if ui.comexPopUpEvent}
  <button
    type="button"
    onclick={() => (infoModal = true)}
    class="u-row-between u-mb-10 u-fs-75 u-bold u-gold-tint" style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--amber); background:linear-gradient(135deg,var(--green-soft),var(--green-deep)); cursor:pointer; text-align:left;"
  >
    <span>
      LIMITED EVENT: {title}
      <span class="u-block u-fs-66 u-gold-soft" style="font-weight:400;">{subtitle}</span>
    </span>
    <span class="u-fs-65 u-ink" style="padding:3px 7px; border-radius:6px; background:var(--amber);">LIVE</span>
  </button>

  {#if infoModal}
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) infoModal = false; }}>
      <div class="modal-sheet">
        <div class="u-row-between u-mb-10">
          <div class="panel-head u-mb-0">{title}</div>
          <button type="button" class="act-btn btn-quiet" onclick={() => (infoModal = false)}>Close</button>
        </div>
        <div class="u-mb-12 u-fs-80 u-ink-soft" style="line-height:1.45;">
          {subtitle}. Direct COMEX Vault pieces are unlocked in the Boutique below while this Pop-Up Event is active.
        </div>
        <button type="button" class="cta-gold" onclick={() => { shop.selectedAutoSaveVendor = ""; infoModal = false; }}>
          Browse Pop-Up Drop Items
        </button>
      </div>
    </div>
  {/if}
{/if}
