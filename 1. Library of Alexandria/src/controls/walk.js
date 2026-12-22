// On foot: first or third person, with collision, step height and jumping
import * as THREE from 'three';
import { DIM as D } from '../config.js';
import { LIMIT, RAD } from './collide.js';

export const WALK = 1.75, RUN = 4.6; // m/s
const JUMP = .55, G = 9.8, BACK = 3.6; // jump height; distance of the third-person camera
const _b = new THREE.Vector3(), _q = new THREE.Vector3();
export const look = (o, dx, dy) => { o.yaw -= dx * .004; o.pitch = Math.max(-1.45, Math.min(1.45, o.pitch - dy * .004)); };

export class Walker {
  constructor(cam, col, input, people, me) {
    this.cam = cam; this.col = col; this.input = input; this.people = people; this.me = me; this.third = false;
    this.feet = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.y = 0; this.vy = 0; this.bob = 0; this.air = false; this.body = 0; this.step = 0; this.place(-66, 7, -1.35);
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
