// Collision against the solids registered while building: boxes and upright cylinders (walls, columns, furniture, roofs, houses, ships)
import { DIM as D } from '../config.js';
import { landY } from '../world/terrain.js';

const CELL = 3, STEP = .42, BODY = 1.74;
export const RAD = .27; // half the width of a person
export const LIMIT = { x0: -110.5, x1: 88, z0: D.quayZ + .75, z1: 60.5 }; // walkable area

export class CollisionWorld {
  constructor(solids) {
    this.s = solids; this.g = new Map();
    solids.forEach((s, i) => {
      for (let a = Math.floor((s.x0 - 1) / CELL); a <= Math.floor((s.x1 + 1) / CELL); a++) for (let b = Math.floor((s.z0 - 1) / CELL); b <= Math.floor((s.z1 + 1) / CELL); b++) {
        if (Math.abs(a) > 110 || Math.abs(b) > 110) continue;
        const k = a * 1000 + b; (this.g.get(k) || this.g.set(k, []).get(k)).push(i);
      }
    });
  }
  near(x, z) { return this.g.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) || []; }

  // height of the surface under a point, no more than `step` above y
  ground(x, z, y, step = STEP) {
    let h = -Infinity;
    for (const i of this.near(x, z)) {
      const s = this.s[i]; if (s.stairRail) continue; const top = s.y1; if (top > y + step || top < h) continue;
      if (s.r) { if ((x - s.cx) ** 2 + (z - s.cz) ** 2 > s.r * s.r) continue; } else if (x < s.x0 - .06 || x > s.x1 + .06 || z < s.z0 - .06 || z > s.z1 + .06) continue;
      h = top;
    }
    return h === -Infinity ? Math.max(D.seaY, landY(x, z)) : h;
  }
  // push a standing person out of walls
  resolve(p, y) {
    for (let it = 0; it < 3; it++) for (const i of this.near(p.x, p.z)) {
      const s = this.s[i]; if (s.y1 <= y + STEP || s.y0 >= y + BODY) continue;
      if (s.r) { const dx = p.x - s.cx, dz = p.z - s.cz, d = Math.hypot(dx, dz), m = s.r + RAD; if (d < m && d > 1e-5) { p.x = s.cx + dx / d * m; p.z = s.cz + dz / d * m; } continue; }
      const cx = Math.max(s.x0, Math.min(p.x, s.x1)), cz = Math.max(s.z0, Math.min(p.z, s.z1)), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz; if (d2 >= RAD * RAD) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * RAD; p.z = cz + dz / d * RAD; continue; }
      const e = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z], m = e.indexOf(Math.min(...e)); if (m === 0) p.x = s.x0 - RAD; else if (m === 1) p.x = s.x1 + RAD; else if (m === 2) p.z = s.z0 - RAD; else p.z = s.z1 + RAD;
    }
    p.x = Math.max(LIMIT.x0, Math.min(LIMIT.x1, p.x)); p.z = Math.max(LIMIT.z0, Math.min(LIMIT.z1, p.z)); return p;
  }
  // does a box of half-width r between two heights touch anything?
  blocked(x, z, r, y0, y1) {
    for (const i of this.near(x, z)) {
      const s = this.s[i]; if (s.y1 <= y0 || s.y0 >= y1) continue;
      if (s.r) { if (Math.hypot(x - s.cx, z - s.cz) < s.r + r) return true; } else if (x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) return true;
    }
    return false;
  }
  // highest surface over a point, so the overview camera stays above the roofs
  top(x, z, m = 1.5) { let h = Math.max(D.seaY, landY(x, z)); for (const s of this.s) if (s.y1 > h && x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m) h = s.y1; return h; }

  // distance along a ray (unit direction) to the first surface
  trace(o, d, max) {
    let t = max; if (d.y < 0) t = Math.min(t, Math.max(0, (D.seaY - o.y) / d.y));
    for (const s of this.s) {
      let lo = 0, hi = t; const slab = (p, v, a, b) => { if (Math.abs(v) < 1e-9) { if (p < a || p > b) hi = -1; return; } let u = (a - p) / v, w = (b - p) / v; if (u > w) [u, w] = [w, u]; if (u > lo) lo = u; if (w < hi) hi = w; };
      slab(o.y, d.y, s.y0, s.y1); if (hi < lo) continue;
      if (s.r) { const x = o.x - s.cx, z = o.z - s.cz, a = d.x * d.x + d.z * d.z, b = x * d.x + z * d.z, c = x * x + z * z - s.r * s.r, q = b * b - a * c; if (a < 1e-9 ? c > 0 : q < 0) continue; if (a >= 1e-9) { const k = Math.sqrt(q); lo = Math.max(lo, (-b - k) / a); hi = Math.min(hi, (-b + k) / a); } } else { slab(o.x, d.x, s.x0, s.x1); slab(o.z, d.z, s.z0, s.z1); }
      if (lo <= hi && lo < t) t = lo;
    }
    return t;
  }
}
