import type { StaffMember, StaffPayout, PioneerProfile, ActivityRow } from "../types/comex";
import { ui } from "./ui.svelte";
import { session, api } from "./session.svelte";

class TeamStore {
  constructor() {
    session.afterSignIn.push(() => this.loadStaff());
  }
  staffList = $state<StaffMember[]>([]);
  payoutsList = $state<StaffPayout[]>([]);
  isAccountant = $state(false);
  genesisMintedCount = $state(0);
  customers = $state<PioneerProfile[]>([]);
  newStaffUser = $state("");
  newStaffRole = $state<"MANAGER" | "ACCOUNTANT" | "STAFF">("STAFF");

  /** Null until the owner asks to see it. */
  activity = $state<ActivityRow[] | null>(null);
  activityState = $state<"" | "loading" | "failed">("");

  async loadActivity() {
    this.activityState = "loading";
    try {
      const r = await api.get("/api/staff?view=log");
      if (!r.ok) throw new Error("log");
      this.activity = (await r.json()).log || [];
      this.activityState = "";
    } catch {
      this.activityState = "failed";
    }
  }
  async loadCustomers() {
    if (!session.pioneer) return;
    const r = await api.get("/api/customers");
    if (r.ok) {
      const d = await r.json();
      this.customers = d.customers || [];
      if (typeof d.genesisMintedCount === "number") {
        this.genesisMintedCount = d.genesisMintedCount;
      }
    }
  }
  async updateCustomerCrm(pi_username: string, patch: Record<string, unknown>) {
    const r = await api.post("/api/customers", { pi_username, ...patch });
    if (r.ok) {
      await this.loadCustomers();
      ui.notify(`CRM updated for @${pi_username}`);
    }
  }
  async loadStaff() {
    if (!session.pioneer) return;
    const r = await api.get("/api/staff");
    if (r.ok) {
      const d = await r.json();
      if (d.role) session.userRole = d.role;
      this.staffList = d.staff || [];
      this.payoutsList = d.payouts || [];
      this.isAccountant = Boolean(d.isAccountant);
    }
  }
  async handleAddStaff(opts?: Record<string, unknown>) {
    if (!this.newStaffUser.trim()) return;
    const r = await api.post("/api/staff", {
      pi_username: this.newStaffUser,
      role: this.newStaffRole,
      ...(opts || {})
    });
    const d = await r.json();
    if (!r.ok) return ui.notify(d.error || "Something went wrong. Please try again.");
    this.newStaffUser = "";
    await this.loadStaff();
    ui.notify("Team member saved.");
  }
  async payStaffPi(
    staff_id: number,
    amount_pi: number,
    payout_type: "SALARY" | "PROFIT_SHARE",
    note = ""
  ) {
    const r = await api.post("/api/staff", {
      action: "PAY_PI",
      staff_id,
      amount_pi,
      payout_type,
      note
    });
    const d = await r.json();
    if (!r.ok) return ui.notify(d.error || "Something went wrong. Please try again.");
    await this.loadStaff();
    ui.notify(`Recorded ${amount_pi} π to @${d.username}. Make sure you sent it from your Pi Wallet.`);
  }
  async handleRemoveStaff(id: number) {
    const r = await api.del("/api/staff", { id });
    if (!r.ok) return ui.notify((await r.json()).error || "Something went wrong. Please try again.");
    await this.loadStaff();
    ui.notify("Removed from the team.");
  }
}
export const team = new TeamStore();
