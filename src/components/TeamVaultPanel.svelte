<script lang="ts">
  import { comex } from "../stores/comex.svelte";
  let assignAccountant = $state(false);
  let sharePctInput = $state(5);
  let salaryPiInput = $state(10);
  const netFeeUsd = $derived((comex.orders || []).reduce((acc, o) => acc + Math.max(0.5, Number(o.cmxgold_amount || 0) * 0.02), 0));
</script>

{#if comex.isOwner}
  <div class="panel">
    <div class="panel-head">Vault Restock</div>
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
      <input bind:value={comex.newBarCode} placeholder="BAR003" />
      <input bind:value={comex.newSerial} placeholder="Serial" />
    </div>
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
      <input bind:value={comex.newRefinery} placeholder="Refinery" />
      <input type="number" bind:value={comex.newGrams} placeholder="Grams" />
    </div>
    <button class="cta-gold" onclick={() => comex.handleAddBar()}>Add Bar</button>
  </div>
{/if}

{#if comex.isManager || comex.isAccountant}
  <div class="panel">
    <div class="panel-head">Team & Payroll</div>
    {#if comex.isManager}
      <div style="margin-bottom: 10px; padding: 9px; border-radius: 8px; background: #faf6ee; border: 1px solid #d6cbb5;">
        <input bind:value={comex.newStaffUser} placeholder="Pioneer @username" style="margin-bottom: 8px;" />
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 8px;">
          <button type="button" class="seg-btn {comex.newStaffRole === 'STAFF' ? 'active' : ''}" style="padding: 8px 4px; font-size: 0.72rem;" onclick={() => (comex.newStaffRole = "STAFF")}>STAFF</button>
          {#if comex.isOwner}
            <button type="button" class="seg-btn {comex.newStaffRole === 'MANAGER' ? 'active' : ''}" style="padding: 8px 4px; font-size: 0.72rem;" onclick={() => (comex.newStaffRole = "MANAGER")}>MANAGER</button>
            <button type="button" class="seg-btn {comex.newStaffRole === 'ACCOUNTANT' ? 'active' : ''}" style="padding: 8px 4px; font-size: 0.72rem;" onclick={() => (comex.newStaffRole = "ACCOUNTANT")}>ACCOUNTANT</button>
          {/if}
        </div>
        {#if comex.isOwner}
          {#if comex.newStaffRole === "MANAGER"}
            <label style="display: flex; align-items: center; gap: 6px; font-size: 0.72rem; color: #44403c; margin-bottom: 8px;">
              <input type="checkbox" bind:checked={assignAccountant} style="width: auto; margin: 0;" />
              <span>Accountant / Payroll access</span>
            </label>
          {/if}
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px;">
            <div>
              <div style="font-size: 0.65rem; color: #78716c; margin-bottom: 2px;">Net Margin Share (%)</div>
              <input type="number" min="0" max="50" step="0.5" bind:value={sharePctInput} style="margin: 0;" />
            </div>
            <div>
              <div style="font-size: 0.65rem; color: #78716c; margin-bottom: 2px;">Base Salary (π)</div>
              <input type="number" min="0" step="1" bind:value={salaryPiInput} style="margin: 0;" />
            </div>
          </div>
        {/if}
        <button class="cta-gold" style="margin: 0;" onclick={() => comex.handleAddStaff({ is_accountant: assignAccountant, profit_share_pct: sharePctInput, salary_pi: salaryPiInput })}>Save</button>
      </div>
    {/if}

    {#each comex.staffList as s (s.id)}
      {@const estSharePi = Number(((netFeeUsd / Math.max(0.01, comex.piUsd)) * (Number(s.profit_share_pct || 0) / 100)).toFixed(4))}
      <div class="list-card">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <div>
            <strong>@{s.pi_username}</strong> • <span class="tag-verified">{s.role}</span>
            {#if s.is_accountant && s.role !== "ACCOUNTANT"}
              <span class="tag-verified" style="background: #fef3c7; color: #92400e; margin-left: 4px;">+ACCOUNTANT</span>
            {/if}
          </div>
          {#if comex.isOwner || s.role === "STAFF"}
            <button class="act-btn" style="background: #78716c; padding: 4px 8px; font-size: 0.66rem;" onclick={() => comex.handleRemoveStaff(s.id)}>Remove</button>
          {/if}
        </div>
        <div style="font-size: 0.72rem; color: #44403c; margin-top: 4px;">
          Salary: <strong>{Number(s.salary_pi || 0).toFixed(2)} π</strong> • Margin Share: <strong>{Number(s.profit_share_pct || 0)}%</strong> (~{estSharePi} π) • Paid YTD: <strong>{Number(s.total_paid_pi || 0).toFixed(2)} π</strong>
        </div>
        {#if comex.isOwner || comex.isAccountant}
          <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px;">
            {#if Number(s.salary_pi || 0) > 0}
              <button type="button" class="act-btn" style="padding: 6px 8px; font-size: 0.68rem;" onclick={() => comex.payStaffPi(s.id, Number(s.salary_pi), "SALARY", "Monthly Pi Salary")}>Pay Salary ({Number(s.salary_pi).toFixed(2)} π)</button>
            {/if}
            {#if estSharePi > 0}
              <button type="button" class="act-btn" style="background: #fef3c7; color: #92400e; padding: 6px 8px; font-size: 0.68rem;" onclick={() => comex.payStaffPi(s.id, estSharePi, "PROFIT_SHARE", `${s.profit_share_pct}% Net Margin Share`)}>Pay Share ({estSharePi} π)</button>
            {/if}
            <button type="button" class="act-btn" style="background: #e7dec8; color: #1c1917; padding: 6px 8px; font-size: 0.68rem;" onclick={() => comex.updateCustomerCrm(s.pi_username, { bonus_cmx: 1.0 })}>+1 CMX</button>
          </div>
        {/if}
      </div>
    {/each}
  </div>
{:else}
  <div class="panel" style="font-size: 0.8rem; color: #57534e;">Signed in as <strong>STAFF</strong> (Order Dispatch, Tracking & Product Photos).</div>
{/if}
