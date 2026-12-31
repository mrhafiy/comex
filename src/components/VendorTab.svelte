<script lang="ts">
  import SelectSheet from "./SelectSheet.svelte";
  import { onMount, untrack } from "svelte";
  import { subs, everyText, dayText } from "../stores/subs.svelte";
  import { ui } from "../stores/ui.svelte";
  import { session, api } from "../stores/session.svelte";
  import { market } from "../stores/market.svelte";
  import { shop } from "../stores/shop.svelte";
  import { requestPiPayment } from "../stores/pay";
  import { STORE_PLANS } from "../lib/comexCatalog";
  import { pickupLabel, whenText } from "../lib/labels";
  import ShowroomMap from "./ShowroomMap.svelte";

  let subTab = $state<"stores" | "orders" | "seller" | "review">("stores");
  let applyModal = $state(false);
  let myOrders = $state<any[]>([]);
  let savedPins = $state<Record<string, string>>({});
  let disputeCode = $state("");
  let disputeVideo = $state("");
  let disputeNote = $state("");
  let stores = $state<any[]>([]);
  let myStores = $state<any[]>([]);
  let isAdmin = $state(false);
  const EMPTY_QUEUE = { pendingVendors: [], waitingIssuer: [], openDisputes: [], stores: [], owed: [] };
  let adminQueue = $state<{ pendingVendors: any[]; waitingIssuer: any[]; openDisputes: any[]; stores: any[]; owed: any[] }>(EMPTY_QUEUE);
  let storeData = $state<{ my_role: string; orders: any[]; staff: any[] }>({ my_role: "", orders: [], staff: [] });
  let serials = $state<Record<string, string>>({});
  let payRefs = $state<Record<number, string>>({});

  const manages = $derived(["VENDOR_OWNER", "BRANCH_MANAGER", "PLATFORM_ADMIN"].includes(storeData.my_role));
  const owns = $derived(["VENDOR_OWNER", "PLATFORM_ADMIN"].includes(storeData.my_role));

  const STORE_STATE: Record<string, string> = { PENDING: "Being checked", VERIFIED: "Approved", REJECTED: "Not approved", SUSPENDED: "Paused" };
  const STAFF_ROLE: Record<string, string> = { VENDOR_OWNER: "Owner", BRANCH_MANAGER: "Branch Manager", COUNTER_STAFF: "Counter Staff" };
  const STORE_TYPE: Record<string, string> = { GOLDSMITH_916: "Goldsmith / Jeweller", BULLION_999: "Bullion Dealer", POPUP_PARTNER: "Pop-Up Event Vendor" };
  const WEB_LINK = /^https:\/\//i;

  let shopName = $state("");
  let vendorType = $state("GOLDSMITH_916");
  let sellerPlanId = $state<number>(664);
  const SELLER_PLANS = STORE_PLANS;
  let payoutWallet = $state(session.wallet || "");
  let ssmReg = $state("");
  let whatsapp = $state("");
  let branchAddr = $state("");
  let branchLat = $state<number | null>(null);
  let branchLng = $state<number | null>(null);
  let showStoreMap = $state(false);

  let activeVendorId = $state<number>(0);
  let staffUser = $state("");
  let staffRole = $state("COUNTER_STAFF");
  let pinOrderCode = $state("");
  let pinDigits = $state("");
  let prodName = $state("");
  let prodPurity = $state("916 (22K)");
  let prodCategory = $state("JEWELLERY");
  let prodStyle = $state("RING");
  let prodGrams = $state(1.0);
  let prodFee = $state(25);
  let prodSerial = $state("");
  let prodReqNft = $state(false);

  async function loadAll() {
    try {
      const r = await api.get("/api/vendors?mode=directory");
      if (r.ok) {
        const d = await r.json();
        stores = d.vendors || [];
      }
      if (session.pioneer) {
        const g = await api.get("/api/vendors?mode=my_guild");
        if (g.ok) {
          const gd = await g.json();
          myStores = gd.guilds || [];
          isAdmin = Boolean(gd.isAdmin || session.isOwner);
          if (!activeVendorId && myStores.at(0)) activeVendorId = myStores.at(0).id;
        }
        const mo = await api.get("/api/vendors?mode=my_orders");
        if (mo.ok) {
          const md = await mo.json();
          myOrders = md.orders || [];
        }
        try {
          const arr = JSON.parse(localStorage.getItem("cmx_escrow_pins") || "[]");
          const map: Record<string, string> = {};
          for (const x of arr) if (x.order_code && x.handover_pin) map[x.order_code] = x.handover_pin;
          savedPins = map;
        } catch {}
        if (isAdmin || session.isOwner) {
          const aq = await api.get("/api/vendors?mode=admin_queue");
          if (aq.ok) adminQueue = { ...EMPTY_QUEUE, ...(await aq.json()) };
        }
      }
    } catch {}
  }

  async function loadStore(id: number) {
    if (!id || !session.pioneer) return;
    try {
      const r = await api.get("/api/vendors?mode=store&vendor_id=" + id);
      if (r.ok) storeData = await r.json();
    } catch {}
  }

  $effect(() => {
    if (subTab === "seller" && activeVendorId) {
      storeData = { my_role: "", orders: [], staff: [] };
      loadStore(activeVendorId);
    }
  });

  async function newPin(code: string) {
    const d = await postVendor({ action: "new_pin", order_code: code }, "Here's your new PIN.");
    if (!d?.handover_pin) return;
    savedPins = { ...savedPins, [code]: d.handover_pin };
    try {
      const prev = JSON.parse(localStorage.getItem("cmx_escrow_pins") || "[]").filter((x: any) => x.order_code !== code);
      prev.unshift({ order_code: code, handover_pin: d.handover_pin });
      localStorage.setItem("cmx_escrow_pins", JSON.stringify(prev.slice(0, 20)));
    } catch {}
  }

  async function settle(disputeId: number, verdict: string, question: string) {
    if (confirm(question)) await postVendor({ action: "resolve_dispute", dispute_id: disputeId, verdict }, "Dispute settled.");
  }

  async function postVendor(payload: Record<string, unknown>, okMsg: string) {
    if (!session.pioneer) await session.handleLogin();
    if (!session.pioneer) return null;
    const r = await api.post("/api/vendors", payload);
    const d = await r.json();
    if (!r.ok) {
      ui.notify(d.error || "Action failed");
      return null;
    }
    ui.notify(okMsg);
    await loadAll();
    if (subTab === "seller") await loadStore(activeVendorId);
    return d;
  }

  async function submitApplication() {
    const res = await postVendor(
      {
        action: "apply_vendor",
        shop_name: shopName,
        vendor_type: vendorType,
        plan_service_id: sellerPlanId,
        payout_wallet: payoutWallet || session.wallet,
        ssm_reg: ssmReg,
        whatsapp,
        branch_address: branchAddr,
        lat: branchLat,
        lng: branchLng
      },
      "Store application submitted!"
    );
    if (res) {
      shopName = "";
      applyModal = false;
      subTab = "seller";
    }
  }

  const planPrice = (sp: { id: number; pi: number }) => {
    const offer = subs.offer("store", sp.id);
    return offer ? `${offer.pricePi} π ${everyText(offer.periodSec)}` : `${sp.pi} π / 30 days`;
  };
  // The running monthly plan for this store, if any.
  const storePlan = $derived(subs.mine.find((p) => p.kind === "store" && p.vendorId === activeVendorId && (p.autoRenew || p.endsAt * 1000 > Date.now())));
  const paidUntil = $derived(Date.parse((myStores as any[]).find((v) => v.id === activeVendorId)?.plan_until || "") || 0);

  async function choosePlan() {
    const chosen = SELLER_PLANS.find((p) => p.id === sellerPlanId) || SELLER_PLANS[1];
    if (!session.pioneer) await session.handleLogin();
    if (!session.pioneer) return;
    const offer = subs.offer("store", chosen.id);
    if (offer) {
      if (await subs.subscribe(offer, activeVendorId)) await loadAll();
      return;
    }
    try {
      const { paymentId } = await requestPiPayment(
        chosen.pi * (market.piUsdRate || 1),
        `COMEX Store Plan (${chosen.name})`,
        { type: "VENDOR_PLAN", serviceId: chosen.id, vendor_id: activeVendorId }
      );
      await postVendor({ action: "upgrade_plan", vendor_id: activeVendorId, plan_service_id: chosen.id, payment_id: paymentId }, `${chosen.name} plan is on (${chosen.feePct} fee) for 30 days.`);
    } catch (e: any) {
      ui.notify(e?.message || "Payment cancelled.");
    }
  }

  $effect(() => {
    void session.pioneer;
    untrack(() => subs.load());
  });

  $effect(() => {
    if (session.wallet && !payoutWallet) payoutWallet = session.wallet;
    if (session.pioneer) loadAll();
  });
  onMount(() => { loadAll(); });
</script>

<div class="card">
  <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:14px;">
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <div style="font-weight:700; font-size:1rem;">Verified Stores</div>
        <div style="font-size:0.74rem; opacity:0.75;">Official goldsmiths & bullion dealers</div>
      </div>
      <button type="button" class="act-btn" style="padding:7px 12px; font-size:0.74rem; white-space:nowrap;" onclick={() => (applyModal = true)}>
        + Open Store
      </button>
    </div>
    <div class="seg-grid" style="grid-template-columns: repeat({isAdmin || session.isOwner ? 4 : 3}, 1fr); gap:6px; width:100%;">
      <button type="button" class="seg-btn {subTab === 'stores' ? 'active' : ''}" style="padding:8px 6px; font-size:0.74rem;" onclick={() => (subTab = "stores")}>Stores</button>
      <button type="button" class="seg-btn {subTab === 'orders' ? 'active' : ''}" style="padding:8px 6px; font-size:0.74rem;" onclick={() => (subTab = "orders")}>Orders</button>
      <button type="button" class="seg-btn {subTab === 'seller' ? 'active' : ''}" style="padding:8px 6px; font-size:0.74rem;" onclick={() => (subTab = "seller")}>Seller</button>
      {#if isAdmin || session.isOwner}
        <button type="button" class="seg-btn {subTab === 'review' ? 'active' : ''}" style="padding:8px 6px; font-size:0.74rem;" onclick={() => (subTab = "review")}>Admin</button>
      {/if}
    </div>
  </div>

  {#if subTab === "stores"}
    <div style="display:flex; justify-content:flex-end; margin-bottom:8px;">
      <button
        type="button"
        class="act-btn"
        style="padding:5px 10px; font-size:0.72rem;"
        onclick={() => (showStoreMap = !showStoreMap)}
      >
        {showStoreMap ? "Hide Map" : "Show Map"}
      </button>
    </div>
    {#if showStoreMap}
      <div style="margin-bottom:10px;">
        <ShowroomMap {stores} height="220px" />
      </div>
    {/if}
    {#if stores.length === 0}
      <div style="padding:14px; border:1px dashed rgba(255,255,255,0.18); border-radius:10px; font-size:0.82rem;">
        No verified stores listed yet. Tap <b>Open Store</b> to register your shop.
      </div>
    {:else}
      <div style="display:grid; gap:10px;">
        {#each stores as s}
          <div style="padding:12px; border:1px solid rgba(255,255,255,0.14); border-radius:10px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="font-weight:700;">{s.shop_name}</div>
              <span style="font-size:0.68rem; padding:2px 8px; border-radius:99px; background:rgba(217,119,6,0.2); color:#fde68a;">
                {s.vendor_type === "BULLION_999" ? "999 Bullion" : "916 Jewellery"}
              </span>
            </div>
            <div style="font-size:0.75rem; opacity:0.8; margin-top:4px;">
              Seller @{s.owner_pi_username} • Fee {(Number(s.commission_bps || 350) / 100).toFixed(1)}%
            </div>
            {#if s.branches?.length}
              <div style="font-size:0.72rem; opacity:0.7; margin-top:4px;">
                Branch: {s.branches.at(0).branch_name} ({s.branches.at(0).address_label})
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  {:else if subTab === "orders"}
    <div style="display:grid; gap:10px;">
      {#if myOrders.length === 0}
        <div style="padding:14px; border:1px dashed rgba(255,255,255,0.18); border-radius:10px; font-size:0.82rem;">
          No store orders yet.
        </div>
      {:else}
        {#each myOrders as o}
          <div style="padding:12px; border:1px solid rgba(255,255,255,0.14); border-radius:10px; display:grid; gap:6px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="font-weight:700;">{o.item_name}</div>
              <span style="font-size:0.68rem; padding:2px 8px; border-radius:99px; background:rgba(217,119,6,0.2); color:#fde68a;">{pickupLabel(o.escrow_status)}</span>
            </div>
            <div style="font-size:0.75rem; opacity:0.8;">{o.order_code} • {o.vendor_name} • {Number(o.gross_pi).toFixed(4)} π</div>
            <div style="font-size:0.7rem; opacity:0.65;">{whenText(o.created_at)}</div>
            {#if savedPins[o.order_code] && o.escrow_status === "PAID_ESCROW"}
              <div style="padding:8px; border-radius:8px; background:rgba(16,185,129,0.15); font-size:0.8rem; font-weight:700; color:#6ee7b7;">
                Pickup PIN: {savedPins[o.order_code]}
              </div>
            {/if}
            {#if o.escrow_status === "PAID_ESCROW"}
              <button type="button" class="auth-btn" style="padding:5px 10px; font-size:0.72rem;" onclick={() => newPin(o.order_code)}>
                New PIN
              </button>
              <button class="auth-btn" style="padding:5px 10px; font-size:0.72rem;" onclick={() => (disputeCode = o.order_code)}>
                Report Issue
              </button>
            {/if}
          </div>
        {/each}
      {/if}
      {#if disputeCode}
        <div style="padding:12px; border:1px solid rgba(239,68,68,0.4); border-radius:10px; display:grid; gap:8px;">
          <div style="font-weight:700; font-size:0.84rem;">Report Issue ({disputeCode})</div>
          <input class="input" placeholder="Uncut Unboxing Video Link" bind:value={disputeVideo} />
          <input class="input" placeholder="Describe issue (seal/weight)" bind:value={disputeNote} />
          <button
            class="auth-btn"
            onclick={async () => {
              const r = await postVendor({ action: "open_dispute", order_code: disputeCode, unboxing_video_url: disputeVideo, notes: disputeNote }, "Order frozen for review.");
              if (r) { disputeCode = ""; disputeVideo = ""; disputeNote = ""; }
            }}
          >
            Submit Claim
          </button>
        </div>
      {/if}
    </div>

  {:else if subTab === "seller"}
    {#if myStores.length === 0}
      <div style="padding:14px; border:1px dashed rgba(255,255,255,0.18); border-radius:10px; font-size:0.82rem;">
        You don't have an active store yet. Tap <b>Open Store</b> to apply.
      </div>
    {:else}
      <div style="display:grid; gap:12px;">
        <SelectSheet title="Active Store" bind:value={activeVendorId} options={myStores.map((v: any) => ({ value: v.id, label: v.shop_name, sub: STORE_STATE[v.status] || "" }))} />

        <div style="padding:12px; border:1px solid rgba(255,255,255,0.14); border-radius:10px; display:grid; gap:8px;">
          <div style="font-weight:700; font-size:0.86rem;">Store Orders</div>
          {#each storeData.orders as o}
            <div style="padding:8px 0; border-top:1px solid #d6cbb5; font-size:0.76rem; display:grid; gap:3px;">
              <div style="display:flex; justify-content:space-between; gap:8px;">
                <b>{o.item_name}</b>
                <span>{o.fulfillment_mode === "DELIVERY" && o.escrow_status === "PAID_ESCROW" ? "Paid · delivery" : pickupLabel(o.escrow_status)}</span>
              </div>
              <div>{o.order_code} • @{o.buyer_pi_username} • {whenText(o.created_at)}</div>
              <div>
                Your share {Number(o.vendor_net_pi).toFixed(4)} π
                {#if o.escrow_status === "PIN_VERIFIED" || o.escrow_status === "RELEASED"}
                  • <b>{o.paid_out ? "Paid to you" : "Payment due"}</b>
                {/if}
              </div>
              {#if o.escrow_status === "PAID_ESCROW"}
                <button type="button" class="act-btn" style="justify-self:start; padding:4px 10px; font-size:0.7rem;" onclick={() => (pinOrderCode = o.order_code)}>Hand Over</button>
              {/if}
            </div>
          {:else}
            <div style="font-size:0.76rem; opacity:0.75;">No records yet.</div>
          {/each}
        </div>

        {#if manages}
        <div style="padding:12px; border:1px solid rgba(255,255,255,0.14); border-radius:10px; display:grid; gap:8px;">
          <div style="font-weight:700; font-size:0.86rem;">Add Product</div>
          <input class="input" placeholder="Item Name (e.g. 2g 916 Ring)" bind:value={prodName} />
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            <SelectSheet title="Gold Purity" bind:value={prodPurity} options={[{ value: "999 (24K)", label: "999 (24K)" }, { value: "916 (22K)", label: "916 (22K)" }, { value: "750 (18K)", label: "750 (18K)" }]} />
            <SelectSheet title="Category" bind:value={prodCategory} options={[{ value: "JEWELLERY", label: "JEWELLERY" }, { value: "BULLION", label: "BULLION" }]} />
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            <input class="input" type="number" step="0.1" placeholder="Weight (g)" bind:value={prodGrams} />
            <input class="input" type="number" step="1" placeholder="Workmanship (USD)" bind:value={prodFee} />
          </div>
          <input class="input" placeholder="Bar Serial (optional)" bind:value={prodSerial} />
          <label style="font-size:0.76rem; display:flex; align-items:center; gap:6px;">
            <input type="checkbox" bind:checked={prodReqNft} /> Ask COMEX to check it first
          </label>
          <button
            class="auth-btn"
            onclick={async () => {
              const r = await postVendor({
                action: "add_product",
                vendor_id: activeVendorId,
                name: prodName,
                purity: prodPurity,
                category: prodCategory,
                style: prodStyle,
                grams: prodGrams,
                fee: prodFee,
                vault_bar_serial: prodSerial,
                request_nft: prodReqNft
              }, prodReqNft ? "Sent to COMEX for checking." : "Product listed!");
              if (r) { prodName = ""; prodSerial = ""; await shop.loadCatalog(); }
            }}
          >
            List Item
          </button>
        </div>
        {/if}

        <div style="padding:12px; border:1px solid rgba(255,255,255,0.14); border-radius:10px; display:grid; gap:8px;">
          <div style="font-weight:700; font-size:0.86rem;">Verify Pickup PIN</div>
          <input class="input" placeholder="Order Code (e.g. ESC-1A2B3C)" bind:value={pinOrderCode} />
          <input class="input" placeholder="6-Digit Buyer PIN" maxlength="6" bind:value={pinDigits} />
          <button
            class="auth-btn"
            onclick={() => postVendor({ action: "verify_handover_pin", order_code: pinOrderCode, pin: pinDigits }, "Pickup confirmed!")}
          >
            Confirm Handover
          </button>
        </div>

        {#if owns}
        <div style="padding:12px; border:1px solid #d6cbb5; border-radius:10px; display:grid; gap:8px;">
          <div style="font-weight:700; font-size:0.86rem;">Store Plan (Lower Fee)</div>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
            {#each SELLER_PLANS as sp}
              <button
                type="button"
                onclick={() => (sellerPlanId = sp.id)}
                style="padding:8px 6px; border-radius:8px; text-align:center; cursor:pointer; border:1px solid {sellerPlanId === sp.id ? '#d97706' : '#d6cbb5'}; background:{sellerPlanId === sp.id ? '#fef3c7' : '#faf6ee'}; color:#1c1917;"
              >
                <div style="font-weight:700; font-size:0.75rem;">{sp.name}</div>
                <div style="font-size:0.72rem; color:#064e3b; font-weight:700;">{planPrice(sp)}</div>
                <div style="font-size:0.65rem; opacity:0.8;">{sp.feePct} fee</div>
              </button>
            {/each}
          </div>
          {#if storePlan}
            <div style="font-size:0.76rem;">
              {storePlan.pricePi} π plan •
              {#if storePlan.endsAt * 1000 <= Date.now()}Renewal due{:else if storePlan.autoRenew}Renews {dayText(storePlan.endsAt)}{:else}Ends {dayText(storePlan.endsAt)}{/if}
            </div>
            {#if storePlan.autoRenew}
              {#if Date.now() / 1000 - storePlan.createdAt > 4 * storePlan.periodSec}
                <button class="auth-btn" disabled={subs.busy} onclick={() => storePlan && subs.extend(storePlan)}>Extend Plan</button>
              {/if}
              <button class="auth-btn" disabled={subs.busy} onclick={() => storePlan && subs.stop(storePlan)}>{subs.busy ? "Loading..." : "Stop Plan"}</button>
            {:else}
              <button class="auth-btn" disabled={subs.busy} onclick={() => storePlan && subs.resume(storePlan)}>{subs.busy ? "Loading..." : "Turn On"}</button>
            {/if}
          {:else}
            {#if paidUntil > Date.now()}
              <div style="font-size:0.76rem;">Lower fee until {dayText(paidUntil / 1000)}</div>
            {/if}
            <button class="auth-btn" disabled={subs.busy} onclick={choosePlan}>{subs.busy ? "Loading..." : "Choose Plan"}</button>
          {/if}
        </div>

        {/if}

        {#if manages}
        <div style="padding:12px; border:1px solid rgba(255,255,255,0.14); border-radius:10px; display:grid; gap:8px;">
          <div style="font-weight:700; font-size:0.86rem;">Store Team</div>
          {#each storeData.staff as m}
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:0.78rem;">
              <span>@{m.pi_username} • {STAFF_ROLE[m.role] || "Team"}</span>
              {#if owns && m.role !== "VENDOR_OWNER"}
                <button
                  type="button"
                  class="act-btn"
                  style="padding:4px 10px; font-size:0.7rem;"
                  onclick={() => { if (confirm(`Remove @${m.pi_username} from this store?`)) postVendor({ action: "remove_staff", vendor_id: activeVendorId, pi_username: m.pi_username }, "Removed from your store."); }}
                >
                  Remove
                </button>
              {/if}
            </div>
          {/each}
          {#if owns}
            <input class="input" placeholder="Staff Pi Username (@user)" bind:value={staffUser} />
            <SelectSheet title="Store Staff Role" bind:value={staffRole} options={[{ value: "COUNTER_STAFF", label: "Counter Staff" }, { value: "BRANCH_MANAGER", label: "Branch Manager" }]} />
            <button
              class="auth-btn"
              onclick={async () => { if (await postVendor({ action: "invite_staff", vendor_id: activeVendorId, pi_username: staffUser, role: staffRole }, "Staff saved!")) staffUser = ""; }}
            >
              Save Staff
            </button>
          {/if}
        </div>
        {/if}
      </div>
    {/if}
  {:else if subTab === "review" && (isAdmin || session.isOwner)}
    <div style="display:grid; gap:12px;">
      <div style="font-weight:700; font-size:0.86rem;">New Stores ({adminQueue.pendingVendors.length})</div>
      {#each adminQueue.pendingVendors as pv}
        <div style="padding:10px; border:1px solid #d6cbb5; border-radius:8px; display:grid; gap:4px; font-size:0.74rem;">
          <b style="font-size:0.84rem;">{pv.shop_name}</b>
          <div>@{pv.owner_pi_username} • {STORE_TYPE[pv.vendor_type] || "Store"}</div>
          <div>Registration no: {pv.registration_no || "Not given"}</div>
          <div>Contact: {pv.contact || "Not given"}</div>
          <div style="word-break:break-all;">Wallet: {pv.payout_wallet}</div>
          <div style="display:flex; gap:6px;">
            <button class="auth-btn" style="padding:5px 10px; font-size:0.72rem;" onclick={() => postVendor({ action: "approve_vendor", vendor_id: pv.id, status: "VERIFIED" }, "Store approved!")}>Approve</button>
            <button class="act-btn" style="padding:5px 10px; font-size:0.72rem; background:#e7dec8; color:#1c1917;" onclick={() => { if (confirm(`Turn down ${pv.shop_name}?`)) postVendor({ action: "approve_vendor", vendor_id: pv.id, status: "REJECTED" }, "Application turned down."); }}>Reject</button>
          </div>
        </div>
      {/each}

      <div style="font-weight:700; font-size:0.86rem; margin-top:6px;">Pieces to Check ({adminQueue.waitingIssuer.length})</div>
      {#each adminQueue.waitingIssuer as it}
        <div style="padding:10px; border:1px solid #d6cbb5; border-radius:8px; display:grid; gap:6px; font-size:0.74rem;">
          <div><b style="font-size:0.84rem;">{it.name}</b> • {Number(it.grams)}g • {it.purity}</div>
          <input class="input" placeholder={it.vault_bar_serial || "Bar serial (optional)"} bind:value={serials[it.id]} />
          <div style="display:flex; gap:6px;">
            <button class="auth-btn" style="padding:5px 10px; font-size:0.72rem;" onclick={() => postVendor({ action: "set_stock_state", item_id: it.id, stock_state: "IN_STOCK", vault_bar_serial: serials[it.id] || "" }, "Approved and on sale.")}>Approve</button>
            <button class="act-btn" style="padding:5px 10px; font-size:0.72rem; background:#e7dec8; color:#1c1917;" onclick={() => postVendor({ action: "set_stock_state", item_id: it.id, stock_state: "DRAFT" }, "Kept off sale.")}>Reject</button>
          </div>
        </div>
      {/each}

      <div style="font-weight:700; font-size:0.86rem; margin-top:6px;">Disputes ({adminQueue.openDisputes.length})</div>
      {#each adminQueue.openDisputes as od}
        <div style="padding:10px; border:1px solid rgba(239,68,68,0.4); border-radius:8px; font-size:0.76rem; display:grid; gap:4px;">
          <div><b>{od.order_code}</b> • @{od.buyer_pi_username} • {Number(od.gross_pi).toFixed(4)} π</div>
          <div>{od.notes || "No note given."}</div>
          {#if WEB_LINK.test(od.unboxing_video_url || "")}
            <a href={od.unboxing_video_url} target="_blank" rel="noopener noreferrer">Watch video</a>
          {:else if od.unboxing_video_url}
            <div style="word-break:break-all;">{od.unboxing_video_url}</div>
          {/if}
          <div style="display:flex; gap:6px;">
            <button class="auth-btn" style="padding:5px 10px; font-size:0.72rem;" onclick={() => settle(od.id, "RELEASE_VENDOR", `Pay the store for ${od.order_code}?`)}>Pay Store</button>
            <button class="act-btn" style="padding:5px 10px; font-size:0.72rem; background:#e7dec8; color:#1c1917;" onclick={() => settle(od.id, "REFUND_BUYER", `Refund the buyer for ${od.order_code}?`)}>Refund Buyer</button>
          </div>
        </div>
      {/each}

      <div style="font-weight:700; font-size:0.86rem; margin-top:6px;">To Pay ({adminQueue.owed.length})</div>
      {#each adminQueue.owed as ow}
        <div style="padding:10px; border:1px solid #d6cbb5; border-radius:8px; font-size:0.74rem; display:grid; gap:4px;">
          {#if ow.escrow_status === "REFUNDED"}
            <div><b>Refund @{ow.buyer_pi_username}: {Number(ow.gross_pi).toFixed(4)} π</b></div>
          {:else}
            <div><b>{ow.shop_name}: {Number(ow.vendor_net_pi).toFixed(4)} π</b></div>
            <div style="word-break:break-all;">{ow.payout_wallet}</div>
          {/if}
          <div>{ow.order_code} • {ow.item_name}</div>
          <input class="input" placeholder="Payment reference" bind:value={payRefs[ow.id]} />
          <button class="auth-btn" style="padding:5px 10px; font-size:0.72rem;" onclick={() => postVendor({ action: "record_payout", order_id: ow.id, reference: payRefs[ow.id] || "" }, "Payment recorded.")}>Mark Paid</button>
        </div>
      {:else}
        <div style="font-size:0.76rem; opacity:0.75;">No records yet.</div>
      {/each}

      <div style="font-weight:700; font-size:0.86rem; margin-top:6px;">Stores ({adminQueue.stores.length})</div>
      {#each adminQueue.stores as st}
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:0.78rem;">
          <span>{st.shop_name} • {STORE_STATE[st.status] || ""}</span>
          <button
            type="button"
            class="act-btn"
            style="padding:4px 10px; font-size:0.7rem;"
            onclick={() => { const pause = st.status === "VERIFIED"; if (confirm(`${pause ? "Pause" : "Reopen"} ${st.shop_name}?`)) postVendor({ action: "approve_vendor", vendor_id: st.id, status: pause ? "SUSPENDED" : "VERIFIED" }, pause ? "Store paused." : "Store reopened."); }}
          >
            {st.status === "VERIFIED" ? "Pause" : "Reopen"}
          </button>
        </div>
      {/each}
    </div>
  {/if}
</div>

{#if applyModal}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="presentation" onclick={(e) => { if ((e.target as HTMLElement).classList.contains("modal-backdrop")) applyModal = false; }}>
    <div class="modal-sheet">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
        <div class="panel-head" style="margin-bottom:0;">Open Store</div>
        <button type="button" class="act-btn" style="background:#e7dec8; color:#44403c;" onclick={() => (applyModal = false)}>Close</button>
      </div>
      <div style="display:grid; gap:8px;">
        <input class="input" placeholder="Store Name" bind:value={shopName} />
        <SelectSheet title="Business Type" bind:value={vendorType} options={[{ value: "GOLDSMITH_916", label: "Goldsmith / Jeweller" }, { value: "BULLION_999", label: "Bullion Dealer" }, { value: "POPUP_PARTNER", label: "Pop-Up Event Vendor" }]} />
        <input class="input" placeholder="Pi Payout Wallet (G...)" bind:value={payoutWallet} />
        <input class="input" placeholder="Business Reg / Tax ID (Global)" bind:value={ssmReg} />
        <input class="input" placeholder="Contact Phone / WhatsApp" bind:value={whatsapp} />
        <input class="input" placeholder="Showroom Address" bind:value={branchAddr} />
        <ShowroomMap pickerMode={true} bind:lat={branchLat} bind:lng={branchLng} height="165px" />
        <div style="font-size:0.74rem; font-weight:700; color:#064e3b; margin-top:4px;">Store Plans (choose after approval)</div>
        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
          {#each SELLER_PLANS as sp}
            <button
              type="button"
              onclick={() => (sellerPlanId = sp.id)}
              style="padding:8px 6px; border-radius:8px; text-align:center; cursor:pointer; border:1px solid {sellerPlanId === sp.id ? '#d97706' : '#d6cbb5'}; background:{sellerPlanId === sp.id ? '#fef3c7' : '#faf6ee'}; color:#1c1917;"
            >
              <div style="font-weight:700; font-size:0.76rem;">{sp.name}</div>
              <div style="font-size:0.72rem; color:#064e3b; font-weight:700;">{planPrice(sp)}</div>
              <div style="font-size:0.65rem; opacity:0.8;">{sp.feePct} fee</div>
            </button>
          {/each}
        </div>
        <button class="auth-btn" onclick={submitApplication}>Submit Application</button>
      </div>
    </div>
  </div>
{/if}
