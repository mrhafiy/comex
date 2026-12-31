<script lang="ts">
  import { page } from "$app/state";
  import P2PTab from "../../../components/P2PTab.svelte";

  const listingId = $derived(page.params.id);
</script>

<!-- Deep-linkable P2P listing route; wire listing focus/filter into P2PTab next -->
<div class="p2p-route" data-listing-id={listingId}>
  <P2PTab />
</div>
