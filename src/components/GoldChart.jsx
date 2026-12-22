import { createSignal, createEffect, onMount } from "solid-js";

export default (props) => {
  const [range, setRange] = createSignal("30D");
  const [idx, setIdx] = createSignal(null);
  let canvasEl;

  const seriesMap = {
    "7D":  [0.986, 0.989, 0.992, 0.990, 0.995, 0.998, 1.000],
    "30D": [0.942, 0.951, 0.948, 0.960, 0.968, 0.974, 0.981, 0.989, 0.994, 1.000],
    "1Y":  [0.785, 0.810, 0.835, 0.852, 0.878, 0.895, 0.920, 0.945, 0.972, 1.000]
  };

  const points = () => {
    const spot = Number(props.spotGram) || 117.05;
    return seriesMap[range()].map((m) => Number((spot * m).toFixed(2)));
  };

  const activePrice = () => {
    const pts = points();
    const i = idx();
    return i !== null && pts[i] !== undefined ? pts[i] : pts[pts.length - 1];
  };

  const pctChange = () => {
    const pts = points();
    return (((pts[pts.length - 1] - pts[0]) / pts[0]) * 100).toFixed(2);
  };

  const drawChart = () => {
    if (!canvasEl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvasEl.clientWidth || 320;
    const h = 115;
    canvasEl.width = w * dpr;
    canvasEl.height = h * dpr;

    const ctx = canvasEl.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const pts = points();
    const pad = 12;
    const min = Math.min(...pts) * 0.996;
    const max = Math.max(...pts) * 1.004;

    const coords = pts.map((v, i) => ({
      x: pad + (i / (pts.length - 1)) * (w - pad * 2),
      y: h - pad - ((v - min) / (max - min || 1)) * (h - pad * 2)
    }));

    // Warm 24K Gold gradient area fill
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(217, 119, 6, 0.28)");
    grad.addColorStop(1, "rgba(254, 243, 199, 0.0)");

    ctx.beginPath();
    coords.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.lineTo(coords[coords.length - 1].x, h);
    ctx.lineTo(coords[0].x, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Royal Emerald trend line
    ctx.beginPath();
    coords.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = "#065f46";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();

    // Active indicator dot
    const activePt = coords[idx() !== null ? idx() : coords.length - 1];
    ctx.beginPath();
    ctx.arc(activePt.x, activePt.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#d97706";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  };

  const onScrub = (e) => {
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setIdx(Math.round(ratio * (points().length - 1)));
  };

  const root = document.createElement("div");
  root.className = "panel";

  const head = document.createElement("div");
  head.style.cssText = "display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px;";

  const left = document.createElement("div");
  const title = document.createElement("div");
  title.className = "panel-head";
  title.style.marginBottom = "2px";
  title.textContent = "999 Fine Gold Trend";

  const priceRow = document.createElement("div");
  priceRow.style.cssText = "font-size:1.12rem;font-weight:800;color:#064e3b;";

  const priceText = document.createElement("span");
  const badge = document.createElement("span");
  badge.className = "tag-verified";
  badge.style.marginLeft = "6px";
  priceRow.append(priceText, badge);

  left.append(title, priceRow);

  const btnBox = document.createElement("div");
  btnBox.style.cssText = "display:flex;gap:5px;";

  const btns = ["7D", "30D", "1Y"].map((r) => {
    const b = document.createElement("button");
    b.className = "act-btn";
    b.textContent = r;
    b.onclick = () => { setRange(r); setIdx(null); };
    btnBox.append(b);
    return { r, el: b };
  });

  head.append(left, btnBox);

  canvasEl = document.createElement("canvas");
  canvasEl.style.cssText = "width:100%;height:115px;display:block;touch-action:none;cursor:crosshair;";
  canvasEl.addEventListener("mousemove", onScrub);
  canvasEl.addEventListener("touchmove", onScrub, { passive: true });
  canvasEl.addEventListener("mouseleave", () => setIdx(null));
  canvasEl.addEventListener("touchend", () => setIdx(null));

  const hint = document.createElement("div");
  hint.style.cssText = "font-size:0.68rem;color:#78716c;text-align:right;margin-top:4px;";
  hint.textContent = "Slide finger across chart to inspect rate";

  onMount(() => {
    drawChart();
  });

  createEffect(() => {
    const localStr = props.fmtLocal ? props.fmtLocal(activePrice()) : "";
    priceText.textContent = `$${activePrice().toFixed(2)}/g ${localStr}`;
    badge.textContent = `+${pctChange()}% (${range()})`;
    btns.forEach(({ r, el }) => {
      el.style.background = range() === r ? "#064e3b" : "#e7dec8";
      el.style.color = range() === r ? "#fef3c7" : "#44403c";
    });
    drawChart();
  });

  root.append(head, canvasEl, hint);
  return root;
};
