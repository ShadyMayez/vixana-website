// Motion for the home page's bands below the scroll story, so they speak the same language as the hero and the story:
//   - fine ink strands sweep in from the band's outer edge and gather at its heading (many in, one out), then a dark
//     pulse keeps travelling along a few of them;
//   - headings settle letter by letter, like the story's lines;
//   - numbers count up, the sparkline draws itself, and cards rise one after another.
// Runs only where motion is welcome (the .motion class set in the page head); otherwise the bands stay as they are.
(function () {
  "use strict";

  var root = document.documentElement;
  if (!root.classList.contains("motion") || !window.IntersectionObserver) return;
  var story = document.querySelector(".story");
  var bands = Array.prototype.filter.call(document.querySelectorAll("main > section"), function (s) {
    return story && (story.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  if (!bands.length) return;

  var NS = "http://www.w3.org/2000/svg";
  var GLYPHS = "abcdefghkmnoprstuvxyz0123456789";

  function random(seed) {   // fixed, so every visit draws the same composition
    return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  }

  /* ---------- ink strands into each heading ---------- */
  function strands(band, i) {
    var title = band.querySelector(".sp-title");
    if (!title || band.classList.contains("ed-has-art")) return null;   // the last band has its own strings
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "band-ink");
    svg.setAttribute("aria-hidden", "true");
    band.insertBefore(svg, band.firstChild);
    var rand = random(7919 * (i + 3));
    var spec = [], n = 13;
    for (var k = 0; k < n; k++) spec.push({ a: rand(), b: rand(), c: rand(), d: rand(), pulse: k % 4 === 1 });

    function draw() {
      var W = band.clientWidth, H = band.clientHeight;
      if (!W || !H) return;
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      // measure the heading's first line of text, not its block, so centred headings meet at their first letter
      var range = document.createRange(); range.selectNodeContents(title);
      var br = band.getBoundingClientRect(), tr = range.getClientRects()[0] || title.getBoundingClientRect();
      var centred = Math.abs((tr.left + tr.right) / 2 - (br.left + br.right) / 2) < W * 0.08;
      // the strands come from the side away from the heading and meet just before its first letter
      var fromLeft = centred ? i % 2 === 0 : (tr.left - br.left) > W * 0.35;
      var nx = centred ? (fromLeft ? tr.left - br.left - 26 : tr.right - br.left + 26) : (fromLeft ? tr.left - br.left - 30 : tr.right - br.left + 30);
      var ny = tr.top - br.top + tr.height * 0.5;
      var html = "";
      spec.forEach(function (s) {
        var sx = fromLeft ? -40 : W + 40;
        // above a centred heading the content sits below it, so its strands stay in the band's upper part
        var sy = centred ? H * 0.02 + (Math.min(H, ny + 140) - H * 0.02) * s.a : H * (0.02 + 0.96 * s.a);
        var c1x = sx + (fromLeft ? 1 : -1) * W * (0.18 + 0.22 * s.b), c1y = sy + (s.c - 0.5) * H * 0.3;
        var c2x = nx + (fromLeft ? -1 : 1) * W * (0.12 + 0.16 * s.d), c2y = ny + (sy - ny) * (0.08 + 0.2 * s.c);
        var d = "M" + sx.toFixed(1) + " " + sy.toFixed(1) + "C" + c1x.toFixed(1) + " " + c1y.toFixed(1) + " " +
          c2x.toFixed(1) + " " + c2y.toFixed(1) + " " + nx.toFixed(1) + " " + ny.toFixed(1);
        var o = (0.16 + 0.3 * s.b).toFixed(2), w = (0.6 + 0.7 * s.d).toFixed(2), delay = (s.a * 0.5).toFixed(2);
        html += '<path class="bi-line" pathLength="1" d="' + d + '" style="--o:' + o + ";--w:" + w + ";--d:" + delay + 's"/>';
        if (s.pulse) html += '<path class="bi-pulse" pathLength="1" d="' + d + '" style="--d:' + (1.6 + s.c * 3).toFixed(2) + "s;--t:" + (4.5 + s.d * 3).toFixed(2) + 's"/>';
      });
      html += '<circle class="bi-node" cx="' + nx.toFixed(1) + '" cy="' + ny.toFixed(1) + '" r="3"/>';
      svg.innerHTML = html;
    }
    draw();
    return draw;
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
      var t0 = performance.now();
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
      })(t0);
    };
  }

  /* ---------- numbers count up ---------- */
  function counter(el) {
    var text = el.textContent, nums = [];
    text.replace(/\d+(?:\.\d+)?/g, function (m, at) { nums.push({ at: at, len: m.length, v: parseFloat(m), dp: (m.split(".")[1] || "").length }); });
    if (!nums.length) return null;
    el.setAttribute("aria-label", text);
    return function play() {
      var t0 = performance.now(), dur = 1500;
      (function tick(now) {
        var x = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - x, 3), out = "", pos = 0;
        nums.forEach(function (n) {
          out += text.slice(pos, n.at) + (n.v * e).toFixed(n.dp);
          pos = n.at + n.len;
        });
        el.textContent = out + text.slice(pos);
        if (x < 1) requestAnimationFrame(tick);
      })(t0);
    };
  }

  /* ---------- wire up ---------- */
  var redraws = [];
  bands.forEach(function (band, i) {
    band.classList.add("band-live");
    var redraw = strands(band, i);
    if (redraw) redraws.push(redraw);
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
    var seen = new IntersectionObserver(function (es) {
      if (!es[es.length - 1].isIntersecting) return;
      seen.disconnect();
      band.classList.add("band-in");
      play.forEach(function (f) { f(); });
    }, { threshold: 0.18 });
    seen.observe(band);
  });

  var queued = 0;
  function relayout() {
    if (queued) return;
    queued = requestAnimationFrame(function () { queued = 0; redraws.forEach(function (f) { f(); }); });
  }
  window.addEventListener("resize", relayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
  window.addEventListener("load", relayout);
})();
