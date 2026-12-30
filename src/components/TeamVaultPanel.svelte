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
  <div class="list-card" style="margin-bottom:10px;background:#faf6ee;">
    <div style="font-weight:700;font-size:0.8rem;color:#1c1917;margin-bottom:6px;">Appoint Team Member</div>
    <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:6px;margin-bottom:6px;">
      <input bind:value={team.newStaffUser} placeholder="Pi Username (e.g. pioneer123)" style="font-size:0.76rem;" />
      <SelectSheet title="Select Team Role" bind:value={team.newStaffRole} style="padding:7px 9px;font-size:0.76rem;" options={isOwner ? [{ value: "STAFF", label: "Staff" }, { value: "MANAGER", label: "Manager" }, { value: "ACCOUNTANT", label: "Accountant" }] : [{ value: "STAFF", label: "Staff" }]} />
    </div>
    {#if isOwner}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
        <input type="number" min="0" step="0.1" bind:value={salaryPi} placeholder="Monthly Pi (π)" style="font-size:0.74rem;" />
        <input type="number" min="0" max="100" step="0.5" bind:value={sharePct} placeholder="Share %" style="font-size:0.74rem;" />
      </div>
    {/if}
    <button type="button" class="cta-gold" onclick={saveMember}>Save Team Role</button>
  </div>
{/if}

<div style="font-weight:700;font-size:0.78rem;color:#1c1917;margin-bottom:6px;">Active Team ({team.staffList.length})</div>
{#if team.staffList.length === 0}
  <div class="list-card" style="font-size:0.74rem;color:#57534e;margin-bottom:10px;">No staff or managers assigned yet.</div>
{:else}
  {#each team.staffList as m (m.id)}
    <div class="list-card" style="margin-bottom:8px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <div>
          <strong>@{m.pi_username}</strong>
          <span style="margin-left:5px;font-size:0.62rem;font-weight:700;padding:2px 6px;border-radius:5px;background:#fef3c7;color:#92400e;">{ROLE_NAMES[m.role] || "Team"}</span>
          {#if Number(m.salary_pi || 0) > 0 || Number(m.profit_share_pct || 0) > 0}
            <div style="font-size:0.66rem;color:#78716c;margin-top:2px;">{Number(m.salary_pi || 0)} π/mo • {Number(m.profit_share_pct || 0)}% share • Paid: {Number(m.total_paid_pi || 0).toFixed(2)} π</div>
          {/if}
        </div>
        {#if isOwner || (canManage && m.role === "STAFF")}
          <button type="button" onclick={() => { if (confirm(`Remove @${m.pi_username} from the team?`)) team.handleRemoveStaff(m.id); }} style="background:#fee2e2;color:#991b1b;border:none;border-radius:6px;padding:4px 7px;font-size:0.66rem;font-weight:700;cursor:pointer;">Remove</button>
        {/if}
      </div>
      {#if canPay}
        <div style="font-size:0.66rem;color:#78716c;margin-top:7px;">Send the Pi from your wallet first, then record it here.</div>
        <div style="display:grid;grid-template-columns:0.9fr 1fr 1.1fr auto;gap:4px;margin-top:7px;">
          <input type="number" min="0.01" step="0.1" placeholder="π Amt" value={payAmt[m.id] ?? ""} oninput={(e) => (payAmt[m.id] = Number((e.currentTarget as HTMLInputElement).value))} style="font-size:0.72rem;padding:5px;" />
          <SelectSheet title="Payout Type" value={payType[m.id] || "SALARY"} style="padding:5px 7px;font-size:0.7rem;" options={[{ value: "SALARY", label: "Salary" }, { value: "PROFIT_SHARE", label: "Profit share" }]} onchange={(v) => (payType[m.id] = v)} />
          <input placeholder="Note" value={payNote[m.id] ?? ""} oninput={(e) => (payNote[m.id] = (e.currentTarget as HTMLInputElement).value)} style="font-size:0.72rem;padding:5px;" />
          <button type="button" onclick={() => team.payStaffPi(m.id, payAmt[m.id] || 0, payType[m.id] || "SALARY", payNote[m.id] || "")} style="background:#065f46;color:#fef3c7;border:none;border-radius:6px;padding:5px 8px;font-size:0.68rem;font-weight:700;cursor:pointer;">Record</button>
        </div>
      {/if}
    </div>
  {/each}
{/if}

{#if isOwner}
  <div class="list-card" style="margin-top:10px;background:#faf6ee;">
    <div style="font-weight:700;font-size:0.78rem;color:#1c1917;margin-bottom:6px;">Register Genesis Vault Bar</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
      <input bind:value={market.newBarCode} placeholder="Bar Code (BAR003)" style="font-size:0.74rem;" />
      <input bind:value={market.newSerial} placeholder="Serial (LBMA-9999)" style="font-size:0.74rem;" />
    </div>
    <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:6px;margin-bottom:6px;">
      <input bind:value={market.newRefinery} placeholder="Refinery (e.g. PAMP Suisse)" style="font-size:0.74rem;" />
      <input type="number" min="1" step="1" bind:value={market.newGrams} placeholder="Grams" style="font-size:0.74rem;" />
    </div>
    <button type="button" class="cta-gold" onclick={() => market.handleAddBar()}>Add Bullion Bar</button>
  </div>
{/if}
