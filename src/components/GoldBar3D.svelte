<script lang="ts">
  import { onMount } from "svelte";
  import * as THREE from "three";

  let container!: HTMLDivElement;
  // Some phones and browsers can't draw 3D; they get a still picture instead of an empty box.
  let flat = $state(false);

  onMount(() => {
    const width = container.clientWidth || 320;
    const height = 180;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 1.8, 5.05);
    camera.lookAt(0, 0, 0);

    const start = () => {
      try {
        return new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return null;
      }
    };
    const renderer = start();
    if (!renderer) {
      flat = true;
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.55;
    container.appendChild(renderer.domElement);

    const makeStampTexture = (isCoin: boolean) => {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext("2d")!;

      const grad = ctx.createLinearGradient(0, 0, 512, 512);
      grad.addColorStop(0, "#fbbf24");
      grad.addColorStop(0.5, "#f59e0b");
      grad.addColorStop(1, "#d97706");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);

      ctx.strokeStyle = "#fef9c3";
      ctx.lineWidth = isCoin ? 20 : 14;
      if (isCoin) {
        ctx.beginPath();
        ctx.arc(256, 256, 230, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeRect(24, 24, 464, 464);
      }

      ctx.fillStyle = "#fef9c3";
      ctx.font = "900 220px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("π", 256, isCoin ? 245 : 225);

      ctx.font = "800 34px sans-serif";
      ctx.fillText("COMEX • 999.9", 256, isCoin ? 395 : 385);
      if (!isCoin) {
        ctx.font = "700 28px monospace";
        ctx.fillText("FINE GOLD 1000g", 256, 435);
      }

      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = 4;
      return tex;
    };

    const barStampTex = makeStampTexture(false);
    const coinStampTex = makeStampTexture(true);

    const geo = new THREE.CylinderGeometry(0.84, 1.06, 0.38, 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.scale(1.38, 1, 0.76);

    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 });
    const plateMat = new THREE.MeshStandardMaterial({
      map: barStampTex,
      bumpMap: barStampTex,
      bumpScale: 0.015,
      metalness: 0.85,
      roughness: 0.22
    });

    const group = new THREE.Group();
    const ingot = new THREE.Mesh(geo, goldMat);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.03, 0.82), plateMat);
    plate.position.y = 0.195;
    group.add(ingot, plate);

    const coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.08, 48);
    const coinEdgeMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.92, roughness: 0.18 });
    const coinFaceMat = new THREE.MeshStandardMaterial({
      map: coinStampTex,
      bumpMap: coinStampTex,
      bumpScale: 0.015,
      metalness: 0.85,
      roughness: 0.2
    });
    const coin = new THREE.Mesh(coinGeo, [coinEdgeMat, coinFaceMat, coinFaceMat]);
    coin.position.set(1.75, 0.08, 0.38);
    coin.rotation.set(0.65, 0, -0.25);
    group.add(coin);

    group.position.x = -0.34;
    scene.add(group);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 3.2);
    keyLight.position.set(3, 5, 4);
    const frontLight = new THREE.DirectionalLight(0xfef08a, 2.4);
    frontLight.position.set(1, 2, 6);
    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.8);
    rimLight.position.set(-4, 2, -3);
    scene.add(keyLight, frontLight, rimLight, new THREE.AmbientLight(0xffffff, 0.75));

    let isDragging = false;
    let prevX = 0;
    let targetRotY = 0.2;

    const onDown = (e: MouseEvent | TouchEvent) => {
      isDragging = true;
      prevX = "touches" in e ? e.touches[0].clientX : e.clientX;
    };
    const onMove = (e: MouseEvent | TouchEvent) => {
      if (!isDragging) return;
      const x = "touches" in e ? e.touches[0].clientX : e.clientX;
      targetRotY += (x - prevX) * 0.015;
      prevX = x;
    };
    const onUp = () => { isDragging = false; };

    const dom = renderer.domElement;
    const lost = () => (flat = true);
    const restored = () => (flat = false);
    dom.addEventListener("webglcontextlost", lost);
    dom.addEventListener("webglcontextrestored", restored);
    dom.addEventListener("mousedown", onDown);
    dom.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("mousemove", onMove);
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchend", onUp);

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (!isDragging && !calm) targetRotY += 0.006;
      group.rotation.y += (targetRotY - group.rotation.y) * 0.08;
      if (!calm) {
        group.position.y = Math.sin(Date.now() * 0.002) * 0.035;
        coin.rotation.y += 0.014;
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchend", onUp);
      dom.removeEventListener("webglcontextlost", lost);
      dom.removeEventListener("webglcontextrestored", restored);
      renderer.dispose();
      // Hand the graphics memory back, so switching tabs never runs the phone out.
      renderer.forceContextLoss();
    };
  });
</script>

<div style="position: relative; width: 100%; height: 180px; cursor: grab;">
  <div bind:this={container} style="width: 100%; height: 100%; display: {flat ? 'none' : 'block'};"></div>
  {#if flat}
    <svg viewBox="0 0 360 180" role="img" aria-label="999.9 gold bar" style="width: 100%; height: 100%;">
      <path d="M118 62h124l26 46H92z" fill="#fbbf24" />
      <path d="M92 108h176v20H92z" fill="#d97706" />
      <path d="M128 70h104l17 30H111z" fill="#f59e0b" stroke="#fef9c3" stroke-width="2" />
      <text x="180" y="90" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="700" fill="#fef9c3">COMEX 999.9</text>
    </svg>
  {/if}
</div>
