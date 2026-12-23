// Geometry collector: merges by material and zone, and groups repeated parts into InstancedMesh.
// The same calls register colliders (solids), so walking collision and GI voxelisation share the same dimensions.
import * as THREE from 'three';
import { depthMaterial } from './materials.js';
import { Batches } from './batch.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function xf(x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) { return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)); }

// box with slightly chamfered edges; the chamfers interpolate neighbouring normals and read as rounded edges catching light
export function chamferBox(w, h, d, b = .012) {
  b = Math.min(b, w * .3, h * .3, d * .3); const X = w / 2, Y = h / 2, Z = d / 2, P = [], N = [], U = [], I = [], id = {};
  const dims = [w, h, d], long = dims.indexOf(Math.max(...dims));
  const uvOf = (p, ax) => { const o = [0, 1, 2].filter(i => i !== ax); const a = o.includes(long) ? long : o[0], c = o.find(i => i !== a); return [p[a], p[c] + ax * .37]; };
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, sg = [0, 0, 0]; sg[ax] = s; sg[a1] = u; sg[a2] = v; const H = [X, Y, Z]; const p = [0, 1, 2].map(i => sg[i] * (H[i] - (i === ax ? 0 : b))); id[ax + ':' + sg.join()] = P.length / 3; P.push(...p); const n = [0, 0, 0]; n[ax] = s; N.push(...n); U.push(...uvOf(p, ax)); }
  const V = (ax, sg) => id[ax + ':' + sg.join()]; const tri = (a, b2, c) => { // fix winding so faces point outwards
    const g = (i) => new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); const A = g(a), B = g(b2), C = g(c); const n = B.clone().sub(A).cross(C.clone().sub(A)); if (n.dot(A.add(B).add(C)) < 0) I.push(a, c, b2); else I.push(a, b2, c); };
  for (let ax = 0; ax < 3; ax++) { const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3; for (const s of [-1, 1]) { const q = (u, v) => { const g = [0, 0, 0]; g[ax] = s; g[a1] = u; g[a2] = v; return V(ax, g); }; tri(q(-1, -1), q(1, -1), q(1, 1)); tri(q(-1, -1), q(1, 1), q(-1, 1)); }
    for (const u of [-1, 1]) for (const v of [-1, 1]) { const g = (w0) => { const k = [0, 0, 0]; k[ax] = w0; k[a1] = u; k[a2] = v; return k; }; const A = V(a1, g(-1)), B = V(a1, g(1)), C = V(a2, g(1)), D = V(a2, g(-1)); tri(A, B, C); tri(A, C, D); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(V(0, [x, y, z]), V(1, [x, y, z]), V(2, [x, y, z]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}

export function mergeGeoms(list) { // [{g, m}] -> one indexed geometry
  let nv = 0, ni = 0; for (const { g } of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, k = 0; const nm = new THREE.Matrix3();
  for (const { g, m } of list) { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = p.count; if (m) nm.getNormalMatrix(m); const E = m?.elements, F = nm.elements;
    for (let i = 0; i < c; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = n.getX(i), b = n.getY(i), d = n.getZ(i), o = (v + i) * 3; if (m) { P[o] = E[0] * x + E[4] * y + E[8] * z + E[12]; P[o + 1] = E[1] * x + E[5] * y + E[9] * z + E[13]; P[o + 2] = E[2] * x + E[6] * y + E[10] * z + E[14]; let q = F[0] * a + F[3] * b + F[6] * d, r = F[1] * a + F[4] * b + F[7] * d, s = F[2] * a + F[5] * b + F[8] * d; const l = 1 / (Math.hypot(q, r, s) || 1); N[o] = q * l; N[o + 1] = r * l; N[o + 2] = s * l; } else { P[o] = x; P[o + 1] = y; P[o + 2] = z; N[o] = a; N[o + 1] = b; N[o + 2] = d; } if (u) { U[(v + i) * 2] = u.getX(i); U[(v + i) * 2 + 1] = u.getY(i); } }
    const flip = m && m.determinant() < 0; if (g.index) { const x = g.index.array; if (flip) for (let i = 0; i < x.length; i += 3) { I[k++] = x[i] + v; I[k++] = x[i + 2] + v; I[k++] = x[i + 1] + v; } else for (let i = 0; i < x.length; i++) I[k++] = x[i] + v; } else for (let i = 0; i < c; i++) I[k++] = v + i; v += c; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}

// extrude a profile ([outward, height]) along an xz path with mitred corners
export function moldGeom(prof, path, y, { closed = false, flip = false } = {}) {
    const P = [], N = [], U = [], I = []; const n = path.length, seg = closed ? n : n - 1, sg = flip ? -1 : 1; const dir = (i) => { const a = path[i % n], b = path[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; }; const nor = (d) => [d[1] * sg, -d[0] * sg];
    const mit = (i) => { const has0 = closed || i > 0, has1 = closed || i < n - 1; const a = nor(dir((i - 1 + n) % n)), b = nor(dir(i % n)); if (!has0) return b; if (!has1) return a; const k = 1 / (1 + a[0] * b[0] + a[1] * b[1]); return [(a[0] + b[0]) * k, (a[1] + b[1]) * k]; };
    for (let s = 0; s < seg; s++) { const a = path[s], b = path[(s + 1) % n], ma = mit(s), mb = mit((s + 1) % n), d = dir(s), nn = nor(d); let acc = 0;
      for (let j = 0; j < prof.length - 1; j++) { const [o0, h0] = prof[j], [o1, h1] = prof[j + 1]; const l = Math.hypot(o1 - o0, h1 - h0); if (l < 1e-6) continue; const nx = (h1 - h0) / l, ny = -(o1 - o0) / l; const v = P.length / 3; for (const [pt, mt, u] of [[a, ma, 0], [b, mb, d[2]]]) { P.push(pt[0] + mt[0] * o0, y + h0, pt[1] + mt[1] * o0, pt[0] + mt[0] * o1, y + h1, pt[1] + mt[1] * o1); for (let q = 0; q < 2; q++) N.push(nn[0] * nx, ny, nn[1] * nx); U.push(u, acc, u, acc + l); } acc += l;
        const A = new THREE.Vector3(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]), B = new THREE.Vector3(P[v * 3 + 3], P[v * 3 + 4], P[v * 3 + 5]), C = new THREE.Vector3(P[v * 3 + 6], P[v * 3 + 7], P[v * 3 + 8]); const f = B.sub(A).cross(C.sub(A)); const ok = f.x * nn[0] * nx + f.y * ny + f.z * nn[1] * nx > 0; if (ok) I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); else I.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}

export class Builder {
  constructor(scene, mats) { this.scene = scene; this.M = mats; this.b = new Map(); this.ins = new Map(); this.solids = []; this.meshes = []; this.zone = 'x'; this.opt = {}; this.batches = new Batches(scene); this.pre = new THREE.Scene(); this.pre.matrixAutoUpdate = this.pre.matrixWorldAutoUpdate = false; }
  // opt.lod = [from, to]: distance range in which a part is drawn, so plants near the camera get every leaf and distant ones a lighter model
  add(mat, g, m = null) { if (g?.geom) g = g.geom(); if (!g?.attributes) throw new Error('No geometry for ' + mat + ' in ' + this.zone); const k = this.zone + '|' + mat; if (!this.b.has(k)) this.b.set(k, { mat, list: [], opt: { ...this.opt } }); this.b.get(k).list.push({ g, m }); return this; }
  box(mat, x0, y0, z0, x1, y1, z1, bev = .012) { return this.add(mat, chamferBox(x1 - x0, y1 - y0, z1 - z0, bev), xf((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); }
  boxT(mat, w, h, d, m, bev = .008) { return this.add(mat, chamferBox(w, h, d, bev), m); }
  solid(x0, y0, z0, x1, y1, z1, albedo, o = {}) { this.solids.push({ x0, y0, z0, x1, y1, z1, albedo, ...o }); return this; }
  cyl(x, z, r, y0, y1, albedo, o = {}) { this.solids.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0, y1, r, cx: x, cz: z, albedo, ...o }); return this; }
  wall(mat, x0, y0, z0, x1, y1, z1, albedo, bev) { this.box(mat, x0, y0, z0, x1, y1, z1, bev); return this.solid(x0, y0, z0, x1, y1, z1, albedo); }
  inst(key, g, mat, m, color) { const k = this.zone + '|' + key; if (!this.ins.has(k)) this.ins.set(k, { g, mat, list: [], cols: [], opt: { ...this.opt } }); const e = this.ins.get(k); e.list.push(m); if (color) e.cols.push(color); return this; }
  oneSided(m) { const d = m.userData.depthMat, s = m.material.side; if (d.side === s) return d; const k = d.uuid + s, C = this.dm ||= new Map(); if (!C.has(k)) { const c = d.clone(); c.onBeforeCompile = d.onBeforeCompile; c.customProgramCacheKey = d.customProgramCacheKey; c.side = s; C.set(k, c); } return C.get(k); }
  molding(mat, prof, path, y, o) { return this.add(mat, moldGeom(prof, path, y, o)); }
  register(mesh, opt = {}) { mesh.userData.depthMat = opt.depthMat || depthMaterial(mesh.material); Object.assign(mesh.userData, opt); this.meshes.push(mesh); this.scene.add(mesh); return mesh; }
  build() {
    for (const { mat, list, opt } of this.b.values()) { const m = new THREE.Mesh(mergeGeoms(list), typeof mat === 'string' ? this.M[mat] : mat); if (!m.material) throw new Error('Missing material: ' + mat); m.matrixAutoUpdate = false; this.register(m, opt);
      // walls and floors go into the depth buffer first and are shaded last, so nothing hidden behind them, and no wall behind leaves, is shaded in vain
      if (!opt.noShadow && !m.material.userData.wind) { const q = new THREE.Mesh(m.geometry, this.oneSided(m)); /* same sides as the picture itself */ q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; this.pre.add(q); m.renderOrder = 200; } }
    // copies of the same part from all zones go into one batch
    const kinds = new Map(); for (const [k, { g, mat, list, cols, opt }] of this.ins) { const m = typeof mat === 'string' ? this.M[mat] : mat; if (!m) throw new Error('Missing material: ' + k); const id = [g.id, m.id, opt.lod, opt.shadowMin, opt.shadowMax, !!opt.noShadow, !!cols.length].join('|'), e = kinds.get(id); if (e) { for (const x of list) e.list.push(x); for (const x of cols) e.cols.push(x); } else kinds.set(id, { g, m, list: [...list], cols: [...cols], opt }); }
    for (const { g, m, list, cols, opt } of kinds.values()) this.batches.add(g, m, depthMaterial(m), list, cols, opt);
    this.b.clear(); this.ins.clear(); return this;
  }
}
