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
    style="position:fixed;inset:0;z-index:9999;background:rgba(28,25,23,0.52);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;"
  >
    <div
      role="dialog"
      tabindex="-1"
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => e.stopPropagation()}
      style="width:100%;max-width:440px;background:#fcfaf4;border:1px solid #d6cbb5;border-radius:20px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,0.26);max-height:78vh;overflow-y:auto;"
    >
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
        <span style="font-family:Georgia,'Times New Roman',serif;font-weight:600;font-size:1.15rem;color:#065f46;letter-spacing:-0.01em;">{title}</span>
        <button
          type="button"
          onclick={() => (open = false)}
          style="background:#ebe3cf;border:1px solid #d6cbb5;border-radius:10px;padding:7px 14px;color:#44403c;font-size:0.72rem;font-weight:700;letter-spacing:0.06em;cursor:pointer;flex-shrink:0;"
        >
          CLOSE
        </button>
      </div>
      <div style="display:grid;gap:8px;">
        {#each options as opt (opt.value)}
          <button
            type="button"
            onclick={() => pick(opt.value)}
            style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-radius:12px;border:1px solid {String(opt.value) === String(value) ? "#065f46" : "#e5dcc8"};background:{String(opt.value) === String(value) ? "#ecfdf5" : "#fffdf9"};text-align:left;cursor:pointer;"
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
