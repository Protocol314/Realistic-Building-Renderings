// Repeated parts (bricks, leaves, jars, houses): every kind is one InstancedMesh per pass however many copies there are, so a frame needs a few
// hundred draw calls instead of thousands. Before each pass the copies in view and at the right distance are picked cell by cell, and a buffer
// is only uploaded when that choice has changed.
import * as THREE from 'three';

const FINE = 260; // parts with more triangles than this are culled one by one at the edge of the view, simpler ones with their whole cell
const _pl = new Float32Array(24), _m = new THREE.Matrix4(), _fr = new THREE.Frustum();
export const CAMERA = 0; // pass 0 is the camera, 1 to 4 are the shadow cascades

class Batch {
  constructor(g, mat, depth, list, cols, opt) {
    const n = list.length, cell = opt.lod || n > 400 ? 8 : 20, key = (m) => Math.floor(m.elements[12] / cell) * 4096 + Math.floor(m.elements[14] / cell), order = list.map((m, i) => [key(m), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (!g.boundingSphere) g.computeBoundingSphere(); const bs = g.boundingSphere, pad = g.attributes.aSway ? .35 : .02, v = new THREE.Vector3();
    Object.assign(this, { g, mat, depth, n, lod: opt.lod || null, min: opt.shadowMin ?? 0, max: opt.shadowMax ?? 3, cast: !opt.noShadow, fine: (g.index ? g.index.count : g.attributes.position.count) / 3 > FINE, pass: [], stamp: -1 });
    this.M = new Float32Array(n * 16); this.S = new Float32Array(n * 4); this.C = cols.length ? new Float32Array(n * 3) : null; const cells = [];
    order.forEach(([k, i], j) => {
      const m = list[i], e = m.elements; this.M.set(e, j * 16); if (this.C) cols[i].toArray(this.C, j * 3); v.copy(bs.center).applyMatrix4(m); this.S.set([v.x, v.y, v.z, bs.radius * m.getMaxScaleOnAxis() + pad], j * 4);
      const c = cells[cells.length - 1]; if (c && c.k === k) c.b = j + 1; else cells.push({ k, a: j, b: j + 1 });
    });
    // per cell: first and last copy, sphere round all copies, sphere round their origins (for the distance)
    this.nc = cells.length; this.A = new Int32Array(cells.length * 2); this.B = new Float32Array(cells.length * 8);
    const ball = (at, a, b, st, o) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let j = a; j < b; j++) for (let q = 0; q < 3; q++) { const x = at[j * st + o + q]; lo[q] = Math.min(lo[q], x); hi[q] = Math.max(hi[q], x); } const c = lo.map((x, q) => (x + hi[q]) / 2); let r = 0; for (let j = a; j < b; j++) r = Math.max(r, Math.hypot(at[j * st + o] - c[0], at[j * st + o + 1] - c[1], at[j * st + o + 2] - c[2]) + (st === 4 ? at[j * 4 + 3] : 0)); return [...c, r]; };
    cells.forEach((c, i) => { this.A.set([c.a, c.b], i * 2); this.B.set([...ball(this.S, c.a, c.b, 4, 0), ...ball(this.M, c.a, c.b, 16, 12)], i * 8); });
    this.W = ball(this.S, 0, n, 4, 0); this.L = new Uint8Array(cells.length).fill(1); this.act = Int32Array.from(cells, (_, i) => i); this.na = cells.length; /* the cells that show anything at the present distance */ this.on = this.lod ? new Uint8Array(n) : null; // cell: 0 hidden, 1 shown, 2 copy by copy
  }
  // which copies are at a distance where this model is used
  range(eye, k, stamp) {
    if (!this.lod || this.stamp === stamp) return; this.stamp = stamp; const a = this.lod[0] * k, b = this.lod[1] * k, { A, B, L, M, on, act } = this; let na = 0;
    for (let i = 0; i < this.nc; i++) { const o = i * 8 + 4, d = Math.hypot(B[o] - eye.x, B[o + 1] - eye.y, B[o + 2] - eye.z), r = B[o + 3]; if (d + r < a || d - r >= b) { L[i] = 0; continue; } act[na++] = i; if (d - r >= a && d + r < b) L[i] = 1; else { L[i] = 2; for (let j = A[i * 2]; j < A[i * 2 + 1]; j++) { const q = Math.hypot(M[j * 16 + 12] - eye.x, M[j * 16 + 13] - eye.y, M[j * 16 + 14] - eye.z); on[j] = q >= a && q < b ? 1 : 0; } } }
    this.na = na;
  }
  mesh(p, scene) {
    const m = new THREE.InstancedMesh(this.g, p ? this.depth : this.mat, 0); m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 16), 16).setUsage(THREE.DynamicDrawUsage); if (!p && this.C) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.boundingSphere = new THREE.Sphere(); m.renderOrder = this.lod ? 1 + Math.min(this.lod[0], 100) : 0; m.visible = false; if (!p) m.layers.set(1); /* only for the camera: shadow cascades and the light bake draw their own copy */ scene.add(m); return this.pass[p] = { m, runs: new Int32Array(64), n: -1 };
  }
  // pick the copies for one pass; planes = null takes everything
  pick(p, planes, scene) {
    if (planes) { const [x, y, z, r] = this.W; let out = !this.na; for (let k = 0; !out && k < 24; k += 4) out = planes[k] * x + planes[k + 1] * y + planes[k + 2] * z + planes[k + 3] < -r; if (out) { if (this.pass[p]) this.pass[p].m.visible = false; return; } }
    const { A, B, L, S, on, act } = this; let q = R, w = 0, end = -1; const put = (a, b) => { if (a === end) { q[w - 1] = end = b; return; } if (w + 2 > q.length) { R = new Int32Array(q.length * 2); R.set(q); q = R; } q[w++] = a; q[w++] = end = b; };
    for (let e = 0, n = planes ? this.na : this.nc; e < n; e++) {
      const i = planes ? act[e] : e, l = planes ? L[i] : 1; let part = false; if (planes) { const o = i * 8, x = B[o], y = B[o + 1], z = B[o + 2], r = B[o + 3]; let out = false; for (let k = 0; k < 24; k += 4) { const d = planes[k] * x + planes[k + 1] * y + planes[k + 2] * z + planes[k + 3]; if (d < -r) { out = true; break; } if (d < r) part = true; } if (out) continue; }
      const a = A[i * 2], b = A[i * 2 + 1]; part = part && this.fine; if (l === 1 && !part) { put(a, b); continue; }
      for (let j = a; j < b; j++) { if (l === 2 && !on[j]) continue; if (part) { const o = j * 4, x = S[o], y = S[o + 1], z = S[o + 2], r = S[o + 3]; let out = false; for (let k = 0; k < 24; k += 4) if (planes[k] * x + planes[k + 1] * y + planes[k + 2] * z + planes[k + 3] < -r) { out = true; break; } if (out) continue; } put(j, j + 1); }
    }
    let t = this.pass[p]; if (!w) { if (t) t.m.visible = false; return; } if (!t) t = this.mesh(p, scene); t.m.visible = true; let same = t.n === w; for (let i = 0; same && i < w; i++) same = t.runs[i] === q[i]; if (same) return;
    if (t.runs.length < w) t.runs = new Int32Array(w * 2); for (let i = 0; i < w; i++) t.runs[i] = q[i]; t.n = w; const I = t.m.instanceMatrix, K = t.m.instanceColor; let c = 0;
    for (let i = 0; i < w; i += 2) { const a = q[i], b = q[i + 1]; I.array.set(this.M.subarray(a * 16, b * 16), c * 16); if (K) K.array.set(this.C.subarray(a * 3, b * 3), c * 3); c += b - a; }
    t.m.count = c; I.clearUpdateRanges(); I.addUpdateRange(0, c * 16); I.needsUpdate = true; if (K) { K.clearUpdateRanges(); K.addUpdateRange(0, c * 3); K.needsUpdate = true; }
  }
}
let R = new Int32Array(1024);

// Leaves are stored in random order, so the first part of the list is an even selection. Each remaining leaf grows about its centre to cover what the others did
const SHARES = [1, .5, .25, .12, .06, .03], DENSITY = 2.4, FOCAL = 1300; // triangles per pixel, focal length in pixels at 1080 lines
function thinned(g, f) {
  const c = g.userData.leaf, n = Math.max(1, Math.round(g.index.count / c * f)), I = g.index.array, k = Math.min(2.6, Math.sqrt(1 / f)), A = Object.entries(g.attributes), O = A.map(([, a]) => new Float32Array(n * c * a.itemSize)), P = O[A.findIndex(([m]) => m === 'position')], J = new Uint32Array(n * c), ids = new Int32Array(c); let v = 0;
  for (let i = 0; i < n; i++) { const s = v; for (let q = 0; q < c; q++) { const x = I[i * c + q]; let d = 0; while (d < v - s && ids[d] !== x) d++; if (d === v - s) { ids[d] = x; for (let e = 0; e < A.length; e++) { const { array, itemSize: w } = A[e][1]; for (let r = 0; r < w; r++) O[e][v * w + r] = array[x * w + r]; } v++; } J[i * c + q] = s + d; }
    for (let w = 0; w < 3; w++) { let m = 0; for (let q = s; q < v; q++) m += P[q * 3 + w]; m /= v - s; for (let q = s; q < v; q++) P[q * 3 + w] = m + (P[q * 3 + w] - m) * k; } }
  const o = new THREE.BufferGeometry(); A.forEach(([m, a], e) => o.setAttribute(m, new THREE.BufferAttribute(O[e].slice(0, v * a.itemSize), a.itemSize))); o.setIndex(new THREE.BufferAttribute(v < 65535 ? new Uint16Array(J) : J, 1)); o.userData.leaf = c; return o;
}

export class Batches {
  constructor(scene) { this.list = []; this.eye = new THREE.Vector3(1e6, 0, 0); this.k = 1; this.stamp = 0; const sub = () => { const s = new THREE.Scene(); s.matrixAutoUpdate = s.matrixWorldAutoUpdate = false; return s; }; this.scenes = [scene, sub(), sub(), sub(), sub()]; }
  add(g, mat, depth, list, cols, opt) {
    const c = g.userData.leaf, N = c ? g.index.count / 3 : 0, [a, z] = opt.lod || [0, 1e9]; if (N < 300 || z <= 12) { this.list.push(new Batch(g, mat, depth, list, cols, opt)); return; }
    // foliage: thin it out where its triangles would be smaller than a pixel. d is the distance at which a share f of the leaves reaches the limit
    g.computeBoundingBox(); const b = g.boundingBox, s = list.reduce((q, m) => q + m.getMaxScaleOnAxis(), 0) / list.length, area = .7 * Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * (b.max.y - b.min.y) * s * s; let at = a;
    SHARES.forEach((f, i) => { const d = i === SHARES.length - 1 ? z : Math.min(z, FOCAL * Math.sqrt(DENSITY * area / (N * f))); if (d <= at * 1.08 && d < z) return; this.list.push(new Batch(f === 1 ? g : thinned(g, f), mat, depth, list, cols, { ...opt, lod: [at, d] })); at = d; });
  }
  // move the point from which distances are measured. It stays put while the camera only sways, so nothing flips back and forth at a boundary
  lod(p, k = 1) { if (Math.abs(k / this.k - 1) < .02 && this.eye.distanceToSquared(p) < .04) return; this.eye.copy(p); this.k = k; this.stamp++; }
  pick(pass, cam) {
    _fr.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); _fr.planes.forEach((q, i) => { _pl[i * 4] = q.normal.x; _pl[i * 4 + 1] = q.normal.y; _pl[i * 4 + 2] = q.normal.z; _pl[i * 4 + 3] = q.constant; });
    for (const b of this.list) { if (pass && (!b.cast || pass - 1 < b.min || pass - 1 > b.max)) continue; b.range(this.eye, this.k, this.stamp); b.pick(pass, _pl, this.scenes[pass]); }
  }
  // every copy that casts a shadow, for the light bake. Uses the buffers of one shadow pass and returns the scene to draw
  all(pass = 4) { for (const b of this.list) if (b.cast) b.pick(pass, null, this.scenes[pass]); else if (b.pass[pass]) b.pass[pass].m.visible = false; return this.scenes[pass]; }
  // meshes of all passes, so their shaders can be compiled before the first frame
  prepare() { for (const b of this.list) for (let p = 0; p < 5; p++) if (!b.pass[p] && (!p || (b.cast && ((p - 1 >= b.min && p - 1 <= b.max) || p === 4)))) b.mesh(p, this.scenes[p]); }
}
