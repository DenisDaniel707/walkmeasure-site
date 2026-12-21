/* WalkMeasure free tools: the maths.
   Pure functions only: no DOM, no storage, nothing sent anywhere. The same file runs in
   the browser (window.WMTools) and in Node for the unit tests (module.exports).
   Units inside: metres, square metres, cubic metres, kilograms, tonnes for density (t/m³),
   unless a name says otherwise. The pages convert to and from feet and inches. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WMTools = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- Units ----------
     Imperial units by their 1959 definitions (1 yd = 0.9144 m, 1 lb = 0.45359237 kg),
     written out rather than computed so there is no rounding in the constants. */
  var U = {
    m: 1, cm: 0.01, mm: 0.001,
    in: 0.0254,
    ft: 0.3048,
    yd: 0.9144,
    m2: 1,
    ft2: 0.09290304,          // 0.3048²
    yd2: 0.83612736,          // 0.9144²
    acre: 4046.8564224,       // 43 560 ft²
    ha: 10000,
    are: 100,
    pogon: 5012,              // traditional Romanian unit, approximate (see AREA_UNITS)
    m3: 1,
    l: 0.001,
    ft3: 0.028316846592,      // 0.3048³
    yd3: 0.764554857984,      // 0.9144³
    kg: 1,
    lb: 0.45359237,
    shortTon: 907.18474,      // 2000 lb, in kg
    tonne: 1000
  };

  // Density: 1 US ton per cubic yard, in tonnes per cubic metre.
  var TON_YD3 = U.shortTon / 1000 / U.yd3;   // ≈ 1.18655

  // Area units the converter offers, in m² each.
  var AREA_UNITS = {
    m2: U.m2, ft2: U.ft2, yd2: U.yd2, acre: U.acre, ha: U.ha, are: U.are, pogon: U.pogon
  };

  // Above this a value is almost certainly a typo, and the arithmetic stops meaning much.
  var LIMIT = 1e12;

  function isNum(x) { return typeof x === "number" && isFinite(x); }

  /* Round up / down, forgiving binary noise: 100 × 1.05 is 105.00000000000001 in floating
     point, and that must still be 105 rolls, not 106. The allowance follows the size of the
     number (float noise grows with it) but never reaches half a unit. */
  function slack(x) { return Math.min(0.5, Math.max(1e-9, Math.abs(x) * 4e-15)); }
  function ceilSafe(x) { return Math.ceil(x - slack(x)) || 0; }
  function floorSafe(x) { return Math.floor(x + slack(x)) || 0; }

  /* ---------- Reading numbers people type ----------
     Accepts "3.5" and "3,5", "1 234,5", "1,234.5", "1.234,5", a leading minus or plus.
     A lone separator followed by exactly three digits ("1,250") is read as thousands when
     it is the page language's grouping mark (comma in English, dot in Romanian); anything
     else with one separator is a decimal. Returns null for an empty field, NaN for text
     that is not a number. */
  function parseNumber(text, lang) {
    if (typeof text === "number") return isFinite(text) ? text : NaN;
    if (text === null || text === undefined) return null;
    var s = String(text).trim()
      .replace(/[−‒–—‐]/g, "-")
      .replace(/[\s   '’]/g, "");
    if (s === "") return null;
    var sign = 1;
    if (s.charAt(0) === "+") s = s.slice(1);
    else if (s.charAt(0) === "-") { sign = -1; s = s.slice(1); }
    if (!/^[0-9.,]+$/.test(s) || !/[0-9]/.test(s)) return NaN;

    var dot = s.lastIndexOf("."), comma = s.lastIndexOf(",");
    var dec = null;
    if (dot >= 0 && comma >= 0) {
      dec = dot > comma ? "." : ",";
    } else if (dot >= 0 || comma >= 0) {
      var sep = dot >= 0 ? "." : ",";
      var first = s.indexOf(sep);
      if (first !== s.lastIndexOf(sep)) {
        dec = null; // "1.234.567": grouping only
      } else {
        var groupMark = lang === "ro" ? "." : ",";
        var after = s.length - first - 1;
        var grouped = sep === groupMark && after === 3 && first >= 1 && first <= 3 && s.charAt(0) !== "0";
        dec = grouped ? null : sep;
      }
    }

    var whole = s, frac = "";
    if (dec) {
      var at = s.lastIndexOf(dec);
      whole = s.slice(0, at);
      frac = s.slice(at + 1);
      if (/[.,]/.test(frac)) return NaN;
    }
    if (/[.,]/.test(whole)) {
      // Grouping marks: one kind only, then groups of exactly three digits.
      var mark = whole.indexOf(",") >= 0 ? "," : ".";
      if (whole.indexOf(mark === "," ? "." : ",") >= 0) return NaN;
      var re = mark === "," ? /^\d{1,3}(,\d{3})+$/ : /^\d{1,3}(\.\d{3})+$/;
      if (!re.test(whole)) return NaN;
      whole = whole.replace(/[.,]/g, "");
    }
    var n = Number((whole || "0") + (frac ? "." + frac : ""));
    return isFinite(n) ? sign * n : NaN;
  }

  /* ---------- Writing numbers ----------
     Fixed decimals with the page's marks: 1,234.5 in English, 1.234,5 in Romanian.
     trim: drop trailing zeros after the decimal mark. */
  function format(value, decimals, lang, trim) {
    if (!isNum(value)) return "–";
    var d = Math.max(0, Math.min(10, decimals || 0));
    var neg = value < 0;
    var v = Math.abs(value);
    var group = lang === "ro" ? "." : ",";
    var point = lang === "ro" ? "," : ".";
    if (v >= 1e15) {
      var e = v.toExponential(3).replace(".", point).replace("e+", " × 10^");
      return (neg ? "−" : "") + e;
    }
    var s = v.toFixed(d);
    var parts = s.split(".");
    var whole = parts[0];
    var frac = parts[1] || "";
    if (trim) frac = frac.replace(/0+$/, "");
    whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
    var out = whole + (frac ? point + frac : "");
    if (neg && /[1-9]/.test(out)) out = "−" + out;
    return out;
  }

  // About `sig` significant digits, trailing zeros trimmed: 4,046.86 / 0.0247105 / 43,560.
  function formatSig(value, sig, lang) {
    if (!isNum(value)) return "–";
    if (value === 0) return "0";
    var mag = Math.floor(Math.log10(Math.abs(value)));
    var decimals = Math.max(0, Math.min(10, (sig || 6) - 1 - mag));
    return format(value, decimals, lang, true);
  }

  /* Nearest fraction of an inch, for "inches per foot": 0.25 → "1/4", 1.5 → "1 1/2". */
  function inchFraction(x, denominator) {
    if (!isNum(x) || x < 0) return null;
    var den = denominator || 16;
    var n = Math.round(x * den);
    if (n === 0) return x === 0 ? "0" : "<1/" + den;
    var whole = Math.floor(n / den);
    var rest = n - whole * den;
    var d = den;
    while (rest && rest % 2 === 0 && d % 2 === 0) { rest /= 2; d /= 2; }
    if (!rest) return String(whole);
    return (whole ? whole + " " : "") + rest + "/" + d;
  }

  /* ---------- Area conversions ---------- */
  function convertArea(value, from) {
    var factor = AREA_UNITS[from];
    if (!factor) return { ok: false, error: "unit" };
    if (!isNum(value)) return { ok: false, error: "nan" };
    if (value < 0) return { ok: false, error: "nonneg" };
    if (value > LIMIT * 1e3) return { ok: false, error: "big" };
    var m2 = value * factor;
    var out = { ok: true, m2: m2, values: {} };
    for (var unit in AREA_UNITS) out.values[unit] = unit === from ? value : m2 / AREA_UNITS[unit];
    return out;
  }

  /* ---------- Triangles: Heron's formula ----------
     Kahan's arrangement, which stays accurate for long thin triangles. Sides in any one unit;
     the area comes back in that unit squared. */
  function heron(a, b, c) {
    var sides = [a, b, c];
    for (var i = 0; i < 3; i++) {
      if (!isNum(sides[i])) return { ok: false, error: "nan" };
      if (sides[i] <= 0) return { ok: false, error: "positive" };
    }
    var s = sides.slice().sort(function (p, q) { return q - p; });
    var x = s[0], y = s[1], z = s[2];
    var gap = (y + z) - x;
    var tol = 1e-9 * x;
    if (gap < -tol) return { ok: false, error: "impossible", longest: x, others: y + z, shortBy: x - (y + z) };
    if (gap <= tol) return { ok: false, error: "flat", longest: x, others: y + z, shortBy: 0 };
    var area = 0.25 * Math.sqrt((x + (y + z)) * (z - (x - y)) * (z + (x - y)) * (x + (y - z)));
    if (!isNum(area)) return { ok: false, error: "range" };
    return { ok: true, area: area, perimeter: a + b + c };
  }

  // Several triangles, each by its three sides; the total is only given when all are real.
  function triangles(list) {
    if (!list || !list.length) return { ok: false, error: "few", items: [] };
    var items = list.map(function (t) { return heron(t[0], t[1], t[2]); });
    var ok = items.every(function (r) { return r.ok; });
    var area = 0;
    items.forEach(function (r) { if (r.ok) area += r.area; });
    return { ok: ok, error: ok ? null : "triangle", area: ok ? area : null, items: items };
  }

  /* ---------- Four sides and one diagonal ----------
     Corners A, B, C, D in walking order, diagonal A–C. Splits the plot into triangles
     ABC and ACD. The diagonal has to run inside the plot. */
  function quadPoints(ab, bc, cd, da, ac) {
    var cx = (ab * ab + ac * ac - bc * bc) / (2 * ab);
    var cy = Math.sqrt(Math.max(0, ac * ac - cx * cx));
    var ux = cx / ac, uy = cy / ac;
    var along = (ac * ac + da * da - cd * cd) / (2 * ac);
    var h = Math.sqrt(Math.max(0, da * da - along * along));
    // B sits to the right of A→C, so D goes on the left: the outline does not cross itself.
    return [
      { x: 0, y: 0 },
      { x: ab, y: 0 },
      { x: cx, y: cy },
      { x: along * ux - h * uy, y: along * uy + h * ux }
    ];
  }

  function quad(ab, bc, cd, da, ac) {
    var t1 = heron(ab, bc, ac);
    var t2 = heron(cd, da, ac);
    if (!t1.ok || !t2.ok) return { ok: false, error: "triangle", t1: t1, t2: t2 };
    return {
      ok: true,
      area: t1.area + t2.area,
      perimeter: ab + bc + cd + da,
      t1: t1, t2: t2,
      points: quadPoints(ab, bc, cd, da, ac)
    };
  }

  /* ---------- Corner coordinates: the shoelace formula ---------- */
  function orient(a, b, c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); }

  function onSegment(a, b, p, eps) {
    return Math.min(a.x, b.x) - eps <= p.x && p.x <= Math.max(a.x, b.x) + eps &&
           Math.min(a.y, b.y) - eps <= p.y && p.y <= Math.max(a.y, b.y) + eps;
  }

  // Do segments p1–p2 and p3–p4 touch or cross? eps is an area tolerance for the orientation tests.
  function segmentsMeet(p1, p2, p3, p4, eps) {
    var d1 = orient(p3, p4, p1), d2 = orient(p3, p4, p2);
    var d3 = orient(p1, p2, p3), d4 = orient(p1, p2, p4);
    var s1 = Math.abs(d1) <= eps ? 0 : d1 > 0 ? 1 : -1;
    var s2 = Math.abs(d2) <= eps ? 0 : d2 > 0 ? 1 : -1;
    var s3 = Math.abs(d3) <= eps ? 0 : d3 > 0 ? 1 : -1;
    var s4 = Math.abs(d4) <= eps ? 0 : d4 > 0 ? 1 : -1;
    if (s1 * s2 < 0 && s3 * s4 < 0) return true;
    var lin = Math.sqrt(eps);
    if (s1 === 0 && onSegment(p3, p4, p1, lin)) return true;
    if (s2 === 0 && onSegment(p3, p4, p2, lin)) return true;
    if (s3 === 0 && onSegment(p1, p2, p3, lin)) return true;
    if (s4 === 0 && onSegment(p1, p2, p4, lin)) return true;
    return false;
  }

  // Indexes [i, j] of the first two sides that cross, or null. Neighbouring sides are skipped.
  function firstCrossing(points) {
    var n = points.length;
    if (n < 4) return null;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    points.forEach(function (p) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    });
    var size = Math.max(maxX - minX, maxY - minY) || 1;
    var eps = 1e-10 * size * size;
    for (var i = 0; i < n; i++) {
      var a = points[i], b = points[(i + 1) % n];
      if (a.x === b.x && a.y === b.y) continue;
      for (var j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // first and last side share corner A
        var c = points[j], d = points[(j + 1) % n];
        if (c.x === d.x && c.y === d.y) continue;
        if (segmentsMeet(a, b, c, d, eps)) return [i, j];
      }
    }
    return null;
  }

  // Every corner on one straight line (or all in one spot).
  function collinear(points, size) {
    var a = points[0], b = null;
    for (var i = 1; i < points.length; i++) {
      if (points[i].x !== a.x || points[i].y !== a.y) { b = points[i]; break; }
    }
    if (!b) return true;
    var eps = 1e-12 * Math.max(size * size, 1e-300);
    for (var j = 1; j < points.length; j++) {
      if (Math.abs(orient(a, b, points[j])) > eps) return false;
    }
    return true;
  }

  function polygon(points) {
    if (!points || points.length < 3) return { ok: false, error: "few" };
    for (var k = 0; k < points.length; k++) {
      if (!isNum(points[k].x) || !isNum(points[k].y)) return { ok: false, error: "nan" };
    }
    var n = points.length;
    // Measured from the first corner, so large survey-style numbers keep their precision.
    var x0 = points[0].x, y0 = points[0].y;
    var twice = 0, perimeter = 0, size = 0;
    for (var i = 0; i < n; i++) {
      var a = points[i], b = points[(i + 1) % n];
      twice += (a.x - x0) * (b.y - y0) - (b.x - x0) * (a.y - y0);
      perimeter += Math.hypot(b.x - a.x, b.y - a.y);
      size = Math.max(size, Math.abs(a.x - x0), Math.abs(a.y - y0));
    }
    var area = Math.abs(twice) / 2;
    if (!isNum(area)) return { ok: false, error: "range" };
    if (collinear(points, size)) return { ok: false, error: "flat", perimeter: perimeter };
    // Checked before a zero area: a bow tie's two halves cancel out to nothing.
    var crossing = firstCrossing(points);
    if (crossing) return { ok: false, error: "crossing", sides: crossing, area: area, perimeter: perimeter };
    if (area <= 1e-12 * Math.max(size * size, 1e-300)) return { ok: false, error: "flat", perimeter: perimeter };
    return { ok: true, area: area, perimeter: perimeter, clockwise: twice < 0 };
  }

  /* ---------- Sod / turf ----------
     o.area m², o.waste %, o.rollLength and o.rollWidth m, o.palletArea m² covered by one
     pallet, optional o.price with o.priceBasis "area" (o.priceArea m² per priced unit),
     "roll" or "pallet". */
  function sod(o) {
    var rollArea = o.rollLength * o.rollWidth;
    var need = o.area * (1 + o.waste / 100);
    var rolls = ceilSafe(need / rollArea);
    var perPallet = Math.max(1, Math.round(o.palletArea / rollArea));
    var fullPallets = Math.floor(rolls / perPallet);
    var loose = rolls - fullPallets * perPallet;
    var res = {
      ok: true,
      rollArea: rollArea,
      need: need,
      rolls: rolls,
      ordered: rolls * rollArea,
      perPallet: perPallet,
      pallets: rolls / perPallet,
      fullPallets: fullPallets,
      looseRolls: loose,
      palletsToOrder: Math.ceil(rolls / perPallet),
      cost: null
    };
    if (isNum(o.price)) {
      if (o.priceBasis === "roll") res.cost = o.price * rolls;
      else if (o.priceBasis === "pallet") res.cost = o.price * res.palletsToOrder;
      else res.cost = o.price * res.ordered / (o.priceArea || 1);
    }
    return res;
  }

  /* ---------- Gravel, soil, mulch ----------
     o.area m², o.depth m, o.extra % for settling and compaction, o.density t/m³,
     o.bagMode "volume" (o.bagSize in m³) or "mass" (o.bagSize in kg). */
  function material(o) {
    var volume = o.area * o.depth * (1 + o.extra / 100);
    var tonnes = volume * o.density;
    var bags = o.bagMode === "mass" ? ceilSafe(tonnes * 1000 / o.bagSize) : ceilSafe(volume / o.bagSize);
    return { ok: true, volume: volume, net: o.area * o.depth, tonnes: tonnes, bags: bags };
  }

  /* ---------- Fence ----------
     o.type "panel" (o.panelWidth + o.postWidth = post centres), "rail" or "mesh" (o.spacing).
     o.length m for the whole run, gates included; o.corners, o.gates whole numbers;
     o.gateWidth m; o.rails per bay; o.rollLength m of mesh; o.closed when the fence comes
     back to where it started.
     Each corner and gate starts a new straight piece, and every piece rounds up to whole
     bays on its own, so one bay is allowed per piece after the first. That can be one
     more than you need when a side happens to divide exactly, never one fewer. */
  function fence(o) {
    var centres = o.type === "panel" ? o.panelWidth + o.postWidth : o.spacing;
    var fenced = o.length - o.gates * o.gateWidth;
    if (!(fenced > 0)) return { ok: false, error: "gates", fenced: fenced };
    var breaks = o.corners + o.gates;
    var pieces = o.closed ? Math.max(1, breaks) : breaks + 1;
    var minBays = ceilSafe(fenced / centres);
    var bays = minBays + (pieces - 1);
    function postsFor(b) {
      if (o.closed) return breaks === 0 ? b : b + o.gates;
      return b + 1 + o.gates;
    }
    var res = {
      ok: true,
      centres: centres,
      fenced: fenced,
      pieces: pieces,
      bays: bays,
      posts: postsFor(bays),
      // The fewest it could be: every side an exact number of bays.
      minBays: minBays,
      minPosts: postsFor(minBays),
      gatePosts: 2 * o.gates,
      panels: null,
      rails: null,
      railLength: null,
      rolls: null
    };
    if (o.type === "panel") res.panels = bays;
    if (o.type === "rail") { res.rails = bays * o.rails; res.railLength = centres; }
    if (o.type === "mesh") res.rolls = ceilSafe(fenced / o.rollLength);
    return res;
  }

  /* ---------- Pavers ----------
     o.area m², o.length and o.width of one paver m, o.joint m, o.waste %,
     o.base sub-base depth m, o.sand bedding depth m. */
  var SUBBASE_DENSITY = 2.0;  // t/m³ once compacted, a common planning figure
  var SAND_DENSITY = 1.6;     // t/m³, dry sharp sand, typical

  function pavers(o) {
    var module = (o.length + o.joint) * (o.width + o.joint);
    var perM2 = 1 / module;
    var net = o.area / module;
    var count = ceilSafe(net * (1 + o.waste / 100));
    var base = o.area * o.base;
    var sand = o.area * o.sand;
    return {
      ok: true,
      module: module,
      perM2: perM2,
      net: net,
      count: count,
      baseVolume: base,
      baseTonnes: base * SUBBASE_DENSITY,
      sandVolume: sand,
      sandTonnes: sand * SAND_DENSITY
    };
  }

  /* ---------- Slope ----------
     Everything goes through the percent grade: rise ÷ run × 100. */
  function slopeFromPercent(p) {
    if (!isNum(p)) return { ok: false, error: "nan" };
    if (p < 0) return { ok: false, error: "nonneg" };
    if (p > LIMIT) return { ok: false, error: "big" };
    return {
      ok: true,
      percent: p,
      degrees: Math.atan(p / 100) * 180 / Math.PI,
      ratio: p === 0 ? Infinity : 100 / p,      // the n in 1:n
      inPerFt: p * 12 / 100,
      cmPerM: p
    };
  }
  function slopeFromRiseRun(rise, run) {
    if (!isNum(rise) || !isNum(run)) return { ok: false, error: "nan" };
    if (run <= 0) return { ok: false, error: "run" };
    if (rise < 0) return { ok: false, error: "nonneg" };
    return slopeFromPercent(rise / run * 100);
  }
  function slopeFromDegrees(d) {
    if (!isNum(d)) return { ok: false, error: "nan" };
    if (d < 0) return { ok: false, error: "nonneg" };
    if (d >= 90) return { ok: false, error: "deg" };
    var r = slopeFromPercent(Math.tan(d * Math.PI / 180) * 100);
    if (r.ok) r.degrees = d;
    return r;
  }
  function slopeFromRatio(n) {
    if (!isNum(n)) return { ok: false, error: "nan" };
    if (n <= 0) return { ok: false, error: "positive" };
    var r = slopeFromPercent(100 / n);
    if (r.ok) r.ratio = n;
    return r;
  }
  function slopeFromInPerFt(x) {
    if (!isNum(x)) return { ok: false, error: "nan" };
    if (x < 0) return { ok: false, error: "nonneg" };
    return slopeFromPercent(x / 12 * 100);
  }

  // Rule-of-thumb bands for outdoor work. Thresholds in percent.
  function slopeBand(p) {
    if (!isNum(p) || p < 0) return null;
    if (p === 0) return "flat";
    if (p < 1) return "tooFlat";
    if (p < 2) return "paving";
    if (p < 5) return "lawn";
    if (p < 100 / 12 - 1e-9) return "path";
    if (p < 15) return "steep";
    if (p < 100 / 3 + 1e-9) return "verySteep";
    return "bank";
  }

  return {
    U: U,
    TON_YD3: TON_YD3,
    AREA_UNITS: AREA_UNITS,
    LIMIT: LIMIT,
    SUBBASE_DENSITY: SUBBASE_DENSITY,
    SAND_DENSITY: SAND_DENSITY,
    isNum: isNum,
    ceilSafe: ceilSafe,
    floorSafe: floorSafe,
    parseNumber: parseNumber,
    format: format,
    formatSig: formatSig,
    inchFraction: inchFraction,
    convertArea: convertArea,
    heron: heron,
    triangles: triangles,
    quad: quad,
    quadPoints: quadPoints,
    polygon: polygon,
    firstCrossing: firstCrossing,
    sod: sod,
    material: material,
    fence: fence,
    pavers: pavers,
    slopeFromPercent: slopeFromPercent,
    slopeFromRiseRun: slopeFromRiseRun,
    slopeFromDegrees: slopeFromDegrees,
    slopeFromRatio: slopeFromRatio,
    slopeFromInPerFt: slopeFromInPerFt,
    slopeBand: slopeBand
  };
});
