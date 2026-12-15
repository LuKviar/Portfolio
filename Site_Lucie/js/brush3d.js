// ═══════════════════════════════════════════
// Sèche-cheveux 3D animé au défilement — Three.js (script classique,
// fonctionne aussi en ouvrant index.html directement sans serveur)
// Le modèle (model_3d/hair_dryer.glb) est embarqué en base64
// dans js/model-data.js pour éviter tout blocage de chargement local.
// ═══════════════════════════════════════════
(function () {
  const canvas = document.getElementById("brush-canvas");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!canvas || prefersReducedMotion || typeof THREE === "undefined") return;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  // ─── Lumières : ambiance dorée sur fond vert profond ───
  scene.add(new THREE.HemisphereLight(0xf5efe2, 0x0a1f16, 0.8));

  const keyLight = new THREE.DirectionalLight(0xfff2cc, 1.8);
  keyLight.position.set(4, 6, 6);
  scene.add(keyLight);

  // Contre-jour doré pour détacher la silhouette du fond sombre
  const rimLight = new THREE.DirectionalLight(0xd4af37, 1.6);
  rimLight.position.set(-5, -2, -4);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0xf0d98c, 12, 30);
  fillLight.position.set(-3, 3, 5);
  scene.add(fillLight);

  // ─── Pivot du modèle (rempli une fois le GLB chargé) ───
  const modelPivot = new THREE.Group();
  scene.add(modelPivot);

  if (window.LUCIE_MODEL_GLB && THREE.GLTFLoader) {
    // base64 → ArrayBuffer
    const binary = atob(window.LUCIE_MODEL_GLB);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    new THREE.GLTFLoader().parse(bytes.buffer, "", (gltf) => {
      const model = gltf.scene;

      // Centre le modèle sur son centre géométrique et le met à l'échelle
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const scale = 4.6 / Math.max(size.x, size.y, size.z);
      model.position.sub(center).multiplyScalar(scale);
      model.scale.setScalar(scale);

      // Orientation de départ : légèrement incliné, embout vers la gauche
      const holder = new THREE.Group();
      holder.add(model);
      holder.rotation.z = 0.35;
      modelPivot.add(holder);
    });
  }

  // Étincelles dorées en arrière-plan
  const sparkleCount = 90;
  const sparkleGeo = new THREE.BufferGeometry();
  const sparklePos = new Float32Array(sparkleCount * 3);
  for (let i = 0; i < sparkleCount; i++) {
    sparklePos[i * 3] = (Math.random() - 0.5) * 22;
    sparklePos[i * 3 + 1] = (Math.random() - 0.5) * 14;
    sparklePos[i * 3 + 2] = -4 - Math.random() * 8;
  }
  sparkleGeo.setAttribute("position", new THREE.BufferAttribute(sparklePos, 3));
  const sparkles = new THREE.Points(
    sparkleGeo,
    new THREE.PointsMaterial({ color: 0xd4af37, size: 0.06, transparent: true, opacity: 0.6 })
  );
  scene.add(sparkles);

  // ─── Redimensionnement ───
  // clientWidth plutôt que innerWidth : ce dernier peut inclure zoom et
  // barres de défilement et fausser la détection mobile
  let isMobile = false;
  let drift = 3.2; // amplitude de la dérive horizontale, ajustée au viewport
  const MODEL_SIZE = 4.6; // taille du modèle après mise à l'échelle (unités scène)

  function resize() {
    const w = document.documentElement.clientWidth;
    const h = document.documentElement.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    isMobile = w < 720;

    // Largeur visible par la caméra à la distance du modèle : le modèle ne doit
    // jamais dépasser ~55 % de l'écran, quel que soit le format (portrait inclus)
    // ~65 % de la largeur d'écran max sur téléphone ; plafonné à 100 % sur PC
    const visibleWidth = 2 * 10 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    modelPivot.scale.setScalar(Math.min(1, (visibleWidth * 0.65) / MODEL_SIZE));
    drift = Math.min(3.2, visibleWidth * 0.26);

    // Sur mobile le modèle est un peu plus transparent pour ne pas gêner la lecture
    canvas.style.opacity = isMobile ? 0.55 : 0.8;
  }
  window.addEventListener("resize", resize);
  resize();

  // ─── Animation pilotée par le défilement ───
  let scrollProgress = 0; // 0 → 1 sur toute la page
  let smoothProgress = 0;

  function readScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    scrollProgress = max > 0 ? window.scrollY / max : 0;
  }
  window.addEventListener("scroll", readScroll, { passive: true });
  readScroll();

  const clock = new THREE.Clock();

  function animate() {
    const t = clock.getElapsedTime();
    // récupère les cas où la fenêtre n'avait pas encore de dimensions au chargement
    if (canvas.width !== Math.floor(document.documentElement.clientWidth * renderer.getPixelRatio())) resize();

    // interpolation douce pour un mouvement fluide même en scroll rapide
    smoothProgress += (scrollProgress - smoothProgress) * 0.06;
    const p = smoothProgress;

    // Le sèche-cheveux tournoie sur lui-même au fil du défilement…
    modelPivot.rotation.y = p * Math.PI * 4 + t * 0.15;
    modelPivot.rotation.z = Math.sin(p * Math.PI * 2) * 0.45;
    modelPivot.rotation.x = Math.sin(p * Math.PI * 3) * 0.3 + 0.1;

    // …dérive doucement d'un côté à l'autre de l'écran…
    modelPivot.position.x = Math.sin(p * Math.PI * 2.5) * drift;
    modelPivot.position.y = Math.cos(p * Math.PI * 2) * 0.7 + Math.sin(t * 0.8) * 0.15;

    // …et s'éloigne légèrement en milieu de page (sections denses)
    camera.position.z = 10 + Math.sin(p * Math.PI) * 3.5;

    sparkles.rotation.y = t * 0.02 + p * 0.6;

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }
  animate();
})();
