// Vixana Interactive 3D Brain Atlas & Smart Content Controller.
// Renders an anatomical dual-hemisphere 3D brain (cortex gyri/sulci, temporal lobes, cerebellum folia, brainstem,
// and internal white-matter neural tracts) in crisp black ink on white paper. Clicking or dragging the brain,
// using the left region rail, pressing keys 1-6 / arrows, or clicking header links smoothly orbits the 3D camera
// to the matching lobe and activates its interactive inspector panel.
(function () {
  "use strict";

  var motion = document.documentElement.classList.contains("motion");

  // ---------- Scroll-reveal choreography ----------
  var reveals = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]"));
  if (motion && window.IntersectionObserver) {
    var revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) { revObs.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-visible"); });
  }

  // ---------- 3D Brain Atlas ----------
  var atlas = document.getElementById("brain-atlas");
  var canvas = document.getElementById("brain-canvas");
  if (!atlas || !canvas || !canvas.getContext) return;

  var ctx = canvas.getContext("2d");
  var pinsHost = document.getElementById("brain-pins");
  var railBtns = Array.prototype.slice.call(atlas.querySelectorAll("[data-region-btn]"));
  var panels = Array.prototype.slice.call(atlas.querySelectorAll("[data-region-panel]"));
  var regionLabel = document.getElementById("brain-region-label");
  var regionSub = document.getElementById("brain-region-sub");

  var xrayBtn = document.getElementById("atlas-xray");
  var pulseBtn = document.getElementById("atlas-pulse");
  var orbitBtn = document.getElementById("atlas-orbit");
  var resetBtn = document.getElementById("atlas-reset");
  var prevBtn = document.getElementById("atlas-prev");
  var nextBtn = document.getElementById("atlas-next");

  var REGIONS = [
    {
      id: "studio", num: "01", label: "Studio", lobe: "Prefrontal Cortex",
      pos: [0.34, 0.24, 0.88], yaw: -0.46, pitch: 0.18,
    },
    {
      id: "who", num: "02", label: "Who it's for", lobe: "Temporal Lobe",
      pos: [0.84, -0.14, 0.18], yaw: -1.28, pitch: 0.10,
    },
    {
      id: "how", num: "03", label: "Pipeline", lobe: "Parietal Crown",
      pos: [-0.36, 0.78, 0.12], yaw: 0.56, pitch: 0.52,
    },
    {
      id: "engines", num: "04", label: "Engines", lobe: "Cerebellum",
      pos: [0.38, -0.54, -0.64], yaw: -2.30, pitch: -0.10,
    },
    {
      id: "results", num: "05", label: "Benchmarks", lobe: "Occipital Lobe",
      pos: [-0.34, 0.16, -0.94], yaw: 2.58, pitch: 0.14,
    },
    {
      id: "why", num: "06", label: "Architecture", lobe: "Corpus Callosum",
      pos: [0.0, 0.16, -0.02], yaw: -0.82, pitch: 0.34,
    },
  ];
  var REGION_MAP = {};
  REGIONS.forEach(function (r, idx) { r.index = idx; REGION_MAP[r.id] = r; });

  // Anatomical 3D Brain Surface Sculptor
  function gyrus(x, y, z) {
    var g1 = Math.sin(x * 11.2 + Math.cos(z * 8.4) * 1.4) * Math.cos(y * 10.6 + z * 5.2);
    var g2 = Math.sin(z * 13.5 - y * 7.8 + Math.sin(x * 9.0)) * 0.55;
    return (g1 + g2) * 0.042;
  }

  // Maps spherical coordinates (u in [0,pi] top->bottom, v in [0,2pi]) onto one cerebral hemisphere
  function cortexPoint(side, u, v) {
    var su = Math.sin(u), cu = Math.cos(u);
    var cv = Math.cos(v), sv = Math.sin(v);
    // Base ellipsoid proportions: longer front-to-back (z), rounded height (y), paired left/right width (x)
    var lx = Math.abs(su * cv); // 0 on medial wall, 1 on lateral wall
    var y = cu;
    var z = su * sv;            // +1 frontal pole, -1 occipital pole

    // Anatomical shaping:
    // 1. Narrow slightly toward frontal and occipital poles
    var poleTaper = 1 - 0.18 * z * z;
    // 2. Flatten medial wall slightly and keep crisp longitudinal fissure cleft
    var medial = Math.pow(lx, 0.72);
    var x = side * (0.045 + medial * 0.76 * poleTaper);

    // 3. Dorsal arch + frontal overhang + occipital overhang over cerebellum
    var yy = y * 0.72 + 0.12;
    if (y < 0) {
      // Inferior surface rises in back (over cerebellum) and drops at temporal lobe
      var occipitalLift = Math.max(0, -z - 0.15) * 0.32;
      yy += occipitalLift * (-y);
    }

    // 4. Temporal lobe bulge (lateral, slightly forward-middle, lower)
    var tempMask = Math.exp(-Math.pow((z - 0.08) / 0.52, 2)) * Math.exp(-Math.pow((y + 0.36) / 0.34, 2)) * lx;
    x += side * tempMask * 0.17;
    yy -= tempMask * 0.18;

    // 5. Sylvian fissure (lateral sulcus) subtle inward crease above temporal lobe
    var sylvian = Math.exp(-Math.pow((y + 0.08 - z * 0.22) / 0.09, 2)) * Math.max(0, 1 - Math.abs(z - 0.18) * 1.4) * lx;
    x -= side * sylvian * 0.09;

    // 6. Central sulcus subtle diagonal crease
    var central = Math.exp(-Math.pow((z - 0.05 + y * 0.28) / 0.075, 2)) * Math.max(0, y + 0.15) * lx;

    var zz = z * 1.06;

    // 7. Organic gyri & sulci folds
    var disp = gyrus(x, yy, zz) - central * 0.045;
    var r = Math.hypot(x, yy, zz) || 1;
    x += (x / r) * disp;
    yy += (yy / r) * disp;
    zz += (zz / r) * disp;

    return [x, yy, zz];
  }

  // Cerebellum point (tucked under occipital lobes)
  function cerebellumPoint(side, u, v) {
    var su = Math.sin(u), cu = Math.cos(u);
    var cv = Math.cos(v), sv = Math.sin(v);
    var x = side * (0.04 + Math.abs(su * cv) * 0.44);
    var y = -0.52 + cu * 0.23;
    var z = -0.62 + su * sv * 0.30;
    // Fine horizontal folia ridges
    var folia = Math.sin(y * 64) * 0.014;
    return [x + side * folia, y, z + folia];
  }

  // Brainstem point (pons + medulla)
  function stemPoint(t, ang) {
    // t: 0 (upper midbrain/pons) -> 1 (lower medulla)
    var r = 0.155 * (1 - 0.36 * t) + Math.exp(-Math.pow((t - 0.24) / 0.18, 2)) * 0.045;
    var x = Math.cos(ang) * r;
    var z = -0.18 - t * 0.12 + Math.sin(ang) * r * (1 + (t < 0.4 ? 0.25 : 0));
    var y = -0.34 - t * 0.62;
    return [x, y, z];
  }

  // Classify a 3D point to nearest Vixana region for lobe-specific highlighting
  function nearestRegion(pt) {
    var best = 0, bestD = 1e9;
    for (var i = 0; i < REGIONS.length; i++) {
      var rp = REGIONS[i].pos;
      var d = Math.hypot(pt[0] - rp[0], pt[1] - rp[1], pt[2] - rp[2]);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  // Build 3D curve collections
  var cortexCurves = [];
  var cerebellumCurves = [];
  var stemCurves = [];
  var tractCurves = [];
  var pulses = [];

  function buildGeometry() {
    var side, i, j, pts, u, v, mid;
    // 1. Cerebral cortex engraved meridian + gyral ribbons on both hemispheres
    for (side = -1; side <= 1; side += 2) {
      // Longitudinal cortical contours (flowing front-to-back like engraved sulci)
      for (i = 0; i < 15; i++) {
        pts = [];
        var phi = (i + 0.5) / 15 * Math.PI * 0.88 + 0.08;
        for (j = 0; j <= 42; j++) {
          var theta = (j / 42) * Math.PI * 2;
          // Add gentle organic wave so lines read like cortical folds, not rigid latitude circles
          var uW = phi + Math.sin(theta * 3 + i * 1.1) * 0.055;
          pts.push(cortexPoint(side, Math.max(0.06, Math.min(Math.PI - 0.06, uW)), theta));
        }
        mid = pts[Math.floor(pts.length / 2)];
        cortexCurves.push({ pts: pts, kind: "lat", side: side, region: nearestRegion(mid) });
      }
      // Transverse gyral arches sweeping medial -> lateral
      for (i = 0; i < 14; i++) {
        pts = [];
        var baseV = (i / 14) * Math.PI * 2;
        for (j = 0; j <= 30; j++) {
          u = 0.10 + (j / 30) * (Math.PI - 0.24);
          v = baseV + Math.sin(u * 4 + i * 0.9) * 0.14;
          pts.push(cortexPoint(side, u, v));
        }
        mid = pts[Math.floor(pts.length / 2)];
        cortexCurves.push({ pts: pts, kind: "lon", side: side, region: nearestRegion(mid) });
      }
      // Cerebellum fine horizontal folia
      for (i = 0; i < 9; i++) {
        pts = [];
        u = 0.22 + (i / 8) * (Math.PI - 0.44);
        for (j = 0; j <= 26; j++) {
          v = (j / 26) * Math.PI * 2;
          pts.push(cerebellumPoint(side, u, v));
        }
        cerebellumCurves.push({ pts: pts, region: REGION_MAP.engines.index });
      }
    }

    // 2. Brainstem rings & longitudinal tracts
    for (i = 0; i < 7; i++) {
      pts = [];
      var t = i / 6;
      for (j = 0; j <= 20; j++) pts.push(stemPoint(t, (j / 20) * Math.PI * 2));
      stemCurves.push({ pts: pts, region: REGION_MAP.engines.index });
    }
    for (i = 0; i < 8; i++) {
      pts = [];
      var ang = (i / 8) * Math.PI * 2;
      for (j = 0; j <= 10; j++) pts.push(stemPoint(j / 10, ang));
      stemCurves.push({ pts: pts, region: REGION_MAP.engines.index });
    }

    // 3. Internal white-matter neural fiber tracts connecting all 6 Vixana lobes through the deep core
    var core = REGION_MAP.why.pos;
    for (i = 0; i < REGIONS.length; i++) {
      for (j = i + 1; j < REGIONS.length; j++) {
        var a = REGIONS[i].pos, b = REGIONS[j].pos;
        // Draw 2 curved association fibers per pair passing gently through the inner white matter
        for (var k = 0; k < 2; k++) {
          var lift = (k === 0 ? 0.22 : -0.12);
          var ctrl = [
            (a[0] + b[0]) * 0.34 + core[0] * 0.32,
            (a[1] + b[1]) * 0.34 + core[1] * 0.32 + lift,
            (a[2] + b[2]) * 0.34 + core[2] * 0.32,
          ];
          var curvePts = [];
          for (var s = 0; s <= 24; s++) {
            var ft = s / 24, u1 = 1 - ft;
            curvePts.push([
              u1 * u1 * a[0] + 2 * u1 * ft * ctrl[0] + ft * ft * b[0],
              u1 * u1 * a[1] + 2 * u1 * ft * ctrl[1] + ft * ft * b[1],
              u1 * u1 * a[2] + 2 * u1 * ft * ctrl[2] + ft * ft * b[2],
            ]);
          }
          tractCurves.push({ pts: curvePts, from: i, to: j });
        }
      }
    }
  }
  buildGeometry();

  // State
  var activeId = "studio";
  var activeIndex = 0;
  var xray = false;
  var pulsesOn = motion;
  var autoOrbit = motion;
  var yaw = -0.62, pitch = 0.20;
  var targetYaw = yaw, targetPitch = pitch;
  var focusActive = false;
  var dragging = false, dragX = 0, dragY = 0, velYaw = 0, velPitch = 0;
  var W = 0, H = 0, scale = 220, cx = 0, cy = 0;
  var visible = true, raf = 0, last = 0;
  var pinEls = [];

  // Create interactive 3D HTML hotspot pins overlaid on the canvas (keyboard + click accessible)
  if (pinsHost) {
    REGIONS.forEach(function (r) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "brain-pin";
      btn.setAttribute("data-pin", r.id);
      btn.setAttribute("aria-label", r.num + " " + r.label + " — " + r.lobe);
      btn.innerHTML = '<span class="pin-dot" aria-hidden="true"></span><span class="pin-tag">' +
        '<b>' + r.num + '</b> ' + r.label + '</span>';
      btn.addEventListener("click", function () { selectRegion(r.id, true); });
      pinsHost.appendChild(btn);
      pinEls.push({ region: r, el: btn });
    });
  }

  function project(pt) {
    // Rotate around Y (yaw), then around X (pitch)
    var cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var x1 = pt[0] * cyaw - pt[2] * syaw;
    var z1 = pt[0] * syaw + pt[2] * cyaw;
    var y2 = pt[1] * cp - z1 * sp;
    var z2 = pt[1] * sp + z1 * cp;
    var persp = 3.8 / (3.8 - z2);
    return {
      x: cx + x1 * scale * persp,
      y: cy - y2 * scale * persp,
      z: z2,
      persp: persp,
    };
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var rect = canvas.getBoundingClientRect();
    W = rect.width; H = rect.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W * 0.5;
    cy = H * 0.50;
    scale = Math.min(W, H) * 0.36;
  }

  function stroke3DCurve(pts, baseAlpha, width, activeBoost) {
    var n = pts.length;
    if (n < 2) return;
    // Draw in small depth-shaded segments so front folds are crisp deep black and back folds recede delicately
    for (var i = 0; i < n - 1; i++) {
      var a = project(pts[i]), b = project(pts[i + 1]);
      var z = (a.z + b.z) * 0.5; // roughly -1.1 .. +1.1
      var depth = Math.max(0.05, Math.min(1, (z + 1.05) / 2.05));
      var alpha = baseAlpha * (0.14 + 0.86 * Math.pow(depth, 1.35)) * activeBoost;
      if (alpha < 0.025) continue;
      ctx.strokeStyle = "rgba(10,10,10," + Math.min(0.95, alpha).toFixed(3) + ")";
      ctx.lineWidth = width * (0.65 + 0.55 * depth);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  function spawnPulse(preferRegion) {
    var pool = tractCurves;
    if (preferRegion != null) {
      var matching = tractCurves.filter(function (c) { return c.from === preferRegion || c.to === preferRegion; });
      if (matching.length) pool = matching;
    }
    var curve = pool[(Math.random() * pool.length) | 0];
    pulses.push({
      curve: curve,
      t: 0,
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: 0.45 + Math.random() * 0.45,
    });
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Subtle anatomical crosshair / compass ring behind the brain
    var ringR = scale * 1.18;
    ctx.strokeStyle = "rgba(10,10,10,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Update camera rotation (smooth spring focus, drag inertia, or gentle auto-orbit)
    if (!dragging) {
      if (focusActive) {
        // Shortest angular distance for yaw
        var dy = targetYaw - yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        var dp = targetPitch - pitch;
        yaw += dy * Math.min(1, dt * 5.2);
        pitch += dp * Math.min(1, dt * 5.2);
        if (Math.abs(dy) < 0.008 && Math.abs(dp) < 0.008) focusActive = false;
      } else {
        yaw += velYaw;
        pitch += velPitch;
        velYaw *= Math.pow(0.05, dt);
        velPitch *= Math.pow(0.05, dt);
        if (autoOrbit && motion) yaw += dt * 0.18;
      }
      pitch = Math.max(-0.85, Math.min(0.85, pitch));
    }

    var cortexAlpha = xray ? 0.16 : 0.46;
    var tractAlpha = xray ? 0.44 : 0.12;
    var i, c;

    // 1. Internal white-matter neural tracts
    for (i = 0; i < tractCurves.length; i++) {
      c = tractCurves[i];
      var connected = c.from === activeIndex || c.to === activeIndex;
      stroke3DCurve(c.pts, connected ? Math.max(tractAlpha, 0.30) : tractAlpha, connected ? 1.05 : 0.65, 1);
    }

    // 2. Cerebral cortex gyri/sulci contours
    for (i = 0; i < cortexCurves.length; i++) {
      c = cortexCurves[i];
      var isAct = c.region === activeIndex;
      var boost = isAct ? (xray ? 1.4 : 1.55) : (xray ? 0.72 : 0.85);
      stroke3DCurve(c.pts, cortexAlpha, isAct ? 1.15 : 0.8, boost);
    }

    // 3. Cerebellum folia
    for (i = 0; i < cerebellumCurves.length; i++) {
      c = cerebellumCurves[i];
      var isCer = activeIndex === REGION_MAP.engines.index;
      stroke3DCurve(c.pts, xray ? 0.22 : 0.56, isCer ? 1.15 : 0.8, isCer ? 1.5 : 0.9);
    }

    // 4. Brainstem
    for (i = 0; i < stemCurves.length; i++) {
      stroke3DCurve(stemCurves[i].pts, xray ? 0.18 : 0.42, 0.75, 0.9);
    }

    // 5. Active lobe highlight aura (subtle crisp ink rings around the active region coordinate)
    var actProj = project(REGIONS[activeIndex].pos);
    var pulseR = 14 + (motion ? Math.sin(performance.now() * 0.004) * 4 : 0);
    ctx.strokeStyle = "rgba(10,10,10,0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(actProj.x, actProj.y, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    // 6. Live neural impulses travelling along internal tracts
    if (pulsesOn && motion) {
      if (pulses.length < (xray ? 22 : 12) && Math.random() < dt * 8) {
        spawnPulse(Math.random() < 0.65 ? activeIndex : null);
      }
      for (i = pulses.length - 1; i >= 0; i--) {
        var q = pulses[i];
        q.t += dt * q.speed;
        if (q.t >= 1) { pulses.splice(i, 1); continue; }
        var pts = q.curve.pts;
        var idxF = (q.dir > 0 ? q.t : 1 - q.t) * (pts.length - 1);
        var i0 = Math.floor(idxF), i1 = Math.min(pts.length - 1, i0 + 1);
        var f = idxF - i0;
        var pos3 = [
          pts[i0][0] + (pts[i1][0] - pts[i0][0]) * f,
          pts[i0][1] + (pts[i1][1] - pts[i0][1]) * f,
          pts[i0][2] + (pts[i1][2] - pts[i0][2]) * f,
        ];
        var pp = project(pos3);
        var pAlpha = Math.sin(q.t * Math.PI) * (xray ? 0.95 : 0.75);
        ctx.fillStyle = "rgba(10,10,10," + pAlpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, 2.2 * pp.persp, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 7. Position HTML hotspot pins cleanly in 2D screen space (flip tag left when near right edge so nothing clips)
    for (i = 0; i < pinEls.length; i++) {
      var item = pinEls[i];
      var pr = project(item.region.pos);
      var isFront = pr.z > -0.25 || item.region.id === activeId || xray;
      item.el.style.transform = "translate(" + pr.x.toFixed(1) + "px," + pr.y.toFixed(1) + "px)";
      item.el.style.opacity = item.region.id === activeId ? "1" : (isFront ? "0.9" : "0.28");
      item.el.style.zIndex = item.region.id === activeId ? "12" : String(Math.round((pr.z + 2) * 3));
      item.el.classList.toggle("is-active", item.region.id === activeId);
      item.el.classList.toggle("pin-left", pr.x > W * 0.56);
    }
  }

  function frame(now) {
    raf = 0;
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    draw(dt);
    if (visible && (motion || dragging || focusActive)) {
      raf = requestAnimationFrame(frame);
    }
  }

  function kick() {
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  // ---------- Region selection & UI sync ----------
  function selectRegion(id, focusCamera) {
    var reg = REGION_MAP[id];
    if (!reg) return;
    activeId = reg.id;
    activeIndex = reg.index;

    if (regionLabel) regionLabel.textContent = reg.num + " · " + reg.lobe;
    if (regionSub) regionSub.textContent = reg.label;

    railBtns.forEach(function (b) {
      var on = b.getAttribute("data-region-btn") === id;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
      if (on && window.innerWidth <= 1180 && b.scrollIntoView) {
        b.scrollIntoView({ behavior: "auto", inline: "nearest", block: "nearest" });
      }
    });
    panels.forEach(function (p) {
      var on = p.getAttribute("data-region-panel") === id;
      p.hidden = !on;
      if (on) {
        p.classList.remove("panel-enter");
        void p.offsetWidth;
        p.classList.add("panel-enter");
      }
    });

    if (focusCamera) {
      targetYaw = reg.yaw;
      targetPitch = reg.pitch;
      focusActive = true;
      // Fire a burst of neural pulses toward the selected region
      if (pulsesOn && motion) {
        for (var k = 0; k < 6; k++) spawnPulse(reg.index);
      }
      // Architecture lobe highlights internal convergence clearly
      if (id === "why" && !xray) {
        setXray(true, true);
      } else if (id !== "why" && autoXray) {
        setXray(false, true);
      }
    }
    kick();
  }

  var autoXray = false;
  function setXray(on, isAuto) {
    xray = on;
    autoXray = !!isAuto && on;
    if (xrayBtn) xrayBtn.setAttribute("aria-pressed", xray ? "true" : "false");
    kick();
  }

  railBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      selectRegion(btn.getAttribute("data-region-btn"), true);
    });
  });

  if (xrayBtn) xrayBtn.addEventListener("click", function () { setXray(!xray, false); });
  if (pulseBtn) {
    pulseBtn.setAttribute("aria-pressed", pulsesOn ? "true" : "false");
    pulseBtn.addEventListener("click", function () {
      pulsesOn = !pulsesOn;
      pulseBtn.setAttribute("aria-pressed", pulsesOn ? "true" : "false");
      if (!pulsesOn) pulses = [];
      kick();
    });
  }
  if (orbitBtn) {
    orbitBtn.setAttribute("aria-pressed", autoOrbit ? "true" : "false");
    orbitBtn.addEventListener("click", function () {
      autoOrbit = !autoOrbit;
      orbitBtn.setAttribute("aria-pressed", autoOrbit ? "true" : "false");
      kick();
    });
  }
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      setXray(false, false);
      targetYaw = -0.62;
      targetPitch = 0.20;
      focusActive = true;
      kick();
    });
  }
  if (prevBtn) {
    prevBtn.addEventListener("click", function () {
      var idx = (activeIndex - 1 + REGIONS.length) % REGIONS.length;
      selectRegion(REGIONS[idx].id, true);
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener("click", function () {
      var idx = (activeIndex + 1) % REGIONS.length;
      selectRegion(REGIONS[idx].id, true);
    });
  }

  // Pointer drag-to-rotate on the 3D stage
  var stage = canvas.parentElement;
  stage.addEventListener("pointerdown", function (e) {
    if (e.target.closest("button")) return;
    dragging = true;
    focusActive = false;
    dragX = e.clientX;
    dragY = e.clientY;
    velYaw = 0; velPitch = 0;
    stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
    stage.classList.add("is-dragging");
    kick();
  });
  stage.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    var dx = e.clientX - dragX, dy = e.clientY - dragY;
    dragX = e.clientX; dragY = e.clientY;
    velYaw = dx * 0.0075;
    velPitch = dy * 0.0075;
    yaw += velYaw;
    pitch = Math.max(-0.85, Math.min(0.85, pitch + velPitch));
    kick();
  });
  function stopDrag() {
    dragging = false;
    stage.classList.remove("is-dragging");
  }
  stage.addEventListener("pointerup", stopDrag);
  stage.addEventListener("pointercancel", stopDrag);

  // Keyboard shortcuts when Brain Atlas is in view (1-6 select lobes, X toggles X-ray, R resets, arrows step)
  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key >= "1" && e.key <= "6") {
      selectRegion(REGIONS[Number(e.key) - 1].id, true);
    } else if (e.key === "x" || e.key === "X") {
      setXray(!xray, false);
    } else if (e.key === "r" || e.key === "R") {
      resetBtn && resetBtn.click();
    }
  });

  // Wire navigation hash links (#studio, #who, #how, #engines, #results, #why) directly to the 3D Brain lobes!
  function handleHash(scrollToAtlas) {
    var h = (location.hash || "").replace(/^#/, "");
    if (REGION_MAP[h]) {
      selectRegion(h, true);
      if (scrollToAtlas) atlas.scrollIntoView({ behavior: motion ? "smooth" : "auto", block: "start" });
    }
  }
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    var target = a.getAttribute("href").slice(1);
    if (!REGION_MAP[target]) return;
    a.addEventListener("click", function (e) {
      e.preventDefault();
      history.replaceState(null, "", "#" + target);
      selectRegion(target, true);
      atlas.scrollIntoView({ behavior: motion ? "smooth" : "auto", block: "start" });
    });
  });
  window.addEventListener("hashchange", function () { handleHash(true); });

  // ---------- Interactive Smart Widgets inside the Inspector Panels ----------

  // 1. Who It's For — interactive role selector
  var roleTabs = Array.prototype.slice.call(atlas.querySelectorAll("[data-role-tab]"));
  var roleCards = Array.prototype.slice.call(atlas.querySelectorAll("[data-role-panel]"));
  roleTabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      var id = tab.getAttribute("data-role-tab");
      roleTabs.forEach(function (t) { t.setAttribute("aria-selected", t === tab ? "true" : "false"); });
      roleCards.forEach(function (c) { c.hidden = c.getAttribute("data-role-panel") !== id; });
    });
  });

  // 2. Pipeline — interactive 5-step animated stepper
  var stepBtns = Array.prototype.slice.call(atlas.querySelectorAll("[data-pipe-btn]"));
  var stepPanels = Array.prototype.slice.call(atlas.querySelectorAll("[data-pipe-panel]"));
  var pipeBar = document.getElementById("pipe-bar");
  var pipeIdx = 0;
  function setPipe(idx) {
    pipeIdx = idx;
    stepBtns.forEach(function (b, i) {
      b.setAttribute("aria-selected", i === idx ? "true" : "false");
      b.classList.toggle("is-done", i < idx);
    });
    stepPanels.forEach(function (p, i) { p.hidden = i !== idx; });
    if (pipeBar) pipeBar.style.width = ((idx + 1) / stepBtns.length * 100) + "%";
  }
  stepBtns.forEach(function (b, i) {
    b.addEventListener("click", function () { setPipe(i); });
  });
  if (stepBtns.length) setPipe(0);

  // 3. Engines — interactive GPU/CPU hardware tier switcher
  var tierBtns = Array.prototype.slice.call(atlas.querySelectorAll("[data-tier-btn]"));
  var tierPanels = Array.prototype.slice.call(atlas.querySelectorAll("[data-tier-panel]"));
  var tierMeter = document.getElementById("tier-meter");
  var TIER_FILL = { cpu: 22, compact: 48, medium: 74, large: 100 };
  tierBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      var key = b.getAttribute("data-tier-btn");
      tierBtns.forEach(function (t) { t.setAttribute("aria-selected", t === b ? "true" : "false"); });
      tierPanels.forEach(function (p) { p.hidden = p.getAttribute("data-tier-panel") !== key; });
      if (tierMeter) tierMeter.style.width = (TIER_FILL[key] || 48) + "%";
    });
  });

  // Keep the fixed home top bar crisp opaque white once scrolled past the hero
  var topBar = document.querySelector(".home-editorial .ed-bar");
  if (topBar) {
    var syncBar = function () { topBar.classList.toggle("is-scrolled", window.scrollY > 40); };
    syncBar();
    window.addEventListener("scroll", syncBar, { passive: true });
  }

  // Initialize & observe visibility/resize
  resize();
  selectRegion(REGION_MAP[(location.hash || "").slice(1)] ? location.hash.slice(1) : "studio", false);
  if (!motion) draw(0);
  else kick();

  if (window.ResizeObserver) new ResizeObserver(function () { resize(); draw(0); }).observe(stage);
  else window.addEventListener("resize", function () { resize(); draw(0); });

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting && !document.hidden;
      if (visible && motion) kick();
    }).observe(atlas);
  }
  document.addEventListener("visibilitychange", function () {
    visible = !document.hidden;
    if (visible && motion) kick();
  });
})();
