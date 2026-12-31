import type { UserRole, PioneerProfile } from "../types/comex";
import { createApi } from "../lib/api";
import { ui } from "./ui.svelte";

class SessionStore {
  afterSignIn: Array<() => Promise<unknown>> = [];
  piReady = $state(false);
  pioneer = $state("");
  piToken = $state("");
  userRole = $state<UserRole>("USER");
  profile = $state<PioneerProfile | null>(null);
  wallet = $state("");
  custName = $state("");
  custPhone = $state("");
  custAddr = $state("");
  // Genesis pass numbers this person holds.
  passes = $state<number[]>([]);
  passPending = $state(false);
  holder = $derived(this.passes.length > 0);
  trustInfo = $state<Record<string, unknown> | null>(null);
  isOwner = $derived(this.userRole === "OWNER");
  isManager = $derived(this.userRole === "OWNER" || this.userRole === "MANAGER");
  isAdmin = $derived(this.userRole === "OWNER" || this.userRole === "MANAGER" || this.userRole === "ACCOUNTANT" || this.userRole === "STAFF");
  loadSdk() {
    if (window.Pi) {
      window.Pi.init({ version: "2.0", sandbox: false });
      this.piReady = true;
      return;
    }
    const s = document.createElement("script");
    s.src = "https://sdk." + "minepi" + ".com/pi-sdk.js";
    s.onload = () => {
      window.Pi?.init({ version: "2.0", sandbox: false });
      this.piReady = true;
    };
    document.head.appendChild(s);
  }
  handleIncompletePayment = async (p: {
    identifier?: string;
    transaction?: { txid?: string };
  }) => {
    if (!p?.identifier) return;
    await api.post("/api/payment", {
      action: "complete",
      paymentId: p.identifier,
      txid: p.transaction?.txid || ""
    });
  };
  async handleLogin() {
    if (!this.piReady || !window.Pi) {
      return ui.notify("Open inside Pi Browser to sign in.");
    }
    try {
      let auth;
      try {
        auth = await window.Pi.authenticate(
          ["username", "payments", "wallet_address"],
          this.handleIncompletePayment
        );
      } catch {
        auth = await window.Pi.authenticate(
          ["username", "payments"],
          this.handleIncompletePayment
        );
      }
      this.pioneer = auth.user.username;
      this.piToken = auth.accessToken || "";
      if (auth.user.wallet_address) {
        this.wallet = auth.user.wallet_address;
        this.saveMyProfile({ wallet_pubkey: auth.user.wallet_address });
      }
      await Promise.all([this.loadPerks(), ...this.afterSignIn.map((load) => load())]);
    } catch {
      ui.notify("Sign-in cancelled.");
    }
  }
  async loadPerks() {
    if (!this.pioneer) return;
    try {
      const r = await api.get("/api/perks?me=1");
      if (!r.ok) return;
      const d = await r.json();
      this.passes = d.passes || [];
      this.passPending = Boolean(d.pendingPass);
    } catch {}
  }
  async loadMyProfile() {
    if (!this.pioneer) return;
    const r = await api.get("/api/customers?me=1");
    if (r.ok) {
      const d = await r.json();
      if (d.profile) {
        this.profile = d.profile;
        if (!this.wallet && d.profile.wallet_pubkey) this.wallet = d.profile.wallet_pubkey;
        if (!this.custName && d.profile.full_name) this.custName = d.profile.full_name;
        if (!this.custPhone && d.profile.phone) this.custPhone = d.profile.phone;
        if (!this.custAddr && d.profile.shipping_address) this.custAddr = d.profile.shipping_address;
      }
    }
  }
  async saveMyProfile(payload: {
    full_name?: string;
    phone?: string;
    shipping_address?: string;
    wallet_pubkey?: string;
  }) {
    if (!this.pioneer) return false;
    const r = await api.put("/api/customers", payload);
    const d = await r.json();
    if (!r.ok) {
      ui.notify(d.error || "Could not save profile");
      return false;
    }
    if (d.profile) this.profile = d.profile;
    if (payload.wallet_pubkey) this.wallet = payload.wallet_pubkey;
    ui.notify("Your details are saved.");
    return true;
  }
  async checkTrustline() {
    const w = this.wallet.trim();
    if (!w.startsWith("G") || w.length !== 56) {
      return ui.notify("Enter a valid 56-character G... wallet address first.");
    }
    const r = await api.get("/api/trustline?wallet=" + encodeURIComponent(w));
    if (r.status === 0) return ui.notify(r.data.error);
    this.trustInfo = await r.json();
  }
}
export const session = new SessionStore();
export const api = createApi(() => session.piToken);
