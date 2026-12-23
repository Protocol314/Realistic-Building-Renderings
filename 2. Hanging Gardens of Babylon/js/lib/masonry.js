// Hand-built masonry: every wall is a fine mesh pushed in and out by noise, with edges worn round to a varying radius,
// so silhouettes and arrises are never ruler-straight. Units: metres.
import * as THREE from 'three';
import { rng } from './config.js';

const { floor, hypot, sqrt, min, max, abs, sin, cos, PI, imul } = Math;
const LT = (() => { const r = rng(4711), a = new Float32Array(8192); for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1; return a; })();
const L = (i, j, k) => LT[((imul(i, 73856093) ^ imul(j, 19349663) ^ imul(k, 83492791)) >>> 0) & 8191];
export function n3(x, y, z) { // smooth lattice noise, -1..1
  const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = L(i, j, k), b = L(i + 1, j, k), c = L(i, j + 1, k), d = L(i + 1, j + 1, k), e = L(i, j, k + 1), f = L(i + 1, j, k + 1), g = L(i, j + 1, k + 1), h = L(i + 1, j + 1, k + 1);
  const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (f - e) * u, s = g + (h - g) * u, m = p + (q - p) * v; return m + (r + (s - r) * v - m) * w;
}
const swell = (x, y, z) => n3(x * .37, y * .45, z * .37) + .42 * n3(x * 1.5, y * 1.7, z * 1.5) + .17 * n3(x * 5.3, y * 5.9, z * 5.3);

// grid lines from a to b about `seg` apart, closer together at the ends where the edge is rounded
export function lines(a, b, seg, r) { const l = b - a; if (r * 2.2 >= l) return [a, a + l * .25, a + l * .5, a + l * .75, b]; const n = max(1, Math.round((l - 2 * r) / seg)), o = [a, a + r * .32]; for (let i = 0; i <= n; i++) o.push(a + r + (l - 2 * r) * i / n); o.push(b - r * .32, b); return o; }
const even = (a, b, seg) => { const n = max(1, Math.round((b - a) / seg)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };

export class Skin { // collects displaced patches into one geometry
  // joined: points move by a field that does not depend on the face they belong to, so faces that meet at a corner stay closed
  constructor(amp = .018, joined = false) { this.P = []; this.N = []; this.U = []; this.I = []; this.amp = amp; this.joined = joined; }
  // fn(u, v) -> [x,y,z, nx,ny,nz, (s,t)] : the undamaged surface
  patch(us, vs, fn, amp = this.amp) {
    const { P, N, U, I } = this, v0 = P.length / 3, e = .06;
    for (const v of vs) for (const u of us) {
      const q = fn(u, v); let [x, y, z, a, b, c] = q; const l = hypot(a, b, c) || 1; a /= l; b /= l; c /= l;
      if (amp && this.joined) { const f = (x, y, z) => [swell(x, y, z), swell(x + 17.3, y + 3.1, z - 9.7)], [p, q] = f(x, y, z), g = [f(x + e, y, z), f(x, y + e, z), f(x, y, z + e)].map(([u, w]) => ((u - p) * a + (w - q) * c) / e), t = g[0] * a + g[1] * b + g[2] * c; x += p * amp; z += q * amp; a -= (g[0] - t * a) * amp; b -= (g[1] - t * b) * amp; c -= (g[2] - t * c) * amp; const m = hypot(a, b, c); a /= m; b /= m; c /= m; }
      else if (amp) { const d = swell(x, y, z), gx = (swell(x + e, y, z) - d) / e, gy = (swell(x, y + e, z) - d) / e, gz = (swell(x, y, z + e) - d) / e, t = gx * a + gy * b + gz * c; x += a * d * amp; y += b * d * amp; z += c * d * amp; a -= (gx - t * a) * amp; b -= (gy - t * b) * amp; c -= (gz - t * c) * amp; const m = hypot(a, b, c); a /= m; b /= m; c /= m; }
      P.push(x, y, z); N.push(a, b, c); U.push(q[6] ?? u, q[7] ?? v);
    }
    const n = us.length, m = vs.length, mid = v0 + (m >> 1) * n - (m > 1 ? n : 0) + max(0, (n >> 1) - 1), A = mid, B = mid + 1, C = mid + n;
    const p = (i, k) => P[i * 3 + k], ux = p(B, 0) - p(A, 0), uy = p(B, 1) - p(A, 1), uz = p(B, 2) - p(A, 2), wx = p(C, 0) - p(A, 0), wy = p(C, 1) - p(A, 1), wz = p(C, 2) - p(A, 2);
    const s = (uy * wz - uz * wy) * N[A * 3] + (uz * wx - ux * wz) * N[A * 3 + 1] + (ux * wy - uy * wx) * N[A * 3 + 2] > 0;
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) { const a = v0 + j * n + i, b = a + 1, c = a + n, d = c + 1; if (s) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); }
    return this;
  }
  geom() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(this.I); return g; }

  // box with worn edges. skip: faces that nobody sees, e.g. 'y- x+'
  box(x0, y0, z0, x1, y1, z1, { seg = .45, r = .05, amp = this.amp, skip = 'y-' } = {}) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1]; r = min(r, (x1 - x0) * .42, (y1 - y0) * .42, (z1 - z0) * .42);
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { if (skip.includes('xyz'[ax] + (s < 0 ? '-' : '+'))) continue; const b = (ax + 1) % 3, c = (ax + 2) % 3;
      this.patch(lines(lo[b], hi[b], seg, r), lines(lo[c], hi[c], seg, r), (u, v) => { const p = [0, 0, 0]; p[ax] = s < 0 ? lo[ax] : hi[ax]; p[b] = u; p[c] = v; const w = r * (.62 + .38 * n3(p[0] * 1.9 + 7, p[1] * 1.9, p[2] * 1.9)), q = p.map((t, i) => min(max(t, lo[i] + w), hi[i] - w)), n = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], l = hypot(...n) || 1; return [q[0] + n[0] / l * w, q[1] + n[1] / l * w, q[2] + n[2] / l * w, n[0], n[1], n[2], u, v]; }, amp); }
    return this;
  }
  // flat wall face without edges: from (a0) to (a1) along the plan, y0..y1, normal to the left of the direction of travel
  face(ax, az, bx, bz, y0, y1, seg = .5, amp = this.amp) { const l = hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l; return this.patch(even(0, l, seg), even(y0, y1, seg), (u, v) => [ax + dx * u, v, az + dz * u, dz, 0, -dx], amp); }
  floor(x0, z0, x1, z1, y, seg = .8, amp = .006, up = 1) { return this.patch(even(x0, x1, seg), even(z0, z1, seg), (u, v) => [u, y, v, 0, up, 0], amp); }
}

// Wall pierced by round-headed arches. O: plan point at u = 0 on the front face; N: outward normal of the front; u runs along [-N.z, N.x].
// Returns { face, inner, soffit }: front, back, and the underside of the arches with its own courses that follow the curve.
export function archWall({ O, N, T, u0, u1, y0, y1, arches, seg = .42, r = .06, amp = .02, back = true, ends = false }) {
  const Fr = new Skin(amp), Bk = new Skin(amp), S = new Skin(amp), Ux = -N[1], Uz = N[0], W = (u, y, w) => [O[0] + Ux * u - N[0] * w, y, O[1] + Uz * u - N[1] * w];
  const A = arches.map((q) => ({ a: 1, s: y0, ...q })).sort((p, q) => p.c - q.c);
  const near = (u, y) => { let d = 1e9, dx = 0, dy = 0; for (const { c, a, s } of A) { const x = u - c; if (abs(x) > a + 1) continue; let e, gx, gy; if (y <= s) { e = abs(x) - a; gx = Math.sign(x) || 1; gy = 0; } else { const l = hypot(x, y - s) || 1; e = l - a; gx = x / l; gy = (y - s) / l; } if (e < d) { d = e; dx = gx; dy = gy; } } return [max(0, d), dx, dy]; };
  const rad = (u, y) => { const p = W(u, y, 0); return r * (.75 + .55 * n3(p[0] * 2.1 + 3, p[1] * 2.1, p[2] * 2.1)); };
  const front = (sd) => (u, y) => { const [d, gx, gy] = near(u, y), q = rad(u, y), k = d < q ? (q - d) / q : 0, w = d < q ? q - sqrt(max(0, q * q - (q - d) ** 2)) : 0, c = sqrt(max(0, 1 - k * k)), p = W(u, y, sd ? T - w : w), f = sd ? -c : c; return [...p, N[0] * f - Ux * gx * k, -gy * k, N[1] * f - Uz * gx * k, u, y]; };
  const sp = [...new Set(A.map((q) => q.s))], vs = [...new Set([...even(y0, y1, seg), ...sp.flatMap((s) => [s, s + .03, s + .09, s + .2, s + .36])].map((v) => +v.toFixed(4)))].filter((v) => v <= y1).sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > .012 || sp.includes(v)); if (vs[vs.length - 1] !== y1) vs[vs.length - 1] = y1;
  for (const sd of back ? [0, 1] : [0]) { let u = u0; const fn = front(sd), F = sd ? Bk : Fr;
    for (let i = 0; i <= A.length; i++) { const q = A[i], e = q ? q.c - q.a : u1; if (e - u > .02) F.patch(lines(u, e, seg, r), vs, fn); if (!q) break; u = q.c + q.a;
      const th = even(0, PI, PI / 18), up = vs.filter((v) => v >= q.s - 1e-4); F.patch(th, up, (t, Y) => { const uu = q.c - q.a * cos(t), ya = q.s + q.a * sin(t); return fn(uu, ya + (Y - q.s) * (y1 - ya) / (y1 - q.s)); }); } }
  for (const { c, a, s } of A) { // jambs and curve
    const pr = [], h = s - y0; for (const y of even(y0, s, seg)) pr.push([c - a, y, 1, 0, y - y0]); for (const t of even(0, PI, PI / 18).slice(1, -1)) pr.push([c - a * cos(t), s + a * sin(t), cos(t), -sin(t), h + a * t]); for (const y of even(y0, s, seg).reverse()) pr.push([c + a, y, -1, 0, h + a * PI + s - y]);
    const ts = even(0, 1, seg / T); S.patch(ts, pr.map((_, i) => i), (t, i) => { const [u, y, nu, ny, v] = pr[i], q = rad(u, y), w = q + t * (T - (back ? 2 : 1) * q); return [...W(u, y, w), Ux * nu, ny, Uz * nu, w, v]; }); }
  if (ends) for (const [u, s] of [[u0, -1], [u1, 1]]) Fr.patch(even(0, T, seg), even(y0, y1, seg), (w, y) => [...W(u, y, w), Ux * s, 0, Uz * s]);
  return { face: Fr.geom(), inner: back ? Bk.geom() : null, soffit: arches.length ? S.geom() : null };
}

// barrel vault seen from below. axis 'z' or 'x'; c = plan coordinate of the crown line; half width a, rise h over the springing y
export function vaultGeom({ axis, c, a, y, h, from, to, seg = .4, amp = .02 }) {
  a += .035; h += .035; const S = new Skin(amp), n = 18, L0 = PI * sqrt((a * a + h * h) / 2); return S.patch(even(from, to, seg), even(0, 1, 1 / n), (t, v) => { const k = -.05 + v * (PI + .10), u = c - a * cos(k), yy = y + h * sin(k), nu = cos(k) / a, ny = -sin(k) / h; return axis === 'z' ? [u, yy, t, nu, ny, 0, t, v * L0] : [t, yy, u, 0, ny, nu, t, v * L0]; }).geom();
}
// end wall under a vault, or the tympanum above a door
export function lunette({ axis, at, dir, c, a, y0, y, h, seg = .4 }) { a += .06; h += .06; const S = new Skin(.015), n = 14; const p = (u, v) => { const t = u * 2 - 1, top = y + h * sqrt(max(0, 1 - t * t)), Y = y0 + (top - y0) * v; return axis === 'z' ? [c + a * t, Y, at, 0, 0, dir] : [at, Y, c + a * t, dir, 0, 0]; }; return S.patch(even(0, 1, 1 / n), even(0, 1, seg / (y + h - y0)), p).geom(); }

// one baked brick with chipped corners (bricks of Nebuchadnezzar: 33 x 33 x 8.5 cm). Origin at the centre
export function brickGeom(seed, w = .33, h = .085, d = .165, { seg = .11, r = .009, skip = 'z-' } = {}) { // skip: the face bedded in the wall; loose bricks need all six
  const S = new Skin(0), R = rng(seed), chips = Array.from({ length: 2 + floor(R() * 3) }, () => { const s = [R() < .5 ? -1 : 1, R() < .5 ? -1 : 1, 1], n = [s[0] * (.5 + R()), s[1] * (.5 + R()), s[2] * (.5 + R())], l = hypot(...n), q = n.map((v) => v / l); return [q, abs(q[0]) * w / 2 + abs(q[1]) * h / 2 + abs(q[2]) * d / 2 - (.006 + R() * R() * .034)]; });
  S.box(-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2, { seg, r, amp: 0, skip }); const P = S.P, N = S.N, o = seed * 3.7;
  for (let i = 0; i < P.length; i += 3) { const k = .0022 * n3(P[i] * 19 + o, P[i + 1] * 23, P[i + 2] * 19) + .0012 * n3(P[i] * 61 + o, P[i + 1] * 61, P[i + 2] * 61); for (let c = 0; c < 3; c++) P[i + c] += N[i + c] * k; for (const [q, e] of chips) { const m = P[i] * q[0] + P[i + 1] * q[1] + P[i + 2] * q[2] - e + .003 * n3(P[i] * 90 + o, P[i + 1] * 90, P[i + 2] * 90); if (m > 0) for (let c = 0; c < 3; c++) { P[i + c] -= q[c] * m; N[i + c] += q[c] * 1.6; } } }
  const g = S.geom(); g.normalizeNormals(); return g;
}

// stair tread worn hollow in the middle. Runs along x (width w), climbs towards -z; origin at the front edge, centre, bottom
export function stepGeom(seed, w, rise, tread) {
  const S = new Skin(0), r = .018, prof = [[0, 0, 0, 1], [0, rise * .5, 0, 1], [0, rise - r * 1.6, 0, 1], [-r * .35, rise - r * .45, .6, .8], [-r * 1.3, rise - .002, .95, .3], [-r * 2.6, rise, 1, 0], [-tread * .55, rise, 1, 0], [-tread - .03, rise, 1, 0]];
  return S.patch(even(-w / 2, w / 2, w / 12), prof.map((_, i) => i), (x, i) => { const [z, y, ny, nz] = prof[i], t = x / w * 2, wear = .016 * (1 - t * t) ** 2 * (.6 + .5 * n3(x * 2 + seed * 9, 0, 1)) + .004 * n3(x * 6 + seed * 5, i * .4, 2); return [x, y - (i > 2 ? wear * (i < 7 ? 1 : .5) : 0), z - (i < 6 ? .006 * n3(x * 4 + seed * 7, i * .3, 5) : 0), 0, ny, nz, x + seed * .77, i < 4 ? y : rise - z]; }).geom();
}
