<script lang="ts">
  import { ui } from "../stores/ui.svelte";

  const STEPS = [
    { title: "Save in real gold", text: "Start from 0.01g and watch your savings grow." },
    { title: "Shop gold pieces", text: "Pay with Pi, then collect at the store or have it delivered." },
    { title: "Trade with members", text: "Sell your gold to other members for Pi, released once they have paid." },
    { title: "Your vault", text: "See your orders and savings in one place." }
  ];
  let step = $state(0);
  const last = $derived(step === STEPS.length - 1);

  function close() {
    ui.closeGuide();
    step = 0;
  }
</script>

{#if ui.guideOpen}
  <div class="modal-backdrop">
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-label="Welcome guide">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div style="display:flex;gap:5px;">
          {#each STEPS as s, i (s.title)}
            <span style="width:{i === step ? '18px' : '6px'};height:6px;border-radius:3px;background:{i === step ? '#065f46' : '#d6cbb5'};"></span>
          {/each}
        </div>
        <button type="button" class="link-btn" onclick={close}>Skip</button>
      </div>
      <div class="panel-head" style="margin-bottom:6px;">{STEPS[step].title}</div>
      <p style="font-size:0.85rem;color:#57534e;margin:0 0 18px;line-height:1.5;">{STEPS[step].text}</p>
      <div style="display:flex;gap:8px;">
        {#if step > 0}
          <button type="button" class="act-btn" style="background:#e7dec8;color:#1c1917;" onclick={() => (step -= 1)}>Back</button>
        {/if}
        <button type="button" class="cta-gold" style="flex:1;" onclick={() => (last ? close() : (step += 1))}>{last ? "Done" : "Next"}</button>
      </div>
    </div>
  </div>
{/if}
