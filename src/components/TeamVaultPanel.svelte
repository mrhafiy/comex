<script lang="ts">
  import { session } from "../stores/session.svelte";
  import { market } from "../stores/market.svelte";
  import { team } from "../stores/team.svelte";
  import SelectSheet from "./SelectSheet.svelte";

  // Left empty, a person's saved pay stays as it is.
  let sharePct = $state<number | null>(null);
  let salaryPi = $state<number | null>(null);
  let payAmt = $state<Record<number, number>>({});
  let payType = $state<Record<number, "SALARY" | "PROFIT_SHARE">>({});
  let payNote = $state<Record<number, string>>({});

  const isOwner = $derived(session.userRole === "OWNER");
  const canManage = $derived(isOwner || session.userRole === "MANAGER");
  const canPay = $derived(isOwner || team.isAccountant);

  const ROLE_NAMES: Record<string, string> = { STAFF: "Staff", MANAGER: "Manager", ACCOUNTANT: "Accountant" };

  async function saveMember() {
    await team.handleAddStaff({
      is_accountant: team.newStaffRole === "ACCOUNTANT",
      ...(salaryPi != null ? { salary_pi: salaryPi } : {}),
      ...(sharePct != null ? { profit_share_pct: sharePct } : {})
    });
    salaryPi = null;
    sharePct = null;
  }
</script>

{#if canManage}
  <div class="list-card u-mb-10" style="background:var(--ivory);">
    <div class="u-mb-6 u-fs-80 u-bold u-ink">Appoint Team Member</div>
    <div class="u-grid u-gap-6 u-mb-6" style="grid-template-columns:1.3fr 1fr;">
      <input bind:value={team.newStaffUser} placeholder="Pi Username (e.g. pioneer123)" class="u-fs-76" />
      <SelectSheet title="Select Team Role" bind:value={team.newStaffRole} style="padding:7px 9px;font-size:0.76rem;" options={isOwner ? [{ value: "STAFF", label: "Staff" }, { value: "MANAGER", label: "Manager" }, { value: "ACCOUNTANT", label: "Accountant" }] : [{ value: "STAFF", label: "Staff" }]} />
    </div>
    {#if isOwner}
      <div class="u-grid-2 u-gap-6 u-mb-6">
        <input type="number" min="0" step="0.1" bind:value={salaryPi} placeholder="Monthly Pi (π)" class="u-fs-74" />
        <input type="number" min="0" max="100" step="0.5" bind:value={sharePct} placeholder="Share %" class="u-fs-74" />
      </div>
    {/if}
    <button type="button" class="cta-gold" onclick={saveMember}>Save Team Role</button>
  </div>
{/if}

<div class="u-mb-6 u-fs-78 u-bold u-ink">Active Team ({team.staffList.length})</div>
{#if team.staffList.length === 0}
  <div class="list-card u-mb-10 u-fs-74 u-text-soft">No staff or managers assigned yet.</div>
{:else}
  {#each team.staffList as m (m.id)}
    <div class="list-card u-mb-8">
      <div class="u-row-between u-gap-6">
        <div>
          <strong>@{m.pi_username}</strong>
          <span class="u-bold u-bronze" style="margin-left:5px; font-size:0.62rem; padding:2px 6px; border-radius:5px; background:var(--gold-tint);">{ROLE_NAMES[m.role] || "Team"}</span>
          {#if Number(m.salary_pi || 0) > 0 || Number(m.profit_share_pct || 0) > 0}
            <div class="u-mt-2 u-fs-66 u-muted">{Number(m.salary_pi || 0)} π/mo • {Number(m.profit_share_pct || 0)}% share • Paid: {Number(m.total_paid_pi || 0).toFixed(2)} π</div>
          {/if}
        </div>
        {#if isOwner || (canManage && m.role === "STAFF")}
          <button type="button" onclick={() => { if (confirm(`Remove @${m.pi_username} from the team?`)) team.handleRemoveStaff(m.id); }} class="u-fs-66 u-bold" style="background:#fee2e2; color:var(--danger); border:none; border-radius:6px; padding:4px 7px; cursor:pointer;">Remove</button>
        {/if}
      </div>
      {#if canPay}
        <div class="u-fs-66 u-muted" style="margin-top:7px;">Send the Pi from your wallet first, then record it here.</div>
        <div class="u-grid u-gap-4" style="grid-template-columns:0.9fr 1fr 1.1fr auto; margin-top:7px;">
          <input type="number" min="0.01" step="0.1" placeholder="π Amt" value={payAmt[m.id] ?? ""} oninput={(e) => (payAmt[m.id] = Number((e.currentTarget as HTMLInputElement).value))} class="u-fs-72" style="padding:5px;" />
          <SelectSheet title="Payout Type" value={payType[m.id] || "SALARY"} style="padding:5px 7px;font-size:0.7rem;" options={[{ value: "SALARY", label: "Salary" }, { value: "PROFIT_SHARE", label: "Profit share" }]} onchange={(v) => (payType[m.id] = v)} />
          <input placeholder="Note" value={payNote[m.id] ?? ""} oninput={(e) => (payNote[m.id] = (e.currentTarget as HTMLInputElement).value)} class="u-fs-72" style="padding:5px;" />
          <button type="button" onclick={() => team.payStaffPi(m.id, payAmt[m.id] || 0, payType[m.id] || "SALARY", payNote[m.id] || "")} class="u-fs-68 u-bold u-gold-tint" style="background:var(--green-soft); border:none; border-radius:6px; padding:5px 8px; cursor:pointer;">Record</button>
        </div>
      {/if}
    </div>
  {/each}
{/if}

{#if isOwner}
  <div class="list-card u-mt-10" style="background:var(--ivory);">
    <div class="u-mb-6 u-fs-78 u-bold u-ink">Register Genesis Vault Bar</div>
    <div class="u-grid-2 u-gap-6 u-mb-6">
      <input bind:value={market.newBarCode} placeholder="Bar Code (BAR003)" class="u-fs-74" />
      <input bind:value={market.newSerial} placeholder="Serial (LBMA-9999)" class="u-fs-74" />
    </div>
    <div class="u-grid u-gap-6 u-mb-6" style="grid-template-columns:1.4fr 1fr;">
      <input bind:value={market.newRefinery} placeholder="Refinery (e.g. PAMP Suisse)" class="u-fs-74" />
      <input type="number" min="1" step="1" bind:value={market.newGrams} placeholder="Grams" class="u-fs-74" />
    </div>
    <button type="button" class="cta-gold" onclick={() => market.handleAddBar()}>Add Bullion Bar</button>
  </div>
{/if}
