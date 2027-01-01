<script lang="ts">
  import type { CatalogItem } from "../types/comex";
  let { item }: { item: CatalogItem } = $props();
  let imgFailed = $state(false);
</script>
<div
  class="u-flex u-items-center u-noshrink" style="width:66px; height:66px; border-radius:12px; overflow:hidden; border:1px solid var(--amber); background:linear-gradient(145deg, var(--green) 0%, var(--green-deep) 100%); justify-content:center; box-shadow:inset 0 1px 0 rgba(254, 243, 199, 0.25);"
>
  {#if item.imageUrl && !imgFailed}
    <img
      src={item.imageUrl}
      alt={item.name}
      onerror={() => (imgFailed = true)}
      style="width: 100%; height: 100%; object-fit: cover;"
    />
  {:else}
    <svg width="58" height="58" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="au-{item.id}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fef08a" />
          <stop offset="45%" stop-color="#f59e0b" />
          <stop offset="100%" stop-color="#b45309" />
        </linearGradient>
      </defs>
      {#if item.style === "WAFER" || item.style === "INGOT"}
        <rect x="13" y="8" width="38" height="48" rx="4" stroke="#fde68a" stroke-opacity="0.45" stroke-width="1.2" />
        <rect x="19" y="14" width="26" height="36" rx="3" fill="url(#au-{item.id})" />
        <text x="32" y="30" text-anchor="middle" fill="#451a03" font-size="7" font-weight="800" font-family="sans-serif">999.9</text>
        <text x="32" y="40" text-anchor="middle" fill="#451a03" font-size="7" font-weight="700" font-family="sans-serif">{item.grams}g</text>
      {:else if item.style === "RING"}
        <ellipse cx="32" cy="36" rx="17" ry="13" stroke="url(#au-{item.id})" stroke-width="5.5" />
        <polygon points="32,12 38,20 32,25 26,20" fill="url(#au-{item.id})" />
        <text x="32" y="57" text-anchor="middle" fill="#fde68a" font-size="6.5" font-weight="700" font-family="sans-serif">916 • {item.grams}g</text>
      {:else if item.style === "CHARM"}
        <circle cx="32" cy="14" r="3.5" stroke="url(#au-{item.id})" stroke-width="2" />
        <path d="M32 19 L44 33 L32 49 L20 33 Z" fill="url(#au-{item.id})" />
        <text x="32" y="36" text-anchor="middle" fill="#451a03" font-size="7" font-weight="800" font-family="sans-serif">916</text>
        <text x="32" y="59" text-anchor="middle" fill="#fde68a" font-size="6.5" font-weight="700" font-family="sans-serif">{item.grams}g</text>
      {:else}
        <path d="M12 34 C16 20, 48 20, 52 34 C48 46, 16 46, 12 34 Z" stroke="url(#au-{item.id})" stroke-width="4.5" stroke-dasharray="6 2.5" />
        <rect x="25" y="29" width="14" height="10" rx="2" fill="url(#au-{item.id})" />
        <text x="32" y="36" text-anchor="middle" fill="#451a03" font-size="6.5" font-weight="800" font-family="sans-serif">916</text>
        <text x="32" y="57" text-anchor="middle" fill="#fde68a" font-size="6.5" font-weight="700" font-family="sans-serif">{item.grams}g</text>
      {/if}
    </svg>
  {/if}
</div>
