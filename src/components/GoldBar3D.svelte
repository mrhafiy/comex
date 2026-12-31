<script lang="ts">
  import { onMount } from "svelte";
  import * as THREE from "three";

  let container!: HTMLDivElement;
  // Some phones and browsers can't draw 3D; they get a still picture instead of an empty box.
  let flat = $state(false);

  function createStampTexture(isCoin: boolean) {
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
  }

  onMount(() => {
    const height = 180;
    const getWidth = () => container.clientWidth || 320;
    const initialWidth = getWidth();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, initialWidth / height, 0.1, 100);
    camera.position.set(0, 1.8, 5.05);
    camera.lookAt(0, 0, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      flat = true;
      return;
    }

    renderer.setSize(initialWidth, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.55;
    container.appendChild(renderer.domElement);

    const barStampTex = createStampTexture(false);
    const coinStampTex = createStampTexture(true);

    const ingotGeo = new THREE.CylinderGeometry(0.84, 1.06, 0.38, 4, 1);
    ingotGeo.rotateY(Math.PI / 4);
    ingotGeo.scale(1.38, 1, 0.76);
    const plateGeo = new THREE.BoxGeometry(1.62, 0.03, 0.82);
    const coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.08, 48);

    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 });
    const plateMat = new THREE.MeshStandardMaterial({
      map: barStampTex,
      bumpMap: barStampTex,
      bumpScale: 0.015,
      metalness: 0.85,
      roughness: 0.22
    });
    const coinEdgeMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.92, roughness: 0.18 });
    const coinFaceMat = new THREE.MeshStandardMaterial({
      map: coinStampTex,
      bumpMap: coinStampTex,
      bumpScale: 0.015,
      metalness: 0.85,
      roughness: 0.2
    });

    const group = new THREE.Group();
    const ingot = new THREE.Mesh(ingotGeo, goldMat);
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.y = 0.195;
    const coin = new THREE.Mesh(coinGeo, [coinEdgeMat, coinFaceMat, coinFaceMat]);
    coin.position.set(1.75, 0.08, 0.38);
    coin.rotation.set(0.65, 0, -0.25);
    group.add(ingot, plate, coin);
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
    let contextLost = false;
    let frameId = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderLoop = (ts: number) => {
      frameId = 0;
      if (contextLost || document.hidden) return;
      if (!isDragging && !calm) targetRotY += 0.006;
      group.rotation.y += (targetRotY - group.rotation.y) * 0.08;
      if (!calm) {
        group.position.y = Math.sin(ts * 0.002) * 0.035;
        coin.rotation.y += 0.014;
      }
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(renderLoop);
    };

    const startLoop = () => {
      if (!frameId && !contextLost && !document.hidden) {
        frameId = requestAnimationFrame(renderLoop);
      }
    };

    const stopLoop = () => {
      if (frameId) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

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
    const onUp = () => {
      isDragging = false;
    };

    const dom = renderer.domElement;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      flat = true;
      stopLoop();
    };
    const onContextRestored = () => {
      contextLost = false;
      flat = false;
      startLoop();
    };
    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    dom.addEventListener("webglcontextlost", onContextLost);
    dom.addEventListener("webglcontextrestored", onContextRestored);
    dom.addEventListener("mousedown", onDown);
    dom.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("mousemove", onMove);
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchend", onUp);
    document.addEventListener("visibilitychange", onVisibilityChange);

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            const nextWidth = getWidth();
            camera.aspect = nextWidth / height;
            camera.updateProjectionMatrix();
            renderer.setSize(nextWidth, height);
          })
        : null;
    resizeObserver?.observe(container);

    startLoop();

    return () => {
      stopLoop();
      resizeObserver?.disconnect();
      dom.removeEventListener("mousedown", onDown);
      dom.removeEventListener("touchstart", onDown);
      dom.removeEventListener("webglcontextlost", onContextLost);
      dom.removeEventListener("webglcontextrestored", onContextRestored);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchend", onUp);
      document.removeEventListener("visibilitychange", onVisibilityChange);

      barStampTex.dispose();
      coinStampTex.dispose();
      ingotGeo.dispose();
      plateGeo.dispose();
      coinGeo.dispose();
      goldMat.dispose();
      plateMat.dispose();
      coinEdgeMat.dispose();
      coinFaceMat.dispose();
      renderer.dispose();
      // Hand the graphics memory back, so switching tabs never runs the phone out.
      renderer.forceContextLoss();
    };
  });
</script>

<div class="gold-stage">
  <div bind:this={container} class={["gold-canvas", flat && "hidden"]}></div>
  {#if flat}
    <svg viewBox="0 0 360 180" role="img" aria-label="999.9 gold bar" class="gold-fallback">
      <path d="M118 62h124l26 46H92z" fill="#fbbf24" />
      <path d="M92 108h176v20H92z" fill="#d97706" />
      <path d="M128 70h104l17 30H111z" fill="#f59e0b" stroke="#fef9c3" stroke-width="2" />
      <text x="180" y="90" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="700" fill="#fef9c3">COMEX 999.9</text>
    </svg>
  {/if}
</div>

<style>
  .gold-stage {
    position: relative;
    width: 100%;
    height: 180px;
    cursor: grab;
    touch-action: pan-y;
  }
  .gold-canvas,
  .gold-fallback {
    width: 100%;
    height: 100%;
    display: block;
  }
  .gold-canvas.hidden {
    display: none;
  }
</style>
