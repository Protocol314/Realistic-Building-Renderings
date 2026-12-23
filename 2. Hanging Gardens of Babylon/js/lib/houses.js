// Houses of the city: mudbrick, flat-roofed, with reed awnings, jars and ovens on the roofs
import * as THREE from 'three';
import { rng } from './config.js';
import { xf, chamferBox, mergeGeoms } from './builder.js';
import { grid, lathe, smoothProfile } from './shapes.js';

// hand-plastered wall: a unit box with slightly bowed faces and worn, rounded corners
function mudBox(seed, seg = 9) {
  const R = rng(seed), ph = Array.from({ length: 12 }, () => R() * 6.28); const w = (a, b, k) => Math.sin(a * 5.1 + ph[k]) * Math.sin(b * 4.3 + ph[k + 1]) * .6 + Math.sin(a * 11.7 + b * 8.1 + ph[k + 2]) * .4; const L = [];
  for (let f = 0; f < 6; f++) { const ax = f >> 1, s = f & 1 ? 1 : -1; L.push({ g: grid(seg, seg, (u, v) => { if (s < 0) u = 1 - u; const p = [0, 0, 0], a1 = (ax + 1) % 3, a2 = (ax + 2) % 3; p[ax] = s * .5; p[a1] = v - .5; p[a2] = u - .5; const e = (q) => Math.max(0, Math.abs(q) - .44) / .06; const c = Math.max(e(p[a1]), e(p[a2])); p[ax] -= s * .006 * c * c; for (const i of [0, 2]) p[i] += .006 * w(p[1] + i, p[(i + 2) % 3], i * 3); if (p[1] > .3) p[1] += .012 * w(p[0], p[2], 8); return p; }) }); }
  const g = mergeGeoms(L), P = g.attributes.position, ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]]; const A = new THREE.Vector3().fromBufferAttribute(P, a), B = new THREE.Vector3().fromBufferAttribute(P, b), C = new THREE.Vector3().fromBufferAttribute(P, c); const q = B.clone().sub(A).cross(C.clone().sub(A)); if (q.dot(A.add(B).add(C)) < 0) { ix[i + 1] = c; ix[i + 2] = b; } } g.computeVertexNormals(); return g;
}
const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

// landY(x, z): ground height; plan: list of [x0, x1, z0, z1, step x, step z, density]; eye: where the detail is spent
export function buildHouses(b, landY, plan, eye) {
  const R = rng(99); b.zone = 'city'; const boxes = [mudBox(1), mudBox(2), mudBox(3)], far = mudBox(4, 3), unit = new THREE.BoxGeometry(1, 1, 1), plank = chamferBox(1, 1, 1, .02);
  const pot = lathe(smoothProfile([[.05, 0], [.17, .08], [.24, .26], [.20, .44], [.12, .52], [.15, .56], [.12, .57], [0, .5]], 18), 14), oven = lathe(smoothProfile([[.62, 0], [.60, .3], [.42, .62], [.18, .74], [.16, .70], [0, .6]], 14), 16);
  const pole = new THREE.CylinderGeometry(.05, .06, 1, 6);
  const mat = grid(8, 8, (u, v) => [u - .5, -.06 * Math.sin(u * 3.1) * Math.sin(v * 3.1) + .015 * Math.sin(u * 23), v - .5]);
  const tone = () => { const k = R(), q = .84 + R() * .30; if (k < .22) return lin(1.16 * q, 1.18 * q, 1.20 * q); if (k < .60) return lin(q, .95 * q, .86 * q); if (k < .85) return lin(.74 * q, .64 * q, .53 * q); return lin(.88 * q, .72 * q, .58 * q); };

  function house(x, z, lv) { // lv 2: near (down to rooftop belongings), 1: middle distance, 0: far. Far houses within the pigeon's range get the middle detail too, from their own random stream so the rest of the town keeps its layout
    const trim = lv || (Math.abs(x) < 340 && Math.abs(z) < 360), Q = lv ? R : rng(Math.round(x * 31 + z * 977) & 0xffff);
    b.zone = 'city' + (x < -112 ? 'w' : 'e') + (z > 0 ? 's' : 'n') + (Math.abs(z) > 300 ? 'f' : ''); b.opt = { shadowMin: 1 }; const ry = (lv ? 0 : .28 * Math.sin(Math.floor(x / 95) * 2.1 + Math.floor(z / 90) * 1.3)) + (R() - .5) * (lv ? .10 : .07), c = tone(), y0 = lv ? -.4 : -1.6, gy = lv ? 0 : Math.max(0, landY(x, z)), cs = Math.cos(ry), sn = Math.sin(ry); const put = (key, g, m, px, py, pz, sx, sy, sz, col, r = 0, rx = 0, rz = 0) => b.inst(key, g, m, xf(x + px * cs + pz * sn, py + gy, z - px * sn + pz * cs, ry + r, sx, sy, sz, rx, rz), col);
    const wall = (px, py, pz, sx, sy, sz, col = c) => { const i = Math.floor(R() * 3); if (lv < 2 || Math.min(sx, sz) < .5) put('mudf', far, 'house', px, py, pz, sx, sy, sz, col); else put('mud' + i, boxes[i], 'house', px, py, pz, sx, sy, sz, col); };
    const w = 7 + R() * 7, d = 6.5 + R() * 6.5, h1 = 3.0 + R() * .7; wall(0, (h1 + y0) / 2, 0, w, h1 - y0, d); const tops = [[0, 0, w, d, h1]];
    if (R() < .72) { const w2 = w * (.45 + R() * .5), d2 = d * (.55 + R() * .45), px = (R() - .5) * (w - w2), pz = (R() - .5) * (d - d2), h2 = 2.7 + R() * .6; wall(px, h1 + h2 / 2, pz, w2, h2, d2, R() < .7 ? c : tone()); tops.push([px, pz, w2, d2, h1 + h2]); if (R() < .28) { const w3 = 2.6 + R() * 1.6; wall(px, h1 + h2 + 1.1, pz, w3, 2.2, w3 * .9); tops.push([px, pz, w3, w3 * .9, h1 + h2 + 2.2]); } }
    if (R() < .45) { const aw = 3 + R() * 2.5, ad = d * (.5 + R() * .4), ah = 2.2 + R() * .6; wall(w / 2 + aw / 2 - .1, (ah + y0) / 2, (R() - .5) * (d - ad), aw, ah - y0, ad, R() < .5 ? c : tone()); }
    tops.forEach(([px, pz, tw, td, th], i) => {
      if (!trim) return; const t = .26; for (const [ax, L, off] of [[0, tw, td / 2 - t / 2], [1, td, tw / 2 - t / 2]]) for (const q of [-1, 1]) { const ph = .35 + Q() * .65; ax ? wall(px + q * off, th + ph / 2 - .05, pz, t, ph, L) : wall(px, th + ph / 2 - .05, pz + q * off, L, ph, t); }
      if (lv > 1) { // rooftop belongings: jars, reed awnings, ovens, firewood
        const n = Math.floor(R() * 5); for (let k = 0; k < n; k++) put('cpot', pot, 'pot', px + (R() - .5) * (tw - 1.4), th - .02, pz + (R() - .5) * (td - 1.4), .7 + R() * .7, .7 + R() * .8, .7 + R() * .7, null, R() * 6);
        if (R() < .42 && tw > 3.4 && td > 3.4) { const sw = 1.8 + R() * 1.4, sd = 1.8 + R() * 1.2, ax = px + (R() - .5) * (tw - sw - .8), az = pz + (R() - .5) * (td - sd - .8), H = 1.9; for (const p of [-1, 1]) for (const q of [-1, 1]) put('cpole', pole, 'trunk', ax + p * sw / 2, th + H / 2, az + q * sd / 2, 1, H + (R() - .5) * .2, 1); put('cmat', mat, 'reed', ax, th + H + .04, az, sw + .5, 1, sd + .5, lin(.7 + R() * .4, .66 + R() * .36, .55 + R() * .3), 0, (R() - .5) * .08, (R() - .5) * .08); }
        if (R() < .25) put('coven', oven, 'house', px + tw * .28, th - .02, pz - td * .25, 1, 1, 1, lin(.6, .5, .4)); if (R() < .3) for (let k = 0; k < 7; k++) put('cpole', pole, 'trunk', px - tw * .3 + k * .07, th + .12 + (k % 2) * .08, pz + td * .1, .9, 1.7, .9, null, 0, Math.PI / 2, R() * .06); } });
    if (!trim) { b.opt = {}; return; } const st = [[0, 0, w, d, h1, 0], ...tops.slice(1, 2).map(t => [...t, h1])]; st.forEach(([px, pz, sw, sd, top, bot], f) => { for (const [ax, L, off] of [[0, sw, sd / 2], [1, sd, sw / 2]]) for (const s of [-1, 1]) {
      for (let q = -L / 2 + 1.1 + Q(); q < L / 2 - .8; q += 2.0 + Q() * 2.2) { if (Q() < .34) continue; const door = !f && Q() < .24, ww = door ? .95 : .42 + Q() * .42, wh = door ? 2.0 : .55 + Q() * .5, yy = door ? 1.0 : bot + 1.55 + Q() * .35; const at = (key, g, m, y, o, sx, sy, sz, col, rx = 0, rz = 0) => ax ? put(key, g, m, px + s * (off + o), y, pz + q, sz, sy, sx, col, 0, 0, -s * rx) : put(key, g, m, px + q, y, pz + s * (off + o), sx, sy, sz, col, 0, s * rx, 0);
        at('cdark', unit, 'dark', yy, .035, ww, wh, .05); at('clint', plank, 'wood', yy + wh / 2 + .06, .05, ww + .34, .11, .16); if (door) at('cdoor', plank, 'wood', yy, .06, ww * .92, wh, .05); else if (Q() < .5) at('cshut', plank, 'wood', yy, .075, ww * .5, wh, .035); if (!door && Q() < .6) at('csill', plank, 'house', yy - wh / 2 - .04, .06, ww + .16, .07, .16, c);
        if (lv > 1 && Q() < .22) at('cmat', mat, 'reed', yy + wh / 2 + .42, .62, ww + 1.1, 1, 1.35, lin(.75 + Q() * .4, .66 + Q() * .4, .52 + Q() * .3), .30); }
      if (lv > 1 && Q() < .55) for (let q = -L / 2 + .5; q < L / 2 - .3; q += .62) { const y = top - .32; ax ? put('cviga', pole, 'trunk', px + s * (off + .10), y, pz + q, 1, .42, 1, null, 0, 0, Math.PI / 2) : put('cviga', pole, 'trunk', px + q, y, pz + s * (off + .10), 1, .42, 1, null, 0, Math.PI / 2); } } });
    let low = 0; tops.forEach(([px, pz, tw, td, th], i) => { const X = x + px * cs + pz * sn, Z = z - px * sn + pz * cs; b.solid(X - tw / 2, i ? low - .1 : 0, Z - td / 2, X + tw / 2, th + gy, Z + td / 2, null, { noGi: true }); low = th + gy; });
    b.opt = {};
  }
  const near = (x, z) => { const d = Math.hypot(x - eye[0], z - eye[1]); return d < 130 ? 2 : d < 260 ? 1 : 0; };
  for (const [x0, x1, z0, z1, sx, sz, p] of plan) for (let x = x0; x < x1; x += sx) for (let z = z0; z < z1; z += sz) { if (R() > p) continue; const far = Math.hypot(x - eye[0], z - eye[1]) > 260, qx = Math.round((x - x0) / sx), qz = Math.round((z - z0) / sz), X = far ? x - (qx % 4 - 1.5) * sx * .26 + (R() - .5) * 2.4 : x + (R() - .5) * 5, Z = far ? z - (qz % 3 - 1) * sz * .24 + (R() - .5) * 2.4 : z + (R() - .5) * 5; if (landY(X, Z) < -1.2) continue; house(X, Z, near(X, Z)); }
  b.opt = {};
}
