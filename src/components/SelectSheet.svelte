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
  <div
    role="button"
    tabindex="-1"
    onclick={() => (open = false)}
    onkeydown={(e) => e.key === "Escape" && (open = false)}
    style="position:fixed;inset:0;z-index:9999;background:rgba(28,25,23,0.48);display:flex;align-items:flex-end;justify-content:center;padding:12px;"
  >
    <div
      role="dialog"
      tabindex="-1"
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => e.stopPropagation()}
      style="width:100%;max-width:440px;background:#faf6ee;border:1px solid #d6cbb5;border-radius:16px;padding:14px;box-shadow:0 16px 40px rgba(0,0,0,0.22);max-height:70vh;overflow-y:auto;"
    >
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <span style="font-weight:700;font-size:0.82rem;color:#1c1917;">{title}</span>
        <button type="button" onclick={() => (open = false)} style="background:none;border:none;color:#78716c;font-size:0.82rem;font-weight:700;cursor:pointer;">✕</button>
      </div>
      <div style="display:grid;gap:6px;">
        {#each options as opt (opt.value)}
          <button
            type="button"
            onclick={() => pick(opt.value)}
            style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border-radius:10px;border:1px solid {String(opt.value) === String(value) ? "#065f46" : "#e7decb"};background:{String(opt.value) === String(value) ? "#ecfdf5" : "#fffdf9"};text-align:left;cursor:pointer;"
          >
            <div>
              <div style="font-size:0.8rem;font-weight:700;color:#1c1917;">{opt.label}</div>
              {#if opt.sub}
                <div style="font-size:0.68rem;color:#78716c;">{opt.sub}</div>
              {/if}
            </div>
            {#if String(opt.value) === String(value)}
              <span style="color:#065f46;font-weight:800;font-size:0.85rem;">✓</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>
  </div>
{/if}
