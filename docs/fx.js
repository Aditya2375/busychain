/* fx.js - small, dependency-free interaction effects.
   Every effect is opt-in, skips itself under prefers-reduced-motion,
   and does nothing on pages that do not call it. MIT. */
(function (root) {
  "use strict";
  var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var coarse = window.matchMedia("(pointer: coarse)");
  var FX = { reduced: function () { return mq.matches; }, coarse: function () { return coarse.matches; } };
  var raf = window.requestAnimationFrame.bind(window);

  /* glass shatter: break an element's text into shards that fall away.
     Returns a promise so the caller can swap the content afterwards. */
  FX.shatter = function (el, opts) {
    opts = opts || {};
    return new Promise(function (done) {
      if (mq.matches || !el.getBoundingClientRect) return done();
      var r = el.getBoundingClientRect(), cs = getComputedStyle(el), dpr = Math.min(2, devicePixelRatio || 1);
      var pad = 40, W = Math.ceil(r.width + pad * 2), H = Math.ceil(r.height + pad * 2);
      var off = document.createElement("canvas"); off.width = W * dpr; off.height = H * dpr;
      var o = off.getContext("2d"); o.scale(dpr, dpr);
      o.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      o.fillStyle = cs.color; o.textBaseline = "middle";
      o.fillText(el.textContent, pad, H / 2);
      var cv = document.createElement("canvas");
      cv.width = W * dpr; cv.height = H * dpr;
      cv.style.cssText = "position:fixed;left:" + (r.left - pad) + "px;top:" + (r.top - pad) + "px;width:" + W + "px;height:" + H + "px;pointer-events:none;z-index:9999";
      document.body.appendChild(cv);
      var g = cv.getContext("2d"); g.scale(dpr, dpr);
      // jittered grid, each cell cut into two triangles
      var cols = 9, rows = 4, pts = [];
      for (var y = 0; y <= rows; y++) { pts[y] = []; for (var x = 0; x <= cols; x++) {
        var jx = (x === 0 || x === cols) ? 0 : (Math.random() - .5) * (W / cols) * .7;
        var jy = (y === 0 || y === rows) ? 0 : (Math.random() - .5) * (H / rows) * .7;
        pts[y][x] = [x * W / cols + jx, y * H / rows + jy]; } }
      var shards = [], ox = opts.originX != null ? opts.originX - (r.left - pad) : W / 2, oy = opts.originY != null ? opts.originY - (r.top - pad) : H / 2;
      for (var yy = 0; yy < rows; yy++) for (var xx = 0; xx < cols; xx++) {
        var a = pts[yy][xx], b = pts[yy][xx + 1], c = pts[yy + 1][xx + 1], d = pts[yy + 1][xx];
        [[a, b, c], [a, c, d]].forEach(function (t) {
          var cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
          var ang = Math.atan2(cy - oy, cx - ox), sp = 1 + Math.random() * 3.2;
          shards.push({ t: t, cx: cx, cy: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 2, vr: (Math.random() - .5) * .22, x: 0, y: 0, r: 0 }); });
      }
      var t0 = performance.now(), dur = opts.duration || 1100;
      el.style.visibility = "hidden";
      (function frame(now) {
        var k = (now - t0) / dur; g.clearRect(0, 0, W, H);
        if (k >= 1) { cv.remove(); el.style.visibility = ""; return done(); }
        shards.forEach(function (s) {
          s.vy += .16; s.x += s.vx; s.y += s.vy; s.r += s.vr;
          g.save(); g.globalAlpha = Math.max(0, 1 - k * k);
          g.translate(s.cx + s.x, s.cy + s.y); g.rotate(s.r); g.translate(-s.cx, -s.cy);
          g.beginPath(); g.moveTo(s.t[0][0], s.t[0][1]); g.lineTo(s.t[1][0], s.t[1][1]); g.lineTo(s.t[2][0], s.t[2][1]); g.closePath();
          g.clip(); g.drawImage(off, 0, 0, W, H); g.restore(); });
        raf(frame);
      })(t0);
    });
  };

  /* flashlight: dim the page, light a circle around the pointer.
     Returns {on, off, toggle}. Keyboard users keep the full page. */
  FX.flashlight = function (opts) {
    opts = opts || {};
    var d = document.createElement("div"); d.className = "fx-flash"; d.setAttribute("aria-hidden", "true");
    document.body.appendChild(d);
    var x = innerWidth / 2, y = innerHeight / 2, live = false, R = opts.radius || 230;
    function paint() { d.style.setProperty("--x", x + "px"); d.style.setProperty("--y", y + "px"); d.style.setProperty("--r", R + "px"); }
    function move(e) { var p = e.touches ? e.touches[0] : e; x = p.clientX; y = p.clientY; paint(); }
    paint();
    var api = {
      on: function () { if (mq.matches) return; live = true; document.documentElement.classList.add("fx-dark"); d.classList.add("is-on");
        addEventListener("pointermove", move, { passive: true }); addEventListener("touchmove", move, { passive: true }); addEventListener("touchstart", move, { passive: true }); },
      off: function () { live = false; document.documentElement.classList.remove("fx-dark"); d.classList.remove("is-on");
        removeEventListener("pointermove", move); removeEventListener("touchmove", move); removeEventListener("touchstart", move); },
      toggle: function () { live ? api.off() : api.on(); return live; }, get active() { return live; }
    };
    return api;
  };

  /* follow text: a label that trails the pointer over matching elements */
  FX.followLabel = function (selector, text) {
    if (coarse.matches || mq.matches || window.matchMedia("(hover: none)").matches) return;
    var l = document.createElement("div"); l.className = "fx-follow"; l.setAttribute("aria-hidden", "true"); document.body.appendChild(l);
    var x = 0, y = 0, cx = 0, cy = 0, on = false;
    document.addEventListener("pointermove", function (e) { if (e.pointerType && e.pointerType !== "mouse") { l.classList.remove("is-on"); return; } x = e.clientX; y = e.clientY; var t = e.target.closest && e.target.closest(selector);
      on = !!t; l.textContent = typeof text === "function" ? (t ? text(t) : "") : text; l.classList.toggle("is-on", on); }, { passive: true });
    (function loop() { cx += (x - cx) * .16; cy += (y - cy) * .16; l.style.transform = "translate(" + (cx + 16) + "px," + (cy + 14) + "px)"; raf(loop); })();
  };

  /* pond ripple: concentric rings from a point inside a container */
  FX.ripple = function (container, x, y, color) {
    if (mq.matches) return;
    var b = container.getBoundingClientRect();
    for (var i = 0; i < 3; i++) {
      var r = document.createElement("span"); r.className = "fx-ring";
      r.style.cssText = "left:" + (x - b.left) + "px;top:" + (y - b.top) + "px;animation-delay:" + (i * 140) + "ms;" + (color ? "border-color:" + color : "");
      container.appendChild(r); setTimeout(function (n) { n.remove(); }.bind(null, r), 1700 + i * 140);
    }
  };

  /* scroll-linked progress for an element: sets --p from 0 to 1 while it crosses the viewport.
     Drives sunset scroll and pour scroll in CSS. */
  FX.scrollProgress = function (el, name) {
    name = name || "--p";
    function upd() { var b = el.getBoundingClientRect(), h = innerHeight;
      var p = Math.min(1, Math.max(0, (h - b.top) / (h + b.height))); el.style.setProperty(name, mq.matches ? .5 : p.toFixed(4)); }
    addEventListener("scroll", upd, { passive: true }); addEventListener("resize", upd); upd();
  };

  /* silk: the page leans slightly with scroll speed and settles */
  FX.silk = function (el, max) {
    if (mq.matches) return; max = max || 1.6; var last = scrollY, v = 0, cur = 0;
    (function loop() { var s = scrollY; v = s - last; last = s; var tgt = Math.max(-max, Math.min(max, v * .14)); cur += (tgt - cur) * .12;
      el.style.transform = Math.abs(cur) < .01 ? "" : "skewY(" + cur.toFixed(3) + "deg)"; raf(loop); })();
  };

  /* photo trail: drop fading chips behind the pointer inside a container */
  FX.trail = function (container, makeChip, every) {
    if (mq.matches || coarse.matches) return; var lx = 0, ly = 0; every = every || 70;
    container.addEventListener("pointermove", function (e) {
      if (Math.hypot(e.clientX - lx, e.clientY - ly) < every) return; lx = e.clientX; ly = e.clientY;
      var b = container.getBoundingClientRect(), c = makeChip(); c.className += " fx-chip";
      c.style.left = (e.clientX - b.left) + "px"; c.style.top = (e.clientY - b.top) + "px"; container.appendChild(c);
      setTimeout(function () { c.remove(); }, 900); }, { passive: true });
  };

  /* book flip: toggle .is-flipped on a .fx-book */
  FX.flip = function (el, force) { el.classList.toggle("is-flipped", force); };

  root.FX = FX;
})(window);

/* compact mobile jump bar: the header links, as a scrollable strip pinned to the bottom edge on narrow screens */
(function () {
  function build() {
    var links = document.querySelectorAll("header nav a[href^='#'], .top nav a[href^='#']"); if (!links.length) return;
    var b = document.createElement("nav"); b.className = "fx-jump"; b.setAttribute("aria-label", "Jump to section");
    links.forEach(function (a) { var c = document.createElement("a"); c.href = a.getAttribute("href"); c.textContent = a.textContent; b.appendChild(c); });
    document.body.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
