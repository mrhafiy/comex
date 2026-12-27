<script lang="ts">
  interface Props {
    spotGram: number;
    fmtLocal?: (usd: number) => string;
  }

  let { spotGram, fmtLocal }: Props = $props();

  type RangeKey = "7D" | "30D" | "1Y";
  let range = $state<RangeKey>("30D");
  let idx = $state<number | null>(null);
  let canvasEl!: HTMLCanvasElement;

  const seriesMap: Record<RangeKey, number[]> = {
    "7D":  [0.986, 0.989, 0.992, 0.990, 0.995, 0.998, 1.000],
    "30D": [0.942, 0.951, 0.948, 0.960, 0.968, 0.974, 0.981, 0.989, 0.994, 1.000],
    "1Y":  [0.785, 0.810, 0.835, 0.852, 0.878, 0.895, 0.920, 0.945, 0.972, 1.000]
  };

  const points = $derived(
    seriesMap[range].map((m) => Number(((Number(spotGram) || 117.05) * m).toFixed(2)))
  );

  const activePrice = $derived(
    idx !== null && points[idx] !== undefined ? points[idx] : points[points.length - 1]
  );

  const pctChange = $derived(
    (((points[points.length - 1] - points[0]) / points[0]) * 100).toFixed(2)
  );

  $effect(() => {
    if (!canvasEl) return;
    const pts = points;
    const currentIdx = idx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvasEl.clientWidth || 320;
    const h = 115;
    canvasEl.width = w * dpr;
    canvasEl.height = h * dpr;

    const ctx = canvasEl.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const pad = 12;
    const min = Math.min(...pts) * 0.996;
    const max = Math.max(...pts) * 1.004;

    const coords = pts.map((v, i) => ({
      x: pad + (i / (pts.length - 1)) * (w - pad * 2),
      y: h - pad - ((v - min) / (max - min || 1)) * (h - pad * 2)
    }));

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

    ctx.beginPath();
    coords.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = "#065f46";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();

    const activePt = coords[currentIdx !== null ? currentIdx : coords.length - 1];
    ctx.beginPath();
    ctx.arc(activePt.x, activePt.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#d97706";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  });

  function onScrub(e: MouseEvent | TouchEvent) {
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    idx = Math.round(ratio * (points.length - 1));
  }
</script>

<div class="panel">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px;">
    <div>
      <div class="panel-head" style="margin-bottom:2px;">999 Fine Gold Trend</div>
      <div style="font-size:1.12rem;font-weight:800;color:#064e3b;">
        <span>${activePrice.toFixed(2)}/g {fmtLocal ? fmtLocal(activePrice) : ""}</span>
        <span class="tag-verified" style="margin-left:6px;">+{pctChange}% ({range})</span>
      </div>
    </div>
    <div style="display:flex;gap:5px;">
      {#each (["7D", "30D", "1Y"] as RangeKey[]) as r}
        <button
          class="act-btn"
          style="background:{range === r ? '#064e3b' : '#e7dec8'};color:{range === r ? '#fef3c7' : '#44403c'};"
          onclick={() => { range = r; idx = null; }}
        >
          {r}
        </button>
      {/each}
    </div>
  </div>

  <canvas
    bind:this={canvasEl}
    style="width:100%;height:115px;display:block;touch-action:none;cursor:crosshair;"
    onmousemove={onScrub}
    ontouchmove={onScrub}
    onmouseleave={() => (idx = null)}
    ontouchend={() => (idx = null)}
  ></canvas>

  <div style="font-size:0.68rem;color:#78716c;text-align:right;margin-top:4px;">
    Slide finger across chart to inspect rate
  </div>
</div>
