/* Busychain front end. Plain JS. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var D, H = {}, sym = "SPY", exp = null, cell = null;
  var fmt = function (n) { return Math.round(n).toLocaleString(); };
  var dte = function (e) { return Math.round((Date.parse(e) - Date.parse(D.symbols[sym].asof)) / 864e5); };

  /* the sky: scroll sets the sun, the page turns to night */
  function sky() { var h = document.documentElement; function u() { var p = Math.min(1, scrollY / Math.max(1, h.scrollHeight - innerHeight)); document.body.style.setProperty("--p", FX.reduced() ? .25 : p.toFixed(3)); } addEventListener("scroll", u, { passive: true }); addEventListener("resize", u); u(); }

  function contracts() { return D.symbols[sym].contracts; }
  function mono(c) { return (c.k / D.symbols[sym].spot - 1) * 100; }
  function ranked() {
    var mv = +$("#mv").value, mr = +$("#mr").value;
    return contracts().filter(function (c) { return c.e === exp && c.oi > 0 && c.v >= mv && c.v / c.oi > mr; })
      .map(function (c) { c.r = c.v / c.oi; return c; }).sort(function (a, b) { return b.r - a.r; });
  }

  function headline() {
    var best = null, s;
    Object.keys(D.symbols).forEach(function (k) { D.symbols[k].contracts.forEach(function (c) { if (c.oi >= 50 && c.v >= 500 && dteOf(k, c) >= 1) { var sc = Math.log(c.v) * (c.v / c.oi); if (!best || sc > best.sc) best = { sc: sc, c: c, k: k }; } }); });
    if (!best) return;
    var c = best.c; $("#headline").innerHTML = "<b>" + esc(best.k) + "</b> " + c.k + " " + (c.t === "C" ? "calls" : "puts") + ", " + c.e.slice(5) + ": <b>" + fmt(c.v) + "</b> contracts traded on <b>" + fmt(c.oi) + "</b> open. <b>" + (c.v / c.oi).toFixed(1) + "x</b>.";
  }
  function dteOf(k, c) { return Math.round((Date.parse(c.e) - Date.parse(D.symbols[k].asof)) / 864e5); }

  function renderTable() {
    var rows = ranked(), mv = $("#mv").value, mr = $("#mr").value, max = rows.length ? rows[0].r : 1;
    $("#oV").textContent = mv; $("#oR").textContent = (+mr).toFixed(1);
    $("#rule").textContent = "Screen: volume at least " + mv + " and volume/open interest above " + (+mr).toFixed(1) + ", " + sym + " expiring " + exp + " (" + dte(exp) + " days). Zero open interest excluded.";
    $("#busySub").textContent = rows.length + " contract" + (rows.length === 1 ? "" : "s") + " pass the screen for this expiry.";
    $("#tbl").innerHTML = "<thead><tr><th>Contract</th><th class='n'>Strike</th><th class='n'>vs spot</th><th class='n'>Bid / ask</th><th class='n'>Volume</th><th class='n'>Open int.</th><th>Vol / OI</th><th class='n'>IV</th></tr></thead><tbody>" + (rows.length ? rows.slice(0, 25).map(function (c) {
      var hl = cell && cell.c.indexOf(c) >= 0 ? " class='hl'" : "";
      return "<tr" + hl + "><td class='" + c.t + "'>" + sym + " " + c.e.slice(5) + " " + (c.t === "C" ? "call" : "put") + "</td><td class='n'>" + c.k + "</td><td class='n'>" + (mono(c) >= 0 ? "+" : "") + mono(c).toFixed(1) + "%</td><td class='n'>" + c.b.toFixed(2) + " / " + c.a.toFixed(2) + "</td><td class='n'>" + fmt(c.v) + "</td><td class='n'>" + fmt(c.oi) + "</td><td><span class='bar' style='width:" + Math.max(4, c.r / max * 90) + "px'></span>" + c.r.toFixed(1) + "x</td><td class='n'>" + (c.iv ? (c.iv * 100).toFixed(1) + "%" : "n/a") + "</td></tr>";
    }).join("") : "<tr><td colspan='8' class='empty'>No contract meets this screen. Lower the volume or ratio.</td></tr>") + "</tbody>";
  }

  /* heat maps */
  function heat(canvas, side) {
    var s = D.symbols[sym], exps = Array.from(new Set(contracts().map(function (c) { return c.e; }))).sort().slice(0, 10), spot = s.spot;
    var ks = Array.from(new Set(contracts().filter(function (c) { return Math.abs(c.k / spot - 1) <= .12; }).map(function (c) { return c.k; }))).sort(function (a, b) { return a - b; });
    var step = Math.max(1, Math.ceil(ks.length / 36)), ksel = ks.filter(function (_, i) { return i % step === 0; });
    var W = 560, padL = 52, padB = 26, cw = (W - padL - 8) / Math.max(1, exps.length), ch = 11, Hh = ksel.length * ch + padB + 6, dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = Hh * dpr; var g = canvas.getContext("2d"); g.scale(dpr, dpr);
    var col = side === "C" ? [78, 227, 255] : [255, 107, 91], map = {}, hit = [];
    contracts().forEach(function (c) { if (c.t === side) (map[c.e + "|" + c.k] = map[c.e + "|" + c.k] || []).push(c); });
    g.font = "10px DM Mono, monospace"; g.fillStyle = "#9b90b3";
    ksel.forEach(function (k, yi) {
      var y = (ksel.length - 1 - yi) * ch + 4; if (yi % 3 === 0) g.fillText(String(k), 4, y + 9);
      exps.forEach(function (e, xi) {
        var arr = map[e + "|" + k] || [], v = arr.reduce(function (a, c) { return a + c.v; }, 0), oi = arr.reduce(function (a, c) { return a + c.oi; }, 0), x = padL + xi * cw;
        var r = oi ? v / oi : 0, a = oi && v >= 10 ? Math.min(1, Math.log(1 + r) / Math.log(7)) : 0;
        g.fillStyle = a ? "rgba(" + col + "," + (0.12 + a * .88) + ")" : "rgba(255,255,255,.04)"; g.fillRect(x + 1, y, cw - 2, ch - 2);
        hit.push({ x: x, y: y, w: cw, h: ch, e: e, k: k, c: arr, v: v, oi: oi });
      });
    });
    g.fillStyle = "#9b90b3"; exps.forEach(function (e, xi) { if (xi % 2 === 0 || exps.length < 6) g.fillText(e.slice(5), padL + xi * cw, Hh - 8); });
    var sy = (ksel.length - 1 - ksel.reduce(function (b, k, i) { return Math.abs(k - spot) < Math.abs(ksel[b] - spot) ? i : b; }, 0)) * ch + 4;
    g.strokeStyle = "rgba(255,255,255,.55)"; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(padL, sy + ch / 2); g.lineTo(W, sy + ch / 2); g.stroke(); g.setLineDash([]);
    canvas._hit = hit; canvas._W = W; canvas._H = Hh; canvas._col = col;
  }
  function onHeat(e) {
    var cv = e.currentTarget, b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * cv._W, y = (e.clientY - b.top) / b.height * cv._H;
    var h = cv._hit.filter(function (z) { return x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h; })[0]; if (!h) return;
    cell = h; FX.ripple(cv.parentNode, e.clientX, e.clientY, "rgb(" + cv._col + ")"); cv.parentNode.style.position = "relative";
    $("#cell").innerHTML = h.c.length ? esc(sym) + " " + h.k + " " + (cv.id === "hc" ? "calls" : "puts") + " expiring " + h.e + ": volume " + fmt(h.v) + ", open interest " + fmt(h.oi) + (h.oi ? ", ratio " + (h.v / h.oi).toFixed(2) + "x" : ", no open interest") + "." : "No contract at " + h.k + " for " + h.e + ".";
    if (h.e !== exp) { exp = h.e; $("#exp").value = exp; renderTable(); skewViews(); } else renderTable();
  }

  /* skew views */
  function line(svg, pts, W, Hh, pad, color, opts) { }
  function skewViews() {
    var s = D.symbols[sym], sk = s.skew[exp], spot = s.spot;
    $("#readout").innerHTML = sk ? "Put IV <span class='P'>" + (sk.put_iv * 100).toFixed(1) + "%</span> minus call IV <span class='C'>" + (sk.call_iv * 100).toFixed(1) + "%</span> = <b>" + (sk.skew_pp >= 0 ? "+" : "") + sk.skew_pp.toFixed(1) + " pp</b><small>" + sym + " " + exp + ". Put strike " + sk.put_k + " (" + (sk.put_k / spot * 100).toFixed(1) + "% of spot " + spot + "), call strike " + sk.call_k + " (" + (sk.call_k / spot * 100).toFixed(1) + "%). Snapshot of " + D.meta.captured + ".</small>" : "No skew for " + sym + " " + exp + "<small>No usable put near 95% and call near 105% of spot: missing bid, wide spread, stale last trade, or no strike within 4 points.</small>";
    // smile: iv by strike for usable quotes
    var pts = contracts().filter(function (c) { return c.e === exp && c.iv && c.b > 0 && c.a >= c.b && (c.a - c.b) / ((c.a + c.b) / 2) <= .5 && Math.abs(c.k / spot - 1) <= .2; });
    var svg = $("#smile"), W = 640, Hh = 300, L = 40, B = 26, T = 12;
    if (!pts.length) { svg.innerHTML = ""; return term(); }
    var ks = pts.map(function (c) { return c.k; }), iv = pts.map(function (c) { return c.iv * 100; });
    var x0 = Math.min.apply(0, ks), x1 = Math.max.apply(0, ks), y0 = Math.max(0, Math.min.apply(0, iv) - 3), y1 = Math.max.apply(0, iv) + 3;
    var X = function (k) { return L + (k - x0) / (x1 - x0 || 1) * (W - L - 10); }, Y = function (v) { return T + (1 - (v - y0) / (y1 - y0 || 1)) * (Hh - T - B); };
    var out = "";
    for (var i = 0; i <= 4; i++) { var v = y0 + (y1 - y0) * i / 4; out += "<line class='ax' x1='" + L + "' x2='" + W + "' y1='" + Y(v) + "' y2='" + Y(v) + "'/><text x='2' y='" + (Y(v) + 3) + "'>" + v.toFixed(0) + "%</text>"; }
    out += "<line x1='" + X(spot) + "' x2='" + X(spot) + "' y1='" + T + "' y2='" + (Hh - B) + "' stroke='#fff' stroke-opacity='.4' stroke-dasharray='3 3'/><text x='" + (X(spot) + 4) + "' y='" + (T + 8) + "'>spot " + spot + "</text>";
    pts.forEach(function (c) { out += "<circle cx='" + X(c.k) + "' cy='" + Y(c.iv * 100) + "' r='2.6' fill='" + (c.t === "P" ? "#ff6b5b" : "#4ee3ff") + "' fill-opacity='.8'/>"; });
    if (sk) [[sk.put_k, sk.put_iv, "#ff6b5b", "95%"], [sk.call_k, sk.call_iv, "#4ee3ff", "105%"]].forEach(function (m) { out += "<circle cx='" + X(m[0]) + "' cy='" + Y(m[1] * 100) + "' r='7' fill='none' stroke='" + m[2] + "' stroke-width='2'/><text x='" + (X(m[0]) - 10) + "' y='" + (Y(m[1] * 100) - 12) + "' style='fill:" + m[2] + "'>" + m[3] + "</text>"; });
    out += "<text x='" + L + "' y='" + (Hh - 6) + "'>" + x0 + "</text><text x='" + (W - 30) + "' y='" + (Hh - 6) + "'>" + x1 + "</text>";
    svg.innerHTML = out; term();
  }
  function term() {
    var s = D.symbols[sym], es = Object.keys(s.skew).sort(), svg = $("#term"), W = 640, Hh = 260, L = 34, B = 26, T = 10;
    if (!es.length) { svg.innerHTML = ""; return hist(); }
    var vals = es.map(function (e) { return s.skew[e].skew_pp; }), mx = Math.max(2, Math.max.apply(0, vals.map(Math.abs))), bw = (W - L) / es.length, zero = T + (Hh - T - B) / 2, sc = (Hh - T - B) / 2 / mx, out = "<line class='ax' x1='" + L + "' x2='" + W + "' y1='" + zero + "' y2='" + zero + "'/><text x='2' y='" + (zero + 3) + "'>0</text><text x='2' y='" + (T + 8) + "'>+" + mx.toFixed(0) + "</text><text x='2' y='" + (Hh - B) + "'>-" + mx.toFixed(0) + "</text>";
    es.forEach(function (e, i) { var v = vals[i], h = Math.abs(v) * sc, y = v >= 0 ? zero - h : zero; out += "<rect x='" + (L + i * bw + 3) + "' y='" + y + "' width='" + (bw - 6) + "' height='" + Math.max(1, h) + "' rx='2' fill='" + (e === exp ? "#ffb454" : "#ff6b5b") + "' fill-opacity='" + (e === exp ? 1 : .55) + "' data-e='" + e + "' style='cursor:pointer'><title>" + e + ": " + v.toFixed(1) + " pp</title></rect>"; if (i % Math.ceil(es.length / 8) === 0) out += "<text x='" + (L + i * bw) + "' y='" + (Hh - 8) + "'>" + e.slice(5) + "</text>"; });
    svg.innerHTML = out; hist();
  }
  function hist() {
    var days = Object.keys(H).sort(), svg = $("#hist"), W = 640, Hh = 150, L = 34, B = 22, T = 10;
    var series = days.map(function (d) { var v = H[d].skew[sym] && H[d].skew[sym][exp]; return v == null ? null : [d, v]; }).filter(Boolean);
    $("#histNote").textContent = series.length < 2 ? "One snapshot so far (" + (days[0] || "none") + "). A daily job adds one point per trading day for each expiry, so this line fills in over time." : series.length + " daily snapshots for " + sym + " " + exp + ".";
    var mx = Math.max(2, Math.max.apply(0, series.map(function (p) { return Math.abs(p[1]); }))), zero = T + (Hh - T - B) / 2, sc = (Hh - T - B) / 2 / mx, out = "<line class='ax' x1='" + L + "' x2='" + W + "' y1='" + zero + "' y2='" + zero + "'/><text x='2' y='" + (zero + 3) + "'>0</text>";
    series.forEach(function (p, i) { var x = L + (series.length === 1 ? (W - L) / 2 : i * (W - L - 12) / (series.length - 1)), y = zero - p[1] * sc; out += "<circle cx='" + x + "' cy='" + y + "' r='5' fill='#ffb454'/><text x='" + (x - 14) + "' y='" + (Hh - 6) + "'>" + p[0].slice(5) + "</text>"; });
    svg.innerHTML = out;
  }

  function setSym(s) { sym = s; document.querySelectorAll("#syms .chip").forEach(function (c) { c.setAttribute("aria-selected", c.dataset.s === s); });
    var es = Array.from(new Set(contracts().map(function (c) { return c.e; }))).sort(); var ts = es.filter(function (e) { return dte(e) >= 7; });
    // default expiry: first one at least 7 days out with the most volume
    var best = (ts.length ? ts : es).slice(0, 6).reduce(function (b, e) { var v = contracts().filter(function (c) { return c.e === e; }).reduce(function (a, c) { return a + c.v; }, 0); return !b || v > b[1] ? [e, v] : b; }, null);
    exp = best ? best[0] : es[0]; $("#exp").innerHTML = es.map(function (e) { return "<option value='" + e + "'>" + e + " (" + dte(e) + "d)</option>"; }).join(""); $("#exp").value = exp; cell = null; $("#cell").textContent = ""; all(); }
  function all() { renderTable(); heat($("#hc"), "C"); heat($("#hp"), "P"); skewViews(); }

  function init() {
    sky();
    Promise.all([fetch("data/chain-latest.json").then(function (r) { return r.json(); }), fetch("data/skew-history.json").then(function (r) { return r.json(); })]).then(function (r) {
      D = r[0]; H = r[1];
      $("#stamp").textContent = "Snapshot of the " + D.meta.session + " session · quotes captured " + D.meta.captured + " ET · delayed, prior-day open interest";
      $("#syms").innerHTML = Object.keys(D.symbols).map(function (s) { return "<button class='chip' role='tab' data-s='" + s + "' aria-selected='false'>" + s + "</button>"; }).join("");
      headline(); setSym("SPY");
      $("#syms").addEventListener("click", function (e) { var b = e.target.closest(".chip"); if (b) setSym(b.dataset.s); });
      $("#exp").addEventListener("change", function () { exp = this.value; cell = null; all(); });
      ["mv", "mr"].forEach(function (id) { $("#" + id).addEventListener("input", renderTable); });
      $("#hc").addEventListener("click", onHeat); $("#hp").addEventListener("click", onHeat);
      $("#term").addEventListener("click", function (e) { var t = e.target.closest("rect"); if (t) { exp = t.dataset.e; $("#exp").value = exp; cell = null; all(); } });
    });
    FX.followLabel("canvas", "inspect");
  }
  init();
})();
