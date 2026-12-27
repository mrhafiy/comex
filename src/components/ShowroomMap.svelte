<script lang="ts">
  import { onMount, onDestroy } from "svelte";

  interface Props {
    stores?: any[];
    pickerMode?: boolean;
    lat?: number | null;
    lng?: number | null;
    height?: string;
  }

  let {
    stores = [],
    pickerMode = false,
    lat = $bindable<number | null>(null),
    lng = $bindable<number | null>(null),
    height = "220px"
  }: Props = $props();

  let mapEl = $state<HTMLDivElement | null>(null);
  let mapInst: any = null;
  let markerLayer: any = null;
  let gpsStatus = $state("");

  function ensureLeaflet(): Promise<any> {
    return new Promise((resolve, reject) => {
      const w = window as any;
      if (w.L) return resolve(w.L);
      if (!document.getElementById("leaflet-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com";
        document.head.appendChild(link);
      }
      const existing = document.getElementById("leaflet-js") as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener("load", () => resolve((window as any).L));
        return;
      }
      const script = document.createElement("script");
      script.id = "leaflet-js";
      script.src = "https://unpkg.com";
      script.onload = () => resolve((window as any).L);
      script.onerror = () => reject(new Error("Map tiles unavailable"));
      document.head.appendChild(script);
    });
  }

  function renderPins(L: any) {
    if (!mapInst || !markerLayer) return;
    markerLayer.clearLayers();
    const bounds: [number, number][] = [];

    if (pickerMode) {
      const cLat = lat ?? 4.7568;
      const cLng = lng ?? 103.4216;
      const m = L.circleMarker([cLat, cLng], {
        radius: 9,
        color: "#064e3b",
        fillColor: "#f59e0b",
        fillOpacity: 0.95,
        weight: 2
      }).addTo(markerLayer);
      m.bindPopup(`Showroom Pin<br>${cLat.toFixed(5)}, ${cLng.toFixed(5)}`).openPopup();
      mapInst.setView([cLat, cLng], lat != null ? 15 : 6);
      return;
    }

    for (const s of stores) {
      for (const b of s.branches || []) {
        const bLat = Number(b.lat);
        const bLng = Number(b.lng);
        if (Number.isFinite(bLat) && Number.isFinite(bLng) && (bLat !== 0 || bLng !== 0)) {
          bounds.push([bLat, bLng]);
          const m = L.circleMarker([bLat, bLng], {
            radius: 9,
            color: "#064e3b",
            fillColor: "#d97706",
            fillOpacity: 0.95,
            weight: 2
          }).addTo(markerLayer);
          m.bindPopup(
            `<b>${s.shop_name}</b><br>${b.branch_name}: ${b.address_label || ""}<br><a href="https://google.com{bLat},${bLng}" target="_blank" rel="noreferrer">Open Directions</a>`
          );
        }
      }
    }

    if (bounds.length === 1) {
      mapInst.setView(bounds[0], 15);
    } else if (bounds.length > 1) {
      mapInst.fitBounds(bounds, { padding: [28, 28] });
    }
  }

  function useMyGps() {
    if (!navigator.geolocation) {
      gpsStatus = "GPS not supported on this device";
      return;
    }
    gpsStatus = "Locating...";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        lat = Number(pos.coords.latitude.toFixed(6));
        lng = Number(pos.coords.longitude.toFixed(6));
        gpsStatus = `Pinned: ${lat}, ${lng}`;
        if ((window as any).L) renderPins((window as any).L);
      },
      () => {
        gpsStatus = "Allow location access or tap map to drop pin";
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  onMount(async () => {
    try {
      const L = await ensureLeaflet();
      if (!mapEl) return;
      const startLat = lat ?? 4.7568;
      const startLng = lng ?? 103.4216;
      mapInst = L.map(mapEl, { zoomControl: true, attributionControl: false }).setView([startLat, startLng], 6);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(mapInst);
      markerLayer = L.layerGroup().addTo(mapInst);

      if (pickerMode) {
        mapInst.on("click", (e: any) => {
          lat = Number(e.latlng.lat.toFixed(6));
          lng = Number(e.latlng.lng.toFixed(6));
          gpsStatus = `Pinned: ${lat}, ${lng}`;
          renderPins(L);
        });
      }
      renderPins(L);
    } catch {
      gpsStatus = "Map offline";
    }
  });

  $effect(() => {
    const _deps = [stores.length, lat, lng];
    if (_deps && (window as any).L && mapInst) renderPins((window as any).L);
  });

  onDestroy(() => {
    if (mapInst) {
      mapInst.remove();
      mapInst = null;
    }
  });
</script>

<div style="display:grid; gap:6px;">
  {#if pickerMode}
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <button type="button" class="act-btn" style="padding:6px 10px; font-size:0.72rem;" onclick={useMyGps}>
        Use My GPS Pin
      </button>
      <span style="font-size:0.7rem; opacity:0.8;">
        {gpsStatus || (lat != null && lng != null ? `${lat}, ${lng}` : "Tap map or Use GPS")}
      </span>
    </div>
  {/if}
  <div
    bind:this={mapEl}
    style="width:100%; height:{height}; border-radius:10px; border:1px solid #d6cbb5; overflow:hidden; z-index:1; background:#f5f0e6;"
  ></div>
</div>
