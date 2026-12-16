// The hero's moving picture, drawn on a canvas: fine ink lines flow in from every side of the screen (many models),
// gather into the three tines on each arm of the V and run down to its vertex (one answer). The V then solidifies
// and the rest of the name wipes in (CSS, timed to match). Afterwards the strings remain visibly connected to the V
// while ink pulses keep travelling along them. Supports both dark (white ink) and light/editorial (black ink) heroes.
(function () {
  "use strict";

  var hero = document.querySelector(".hero");
  var canvas = hero && hero.querySelector(".hero-flow");
  var word = hero && hero.querySelector(".statement-word");
  if (!canvas || !word || !canvas.getContext || !word.getAttribute("data-v")) return;

  var ctx = canvas.getContext("2d");
  var motion = document.documentElement.classList.contains("motion");
  var light = hero.getAttribute("data-theme") === "light";
  var INK = light ? "0,0,0" : "255,255,255";
  var V = word.getAttribute("data-v").split(" ").map(Number);
  var TINE_ATTR = word.getAttribute("data-tines");
  var TINES = TINE_ATTR
    ? TINE_ATTR.trim().split(/\s+/).map(function (pair) { return pair.split(",").map(Number); })
    : null;
  var VB = word.viewBox.baseVal;

  // timeline, seconds from the start of the CSS sequence
  var DRAW_FROM = 0.0, DRAW_SPREAD = 0.45, DRAW_TIME = 0.95;   // each string draws itself into the V, staggered
  var DIM_AT = 1.65, DIM_TIME = 1.2, DIM_TO = light ? 0.44 : 0.32;
  var PULSES_AT = 1.9;                                          // pulses start travelling along the strings

  var W = 0, H = 0, lines = [], pulses = [], P = { x: 0, y: 0 }, glow = 0;
  var pointer = null, inside = false, lamp = 0;
  var t0 = null, last = 0, raf = 0, visible = true;

  function random(seed) { // fixed PRNG so every visit draws the same balanced composition
    return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  }

  function bezier(a, b, c, d, t) {
    var u = 1 - t;
    return {
      x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
      y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
    };
  }

  // One string: from an off-screen origin S, sweeping smoothly into the top of a V tine at T tangent to the arm, then down to P.
  function makeLine(T, side, rnd) {
    var r = rnd(), S;
    if (r < 0.50) {
      // sweep in from the left or right viewport edge (upper and mid-lower flanks for graceful silk arcs)
      S = { x: side ? W + 40 : -40, y: H * (0.04 + 0.80 * rnd()) };
    } else if (r < 0.92) {
      // sweep down from the top edge
      S = { x: side ? W * (0.26 + 0.74 * rnd()) : W * 0.58 * rnd(), y: -40 };
    } else {
      // wide outer lower corners only (far from the V horizontally so curves stay sweeping, never hairpins)
      S = { x: side ? W * (0.82 + 0.22 * rnd()) : W * (-0.04 + 0.16 * rnd()), y: H + 40 };
    }
    var dx = P.x - T.x, dy = P.y - T.y, dl = Math.hypot(dx, dy) || 1;
    var dir = { x: dx / dl, y: dy / dl };
    var reach = Math.hypot(T.x - S.x, T.y - S.y) || 1;
    var c2 = { x: T.x - dir.x * (0.34 * reach + 36), y: T.y - dir.y * (0.34 * reach + 36) };
    // Keep control point c1 sweeping smoothly outward rather than doubling back over c2
    var bend = (rnd() - 0.5) * 0.34 * reach;
    var c1 = {
      x: S.x + (c2.x - S.x) * 0.42 - ((c2.y - S.y) / reach) * bend,
      y: Math.min(S.y + (c2.y - S.y) * 0.42 + ((c2.x - S.x) / reach) * bend, T.y - 20),
    };
    var pts = [], n = 56, i;
    for (i = 0; i <= n; i++) pts.push(bezier(S, c1, c2, T, i / n));
    for (i = 1; i <= 10; i++) pts.push({ x: T.x + (dx * i) / 10, y: T.y + (dy * i) / 10 });
    var cum = [0];
    for (i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    return {
      pts: pts,
      cum: cum,
      len: cum[cum.length - 1],
      inV: cum[n] / cum[cum.length - 1],
      delay: DRAW_FROM + DRAW_SPREAD * rnd(),
      alpha: light ? (0.45 + 0.45 * rnd()) : (0.32 + 0.5 * rnd()),
      width: light ? (0.55 + 0.6 * rnd()) : (0.55 + 0.6 * rnd()),
    };
  }

  function layout() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var hr = hero.getBoundingClientRect(), wr = word.getBoundingClientRect();
    W = hr.width; H = hr.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var k = wr.width / VB.width;
    var rnd = random(17);
    lines = [];

    if (TINES) {
      // Exact tine geometry: data-v="vLeft vWidth vTop vBottom", data-tines="a0,a1 b0,b1 c0,c1"
      var vLeft = wr.left - hr.left + (V[0] - VB.x) * k;
      var vw = V[1] * k;
      var vTop = wr.top - hr.top + (V[2] - VB.y) * k;
      var vBottom = wr.top - hr.top + (V[3] - VB.y) * k;
      P = { x: vLeft + vw / 2, y: vBottom };

      for (var side = 0; side < 2; side++) {
        for (var ti = 0; ti < TINES.length; ti++) {
          var t0x = TINES[ti][0] * k, t1x = TINES[ti][1] * k;
          var span = t1x - t0x;
          // Distribute strings across each tine proportionally to its width (always at least 3 points per tine)
          var count = Math.max(3, Math.round(span / Math.max(1.8, vw / 64)));
          count = Math.min(count, 6);
          for (var c = 0; c < count; c++) {
            var frac = (c + 0.5) / count;
            var offset = t0x + span * frac;
            var T = { x: side ? vLeft + vw - offset : vLeft + offset, y: vTop };
            lines.push(makeLine(T, side, rnd));
            if (c % 2 === 0) lines.push(makeLine(T, side, rnd));
          }
        }
      }
    } else {
      // Legacy fallback: data-v="left width arm slit"
      var left = wr.left - hr.left + V[0] * k, top = wr.top - hr.top;
      var vw2 = V[1] * k, arm = V[2] * k, slit = V[3] * k;
      P = { x: left + vw2 / 2, y: top + VB.height * k };
      var step = Math.max(1.7, arm / 21);
      for (var s2 = 0; s2 < 2; s2++) {
        for (var a = step / 2; a < arm; a += step) {
          if (Math.abs(a - arm / 3) < slit / 2 + step * 0.35 || Math.abs(a - 2 * arm / 3) < slit / 2 + step * 0.35) continue;
          var T2 = { x: s2 ? left + vw2 - a : left + a, y: top };
          lines.push(makeLine(T2, s2, rnd), makeLine(T2, s2, rnd));
        }
      }
    }
  }

  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  function pointAt(line, d) {
    var cum = line.cum, lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (cum[mid] < d) lo = mid; else hi = mid; }
    var f = (d - cum[lo]) / ((cum[hi] - cum[lo]) || 1), a = line.pts[lo], b = line.pts[hi];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, i: hi };
  }

  function strokeTo(line, d) {
    var pts = line.pts, end = pointAt(line, d);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < end.i; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    return end;
  }

  function draw(t, dt) {
    ctx.clearRect(0, 0, W, H);
    var dim = 1 - (1 - DIM_TO) * ease(clamp((t - DIM_AT) / DIM_TIME));
    ctx.lineCap = "round";
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i], p = ease(clamp((t - L.delay) / DRAW_TIME));
      if (p <= 0) continue;
      ctx.strokeStyle = "rgba(" + INK + "," + (L.alpha * dim).toFixed(3) + ")";
      ctx.lineWidth = L.width;
      var tip = strokeTo(L, p * L.len);
      if (p < 1) {
        ctx.fillStyle = "rgba(" + INK + ",0.85)";
        ctx.beginPath(); ctx.arc(tip.x, tip.y, 1.35, 0, 6.2832); ctx.fill();
      }
    }
    if (!motion || t < PULSES_AT) return;

    // Pointer proximity darkens (on white) or brightens (on black) nearby strings
    lamp += ((inside ? 1 : 0) - lamp) * Math.min(1, dt * 4);
    if (lamp > 0.01 && pointer) {
      var lg = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 220);
      lg.addColorStop(0, "rgba(" + INK + "," + ((light ? 0.65 : 0.75) * lamp).toFixed(3) + ")");
      lg.addColorStop(1, "rgba(" + INK + ",0)");
      ctx.strokeStyle = lg;
      ctx.lineWidth = light ? 0.95 : 1;
      for (var m = 0; m < lines.length; m++) strokeTo(lines[m], lines[m].len);
    }

    // Ink pulses travelling along the strings into the V
    if (pulses.length < 22 && Math.random() < dt * 8) {
      pulses.push({ line: lines[(Math.random() * lines.length) | 0], s: 0, speed: 0.32 + Math.random() * 0.22 });
    }
    ctx.lineWidth = light ? 1.25 : 1.3;
    for (var j = pulses.length - 1; j >= 0; j--) {
      var q = pulses[j], Lq = q.line;
      q.s += dt * q.speed;
      var head = q.s * Lq.len;
      if (q.s >= Lq.inV) { pulses.splice(j, 1); glow = Math.min(1, glow + 0.2); continue; }
      for (var seg = 0; seg < 6; seg++) {
        var a = pointAt(Lq, Math.max(0, head - (seg + 1) * 12));
        var b = pointAt(Lq, Math.max(0, head - seg * 12));
        ctx.strokeStyle = "rgba(" + INK + "," + ((light ? 0.78 : 0.85) * (1 - seg / 6)).toFixed(3) + ")";
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }

    // Subtle resonance at the V's vertex on dark backgrounds (kept clean on pure white paper)
    glow *= Math.pow(0.25, dt);
    if (!light && glow > 0.01) {
      var g = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, 38);
      g.addColorStop(0, "rgba(" + INK + "," + (0.22 * glow).toFixed(3) + ")");
      g.addColorStop(1, "rgba(" + INK + ",0)");
      ctx.fillStyle = g;
      ctx.fillRect(P.x - 38, P.y - 38, 76, 76);
    }
  }

  function frame(now) {
    raf = 0;
    if (t0 === null) t0 = now;
    var t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    draw(t, dt);
    if (visible) raf = requestAnimationFrame(frame);
  }

  function start() {
    var anim = word.querySelector(".word-v");
    var running = anim && anim.getAnimations ? anim.getAnimations()[0] : null;
    t0 = running && running.startTime != null ? running.startTime : null;
    if (motion) raf = requestAnimationFrame(frame);
    else draw(DIM_AT + DIM_TIME, 0);
  }

  layout();
  start();

  var pending = 0;
  function relayout() {
    if (pending) return;
    pending = requestAnimationFrame(function () {
      pending = 0;
      layout();
      pulses = [];
      if (!motion) draw(DIM_AT + DIM_TIME, 0);
    });
  }
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(hero);
  else window.addEventListener("resize", relayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);

  if (motion && window.matchMedia("(hover: hover)").matches) {
    hero.addEventListener("pointermove", function (e) {
      var r = hero.getBoundingClientRect();
      pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      inside = true;
    });
    hero.addEventListener("pointerleave", function () { inside = false; });
  }

  function setVisible(v) {
    visible = v;
    if (v && motion && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) { setVisible(entries[0].isIntersecting && !document.hidden); }).observe(hero);
  }
  document.addEventListener("visibilitychange", function () { setVisible(!document.hidden); });
})();
