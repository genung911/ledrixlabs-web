// ─── houseSketch/shell — a house's outside shape from Google Solar's roof mask (owner 2026-12-13) ──────────────────
//
// Owner, 2026-12-13: "Build that second inspect page that only I can see" — the House sketch (mockup
// NB4Yuq7eza4Snv8jtvnRZr boards 1–3). Test on six Treasure Valley homes the same day: Google's building outline came back
// empty 6/6, Microsoft's 2021 footprints missed the newest house, Solar saw all six. So the shell comes from Solar:
//   · buildingInsights — every roof plane's pitch, direction and area (the Roof line, "8 planes · 6/12")
//   · dataLayers mask  — a 0.25 m-per-pixel picture of every roof within 25 m; the one under the house is traced here.
//
// PURE: imports only node:zlib, so `verify:house-sketch-shell` runs it on a saved mask.
//
// The trace: the roof blob under the centre → its pixel-edge outline → simplified (Douglas–Peucker) → squared to the
// house's own axes (walls run in 45° steps, which is all Ledrix Home's Shape draws) → turned so the street side is the
// front → wall runs in FEET in Ledrix Home's houseShape words ({len, dir}: 0 = toward the right, 90 = toward the back).
// The mask includes the eaves, so the outline runs about a foot wide on each side; the inspector straightens it.
import { inflateSync } from 'node:zlib';

export type Mask = { w: number; h: number; px: Uint8Array };
export type XY = [number, number];

// ── A GeoTIFF, just enough of one: 8-bit, strips or tiles, none / Deflate / LZW-free. ───────────────────────────────
export function readTiff(buf: Uint8Array): Mask {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const le = dv.getUint16(0) === 0x4949;
  const u16 = (o: number) => dv.getUint16(o, le), u32 = (o: number) => dv.getUint32(o, le);
  if (u16(2) !== 42) throw new Error('not a TIFF');
  const ifd = u32(4), n = u16(ifd);
  const tags = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12, tag = u16(e), type = u16(e + 2), count = u32(e + 4);
    const size = type === 3 ? 2 : type === 4 ? 4 : type === 16 ? 8 : 1;
    const at = count * size > 4 ? u32(e + 8) : e + 8;
    const vals: number[] = [];
    for (let k = 0; k < Math.min(count, 1 << 16); k++) {
      vals.push(type === 3 ? u16(at + k * 2) : type === 4 ? u32(at + k * 4) : type === 16 ? Number(dv.getBigUint64(at + k * 8, le)) : buf[at + k]);
    }
    tags.set(tag, vals);
  }
  const w = tags.get(256)![0], h = tags.get(257)![0];
  const bps = tags.get(258)?.[0] ?? 1, comp = tags.get(259)?.[0] ?? 1, pred = tags.get(317)?.[0] ?? 1;
  if (bps !== 8) throw new Error(`mask is ${bps}-bit`);
  if (comp !== 1 && comp !== 8 && comp !== 32946) throw new Error(`compression ${comp}`);
  const px = new Uint8Array(w * h);
  const tiled = tags.has(322);
  const tw = tiled ? tags.get(322)![0] : w, th = tiled ? tags.get(323)![0] : (tags.get(278)?.[0] ?? h);
  const offs = tags.get(tiled ? 324 : 273)!, cnts = tags.get(tiled ? 325 : 279)!;
  const across = Math.ceil(w / tw);
  offs.forEach((off, i) => {
    let block = buf.subarray(off, off + cnts[i]);
    if (comp !== 1) block = inflateSync(block);
    const bx = tiled ? (i % across) * tw : 0, by = tiled ? Math.floor(i / across) * th : i * th;
    for (let y = 0; y < th && by + y < h; y++) {
      if (pred === 2) for (let x = 1; x < tw; x++) block[y * tw + x] = (block[y * tw + x] + block[y * tw + x - 1]) & 255;
      for (let x = 0; x < tw && bx + x < w; x++) px[(by + y) * w + bx + x] = block[y * tw + x];
    }
  });
  return { w, h, px };
}

// ── The roof blob under the house. ─────────────────────────────────────────────────────────────────────────────────
export function blobAt(m: Mask, cx: number, cy: number, reach = 24): Uint8Array | null {
  const { w, h, px } = m;
  let seed = -1, best = Infinity;
  for (let y = Math.max(0, cy - reach); y <= Math.min(h - 1, cy + reach); y++) {
    for (let x = Math.max(0, cx - reach); x <= Math.min(w - 1, cx + reach); x++) {
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (px[y * w + x] && d < best) { best = d; seed = y * w + x; }
    }
  }
  if (seed < 0) return null;
  const inB = new Uint8Array(w * h);
  const stack = [seed]; inB[seed] = 1;
  while (stack.length) {
    const p = stack.pop()!, x = p % w, y = (p - x) / w;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
      if (q >= 0 && !inB[q] && px[q]) { inB[q] = 1; stack.push(q); }
    }
  }
  // Holes (a skylight, a courtyard the mask drops) need no filling: outlineOf follows only the outer loop.
  return inB;
}

// ── Its outline: pixel edges walked into one loop (pixel-corner coordinates). ───────────────────────────────────────
export function outlineOf(b: Uint8Array, w: number, h: number): XY[] {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && b[y * w + x] === 1;
  const next = new Map<string, XY>();
  const key = (x: number, y: number) => `${x},${y}`;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y)) continue;
    // Each edge with the blob on its right (image y down): top → east, right → south, bottom → west, left → north.
    if (!on(x, y - 1)) next.set(key(x, y), [x + 1, y]);
    if (!on(x + 1, y)) next.set(key(x + 1, y), [x + 1, y + 1]);
    if (!on(x, y + 1)) next.set(key(x + 1, y + 1), [x, y + 1]);
    if (!on(x - 1, y)) next.set(key(x, y + 1), [x, y]);
  }
  // The outer loop is the one through the top-left-most edge start.
  let start: XY | null = null;
  for (const k of next.keys()) { const [x, y] = k.split(',').map(Number); if (!start || y < start[1] || (y === start[1] && x < start[0])) start = [x, y]; }
  if (!start) return [];
  const loop: XY[] = [start];
  let cur = next.get(key(...start));
  while (cur && (cur[0] !== start[0] || cur[1] !== start[1]) && loop.length < 100000) { loop.push(cur); cur = next.get(key(...cur)); }
  return loop;
}

export function simplify(pts: XY[], tol: number): XY[] {
  if (pts.length < 4) return pts;
  // Split the closed loop at the point farthest from the first, so DP has a chord to work from.
  let j = 0, fd = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; j = i; } }
  const ring = [...pts, pts[0]];
  const keep = ring.map(() => false); keep[0] = keep[j] = keep[ring.length - 1] = true;
  const dp = (a: number, b: number) => {
    let far = -1, best = tol;
    const [x1, y1] = ring[a], [x2, y2] = ring[b], L = Math.hypot(x2 - x1, y2 - y1) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((x2 - x1) * (y1 - ring[i][1]) - (x1 - ring[i][0]) * (y2 - y1)) / L;
      if (d > best) { best = d; far = i; }
    }
    if (far >= 0) { keep[far] = true; dp(a, far); dp(far, b); }
  };
  dp(0, j); dp(j, ring.length - 1);
  return ring.filter((_, i) => keep[i]).slice(0, -1);
}

/** The house's own axes: the length-weighted mean wall angle, folded into 0–90°. */
export function axisOf(pts: XY[]): number {
  let sx = 0, sy = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy), a = Math.atan2(dy, dx) * 4;
    sx += L * L * Math.cos(a); sy += L * L * Math.sin(a);
  });
  return Math.atan2(sy, sx) / 4;   // radians
}

const rot = ([x, y]: XY, a: number): XY => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** Walls squared to the axes (45° steps), short jogs dropped, corners re-met. Points in metres, house-axis frame. */
export function square(ptsM: XY[], minWall = 1.0): XY[] {
  let pts = ptsM;
  for (let pass = 0; pass < 4; pass++) {
    const n = pts.length; if (n < 4) return pts;
    type L = { d: number; off: number; len: number };
    let lines: L[] = pts.map((p, i) => {
      const q = pts[(i + 1) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const d = ((Math.round(Math.atan2(q[1] - p[1], q[0] - p[0]) / (Math.PI / 4)) % 8) + 8) % 8;
      const a = d * Math.PI / 4, nx = -Math.sin(a), ny = Math.cos(a);
      return { d, off: ((p[0] + q[0]) / 2) * nx + ((p[1] + q[1]) / 2) * ny, len };
    });
    // Same heading in a row → one wall (length-weighted offset).
    const merged: L[] = [];
    for (const l of lines) {
      const last = merged[merged.length - 1];
      if (last && last.d === l.d) { last.off = (last.off * last.len + l.off * l.len) / (last.len + l.len); last.len += l.len; } else merged.push({ ...l });
    }
    if (merged.length > 1 && merged[0].d === merged[merged.length - 1].d) {
      const a = merged.pop()!, f = merged[0]; f.off = (f.off * f.len + a.off * a.len) / (f.len + a.len); f.len += a.len;
    }
    lines = merged;
    const meet = (A: L, B: L): XY | null => {
      const a1 = A.d * Math.PI / 4, a2 = B.d * Math.PI / 4;
      const n1: XY = [-Math.sin(a1), Math.cos(a1)], n2: XY = [-Math.sin(a2), Math.cos(a2)];
      const det = n1[0] * n2[1] - n1[1] * n2[0];
      if (Math.abs(det) < 1e-6) return null;
      return [(A.off * n2[1] - B.off * n1[1]) / det, (n1[0] * B.off - n2[0] * A.off) / det];
    };
    const out: XY[] = [];
    for (let i = 0; i < lines.length; i++) {
      const A = lines[(i - 1 + lines.length) % lines.length], B = lines[i];
      const c = meet(A, B);
      if (c) out.push(c);
      else {   // a wall turning straight back (a thin jog): step across it
        out.push(rot([0, A.off], A.d * Math.PI / 4));
      }
    }
    // Drop walls shorter than minWall and go again.
    const keep = out.filter((p, i) => Math.hypot(out[(i + 1) % out.length][0] - p[0], out[(i + 1) % out.length][1] - p[1]) >= minWall);
    if (keep.length === out.length) return out;
    pts = keep;
  }
  return pts;
}

export function areaOf(pts: XY[]): number {
  let a = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a / 2;
}

const M2FT = 3.28084;
export type Run = { len: number; dir: number };

/**
 * The traced outline (metres, image frame: x east, y SOUTH) → Ledrix Home runs, the street side as the front.
 * `frontBearing`: compass degrees from the house toward the street (null = the long side facing south, a guess).
 * Returns the runs plus the house's compass heading of "front", so the app can turn it if the guess is wrong.
 */
/** The walls under the roof: every wall moved in by the overhang (the mask is the roof, eaves and all). Owner 2026-12-13,
 *  after the listings showed Lost Rapids traced ~15% big: "Fix the overhang". A typical eave is about 1½ ft. */
export const EAVE_M = 0.45;
export function inset(poly: XY[], by: number): XY[] {
  const n = poly.length; if (n < 3 || by <= 0) return poly;
  const sgn = areaOf(poly) > 0 ? 1 : -1;   // counter-clockwise: the inside is on the left
  const lines = poly.map((p, i) => {
    const q = poly[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const nx = -(q[1] - p[1]) / L * sgn, ny = (q[0] - p[0]) / L * sgn;    // inward normal
    return { p: [p[0] + nx * by, p[1] + ny * by] as XY, d: [(q[0] - p[0]) / L, (q[1] - p[1]) / L] as XY };
  });
  return lines.map((B, i) => {
    const A = lines[(i - 1 + n) % n];
    const det = A.d[0] * B.d[1] - A.d[1] * B.d[0];
    if (Math.abs(det) < 1e-6) return B.p;
    const t = ((B.p[0] - A.p[0]) * B.d[1] - (B.p[1] - A.p[1]) * B.d[0]) / det;
    return [A.p[0] + A.d[0] * t, A.p[1] + A.d[1] * t] as XY;
  });
}

/** North-up metres (x east, y north, from the mask centre) → the house frame in FEET, the same frame the phone draws in
 *  (left edge 0, front-most wall 0). */
export type ToHouse = (e: number, n: number) => XY;

export function toRuns(ptsImg: XY[], frontBearing: number | null, eave = EAVE_M): { runs: Run[]; frontHeading: number; poly: XY[]; toHouse: ToHouse } {
  // Image frame (y south) → north-up maths frame (y north).
  const north: XY[] = ptsImg.map(([x, y]) => [x, -y]);
  const ax = axisOf(north);
  // Candidate fronts: the four axis directions (compass bearings, 0 = north).
  const cand = [0, 1, 2, 3].map(k => (((90 - (ax * 180 / Math.PI + k * 90)) % 360) + 360) % 360);
  const want = frontBearing ?? 180;
  const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  const frontHeading = cand.reduce((b, c) => (angDiff(c, want) < angDiff(b, want) ? c : b));
  // Turn so the front points DOWN in the house frame (y = toward the back means the front is -y).
  const frontMath = (90 - frontHeading) * Math.PI / 180;           // maths angle of the street direction
  const turn = -Math.PI / 2 - frontMath;                             // rotate so street = -y
  let poly = square(north.map(p => rot(p, turn)));
  if (areaOf(poly) < 0) poly = poly.reverse();                       // counter-clockwise: the house on the left
  poly = inset(poly, eave);
  // Start on the front-most wall heading right (dir 0).
  let s = 0, bestY = Infinity;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], d = ((Math.round(Math.atan2(q[1] - p[1], q[0] - p[0]) / (Math.PI / 4)) % 8) + 8) % 8;
    if (d === 0 && (p[1] + q[1]) / 2 < bestY) { bestY = (p[1] + q[1]) / 2; s = i; }
  });
  poly = [...poly.slice(s), ...poly.slice(0, s)];
  const runs: Run[] = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const d = ((Math.round(Math.atan2(q[1] - p[1], q[0] - p[0]) / (Math.PI / 4)) % 8) + 8) % 8;
    return { len: Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) * M2FT * 10) / 10, dir: d * 45 };
  });
  const mx = Math.min(...poly.map(p => p[0])), my = Math.min(...poly.map(p => p[1]));
  const toHouse: ToHouse = (e, n) => { const [x, y] = rot([e, n], turn); return [(x - mx) * M2FT, (y - my) * M2FT]; };
  return { runs, frontHeading: Math.round(frontHeading), poly, toHouse };
}

/** The whole trace from a mask: centre pixel → runs. `pixelM` metres per pixel. */
export function shellFromMask(m: Mask, pixelM: number, frontBearing: number | null) {
  const blob = blobAt(m, Math.floor(m.w / 2), Math.floor(m.h / 2), Math.round(6 / pixelM));
  if (!blob) return null;
  const loop = outlineOf(blob, m.w, m.h);
  if (loop.length < 8) return null;
  const simp = simplify(loop, 0.6 / pixelM).map(([x, y]) => [(x - m.w / 2) * pixelM, (y - m.h / 2) * pixelM] as XY);
  const { runs, frontHeading, poly, toHouse } = toRuns(simp, frontBearing);
  const sqft = Math.round(Math.abs(areaOf(poly)) * M2FT * M2FT);
  const ft = poly.map(([x, y]) => [x * M2FT, y * M2FT]); const D = Math.max(...ft.map(p => p[1])) - Math.min(...ft.map(p => p[1]));
  const W = Math.max(...ft.map(p => p[0])) - Math.min(...ft.map(p => p[0]));
  return { runs, frontHeading, sqft, toHouse, W, D };
}

// ── The roof, from buildingInsights. ────────────────────────────────────────────────────────────────────────────────
export function roofOf(insights: any): { planes: number; pitch12: number | null; form: 'gable' | 'hip' | null; sqft: number } {
  const segs: any[] = insights?.solarPotential?.roofSegmentStats ?? [];
  const big = segs.filter(g => (g?.stats?.areaMeters2 ?? 0) >= 4);
  const tot = big.reduce((s, g) => s + g.stats.areaMeters2, 0);
  // The pitch most of the roof is at (area-weighted median).
  let pitch12: number | null = null;
  if (big.length) {
    const sorted = [...big].sort((a, b) => a.pitchDegrees - b.pitchDegrees);
    let acc = 0; for (const g of sorted) { acc += g.stats.areaMeters2; if (acc >= tot / 2) { pitch12 = Math.round(12 * Math.tan(g.pitchDegrees * Math.PI / 180)); break; } }
  }
  // Hip when real planes face all four ways; gable when they face only two.
  const quad = new Set(big.filter(g => g.stats.areaMeters2 >= tot * 0.04).map(g => Math.round((((g.azimuthDegrees ?? 0) % 360) + 360) % 360 / 90) % 4));
  const form = big.length ? (quad.size >= 4 ? 'hip' : quad.size <= 2 ? 'gable' : null) : null;
  return { planes: big.length, pitch12, form, sqft: Math.round((insights?.solarPotential?.wholeRoofStats?.areaMeters2 ?? 0) * M2FT * M2FT) };
}

// ── Low roofs: a covered patio or porch, as Ledrix sees it from above (owner 2026-12-13: "Approx 100 or 200 sq ft is
//    probably a covered patio and can ask … Ledrix … probably can even tell"). A roof plane well below the main roof
//    and small is a patio cover, a porch roof or a bump-out; the phone asks which, pointing at it. ──────────────────
export type LowRoof = { x: number; y: number; w: number; d: number; sqft: number; side: 'front' | 'back' | 'left' | 'right' };
export function lowRoofsOf(insights: any, toHouse: ToHouse, W: number, D: number): LowRoof[] {
  const segs: any[] = insights?.solarPotential?.roofSegmentStats ?? [];
  const c = insights?.center; if (!c || !segs.length) return [];
  const big = segs.filter(g => Number.isFinite(g?.planeHeightAtCenterMeters) && (g?.stats?.areaMeters2 ?? 0) >= 4);
  if (big.length < 2) return [];
  // The main roof's height: area-weighted median of the plane heights.
  const byH = [...big].sort((a, b) => a.planeHeightAtCenterMeters - b.planeHeightAtCenterMeters);
  const tot = big.reduce((t, g) => t + g.stats.areaMeters2, 0);
  let acc = 0, mainH = byH[byH.length - 1].planeHeightAtCenterMeters;
  for (const g of byH) { acc += g.stats.areaMeters2; if (acc >= tot / 2) { mainH = g.planeHeightAtCenterMeters; break; } }
  const kx = 111320 * Math.cos(c.latitude * Math.PI / 180), ky = 110540;
  const en = (lat: number, lng: number): [number, number] => [(lng - c.longitude) * kx, (lat - c.latitude) * ky];
  const boxes: LowRoof[] = [];
  for (const g of big) {
    const ground = g.stats.groundAreaMeters2 ?? g.stats.areaMeters2;
    if (!(mainH - g.planeHeightAtCenterMeters >= 1.2 && ground >= 6 && ground <= 40 && g.pitchDegrees < 30)) continue;
    const b = g.boundingBox; if (!b?.sw || !b?.ne) continue;
    const cs = [en(b.sw.latitude, b.sw.longitude), en(b.ne.latitude, b.ne.longitude), en(b.sw.latitude, b.ne.longitude), en(b.ne.latitude, b.sw.longitude)].map(([e, n]) => toHouse(e, n));
    const x0 = Math.min(...cs.map(p => p[0])), x1 = Math.max(...cs.map(p => p[0])), y0 = Math.min(...cs.map(p => p[1])), y1 = Math.max(...cs.map(p => p[1]));
    boxes.push({ x: x0, y: y0, w: x1 - x0, d: y1 - y0, sqft: ground * M2FT * M2FT, side: 'back' });
  }
  // Two planes of one cover (a gable patio roof) are one: merge boxes that touch.
  const out: LowRoof[] = [];
  for (const b of boxes) {
    const m = out.find(o => b.x <= o.x + o.w + 2 && o.x <= b.x + b.w + 2 && b.y <= o.y + o.d + 2 && o.y <= b.y + b.d + 2);
    if (m) { const x0 = Math.min(m.x, b.x), y0 = Math.min(m.y, b.y); m.w = Math.max(m.x + m.w, b.x + b.w) - x0; m.d = Math.max(m.y + m.d, b.y + b.d) - y0; m.x = x0; m.y = y0; m.sqft += b.sqft; }
    else out.push({ ...b });
  }
  const r = (v: number) => Math.round(v * 10) / 10;
  return out.map(o => {
    const cx = o.x + o.w / 2, cy = o.y + o.d / 2;
    const side: LowRoof['side'] = cy > D * 0.6 ? 'back' : cy < D * 0.3 ? 'front' : cx < W / 2 ? 'left' : 'right';
    return { x: r(o.x), y: r(o.y), w: r(o.w), d: r(o.d), sqft: Math.round(o.sqft), side };
  }).filter(o => o.sqft >= 60).slice(0, 4);
}
