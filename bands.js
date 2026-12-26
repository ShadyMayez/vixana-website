// The six bands below the scroll story, each made a scene of its own, like the hero and the story:
//   - the scene waits for the visitor: it fills the screen and, where it fits, holds still for a moment (sticky) while
//     its entrance plays;
//   - behind it, a field of fine parallel strings (the same art as the last band's background) draws itself in and keeps
//     moving with a flow of its own: a climb for the benchmarks, a stream through four stations for the lifecycle, a
//     funnel for the method, a fan for the hardware, ripples for the download, a slow drift for the questions;
//   - the heading settles letter by letter, the text and cards come in from the sides, numbers count up.
// Runs only where motion is welcome (the .motion class set in the page head); otherwise the bands stay as they are.
(function () {
  "use strict";

  var root = document.documentElement;
  if (!root.classList.contains("motion") || !window.IntersectionObserver) return;
  var story = document.querySelector(".story");
  var bands = Array.prototype.filter.call(document.querySelectorAll("main > section.sp-band"), function (s) {
    return story && (story.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  if (!bands.length) return;

  var GLYPHS = "abcdefghkmnoprstuvxyz0123456789";
  function ease(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }

  /* ---------- the string fields (drawn only while on screen) ---------- */
  // y + F(x, y) = k * gap draws string k; each scene has its own F. Strings are antialiased in screen space (fwidth).
  var FLOWS = [
    // 0 benchmarks: strings climb to the right, like the accuracy curve, with a slow swell passing through
    "f = -H * .2 * u * u * (1. - .35 * v) + 34. * sin(u * 5. + v * 3. - t * .35) + 80. * bump(p, vec2(.66 + .05 * sin(t * .2), .38), .2);",
    // 1 lifecycle: one stream, pinched at the gaps between the four steps, with a wave running from Model to Server
    "float yc = H * .66; f = (y - yc) * .75 * (bx(u - .25, .045) + bx(u - .5, .045) + bx(u - .75, .045)) + 16. * sin(u * 16. - t * 1.1 + v * 4.);",
    // 2 method: noisy strings on the left are drawn through a funnel and leave it calm and parallel
    "f = (y - H * .5) * 1.25 * bx(u - .48, .16) + (1. - smoothstep(.3, .5, u)) * 38. * sin(u * 11. + v * 9. - t * .7);",
    // 3 hardware: the strings fan out from the bottom left, breathing, like the fanned cards
    "f = -(y - H * 1.05) * .62 * smoothstep(0., 1., u) * (1. + .08 * sin(t * .4)) + 20. * sin(u * 4. + v * 2. - t * .3);",
    // 4 download: ripples spread from two points and cross, like the last band's art
    "vec2 q = p * vec2(A, 1.); f = 26. * sin(length(q - vec2(.5 * A, .3)) * 22. - t * 1.1) * exp(-length(q - vec2(.5 * A, .3)) * 1.1) + 22. * sin(length(q - vec2(.15 * A, .85)) * 16. - t * .8);",
    // 5 questions: a slow drift, two waves and a soft hill that wanders
    "f = 64. * sin(2.2 * u + 1.4 * v + t * .18) + 30. * sin(5.1 * u - 2.3 * v - t * .27) + 76. * bump(p, vec2(.22 + .1 * sin(t * .1), .58), .26);"
  ];
  function shader(flow) {
    return `#version 300 es
    precision highp float;
    uniform vec2 uSize; uniform float uT, uAppear, uGap, uInk, uDpr, uFromRight; uniform vec4 uVeil;
    out vec4 o;
    float bump(vec2 p, vec2 c, float r) { vec2 d = p - c; return exp(-dot(d, d) / (r * r)); }
    float bx(float d, float r) { return exp(-d * d / (r * r)); }
    float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
    void main() {
      vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;   // css pixels, y down
      float W = uSize.x, H = uSize.y, A = W / H, x = px.x, y = px.y, u = x / W, v = y / H, t = uT, f = 0.;
      vec2 p = vec2(u, v);
      ${flow}
      float ph = (y + f) / uGap;
      float d = (.5 - abs(fract(ph) - .5)) / max(fwidth(ph), 1e-4);          // device pixels to the nearest string
      float line = 1. - smoothstep(.4 * uDpr, 1.3 * uDpr, d);
      // strings draw themselves in along x, each a little after its neighbour
      float k = floor(ph + .5), s = uFromRight > .5 ? 1. - u : u;
      float shown = smoothstep(0., .04, uAppear * 1.35 - hash(k) * .35 - s);
      float edge = smoothstep(0., .1, v) * smoothstep(1., .9, v);
      vec2 dv = (px - uVeil.xy) / uVeil.zw;
      float veil = 1. - .72 * exp(-dot(dv, dv));                              // lighter behind the words
      o = vec4(0., 0., 0., line * shown * edge * veil * uInk);
    }`;
  }
  var VS = `#version 300 es
  void main() { vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0., 1.); }`;

  // one WebGL2 context for all six fields: each visible scene is drawn into it, then copied onto the scene's own canvas
  var GL = null;
  function shared() {
    if (GL !== null) return GL;
    var c = document.createElement("canvas");
    var gl = c.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return (GL = false);
    // shaders compile in the background where the browser can (KHR_parallel_shader_compile), so scrolling never waits
    var par = gl.getExtension("KHR_parallel_shader_compile");
    var progs = FLOWS.map(function (flow) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, shader(flow)]].forEach(function (x) {
        var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); gl.attachShader(p, s);
      });
      gl.linkProgram(p);
      return { p: p, state: 0 };   // 0 compiling, 1 ready, -1 failed
    });
    gl.bindVertexArray(gl.createVertexArray());
    return (GL = { c: c, gl: gl, progs: progs, par: par });
  }
  function ready(G, U) {
    if (U.state) return U.state > 0;
    var gl = G.gl;
    if (G.par && !gl.getProgramParameter(U.p, G.par.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(U.p, gl.LINK_STATUS)) {
      console.error("bands.js:", gl.getProgramInfoLog(U.p), gl.getAttachedShaders(U.p).map(function (s) { return gl.getShaderInfoLog(s); }).join("\n"));
      U.state = -1; return false;
    }
    ["uSize", "uT", "uAppear", "uGap", "uInk", "uDpr", "uVeil", "uFromRight"].forEach(function (n) { U[n] = gl.getUniformLocation(U.p, n); });
    U.state = 1; return true;
  }

  function field(band, idx) {
    var canvas = document.createElement("canvas");
    canvas.className = "scene-strings";
    canvas.setAttribute("aria-hidden", "true");
    band.insertBefore(canvas, band.firstChild);
    var ctx = canvas.getContext("2d");
    var W = 0, H = 0, dpr = 1, veil = [0, 0, 1, 1];
    var ink = band.classList.contains("sp-paper") ? .2 : .17;
    return {
      layout: function () {
        W = band.clientWidth; H = band.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        var head = band.querySelector(".sp-text, .ed-center-head, .lifecycle-head");
        if (head) {
          var b = band.getBoundingClientRect(), r = head.getBoundingClientRect();
          veil = [(r.left + r.right) / 2 - b.left, (r.top + r.bottom) / 2 - b.top, r.width * .62 + 40, r.height * .62 + 40];
        }
      },
      draw: function (time, appear, phase) {
        var G = shared();
        if (!G || !W || G.gl.isContextLost()) return;
        var U = G.progs[idx % FLOWS.length], gl = G.gl;
        if (!ready(G, U)) return;
        var w = canvas.width, h = canvas.height;
        if (G.c.width < w || G.c.height < h) { G.c.width = Math.max(G.c.width, w); G.c.height = Math.max(G.c.height, h); }
        gl.useProgram(U.p);
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(U.uSize, W, H); gl.uniform1f(U.uT, time + phase * 5); gl.uniform1f(U.uAppear, appear);
        gl.uniform1f(U.uGap, W < 700 ? 8 : 9); gl.uniform1f(U.uInk, ink); gl.uniform1f(U.uDpr, dpr);
        gl.uniform4f(U.uVeil, veil[0], veil[1], veil[2], veil[3]); gl.uniform1f(U.uFromRight, idx % 2);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(G.c, 0, G.c.height - h, w, h, 0, 0, w, h);   // GL draws from the bottom left
      }
    };
  }

  /* ---------- headings settle letter by letter ---------- */
  function settler(title) {
    var lines = [], parts = title.innerHTML.split(/<br\s*\/?>/i);
    if (parts.some(function (p) { return /</.test(p); })) return null;   // only plain text headings
    title.setAttribute("aria-label", title.textContent.replace(/\s+/g, " ").trim());
    title.innerHTML = "";
    parts.forEach(function (p, i) {
      var ln = document.createElement("span");
      ln.className = "st-ln";
      ln.setAttribute("aria-hidden", "true");
      ln.textContent = p.trim();
      title.appendChild(ln);
      if (i < parts.length - 1) title.appendChild(document.createElement("br"));
      lines.push({ el: ln, text: p.trim(), n: -1 });
    });
    return function play() {
      var t0 = performance.now() + 250;
      lines.forEach(function (l) { l.n = -1; });
      (function tick(now) {
        var done = true;
        lines.forEach(function (l, i) {
          var n = Math.max(0, Math.floor((now - t0 - i * 240) / 24));
          if (n < l.text.length) done = false;
          if (n === l.n) return;
          l.n = n;
          l.el.textContent = l.text.slice(0, n);
          if (n >= l.text.length) return;
          var rest = document.createElement("span");
          rest.className = "st-open";
          rest.textContent = l.text.slice(n).replace(/[^\s.,—]/g, function () { return GLYPHS[Math.random() * GLYPHS.length | 0]; });
          l.el.appendChild(rest);
        });
        if (!done) requestAnimationFrame(tick);
      })(performance.now());
    };
  }

  /* ---------- numbers count up ---------- */
  function counter(el) {
    var text = el.textContent, nums = [];
    text.replace(/\d+(?:\.\d+)?/g, function (m, at) { nums.push({ at: at, len: m.length, v: parseFloat(m), dp: (m.split(".")[1] || "").length }); });
    if (!nums.length) return null;
    el.setAttribute("aria-label", text);
    return function play() {
      var t0 = performance.now() + 400, dur = 1500;
      (function tick(now) {
        var x = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - x, 3), out = "", pos = 0;
        nums.forEach(function (n) {
          out += text.slice(pos, n.at) + (n.v * e).toFixed(n.dp);
          pos = n.at + n.len;
        });
        el.textContent = out + text.slice(pos);
        if (x < 1) requestAnimationFrame(tick);
      })(performance.now());
    };
  }

  /* ---------- scenes ---------- */
  var HOLD = .55;   // extra scroll, in screen heights, while a scene that fits stays put
  var scenes = bands.map(function (band, i) {
    var hold = document.createElement("div");
    hold.className = "scene-hold";
    band.parentNode.insertBefore(hold, band);
    hold.appendChild(band);
    band.classList.add("scene");
    var wrap = band.querySelector("[data-reveal]");
    if (wrap) { wrap.removeAttribute("data-reveal"); wrap.classList.add("is-visible"); }
    var title = band.querySelector(".sp-title"), play = [];
    var settle = title && settler(title);
    if (settle) play.push(settle);
    Array.prototype.forEach.call(band.querySelectorAll(".sb-tile strong"), function (el) {
      var c = counter(el); if (c) play.push(c);
    });
    Array.prototype.forEach.call(band.querySelectorAll(".stat-bento, .lifecycle-flow, .float-steps, .sp-fan, .dl-grid, .ed-faq"), function (g) {
      g.classList.add("stagger");
      Array.prototype.forEach.call(g.children, function (c, k) { c.style.setProperty("--i", k); });
    });
    var spark = band.querySelector(".sb-spark path");
    if (spark) spark.setAttribute("pathLength", "1");
    return { band: band, hold: hold, field: field(band, i), play: play, t0: null, pinned: false, first: i === 0 };
  });

  // the first scene tucks under the last part of the story (story.js fades its stage away to reveal it), so the
  // dark Studio scene hands straight over to it with no page in between
  var TUCK = 1.4, stage = story.querySelector(".story-stage");
  function layout() {
    var vh = window.innerHeight;
    scenes.forEach(function (s) {
      s.hold.style.height = ""; s.hold.style.marginTop = "";
      s.band.classList.remove("is-pinned");
      s.pinned = s.band.offsetHeight <= vh + 2;
      // a scene that holds still tucks deeper, so it is already settled when the stage fades; a taller one just enough
      // that its top meets the top of the screen as the story ends
      var tuck = s.first && story.classList.contains("is-live") ? (s.pinned ? TUCK : 1) : 0;
      if (s.pinned) { s.band.classList.add("is-pinned"); s.hold.style.height = (s.band.offsetHeight + vh * (HOLD + tuck)) + "px"; }
      if (tuck) s.hold.style.marginTop = (-vh * tuck) + "px";
      if (s.first) story.classList.toggle("handoff", tuck);
      if (s.field) s.field.layout();
    });
  }

  function start(s, now) {
    s.t0 = now;
    s.band.classList.add("scene-in");
    s.play.forEach(function (f) { f(); });
  }
  function reset(s) {
    s.t0 = null;
    s.band.classList.remove("scene-in");
  }

  var raf = 0;
  function frame(now) {
    raf = 0;
    var vh = window.innerHeight, any = false, time = now / 1000 % 3600;
    scenes.forEach(function (s) {
      var hr = s.hold.getBoundingClientRect();
      if (hr.top > vh) { if (s.t0 !== null) reset(s); return; }   // below the screen: ready to play again
      if (hr.bottom < -50) return;
      any = true;
      // a scene that fits starts once it has settled at the top; a taller one once its top is a third of the way up
      var ready = s.pinned ? hr.top <= vh * .04 : hr.top < vh * .33;
      if (s.first && story.classList.contains("handoff")) ready = hr.top <= 2 && parseFloat(stage.style.opacity || "1") < .45;
      if (s.t0 === null && ready) start(s, now);
      var phase = s.pinned ? Math.max(0, Math.min(1, -hr.top / Math.max(1, hr.height - vh))) : 0;
      var appear = s.t0 === null ? 0 : ease((now - s.t0) / 2200);
      if (s.field) s.field.draw(time, appear, phase);
    });
    if (any) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }

  layout();
  setTimeout(shared, 600);   // start compiling the six fields soon after the page appears
  window.addEventListener("scroll", wake, { passive: true });
  var queued = 0;
  window.addEventListener("resize", function () {
    if (queued) return;
    queued = requestAnimationFrame(function () { queued = 0; layout(); wake(); });
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); wake(); });
  window.addEventListener("load", function () { layout(); wake(); });
  wake();
})();
