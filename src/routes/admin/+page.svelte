<script lang="ts">
  import { session } from "../../stores/session.svelte";
</script>

{#if session.isAdmin}
  {#await import("../../components/AdminTab.svelte")}
    <div style="padding: 24px 0; text-align: center; color: var(--muted); font-size: 0.82rem;">Loading...</div>
  {:then { default: AdminTab }}
    <AdminTab />
  {:catch}
    <div class="panel">
      <p class="note">Something went wrong. Please try again.</p>
    </div>
  {/await}
{:else}
  <div class="panel">
    <div class="panel-head">Team Area</div>
    {#if session.pioneer}
      <p class="note">This page is for the shop team.</p>
      <a class="cta-gold" href="/buy" style="display:block;text-align:center;text-decoration:none;">Buy Gold</a>
    {:else}
      <p class="note">Sign in to continue.</p>
      <button type="button" class="cta-gold" onclick={() => session.handleLogin()}>Sign In</button>
    {/if}
  </div>
{/if}
