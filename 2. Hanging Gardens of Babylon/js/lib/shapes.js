// Parametric surfaces: grids, turned profiles, tubes
import * as THREE from 'three';

export function grid(nu, nv, f, { closeU = false } = {}) { // f(u,v)->[x,y,z]
  const P = [], U = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...f(i / nu, j / nv)); U.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  if (closeU) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
  return g;
}
export function lathe(prof, seg = 48) { return new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg); }
export function smoothProfile(pts, n = 24) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal'); return c.getPoints(n).map(p => [p.x, p.y]); }

export function tube(path, rad, nr = 7, n = path.length * 2) { // path: [x,y,z][]; rad(t)
  const c = new THREE.CatmullRomCurve3(path.map((p) => p.isVector3 ? p : new THREE.Vector3(...p))), fr = c.computeFrenetFrames(n, false);
  return grid(nr, n, (u, v) => { const i = Math.round(v * n), p = c.getPoint(v), a = -u * Math.PI * 2, r = typeof rad === 'number' ? rad : rad(v), N = fr.normals[i], B = fr.binormals[i]; return [p.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * r, p.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * r, p.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * r]; }, { closeU: true });
}
