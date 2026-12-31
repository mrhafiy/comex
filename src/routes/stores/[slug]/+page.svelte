<script lang="ts">
  import { page } from "$app/state";
  import ShopTab from "../../../components/ShopTab.svelte";

  const slug = $derived(page.params.slug);
</script>

<!-- Deep-linkable vendor storefront route; wire slug filtering into shop.svelte.ts next -->
<div class="store-route" data-store-slug={slug}>
  <ShopTab />
</div>
