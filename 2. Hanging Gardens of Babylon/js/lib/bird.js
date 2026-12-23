// Through a pigeon's eyes: free flight indoors and out, at no more than twice a person's running speed
import * as THREE from 'three';
import { DIM as D } from './config.js';
import { RUN, chase, look } from '../fps-controls.js';

export const TOP = 2 * RUN; // m/s, about 33 km/h, climbing and diving included
const R = .24, FOOT = .115, BACK = 1.45, AREA = { x: 300, z0: -300, z1: 300, y: 95 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), _q = new THREE.Vector3(), _w = new THREE.Vector3();

export class Bird {
  constructor(cam, col, input, pigeon, calm) { this.locks = true; this.cam = cam; this.col = col; this.input = input; this.calm = calm; this.me = pigeon; this.third = true; this.pos = new THREE.Vector3(-90, 13, 47); this.vel = new THREE.Vector3(); this.yaw = -.98; this.pitch = -.10; this.body = this.yaw; this.bank = 0; this.perched = false; this.t = 0; }
  place(x, y, z, yaw) { this.pos.set(x, y, z); if (this.hit(this.pos)) return false; this.yaw = this.body = yaw; this.pitch = 0; this.vel.set(0, 0, 0); this.perched = false; return true; }
  hit(p) { return this.col.blocked(p.x, p.z, R, p.y - FOOT + .01, p.y + .16); }
  height() { return this.pos.y - FOOT - this.col.ground(this.pos.x, this.pos.z, this.pos.y - FOOT, .06); }
  enter() { this.cam.fov = 66; this.cam.updateProjectionMatrix(); this.vel.set(0, 0, 0); this.show(); this.update(0); }
  leave() { this.me.show(false); }
  show() { this.me.show(true, this.third); }
  drag(dx, dy) { look(this, dx, dy); }
  press(c) { if (c === 'KeyC') { this.third = !this.third; this.show(); return true; } }
  update(dt) {
    dt = Math.min(dt, .05); this.t += dt; const k = this.input.k, [f, r] = this.input.move(), s = Math.sin(this.yaw), c = Math.cos(this.yaw), p = this.pos, v = this.vel, up = (k.space ? 1 : 0) - (k.shift ? 1 : 0), go = f || r || up > 0;
    if (this.perched && go) { this.perched = false; v.y = 1.6; }
    if (this.perched) v.set(0, 0, 0); else {
      const h = this.height(), w = _w.set(-s * f + c * r, up * .62, -c * f - s * r); if (w.lengthSq() > 1) w.normalize(); w.multiplyScalar(TOP);
      if (!go && !up && h < .7) w.y = -.5; else if ((f || r) && up <= 0 && h < .45) w.y = Math.max(w.y, (.45 - h) * 3); // settle when let go near a surface, skim it otherwise
      v.lerp(w, 1 - Math.exp(-dt * (go || up ? 2.1 : 1.7))); if (v.length() > TOP) v.setLength(TOP);
      const n = Math.max(1, Math.ceil(v.length() * dt / .1)); for (let i = 0; i < n && dt; i++) for (const a of 'yxz') {
        const q = p[a]; p[a] += v[a] * dt / n; if (a === 'y') { const g = this.col.ground(p.x, p.z, q - FOOT, .06) + FOOT; if (p.y <= g && v.y <= 0) { p.y = g; if (!(f || r)) { this.perched = g - FOOT > D.riverY + .05; v.x *= .5; v.z *= .5; } v.y = 0; continue; } }
        if (this.hit(p)) { p[a] = q; v[a] *= -.12; }
      }
      p.x = clamp(p.x, -AREA.x, AREA.x); p.z = clamp(p.z, AREA.z0, AREA.z1); p.y = Math.min(p.y, AREA.y);
    }
    // the body turns into the direction of travel and banks with the turn
    const sp = Math.hypot(v.x, v.z), t = sp > .8 ? Math.atan2(-v.x, -v.z) : this.perched ? this.body : this.yaw, e = Math.atan2(Math.sin(t - this.body), Math.cos(t - this.body)), turn = e * (1 - Math.exp(-dt * 6)); this.body += turn; this.bank += (clamp(dt ? turn / dt * sp * .085 : 0, -.8, .8) - this.bank) * (1 - Math.exp(-dt * 5));
    this.speed = v.length(); this.me.pose(p, this.body, this.bank, v, sp, this.perched, dt, this.t); const cam = this.cam; cam.up.set(0, 1, 0);
    if (this.third) chase(cam, this.col, _q.set(p.x, p.y + .10, p.z), this.yaw, this.pitch, BACK, .12); else { cam.position.set(p.x - s * .13, p.y + .10, p.z - c * .13); cam.rotation.set(this.pitch, this.yaw, this.calm ? 0 : this.bank * .22, 'YXZ'); }
  }
}
