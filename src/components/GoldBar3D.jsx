import { onMount, onCleanup } from "solid-js";
import * as THREE from "three";

export default () => {
  let container;

  onMount(() => {
    const width = container.clientWidth || 320;
    const height = 180;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 1.75, 4.65);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.55;
    container.appendChild(renderer.domElement);

    const makeStampTexture = (isCoin) => {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext("2d");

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

    // 1. Main Tapered Bullion Ingot
    const geo = new THREE.CylinderGeometry(0.84, 1.06, 0.38, 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.scale(1.38, 1, 0.76);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.9,
      roughness: 0.2
    });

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
    group.add(ingot);
    group.add(plate);

    // 2. Stamped Gold Pi Bullion Coin (Clean spacing, zero clipping)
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
    coin.position.set(1.48, 0.06, 0.35);
    coin.rotation.set(0.65, 0, -0.25);
    group.add(coin);

    group.position.x = -0.34;
    scene.add(group);

    // Bright Top + Front Studio Lighting so both bar and coin gleam
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 3.2);
    keyLight.position.set(3, 5, 4);
    scene.add(keyLight);

    const frontLight = new THREE.DirectionalLight(0xfef08a, 2.4);
    frontLight.position.set(1, 2, 6);
    scene.add(frontLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.8);
    rimLight.position.set(-4, 2, -3);
    scene.add(rimLight);

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));

    let isDragging = false;
    let prevX = 0;
    let targetRotY = 0.2;

    const onDown = (e) => {
      isDragging = true;
      prevX = e.touches ? e.touches[0].clientX : e.clientX;
    };
    const onMove = (e) => {
      if (!isDragging) return;
      const x = e.touches ? e.touches[0].clientX : e.clientX;
      targetRotY += (x - prevX) * 0.015;
      prevX = x;
    };
    const onUp = () => { isDragging = false; };

    const dom = renderer.domElement;
    dom.addEventListener("mousedown", onDown);
    dom.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("mousemove", onMove);
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchend", onUp);

    let frameId;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (!isDragging) targetRotY += 0.006;
      group.rotation.y += (targetRotY - group.rotation.y) * 0.08;
      group.position.y = Math.sin(Date.now() * 0.002) * 0.035;
      coin.rotation.y += 0.014;
      renderer.render(scene, camera);
    };
    animate();

    onCleanup(() => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchend", onUp);
      renderer.dispose();
    });
  });

  return (
    <div style={{ position: "relative", width: "100%", height: "180px", cursor: "grab" }}>
      <div ref={container} style={{ width: "100%", height: "100%" }} />
      <div style={{
        position: "absolute", bottom: "4px", right: "8px",
        "font-size": "0.68rem", color: "#94a3b8", "pointer-events": "none"
      }}>
        Swipe 3D Gold Bar & π Coin ↻
      </div>
    </div>
  );
};
