// The home page's scroll story, in WebGL2. It starts below the hero (hero.js draws the strings into the V there).
// One set of ink strands takes four shapes as the visitor scrolls:
//   many strands joining into one stem  ->  a woven hourglass  ->  a tube that loops past the
//   camera  ->  an iris, which opens from white to black as the Studio rises out of it.
// Ink cannot glow on white, so strands add up as density in an off-screen buffer; the final pass turns density into
// black on white, or white on black inside the iris.
// Without WebGL2, or when the visitor asks for less motion, the page keeps its plain stacked layout.
(function () {
  "use strict";

  var story = document.querySelector(".story");
  if (!story) return;
  var stage = story.querySelector(".story-stage");
  var canvas = story.querySelector(".story-ink");
  var bar = document.querySelector(".ed-bar");

  function plain() {}   // the stacked layout in story.css needs no script
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return plain();
  var gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) return plain();

  /* ---------- shaders ---------- */
  var SHAPES = `#version 300 es
  precision highp float;
  layout(location=0) in vec4 aS;   // four random numbers per strand
  layout(location=1) in vec4 aR;   // four more
  uniform float uN, uTime, uA, uMix, uDpr, uIntro, uDof;
  uniform int uFrom, uTo;
  uniform vec2 uRes;
  uniform vec4 uV;                 // the V: centre x, top y, half width, height
  uniform vec2 uTines[3];          // where the three tines of an arm sit, from its outer edge
  uniform vec4 uFan;               // node x, node y, reach, spread
  uniform vec4 uGlass;             // centre y, ring radius, twist, half length
  uniform vec4 uTube;              // scale, push towards the camera, x, y
  uniform vec4 uIris;              // centre y, inner radius, outer radius, tilt
  uniform float uSlide;            // the closing lines slide down by this much
  const float D = 3.2, TAU = 6.2831853;

  vec3 shape(int k, float t, float u) {
    if (k == 0) {                  // strings that rise from the V's tines and arch away
      float side = aS.x < .5 ? -1. : 1.;
      vec2 tine = uTines[int(min(aS.y * 3., 2.))];
      vec2 a = vec2(uV.x + side * (uV.z - mix(tine.x, tine.y, fract(aS.y * 3.))), uV.y);
      vec2 d = normalize(vec2(side * uV.z, uV.w));
      float th = mix(1.72, -.95, aS.z);
      vec2 e = a + vec2(side * cos(th) * uA * 1.75, sin(th) * 2.);
      vec2 b = a + d * (.32 + .5 * aS.w);
      vec2 c = mix(b, e, .5) + vec2(0., .3 + .35 * aR.x);
      float q = 1. - t;
      vec2 p = q*q*q*a + 3.*q*q*t*b + 3.*q*t*t*c + t*t*t*e;
      p += .035 * smoothstep(.05, .5, t) * vec2(sin(t*5. + aR.y*TAU - uTime*.45), cos(t*4. + aR.z*TAU - uTime*.5));
      return vec3(p, (aR.w - .5) * 1.3 * t);
    }
    if (k == 1) {                  // one stem that opens into a brush: many models, one answer
      vec2 n = uFan.xy;
      float ts = .16;
      if (t < ts) return vec3(mix(uA * 1.12, n.x, t / ts), n.y + (aS.x - .5) * .012, 0.);
      float s = (t - ts) / (1. - ts) * uFan.z * (.78 + .26 * aS.w);
      float v = u * 2. - 1.;
      v = aS.y < .55 ? (floor(v * 5.) + .5) / 5. + (aS.z - .5) * .13 : v;
      float th = uFan.w * v * (1. - exp(-pow(s / .5, 1.5)));
      th += .075 * sin(s * (1.8 + 1.6 * aR.x) + aR.y * TAU - uTime * (.5 + .4 * aR.z)) * smoothstep(.1, .9, s);
      vec2 p = n + s * vec2(-cos(th), sin(th));
      p.y -= .07 * s * s * aR.x;
      return vec3(p, (aR.w - .5) * s * 1.1);
    }
    if (k == 2) {                  // straight strands ruled between two twisted rings
      float ph = u * TAU + uTime * .09, tw = uGlass.z * .5;
      float r = uGlass.y * (.97 + .06 * aS.x);
      vec2 a = r * vec2(cos(ph - tw), sin(ph - tw)), b = r * vec2(cos(ph + tw), sin(ph + tw));
      vec2 c = mix(a, b, t);
      return vec3(mix(uGlass.w, -uGlass.w, t), uGlass.x + c.x, c.y);
    }
    if (k == 3) {                  // a satin tube that loops once
      float w = (.5 - t) * 8.8, kx = .31 * uA;
      vec3 c = vec3(kx * w - 2.1 * kx * sin(w), .55 * cos(w), .42 * sin(w * .8));
      vec2 tg = normalize(vec2(kx - 2.1 * kx * cos(w), -.55 * sin(w)));
      float ph = u * TAU + t * 5. + uTime * .25;
      float r = .05 * (aR.x > .93 ? 1.4 + 2.2 * aR.y : 1.);
      c.xy += r * cos(ph) * vec2(-tg.y, tg.x);
      c.z += r * sin(ph);
      return vec3(c.xy * uTube.x + uTube.zw, c.z * uTube.x + uTube.y);
    }
    if (k == 5) {                  // closing: a few clear parallel strings that climb to the right, like the next band's
      float s = t, y0 = (u * 2. - 1.) * 1.12;
      float y = y0 + .32 * s * s * (1. - .3 * (y0 + 1.)) + .025 * sin(s * 5. + y0 * 3. - uTime * .35) - uSlide;
      return vec3(mix(-uA * 1.15, uA * 1.15, s), y, 0.);
    }
    float ph = u * TAU + .5 * t + uTime * .05;   // the iris
    float r = mix(uIris.y, uIris.z * (.55 + .5 * aS.w), t) + .012 * sin(uTime * .8 + aR.y * TAU) * t;
    return vec3(cos(ph) * r, uIris.x + sin(ph) * r * cos(uIris.w), sin(ph) * r * sin(uIris.w));
  }

  float weight(int k, float t, float u) {
    if (k == 0) return (aR.x < .36 ? .62 : 0.) * (1. - .8 * smoothstep(.25, 1., t));
    if (k == 1) return .5 * mix(.09, 1., smoothstep(.13, .42, t)) * (1. - smoothstep(.93, 1., t)) * mix(1., .75, t);
    if (k == 2) return .34;
    if (k == 3) { float c = cos(u * TAU + t * 5. + uTime * .25); return mix(.035, .3, c * c * c * c); }
    if (k == 5) return mod(floor(u * uN + .5), 7.) < .5 ? .22 : 0.;   // one strand in seven: fewer, clearer, light like the next band's strings
    return .62 * pow(1. - t, 1.3);
  }

  float strandMix() { float m = clamp(uMix * 1.45 - aS.w * .45, 0., 1.); return m * m * (3. - 2. * m); }

  vec3 place(float t, float u, float m) {
    if (m <= 0.) return shape(uFrom, t, u);
    if (m >= 1.) return shape(uTo, t, u);
    return mix(shape(uFrom, t, u), shape(uTo, t, u), m);
  }
  vec2 flatten_(vec3 p) { float z = max(D - p.z, .08); return p.xy * D / z / vec2(uA, 1.); }
  `;

  var STRAND_VS = SHAPES + `
  uniform float uSeg, uWidth;
  out float vX; out float vA;
  void main() {
    float u = (float(gl_InstanceID) + .5) / uN;
    // when the story arrives each strand grows out of the stem, so the brush opens from the right edge
    float drawn = clamp(uIntro * 1.5 - aR.y * .5, 0., 1.);
    float t = mix(0., drawn, float(gl_VertexID >> 1) / uSeg);
    float side = float(gl_VertexID & 1) * 2. - 1.;
    float m = strandMix(), e = .5 / uSeg;
    vec3 p = place(t, u, m);
    vec2 c = flatten_(p);
    vec2 g = (flatten_(place(min(t + e, 1.), u, m)) - flatten_(place(max(t - e, 0.), u, m))) * uRes;
    float gl2 = length(g);
    vec2 n = gl2 > 1e-5 ? vec2(-g.y, g.x) / gl2 : vec2(0., 1.);
    float z = max(D - p.z, .08), k = D / z;
    float w0 = uWidth * uDpr * (.6 + .9 * aR.z) * min(k, 4.);
    float w = max(w0, 1.6) + abs(k - 1.) * uDof * uDpr;
    float a = mix(weight(uFrom, t, u), weight(uTo, t, u), m);
    // a few strands carry a darker pulse
    float pulse = aS.x * 7. < 1. ? smoothstep(.06, 0., abs(fract(t * .8 + uTime * (.07 + .06 * aR.w) + aR.y) - .5)) : 0.;
    vA = a * (1. + 1.8 * pulse) * (.45 + .9 * aR.w) * w0 / w * smoothstep(.12, .7, z) * step(.001, drawn);
    vX = side;
    gl_Position = vec4(c + n * side * w * 1.4 / uRes * 2., 0., 1.);
  }`;
  var STRAND_FS = `#version 300 es
  precision highp float; in float vX; in float vA; uniform float uScale; out vec4 o;
  void main() { o = vec4((exp(-vX*vX*5.) + .5 * exp(-vX*vX*22.)) * vA * uScale); }`;

  // beads sit on the strands' own ends, which is what forms the ragged wall of the brush
  var BEAD_VS = SHAPES + `
  out float vA;
  void main() {
    float u = (float(gl_InstanceID) + .5) / uN, m = strandMix();
    float fan = (uFrom == 1 ? 1. - m : 0.) + (uTo == 1 ? m : 0.);
    bool big = aR.x > .95;
    vec3 p = place(big ? .97 : .95 - .04 * aS.x, u, m);
    float k = D / max(D - p.z, .08);
    gl_PointSize = (big ? 26. + 60. * aR.y : 2.4 + 4.5 * aR.y * aR.y) * uDpr * k;
    vA = fan * fan * (big ? .05 : .35 + .5 * aR.z) * (.75 + .25 * sin(uTime * 1.3 + aR.w * TAU)) * smoothstep(.55, 1., uIntro);
    if (vA < .002) { gl_Position = vec4(2., 2., 0., 1.); return; }
    gl_Position = vec4(flatten_(p), 0., 1.);
  }`;
  var BEAD_FS = `#version 300 es
  precision highp float; in float vA; uniform float uScale; out vec4 o;
  void main() { float r = length(gl_PointCoord * 2. - 1.); o = vec4(smoothstep(1., .35, r) * vA * uScale); }`;

  var QUAD_VS = `#version 300 es
  out vec2 v; void main() { v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0., 1.); }`;
  var BLUR_FS = `#version 300 es
  precision highp float; in vec2 v; uniform sampler2D uTex; uniform vec2 uStep; out vec4 o;
  void main() {
    float s = texture(uTex, v).r * .227;
    s += (texture(uTex, v + uStep * 1.385).r + texture(uTex, v - uStep * 1.385).r) * .3162;
    s += (texture(uTex, v + uStep * 3.231).r + texture(uTex, v - uStep * 3.231).r) * .0703;
    o = vec4(s);
  }`;
  var FINAL_FS = `#version 300 es
  precision highp float; in vec2 v; uniform sampler2D uTex, uB1, uB2; uniform float uA, uInv, uOpen, uTurn, uClear, uPaper;
  uniform vec2 uEye; out vec4 o;
  void main() {
    float d = texture(uTex, v).r, b1 = texture(uB1, v).r, b2 = texture(uB2, v).r;
    float keep = mix(1., smoothstep(.36, .52, v.y), uClear);   // on phones the text sits below the brush
    d *= keep; b1 *= keep; b2 *= keep;
    vec2 q = (v * 2. - 1.) * vec2(uA, 1.) - uEye;
    // nine straight blades, like a camera's iris
    float seg = 6.2831853 / 9., an = mod(atan(q.y, q.x) + uTurn, seg) - seg * .5;
    float r = length(q) * mix(1., cos(an) / cos(seg * .5), .85);
    float dark = uOpen <= 0. ? 0. : smoothstep(uOpen, uOpen - .012, r);
    float ink = 1. - exp(-(d + b1 * .10 + b2 * .08) * uInv * 1.15);
    float glow = 1. - exp(-(d + b1 * .5 + b2 * .7) * uInv);
    float c = mix(1. - ink * .97, glow, dark);
    c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
    o = vec4(vec3(c) * mix(vec3(1.), vec3(.957, .953, .937), uPaper), 1.);   // ends on the next band's paper
  }`;

  function program(vs, fs) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) {
      var s = gl.createShader(x[0]);
      gl.shaderSource(s, x[1]); gl.compileShader(s); gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      if (gl.isContextLost()) return null;
      console.error("story.js shader:", gl.getProgramInfoLog(p),
        gl.getAttachedShaders(p).map(function (s) { return gl.getShaderInfoLog(s); }).join("\n"));
      return null;
    }
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var name = gl.getActiveUniform(p, i).name; u[name.replace("[0]", "")] = gl.getUniformLocation(p, name); }
    return { p: p, u: u };
  }

  var P, targets = null, half, vao, COUNT = 720, SEG = 112;
  function setup() {
    half = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
    P = { strand: program(STRAND_VS, STRAND_FS), bead: program(BEAD_VS, BEAD_FS), blur: program(QUAD_VS, BLUR_FS), final: program(QUAD_VS, FINAL_FS) };
    if (!P.strand || !P.bead || !P.blur || !P.final) return false;
    var seed = 20261, data = new Float32Array(COUNT * 8);
    for (var i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = (seed - 1) / 2147483646; }
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [0, 1].forEach(function (l) {
      gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, l * 16); gl.vertexAttribDivisor(l, 1);
    });
    targets = null;
    return true;
  }
  if (!setup()) {
    canvas.remove();
    return plain();
  }

  function target(w, h) {
    var t = gl.createTexture(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
      .forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t: t, f: f, w: w, h: h };
  }

  /* ---------- the score: every value is a monotone cubic over story position 0..10 ---------- */
  function track(xs, ys) {
    var n = xs.length, d = [], m = [0], i;
    for (i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    for (i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    m.push(0);
    return function (x) {
      if (x <= xs[0]) return ys[0];
      if (x >= xs[n - 1]) return ys[n - 1];
      for (i = 0; x > xs[i + 1];) i++;
      var h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    };
  }
  var K = {
    morph: track([.3, 1.9, 3.3, 4.9, 6.1, 7.05, 7.45, 8.15], [0, 1, 1, 2, 2, 3, 3, 4]),
    engIn: track([1.75, 1.9], [0, 1]), engOut: track([3.2, 3.8], [0, 1]),
    platIn: track([4.6, 5], [0, 1]), platOut: track([6.05, 6.6], [0, 1]),
    fanX: track([1, 3.6], [.8, .66]), fanSpread: track([1, 3.4], [1.3, 1.5]),
    twist: track([3.6, 5.1, 6.1], [.7, 2.7, 2.88]), ring: track([4.9, 6.1, 6.8], [1, 1.06, .15]),
    tubeS: track([6.4, 7, 7.5, 8.1], [.8, 1, 1.3, 1.7]), tubeZ: track([6.5, 7, 7.5, 8.1], [0, .3, 1.2, 2.1]),
    tubeX: track([6.8, 8.2], [0, .35]),
    irisIn: track([7.9, 9.4, 10.1, 10.9], [.004, .05, .05, .008]), irisOut: track([7.8, 8.4, 9.5, 10.1, 10.9], [.12, .7, 1.75, 1.75, .03]), irisTilt: track([8, 9.6], [.2, .75]),
    irisY: track([8.1, 9.5], [0, 1]),
    // the close: the Studio lifts away, the iris shuts and gathers its strands into one point, then the stage fades
    // and the benchmarks scene, already waiting underneath (bands.js), shows through and plays its entrance
    open: track([7.8, 8.1, 8.6, 10.1, 10.9], [0, .22, 1, 1, 0]),
    studio: track([8.3, 9.5], [0, 1]), studioOut: track([9.95, 10.6], [0, 1]),
    slide: track([10, 11], [0, 0]), paper: track([10.5, 11], [0, 1]), fade: track([10.95, 11.5], [0, 1])
  };

  /* ---------- text ---------- */
  var beats = {
    engine: { el: story.querySelector(".story-engine"), on: false },
    platform: { el: story.querySelector(".story-platform"), on: false }
  };
  var studio = story.querySelector(".story-studio"), shot = studio.querySelector("img");
  var GLYPHS = "abcdefghkmnoprstuvxyz0123456789";
  Object.keys(beats).forEach(function (k) {
    var b = beats[k], h = b.el.querySelector("h2");
    b.lines = Array.prototype.map.call(h.querySelectorAll(".ln"), function (ln) {
      ln.setAttribute("aria-hidden", "true");
      return { el: ln, text: ln.textContent };
    });
    h.setAttribute("aria-label", b.lines.map(function (l) { return l.text; }).join(" "));
  });
  function scramble(b, now) {   // letters settle from left to right; the second line starts a little later
    if (b.t0 === null || b.t0 === undefined) return;
    var done = true;
    b.lines.forEach(function (l, i) {
      var n = Math.max(0, Math.floor((now - b.t0 - i * 260) / 26));
      if (n < l.text.length) done = false;
      if (n === l.n) return;
      l.n = n;
      l.el.textContent = l.text.slice(0, n);
      if (n >= l.text.length) return;
      var rest = document.createElement("span");
      rest.className = "ln-open";
      rest.textContent = l.text.slice(n).replace(/[^\s.]/g, function () { return GLYPHS[Math.random() * GLYPHS.length | 0]; });
      l.el.appendChild(rest);
    });
    if (done) b.t0 = null;
  }
  function beat(b, on, out, vh, now, enter) {   // enter: 0..1, the first beat slides in from the left when the story arrives
    if (enter === undefined) enter = 1;
    var vis = Math.min(on, 1 - out) * Math.min(1, enter * 1.3);
    if (on > .02 && enter > .02 && !b.on) { b.on = true; b.t0 = now; b.lines.forEach(function (l) { l.n = -1; }); }
    if (on <= .001 || enter <= .001) b.on = false;
    b.el.style.visibility = vis > .01 ? "visible" : "hidden";
    b.el.style.opacity = vis.toFixed(3);
    b.el.style.transform = "translate(" + (-(1 - enter) * Math.min(W * .14, 160)).toFixed(1) + "px," + (-out * vh * .22).toFixed(1) + "px)";
    scramble(b, now);
  }

  /* ---------- layout ---------- */
  var W = 0, H = 0, A = 1, dpr = 1, cap = 1.5, strands = COUNT, V = [0, 0, 0, 0], tines = new Float32Array(6), studioTop = .5;
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight; A = W / H;
    dpr = Math.min(window.devicePixelRatio || 1, cap);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (targets) targets.forEach(function (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); });
    var w = canvas.width, h = canvas.height;
    targets = [target(w, h), target(w >> 2, h >> 2), target(w >> 2, h >> 2), target(w >> 3, h >> 3), target(w >> 3, h >> 3)];
    var u = 2 / H;   // the story starts at the brush, so the V shape (0) is never drawn and V stays zero
    studioTop = 1 - (studio.offsetTop + shot.offsetTop) * u;
  }

  /* ---------- frame ---------- */
  // the entrance is played on time, not scrubbed: it starts when the story is most of the way up the screen
  var entered = null;
  function ease(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }
  var pos = null, last = 0, born = null, visible = false, raf = 0, slow = 0, frames = 0;
  // the timeline runs 0..10, but the story now opens on the brush, which the old timeline reached at START
  var START = 1.9, END = 11.6;
  function progress() {
    var r = story.getBoundingClientRect(), len = r.height - H;
    return Math.max(0, Math.min(1, -r.top / len));
  }
  function goal() { return START + (END - START) * progress(); }
  function blur(src, a, b) {
    gl.useProgram(P.blur.p);
    [[src, a, 1, 0], [a, b, 0, 1], [b, a, 1, 0], [a, b, 0, 1]].forEach(function (s) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, s[1].f); gl.viewport(0, 0, s[1].w, s[1].h);
      gl.bindTexture(gl.TEXTURE_2D, s[0].t);
      gl.uniform2f(P.blur.u.uStep, s[2] / s[1].w, s[3] / s[1].h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }
  function frame(now) {
    raf = 0;
    if (!visible || !P) return;
    raf = requestAnimationFrame(frame);
    if (born === null) { born = now; pos = goal(); }
    var top = story.getBoundingClientRect().top;
    story.classList.toggle("arriving", top > 1);   // while it scrolls in, its top edge is soft (story.css)
    if (entered === null && top < H * .55) entered = progress() > .03 ? now - 9000 : now;
    if (entered !== null && top > H * .95) entered = null;   // back up in the hero: play it again next time
    var since = entered === null ? 0 : now - entered;
    var grow = ease(since / 1700), slide = ease((since - 150) / 1100), words = ease((since - 350) / 900);
    var dt = Math.min(now - (last || now), 100); last = now;
    var to = goal(); pos = to + (pos - to) * Math.exp(-dt / 150);
    if (Math.abs(pos - to) < .0005) pos = to;
    // a slow machine gets fewer pixels first, then fewer strands
    if (now - born > 2500 && dt > 0) {
      frames++; if (dt > 26) slow++;
      if (frames === 60) {
        if (slow > 30) { if (cap > 1) { cap = 1; layout(); } else if (strands > 320) strands = 320; }
        frames = slow = 0;
      }
    }

    var s = pos, narrow = A < 1, x, time = now / 1000;
    var lift = 0;
    beat(beats.engine, K.engIn(s), K.engOut(s), H, now, words);
    beat(beats.platform, K.platIn(s), K.platOut(s), H, now);
    var up = K.studio(s), away = K.studioOut(s);
    studio.style.visibility = up > .005 && away < .995 ? "visible" : "hidden";
    studio.style.opacity = (Math.min(1, up * 2.5) * (1 - away)).toFixed(3);
    studio.style.transform = "perspective(1400px) translateY(" + ((1 - up) * H * .6 - away * H * .3).toFixed(1) + "px) rotateX(" + ((1 - up) * 46).toFixed(2) + "deg) scale(" + (1 - away * .08).toFixed(3) + ")";

    var fade = story.classList.contains("handoff") ? K.fade(s) : 0;
    stage.style.opacity = (1 - fade).toFixed(3);
    stage.style.visibility = fade > .995 ? "hidden" : "visible";
    var open = K.open(s), eye = (studioTop + .02) * K.irisY(s) + .05 * (1 - K.irisY(s));
    if (bar) {
      var sr = story.getBoundingClientRect(), inside = sr.top < 60 && sr.bottom > 60 && fade < .5;
      bar.classList.toggle("in-story", inside);
      bar.classList.toggle("on-dark", open >= 1 && inside);
      bar.classList.toggle("on-edge", open > 0 && open < 1 && inside);
    }

    var mo = K.morph(s), from = Math.min(4, Math.floor(mo)), mix = mo - from;
    gl.bindVertexArray(vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0].f);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    [P.strand, P.bead].forEach(function (p, i) {
      var u = p.u;
      gl.useProgram(p.p);
      gl.uniform1f(u.uN, strands); gl.uniform1f(u.uTime, time % 3600); gl.uniform1f(u.uA, A); gl.uniform1f(u.uDpr, dpr);
      gl.uniform1i(u.uFrom, from); gl.uniform1i(u.uTo, from + 1); gl.uniform1f(u.uMix, mix);
      gl.uniform2f(u.uRes, canvas.width, canvas.height);
      gl.uniform1f(u.uScale, half ? 1 : .25);
      gl.uniform4f(u.uV, V[0], V[1] + lift * 2, V[2], V[3]); gl.uniform2fv(u.uTines, tines);
      gl.uniform1f(u.uIntro, grow);
      gl.uniform4f(u.uFan, A * K.fanX(s) + (narrow ? .06 : 0) + (1 - slide) * A * .55, narrow ? .3 : .02, narrow ? 1.15 : Math.min(.86 * A, 1.8), K.fanSpread(s) * (narrow ? .85 : 1));
      gl.uniform4f(u.uGlass, narrow ? .36 : .34, (narrow ? .42 : .66) * K.ring(s), K.twist(s), A * 1.25);
      gl.uniform4f(u.uTube, K.tubeS(s), K.tubeZ(s), K.tubeX(s), .05);
      gl.uniform1f(u.uSlide, K.slide(s));
      gl.uniform4f(u.uIris, eye, K.irisIn(s) * (narrow ? .6 : 1), K.irisOut(s) * (narrow ? .6 : 1), K.irisTilt(s));
      if (i === 0) {
        gl.uniform1f(u.uSeg, SEG); gl.uniform1f(u.uWidth, narrow ? .85 : 1); gl.uniform1f(u.uDof, 5);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, strands);
      } else if (from <= 1) gl.drawArraysInstanced(gl.POINTS, 0, 1, strands);
    });
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    blur(targets[0], targets[1], targets[2]);
    blur(targets[2], targets[3], targets[4]);

    var f = P.final.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(P.final.p);
    [targets[0], targets[2], targets[4]].forEach(function (t, i) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.t); });
    gl.uniform1i(f.uTex, 0); gl.uniform1i(f.uB1, 1); gl.uniform1i(f.uB2, 2);
    gl.uniform1f(f.uA, A); gl.uniform1f(f.uInv, half ? 1 : 4);
    gl.uniform2f(f.uEye, 0, eye); gl.uniform1f(f.uOpen, open * (Math.hypot(A, 1 + Math.abs(eye)) * 1.08)); gl.uniform1f(f.uTurn, open * 1.4);
    gl.uniform1f(f.uPaper, K.paper(s));
    gl.uniform1f(f.uClear, W <= 820 || narrow ? Math.min(K.engIn(s), 1 - K.engOut(s)) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }
  function wake() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }

  story.classList.add("is-live");
  // the browser would scroll to these itself and miss; PLACES below handles their links
  beats.engine.el.removeAttribute("id"); beats.platform.el.removeAttribute("id");
  layout(); wake();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  shot.addEventListener("load", layout);
  new ResizeObserver(layout).observe(stage);
  new IntersectionObserver(function (e) {
    visible = e[e.length - 1].isIntersecting;
    if (visible) wake(); else if (bar) bar.classList.remove("in-story", "on-dark", "on-edge");
  }).observe(story);
  canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); P = null; });
  canvas.addEventListener("webglcontextrestored", function () { if (setup()) { layout(); wake(); } });

  // links to a moment inside the story scroll to its place on the timeline
  var PLACES = { "#studio": 2.6, "#who": 5.5 };
  function jump(hash, smooth) {
    var len = story.offsetHeight - H, top = story.getBoundingClientRect().top + window.scrollY;
    var at = Math.max(0, (PLACES[hash] - START) / (END - START));
    window.scrollTo({ top: top + len * at, behavior: smooth ? "smooth" : "instant" });
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href^='#']");
    if (!a || !(a.getAttribute("href") in PLACES)) return;
    e.preventDefault(); history.pushState(null, "", a.getAttribute("href")); jump(a.getAttribute("href"), true);
  });
  if (location.hash in PLACES) jump(location.hash, false);
})();
