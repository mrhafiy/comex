<script lang="ts">
  let { text = "", label = "Copy" }: { text: string; label?: string } = $props();
  let copied = $state(false);

  async function doCopy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    copied = true;
    setTimeout(() => (copied = false), 1800);
  }
</script>

<button
  type="button"
  onclick={doCopy}
  title="Copy wallet address"
  style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:7px;border:1px solid {copied ? 'var(--green-soft)' : 'var(--line-strong)'};background:{copied ? 'var(--green-tint)' : '#fffdf9'};color:{copied ? 'var(--green-soft)' : '#78350f'};font-size:0.68rem;font-weight:700;cursor:pointer;vertical-align:middle;margin-left:4px;"
>
  {#if copied}
    <span>✓ Copied</span>
  {:else}
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
    <span>{label}</span>
  {/if}
</button>
