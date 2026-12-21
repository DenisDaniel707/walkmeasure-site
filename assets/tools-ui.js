/* WalkMeasure free tools: what the pages show.
   views.*  pure functions from what was typed to what the page shows. They also write the
            first result straight into the HTML, so the example is there before any script runs.
   start()  wires the views to the page: live updates, units, presets, rows, sketches.
   No storage, no cookies, no network. */
(function (root, factory) {
  var T = (root && root.WMTools) || (typeof require === "function" ? require("./tools.js") : null);
  var api = factory(T);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WMToolsUI = api;
  if (typeof document !== "undefined" && document.querySelector) api.start(document);
})(typeof self !== "undefined" ? self : this, function (T) {
  "use strict";
  var U = T.U;

  /* ---------- Words and units ---------- */

  function tr(ctx, en, ro) { return ctx.lang === "ro" ? ro : en; }
  function n(ctx, v, d, trim) { return T.format(v, d, ctx.lang, trim); }

  // Each kind of input, its display unit in each system, and that unit's size in SI.
  var KINDS = {
    area:    { metric: ["m2", 1], imperial: ["ft2", U.ft2], round: [1, 0] },
    len:     { metric: ["m", 1], imperial: ["ft", U.ft], round: [2, 2] },
    roll:    { metric: ["m", 1], imperial: ["in", U.in], round: [2, 1] },
    small:   { metric: ["cm", 0.01], imperial: ["in", U.in], round: [1, 2] },
    joint:   { metric: ["mm", 0.001], imperial: ["in", U.in], round: [1, 3] },
    density: { metric: ["tm3", 1], imperial: ["tonyd3", T.TON_YD3], round: [2, 2] },
    bagVol:  { metric: ["L", 0.001], imperial: ["ft3", U.ft3], round: [0, 2] },
    bagMass: { metric: ["kg", 1], imperial: ["lb", U.lb], round: [1, 0] },
    rise:    { metric: ["cm", 0.01], imperial: ["in", U.in], round: [1, 2] },
    perArea: { metric: ["m2", 1], imperial: ["ft2", 1 / U.ft2], round: [2, 3] }   // a price per m² or ft²
  };
  function factor(kind, sys) { return KINDS[kind][sys === "imperial" ? "imperial" : "metric"][1]; }
  function unitKey(kind, sys) { return KINDS[kind][sys === "imperial" ? "imperial" : "metric"][0]; }

  var UNITS = {
    en: { m2: "m²", ft2: "ft²", yd2: "yd²", m: "m", ft: "ft", in: "in", cm: "cm", mm: "mm",
          tm3: "t/m³", tonyd3: "tons/yd³", L: "L", ft3: "ft³", kg: "kg", lb: "lb",
          m3: "m³", yd3: "yd³", t: "t", ton: "US tons", acre: "acres", ha: "ha", are: "ares", pogon: "pogon" },
    ro: { m2: "mp", ft2: "ft²", yd2: "yd²", m: "m", ft: "ft", in: "in", cm: "cm", mm: "mm",
          tm3: "t/mc", tonyd3: "tons/yd³", L: "L", ft3: "ft³", kg: "kg", lb: "lb",
          m3: "mc", yd3: "yd³", t: "t", ton: "tone SUA", acre: "acri", ha: "ha", are: "ari", pogon: "pogoane" }
  };
  function un(ctx, key) { return UNITS[ctx.lang][key] || key; }

  /* Romanian puts "de" between a number and its noun from 20 on (20 de role, 101 role,
     120 de role). bare: no "de", for a unit label under a big number. */
  function plural(ctx, count, en1, enN, ro1, roN, bare) {
    if (ctx.lang !== "ro") return count === 1 ? en1 : enN;
    if (count === 1) return ro1;
    var c = Math.abs(count);
    var de = !bare && Math.floor(c) === c && c >= 20 && (c % 100 === 0 || c % 100 >= 20);
    return (de ? "de " : "") + roN;
  }
  function counted(ctx, c, en1, enN, ro1, roN) { return n(ctx, c, 0) + " " + plural(ctx, c, en1, enN, ro1, roN); }

  // A number for an input box: no thousands marks, so it reads back the same way.
  function inputNum(ctx, v, decimals) {
    if (!T.isNum(v)) return "";
    var s = T.format(v, decimals, ctx.lang, true);
    return ctx.lang === "ro" ? s.replace(/\./g, "") : s.replace(/,/g, "");
  }
  function inputSig(ctx, v, sig) {
    if (!T.isNum(v)) return "";
    var s = T.formatSig(v, sig, ctx.lang);
    return ctx.lang === "ro" ? s.replace(/\./g, "") : s.replace(/,/g, "");
  }

  function errText(ctx, code) {
    switch (code) {
      case "nan": return tr(ctx, "Type a number, like 12.5 or 12,5.", "Scrie un număr, de exemplu 12,5.");
      case "pos": return tr(ctx, "Has to be more than zero.", "Trebuie să fie mai mare decât zero.");
      case "nonneg": return tr(ctx, "Can't be negative.", "Nu poate fi negativ.");
      case "int": return tr(ctx, "Whole numbers only.", "Doar numere întregi.");
      case "big": return tr(ctx, "Too big to be a real measurement.", "Prea mare ca să fie o măsurătoare reală.");
      case "pct": return tr(ctx, "Use 0 to 100.", "Folosește o valoare între 0 și 100.");
      case "deg": return tr(ctx, "Has to be less than 90°.", "Trebuie să fie sub 90°.");
      default: return tr(ctx, "Check this value.", "Verifică valoarea.");
    }
  }

  /* Reads the typed text against a schema. Rules: "pos" > 0, "nonneg" ≥ 0, "int" whole ≥ 0,
     "pct" 0–100; a leading "?" makes the field optional. */
  function read(raw, schema, ctx) {
    var r = { v: {}, errors: {}, missing: [], ok: true };
    Object.keys(schema).forEach(function (k) {
      var rule = schema[k];
      var optional = rule.charAt(0) === "?";
      if (optional) rule = rule.slice(1);
      var x = T.parseNumber(raw[k], ctx.lang);
      if (x === null) {
        r.v[k] = null;
        if (!optional) { r.missing.push(k); r.ok = false; }
        return;
      }
      var e = null;
      if (Number.isNaN(x)) e = "nan";
      else if (Math.abs(x) > T.LIMIT) e = "big";
      else if (rule === "pos" && x <= 0) e = "pos";
      else if ((rule === "nonneg" || rule === "int" || rule === "pct") && x < 0) e = "nonneg";
      else if (rule === "int" && Math.floor(x) !== x) e = "int";
      else if (rule === "pct" && x > 100) e = "pct";
      if (e) { r.errors[k] = errText(ctx, e); r.ok = false; r.v[k] = null; }
      else r.v[k] = x;
    });
    return r;
  }

  function result(r) {
    return { ok: r ? r.ok : true, errors: r ? r.errors : {}, out: {}, rows: {}, msg: "", live: "", svg: null, svgLabel: "", fill: null, rowErrors: null };
  }
  function blank(res, ctx, r, msg) {
    res.ok = false;
    res.out.main = "–";
    var hasErrors = r && Object.keys(r.errors).length;
    res.msg = msg || (hasErrors
      ? tr(ctx, "Fix the marked field to see the result.", "Corectează câmpul marcat ca să vezi rezultatul.")
      : tr(ctx, "Fill in every field to see the result.", "Completează toate câmpurile ca să vezi rezultatul."));
    res.live = res.msg;
    return res;
  }
  function money(ctx, v) {
    var s = n(ctx, v, v < 100 ? 2 : 0, v < 100);
    return "≈ " + s + (ctx.lang === "ro" ? " lei" : "");
  }

  /* ---------- Sketches (SVG markup as strings) ---------- */

  var VB = { w: 480, h: 320, pad: 34 };

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function f1(x) { return (Math.round(x * 10) / 10).toString(); }
  function textWidth(s, size) { return String(s).length * size * 0.56 + 14; }

  function tag(x, y, text, cls) {
    var w = textWidth(text, 13);
    return '<g class="pv-tag' + (cls ? " " + cls : "") + '" transform="translate(' + f1(x) + " " + f1(y) + ')">' +
      '<rect x="' + f1(-w / 2) + '" y="-12" width="' + f1(w) + '" height="24" rx="6"/>' +
      '<text y="4.5">' + esc(text) + "</text></g>";
  }
  function corner(x, y, letter) {
    return '<g class="pv-corner" transform="translate(' + f1(x) + " " + f1(y) + ')"><circle r="12"/>' +
      '<text y="4.5">' + esc(letter) + "</text></g>";
  }
  function letterAt(i) {
    var a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    return i < 26 ? a.charAt(i) : a.charAt(Math.floor(i / 26) - 1) + a.charAt(i % 26);
  }

  // Fits points into the sketch box, y up. Returns the mapper and the scale.
  function fitter(points, w, h, pad) {
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    points.forEach(function (p) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    });
    var bw = maxX - minX || 1, bh = maxY - minY || 1;
    var s = Math.min((w - 2 * pad) / bw, (h - 2 * pad) / bh);
    var ox = (w - bw * s) / 2, oy = (h - bh * s) / 2;
    return {
      s: s,
      map: function (p) { return { x: ox + (p.x - minX) * s, y: h - (oy + (p.y - minY) * s) }; }
    };
  }

  function centroid(pts) {
    var a = 0, cx = 0, cy = 0;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], q = pts[(i + 1) % pts.length];
      var c = p.x * q.y - q.x * p.y;
      a += c; cx += (p.x + q.x) * c; cy += (p.y + q.y) * c;
    }
    if (Math.abs(a) < 1e-9) {
      var sx = 0, sy = 0;
      pts.forEach(function (p) { sx += p.x; sy += p.y; });
      return { x: sx / pts.length, y: sy / pts.length };
    }
    return { x: cx / (3 * a), y: cy / (3 * a) };
  }

  /* A plot sketch: fill, edge, side tags, corner letters, the area in the middle.
     sideText(i) gives the label for side i (from corner i to i+1), diag optional [i, j]. */
  function plotSketch(points, sideText, areaText, diag) {
    var fit = fitter(points, VB.w, VB.h, VB.pad);
    var P = points.map(fit.map);
    var poly = P.map(function (p) { return f1(p.x) + "," + f1(p.y); }).join(" ");
    var out = '<polygon class="pv-fill" points="' + poly + '"/>';
    if (diag) {
      var a = P[diag[0]], b = P[diag[1]];
      out += '<line class="pv-diag" x1="' + f1(a.x) + '" y1="' + f1(a.y) + '" x2="' + f1(b.x) + '" y2="' + f1(b.y) + '"/>';
    }
    out += '<polygon class="pv-edge" points="' + poly + '"/>';
    var many = P.length > 8;
    for (var i = 0; i < P.length; i++) {
      var p = P[i], q = P[(i + 1) % P.length];
      var len = Math.hypot(q.x - p.x, q.y - p.y);
      var text = sideText(i);
      if (!many && text && len > textWidth(text, 13) * 0.9) out += tag((p.x + q.x) / 2, (p.y + q.y) / 2, text);
    }
    if (diag && sideText("diag")) {
      var d1 = P[diag[0]], d2 = P[diag[1]];
      out += tag(d1.x + (d2.x - d1.x) * 0.3, d1.y + (d2.y - d1.y) * 0.3, sideText("diag"), "pv-tag-diag");
    }
    if (areaText) {
      var c = fit.map(centroid(points));
      if (diag) c = { x: c.x, y: c.y + 26 };
      out += tag(c.x, c.y, areaText, "pv-area");
    }
    P.forEach(function (p, k) { out += corner(p.x, p.y, letterAt(k)); });
    return out;
  }

  /* ---------- Irregular area ---------- */

  var AREA_OUT = ["m2", "ft2", "acre", "are", "ha", "pogon"];

  function areaOutputs(res, ctx, m2) {
    var main = ctx.lang !== "ro" && ctx.sys === "imperial" ? "ft2" : "m2";
    var mainVal = main === "ft2" ? m2 / U.ft2 : m2;
    res.out.main = n(ctx, mainVal, mainVal >= 10000 ? 0 : mainVal >= 10 ? 1 : 2);
    res.out.mainUnit = un(ctx, main);
    var conv = T.convertArea(m2, "m2").values;
    AREA_OUT.forEach(function (k) {
      if (k === "m2" || k === "ft2") res.out[k] = n(ctx, conv[k], conv[k] >= 10000 ? 0 : 1) + " " + un(ctx, k);
      else res.out[k] = T.formatSig(conv[k], 4, ctx.lang) + " " + un(ctx, k);
    });
    return mainVal;
  }

  function lenText(ctx, v, sys) {
    return n(ctx, v, v >= 100 ? 0 : 1, false) + " " + un(ctx, unitKey("len", sys));
  }

  function triangleError(ctx, h, names, unit) {
    // names: [side names] for the message; h: heron() result.
    if (h.error === "impossible") {
      return tr(ctx,
        "Can't close: the two shorter sides add up to " + n(ctx, h.others, 2, true) + " " + unit + ", less than the longest (" + n(ctx, h.longest, 2, true) + " " + unit + "). One of them is mismeasured.",
        "Nu se poate închide: cele două laturi mai scurte au împreună " + n(ctx, h.others, 2, true) + " " + unit + ", mai puțin decât cea mai lungă (" + n(ctx, h.longest, 2, true) + " " + unit + "). Una dintre ele e măsurată greșit.");
    }
    if (h.error === "flat") {
      return tr(ctx,
        "Flat: the two shorter sides add up to the longest, so the three corners sit on one straight line.",
        "Plat: cele două laturi mai scurte dau împreună cât cea mai lungă, deci cele trei colțuri sunt pe o linie dreaptă.");
    }
    return errText(ctx, h.error === "positive" ? "pos" : "nan");
  }

  function viewArea(raw, ctx) {
    var method = raw.method || "quad";
    var sys = ctx.lang === "ro" ? "metric" : ctx.sys;
    var lu = un(ctx, unitKey("len", sys));
    var f = factor("len", sys);
    var res;

    if (method === "quad") {
      var r = read(raw, { ab: "pos", bc: "pos", cd: "pos", da: "pos", ac: "pos" }, ctx);
      res = result(r);
      if (!r.ok) return blank(res, ctx, r);
      var v = r.v;
      var q = T.quad(v.ab, v.bc, v.cd, v.da, v.ac);
      if (!q.ok) {
        var bad = !q.t1.ok ? q.t1 : q.t2;
        var which = !q.t1.ok ? "A–B–C" : "A–C–D";
        var why = triangleError(ctx, bad, null, lu);
        // Any of the three sides could be the wrong one: mark them all, explain once below.
        (!q.t1.ok ? ["ab", "bc", "ac"] : ["cd", "da", "ac"]).forEach(function (k) { res.errors[k] = " "; });
        return blank(res, ctx, null, tr(ctx, "Triangle " + which + ": ", "Triunghiul " + which + ": ") + why);
      }
      var m2 = q.area * f * f;
      var shown = areaOutputs(res, ctx, m2);
      res.out.perimeter = lenText(ctx, q.perimeter, sys);
      res.rows.perimeter = true;
      res.out.work = tr(ctx,
        "Triangle A–B–C " + n(ctx, q.t1.area, 1) + " + triangle A–C–D " + n(ctx, q.t2.area, 1) + " = " + n(ctx, q.area, 1) + " " + un(ctx, unitKey("area", sys)),
        "Triunghiul A–B–C " + n(ctx, q.t1.area, 1) + " + triunghiul A–C–D " + n(ctx, q.t2.area, 1) + " = " + n(ctx, q.area, 1) + " mp");
      var sides = [v.ab, v.bc, v.cd, v.da];
      res.svg = plotSketch(q.points, function (i) {
        return i === "diag" ? lenText(ctx, v.ac, sys) : lenText(ctx, sides[i], sys);
      }, res.out.main + " " + res.out.mainUnit, [0, 2]);
      res.svgLabel = tr(ctx, "Sketch of the plot to scale: corners A, B, C, D and the diagonal A–C.",
        "Schița terenului la scară: colțurile A, B, C, D și diagonala A–C.");
      res.live = res.out.main + " " + res.out.mainUnit + ", " + tr(ctx, "perimeter ", "perimetru ") + res.out.perimeter;
      return res;
    }

    if (method === "tri") {
      var list = raw.tri || [];
      res = result(null);
      res.rowErrors = [];
      var tris = [], missing = false, broken = false;
      list.forEach(function (row, i) {
        var nums = row.map(function (s) { return T.parseNumber(s, ctx.lang); });
        if (nums.some(function (x) { return x === null; })) { missing = true; res.rowErrors[i] = null; tris.push(null); return; }
        if (nums.some(function (x) { return Number.isNaN(x); })) { broken = true; res.rowErrors[i] = errText(ctx, "nan"); tris.push(null); return; }
        if (nums.some(function (x) { return Math.abs(x) > T.LIMIT; })) { broken = true; res.rowErrors[i] = errText(ctx, "big"); tris.push(null); return; }
        var h = T.heron(nums[0], nums[1], nums[2]);
        if (!h.ok) { broken = true; res.rowErrors[i] = triangleError(ctx, h, null, lu); tris.push(null); return; }
        res.rowErrors[i] = null;
        tris.push({ sides: nums, area: h.area });
      });
      res.svg = trianglesSketch(tris, ctx, sys);
      res.svgLabel = tr(ctx, "Each triangle drawn to the same scale.", "Fiecare triunghi desenat la aceeași scară.");
      if (!list.length) return blank(res, ctx, null);
      if (broken) return blank(res, ctx, null, tr(ctx, "One of the triangles can't exist. See the note under it.", "Unul dintre triunghiuri nu poate exista. Vezi nota de sub el."));
      if (missing) return blank(res, ctx, null);
      var total = 0;
      tris.forEach(function (t) { total += t.area; });
      areaOutputs(res, ctx, total * f * f);
      res.rows.perimeter = false;
      res.out.work = tris.map(function (t, i) { return "T" + (i + 1) + " " + n(ctx, t.area, 1); }).join(" + ") +
        " = " + n(ctx, total, 1) + " " + un(ctx, unitKey("area", sys));
      res.live = res.out.main + " " + res.out.mainUnit + tr(ctx, " from ", " din ") + counted(ctx, tris.length, "triangle", "triangles", "triunghi", "triunghiuri");
      return res;
    }

    // Corner coordinates.
    var rows = raw.pts || [];
    res = result(null);
    res.rowErrors = [];
    var pts = [], incomplete = false, wrong = false;
    rows.forEach(function (row, i) {
      var x = T.parseNumber(row[0], ctx.lang), y = T.parseNumber(row[1], ctx.lang);
      if (x === null || y === null) { incomplete = true; res.rowErrors[i] = null; return; }
      if (Number.isNaN(x) || Number.isNaN(y)) { wrong = true; res.rowErrors[i] = errText(ctx, "nan"); return; }
      if (Math.abs(x) > T.LIMIT || Math.abs(y) > T.LIMIT) { wrong = true; res.rowErrors[i] = errText(ctx, "big"); return; }
      res.rowErrors[i] = null;
      pts.push({ x: x, y: y });
    });
    if (wrong) return blank(res, ctx, null);
    if (incomplete || pts.length < 3) {
      return blank(res, ctx, null, pts.length < 3 && !incomplete
        ? tr(ctx, "A plot needs at least three corners.", "Un teren are nevoie de cel puțin trei colțuri.")
        : null);
    }
    var poly = T.polygon(pts);
    if (!poly.ok) {
      if (poly.error === "crossing") {
        var s = poly.sides;
        res.svg = plotSketch(pts, function () { return ""; }, "", null);
        res.svgLabel = tr(ctx, "Sketch of the corners as typed; two sides cross.", "Schița colțurilor așa cum le-ai scris; două laturi se intersectează.");
        return blank(res, ctx, null, tr(ctx,
          "Sides " + letterAt(s[0]) + letterAt((s[0] + 1) % pts.length) + " and " + letterAt(s[1]) + letterAt((s[1] + 1) % pts.length) + " cross. List the corners in the order you would walk round the plot.",
          "Laturile " + letterAt(s[0]) + letterAt((s[0] + 1) % pts.length) + " și " + letterAt(s[1]) + letterAt((s[1] + 1) % pts.length) + " se intersectează. Scrie colțurile în ordinea în care ai merge pe lângă teren."));
      }
      return blank(res, ctx, null, tr(ctx, "All the corners sit on one straight line, so there is no area.", "Toate colțurile sunt pe o singură linie dreaptă, deci nu există suprafață."));
    }
    areaOutputs(res, ctx, poly.area * f * f);
    res.out.perimeter = lenText(ctx, poly.perimeter, sys);
    res.rows.perimeter = true;
    res.out.work = tr(ctx, "Shoelace sum ÷ 2 = ", "Suma „în cruce” ÷ 2 = ") + n(ctx, poly.area, 1) + " " + un(ctx, unitKey("area", sys));
    res.svg = plotSketch(pts, function (i) {
      var p = pts[i], q = pts[(i + 1) % pts.length];
      return lenText(ctx, Math.hypot(q.x - p.x, q.y - p.y), sys);
    }, res.out.main + " " + res.out.mainUnit, null);
    res.svgLabel = tr(ctx, "Sketch of the plot from the corner coordinates, to scale.", "Schița terenului din coordonatele colțurilor, la scară.");
    res.live = res.out.main + " " + res.out.mainUnit + ", " + tr(ctx, "perimeter ", "perimetru ") + res.out.perimeter;
    return res;
  }

  function trianglesSketch(tris, ctx, sys) {
    var count = tris.length || 1;
    var cols = Math.min(count, 3), rowsN = Math.ceil(count / cols);
    var cw = VB.w / cols, ch = 150;
    var max = 0;
    tris.forEach(function (t) { if (t) max = Math.max(max, t.sides[0], t.sides[1], t.sides[2]); });
    var s = max ? Math.min(cw - 40, ch - 48) / max : 1;
    var out = "";
    tris.forEach(function (t, i) {
      var cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch;
      out += '<text class="pv-name" x="' + f1(cx + 12) + '" y="' + f1(cy + 22) + '">T' + (i + 1) + "</text>";
      if (!t) {
        out += '<rect class="pv-missing" x="' + f1(cx + 24) + '" y="' + f1(cy + 34) + '" width="' + f1(cw - 48) + '" height="' + f1(ch - 60) + '" rx="10"/>' +
          '<text class="pv-q" x="' + f1(cx + cw / 2) + '" y="' + f1(cy + ch / 2 + 12) + '">?</text>';
        return;
      }
      var a = t.sides[0], b = t.sides[1], c = t.sides[2];
      var px = (a * a + b * b - c * c) / (2 * a), py = Math.sqrt(Math.max(0, b * b - px * px));
      var pts = [{ x: 0, y: 0 }, { x: a, y: 0 }, { x: px, y: py }];
      var minX = Math.min(0, px), maxX = Math.max(a, px);
      var w = (maxX - minX) * s, h = py * s;
      var ox = cx + (cw - w) / 2 - minX * s, oy = cy + ch - 18 - (ch - 48 - h) / 2;
      var P = pts.map(function (p) { return { x: ox + p.x * s, y: oy - p.y * s }; });
      var poly = P.map(function (p) { return f1(p.x) + "," + f1(p.y); }).join(" ");
      out += '<polygon class="pv-fill" points="' + poly + '"/><polygon class="pv-edge" points="' + poly + '"/>';
      var c2 = { x: (P[0].x + P[1].x + P[2].x) / 3, y: (P[0].y + P[1].y + P[2].y) / 3 };
      out += '<text class="pv-small" x="' + f1(c2.x) + '" y="' + f1(c2.y + 4) + '">' + esc(n(ctx, t.area, t.area >= 100 ? 0 : 1)) + "</text>";
    });
    return '<g data-h="' + (rowsN * ch) + '">' + out + "</g>";
  }

  /* ---------- Sod / turf ---------- */

  function viewSod(raw, ctx) {
    var sys = ctx.lang === "ro" ? "metric" : ctx.sys;
    var r = read(raw, { area: "pos", waste: "pct", rollLength: "pos", rollWidth: "pos", pallet: "pos", price: "?nonneg" }, ctx);
    var res = result(r);
    if (!r.ok) return blank(res, ctx, r);
    var v = r.v, af = factor("area", sys), rf = factor("roll", sys);
    var x = T.sod({
      area: v.area * af, waste: v.waste,
      rollLength: v.rollLength * rf, rollWidth: v.rollWidth * rf,
      palletArea: v.pallet * af,
      price: v.price, priceBasis: raw.priceBasis || "area", priceArea: af
    });
    var au = un(ctx, unitKey("area", sys));
    var A = function (m2, d) { return n(ctx, m2 / af, d === undefined ? 1 : d, true) + " " + au; };
    res.out.main = n(ctx, x.rolls, 0);
    res.out.mainUnit = plural(ctx, x.rolls, "roll", "rolls", "rolă", "role", true);
    res.out.need = A(x.need);
    res.out.ordered = A(x.ordered);
    res.out.rollArea = A(x.rollArea, 2);
    res.out.perPallet = counted(ctx, x.perPallet, "roll", "rolls", "rolă", "role");
    var pal;
    if (x.rolls === 0) pal = "0";
    else if (x.fullPallets === 0) pal = tr(ctx, "Less than one pallet", "Sub un palet");
    else {
      pal = counted(ctx, x.fullPallets, "full pallet", "full pallets", "palet plin", "paleți plini");
      if (x.looseRolls) pal += " + " + counted(ctx, x.looseRolls, "roll", "rolls", "rolă", "role");
    }
    res.out.pallets = pal;
    res.rows.cost = x.cost !== null;
    res.out.cost = x.cost !== null ? money(ctx, x.cost) : "";
    res.out.work = A(v.area * af) + " + " + n(ctx, v.waste, 1, true) + "% = " + A(x.need) + " ÷ " + A(x.rollArea, 2) +
      tr(ctx, " per roll = ", " pe rolă = ") + counted(ctx, x.rolls, "roll", "rolls", "rolă", "role");
    res.live = counted(ctx, x.rolls, "roll", "rolls", "rolă", "role") + ", " + pal +
      (x.cost !== null ? ", " + tr(ctx, "cost ", "cost ") + res.out.cost : "");
    return res;
  }

  /* ---------- Gravel, soil, mulch ---------- */

  function viewMaterial(raw, ctx) {
    var sys = ctx.lang === "ro" ? "metric" : ctx.sys;
    var mode = raw.bagMode === "mass" ? "mass" : "volume";
    var r = read(raw, { area: "pos", depth: "pos", density: "pos", extra: "pct", bag: "pos" }, ctx);
    var res = result(r);
    if (!r.ok) return blank(res, ctx, r);
    var v = r.v;
    var x = T.material({
      area: v.area * factor("area", sys),
      depth: v.depth * factor("small", sys),
      extra: v.extra,
      density: v.density * factor("density", sys),
      bagMode: mode,
      bagSize: v.bag * factor(mode === "mass" ? "bagMass" : "bagVol", sys)
    });
    res.out.main = n(ctx, x.bags, 0);
    res.out.mainUnit = plural(ctx, x.bags, "bag", "bags", "sac", "saci", true);
    var vol, volAlt, wt, wtAlt;
    if (sys === "imperial") {
      vol = n(ctx, x.volume / U.yd3, 2) + " " + un(ctx, "yd3");
      volAlt = n(ctx, x.volume / U.ft3, 1) + " " + un(ctx, "ft3");
      wt = n(ctx, x.tonnes * 1000 / U.shortTon, 2) + " " + un(ctx, "ton");
      wtAlt = n(ctx, x.tonnes * 1000 / U.lb, 0) + " " + un(ctx, "lb");
    } else {
      vol = n(ctx, x.volume, 2) + " " + un(ctx, "m3");
      volAlt = n(ctx, x.volume / U.yd3, 2) + " " + un(ctx, "yd3");
      wt = n(ctx, x.tonnes, 2) + " " + tr(ctx, "t", "tone");
      wtAlt = n(ctx, x.tonnes * 1000, 0) + " kg";
    }
    res.out.volume = vol;
    res.out.volumeAlt = volAlt;
    res.out.weight = wt;
    res.out.weightAlt = wtAlt;
    var net = sys === "imperial" ? n(ctx, x.net / U.yd3, 2) + " " + un(ctx, "yd3") : n(ctx, x.net, 2) + " " + un(ctx, "m3");
    res.out.net = net;
    var areaTxt = n(ctx, v.area, 1, true) + " " + un(ctx, unitKey("area", sys));
    var depthTxt = n(ctx, v.depth, 2, true) + " " + un(ctx, unitKey("small", sys));
    res.out.work = areaTxt + " × " + depthTxt + " = " + net + " + " + n(ctx, v.extra, 1, true) + "% = " + vol;
    res.live = counted(ctx, x.bags, "bag", "bags", "sac", "saci") + ", " + vol + ", " + wt;
    return res;
  }

  /* ---------- Fence ---------- */

  function viewFence(raw, ctx) {
    var sys = ctx.lang === "ro" ? "metric" : ctx.sys;
    var type = raw.type === "rail" || raw.type === "mesh" ? raw.type : "panel";
    var schema = { length: "pos", corners: "int", gates: "int", gateWidth: "nonneg" };
    if (type === "panel") { schema.panelWidth = "pos"; schema.postWidth = "nonneg"; }
    else schema.spacing = "pos";
    if (type === "rail") schema.rails = "int";
    if (type === "mesh") schema.rollLength = "pos";
    var r = read(raw, schema, ctx);
    var res = result(r);
    if (!r.ok) return blank(res, ctx, r);
    var v = r.v, lf = factor("len", sys);
    if (v.gates > 0 && v.gateWidth === 0) {
      res.errors.gateWidth = errText(ctx, "pos");
      return blank(res, ctx, null, tr(ctx, "Give the gate a width, or set gates to 0.", "Dă-i porții o lățime sau pune 0 la porți."));
    }
    var x = T.fence({
      type: type,
      length: v.length * lf,
      panelWidth: (v.panelWidth || 0) * lf,
      postWidth: (v.postWidth || 0) * factor("small", sys),
      spacing: (v.spacing || 0) * lf,
      corners: v.corners, gates: v.gates, gateWidth: v.gateWidth * lf,
      rails: v.rails || 0,
      rollLength: (v.rollLength || 0) * lf,
      closed: raw.closed === true || raw.closed === "true"
    });
    if (!x.ok) {
      res.errors.gates = " ";
      return blank(res, ctx, null, tr(ctx, "The gates add up to the whole run or more. Check the length and the gate width.",
        "Porțile ocupă toată lungimea sau mai mult. Verifică lungimea și lățimea porții."));
    }
    var L = function (m) { return n(ctx, m / lf, 2, true) + " " + un(ctx, unitKey("len", sys)); };
    res.out.main = n(ctx, x.posts, 0);
    res.out.mainUnit = plural(ctx, x.posts, "post", "posts", "stâlp", "stâlpi", true);
    res.rows.panels = type === "panel";
    res.rows.rails = type === "rail";
    res.rows.rolls = type === "mesh";
    res.rows.gatePosts = v.gates > 0;
    res.out.panels = type === "panel" ? n(ctx, x.panels, 0) : "";
    res.out.rails = type === "rail" ? counted(ctx, x.rails, "rail", "rails", "riglă", "rigle") + " " + tr(ctx, "of ", "de ") + L(x.railLength) : "";
    res.out.rolls = type === "mesh" ? counted(ctx, x.rolls, "roll", "rolls", "rolă", "role") + " " + tr(ctx, "of ", "de ") + L(v.rollLength * lf) : "";
    res.out.bays = n(ctx, x.bays, 0);
    res.out.gatePosts = n(ctx, x.gatePosts, 0) + tr(ctx, ", included", ", incluși");
    res.out.fenced = L(x.fenced);
    res.out.centres = L(x.centres);
    var gateNote = v.gates ? tr(ctx, " − gates ", " − porți ") + L(v.gates * v.gateWidth * lf) : "";
    res.out.work = L(v.length * lf) + gateNote + " = " + L(x.fenced) + " ÷ " + L(x.centres) + " → " +
      counted(ctx, x.bays, "bay", "bays", "travee", "travee") + " → " + counted(ctx, x.posts, "post", "posts", "stâlp", "stâlpi");
    var second = type === "panel" ? counted(ctx, x.panels, "panel", "panels", "panou", "panouri")
      : type === "rail" ? res.out.rails : res.out.rolls;
    res.live = counted(ctx, x.posts, "post", "posts", "stâlp", "stâlpi") + ", " + second;
    // Each straight piece is rounded up on its own; if the sides happen to divide evenly, fewer.
    res.rows.minimum = x.minPosts !== x.posts;
    res.out.minimum = counted(ctx, x.minPosts, "post", "posts", "stâlp", "stâlpi") +
      (type === "panel" ? ", " + counted(ctx, x.minBays, "panel", "panels", "panou", "panouri")
        : type === "rail" ? ", " + counted(ctx, x.minBays * v.rails, "rail", "rails", "riglă", "rigle") : "");
    return res;
  }

  /* ---------- Pavers ---------- */

  function viewPavers(raw, ctx) {
    var sys = ctx.lang === "ro" ? "metric" : ctx.sys;
    var r = read(raw, { area: "pos", length: "pos", width: "pos", joint: "nonneg", waste: "pct", base: "nonneg", sand: "nonneg" }, ctx);
    var res = result(r);
    if (!r.ok) return blank(res, ctx, r);
    var v = r.v, sf = factor("small", sys), af = factor("area", sys);
    var x = T.pavers({
      area: v.area * af, length: v.length * sf, width: v.width * sf,
      joint: v.joint * factor("joint", sys), waste: v.waste,
      base: v.base * sf, sand: v.sand * sf
    });
    var au = un(ctx, unitKey("area", sys));
    res.out.main = n(ctx, x.count, 0);
    res.out.mainUnit = plural(ctx, x.count, "paver", "pavers", "pavea", "pavele", true);
    res.out.perArea = n(ctx, x.perM2 * af, 1) + tr(ctx, " per ", " pe ") + au;
    res.out.net = n(ctx, Math.ceil(x.net - 1e-9), 0);
    var vol = function (m3) {
      return sys === "imperial" ? n(ctx, m3 / U.yd3, 2) + " " + un(ctx, "yd3") : n(ctx, m3, 2) + " " + un(ctx, "m3");
    };
    var wt = function (t) {
      return sys === "imperial" ? n(ctx, t * 1000 / U.shortTon, 1) + " " + un(ctx, "ton") : n(ctx, t, 1) + " " + tr(ctx, "t", "tone");
    };
    res.out.base = vol(x.baseVolume);
    res.out.baseT = "≈ " + wt(x.baseTonnes);
    res.out.sand = vol(x.sandVolume);
    res.out.sandT = "≈ " + wt(x.sandTonnes);
    var size = n(ctx, v.length, 1, true) + " × " + n(ctx, v.width, 1, true) + " " + un(ctx, unitKey("small", sys));
    res.out.work = n(ctx, v.area, 1, true) + " " + au + " × " + n(ctx, x.perM2 * af, 2) + tr(ctx, " per ", " pe ") + au +
      " (" + size + tr(ctx, " + joint", " + rost") + ") + " + n(ctx, v.waste, 1, true) + "% = " + counted(ctx, x.count, "paver", "pavers", "pavea", "pavele");
    res.live = counted(ctx, x.count, "paver", "pavers", "pavea", "pavele") + ", " + tr(ctx, "sub-base ", "fundație ") + res.out.base;
    return res;
  }

  /* ---------- Slope ---------- */

  var BAND_TEXT = {
    flat: ["Dead flat. Water will sit on it.", "Complet plat. Apa va băltí."],
    tooFlat: ["Under 1%. Too flat to rely on for drainage; water will find the low spots.", "Sub 1%. Prea plat ca să conteze pe scurgere; apa își găsește singură gropile."],
    paving: ["About the fall used for patios and paving (1:100 to 1:50).", "Cam panta folosită la terase și pavaje (1:100 până la 1:50)."],
    lawn: ["Drains well. A common range for lawns and for ground falling away from a house.", "Se scurge bine. Un interval obișnuit pentru gazon și pentru terenul care coboară de lângă casă."],
    path: ["Gentle to walk. Fine for paths and most driveways.", "Se urcă ușor. Bun pentru alei și majoritatea intrărilor auto."],
    steep: ["Steeper than 1:12, a common upper limit for access ramps. OK for a short driveway.", "Mai abruptă de 1:12, o limită uzuală pentru rampe de acces. Merge la o intrare auto scurtă."],
    verySteep: ["Steep. Mowing and wheelbarrows get hard; terracing is worth a look.", "Abruptă. Cositul și roaba devin grele; merită luate în calcul terasele."],
    bank: ["Steeper than 1:3. Treat it as a bank: plant it or retain it rather than mow it.", "Mai abruptă de 1:3. Trateaz-o ca pe un taluz: plantezi sau sprijini, nu cosești."]
  };

  function ratioText(ctx, s) {
    if (!isFinite(s.ratio)) return tr(ctx, "flat", "plat");
    return "1:" + n(ctx, s.ratio, s.ratio >= 100 ? 0 : 1, true);
  }

  function viewSlope(raw, ctx) {
    var sys = ctx.lang === "ro" ? "metric" : ctx.sys;
    var src = ctx.source || "rise";
    var res = result(null), s;
    var runVal = T.parseNumber(raw.run, ctx.lang);
    var lf = factor("len", sys), rf = factor("rise", sys);
    if (src === "rise" || src === "run") {
      var r = read(raw, { rise: "nonneg", run: "pos" }, ctx);
      res = result(r);
      if (!r.ok) return blank(res, ctx, r);
      s = T.slopeFromRiseRun(r.v.rise * rf, r.v.run * lf);
    } else {
      var rule = { percent: "nonneg", degrees: "nonneg", ratio: "pos", inft: "nonneg", cmm: "nonneg" }[src];
      var one = {}; one[src] = rule;
      var r2 = read(raw, one, ctx);
      res = result(r2);
      if (!r2.ok) return blank(res, ctx, r2);
      var val = r2.v[src];
      s = src === "degrees" ? T.slopeFromDegrees(val)
        : src === "ratio" ? T.slopeFromRatio(val)
        : src === "inft" ? T.slopeFromInPerFt(val)
        : T.slopeFromPercent(val);
      if (!s.ok) {
        res.errors[src] = errText(ctx, s.error === "deg" ? "deg" : s.error === "positive" ? "pos" : s.error === "big" ? "big" : "nonneg");
        return blank(res, ctx, null, null);
      }
      // The grade stands on its own; the rise needs a run to go with it.
      if (runVal !== null && !(runVal > 0)) res.errors.run = errText(ctx, Number.isNaN(runVal) ? "nan" : "pos");
      else if (runVal > T.LIMIT) res.errors.run = errText(ctx, "big");
      var runOk = runVal > 0 && runVal <= T.LIMIT;
      res.fill = { rise: runOk ? inputNum(ctx, runVal * lf * s.percent / 100 / rf, 2) : "" };
    }
    if (!s.ok) {
      res.errors.run = errText(ctx, "pos");
      return blank(res, ctx, null, null);
    }
    res.fill = res.fill || {};
    if (src !== "percent") res.fill.percent = inputNum(ctx, s.percent, 2);
    if (src !== "degrees") res.fill.degrees = inputNum(ctx, s.degrees, 2);
    if (src !== "ratio") res.fill.ratio = isFinite(s.ratio) ? inputNum(ctx, s.ratio, 1) : "";
    if (src !== "inft") res.fill.inft = inputNum(ctx, s.inPerFt, 3);
    if (src !== "cmm") res.fill.cmm = inputNum(ctx, s.cmPerM, 2);

    res.out.main = n(ctx, s.percent, s.percent >= 100 ? 0 : s.percent >= 10 ? 1 : 2, true);
    res.out.mainUnit = "%";
    res.out.deg = n(ctx, s.degrees, 2) + "°";
    res.out.ratio = ratioText(ctx, s);
    var frac = T.inchFraction(s.inPerFt, 16);
    res.out.inft = ctx.lang === "ro"
      ? n(ctx, s.cmPerM, 2, true) + " cm/m"
      : n(ctx, s.inPerFt, 3, true) + " in/ft" + (frac && frac !== "0" && /\//.test(frac) ? " (≈ " + frac + " in)" : "");
    var band = T.slopeBand(s.percent);
    res.out.band = band ? BAND_TEXT[band][ctx.lang === "ro" ? 1 : 0] : "";
    var byRise = src === "rise" || src === "run";
    var runShown = byRise ? T.parseNumber(raw.run, ctx.lang) : runVal;
    var riseShown = byRise ? T.parseNumber(raw.rise, ctx.lang) : runShown * lf * s.percent / 100 / rf;
    res.out.work = !(runShown > 0) || res.errors.run ? "" :
      n(ctx, riseShown, 2, true) + " " + un(ctx, unitKey("rise", sys)) + " ÷ " +
      n(ctx, runShown, 2, true) + " " + un(ctx, unitKey("len", sys)) +
      (sys === "imperial" ? " (" + n(ctx, runShown * 12, 1, true) + " in)" : " (" + n(ctx, runShown * 100, 1, true) + " cm)") +
      " × 100 = " + res.out.main + "%";
    res.svg = slopeSketch(s, ctx);
    res.svgLabel = tr(ctx, "The slope drawn at its true angle.", "Panta desenată la unghiul ei real.");
    res.live = res.out.main + "%, " + res.out.deg + ", " + res.out.ratio + ". " + res.out.band;
    return res;
  }

  function slopeSketch(s, ctx) {
    var W = VB.w, H = 200, pad = 28;
    var dx = 100, dy = s.percent;
    var sc = Math.min((W - 2 * pad - 80) / dx, (H - 2 * pad) / Math.max(dy, 1e-9));
    var w = dx * sc, h = dy * sc;
    var x0 = (W - w) / 2 - 20, y0 = H - pad;
    var top = { x: x0 + w, y: y0 - h };
    var out = '<polygon class="pv-fill" points="' + f1(x0) + "," + f1(y0) + " " + f1(x0 + w) + "," + f1(y0) + " " + f1(top.x) + "," + f1(top.y) + '"/>';
    out += '<line class="pv-ground" x1="' + f1(x0 - 12) + '" y1="' + f1(y0) + '" x2="' + f1(x0 + w + 12) + '" y2="' + f1(y0) + '"/>';
    out += '<line class="pv-walkline" x1="' + f1(x0) + '" y1="' + f1(y0) + '" x2="' + f1(top.x) + '" y2="' + f1(top.y) + '"/>';
    out += '<line class="pv-edge" x1="' + f1(x0) + '" y1="' + f1(y0) + '" x2="' + f1(top.x) + '" y2="' + f1(top.y) + '"/>';
    if (h > 2) out += '<line class="pv-rise" x1="' + f1(top.x) + '" y1="' + f1(y0) + '" x2="' + f1(top.x) + '" y2="' + f1(top.y) + '"/>';
    out += tag(x0 + w / 2, y0 + 0.5, tr(ctx, "run", "lungime"), "pv-tag-quiet");
    out += tag(Math.min(top.x + 46, W - 40), (y0 + top.y) / 2, ratioText(ctx, s));
    out += tag(x0 + w * 0.42, y0 - h * 0.42 - 26, n(ctx, s.percent, s.percent >= 10 ? 1 : 2, true) + "% · " + n(ctx, s.degrees, 1) + "°", "pv-area");
    out += corner(x0, y0, "A");
    out += corner(top.x, top.y, "B");
    return out;
  }

  /* ---------- Area converter ---------- */

  var CONVERT_UNITS = { en: ["m2", "ft2", "yd2", "acre", "ha", "are"], ro: ["m2", "are", "ha", "pogon", "ft2", "yd2", "acre"] };
  var ANSWER_TO = {
    en: { m2: ["ft2", "acre", "ha"], ft2: ["m2", "yd2", "acre"], yd2: ["ft2", "m2"], acre: ["ft2", "m2", "ha"], ha: ["m2", "acre", "are"], are: ["m2", "ft2", "ha"] },
    ro: { m2: ["are", "ha"], are: ["m2", "ha"], ha: ["m2", "are", "pogon"], pogon: ["m2", "ha"], ft2: ["m2"], yd2: ["m2"], acre: ["m2", "ha"] }
  };

  function unitWords(ctx, unit, v) {
    var one = v === 1;
    if (ctx.lang === "ro") {
      var c = Math.abs(v), de = Math.floor(c) === c && c >= 20 && (c % 100 === 0 || c % 100 >= 20) ? "de " : "";
      switch (unit) {
        case "m2": return "mp";
        case "are": return one ? "ar" : de + "ari";
        case "ha": return one ? "hectar" : de + "hectare";
        case "pogon": return one ? "pogon" : de + "pogoane";
        case "acre": return one ? "acru" : de + "acri";
        default: return un(ctx, unit);
      }
    }
    switch (unit) {
      case "acre": return one ? "acre" : "acres";
      case "ha": return one ? "hectare" : "hectares";
      case "are": return one ? "are" : "ares";
      default: return un(ctx, unit);
    }
  }

  function viewConvert(raw, ctx) {
    var list = CONVERT_UNITS[ctx.lang === "ro" ? "ro" : "en"];
    var src = ctx.source && list.indexOf(ctx.source) >= 0 ? ctx.source : (ctx.lang === "ro" ? "are" : "acre");
    var schema = {}; schema[src] = "nonneg";
    var r = read(raw, schema, ctx);
    var res = result(r);
    if (!r.ok) { res = blank(res, ctx, r, tr(ctx, "Type a number in any box.", "Scrie un număr în oricare căsuță.")); res.out.answer = res.msg; return res; }
    var c = T.convertArea(r.v[src], src);
    var tooBig = list.some(function (k) { return c.values[k] >= 1e15; });
    if (tooBig) {
      res.errors[src] = errText(ctx, "big");
      res = blank(res, ctx, null);
      res.out.answer = res.msg;
      return res;
    }
    res.fill = {};
    list.forEach(function (k) { if (k !== src) res.fill[k] = inputSig(ctx, c.values[k], 6); });
    var v = r.v[src];
    var parts = [T.formatSig(v, 6, ctx.lang) + " " + unitWords(ctx, src, v)];
    ANSWER_TO[ctx.lang === "ro" ? "ro" : "en"][src].forEach(function (k) {
      parts.push(T.formatSig(c.values[k], 6, ctx.lang) + " " + unitWords(ctx, k, c.values[k]));
    });
    res.out.answer = parts.join(" = ");
    res.out.main = parts[1] || parts[0];
    res.live = res.out.answer;
    return res;
  }

  var VIEWS = { area: viewArea, sod: viewSod, material: viewMaterial, fence: viewFence, pavers: viewPavers, slope: viewSlope, convert: viewConvert };

  /* ======================================================================
     The page
     ====================================================================== */

  function start(doc) {
    var lang = doc.documentElement.lang === "ro" ? "ro" : "en";
    var calcs = doc.querySelectorAll("[data-calc]");
    for (var i = 0; i < calcs.length; i++) wire(calcs[i], lang, doc);
    var print = doc.querySelectorAll("[data-print]");
    for (var j = 0; j < print.length; j++) print[j].addEventListener("click", function () { window.print(); });
  }

  // US English browsers in a US time zone start in feet; everyone else starts metric.
  function preferredSystem() {
    try {
      var language = (navigator.language || "").toLowerCase();
      var zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (language === "en-us" && (/^America\//.test(zone) || zone === "Pacific/Honolulu")) return "imperial";
    } catch (e) { /* fall through */ }
    return "metric";
  }

  function qsa(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

  function wire(root, lang, doc) {
    var name = root.getAttribute("data-calc");
    var view = VIEWS[name];
    if (!view) return;
    var ctx = { lang: lang, sys: "metric", source: root.getAttribute("data-source") || null };
    ctx.anchor = ctx.source || "rise";
    var liveTimer = null;
    var liveEl = root.querySelector("[data-live]");
    var unitRadios = qsa(root, "[data-units] input");

    function fields() { return qsa(root, "[data-k]"); }

    function collect() {
      var raw = {};
      fields().forEach(function (el) {
        var k = el.getAttribute("data-k");
        if (el.type === "radio") { if (el.checked) raw[k] = el.value; }
        else if (el.type === "checkbox") raw[k] = el.checked;
        else raw[k] = el.value;
      });
      qsa(root, "[data-rows]").forEach(function (box) {
        raw[box.getAttribute("data-rows")] = qsa(box, "[data-item]").map(function (row) {
          return qsa(row, "[data-c]").map(function (input) { return input.value; });
        });
      });
      return raw;
    }

    function setError(el, text) {
      var err = el.id ? doc.getElementById(el.id + "-err") : null;
      if (text) {
        el.setAttribute("aria-invalid", "true");
        if (err && text.trim()) { err.textContent = text; err.hidden = false; }
      } else {
        el.removeAttribute("aria-invalid");
        if (err) { err.textContent = ""; err.hidden = true; }
      }
    }

    function paint(res) {
      fields().forEach(function (el) {
        if (el.type === "radio" || el.type === "checkbox" || el.tagName === "SELECT") return;
        setError(el, res.errors[el.getAttribute("data-k")]);
      });
      if (res.rowErrors) {
        qsa(root, "[data-rows] [data-item]").forEach(function (row, i) {
          var msg = res.rowErrors[i];
          var note = row.querySelector("[data-row-err]");
          if (note) { note.textContent = msg || ""; note.hidden = !msg; }
          qsa(row, "[data-c]").forEach(function (input) {
            if (msg) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
          });
        });
      }
      root.classList.toggle("is-blank", !res.ok);
      qsa(root, "[data-out]").forEach(function (el) {
        var k = el.getAttribute("data-out");
        if (k in res.out) el.textContent = res.out[k];
        else if (!res.ok) el.textContent = "";
        if (k === "main") el.classList.toggle("long", (res.out.main || "").length > 7);
      });
      qsa(root, "[data-row]").forEach(function (el) {
        var k = el.getAttribute("data-row");
        if (k in res.rows) el.hidden = !res.rows[k];
      });
      var msg = root.querySelector("[data-msg]");
      if (msg) { msg.textContent = res.ok ? "" : res.msg; msg.hidden = res.ok || !res.msg; }
      var svg = root.querySelector("[data-svg]");
      if (svg && res.svg !== null) {
        svg.innerHTML = res.svg;
        var g = svg.querySelector("[data-h]");
        if (g) svg.setAttribute("viewBox", "0 0 " + VB.w + " " + g.getAttribute("data-h"));
        else svg.setAttribute("viewBox", "0 0 " + VB.w + " " + (name === "slope" ? 200 : VB.h));
        if (res.svgLabel) svg.setAttribute("aria-label", res.svgLabel);
      }
      if (res.fill) {
        Object.keys(res.fill).forEach(function (k) {
          var el = root.querySelector('[data-k="' + k + '"]');
          if (el && el !== doc.activeElement) { el.value = res.fill[k]; setError(el, null); }
        });
      }
      if (liveEl) {
        clearTimeout(liveTimer);
        liveTimer = setTimeout(function () { liveEl.textContent = res.live || res.msg || ""; }, 700);
      }
    }

    function update() { paint(view(collect(), ctx)); }

    /* ----- Units ----- */
    function kindOf(el) {
      if (el.getAttribute("data-k") === "bag") {
        var mode = root.querySelector('[data-k="bagMode"]');
        return mode && mode.value === "mass" ? "bagMass" : "bagVol";
      }
      if (el.getAttribute("data-k") === "price") {
        var basis = root.querySelector('[data-k="priceBasis"]');
        return basis && basis.value === "area" ? "perArea" : null;
      }
      return el.getAttribute("data-kind");
    }
    function round(kind, sys) { return KINDS[kind].round[sys === "imperial" ? 1 : 0]; }

    function labelUnits() {
      qsa(root, "[data-unit]").forEach(function (el) {
        var kind = el.getAttribute("data-unit");
        if (kind === "bag") return;
        el.textContent = un(ctx, unitKey(kind, ctx.sys));
      });
      qsa(root, "option[data-unit-option]").forEach(function (opt) {
        opt.textContent = (opt.getAttribute("data-prefix") || "") + un(ctx, unitKey(opt.getAttribute("data-unit-option"), ctx.sys));
      });
    }

    function setSystem(sys) {
      var old = ctx.sys;
      ctx.sys = sys;
      fields().forEach(function (el) {
        if (el.type === "radio" || el.type === "checkbox" || el.tagName === "SELECT") return;
        var example = el.getAttribute("data-" + sys);
        var kind = kindOf(el);
        if (!el.hasAttribute("data-dirty") && example !== null) el.value = example;
        else if (kind && KINDS[kind] && old !== sys) {
          var x = T.parseNumber(el.value, lang);
          if (T.isNum(x)) el.value = inputNum(ctx, x * factor(kind, old) / factor(kind, sys), round(kind, sys));
        }
      });
      qsa(root, "select[data-preset]").forEach(function (sel) {
        if (!sel.hasAttribute("data-dirty")) {
          var def = sel.getAttribute("data-default-" + sys);
          if (def) sel.value = def;
        }
        if (sel.value !== "custom") applyPreset(sel, true);
      });
      unitRadios.forEach(function (radio) { radio.checked = radio.value === sys; });
      labelUnits();
    }

    /* ----- Presets: an <option> carries SI values in data-set="key:value;…" ----- */
    function applyPreset(sel, keepDirty) {
      var opt = sel.options[sel.selectedIndex];
      if (!opt || opt.value === "custom") return;
      var spec = opt.getAttribute("data-set-" + ctx.sys) || opt.getAttribute("data-set") || "";
      spec.split(";").forEach(function (pair) {
        if (!pair) return;
        var bits = pair.split(":");
        var el = root.querySelector('[data-k="' + bits[0] + '"]');
        if (!el) return;
        if (el.tagName === "SELECT") { el.value = bits[1]; return; }
        var kind = kindOf(el);
        var si = parseFloat(bits[1]);
        el.value = kind && KINDS[kind] ? inputNum(ctx, si / factor(kind, ctx.sys), round(kind, ctx.sys) + 1) : inputNum(ctx, si, 2);
        if (!keepDirty) el.removeAttribute("data-dirty");
        setError(el, null);
      });
      labelUnits();
    }

    root.addEventListener("input", function (e) {
      var el = e.target;
      if (!el.matches || !el.matches("input[data-k], input[data-c]")) return;
      el.setAttribute("data-dirty", "");
      if (el.hasAttribute("data-k")) {
        var k = el.getAttribute("data-k");
        if (name === "convert") ctx.source = k;
        // Slope: a new run keeps whatever was typed last (the rise or a grade) and works out the other.
        if (name === "slope") {
          if (k !== "run") ctx.anchor = k;
          ctx.source = ctx.anchor;
        }
        var preset = el.getAttribute("data-preset-of");
        if (preset) {
          var sel = root.querySelector('select[data-preset="' + preset + '"]');
          if (sel && sel.value !== "custom") { sel.value = "custom"; sel.setAttribute("data-dirty", ""); }
        }
      }
      update();
    });

    root.addEventListener("change", function (e) {
      var el = e.target;
      if (el.matches("[data-units] input")) { setSystem(el.value); update(); return; }
      if (el.matches("select[data-preset]")) { el.setAttribute("data-dirty", ""); applyPreset(el, false); update(); return; }
      if (el.matches('[data-k="bagMode"]')) {
        var mat = root.querySelector("select[data-preset]");
        if (mat && mat.value !== "custom") {
          // A typical bag for this material, sold by weight or by volume.
          var opt = mat.options[mat.selectedIndex];
          var alt = opt.getAttribute("data-bag-" + el.value + "-" + ctx.sys);
          if (alt) {
            var bag = root.querySelector('[data-k="bag"]');
            bag.value = inputNum(ctx, parseFloat(alt) / factor(kindOf(bag), ctx.sys), round(kindOf(bag), ctx.sys) + 1);
          }
        }
        labelUnits();
        update();
        return;
      }
      if (el.matches('[data-k="method"]')) { showMethod(); update(); return; }
      if (el.matches('[data-k="type"]')) { showType(); update(); return; }
      if (el.matches("[data-k]")) update();
    });

    /* ----- Panels that depend on a choice ----- */
    function checked(k) {
      var el = root.querySelector('[data-k="' + k + '"]:checked');
      return el ? el.value : null;
    }
    function showMethod() {
      var m = checked("method") || "quad";
      qsa(root, "[data-method]").forEach(function (p) { p.hidden = p.getAttribute("data-method") !== m; });
    }
    function showType() {
      var t = checked("type") || "panel";
      qsa(root, "[data-show]").forEach(function (p) {
        p.hidden = p.getAttribute("data-show").split(" ").indexOf(t) < 0;
      });
    }

    /* ----- Rows of triangles or corners ----- */
    qsa(root, "[data-rows]").forEach(function (box) {
      var kind = box.getAttribute("data-rows");
      var tpl = root.querySelector('template[data-row-template="' + kind + '"]');
      var add = root.querySelector('[data-add="' + kind + '"]');
      var min = parseInt(box.getAttribute("data-min"), 10) || 1;
      var max = parseInt(box.getAttribute("data-max"), 10) || 26;

      function values() {
        return qsa(box, "[data-item]").map(function (row) {
          return qsa(row, "[data-c]").map(function (input) { return input.value; });
        });
      }
      function render(vals, focus) {
        var html = "";
        vals.forEach(function (_, i) {
          html += tpl.innerHTML
            .replace(/__N__/g, String(i + 1))
            .replace(/__L__/g, letterAt(i));
        });
        box.innerHTML = html;
        qsa(box, "[data-item]").forEach(function (row, i) {
          qsa(row, "[data-c]").forEach(function (input, j) { input.value = vals[i][j] || ""; if (vals[i][j]) input.setAttribute("data-dirty", ""); });
          var rm = row.querySelector("[data-remove]");
          if (rm) rm.disabled = vals.length <= min;
        });
        if (add) add.disabled = vals.length >= max;
        if (focus) {
          var target = focus.row !== null && box.querySelectorAll("[data-item]")[focus.row];
          var el = target ? target.querySelector("[data-c]") : add;
          if (el) el.focus();
        }
        update();
      }
      if (add) add.addEventListener("click", function () {
        var vals = values();
        if (vals.length >= max) return;
        vals.push(tpl.content ? qsa(tpl.content, "[data-c]").map(function () { return ""; }) : ["", "", ""]);
        render(vals, { row: vals.length - 1 });
      });
      box.addEventListener("click", function (e) {
        var btn = e.target.closest ? e.target.closest("[data-remove]") : null;
        if (!btn || btn.disabled) return;
        var rows = qsa(box, "[data-item]");
        var i = rows.indexOf(btn.closest("[data-item]"));
        var vals = values();
        if (vals.length <= min) return;
        vals.splice(i, 1);
        render(vals, { row: Math.min(i, vals.length - 1) });
      });
      // Show the remove buttons' state from the start.
      qsa(box, "[data-item]").forEach(function (row) {
        var rm = row.querySelector("[data-remove]");
        if (rm) rm.disabled = qsa(box, "[data-item]").length <= min;
      });
    });

    /* ----- Quick answers: buttons that set one box ("Cât e un ar?") ----- */
    qsa(root, "[data-quick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var bits = btn.getAttribute("data-quick").split(":");
        var el = root.querySelector('[data-k="' + bits[0] + '"]');
        if (!el) return;
        el.value = bits[1];
        ctx.source = bits[0];
        el.setAttribute("data-dirty", "");
        update();
        el.focus();
      });
    });

    /* ----- Start ----- */
    root.classList.add("is-live");
    if (unitRadios.length) setSystem(preferredSystem());
    else labelUnits();
    showMethod();
    showType();
    update();
    // The first, unprompted result is already on the page: don't announce it.
    clearTimeout(liveTimer);
  }

  return { views: VIEWS, start: start, tr: tr, KINDS: KINDS, inputNum: inputNum, letterAt: letterAt, units: UNITS, factor: factor, unitKey: unitKey };
});
