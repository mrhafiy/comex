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
    <div class="panel" style="padding:12px 14px; border:1px solid #d97706;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div>
          <div style="font-weight:700; font-size:0.86rem; color:#064e3b;">{title} (Event)</div>
          <div style="font-size:0.72rem; color:#57534e;">
            {ui.comexPopUpEvent ? "Live in Shop alongside verified vendors" : "Off — only verified vendors sell physical items"}
          </div>
        </div>
        <button
          type="button"
          class="act-btn"
          style="background:{ui.comexPopUpEvent ? '#065f46' : '#e7dec8'}; color:{ui.comexPopUpEvent ? '#fef3c7' : '#1c1917'}; white-space:nowrap;"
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
    style="width:100%; margin-bottom:10px; padding:10px 12px; border-radius:10px; border:1px solid #d97706; background:linear-gradient(135deg,#065f46,#022c22); color:#fef3c7; font-size:0.75rem; font-weight:700; display:flex; justify-content:space-between; align-items:center; cursor:pointer; text-align:left;"
  >
    <span>
      LIMITED EVENT: {title}
      <span style="display:block; font-size:0.66rem; font-weight:400; color:#fde68a;">{subtitle}</span>
    </span>
    <span style="font-size:0.65rem; padding:3px 7px; border-radius:6px; background:#d97706; color:#1c1917;">LIVE</span>
  </button>

  {#if infoModal}
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) infoModal = false; }}>
      <div class="modal-sheet">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <div class="panel-head" style="margin-bottom:0;">{title}</div>
          <button type="button" class="act-btn" style="background:#e7dec8; color:#44403c;" onclick={() => (infoModal = false)}>Close</button>
        </div>
        <div style="font-size:0.8rem; color:#44403c; line-height:1.45; margin-bottom:12px;">
          {subtitle}. Direct COMEX Vault pieces are unlocked in the Boutique below while this Pop-Up Event is active.
        </div>
        <button type="button" class="cta-gold" onclick={() => { shop.selectedAutoSaveVendor = ""; infoModal = false; }}>
          Browse Pop-Up Drop Items
        </button>
      </div>
    </div>
  {/if}
{/if}
