// Classical orders: fluted columns, Attic bases, Ionic and Corinthian capitals
import * as THREE from 'three';
import { mergeGeoms, chamferBox, xf } from './builder.js';

export function grid(nu, nv, f, { closeU = false } = {}) { // f(u,v)->[x,y,z]
  const P = [], U = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...f(i / nu, j / nv)); U.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  if (closeU) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
  return g;
}
export function lathe(prof, seg = 48) { return new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg); }
export function smoothProfile(pts, n = 24) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal'); return c.getPoints(n).map(p => [p.x, p.y]); }

// fluted shaft: entasis + rounded flute ends; ionic=true leaves flat fillets between the flutes
export function shaft(r0, r1, h, { flutes = 24, ionic = true, seg = 8, plainTo = 0 } = {}) {
  const e0 = r0 * .20 / h, e1 = 1 - r0 * .22 / h, sc = [0, .010, .028, .055, .09, .13].map(q => q * r0 / h); // carve the flute ends as half circles
  const nu = flutes * seg, ys = [0, .4 * e0, .8 * e0, ...sc.map(q => e0 + q), .18, .28, .38, .5, .62, .74, .85, ...sc.map(q => e1 - q).reverse(), 1 - (1 - e1) * .6, 1 - (1 - e1) * .3, 1]; const P = [], U = [], I = []; const dep = ionic ? .105 : .062; const w = Math.PI * 2 / flutes;
  const rad = (t) => { const e = t < .33 ? 0 : (t - .33) / .67; return r0 + (r1 - r0) * (e * e * .55 + e * .45) + r0 * .01 * Math.sin(Math.PI * t); };
  ys.forEach((t) => { let R = rad(t); const y = t * h; const ap = t < e0 * .8 ? 1 + .05 * (1 - t / (e0 * .8)) ** 2 : t > e1 ? 1 + .045 * ((t - e1) / (1 - e1)) ** 2 : 1; R *= ap; const fd = Math.min(1, Math.max(0, (t - e0) * h / (r0 * .13))) * Math.min(1, Math.max(0, (e1 - t) * h / (r0 * .13))) * (y < plainTo ? .12 : 1); const k = ionic ? Math.sqrt(Math.max(0, 1 - (1 - fd) ** 2)) : 1;
    for (let i = 0; i <= nu; i++) { const a = i / nu * Math.PI * 2, f = (i % seg) / seg; let c; if (ionic) { const q = (f - .5) / .40; const kk = Math.max(k, 1e-3), qq = q / kk; c = Math.abs(qq) < 1 ? Math.sqrt(1 - qq * qq) : 0; } else { const q = (f - .5) / .5; c = 1 - q * q; } const r = R - dep * R * c * k; P.push(Math.cos(a) * r, y, Math.sin(a) * r); U.push(a * R, y); } });
  const nv = ys.length - 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z); n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } return g;
}

export function atticBase(r) { // height = r, including the square plinth
  const p = []; const arc = (cx, cy, rr, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } }; const H = Math.PI / 2;
  p.push([0, r * .32]); arc(r * 1.24, r * .47, r * .15, -H, H, 10); p.push([r * 1.22, r * .635]); for (let i = 0; i <= 8; i++) { const a = -H + Math.PI * i / 8; p.push([r * 1.18 - Math.cos(a) * r * .10, r * .74 + Math.sin(a) * r * .095]); } p.push([r * 1.16, r * .85]); arc(r * 1.09, r * .925, r * .075, -H, H, 8); p.push([r * 1.03, r * 1.0], [r * .9, r * 1.0]);
  return mergeGeoms([{ g: lathe(p, 56) }, { g: chamferBox(r * 2.78, r * .32, r * 2.78, .02), m: xf(0, r * .16, 0) }]);
}

function tube(path, rad, nr = 7, flat = 1) { // path: Vector3[], rad(t)
  const c = new THREE.CatmullRomCurve3(path), n = path.length * 2, fr = c.computeFrenetFrames(n, false), up = null; return grid(nr, n, (u, v) => { const i = Math.round(v * n), p = c.getPointAt(Math.min(v, 1)), a = -u * Math.PI * 2, r = rad(v), N = fr.normals[i], B = fr.binormals[i]; return [p.x + (N.x * Math.cos(a) + B.x * Math.sin(a) * flat) * r, p.y + (N.y * Math.cos(a) + B.y * Math.sin(a) * flat) * r, p.z + (N.z * Math.cos(a) + B.z * Math.sin(a) * flat) * r]; });
}

export function ionicCapital(r) { // origin: top of the shaft; height about 1.05r
  const L = []; const vr = r * .52, cx = r * 1.02, cy = r * .28;
  // echinus: egg-and-dart relief
  L.push({ g: grid(192, 9, (u, v) => { const a = u * Math.PI * 2, ph = (u * 24) % 1; const egg = Math.pow(Math.max(0, Math.sin(ph * Math.PI)), .6), sh = Math.sin(v * Math.PI * .5); const rr = r * (.88 + .30 * sh) + r * .05 * egg * Math.sin(v * Math.PI); return [Math.cos(a) * rr, r * (.10 + .34 * v), Math.sin(a) * rr]; }, { closeU: true }) });
  L.push({ g: lathe([[r * .86, 0], [r * .93, r * .02], [r * .95, r * .05], [r * .93, r * .08], [r * .86, r * .10]], 48) });
  for (const s of [-1, 1]) { const z = s * r * .93;
    for (const q of [-1, 1]) { const pts = []; for (let i = 0; i <= 54; i++) { const t = i / 54, a = Math.PI / 2 - q * t * Math.PI * 5.2, rr = vr * Math.exp(-t * 2.0) * (1 - t * .15); pts.push(new THREE.Vector3(q * cx + Math.cos(a) * rr * 1, cy + Math.sin(a) * rr, z + s * r * .05 * (1 + t * .8))); } L.push({ g: tube(pts, (t) => r * .055 * (1 - t * .62), 6) }); L.push({ g: new THREE.SphereGeometry(r * .075, 12, 8), m: xf(q * cx, cy, z + s * r * .08) }); const disk = new THREE.CylinderGeometry(vr * .98, vr * .98, r * .1, 40); disk.rotateX(Math.PI / 2); L.push({ g: disk, m: xf(q * cx, cy, z) }); }
    L.push({ g: chamferBox(cx * 2, r * .36, r * .10, .006), m: xf(0, cy + vr * .60, z) }); const b = []; for (let i = 0; i <= 12; i++) { const t = i / 12; b.push(new THREE.Vector3(-cx + 2 * cx * t, cy + vr - r * .30 - Math.sin(t * Math.PI) * r * .05, z + s * r * .05)); } L.push({ g: tube(b, () => r * .03, 6) }); }
  for (const q of [-1, 1]) { const g = lathe(smoothProfile([[vr * .94, -r * .93], [vr * .80, -r * .6], [vr * .62, -r * .2], [vr * .70, 0], [vr * .62, r * .2], [vr * .80, r * .6], [vr * .94, r * .93]], 22), 32); g.rotateX(Math.PI / 2); L.push({ g, m: xf(q * cx, cy, 0) }); }
  L.push({ g: chamferBox(r * 2.36, r * .10, r * 2.12, .012), m: xf(0, cy + vr + r * .14, 0) }, { g: chamferBox(r * 2.22, r * .10, r * 2.0, .02), m: xf(0, cy + vr + r * .05, 0) });
  const g = mergeGeoms(L); g.userData.h = cy + vr + r * .19; return g;
}

function acanthus(R, th0, y0, H, W, curl, bell) { // acanthus leaves around the bell
  return grid(14, 22, (u, v) => { const s = v, t = u * 2 - 1, s0 = .66, c = curl; let y, out; if (s < s0) { const k = s / s0; y = k * (H - c); out = .018 * R + .05 * R * Math.sin(k * 2.4) * .3; } else { const f = (s - s0) / (1 - s0) * 3.5; out = .018 * R + c * (1 - Math.cos(f)) * (1 - .12 * f / 3.5); y = (H - c) + c * Math.sin(f) * 1.0; }
    const lobe = .80 + .20 * Math.pow(Math.abs(Math.sin(s * Math.PI * 4.6 + .4)), .55), env = (.74 + .36 * Math.sin(Math.min(1, s * 1.12) * Math.PI * .8)) * (s > .86 ? Math.sqrt(Math.max(0, 1 - ((s - .86) / .16) ** 2)) : 1); const w = W * .5 * env * (Math.abs(t) > .55 ? 1 - (1 - lobe) * (Math.abs(t) - .55) / .45 : 1); const x = t * w;
    const at = Math.abs(t); const rib = .030 * R * Math.cos(at * Math.PI * 5 + s * 3.) * at * (1 - s * .4) + .045 * R * Math.exp(-at * at * 60); const cup = .15 * w * at * at; const rr = bell(y0 + y) + out + rib + cup; const a = th0 + x / Math.max(rr, R * .8); return [Math.cos(a) * rr, y0 + y, Math.sin(a) * rr]; });
}
export function corinthianCapital(r) { // origin: top of the shaft; height 2.35r (about 1.17 x the diameter)
  const H = r * 2.05, L = []; const bell = (y) => { const t = Math.min(1, Math.max(0, y / H)); return r * (.86 + .02 * t + .24 * Math.pow(t, 3.2)); };
  L.push({ g: lathe([[r * .86, -r * .02], [r * .97, 0], [r * .99, r * .045], [r * .95, r * .09], [r * .86, r * .1]], 48) }); L.push({ g: lathe(Array.from({ length: 15 }, (_, i) => [bell(H * i / 14), H * i / 14]).concat([[r * 1.13, H * 1.01], [r * .4, H * 1.01]]), 48) });
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; L.push({ g: acanthus(r, a, r * .06, H * .40, r * .74, r * .13, bell) }); L.push({ g: acanthus(r, a + Math.PI / 8, r * .06, H * .68, r * .70, r * .15, bell) }); }
  // corner volutes (4x2), inner helices (4x2) and stalks (caules)
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; for (const s of [-1, 1]) { const pts = []; for (let k = 0; k <= 34; k++) { const t = k / 34; let rr, y, off; if (t < .42) { const q = t / .42; rr = r * (.93 + .42 * q * q); y = H * (.50 + .40 * Math.sin(q * 1.45)); off = s * .30 * (1 - q) ** 1.2 + s * .035; } else { const q = (t - .42) / .58, f = q * Math.PI * 3.1, sr = r * .20 * Math.exp(-q * 1.55); const c0 = r * 1.36, y0 = H * .90 - r * .20; rr = c0 + Math.sin(f) * sr; y = y0 + Math.cos(f) * sr; off = s * .035 * (1 - q * .4); } const b = a + off; pts.push(new THREE.Vector3(Math.cos(b) * rr, y, Math.sin(b) * rr)); } L.push({ g: tube(pts, (t) => r * (.034 + .03 * Math.sin(Math.min(1, t * 2.4) * Math.PI * .5) * (1 - t * .75)), 6) });
      const m = i * Math.PI / 2, p2 = []; for (let k = 0; k <= 26; k++) { const t = k / 26; let an, y; if (t < .45) { const q = t / .45; an = m + s * (.40 - .20 * q); y = H * (.50 + .30 * Math.sin(q * 1.4)); } else { const q = (t - .45) / .55, f = q * Math.PI * 2.7, sr = Math.exp(-q * 1.5); an = m + s * (.20 - .105 * Math.sin(f) * sr); y = H * .80 - r * .11 + Math.cos(f) * sr * r * .11; } const rr = bell(y) + r * .06; p2.push(new THREE.Vector3(Math.cos(an) * rr, y, Math.sin(an) * rr)); } L.push({ g: tube(p2, (t) => r * (.034 * (1 - t * .5)), 6) }); }
    const m = i * Math.PI / 2; const fl = new THREE.SphereGeometry(r * .13, 14, 10); L.push({ g: fl, m: xf(Math.cos(m) * r * 1.16, H + r * .14, Math.sin(m) * r * 1.16, 0, 1, 1, 1) }); }
  const ab = (o) => { const s = new THREE.Shape(), C = r * 1.62 * o, D = r * 1.06 * o, k = r * .10; const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; const cs = Math.SQRT1_2 * C; c.forEach(([x, y], i) => { const [nx, ny] = c[(i + 1) % 4]; const p = [x * cs - (x * k) * (i % 2 ? 0 : 1), y * cs - (y * k) * (i % 2 ? 1 : 0)], q = [x * cs - (x * k) * (i % 2 ? 1 : 0), y * cs - (y * k) * (i % 2 ? 0 : 1)]; if (!i) s.moveTo(p[0], p[1]); else s.lineTo(p[0], p[1]); s.lineTo(q[0], q[1]); const e = [nx * cs - (nx * k) * ((i + 1) % 2 ? 0 : 1), ny * cs - (ny * k) * ((i + 1) % 2 ? 1 : 0)]; const mx = (x + nx) / 2, my = (y + ny) / 2; s.quadraticCurveTo(mx * (2 * D - cs), my * (2 * D - cs), e[0], e[1]); }); return s; };
  const mkA = (o, h, y) => { const g = new THREE.ExtrudeGeometry(ab(o), { depth: h, bevelEnabled: true, bevelThickness: r * .02, bevelSize: r * .02, bevelSegments: 2, curveSegments: 14 }); g.rotateX(-Math.PI / 2); L.push({ g, m: xf(0, y, 0) }); }; mkA(.93, r * .10, H + r * .02); mkA(1.0, r * .10, H + r * .16);
  const g = mergeGeoms(L); g.userData.h = H + r * .28; return g;
}

// entablature profile (projection, height); s = total height
export function entablature(s, d = 0) { const p = [[-.02, 0], [0, 0], [0, .105], [.018, .105], [.018, .215], [.036, .215], [.036, .325], [.05, .335], [.075, .36], [.075, .38], [.02, .38], [.02, .625], [.035, .635], [.065, .665], [.065, .69], [.05, .69], [.05, .775], [.10, .79], [.30, .80], [.30, .885], [.315, .89], [.33, .90], [.345, .93], [.385, .965], [.39, 1], [-.02, 1]]; return p.map(([a, b]) => [a * s + d, b * s]); }
