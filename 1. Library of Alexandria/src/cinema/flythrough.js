// 60 s fly-through: quay tracking shot (harbour, Pharos) -> cut -> plaza -> propylon -> courtyard -> great reading hall -> stacks -> scribes' desks
import * as THREE from 'three';

export const DURATION = 60, FPS = 24, CUTS = [12, 27, 36, 45]; // times at which the shot changes
// t (s), position, look-at point, field of view, lens radius (m), focus distance (0 = look-at point)
const K = [
  [0, [-58.6, 2.36, -59.5], [-86, 4.2, -112], 37, .0012], [6, [-64.4, 2.30, -60.0], [-92.5, 4.2, -126], 35, .0012], [12, [-70.8, 2.24, -60.5], [-99.5, 4.4, -140], 33, .0012],
  [12, [-84.0, 2.45, -8.2], [-43, 6.7, 1.4], 33, .0012], [19.5, [-69.4, 2.24, -3.6], [-38, 6.3, .2], 38, .0016], [27, [-56.0, 2.04, .3], [-32, 5.7, -.2], 44, .002],
  [27, [-46.6, 1.80, 2.5], [-27, 4.9, -1.2], 45, .002], [31.5, [-40.9, 2.42, 1.5], [-22, 4.6, -.5], 47, .002], [36, [-34.6, 2.93, .5], [-10, 4.3, -.3], 48, .002],
  [36, [-15.8, 2.72, -3.35], [13, 5.3, -1.2], 47, .002], [40.5, [-10.6, 2.72, -3.75], [16, 5.3, -.8], 49, .002], [45, [-4.9, 2.70, -4.0], [19, 5.3, -.3], 50, .002],
  [45, [17.6, 3.75, .15], [40, 5.5, -.2], 53, .002], [49.4, [22.2, 3.75, -.1], [44, 5.3, -1.2], 54, .002],
  [52.4, [25.9, 3.74, -.45], [36.5, 4.5, -7.2], 50, .003], [55.0, [28.9, 3.68, -1.0], [33.4, 3.8, -9.0], 45, .004], [57.5, [31.0, 3.52, -1.35], [34.4, 3.0, -4.0], 41, .005], [60, [32.55, 3.27, -1.98], [33.66, 2.80, -2.72], 37, .007],
];
const herm = (a, b, ma, mb, h, u) => { const u2 = u * u, u3 = u2 * u; return a * (2 * u3 - 3 * u2 + 1) + ma * h * (u3 - 2 * u2 + u) + b * (-2 * u3 + 3 * u2) + mb * h * (u3 - u2); };
const get = [(k) => k[1][0], (k) => k[1][1], (k) => k[1][2], (k) => k[2][0], (k) => k[2][1], (k) => k[2][2], (k) => k[3], (k) => k[4]];
// do not blend velocity across a cut
const slopes = get.map((g) => K.map((k, i) => { const p = i > 0 && K[i - 1][0] < k[0] ? i - 1 : i, q = i < K.length - 1 && K[i + 1][0] > k[0] ? i + 1 : i; return i === K.length - 1 ? 0 : (g(K[q]) - g(K[p])) / (K[q][0] - K[p][0]); }));
export function sample(t, o = {}) {
  t = Math.max(0, Math.min(DURATION, t)); let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h; const v = get.map((g, q) => herm(g(K[i]), g(K[i + 1]), slopes[q][i], slopes[q][i + 1], h, u));
  // handheld sway grows slightly as the move passes from crane to steadicam
  const hand = .25 + .75 * Math.min(1, Math.max(0, (t - 10) / 10)); const n = (a, b) => Math.sin(t * a + b) * .5 + Math.sin(t * a * 1.93 + b * 1.7) * .3 + Math.sin(t * a * 3.7 + b * 2.9) * .12; o.pos = (o.pos || new THREE.Vector3()).set(v[0] + n(1.1, 1) * .018 * hand, v[1] + (n(1.7, 2) * .014 + Math.sin(t * 9.6) * .003) * hand, v[2] + n(.9, 4) * .018 * hand); const d = Math.hypot(v[3] - v[0], v[4] - v[1], v[5] - v[2]); o.look = (o.look || new THREE.Vector3()).set(v[3] + n(1.3, 6) * .0026 * d * hand, v[4] + n(1.6, 8) * .0024 * d * hand, v[5] + n(1.2, 9) * .0026 * d * hand); o.fov = v[6]; o.ap = Math.max(0, v[7]); o.focus = d; o.roll = n(.8, 3) * .0022 * hand; return o;
}
const _s = {}, _u = new THREE.Vector3(), _r = new THREE.Vector3(), _d = new THREE.Vector3(), _F = new THREE.Vector3();
export function applyCamera(cam, t, lens = null) { const s = sample(t, _s); _d.copy(s.look).sub(s.pos).normalize(); _r.crossVectors(_d, _u.set(0, 1, 0)).normalize(); _u.crossVectors(_r, _d); cam.position.copy(s.pos); _F.copy(s.pos).addScaledVector(_d, s.focus); if (lens) cam.position.addScaledVector(_r, lens[0] * s.ap).addScaledVector(_u, lens[1] * s.ap); cam.up.set(0, 1, 0); cam.lookAt(_F); cam.rotateZ(s.roll); if (Math.abs(cam.fov - s.fov) > 1e-3) { cam.fov = s.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); return s; }
// Exposure: run low-resolution metering renders every 1.5 s of each shot to build the curve; smooth only within a shot
let curve = null; const STEP = 1.5, SHOTS = [0, ...CUTS, DURATION].slice(0, -1).map((a, i) => [a, [...CUTS, DURATION][i]]);
export function setCurve(c) { curve = c; }
export function meterCurve(eng, world, time) {
  const c = eng.camera; eng.resize(320, 180);
  return curve = SHOTS.map(([a, b]) => {
    const n = Math.ceil((b - a) / STEP), raw = [];
    for (let k = 0; k <= n; k++) { const t = Math.min(b - .02, a + (b - a) * k / n); applyCamera(c, t); time.value = t; world.update(t, c.position); const base = eng.exposureAt(c.position); eng.pipe.ev = base; eng.pipe.renderAccum(eng.sun, 1); raw.push(eng.adjust(base, eng.pipe.meter())); }
    return raw.map((_, i) => { let s = 0, w = 0; for (let j = -2; j <= 2; j++) { const q = raw[i + j]; if (q === undefined) continue; const k = Math.exp(-j * j * 1.1); s += q * k; w += k; } return s / w; });
  });
}
export function exposure(eng, t) { const x = Math.max(0, Math.min(DURATION - 1e-3, t)), s = SHOTS.findIndex(([a, b]) => x >= a && x < b), [a, b] = SHOTS[s], v = curve[s], u = (x - a) / (b - a) * (v.length - 1), i = Math.min(v.length - 2, Math.floor(u)); return v[i] + (v[i + 1] - v[i]) * (u - i); }
