import { createSignal, onMount, Show } from "solid-js";
import GoldBar3D from "./components/GoldBar3D";
import GoldChart from "./components/GoldChart";

export default () => {
  const [tab, setTab] = createSignal("buy");
  const [piReady, setPiReady] = createSignal(false);
  const [pioneer, setPioneer] = createSignal("");
  const [piToken, setPiToken] = createSignal("");
  const authHeaders = () => ({ "Content-Type": "application/json", Authorization: "Bearer " + piToken() });
  const [bars, setBars] = createSignal([]);
  const [orders, setOrders] = createSignal([]);
  const [p2pList, setP2pList] = createSignal([]);
  const [p2pSubTab, setP2pSubTab] = createSignal("browse");
  const [p2pQty, setP2pQty] = createSignal(20);
  const [p2pAskUsd, setP2pAskUsd] = createSignal(1.18);
  const [p2pPayMethod, setP2pPayMethod] = createSignal("Pi Wallet Transfer (Global)");
  const [p2pPayDetails, setP2pPayDetails] = createSignal("");
  const [p2pDepositTx, setP2pDepositTx] = createSignal("");
  const [payRefInput, setPayRefInput] = createSignal("");
  const [escrowAddr, setEscrowAddr] = createSignal("");
  const [trustInfo, setTrustInfo] = createSignal(null);
  const [spotGram, setSpotGram] = createSignal(117.05);
  const [unitUsd, setUnitUsd] = createSignal(1.17);
  const [buyQty, setBuyQty] = createSignal(10);
  const [goalGrams, setGoalGrams] = createSignal(1.0);
  const mySavedGrams = () => orders().filter((o) => o.order_type === "BUY_GOLD").reduce((s, o) => s + Number(o.cmxgold_amount) * 0.01, 0);
  const [tradeSide, setTradeSide] = createSignal("BUY");
  const buybackUsd = () => Number(((tradeSide() === "BUY" ? (tradeSide() === "BUY" ? unitUsd() : buybackUsd()) : buybackUsd()) * 0.97).toFixed(2));
  const [payoutNote, setPayoutNote] = createSignal("");
  const [wallet, setWallet] = createSignal("");
  const [claimQty, setClaimQty] = createSignal(100);
  const [claimItem, setClaimItem] = createSignal("1g Sealed Gold Bar");
  const [claimFee, setClaimFee] = createSignal(12);
  const catalog = [
    { id: "wafer1", name: "1g 999 Gold Wafer", purity: "999 (24K)", cmx: 100, grams: "1.00g", fee: 12 },
    { id: "charm1", name: "1g 916 Gold Charm", purity: "916 (22K)", cmx: 100, grams: "1.00g", fee: 18 },
    { id: "ring2",  name: "2g 916 Classic Ring", purity: "916 (22K)", cmx: 200, grams: "2.00g", fee: 28 },
    { id: "brace5", name: "5g 916 Fine Bracelet", purity: "916 (22K)", cmx: 500, grams: "5.00g", fee: 45 }
  ];
  const [selectedPiece, setSelectedPiece] = createSignal(catalog[0]);
  const [pieceQty, setPieceQty] = createSignal(1);
  const [fulfillMode, setFulfillMode] = createSignal("COUNTER_PICKUP");
  const [custName, setCustName] = createSignal("");
  const [custPhone, setCustPhone] = createSignal("");
  const [custAddr, setCustAddr] = createSignal("");
  const [newBarCode, setNewBarCode] = createSignal("BAR003");
  const [newSerial, setNewSerial] = createSignal("LBMA-9999-MY03");
  const [newRefinery, setNewRefinery] = createSignal("PAMP Suisse 999.9");
  const [newGrams, setNewGrams] = createSignal(500);

  const [userRole, setUserRole] = createSignal("USER");
  const [staffList, setStaffList] = createSignal([]);
  const [newStaffUser, setNewStaffUser] = createSignal("");
  const isOwner = () => userRole() === "OWNER";
  const isAdmin = () => isOwner() || userRole() === "STAFF";
  const [fxRate, setFxRate] = createSignal(1);
  const [localCcy, setLocalCcy] = createSignal("USD");
  const fmtLocal = (usd) => localCcy() === "USD" ? "" : "≈ " + new Intl.NumberFormat(undefined, { style: "currency", currency: localCcy(), maximumFractionDigits: 2 }).format(usd * fxRate());

  const loadP2p = async () => {
    const r = await fetch("/api/p2p");
    if (r.ok) {
      const d = await r.json();
      setP2pList(d.listings || []);
    }
  };

  const handlePostP2p = async () => {
    if (!pioneer()) await handleLogin();
    if (!pioneer()) return;
    if (!p2pPayDetails().trim()) return alert("Enter your DuitNow / Bank / Pi payout details.");
    const res = await fetch("/api/p2p", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        seller_username: pioneer(),
        seller_wallet: wallet().trim() || "PI_VERIFIED_WALLET",
        cmxgold_amount: p2pQty(),
        price_per_cmx_usd: p2pAskUsd(),
        currency: localCcy(),
        payment_method: p2pPayMethod(),
        payment_details: p2pPayDetails(),
        deposit_tx_hash: p2pDepositTx().trim() || "INSTANT_ESCROW"
      })
    });
    const d = await res.json();
    if (action === "RELEASE" && d.releaseTxHash) alert("Released on-chain! Tx: " + d.releaseTxHash);
    await loadP2p();
    setP2pSubTab("browse");
    alert(d.listing_code ? `Offer ${d.listing_code} posted to P2P Market!` : `Error: ${d.error}`);
  };

  const handleP2pAction = async (id, action) => {
    if (!pioneer()) await handleLogin();
    if (!pioneer()) return;
    const res = await fetch("/api/p2p", {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({
        id, action, actor: pioneer(),
        buyer_wallet: wallet().trim() || "PI_VERIFIED_WALLET",
        payment_ref: payRefInput() || "PAID_CONFIRMED"
      })
    });
    const d = await res.json();
    if (!res.ok) return alert(d.error || "Action failed");
    await loadP2p();
  };

  const checkTrustline = async () => {
    const w = wallet().trim();
    if (!w.startsWith("G") || w.length !== 56) return alert("Enter a valid 56-character G... wallet address first.");
    const r = await fetch("/api/trustline?wallet=" + encodeURIComponent(w));
    const d = await r.json();
    setTrustInfo(d);
    if (d.escrowPublic) setEscrowAddr(d.escrowPublic);
  };

  const loadStaff = async () => {
    if (!pioneer()) return;
    const r = await fetch("/api/staff", { headers: authHeaders() });
    if (r.ok) {
      const d = await r.json();
      setUserRole(d.role || "USER");
      setStaffList(d.staff || []);
    }
  };

  const handleAddStaff = async () => {
    if (!newStaffUser().trim()) return;
    await fetch("/api/staff", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ pi_username: newStaffUser() })
    });
    setNewStaffUser("");
    await loadStaff();
  };

  const handleRemoveStaff = async (id) => {
    await fetch("/api/staff", {
      method: "DELETE",
      headers: authHeaders(),
      body: JSON.stringify({ id })
    });
    await loadStaff();
  };

  const loadVault = async () => {
    const r = await fetch("/api/vault");
    const d = await r.json();
    setSpotGram(d.goldUsdPerGram);
    setUnitUsd(d.usdPerToken); if (d.fxRate) setFxRate(d.fxRate); if (d.localCcy) setLocalCcy(d.localCcy);
    setBars(d.bars || []);
    if (d.distributorPublic) setEscrowAddr(d.distributorPublic);
  };

  const loadOrders = async () => {
    if (!pioneer()) return;
    const r = await fetch("/api/orders", { headers: authHeaders() });
    if (r.ok) {
      const d = await r.json();
      setOrders(d.orders || []);
    }
  };

  const handleLogin = async () => {
    if (!piReady()) return alert("Open inside Pi Browser to sign in.");
    try {
      const auth = await window.Pi.authenticate(["username", "payments", "wallet_address"], () => {});
      setPioneer(auth.user.username); setPiToken(auth.accessToken || ""); if (auth.user.wallet_address) setWallet(auth.user.wallet_address);
      await loadStaff();
      await loadOrders();
    } catch (e) {
      alert("Sign-in cancelled.");
    }
  };

  onMount(() => {
    loadVault();
    loadP2p();
    const s = document.createElement("script");
    s.src = "https://sdk." + "minepi" + ".com/pi-sdk.js";
    s.onload = () => { window.Pi.init({ version: "2.0", sandbox: true }); setPiReady(true); };
    document.head.appendChild(s);
  });

  const totalGrams = () => bars().reduce((a, b) => a + Number(b.grams), 0);
  const totalCap = () => bars().reduce((a, b) => a + Number(b.tokens_issued), 0);

  const handleBuy = async () => {
    if (!pioneer()) await handleLogin();
    if (!pioneer()) return;
    if (wallet().trim() && (!wallet().trim().startsWith("G") || wallet().trim().length !== 56)) {
      return alert("If entering a wallet address, it must be 56 characters starting with G.");
    }
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        pi_username: pioneer(), wallet_address: wallet().trim() || "PI_VERIFIED_WALLET", order_type: tradeSide() === "BUY" ? "BUY_GOLD" : "SELL_GOLD",
        cmxgold_amount: buyQty(), item_label: tradeSide() === "BUY" ? `${(buyQty() * 0.01).toFixed(3)}g Bullion Buy` : `${(buyQty() * 0.01).toFixed(3)}g Buyback (${payoutNote() || "Pi Wallet"})`,
        fulfillment_mode: tradeSide() === "BUY" ? "WALLET_MINT" : "BUYBACK_PAYOUT"
      })
    });
    const data = await res.json();
    if (isAdmin()) await loadOrders();
    alert(`Order ${data.order_code} recorded for @${pioneer()}!`);
  };

  const handleClaim = async () => {
    if (!pioneer()) await handleLogin();
    if (!pioneer()) return;
    if (claimQty() < 100 || claimQty() % 100 !== 0) return alert("Select multiples of 100 CMXGOLD (1.00g).");
    if (fulfillMode() === "DELIVERY" && (!custName() || !custPhone() || !custAddr())) {
      return alert("Please enter your Name, Phone, and Delivery Address.");
    }
    const count = claimQty() / 100;
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        pi_username: pioneer(), wallet_address: wallet().trim() || "PI_VERIFIED_WALLET", order_type: "PHYSICAL_CLAIM",
        cmxgold_amount: claimQty(), item_label: `${count} x ${claimItem()}`, fulfillment_mode: fulfillMode(),
        recipient_name: custName(), recipient_phone: custPhone(), delivery_address: custAddr()
      })
    });
    const data = await res.json();
    if (isAdmin()) await loadOrders();
    alert(data.order_code ? "Redemption Ticket Created: " + data.order_code : "Order Error: " + (data.error || "Check Vercel Neon env"));
  };

  const updateOrderStatus = async (id, status) => {
    await fetch("/api/orders", {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ id, status })
    });
    await loadOrders();
  };

  const handleAddBar = async () => {
    await fetch("/api/vault", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ bar_code: newBarCode(), serial_number: newSerial(), refinery: newRefinery(), grams: Number(newGrams()), vault_location: "Kuala Lumpur Depository" })
    });
    await loadVault();
    alert(`Added ${newBarCode()} (${newGrams()}g) to Vault!`);
  };
  return (
    <div class="shell">
      <div class="topbar">
        <div class="brand">
          <div class="crest">Au</div>
          <div><div class="brand-name">COMEX Jewellers</div><div class="brand-tag">999 Gold Savings & 916 Fine Jewellery</div></div>
        </div>
        <Show when={pioneer()} fallback={<button class="auth-btn" onClick={handleLogin}>Sign in with Pi</button>}>
          <span class="user-pill">● @{pioneer()}</span>
        </Show>
      </div>

      <Show when={tab() === "buy"}>
        <div class="vault-hero">
          <GoldBar3D />
          <div style={{ "text-align": "center" }}>
            <div class="price-eyebrow">999 Gold Savings • 0.01g Unit</div>
            <div class="price-main">${unitUsd().toFixed(2)} <span style={{ "font-size": "1rem", "-webkit-text-fill-color": "#cbd5e1" }}>USD</span></div>
            <div class="price-sub">{fmtLocal(unitUsd())} {localCcy() !== "USD" ? "•" : ""} Spot ${spotGram().toFixed(2)}/g</div>
          </div>
          <div class="metrics">
            <div class="metric-box"><span>999 Gold (24K)</span><strong>${spotGram().toFixed(2)}/g</strong></div>
            <div class="metric-box"><span>916 Jewellery (22K)</span><strong>${(spotGram() * 0.935).toFixed(2)}/g</strong></div>
          </div>
        </div>

        <div class="panel">
          <div style={{ display: "flex", "justify-content": "space-between", "align-items": "center", "margin-bottom": "8px" }}>
            <div class="panel-head" style={{ "margin-bottom": "0" }}>My Gold Savings Goal</div>
            <div style={{ display: "flex", gap: "6px" }}>
              {[1, 5, 10].map((g) => (
                <button class="act-btn" style={{ background: goalGrams() === g ? "#064e3b" : "#e7dec8", color: goalGrams() === g ? "#fef3c7" : "#44403c" }} onClick={() => setGoalGrams(g)}>{g}g</button>
              ))}
            </div>
          </div>
          <div style={{ "font-size": "0.78rem", color: "#57534e", "margin-bottom": "8px" }}>
            Accumulated: <strong style={{ color: "#064e3b" }}>{mySavedGrams().toFixed(3)}g</strong> / <strong>{goalGrams().toFixed(2)}g</strong> ({Math.min(100, Math.round((mySavedGrams() / goalGrams()) * 100))}%)
          </div>
          <div style={{ width: "100%", height: "10px", background: "#efe7d6", "border-radius": "999px", overflow: "hidden" }}>
            <div style={{ width: `${Math.min(100, (mySavedGrams() / goalGrams()) * 100)}%`, height: "100%", background: "linear-gradient(90deg, #065f46, #d97706)", transition: "width 0.3s ease" }} />
          </div>
        </div>

        <div class="panel">
          <div class="seg-grid" style={{ "grid-template-columns": "1fr 1fr", "margin-bottom": "14px" }}>
            <div class={`seg-btn ${tradeSide() === "BUY" ? "active" : ""}`} onClick={() => setTradeSide("BUY")}>Buy Gold</div>
            <div class={`seg-btn ${tradeSide() === "SELL" ? "active" : ""}`} onClick={() => setTradeSide("SELL")}>Sell Back (-3%)</div>
          </div>
          <div class="seg-grid">
            {[1, 10, 50, 100].map((q) => (
              <div class={`seg-btn ${buyQty() === q ? "active" : ""}`} onClick={() => setBuyQty(q)}>
                {(q * 0.01).toFixed(2)}g<br /><span style={{ "font-size": "0.66rem", color: "#94a3b8" }}>{q} CMX</span>
              </div>
            ))}
          </div>
          <div class="quote-strip">
            <span>Allocation: <strong>{(buyQty() * 0.01).toFixed(2)}g ({buyQty()} CMX)</strong></span>
            <span>Est. Value: <strong>${(buyQty() * (tradeSide() === "BUY" ? unitUsd() : buybackUsd())).toFixed(2)} {fmtLocal(buyQty() * (tradeSide() === "BUY" ? unitUsd() : buybackUsd()))}</strong></span>
          </div>
          <button class="cta-gold" onClick={() => setTradeModal(true)}>
            {tradeSide() === "BUY" ? `Acquire ${(buyQty() * 0.01).toFixed(2)}g Gold` : `Sell Back ${(buyQty() * 0.01).toFixed(2)}g Gold`}
          </button>
        </div>

        <Show when={tradeModal()}>
          <div class="modal-backdrop" onClick={(e) => { if (e.target.classList.contains("modal-backdrop")) setTradeModal(false); }}>
            <div class="modal-sheet">
              <div style={{ display: "flex", "justify-content": "space-between", "align-items": "center", "margin-bottom": "14px" }}>
                <div class="panel-head" style={{ "margin-bottom": "0" }}>
                  {tradeSide() === "BUY" ? "Private Bullion Acquisition" : "Instant Shop Buyback (-3%)"}
                </div>
                <button class="act-btn" style={{ background: "#e7dec8", color: "#44403c" }} onClick={() => setTradeModal(false)}>Close</button>
              </div>
              <label>Custom Quantity (1 CMXGOLD = 0.01g)</label>
              <input type="number" value={buyQty()} min="1" step="1" onInput={(e) => setBuyQty(Math.max(1, parseFloat(e.target.value) || 1))} />
              <Show when={tradeSide() === "SELL"}>
                <label>Payout Destination (DuitNow / Bank / Pi Wallet)</label>
                <input value={payoutNote()} onInput={(e) => setPayoutNote(e.target.value)} placeholder="e.g. DuitNow +6012... or Maybank 162..." />
              </Show>
              <div style={{ "margin-bottom": "12px" }}>
                <button type="button" onClick={() => setShowAdv(!showAdv())} style={{ background: "none", border: "none", color: "#065f46", "font-size": "0.72rem", "font-weight": "600", cursor: "pointer", padding: "0" }}>
                  {showAdv() ? "▾ Hide Wallet & XHhash Options" : "▸ Custom Pi Wallet & XHhash (Optional)"}
                </button>
              </div>
              <Show when={showAdv()}>
                <label>Pi Wallet Address (G...)</label>
                <input value={wallet()} onInput={(e) => setWallet(e.target.value)} placeholder="Auto-linked to your Pi Wallet" />
                <label>Transfer Reference (Optional Horizon XHhash)</label>
                <input value={p2pDepositTx()} onInput={(e) => setP2pDepositTx(e.target.value)} placeholder="64-char Horizon TxHash" />
              </Show>
              <div class="quote-strip">
                <span>Weight: <strong>{(buyQty() * 0.01).toFixed(3)}g</strong></span>
                <span>Total: <strong>${(buyQty() * (tradeSide() === "BUY" ? unitUsd() : buybackUsd())).toFixed(2)} {fmtLocal(buyQty() * (tradeSide() === "BUY" ? unitUsd() : buybackUsd()))}</strong></span>
              </div>
              <button class="cta-gold" onClick={handleTrade}>
                {!pioneer() ? "Sign in with Pi to Confirm" : tradeSide() === "BUY" ? `Confirm ${(buyQty() * 0.01).toFixed(2)}g Gold Order` : `Confirm ${(buyQty() * 0.01).toFixed(2)}g Buyback`}
              </button>
            </div>
          </div>
        </Show>
          <div class="quote-strip">
            <span>Allocation: <strong>{(buyQty() * 0.01).toFixed(2)}g ({buyQty()} CMX)</strong></span>
            <span>Est. Value: <strong>${(buyQty() * (tradeSide() === "BUY" ? unitUsd() : buybackUsd())).toFixed(2)} {fmtLocal(buyQty() * (tradeSide() === "BUY" ? unitUsd() : buybackUsd()))}</strong></span>
          </div>
          <button class="cta-gold" onClick={() => setTradeModal(true)}>
            {tradeSide() === "BUY" ? `Acquire ${(buyQty() * 0.01).toFixed(2)}g Gold` : `Sell Back ${(buyQty() * 0.01).toFixed(2)}g Gold`}
          </button>

        <Show when={tradeModal()}>
          <div class="modal-backdrop" onClick={(e) => { if (e.target.classList.contains("modal-backdrop")) setTradeModal(false); }}>
            <div class="modal-sheet">
              <div style={{ display: "flex", "justify-content": "space-between", "align-items": "center", "margin-bottom": "14px" }}>
                <div class="panel-head" style={{ "margin-bottom": "0" }}>
                  {tradeSide() === "BUY" ? "Private Bullion Acquisition" : "Instant Shop Buyback (-3%)"}
                </div>
                <button class="act-btn" style={{ background: "#e7dec8", color: "#44403c" }} onClick={() => setTradeModal(false)}>Close</button>
              </div>
              <label>Custom Quantity (1 CMXGOLD = 0.01g)</label>
              <input type="number" value={buyQty()} min="1" step="1" onInput={(e) => setBuyQty(Math.max(1, parseFloat(e.target.value) || 1))} />
              <Show when={tradeSide() === "SELL"}>
                <label>Payout Destination (DuitNow / Bank / Pi Wallet)</label>
                <input value={payoutNote()} onInput={(e) => setPayoutNote(e.target.value)} placeholder="e.g. DuitNow +6012... or Maybank 162..." />
              </Show>
              <div style={{ "margin-bottom": "12px" }}>
                <button type="button" onClick={() => setShowAdv(!showAdv())} style={{ background: "none", border: "none", color: "#065f46", "font-size": "0.72rem", "font-weight": "600", cursor: "pointer", padding: "0" }}>
                  {showAdv() ? "▾ Hide Wallet & XHhash Options" : "▸ Custom Pi Wallet & XHhash (Optional)"}
                </button>
              </div>
              <Show when={showAdv()}>
                <label>Pi Wallet Address (G...)</label>
                <input value={wallet()} onInput={(e) => setWallet(e.target.value)} placeholder="Auto-linked to your Pi Wallet" />
                <label>Transfer Reference (Optional Horizon XHhash)</label>
                <input value={p2pDepositTx()} onInput={(e) => setP2pDepositTx(e.target.value)} placeholder="64-char Horizon TxHash" />
              </Show>
              <div class="quote-strip">
                <span>Weight: <strong>{(buyQty() * 0.01).toFixed(3)}g</strong></span>
                <span>Total: <strong>${(buyQty() * (tradeSide() === "BUY" ? unitUsd() : buybackUsd())).toFixed(2)} {fmtLocal(buyQty() * (tradeSide() === "BUY" ? unitUsd() : buybackUsd()))}</strong></span>
              </div>
              <button class="cta-gold" onClick={submitTrade}>
                {!pioneer() ? "Sign in with Pi to Confirm" : tradeSide() === "BUY" ? `Confirm ${(buyQty() * 0.01).toFixed(2)}g Gold Order` : `Confirm ${(buyQty() * 0.01).toFixed(2)}g Buyback`}
              </button>
            </div>
          </div>
        </Show>
      </Show>

      <Show when={tab() === "market"}>
        <div class="panel">
          <div class="panel-head">P2P Gold Marketplace</div>
          <div class="seg-grid" style={{ "grid-template-columns": "1fr 1fr 1fr", "margin-bottom": "14px" }}>
            <div class={`seg-btn ${p2pSubTab() === "browse" ? "active" : ""}`} onClick={() => { setP2pSubTab("browse"); loadP2p(); }}>Offers ({p2pList().length})</div>
            <div class={`seg-btn ${p2pSubTab() === "post" ? "active" : ""}`} onClick={() => { setP2pSubTab("post"); setP2pAskUsd(unitUsd()); }}>Post Offer</div>
            <div class={`seg-btn ${p2pSubTab() === "setup" ? "active" : ""}`} onClick={() => setP2pSubTab("setup")}>Escrow & Setup</div>
          </div>

          <Show when={p2pSubTab() === "browse"}>
            <Show when={p2pList().length === 0}>
              <div style={{ "font-size": "0.82rem", color: "#78716c", padding: "12px 0" }}>No open P2P offers yet. Tap "Post Sell Offer" to list your CMXGOLD!</div>
            </Show>
            {p2pList().map((item) => {
              const totalUsd = Number(item.cmxgold_amount) * Number(item.price_per_cmx_usd);
              const isSeller = pioneer().toLowerCase() === item.seller_username.toLowerCase();
              const isBuyer = pioneer().toLowerCase() === (item.buyer_username || "").toLowerCase();
              return (
                <div class="list-card">
                  <div style={{ display: "flex", "justify-content": "space-between", "align-items": "center", "margin-bottom": "6px" }}>
                    <strong style={{ color: "#064e3b", "font-size": "0.9rem" }}>@{item.seller_username} • {(Number(item.cmxgold_amount) * 0.01).toFixed(2)}g</strong>
                    <span class="tag-verified">{item.status}</span>
                  </div>
                  <div style={{ "font-size": "0.78rem", color: "#44403c", "line-height": "1.5", "margin-bottom": "8px" }}>
                    Amount: <strong>{item.cmxgold_amount} CMXGOLD</strong> @ ${Number(item.price_per_cmx_usd).toFixed(2)}/CMX<br />
                    Total: <strong style={{ color: "#b45309" }}>${totalUsd.toFixed(2)} {fmtLocal(totalUsd)}</strong> • {item.payment_method} ({item.currency})
                    <Show when={item.status !== "OPEN" && (isSeller || isBuyer || isAdmin())}>
                      <br />Pay To: <strong>{item.payment_details}</strong> {item.payment_ref ? `• Ref: ${item.payment_ref}` : ""}
                    </Show>
                  </div>
                  <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}>
                    <Show when={item.status === "OPEN" && !isSeller}>
                      <button class="act-btn" onClick={() => handleP2pAction(item.id, "LOCK_BUY")}>Buy from @{item.seller_username}</button>
                    </Show>
                    <Show when={item.status === "ESCROW_LOCKED" && isBuyer}>
                      <input value={payRefInput()} onInput={(e) => setPayRefInput(e.target.value)} placeholder="Payment Ref / TxID" style={{ "margin-bottom": "6px", padding: "8px 10px", "font-size": "0.8rem" }} />
                      <button class="act-btn" onClick={() => handleP2pAction(item.id, "MARK_PAID")}>I Have Paid</button>
                    </Show>
                    <Show when={(item.status === "PAID_PENDING_RELEASE" || item.status === "ESCROW_LOCKED") && (isSeller || isAdmin())}>
                      <button class="act-btn" onClick={() => handleP2pAction(item.id, "RELEASE")}>Release CMXGOLD</button>
                    </Show>
                    <Show when={item.status === "OPEN" && (isSeller || isAdmin())}>
                      <button class="act-btn" style={{ background: "#78716c" }} onClick={() => handleP2pAction(item.id, "CANCEL")}>Cancel</button>
                    </Show>
                  </div>
                </div>
              );
            })}
          </Show>

          <Show when={p2pSubTab() === "post"}>
            <label>CMXGOLD to Sell (100 CMX = 1.00g)</label>
            <input type="number" value={p2pQty()} min="1" step="1" onInput={(e) => setP2pQty(parseFloat(e.target.value) || 1)} />
            <label>Your Asking Price per CMXGOLD (USD)</label>
            <input type="number" value={p2pAskUsd()} step="0.01" onInput={(e) => setP2pAskUsd(parseFloat(e.target.value) || unitUsd())} />
            <label>Accepted Payment Method</label>
            <div class="seg-grid" style={{ "grid-template-columns": "1fr 1fr 1fr" }}>
              <div class={`seg-btn ${p2pPayMethod() === "Pi Wallet Transfer (Global)" ? "active" : ""}`} onClick={() => setP2pPayMethod("Pi Wallet Transfer (Global)")}>Pi (Global)</div>
              <div class={`seg-btn ${p2pPayMethod() === "Local Bank / E-Wallet" ? "active" : ""}`} onClick={() => setP2pPayMethod("Local Bank / E-Wallet")}>Local Bank</div>
              <div class={`seg-btn ${p2pPayMethod() === "Wise / International" ? "active" : ""}`} onClick={() => setP2pPayMethod("Wise / International")}>Wise / FX</div>
            </div>
            <label>Your Payment Account / Pi Address</label>
            <input value={p2pPayDetails()} onInput={(e) => setP2pPayDetails(e.target.value)} placeholder="e.g. DuitNow +6012... or Maybank 162..." />
            <div class="quote-strip">
              <span>Net Payout (-1% Fee):</span>
              <strong>${(p2pQty() * p2pAskUsd() * 0.99).toFixed(2)} {fmtLocal(p2pQty() * p2pAskUsd() * 0.99)}</strong>
            </div>
            <button class="cta-gold" onClick={handlePostP2p}>Publish P2P Gold Offer</button>
          </Show>
<Show when={p2pSubTab() === "setup"}>
            <div class="list-card">
              <div style={{ "font-weight": "700", color: "#064e3b", "margin-bottom": "4px" }}>1. Shop Escrow Deposit Address</div>
              <div style={{ "font-size": "0.75rem", color: "#57534e", "margin-bottom": "8px", "word-break": "break-all" }}>
                Sellers deposit CMXGOLD here before releasing:<br />
                <strong>{escrowAddr() || "Configure DIST_PUBLIC in Vercel"}</strong>
              </div>
              <Show when={escrowAddr().startsWith("G")}>
                <button class="act-btn" onClick={() => { navigator.clipboard?.writeText(escrowAddr()); alert("Escrow address copied!"); }}>Copy Escrow Address</button>
              </Show>
            </div>

            <div class="list-card">
              <div style={{ "font-weight": "700", color: "#064e3b", "margin-bottom": "4px" }}>2. Check / Enable CMXGOLD Trustline</div>
              <div style={{ "font-size": "0.75rem", color: "#57534e", "margin-bottom": "8px" }}>
                Buyers need the CMXGOLD trustline enabled to receive tokens on-chain.
              </div>
              <input value={wallet()} onInput={(e) => setWallet(e.target.value)} placeholder="Enter your G... Pi Wallet Address" />
              <button class="cta-gold" onClick={checkTrustline}>Verify Wallet & Build Trustline</button>
              <Show when={trustInfo()}>
                <div style={{ "margin-top": "10px", "font-size": "0.76rem", color: "#1c1917", "word-break": "break-all" }}>
                  <Show when={trustInfo().hasTrustline}>
                    <span class="tag-verified">ACTIVE</span> Balance: <strong>{trustInfo().balance} CMXGOLD</strong>
                  </Show>
                  <Show when={!trustInfo().hasTrustline && trustInfo().unsignedXdr}>
                    <div style={{ "margin-bottom": "6px", color: "#b45309", "font-weight": "600" }}>Trustline not yet enabled. Sign this XDR in your Pi/Stellar Testnet wallet:</div>
                    <div style={{ background: "#fff", padding: "8px", "border-radius": "8px", border: "1px solid #d6cbb5", "font-family": "monospace", "font-size": "0.68rem", "margin-bottom": "6px" }}>{trustInfo().unsignedXdr}</div>
                    <button class="act-btn" onClick={() => { navigator.clipboard?.writeText(trustInfo().unsignedXdr); alert("Unsigned Trustline XDR copied!"); }}>Copy Trustline XDR</button>
                  </Show>
                  <Show when={trustInfo().message || trustInfo().error}>
                    <div style={{ color: "#b45309" }}>{trustInfo().message || trustInfo().error}</div>
                  </Show>
                </div>
              </Show>
            </div>
          </Show>
        </div>
      </Show>

      <Show when={tab() === "claim"}>
        <div class="panel">
          <div class="panel-head">999 Bullion & 916 Jewellery Catalog</div>
          <div class="seg-grid" style={{ "grid-template-columns": "1fr 1fr" }}>
            {catalog.map((item) => (
              <div class={`seg-btn ${selectedPiece().id === item.id ? "active" : ""}`} onClick={() => setSelectedPiece(item)} style={{ padding: "12px 8px" }}>
                <div style={{ "font-weight": "700", "margin-bottom": "2px" }}>{item.name}</div>
                <div style={{ "font-size": "0.68rem", color: "#78716c" }}>{item.purity} • {item.cmx} CMX</div>
                <div style={{ "font-size": "0.68rem", color: "#b45309", "margin-top": "3px" }}>+${item.fee} Workmanship</div>
              </div>
            ))}
          </div>
          <div class="seg-grid" style={{ "grid-template-columns": "1fr 1fr" }}>
            <div class={`seg-btn ${fulfillMode() === "COUNTER_PICKUP" ? "active" : ""}`} onClick={() => setFulfillMode("COUNTER_PICKUP")}>Shop Pickup</div>
            <div class={`seg-btn ${fulfillMode() === "DELIVERY" ? "active" : ""}`} onClick={() => setFulfillMode("DELIVERY")}>Insured Courier</div>
          </div>
          <Show when={fulfillMode() === "DELIVERY"}>
            <label>Recipient Full Name</label><input value={custName()} onInput={(e) => setCustName(e.target.value)} placeholder="Full name on ID" />
            <label>Contact Number</label><input value={custPhone()} onInput={(e) => setCustPhone(e.target.value)} placeholder="+60..." />
            <label>Shipping Address</label><input value={custAddr()} onInput={(e) => setCustAddr(e.target.value)} placeholder="Street, Postcode, City, State" />
          </Show>
          <label>Piece Quantity</label>
          <input type="number" value={pieceQty()} min="1" step="1" onInput={(e) => setPieceQty(Math.max(1, parseInt(e.target.value) || 1))} />
          <div class="quote-strip">
            <span>Tokens: <strong>{selectedPiece().cmx * pieceQty()} CMX ({(selectedPiece().cmx * pieceQty() * 0.01).toFixed(2)}g)</strong></span>
            <span>Workmanship: <strong>+${selectedPiece().fee * pieceQty()} {fmtLocal(selectedPiece().fee * pieceQty())}</strong></span>
          </div>
          <button class="cta-gold" onClick={handleClaim}>{pioneer() ? `Redeem ${pieceQty()} x ${selectedPiece().name}` : "Sign in to Redeem"}</button>
        </div>
      </Show>

      <Show when={tab() === "bars"}>
        <GoldChart spotGram={spotGram()} fmtLocal={fmtLocal} />
        <div class="panel">
          <div class="panel-head">Shop Gold Reserve ({totalGrams().toLocaleString()}g)</div>
          {bars().map((b, idx) => (
            <div class="list-card">
              <div style={{ display: "flex", "justify-content": "space-between", "margin-bottom": "5px" }}>
                <strong style={{ color: "#064e3b", "font-size": "0.9rem" }}>Bar #{idx + 1} • {b.grams}g</strong>
                <span class="tag-verified">100% VERIFIED</span>
              </div>
              <div style={{ "font-size": "0.76rem", color: "#94a3b8", "line-height": "1.45" }}>
                {b.refinery} • Serial: {b.serial_number}<br />
                Backs {Number(b.tokens_issued).toLocaleString()} CMXGOLD • {b.vault_location}
              </div>
            </div>
          ))}
        </div>
      </Show>

      <Show when={tab() === "desk" && isAdmin()}>
        <div class="panel">
          <div class="panel-head">Customer Orders</div>
          {orders().map((o) => (
            <div class="list-card">
              <div style={{ display: "flex", "justify-content": "space-between", "margin-bottom": "4px" }}>
                <strong style={{ color: "#064e3b", "font-size": "0.86rem" }}>{o.order_code} • @{o.pi_username}</strong>
                <span class="tag-verified">{o.status}</span>
              </div>
              <div style={{ "font-size": "0.76rem", color: "#44403c", "margin-bottom": "8px" }}>
                {o.item_label} ({o.cmxgold_amount} CMX) • {o.fulfillment_mode}
                <Show when={o.fulfillment_mode === "DELIVERY"}>
                  <br />Ship: {o.recipient_name} ({o.recipient_phone}) — {o.delivery_address}
                </Show>
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button class="act-btn" onClick={() => updateOrderStatus(o.id, "COMPLETED")}>Mark Fulfilled</button>
                <button class="act-btn" onClick={() => updateOrderStatus(o.id, "SHIPPED")}>Mark Shipped</button>
              </div>
            </div>
          ))}
        </div>

        <Show when={isOwner()}>
        <div class="panel">
          <div class="panel-head">Vault Restock</div>
          <div style={{ display: "grid", "grid-template-columns": "1fr 1fr", gap: "8px" }}>
            <input value={newBarCode()} onInput={(e) => setNewBarCode(e.target.value)} placeholder="BAR003" />
            <input value={newSerial()} onInput={(e) => setNewSerial(e.target.value)} placeholder="Serial" />
          </div>
          <div style={{ display: "grid", "grid-template-columns": "1fr 1fr", gap: "8px" }}>
            <input value={newRefinery()} onInput={(e) => setNewRefinery(e.target.value)} placeholder="Refinery" />
            <input type="number" value={newGrams()} onInput={(e) => setNewGrams(e.target.value)} placeholder="Grams" />
          </div>
          <button class="cta-gold" onClick={handleAddBar}>Register New Vault Bar</button>
        </div>

        <div class="panel">
          <div class="panel-head">Shop Staff Access</div>
          <div style={{ display: "flex", gap: "8px", "margin-bottom": "10px" }}>
            <input value={newStaffUser()} onInput={(e) => setNewStaffUser(e.target.value)} placeholder="Staff Pi @username" style={{ "margin-bottom": "0" }} />
            <button class="act-btn" onClick={handleAddStaff} style={{ "white-space": "nowrap" }}>Add Staff</button>
          </div>
          {staffList().map((s) => (
            <div class="list-card" style={{ display: "flex", "justify-content": "space-between", "align-items": "center" }}>
              <div><strong>@{s.pi_username}</strong> • <span class="tag-verified">{s.role}</span></div>
              <button class="act-btn" style={{ background: "#78716c" }} onClick={() => handleRemoveStaff(s.id)}>Remove</button>
            </div>
          ))}
        </div>
        </Show>
      </Show>

      <div class="dock-wrap">
        <nav class="dock">
          <button class={`dock-tab ${tab() === "buy" ? "active" : ""}`} onClick={() => setTab("buy")}>
            <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>
            Buy
          </button>
          <button class={`dock-tab ${tab() === "market" ? "active" : ""}`} onClick={() => { setTab("market"); loadP2p(); }}>
            <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
            P2P
          </button>
          <button class={`dock-tab ${tab() === "claim" ? "active" : ""}`} onClick={() => setTab("claim")}>
            <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
            Redeem
          </button>
          <button class={`dock-tab ${tab() === "bars" ? "active" : ""}`} onClick={() => { setTab("bars"); loadOrders(); }}>
            <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            Vault
          </button>
          <Show when={isAdmin()}>
            <button class={`dock-tab ${tab() === "desk" ? "active" : ""}`} onClick={() => { setTab("desk"); loadOrders(); }}>
              <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
              Admin
            </button>
          </Show>
        </nav>
      </div>
    </div>
  );
};
