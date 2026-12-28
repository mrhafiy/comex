<script lang="ts">
  export interface SelectOption { value: string | number; label: string; sub?: string; }
  let {
    value = $bindable(),
    options = [],
    title = "Select Option",
    style = "",
    onchange
  }: {
    value: string | number;
    options: SelectOption[];
    title?: string;
    style?: string;
    onchange?: (val: any) => void;
  } = $props();

  let open = $state(false);
  const currentLabel = $derived(
    options.find((o) => String(o.value) === String(value))?.label || String(value || "Select...")
  );
  function pick(val: string | number) {
    value = val;
    open = false;
    onchange?.(val);
  }
</script>

<button
  type="button"
  onclick={() => (open = true)}
  style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:9px 11px;border-radius:9px;border:1px solid #d6cbb5;background:#fffdf9;color:#1c1917;font-size:0.78rem;font-weight:600;text-align:left;cursor:pointer;{style}"
>
  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{currentLabel}</span>
  <span style="color:#92400e;font-size:0.7rem;flex-shrink:0;">▾</span>
</button>

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div
    class="modal-backdrop"
    role="presentation"
    onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) open = false; }}
  >
    <div class="modal-sheet" style="max-height:78vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <div class="panel-head" style="margin-bottom:0;">{title}</div>
        <button type="button" class="act-btn" style="background:#e7dec8;color:#44403c;" onclick={() => (open = false)}>Close</button>
      </div>
      <div style="display:grid;gap:8px;">
        {#each options as opt (opt.value)}
          <button
            type="button"
            onclick={() => pick(opt.value)}
            style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-radius:10px;border:1px solid {String(opt.value) === String(value) ? "#065f46" : "#d6cbb5"};background:{String(opt.value) === String(value) ? "#ecfdf5" : "#fffdf9"};text-align:left;cursor:pointer;"
          >
            <div>
              <div style="font-size:0.84rem;font-weight:700;color:#1c1917;">{opt.label}</div>
              {#if opt.sub}
                <div style="font-size:0.72rem;color:#78716c;margin-top:2px;">{opt.sub}</div>
              {/if}
            </div>
            {#if String(opt.value) === String(value)}
              <span style="color:#065f46;font-weight:800;font-size:0.9rem;">✓</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>
  </div>
{/if}
