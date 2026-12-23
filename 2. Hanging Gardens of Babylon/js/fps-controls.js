// On foot through the gardens: WASD with the mouse captured, running, jumping, step height and collision against the solids
// registered while building (walls, piers, stairs, beds, furniture)
import * as THREE from 'three';
import { DIM as D } from './lib/config.js';
import { landY } from './lib/surroundings.js';

// Mouse capture with the same interface as the PointerLockControls add-on of three.js: lock(), unlock(), isLocked, and lock/unlock/move events.
// The viewpoints turn the head themselves, because the third-person camera and the pigeon need the angles too
export class PointerLockControls extends EventTarget {
  constructor(dom) {
    super(); this.dom = dom; this.isLocked = false; this.pointerSpeed = .55; const d = dom.ownerDocument;
    d.addEventListener('pointerlockchange', () => { this.isLocked = d.pointerLockElement === dom; this.dispatchEvent(new Event(this.isLocked ? 'lock' : 'unlock')); });
    d.addEventListener('mousemove', (e) => { if (!this.isLocked || Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; /* browsers sometimes report one wild jump */ const m = new Event('move'); m.dx = e.movementX * this.pointerSpeed; m.dy = e.movementY * this.pointerSpeed; this.dispatchEvent(m); });
  }
  // rejected when the page has no focus or the browser forbids it: dragging still works then
  lock() { try { this.dom.requestPointerLock?.()?.catch?.(() => {}); } catch { /* not available */ } }
  unlock() { if (this.isLocked) this.dom.ownerDocument.exitPointerLock(); }
}

// ---- collision ----
const CELL = 3, STEP = .42, BODY = 1.74;
export const RAD = .27; // half the width of a person
export const LIMIT = { x0: D.quayX + .35, x1: D.back - 1, z0: -112, z1: 112 }; // walkable area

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
      const s = this.s[i]; const top = s.y1; if (top > y + step || top < h) continue;
      if (s.r) { if ((x - s.cx) ** 2 + (z - s.cz) ** 2 > s.r * s.r) continue; } else if (x < s.x0 - .06 || x > s.x1 + .06 || z < s.z0 - .06 || z > s.z1 + .06) continue;
      h = top;
    }
    return h === -Infinity ? Math.max(D.riverY, landY(x, z)) : h;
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
  top(x, z, m = 1.5) { let h = Math.max(D.riverY, landY(x, z)); for (const s of this.s) if (s.y1 > h && x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m) h = s.y1; return h; }

  // distance along a ray (unit direction) to the first surface
  trace(o, d, max) {
    let t = max; if (d.y < 0) t = Math.min(t, Math.max(0, (D.riverY - o.y) / d.y));
    for (const s of this.s) {
      let lo = 0, hi = t; const slab = (p, v, a, b) => { if (Math.abs(v) < 1e-9) { if (p < a || p > b) hi = -1; return; } let u = (a - p) / v, w = (b - p) / v; if (u > w) [u, w] = [w, u]; if (u > lo) lo = u; if (w < hi) hi = w; };
      slab(o.y, d.y, s.y0, s.y1); if (hi < lo) continue;
      if (s.r) { const x = o.x - s.cx, z = o.z - s.cz, a = d.x * d.x + d.z * d.z, b = x * d.x + z * d.z, c = x * x + z * z - s.r * s.r, q = b * b - a * c; if (a < 1e-9 ? c > 0 : q < 0) continue; if (a >= 1e-9) { const k = Math.sqrt(q); lo = Math.max(lo, (-b - k) / a); hi = Math.min(hi, (-b + k) / a); } } else { slab(o.x, d.x, s.x0, s.x1); slab(o.z, d.z, s.z0, s.z1); }
      if (lo <= hi && lo < t) t = lo;
    }
    return t;
  }
}

// ---- walking ----
export const WALK = 1.75, RUN = 4.6; // m/s
const JUMP = .55, G = 9.8, BACK = 3.6; // jump height; distance of the third-person camera
const _b = new THREE.Vector3(), _q = new THREE.Vector3();
export const look = (o, dx, dy) => { o.yaw -= dx * .004; o.pitch = Math.max(-1.45, Math.min(1.45, o.pitch - dy * .004)); };

export class Walker {
  constructor(cam, col, input, people, me) { this.locks = true;
    this.cam = cam; this.col = col; this.input = input; this.people = people; this.me = me; this.third = false;
    this.feet = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.y = 0; this.vy = 0; this.bob = 0; this.air = false; this.body = 0; this.step = 0; this.place(-50, 9, -1.08);
  }
  place(x, z, yaw = this.yaw, y = 0) { this.feet.set(x, y, z); this.col.resolve(this.feet, y); this.feet.y = this.y = this.col.ground(this.feet.x, this.feet.z, y + .3); this.yaw = yaw; this.pitch = 0; this.body = yaw + Math.PI; this.vel.set(0, 0, 0); this.vy = 0; this.air = false; }
  // can someone stand here? (used when the bird lands and turns back into a person)
  fits(p) { return p.x > LIMIT.x0 && p.x < LIMIT.x1 && p.z > LIMIT.z0 && p.z < LIMIT.z1 && !this.col.blocked(p.x, p.z, .2, p.y + .45, p.y + 1.7); }
  // room for the body without being shoved aside (between a bench and a wall, say)
  free(p) { const q = this.col.resolve(_q.copy(p), p.y); return Math.hypot(q.x - p.x, q.z - p.z) < .3 && !this.col.blocked(q.x, q.z, RAD - .1, p.y + .45, p.y + 1.7); }
  enter() { this.cam.fov = 58; this.cam.updateProjectionMatrix(); this.show(); this.update(0); }
  leave() { this.people.showVisitor(this.me, false); }
  show() { this.people.showVisitor(this.me, true, this.third); }
  drag(dx, dy) { look(this, dx, dy); }
  press(c) { if (c === 'KeyC') { this.third = !this.third; this.body = this.yaw + Math.PI; this.show(); return true; } if (c === 'space' && !this.air) { this.air = true; this.vy = -Math.sqrt(2 * G * JUMP); } }
  update(dt) {
    dt = Math.min(dt, .05); const run = this.input.k.shift, sp = run ? RUN : WALK, [f, r] = this.input.move(), s = Math.sin(this.yaw), c = Math.cos(this.yaw), a = 1 - Math.exp(-dt * 9), v = this.vel, p = this.feet;
    v.x += ((-s * f + c * r) * sp - v.x) * a; v.z += ((-c * f - s * r) * sp - v.z) * a; const x0 = p.x, z0 = p.z, n = Math.max(1, Math.ceil(Math.hypot(v.x, v.z) * dt / .12));
    for (let i = 0; i < n && dt; i++) {
      const x1 = p.x, y1 = p.y, z1 = p.z; p.x += v.x * dt / n; p.z += v.z * dt / n;
      for (const o of this.people.list) { if (o === this.me) continue; const q = o.grp.position; if (Math.abs(q.y - p.y) > 1) continue; const dx = p.x - q.x, dz = p.z - q.z, m = .52, d = Math.hypot(dx, dz); if (d < m && d > 1e-4) { p.x = q.x + dx / d * m; p.z = q.z + dz / d * m; } }
      if (!this.free(p)) { p.x = x1; p.z = z1; } this.col.resolve(p, p.y); const g = this.col.ground(p.x, p.z, p.y);
      if (this.vy >= 0 && g >= p.y - (this.air ? 0 : .5)) { p.y = g; this.vy = 0; this.air = false; } else { this.air = true; if (this.vy < 0 && this.col.blocked(p.x, p.z, .2, p.y + 1.5, p.y + 1.85)) this.vy = 0; this.vy += G * dt / n; p.y -= this.vy * dt / n; if (this.vy >= 0 && p.y <= g) { p.y = g; this.vy = 0; this.air = false; } }
      if (p.y < y1 && !this.free(p)) { p.y = y1; this.vy = 0; } // too narrow to drop into
    }
    const d = Math.hypot(p.x - x0, p.z - z0), v1 = dt ? d / dt : 0; this.y += (p.y - this.y) * (this.air ? 1 : 1 - Math.exp(-dt * 13)); this.bob += d * 2.35;
    if (v1 > .25) { const t = Math.atan2(v.x, v.z), e = Math.atan2(Math.sin(t - this.body), Math.cos(t - this.body)); this.body += e * (1 - Math.exp(-dt * 11)); } else if (!this.third) this.body = this.yaw + Math.PI;
    this.people.poseVisitor(this.me, p.x, this.y, p.z, this.body, v1, d, this.air, dt); const cam = this.cam; cam.up.set(0, 1, 0);
    if (!this.third) { cam.position.set(p.x, this.y + D.eyeH + Math.sin(this.bob * 2) * .016 * Math.min(1, v1 / 1.6), p.z); cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); return; }
    chase(cam, this.col, _q.set(p.x, this.y + 1.42, p.z), this.yaw, this.pitch, BACK, .22);
  }
}

// third-person camera: behind the figure, pulled in when a wall is in the way
export function chase(cam, col, at, yaw, pitch, back, skin) {
  const e = Math.max(-.30, Math.min(1.2, .10 - pitch)), c = Math.cos(e); _b.set(Math.sin(yaw) * c, Math.sin(e) + .10, Math.cos(yaw) * c); const len = _b.length() * back, room = Math.max(skin * .5, col.trace(at, _b.normalize(), len + skin) - skin); cam.position.copy(at).addScaledVector(_b, room); cam.rotation.set(pitch - .10, yaw, 0, 'YXZ');
}
