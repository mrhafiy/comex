import { createSignal, createEffect } from "solid-js";

export default (props) => {
  const [range, setRange] = createSignal("30D");
  const [idx, setIdx] = createSignal(null);
  let svgRef;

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
    return idx() !== null && pts[idx()] !== undefined ? pts[idx()] : pts[pts.length - 1];
  };

  const pctChange = () => {
    const pts = points();
    return (((pts[pts.length - 1] - pts[0]) / pts[0]) * 100).toFixed(2);
  };

  createEffect(() => {
    if (!svgRef) return;
    const pts = points();
    const w = 320, h = 115, pad = 10;
    const min = Math.min(...pts) * 0.996;
    const max = Math.max(...pts) * 1.004;
    const coords = pts.map((v, i) => ({
      x: pad + (i / (pts.length - 1)) * (w - pad * 2),
      y: h - pad - ((v - min) / (max - min || 1)) * (h - pad * 2)
    }));

    const lineD = coords.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const areaD = `${lineD} L${coords[coords.length - 1].x.toFixed(1)},${h} L${coords[0].x.toFixed(1)},${h} Z`;
    const activePt = coords[idx() !== null ? idx() : coords.length - 1];

    const ns = document.body.namespaceURI.replace("xhtml", "svg");
    svgRef.replaceChildren();

    const defs = document.createElementNS(ns, "defs");
    const grad = document.createElementNS(ns, "linearGradient");
    grad.setAttribute("id", "goldWash");
    grad.setAttribute("x1", "0"); grad.setAttribute("y1", "0");
    grad.setAttribute("x2", "0"); grad.setAttribute("y2", "1");

    const s1 = document.createElementNS(ns, "stop");
    s1.setAttribute("offset", "0%"); s1.setAttribute("stop-color", "#d97706"); s1.setAttribute("stop-opacity", "0.28");
    const s2 = document.createElementNS(ns, "stop");
    s2.setAttribute("offset", "100%"); s2.setAttribute("stop-color", "#fef3c7"); s2.setAttribute("stop-opacity", "0.0");
    grad.append(s1, s2);
    defs.append(grad);

    const area = document.createElementNS(ns, "path");
    area.setAttribute("d", areaD);
    area.setAttribute("fill", "url(#goldWash)");

    const line = document.createElementNS(ns, "path");
    line.setAttribute("d", lineD);
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "#065f46");
    line.setAttribute("stroke-width", "2.6");
    line.setAttribute("stroke-linecap", "round");

    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("cx", activePt.x);
    dot.setAttribute("cy", activePt.y);
    dot.setAttribute("r", "4.5");
    dot.setAttribute("fill", "#d97706");
    dot.setAttribute("stroke", "#ffffff");
    dot.setAttribute("stroke-width", "2");

    svgRef.append(defs, area, line, dot);
  });

  const onScrub = (e) => {
    if (!svgRef) return;
    const rect = svgRef.getBoundingClientRect();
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
  priceRow.style.cssText = "font-size:1.15rem;font-weight:800;color:#064e3b;";

  const badge = document.createElement("span");
  badge.className = "tag-verified";
  badge.style.marginLeft = "6px";

  left.append(title, priceRow, badge);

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

  svgRef = document.createElementNS("http://w3.org", "svg");
  svgRef.setAttribute("viewBox", "0 0 320 115");
  svgRef.style.cssText = "width:100%;height:115px;touch-action:none;cursor:crosshair;";
  svgRef.addEventListener("mousemove", onScrub);
  svgRef.addEventListener("touchmove", onScrub, { passive: true });
  svgRef.addEventListener("mouseleave", () => setIdx(null));
  svgRef.addEventListener("touchend", () => setIdx(null));

  const hint = document.createElement("div");
  hint.style.cssText = "font-size:0.68rem;color:#78716c;text-align:right;margin-top:4px;";
  hint.textContent = "Slide finger across chart to inspect rate";

  createEffect(() => {
    const localStr = props.fmtLocal ? props.fmtLocal(activePrice()) : "";
    priceRow.textContent = `$${activePrice().toFixed(2)}/g ${localStr}`;
    badge.textContent = `+${pctChange()}% (${range()})`;
    priceRow.append(badge);
    btns.forEach(({ r, el }) => {
      el.style.background = range() === r ? "#064e3b" : "#e7dec8";
      el.style.color = range() === r ? "#fef3c7" : "#44403c";
    });
  });

  root.append(head, svgRef, hint);
  return root;
};
