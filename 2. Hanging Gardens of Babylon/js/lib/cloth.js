// Cloth simulation (position-based dynamics). A coarse grid settles the large folds, then the grid is doubled for fine wrinkles.
// The skirt is a cylinder gathered at the waist; the himation is a single sheet running from the left shoulder across the back and right hip and back to the left shoulder.
const { abs, min, max, sin, cos, sqrt, PI, floor, ceil } = Math;
const mix = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const len = (x, y, z) => sqrt(x * x + y * y + z * z);

// bake the distance field into a grid for fast lookup; at() returns distance and unit gradient
export function bake(sdf, lo, hi, h) {
  const nx = ceil((hi[0] - lo[0]) / h) + 1, ny = ceil((hi[1] - lo[1]) / h) + 1, nz = ceil((hi[2] - lo[2]) / h) + 1, D = new Float32Array(nx * ny * nz), nxy = nx * ny;
  for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[o++] = sdf(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  return (x, y, z, g) => {
    const a = cl((x - lo[0]) / h, 0, nx - 1.001), b = cl((y - lo[1]) / h, 0, ny - 1.001), c = cl((z - lo[2]) / h, 0, nz - 1.001), i = floor(a), j = floor(b), k = floor(c), u = a - i, v = b - j, w = c - k, o = i + nx * j + nxy * k;
    const d0 = D[o], d1 = D[o + 1], d2 = D[o + nx], d3 = D[o + nx + 1], d4 = D[o + nxy], d5 = D[o + nxy + 1], d6 = D[o + nxy + nx], d7 = D[o + nxy + nx + 1];
    const e0 = d0 + (d1 - d0) * u, e1 = d2 + (d3 - d2) * u, e2 = d4 + (d5 - d4) * u, e3 = d6 + (d7 - d6) * u, f0 = e0 + (e1 - e0) * v, f1 = e2 + (e3 - e2) * v;
    if (g) { const gx = ((d1 - d0) * (1 - v) + (d3 - d2) * v) * (1 - w) + ((d5 - d4) * (1 - v) + (d7 - d6) * v) * w, gy = (e1 - e0) * (1 - w) + (e3 - e2) * w, gz = f1 - f0, l = len(gx, gy, gz) || 1; g[0] = gx / l; g[1] = gy / l; g[2] = gz / l; }
    return f0 + (f1 - f0) * w; };
}
export const project = (F, p, off, n = 8) => { const g = [0, 0, 0]; let q = p.slice(); for (let i = 0; i < n; i++) { const d = F(q[0], q[1], q[2], g), s = cl(d - off, -.04, .04); q = [q[0] - g[0] * s, q[1] - g[1] * s, q[2] - g[2] * s]; } return q; };

// s: { nu, nv, wrap, P, ru (rows), rv (columns), K (pin strength), T (pin position), O (offset from the body) }
function relax(s, F, { steps, iters, bend, floorY = .012, mu = .55, self, morph = 0, S0 }) {
  const { nu, nv, wrap, P, ru, rv, K, T, O } = s, n = nu * nv, Q = P.slice(), hit = new Uint8Array(n), G = new Float32Array(n * 3), g = [0, 0, 0], gy = 9.8 / 3600;
  const pull = (a, b, rest, k, kc) => { a *= 3; b *= 3; const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, e = (l - rest) / l * .5 * (l > rest ? k : kc); const x = dx * e, y = dy * e, z = dz * e; P[a] += x; P[a + 1] += y; P[a + 2] += z; P[b] -= x; P[b + 1] -= y; P[b + 2] -= z; };
  const um = wrap ? nu : nu - 1;
  for (let st = 0; st < steps; st++) {
    const late = st > steps * .7, dm = late ? .86 : .965, m = morph ? ss(0, morph, st) : 1;
    for (let i = 0; i < n; i++) { const a = i * 3; for (let c = 0; c < 3; c++) { const v = (P[a + c] - Q[a + c]) * dm; Q[a + c] = P[a + c]; P[a + c] += cl(v, -.02, .02); } P[a + 1] -= gy; hit[i] = 0; }
    for (let it = 0; it < iters; it++) {
      for (let j = 0; j < nv; j++) { const o = j * nu, r = ru[j]; for (let i = 0; i < um; i++) { const i1 = i + 1 === nu ? 0 : i + 1; pull(o + i, o + i1, r, 1, 1); if (j + 1 < nv) { const d = sqrt(r * r + rv[i] * rv[i]); pull(o + i, o + nu + i1, d, .22, .10); pull(o + i1, o + nu + i, d, .22, .10); } if (wrap || i + 2 < nu) pull(o + i, o + (i + 2) % nu, r * 2, 0, bend); }
        if (j + 1 < nv) for (let i = 0; i < nu; i++) { pull(o + i, o + nu + i, rv[i], 1, 1); if (j + 2 < nv) pull(o + i, o + 2 * nu + i, rv[i] * 2, 0, bend); } }
      for (let i = 0; i < n; i++) { const a = i * 3, k = K[i];
        if (k > 0) { for (let c = 0; c < 3; c++) { const t = S0 && m < 1 ? mix(S0[a + c], T[a + c], m) : T[a + c]; P[a + c] += (t - P[a + c]) * k; } if (k >= 1) continue; }
        const d = F(P[a], P[a + 1], P[a + 2], g), e = O[i] - d; if (e > 0) { const q = min(e, .03); P[a] += g[0] * q; P[a + 1] += g[1] * q; P[a + 2] += g[2] * q; hit[i] = 1; G[a] = g[0]; G[a + 1] = g[1]; G[a + 2] = g[2]; }
        if (P[a + 1] < floorY) { P[a + 1] = floorY; hit[i] = 1; G[a] = G[a + 2] = 0; G[a + 1] = 1; } } }
    for (let i = 0; i < nu; i++) { const jf = s.jf ? Math.round(s.jf[i]) : 0, a = (jf * nu + i) * 3; for (let j = 0; j < nv; j++) { const q = (j * nu + i) * 3, m2 = abs(j - jf) * rv[i] * 1.012, dx = P[q] - P[a], dy = P[q + 1] - P[a + 1], dz = P[q + 2] - P[a + 2], l = sqrt(dx * dx + dy * dy + dz * dz); if (l > m2 && l > 1e-5) { const k = m2 / l; P[q] = P[a] + dx * k; P[q + 1] = P[a + 1] + dy * k; P[q + 2] = P[a + 2] + dz * k; } } }
    if (self && st % 2) collideSelf(s, self);
    for (let i = 0; i < n; i++) if (hit[i]) { const a = i * 3, x = P[a] - Q[a], y = P[a + 1] - Q[a + 1], z = P[a + 2] - Q[a + 2], d = x * G[a] + y * G[a + 1] + z * G[a + 2]; Q[a] += (x - d * G[a]) * mu; Q[a + 1] += (y - d * G[a + 1]) * mu; Q[a + 2] += (z - d * G[a + 2]) * mu; }
  }
}
const HN = 1 << 15; let head, next;
function collideSelf({ nu, nv, wrap, P, K }, r) { // push overlapping layers apart
  const n = nu * nv, key = (a, b, c) => ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & (HN - 1); head = head || new Int32Array(HN); head.fill(-1); if (!next || next.length < n) next = new Int32Array(n);
  for (let i = 0; i < n; i++) { const h = key(floor(P[i * 3] / r), floor(P[i * 3 + 1] / r), floor(P[i * 3 + 2] / r)); next[i] = head[h]; head[h] = i; }
  for (let i = 0; i < n; i++) { const a = i * 3, x = floor(P[a] / r), y = floor(P[a + 1] / r), z = floor(P[a + 2] / r), ui = i % nu, vi = (i / nu) | 0;
    for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) for (let q = head[key(x + e, y + b, z + c)]; q >= 0; q = next[q]) { if (q <= i) continue; let du = abs(q % nu - ui); if (wrap) du = min(du, nu - du); if (du < 3 && abs(((q / nu) | 0) - vi) < 3) continue; const w = q * 3, dx = P[w] - P[a], dy = P[w + 1] - P[a + 1], dz = P[w + 2] - P[a + 2], l2 = dx * dx + dy * dy + dz * dz; if (l2 > r * r || l2 < 1e-10) continue; const l = sqrt(l2), s = (r - l) / l * .5; if (K[i] < 1) { P[a] -= dx * s; P[a + 1] -= dy * s; P[a + 2] -= dz * s; } if (K[q] < 1) { P[w] += dx * s; P[w + 1] += dy * s; P[w + 2] += dz * s; } } }
}
function finer({ nu, nv, wrap, P }) { // upsample to a doubled grid (4-point interpolation)
  const U = wrap ? nu * 2 : nu * 2 - 1, V = nv * 2 - 1, A = new Float32Array(U * nv * 3), B = new Float32Array(U * V * 3); const iu = (i) => wrap ? (i + nu) % nu : cl(i, 0, nu - 1), iv = (j) => cl(j, 0, nv - 1);
  for (let j = 0; j < nv; j++) for (let i = 0; i < U; i++) for (let c = 0; c < 3; c++) { const k = i >> 1, p = (q) => P[(j * nu + iu(q)) * 3 + c]; A[(j * U + i) * 3 + c] = i & 1 ? (p(k) + p(k + 1)) * .5625 - (p(k - 1) + p(k + 2)) * .0625 : p(k); }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) for (let c = 0; c < 3; c++) { const k = j >> 1, p = (q) => A[(iv(q) * U + i) * 3 + c]; B[(j * U + i) * 3 + c] = j & 1 ? (p(k) + p(k + 1)) * .5625 - (p(k - 1) + p(k + 2)) * .0625 : p(k); }
  return { nu: U, nv: V, P: B };
}
// solve a garment in two stages; fit(s) fills in pins and sizes for the grid resolution
function drape(s, fit, F, o) {
  fit(s); relax(s, F, { steps: o.s0, iters: 14, bend: o.bend, self: o.cell * .8, morph: o.morph || 0, S0: o.morph ? s.P.slice() : null, floorY: o.floorY, mu: o.mu });
  const f = { ...finer(s), wrap: s.wrap }; fit(f); relax(f, F, { steps: o.s1, iters: 12, bend: o.bend * .6, self: o.cell * .45, floorY: o.floorY, mu: o.mu }); smooth(f, 2); return f;
}

function smooth({ nu, nv, wrap, P }, n) { // remove only grid-scale jitter
  for (let k = 0; k < n; k++) { const A = P.slice(); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const il = wrap ? (i + nu - 1) % nu : max(0, i - 1), ir = wrap ? (i + 1) % nu : min(nu - 1, i + 1); for (let c = 0; c < 3; c++) { const v = A[(j * nu + i) * 3 + c]; let s = (A[(j * nu + il) * 3 + c] + A[(j * nu + ir) * 3 + c]) * .5 - v; if (j && j < nv - 1) s = (s + (A[((j - 1) * nu + i) * 3 + c] + A[((j + 1) * nu + i) * 3 + c]) * .5 - v) * .5; P[(j * nu + i) * 3 + c] = v + s * .55; } } }
}
// grid -> mesh. Colour: r = outer garment flag, g = fold darkness, b = height
// find undergarment vertices directly beneath the outer garment; keep those near its edge so no gap shows
export function covered(s, h, r = .085) {
  const M = new Map(), key = (a, b, c) => (floor(a / r) + 40) * 40000 + (floor(b / r) + 40) * 200 + floor(c / r) + 40, H = h.P, n = s.nu * s.nv, out = new Uint8Array(n); for (let i = 0; i < h.nu * h.nv; i++) { const k = key(H[i * 3], H[i * 3 + 1], H[i * 3 + 2]); const l = M.get(k); if (l) l.push(i); else M.set(k, [i]); }
  for (let i = 0; i < n; i++) { const x = s.P[i * 3], y = s.P[i * 3 + 1], z = s.P[i * 3 + 2]; let b = r * r, w = -1; for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) for (let e = -1; e < 2; e++) for (const q of M.get(key(x + c * r, y + d * r, z + e * r)) || []) { const dx = H[q * 3] - x, dy = H[q * 3 + 1] - y, dz = H[q * 3 + 2] - z, l = dx * dx + dy * dy + dz * dz; if (l < b) { b = l; w = q; } } if (w >= 0) { const u = w % h.nu, v = (w / h.nu) | 0; if (u > 3 && u < h.nu - 4 && v > 2 && v < h.nv - 3) out[i] = 1; } }
  return out;
}
export function sheetMesh(s, F, mask, step = 1, keep, gone) {
  const { nu, nv, wrap, P } = s, U = wrap ? nu / step : floor((nu - 1) / step) + 1, V = floor((nv - 1) / step) + 1, n = U * V, p = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), I = [], g = [0, 0, 0];
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) for (let c = 0; c < 3; c++) p[(j * U + i) * 3 + c] = P[(j * step * nu + i * step) * 3 + c];
  const at = (i, j) => { i = wrap ? (i + U * 4) % U : cl(i, 0, U - 1); j = cl(j, 0, V - 1); return (j * U + i) * 3; }; let sg = 0;
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), o = (j * U + i) * 3; const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = len(x, y, z) || 1; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; F(p[o], p[o + 1], p[o + 2], g); sg += N[o] * g[0] + N[o + 1] * g[1] + N[o + 2] * g[2]; }
  const f = sg < 0 ? -1 : 1; for (let i = 0; i < n * 3; i++) N[i] *= f; const R = max(1, floor(4 / step));
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const o = (j * U + i) * 3; let h = 0; for (const r of [R, R * 2]) { let x = 0, y = 0, z = 0; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const q = at(i + a, j + b); x += p[q]; y += p[q + 1]; z += p[q + 2]; } h += (x / 4 - p[o]) * N[o] + (y / 4 - p[o + 1]) * N[o + 1] + (z / 4 - p[o + 2]) * N[o + 2]; } C[o] = mask; C[o + 1] = cl(.80 - h * 26, .06, 1); C[o + 2] = p[o + 1]; }
  for (let j = 0; j + 1 < V; j++) { if (keep && !keep((j + .5) / (V - 1))) continue; for (let i = 0; i < (wrap ? U : U - 1); i++) { const a = j * U + i, b = j * U + (i + 1) % U, c = a + U, d = b + U; if (gone) { const f = (q) => gone[((q / U) | 0) * step * nu + (q % U) * step]; if (f(a) && f(b) && f(c) && f(d)) continue; } if (f > 0) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); } }
  const E = new Float32Array(n); for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) E[j * U + i] = (V - 1 - j) * step * .030; return { P: p, N, C, E, I: new Uint32Array(I) };
}

// frame that follows the leg axis: straight when standing, bent at the knee when seated
function axis(pts) { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + len(...pts[i].map((v, c) => v - pts[i - 1][c]))); const at = (s) => { let i = 1; while (i < pts.length - 1 && L[i] < s) i++; const t = (s - L[i - 1]) / (L[i] - L[i - 1]); return pts[i].map((v, c) => mix(pts[i - 1][c], v, t)); }; return { total: L[L.length - 1], frame: (s, a, rx, rz) => { const c = at(s), p = at(max(0, s - .07)), q = at(s + .07), ty = q[1] - p[1], tz = q[2] - p[2], l = len(0, ty, tz) || 1; return [c[0] + sin(a) * rx, c[1] + cos(a) * rz * tz / l, c[2] - cos(a) * rz * ty / l]; } }; }
const L3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const wob = (a, sd) => sin(a * 3 + sd) * .5 + sin(a * 7 + sd * 2.3) * .3 + sin(a * 13 + sd * 5.1) * .2;

// undergarment (chiton) skirt
export function skirt(J, o, F) {
  const seated = J.pelvis[1] < .7, W = L3(J.pelvis, J.chest, .42), kn = L3(J.knL, J.knR, .5), an = L3(J.anL, J.anR, .5), hem = o.hem ?? .13, sd = o.seed || 0, h = .030, Cc = o.full || (seated ? (o.himation ? 1.35 : 1.5) : o.himation ? 1.10 : 1.85);
  const A = axis([W, J.pelvis, kn, an]), H = seated ? A.total - (hem - .085) - .12 : W[1] - hem, R = Cc / (2 * PI), nu = floor(Cc / h / 2) * 2, nv = floor(H / h) + 1, P = new Float32Array(nu * nv * 3);
  const ring = (a) => { let r = .05; const g = null; while (r < .3 && F(W[0] + sin(a) * r, W[1], W[2] + cos(a) * r, g) < .008) r += .004; return [W[0] + sin(a) * r, W[1], W[2] + cos(a) * r]; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = i / nu * 2 * PI, v = j / (nv - 1), q = A.frame(v * (seated ? A.total : A.total), a, R * (1.05 + .11 * wob(a, sd)), R * (.95 + .12 * wob(a + 2, sd))); if (!seated) q[1] = W[1] - v * H; else if (q[2] < .24 && q[1] < .505) q[1] = .505; const k = (j * nu + i) * 3; P[k] = q[0]; P[k + 1] = q[1]; P[k + 2] = q[2]; }
  const fit = (s) => { const n = s.nu * s.nv; s.ru = new Float32Array(s.nv); for (let j = 0; j < s.nv; j++) s.ru[j] = Cc / s.nu * mix(seated ? .46 : .74, 1.05, ss(0, seated ? .34 : .6, j / (s.nv - 1))); s.rv = new Float32Array(s.nu).fill(H / (s.nv - 1)); s.K = new Float32Array(n); s.T = new Float32Array(n * 3); s.O = new Float32Array(n).fill(.007); for (let i = 0; i < s.nu; i++) { const a = i / s.nu * 2 * PI + .10 * wob(i / s.nu * 2 * PI, sd + 1), q = ring(a); s.K[i] = 1; s.T.set(q, i * 3); }
    /* seated figures: cloth between thigh and seat stays fixed to the seat. Left loose, it gets pinched, squeezes out sideways and overlaps the outer face */
    if (seated) for (let j = 1; j < s.nv; j++) for (let i = 0; i < s.nu; i++) { const a = i / s.nu * 2 * PI; if (cos(a) > -.22) continue; const q = A.frame(j / (s.nv - 1) * A.total, a, R, R); if (q[1] < .49 && q[2] > -.17 && q[2] < .185) { const k = j * s.nu + i; s.K[k] = 1; s.T.set([cl(q[0], -.19, .19), .466, q[2]], k * 3); } } };
  const f = drape({ nu, nv, wrap: true, P }, fit, F, { s0: 110, s1: 46, bend: seated ? .05 : .08, cell: h, morph: 45, mu: .35 });
  return { s: f };
}

// outer garment (himation): the two ends over the shoulder are gathered, the middle wraps the waist diagonally, and the top edge folds outwards
export function himation(J, o, F) {
  const seated = J.pelvis[1] < .7, S = J.shL, W = L3(J.pelvis, J.chest, .42), kn = L3(J.knL, J.knR, .5), an = L3(J.anL, J.anR, .5), sd = o.seed || 0, h = .030, hem = o.hem2 ?? .29;
  const raw = [[S[0] - .060, S[1] + .065, S[2] - .025], [S[0] - .055, S[1] + .0, S[2] - .085], [W[0] + .05, W[1] + .25, W[2] - .14], [W[0] - .10, W[1] + .10, W[2] - .125], [W[0] - .19, W[1] + .015, W[2] - .02], [W[0] - .15, W[1] + .015, W[2] + .10], [W[0] - .02, W[1] + .10, W[2] + .155], [S[0] - .085, S[1] - .045, S[2] + .12], [S[0] - .045, S[1] + .065, S[2] + .035]];
  const pts = []; for (let i = 0; i + 1 < raw.length; i++) for (let k = 0; k < 8; k++) { const a = raw[max(0, i - 1)], b = raw[i], c = raw[i + 1], d = raw[min(raw.length - 1, i + 2)], t = k / 8; pts.push(project(F, b.map((v, q) => .5 * (2 * v + (c[q] - a[q]) * t + (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * t * t + (3 * v - a[q] - 3 * c[q] + d[q]) * t * t * t)), .014)); } pts.push(project(F, raw[raw.length - 1], .014));
  // cloth width -> edge path; the cloth is gathered 3-4 times at the shoulder ends
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + len(...pts[i].map((v, c) => v - pts[i - 1][c]))); const Lp = L[L.length - 1]; const M = [0]; const gat = (p) => 1.06 + (o.gather ?? 1.7) * (1 - ss(.02, .20, p)) + (o.gather ?? 1.7) * 1.15 * (1 - ss(.02, .22, Lp - p)); const NT = 400; for (let i = 1; i <= NT; i++) M.push(M[i - 1] + gat((i - .5) / NT * Lp) * Lp / NT); const Cw = M[NT];
  const edge = (u) => { const m = u * Cw; let a = 0, b = NT; while (b - a > 1) { const c = (a + b) >> 1; M[c] <= m ? a = c : b = c; } const p = (a + (m - M[a]) / (M[b] - M[a])) / NT * Lp; let i = 1; while (i < L.length - 1 && L[i] < p) i++; return { p, q: L3(pts[i - 1], pts[i], cl((p - L[i - 1]) / (L[i] - L[i - 1]))) }; };
  const yW = J.pelvis[1] + (seated ? .06 : .04), A = axis([[W[0], yW, mix(J.pelvis[2], W[2], .3)], kn, an]);
  const drop = (q, a, s, out) => { const y = q[1] - s; if (y >= yW) return [q[0] + sin(a) * (out + s * .10), y, q[2] + cos(a) * (out + s * .10)]; const t = yW - y, r = A.frame(min(t, A.total + .2), a, .225 + out + t * .05, (seated ? .165 : .20) + out + t * .04); if (seated && r[2] < .24 && r[1] < .505) r[1] = .505 + out; return r; };
  const nu = floor(Cw / h) + 1, info = (u) => { const { p, q } = edge(u), a = Math.atan2(q[0] - W[0], q[2] - W[2]), hang = seated ? q[1] - yW + A.total - .25 + .06 * max(0, cos(a)) : q[1] - hem - .05 * sin(u * 9 + sd), f = .035 + (o.fold ?? .11) * ss(.20, .55, p) * ss(.10, .55, Lp - p); return { p, q, a, hang, f }; };
  let Hm = 0; for (let i = 0; i <= 40; i++) { const k = info(i / 40); Hm = max(Hm, k.hang + k.f); } const nv = floor(Hm / h) + 1, P = new Float32Array(nu * nv * 3);
  for (let i = 0; i < nu; i++) { const k = info(i / (nu - 1)); for (let j = 0; j < nv; j++) { const v = j / (nv - 1) * (k.hang + k.f), s = v - k.f, w = .010 * wob(i / nu * 9 + j * .11, sd); const q = drop(k.q, k.a, abs(s), (s < 0 ? .030 : .004) + abs(w)); P.set(q, (j * nu + i) * 3); } }
  const fit = (s) => { const n = s.nu * s.nv; s.ru = new Float32Array(s.nv).fill(Cw / (s.nu - 1)); s.rv = new Float32Array(s.nu); s.K = new Float32Array(n); s.T = new Float32Array(n * 3); s.O = new Float32Array(n).fill(.017); s.jf = new Float32Array(s.nu); for (let i = 0; i < s.nu; i++) { const k = info(i / (s.nu - 1)), r = (k.hang + k.f) / (s.nv - 1); s.rv[i] = r; const jf = k.f / r, end = max(1 - ss(.03, .14, k.p), 1 - ss(.03, .16, Lp - k.p)), hip = ss(.10, .0, abs(k.a + 1.25) - .35); const K = max(end * .9, .12 + .14 * hip); s.jf[i] = jf; for (let j = 0; j < s.nv; j++) { const e = 1 - abs(j - jf); if (e > 0) { s.K[j * s.nu + i] = K * e; s.T.set(k.q, (j * s.nu + i) * 3); } if (j < jf) s.O[j * s.nu + i] = .026; } } };
  return { s: drape({ nu, nv, wrap: false, P }, fit, F, { s0: 90, s1: 46, bend: seated ? .08 : .12, cell: h, mu: .6 }) };
}

// end of the cloth hanging over the left arm
export function fall(J, o, F) {
  const h = .026, wide = .74, inner = .30, outer = o.fall ?? .56, H = inner + outer, nu = floor(wide / h) + 1, nv = floor(H / h) + 1, sd = o.seed || 0, E = J.elL, K1 = J.wrL, d = [K1[0] - E[0], 0, K1[2] - E[2]], l = len(...d), sx = d[2] / l, sz = -d[0] / l, P = new Float32Array(nu * nv * 3);
  const top = (u) => { const p = L3(E, K1, mix(.12, .78, u)); return [p[0], p[1] + .062, p[2]]; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const u = i / (nu - 1), v = j / (nv - 1) * H - inner, q = top(u), w = .024 * sin(u * 34 + sd) * (1 + .3 * sin(u * 11)), a = min(abs(v), .07), s = Math.sign(v); P.set([q[0] + sx * (s * a + w), q[1] - max(0, abs(v) - .07), q[2] + sz * (s * a + w)], (j * nu + i) * 3); }
  const fit = (s) => { const n = s.nu * s.nv; s.ru = new Float32Array(s.nv).fill(wide / (s.nu - 1)); s.rv = new Float32Array(s.nu).fill(H / (s.nv - 1)); s.K = new Float32Array(n); s.T = new Float32Array(n * 3); s.O = new Float32Array(n).fill(.012); const jm = inner / H * (s.nv - 1); s.jf = new Float32Array(s.nu).fill(jm); for (let i = 0; i < s.nu; i++) { const q = top(i / (s.nu - 1)); q[1] += .012 + .010 * sin(i / s.nu * 34 + sd); for (let j = 0; j < s.nv; j++) { const e = 1 - abs(j - jm) / 1.5; if (e > 0) { s.K[j * s.nu + i] = .5 * e; s.T.set(q, (j * s.nu + i) * 3); } } } };
  return { s: drape({ nu, nv, wrap: false, P }, fit, F, { s0: 80, s1: 36, bend: .12, cell: h, mu: .4 }) };
}

// linen hanging from rings on a rail (x = 0..W, y = 0 at the rail). tie: drawn to the post at x = 0 by a cord; slide: rings pushed together to that share of the width
export function curtain({ seed = 1, W = 3, H = 3.85, full = 1.42, tie = 0, slide = 1, h = .062 }) {
  const L = W * full, nu = floor(L / h) + 1, nv = floor((H + .07) / h) + 1, P = new Float32Array(nu * nv * 3), rnd = (i) => { const q = sin(i * 127.1 + seed * 311.7) * 43758.5453; return q - floor(q); };
  const n1 = (x, k) => sin(x * 2.1 + seed * k) * .5 + sin(x * 5.3 + seed * k * 2.3) * .3 + sin(x * 11.9 + k) * .2, NR = Math.round(L / .235), span = W * slide, ring = Array.from({ length: NR + 1 }, (_, i) => [i / NR + (i && i < NR ? (rnd(i) - .5) * .5 / NR : 0), i / NR * span + (i && i < NR ? (rnd(i + 50) - .5) * .35 * span / NR : 0)]);
  const top = (u) => { let i = 1; while (i < NR && ring[i][0] < u) i++; const [a, b] = [ring[i - 1], ring[i]], t = (u - a[0]) / (b[0] - a[0]); return [mix(a[1], b[1], t), t, i, (b[0] - a[0]) * L, b[1] - a[1]]; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const [x, t, k, len0, d] = top(i / (nu - 1)), amp = .40 * sqrt(max(0, len0 * len0 - d * d)) * (.8 + .5 * rnd(k + 9)), sg = k % 2 ? 1 : -1; P.set([x + .02 * n1(j * h, k), -j * h, sg * amp * sin(t * PI) + .02 * n1(j * h * .7 + i * .03, 3)], (j * nu + i) * 3); }
  const fit = (s) => { const n = s.nu * s.nv; s.ru = new Float32Array(s.nv).fill(L / (s.nu - 1)); s.rv = new Float32Array(s.nu).fill((H + .07) / (s.nv - 1)); s.K = new Float32Array(n); s.T = new Float32Array(n * 3); s.O = new Float32Array(n); for (const [u, x] of ring) { const i = Math.round(u * (s.nu - 1)); s.K[i] = 1; s.T.set([x, 0, 0], i * 3); s.P.set([x, 0, 0], i * 3); } };
  const s = { nu, nv, wrap: false, P }, o = { iters: 13, floorY: -H, mu: .7 }, ty = -tie * H, cx = .20; let cX = span / 2, rx = span, rz = .5;
  const F = (x, y, z, g) => { if (g) g[0] = g[1] = g[2] = 0; if (!tie || abs(y - ty) > .05) return 1; const a = (x - cX) / rx, b = z / rz, r = sqrt(a * a + b * b) || 1e-6; if (g) { g[0] = -a / r; g[2] = -b / r; } return (1 - r) * min(rx, rz); };
  fit(s); relax(s, F, { ...o, steps: 40, bend: .10 }); if (tie) for (let k = 1; k <= 26; k++) { const t = ss(0, 26, k); cX = mix(span / 2, cx, t); rx = mix(span * .55, .115, t); rz = mix(.35, .085, t); relax(s, F, { ...o, steps: 5, bend: .10 }); }
  relax(s, F, { ...o, steps: 70, bend: .10, self: h * .55 }); const f = { ...finer(s), wrap: false }; fit(f); relax(f, F, { ...o, iters: 11, steps: 34, bend: .05, self: h * .36 }); smooth(f, 15);
  const m = sheetMesh(f, () => 1, 0, 1), U = new Float32Array(f.nu * f.nv * 2); for (let j = 0; j < f.nv; j++) for (let i = 0; i < f.nu; i++) U.set([i / (f.nu - 1) * L, j / (f.nv - 1) * H], (j * f.nu + i) * 2); return { parts: [{ name: 'cloth', P: m.P, N: m.N, C: m.C, U, I: m.I }], lo: [], tie: tie ? [cx, ty, .125, .095] : null };
}
