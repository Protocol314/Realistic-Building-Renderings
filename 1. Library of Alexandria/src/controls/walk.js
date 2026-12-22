// First-person walking: PointerLockControls + collision (walls, columns, furniture, people) + step height
import * as THREE from 'three';
import { PointerLockControls } from '../../vendor/three/PointerLockControls.js';
import { DIM as D } from '../config.js';

const CELL = 3, RAD = .27, STEP = .42, BODY = 1.74;
const LIMIT = { x0: -110.5, x1: 88, z0: D.quayZ + .75, z1: 60.5 };

export class CollisionWorld {
  constructor(solids) { this.g = new Map(); this.s = solids; solids.forEach((s, i) => { for (let a = Math.floor((s.x0 - 1) / CELL); a <= Math.floor((s.x1 + 1) / CELL); a++) for (let b = Math.floor((s.z0 - 1) / CELL); b <= Math.floor((s.z1 + 1) / CELL); b++) { if (Math.abs(a) > 45 || Math.abs(b) > 30) continue; const k = a * 1000 + b; (this.g.get(k) || this.g.set(k, []).get(k)).push(i); } }); }
  near(x, z) { return this.g.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) || []; }
  ground(x, z, y) { let h = -Infinity; for (const i of this.near(x, z)) { const s = this.s[i]; if (s.stairRail) continue; const top = s.y1; if (top > y + STEP || top < h) continue; if (s.r) { if ((x - s.cx) ** 2 + (z - s.cz) ** 2 > s.r * s.r) continue; } else if (x < s.x0 - .06 || x > s.x1 + .06 || z < s.z0 - .06 || z > s.z1 + .06) continue; h = top; } return h === -Infinity ? 0 : h; }
  resolve(p, y) { for (let it = 0; it < 3; it++) for (const i of this.near(p.x, p.z)) { const s = this.s[i]; if (s.y1 <= y + STEP || s.y0 >= y + BODY) continue;
    if (s.r) { const dx = p.x - s.cx, dz = p.z - s.cz, d = Math.hypot(dx, dz), m = s.r + RAD; if (d < m && d > 1e-5) { p.x = s.cx + dx / d * m; p.z = s.cz + dz / d * m; } continue; }
    const cx = Math.max(s.x0, Math.min(p.x, s.x1)), cz = Math.max(s.z0, Math.min(p.z, s.z1)); let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz; if (d2 >= RAD * RAD) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * RAD; p.z = cz + dz / d * RAD; } else { const e = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z], m = e.indexOf(Math.min(...e)); if (m === 0) p.x = s.x0 - RAD; else if (m === 1) p.x = s.x1 + RAD; else if (m === 2) p.z = s.z0 - RAD; else p.z = s.z1 + RAD; } }
    p.x = Math.max(LIMIT.x0, Math.min(LIMIT.x1, p.x)); p.z = Math.max(LIMIT.z0, Math.min(LIMIT.z1, p.z)); return p; }
}

const KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
export class Walker {
  constructor(camera, dom, solids, people) {
    this.cam = camera; this.col = new CollisionWorld(solids); this.people = people; this.lock = new PointerLockControls(camera, dom); this.lock.pointerSpeed = .75; this.k = {}; this.feet = new THREE.Vector3(-60, 0, 3); this.vel = new THREE.Vector3(); this.y = 0; this.vy = 0; this.bob = 0; this.enabled = false;
    addEventListener('keydown', (e) => { if (!this.enabled || !KEY[e.code] || e.ctrlKey || e.metaKey) return; if (e.code.startsWith('Arrow')) e.preventDefault(); this.k[KEY[e.code]] = true; }); addEventListener('keyup', (e) => { if (KEY[e.code]) this.k[KEY[e.code]] = false; }); addEventListener('blur', () => { this.k = {}; });
  }
  place(x, z, yaw = -Math.PI / 2, y = 0) { this.feet.set(x, y, z); this.feet.y = this.y = this.col.ground(x, z, y + .3); this.cam.rotation.set(0, yaw, 0, 'YXZ'); this.vel.set(0, 0, 0); this.sync(); }
  sync() { const b = Math.sin(this.bob * 2) * .016 * Math.min(1, this.vel.length() / 1.6); this.cam.position.set(this.feet.x, this.y + D.eyeH + b, this.feet.z); }
  update(dt) {
    dt = Math.min(dt, .05); const k = this.k, sp = k.run ? 4.6 : 1.75; const f = (k.f ? 1 : 0) - (k.b ? 1 : 0), r = (k.r ? 1 : 0) - (k.l ? 1 : 0); const e = new THREE.Euler().setFromQuaternion(this.cam.quaternion, 'YXZ'), s = Math.sin(e.y), c = Math.cos(e.y); const l = Math.hypot(f, r) || 1; const tx = (-s * f + c * r) / l * sp, tz = (-c * f - s * r) / l * sp; const a = 1 - Math.exp(-dt * 9); this.vel.x += (tx - this.vel.x) * a; this.vel.z += (tz - this.vel.z) * a; const d = Math.hypot(this.vel.x, this.vel.z) * dt, n = Math.max(1, Math.ceil(d / .12));
    for (let i = 0; i < n; i++) { this.feet.x += this.vel.x * dt / n; this.feet.z += this.vel.z * dt / n; for (const p of this.people || []) { const q = p.grp.position; if (Math.abs(q.y - this.feet.y) > 1) continue; const dx = this.feet.x - q.x, dz = this.feet.z - q.z, m = .52, dd = Math.hypot(dx, dz); if (dd < m && dd > 1e-4) { this.feet.x = q.x + dx / dd * m; this.feet.z = q.z + dz / dd * m; } } this.col.resolve(this.feet, this.feet.y); const g = this.col.ground(this.feet.x, this.feet.z, this.feet.y); if (g >= this.feet.y - .5) { this.feet.y = g; this.vy = 0; } else { this.vy += 9.8 * dt / n; this.feet.y = Math.max(g, this.feet.y - this.vy * dt / n); } }
    this.y += (this.feet.y - this.y) * (1 - Math.exp(-dt * 13)); this.bob += d * 2.35; this.sync();
  }
}
