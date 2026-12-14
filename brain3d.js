// Vixana Interactive 3D Floating Brain (Three.js + real sculpted Z-Anatomy brain.glb, CC BY-SA 4.0)
// plus site-wide motion choreography and interactive widgets (Studio hotspots, Who domain spotlight,
// Pipeline/Architecture brain sync, interactive Fanned Engine deck, and animated Benchmark counters).
import { THREE, GLTFLoader, MeshoptDecoder, OrbitControls, RoomEnvironment } from "./assets/3d/three-bundle.js";

const motion = document.documentElement.classList.contains("motion");

// ---------- 1. Fixed home top bar scrolled state ----------
const topBar = document.querySelector(".home-editorial .ed-bar");
if (topBar) {
  const syncBar = () => topBar.classList.toggle("is-scrolled", window.scrollY > 40);
  syncBar();
  window.addEventListener("scroll", syncBar, { passive: true });
}

// ---------- 2. Scroll-reveal & animated count-up metrics ----------
const reveals = [...document.querySelectorAll("[data-reveal]")];
if (motion && "IntersectionObserver" in window) {
  const revObs = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        revObs.unobserve(entry.target);
      }
    }
  }, { threshold: 0.12 });
  reveals.forEach((el) => revObs.observe(el));
} else {
  reveals.forEach((el) => el.classList.add("is-visible"));
}

// Animated count-up for benchmark figures & win/tie/loss bar
const resultsSec = document.getElementById("results");
if (resultsSec) {
  const animateResults = () => {
    resultsSec.classList.add("results-animated");
    resultsSec.querySelectorAll("[data-count]").forEach((el) => {
      const target = Number(el.getAttribute("data-count"));
      const suffix = el.getAttribute("data-suffix") || "";
      if (!motion) { el.textContent = target + suffix; return; }
      const t0 = performance.now();
      const dur = 1100;
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased) + suffix;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  };
  if (motion && "IntersectionObserver" in window) {
    const rObs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) { animateResults(); rObs.disconnect(); }
    }, { threshold: 0.25 });
    rObs.observe(resultsSec);
  } else {
    animateResults();
  }
}

// ---------- 3. Studio interactive hotspots ----------
const studioSpots = [...document.querySelectorAll("[data-studio-spot]")];
const studioReadouts = [...document.querySelectorAll("[data-studio-info]")];
studioSpots.forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.getAttribute("data-studio-spot");
    studioSpots.forEach((b) => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
    studioReadouts.forEach((r) => { r.hidden = r.getAttribute("data-studio-info") !== key; });
  });
});

// ---------- 4. Who It's For interactive domain spotlight ----------
const domainBtns = [...document.querySelectorAll("[data-domain-btn]")];
const domainCards = [...document.querySelectorAll("[data-domain-panel]")];
function setDomain(id) {
  domainBtns.forEach((b) => {
    const on = b.getAttribute("data-domain-btn") === id;
    b.setAttribute("aria-selected", on ? "true" : "false");
    b.tabIndex = on ? 0 : -1;
  });
  domainCards.forEach((c) => {
    const on = c.getAttribute("data-domain-panel") === id;
    c.hidden = !on;
    if (on) {
      c.classList.remove("spot-enter");
      void c.offsetWidth;
      c.classList.add("spot-enter");
    }
  });
}
domainBtns.forEach((b) => {
  b.addEventListener("click", () => setDomain(b.getAttribute("data-domain-btn")));
});

// ---------- 5. Interactive Fanned Engine Cards ----------
const fanCards = [...document.querySelectorAll("[data-fan-card]")];
const fanDetails = [...document.querySelectorAll("[data-fan-detail]")];
const fanMeter = document.getElementById("fan-meter-fill");
const FAN_FILL = { cpu: 24, compact: 50, medium: 76, large: 100 };
function selectFan(key) {
  fanCards.forEach((c) => {
    const on = c.getAttribute("data-fan-card") === key;
    c.classList.toggle("is-front", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  });
  fanDetails.forEach((d) => { d.hidden = d.getAttribute("data-fan-detail") !== key; });
  if (fanMeter) fanMeter.style.width = (FAN_FILL[key] || 50) + "%";
}
fanCards.forEach((c) => {
  c.addEventListener("click", () => selectFan(c.getAttribute("data-fan-card")));
  c.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      selectFan(c.getAttribute("data-fan-card"));
    }
  });
});

// ---------- 6. Real Sculpted 3D Floating Brain (Three.js + brain.glb) ----------
const brainStage = document.getElementById("brain3d-stage");
const brainStatus = document.getElementById("brain3d-status");
const brainLobeName = document.getElementById("brain3d-lobe");
const brainResetBtn = document.getElementById("brain3d-reset");
const brainShellBtn = document.getElementById("brain3d-xray");

// Map Z-Anatomy mesh names into major anatomical lobes
function classifyMesh(name) {
  const n = (name || "").toLowerCase();
  if (n === "shell") return "shell";
  if (/^(sfg|mfg|ifg|fronto|precentral|orbital|gyrus_rectus|sfs|mfs|ifs|olfactory)/.test(n)) return "frontal";
  if (/^(postcentral|spl|supramarginal|angular|precuneus|paracentral|intraparietal|central_s|subparietal|marginal_s|subcentral)/.test(n)) return "parietal";
  if (/^(stg|mtg|itg|temporal|fusiform|parahippocampal|heschl|planum|sts|its|collateral|occipitotemporal|lat_s)/.test(n)) return "temporal";
  if (/^(sog|mog|iog|occipital|cuneus|lingual|calcarine|lunate|ant_occ|parieto_occ)/.test(n)) return "occipital";
  if (/^(ant_quad|post_quad|sup_semilunar|inf_semilunar|gracile|biventral|tonsil|flocculus|culmen|declive|folium|tuber|pyramis|uvula|nodule|lingula|central_lobule|wing_central|sup_cerebellar)/.test(n)) return "cerebellum";
  return "core";
}

// Pipeline stages + Architecture mode mapped to real anatomical lobes
const BRAIN_FOCUS = {
  screen:    { lobe: "frontal",    title: "Frontal Cortex · Screening",   azim: 0.65,  polar: 1.38, xray: false },
  validate:  { lobe: "parietal",   title: "Parietal Cortex · Validation", azim: 1.35,  polar: 1.05, xray: false },
  stack:     { lobe: "temporal",   title: "Temporal Lobe · Stacking",     azim: 1.55,  polar: 1.52, xray: false },
  select:    { lobe: "occipital",  title: "Occipital Lobe · Selection",   azim: 2.55,  polar: 1.38, xray: false },
  calibrate: { lobe: "cerebellum", title: "Cerebellum · Calibration",     azim: 2.25,  polar: 1.66, xray: false },
  core:      { lobe: "core",       title: "Deep Core · Convergence",      azim: 0.92,  polar: 1.32, xray: true  },
};

let setBrainFocus = () => {};

if (brainStage) {
  initBrain3D();
}

function initBrain3D() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (err) {
    if (brainStatus) brainStatus.textContent = "3D preview unavailable in this browser";
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.domElement.className = "brain3d-canvas";
  brainStage.prepend(renderer.domElement);

  const scene = new THREE.Scene();

  // Studio environment for museum-grade matte white/ivory plaster shading
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(1.65, 0.45, 2.35);

  // Soft 3-point gallery lighting to sculpt every gyrus & sulcus cleanly in monochrome
  const hemi = new THREE.HemisphereLight(0xffffff, 0xc8c6c0, 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
  keyLight.position.set(3.2, 4.4, 3.6);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xeae8e3, 0.65);
  fillLight.position.set(-3.8, 1.2, -2.0);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, 0.75);
  rimLight.position.set(-1.0, 3.0, -4.0);
  scene.add(rimLight);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.enableZoom = false; // never hijack vertical page scrolling
  controls.rotateSpeed = 0.7;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = 2.35;

  // Root floating group
  const brainGroup = new THREE.Group();
  scene.add(brainGroup);

  // Materials: matte carved white/ivory marble + deep obsidian highlight + translucent X-ray ghost
  const matMarble = new THREE.MeshStandardMaterial({
    color: 0xeae7e1,
    roughness: 0.74,
    metalness: 0.03,
  });
  const matActive = new THREE.MeshStandardMaterial({
    color: 0x161616,
    roughness: 0.52,
    metalness: 0.08,
  });
  const matGhost = new THREE.MeshPhysicalMaterial({
    color: 0xe6e4de,
    roughness: 0.45,
    metalness: 0.0,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const matShell = new THREE.MeshPhysicalMaterial({
    color: 0xdad8d2,
    roughness: 0.35,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });

  const meshesByLobe = { frontal: [], parietal: [], temporal: [], occipital: [], cerebellum: [], core: [], shell: [] };
  const allPickable = [];
  let activeLobe = "frontal";
  let xrayMode = false;
  let camTargetAzim = null;
  let camTargetPolar = null;
  let camDist = 2.9;
  let userInteracting = false;
  let visible = true;

  controls.addEventListener("start", () => {
    userInteracting = true;
    camTargetAzim = null;
    camTargetPolar = null;
  });
  controls.addEventListener("end", () => { userInteracting = false; });

  function applyMaterials() {
    for (const [lobe, list] of Object.entries(meshesByLobe)) {
      if (lobe === "shell") {
        list.forEach((m) => { m.visible = xrayMode; m.material = matShell; });
        continue;
      }
      list.forEach((m) => {
        if (lobe === activeLobe) {
          m.material = matActive;
          m.renderOrder = 2;
        } else if (xrayMode && lobe !== "core") {
          m.material = matGhost;
          m.renderOrder = 1;
        } else {
          m.material = matMarble;
          m.renderOrder = 0;
        }
      });
    }
    if (brainShellBtn) brainShellBtn.setAttribute("aria-pressed", xrayMode ? "true" : "false");
  }

  setBrainFocus = (key, moveCamera = true) => {
    const cfg = BRAIN_FOCUS[key];
    if (!cfg) return;
    activeLobe = cfg.lobe;
    xrayMode = cfg.xray;
    if (brainLobeName) brainLobeName.textContent = cfg.title;
    if (moveCamera) {
      camTargetAzim = cfg.azim;
      camTargetPolar = cfg.polar;
    }
    applyMaterials();
  };

  if (brainShellBtn) {
    brainShellBtn.addEventListener("click", () => {
      xrayMode = !xrayMode;
      applyMaterials();
    });
  }
  if (brainResetBtn) {
    brainResetBtn.addEventListener("click", () => {
      xrayMode = false;
      camTargetAzim = 0.72;
      camTargetPolar = 1.38;
      applyMaterials();
    });
  }

  // Click directly on any lobe of the 3D brain to jump to its matching pipeline step
  const raycaster = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  let downPos = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { downPos = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!downPos || Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ptr, camera);
    const hits = raycaster.intersectObjects(allPickable, false);
    if (!hits.length) return;
    const lobe = hits[0].object.userData.lobe;
    const map = { frontal: 0, parietal: 1, temporal: 2, occipital: 3, cerebellum: 4 };
    if (lobe in map) {
      activatePipeTab(map[lobe], false);
    } else if (lobe === "core") {
      activateBrainMode("arch");
    }
  });

  // Load real sculpted Z-Anatomy brain.glb
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(
    "assets/3d/brain.glb",
    (gltf) => {
      const root = gltf.scene;
      // Center & normalize scale to fit cleanly in the gallery frame
      const box = new THREE.Box3().setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const norm = 1.85 / maxDim;
      root.scale.setScalar(norm);
      root.position.copy(center).multiplyScalar(-norm);

      root.traverse((obj) => {
        if (!obj.isMesh) return;
        const lobe = classifyMesh(obj.name || obj.parent?.name);
        obj.userData.lobe = lobe;
        meshesByLobe[lobe].push(obj);
        if (lobe !== "shell") allPickable.push(obj);
      });

      brainGroup.add(root);
      applyMaterials();
      if (brainStatus) brainStatus.hidden = true;
      brainStage.classList.add("is-loaded");
    },
    undefined,
    () => {
      if (brainStatus) brainStatus.textContent = "Could not load 3D brain model";
    }
  );

  function resize() {
    const r = brainStage.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  resize();
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(brainStage);
  else window.addEventListener("resize", resize);

  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting && !document.hidden;
    }).observe(brainStage);
  }
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; });

  const sph = new THREE.Spherical();
  let last = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (!visible) return;

    // Gentle floating levitation & slow rotation
    if (motion) {
      brainGroup.position.y = Math.sin(now * 0.0012) * 0.042;
      if (!userInteracting && camTargetAzim === null) {
        brainGroup.rotation.y += dt * 0.14;
      }
    }

    // Smooth camera orbit to selected lobe
    if (camTargetAzim !== null && camTargetPolar !== null && !userInteracting) {
      sph.setFromVector3(camera.position);
      let dTheta = camTargetAzim - sph.theta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      const dPhi = camTargetPolar - sph.phi;
      sph.theta += dTheta * Math.min(1, dt * 4.5);
      sph.phi += dPhi * Math.min(1, dt * 4.5);
      sph.radius = camDist;
      camera.position.setFromSpherical(sph);
      camera.lookAt(0, 0, 0);
      if (Math.abs(dTheta) < 0.01 && Math.abs(dPhi) < 0.01) {
        camTargetAzim = null;
        camTargetPolar = null;
      }
    }

    controls.update();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);
}

// ---------- 7. Pipeline + Architecture tabs synced with the 3D Brain ----------
const modeBtns = [...document.querySelectorAll("[data-brain-mode]")];
const modePanels = [...document.querySelectorAll("[data-brain-panel]")];
const pipeBtns = [...document.querySelectorAll("[data-pipe-step]")];
const pipePanels = [...document.querySelectorAll("[data-pipe-copy]")];
const pipeProgress = document.getElementById("pipe-progress");
const PIPE_KEYS = ["screen", "validate", "stack", "select", "calibrate"];
let currentPipe = 0;

function activateBrainMode(mode) {
  modeBtns.forEach((b) => b.setAttribute("aria-selected", b.getAttribute("data-brain-mode") === mode ? "true" : "false"));
  modePanels.forEach((p) => { p.hidden = p.getAttribute("data-brain-panel") !== mode; });
  if (mode === "arch") {
    setBrainFocus("core", true);
  } else {
    setBrainFocus(PIPE_KEYS[currentPipe], true);
  }
}

function activatePipeTab(idx, focusCam = true) {
  currentPipe = idx;
  activateBrainMode("pipeline");
  pipeBtns.forEach((b, i) => {
    b.setAttribute("aria-selected", i === idx ? "true" : "false");
    b.classList.toggle("is-done", i < idx);
  });
  pipePanels.forEach((p, i) => { p.hidden = i !== idx; });
  if (pipeProgress) pipeProgress.style.width = ((idx + 1) / pipeBtns.length * 100) + "%";
  setBrainFocus(PIPE_KEYS[idx], focusCam);
}

modeBtns.forEach((b) => {
  b.addEventListener("click", () => activateBrainMode(b.getAttribute("data-brain-mode")));
});
pipeBtns.forEach((b, i) => {
  b.addEventListener("click", () => activatePipeTab(i, true));
});
if (pipeBtns.length) {
  // Set initial progress without fighting initial load
  if (pipeProgress) pipeProgress.style.width = "20%";
}
