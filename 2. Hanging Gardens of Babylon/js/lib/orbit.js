// Overview: drag to circle the gardens, scroll to zoom towards the pointer, right-drag to slide
import * as THREE from 'three';

const HOME = { x: -10, y: 9, z: -2, yaw: -1.02, el: .20, d: 150 }, MIN = 6, MAX = 430, FOV = 42;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Orbit {
  constructor(cam, col, input) { this.cam = cam; this.col = col; this.input = input; this.aim = { ...HOME }; this.now = { ...HOME }; this.floor = 0; this.ray = new THREE.Vector3(); }
  enter() { const a = this.aim; if (!this.used) a.d = HOME.d * clamp(1 / this.cam.aspect, 1, 2.1); /* stand further back on upright screens */ this.cam.fov = FOV; this.cam.updateProjectionMatrix(); this.now = { ...a }; this.floor = 0; this.update(0); }
  leave() { this.cam.near = .1; }
  drag(dx, dy, pan) {
    const a = this.aim; this.used = true;
    if (!pan) { a.yaw -= dx * .0052; a.el = clamp(a.el + dy * .0042, .03, 1.55); return; }
    const u = 2 * a.d * Math.tan(FOV * Math.PI / 360) / innerHeight, s = Math.sin(a.yaw), c = Math.cos(a.yaw), v = dy * u / Math.max(.35, Math.sin(a.el));
    a.x = clamp(a.x - dx * u * c - v * s, -240, 200); a.z = clamp(a.z + dx * u * s - v * c, -220, 200);
  }
  zoom(k, x, y) {
    const a = this.aim; this.used = true; k = clamp(a.d * k, MIN, MAX) / a.d;
    if (k > 1) { const q = (1 - 1 / k) * .7; for (const i of 'xyz') a[i] += (HOME[i] - a[i]) * q; } else {
      // keep the point under the pointer where it is
      const d = this.ray.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, .5).unproject(this.cam).sub(this.cam.position).normalize(), t = this.col.trace(this.cam.position, d, 900); if (t < 900) { k = Math.max(k, Math.min(1, 4 / t)); const p = this.cam.position; for (const i of 'xyz') a[i] += (p[i] + d[i] * t - a[i]) * (1 - k); a.y = clamp(a.y, 0, 30); }
    }
    a.d *= k;
  }
  update(dt) {
    const a = this.aim, n = this.now, k = this.input.k, q = dt ? 1 - Math.exp(-dt * 9) : 1;
    if (k.l || k.r || k.f || k.b) this.drag(((k.l ? 1 : 0) - (k.r ? 1 : 0)) * dt * 190, ((k.f ? 1 : 0) - (k.b ? 1 : 0)) * dt * 150); if (k.in || k.out) this.zoom(Math.exp((k.out ? 1 : -1) * dt * 1.1), innerWidth / 2, innerHeight / 2);
    for (const i in a) n[i] += (a[i] - n[i]) * q;
    const c = this.cam, e = Math.cos(n.el) * n.d; c.position.set(n.x + Math.sin(n.yaw) * e, n.y + Math.sin(n.el) * n.d, n.z + Math.cos(n.yaw) * e);
    const f = this.col.top(c.position.x, c.position.z) + 1.7; this.floor = Math.max(f - 1.2, this.floor + (f - this.floor) * (dt ? 1 - Math.exp(-dt * 6) : 1)); c.position.y = Math.max(c.position.y, this.floor, D_MIN);
    c.up.set(0, 1, 0); c.lookAt(n.x, n.y, n.z); const near = clamp(n.d * .004, .1, 1.5); if (Math.abs(near - c.near) > .02) { c.near = near; c.updateProjectionMatrix(); }
  }
}
const D_MIN = -2.6; // just above the river
