// Material for the blind real-or-fake review: named stations, sharp stills, frames of the fly-through, and a few numbers that separate
// camera footage from clean renders. Open the page with ?audit=1 and use window.__lib in the console, for example
//   __lib.save('gate')   __lib.save(12.5)   await __lib.metrics(__lib.station('gate'))
import * as THREE from 'three';
import { SHARED } from './lib/materials.js';
import { applyCamera, zoomOf } from './flythrough-recorder.js';

// position, look-at point, field of view (degrees), lens radius (m), moment (s)
export const STATIONS = {
  river: { pos: [-186, 1.2, 64], look: [-14, 10.6, -3], fov: 25 }, forecourt: { pos: [-55.4, 1.7, 29], look: [-22, 7.4, 3], fov: 46 }, gate: { pos: [-52, 1.72, 9.5], look: [-33, 4.6, -.5], fov: 42, t: 32 }, glaze: { pos: [-40.2, 1.7, 7.6], look: [-34.6, 2.6, 4.6], fov: 34, ap: .004, t: 18 },
  machine: { pos: [-16.2, 1.72, -5.4], look: [-9.6, 3.5, 2.4], fov: 52, ap: .003 }, gallery: { pos: [-16.0, 6.7, 38.5], look: [-16.7, 6.35, 20], fov: 42, ap: .003, t: 56 }, walk: { pos: [-16.5, 11.66, 2.2], look: [-16.3, 11.15, 18], fov: 43, ap: .003 }, gardener: { pos: [-24.4, 6.45, 6.9], look: [-27.6, 5.9, 13.6], fov: 34, ap: .004, t: 10 },
  cascade: { pos: [-22.75, 6.42, 31.1], look: [-20.5, 6.45, 28.55], fov: 50, ap: .002 }, retreat: { pos: [25.0, 26.76, 4.8], look: [14, 25.9, -2.5], fov: 45, ap: .003 }, brick: { pos: [-31.7, 1.6, 24.35], look: [-30.1, 1.98, 26.75], fov: 46, ap: .004 }, leaves: { pos: [-24.56, 7.03, -25.2], look: [-23.79, 7.07, -24.88], fov: 33, ap: .005 },
};

export class Audit {
  constructor(o) { Object.assign(this, o, { stations: STATIONS }); this.cam = o.eng.camera; }
  jpeg(q = .92) { return this.canvas.toDataURL('image/jpeg', q); }
  // one frame of the fly-through, with motion blur and depth of field
  fly({ t, spp = 10, w = 1920, h = 1080, q = .9 }) { this.eng.resize(w, h); this.frameHQ(t, spp); return this.jpeg(q); }
  station(name, o = {}) { return this.shot({ ...STATIONS[name], ...o }); }
  shot({ pos, look, fov = 45, ev = null, spp = 24, w = 1600, h = 900, t = 3, ap = 0, q = .92, rt = 0, focus = 0 }) {
    const { eng, air, cam } = this; eng.resize(w, h); const P = new THREE.Vector3(...pos), L = new THREE.Vector3(...look), d = L.clone().sub(P).normalize(), r = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, d); if (focus) L.copy(P).addScaledVector(d, focus);
    cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.position.copy(P); cam.lookAt(L); cam.updateMatrixWorld(); const step = (t) => { SHARED.uTime.value = t; this.world.update(t, P, zoomOf(cam) * (rt ? 1 : 2)); air.update(t, P); }; step(t); eng.pipe.ev = air.exposureAt(P); if (ev === null) { eng.pipe.renderAccum(eng.sun, 1); eng.pipe.ev = air.adjust(eng.pipe.ev, eng.pipe.meter()); } else eng.pipe.ev = ev;
    if (rt) { eng.pipe.reset = true; for (let i = 0; i < rt; i++) { step(t + i / 60); cam.position.copy(P).addScaledVector(r, (i - rt) * .01); cam.lookAt(L); eng.pipe.renderRealtime(eng.sun); } return this.jpeg(q); }
    eng.pipe.renderAccum(eng.sun, spp, (i, n) => { const a = i * 2.39996, k = Math.sqrt((i + .5) / n) * ap; step(t + (i / n) / 320); cam.position.copy(P).addScaledVector(r, Math.cos(a) * k).addScaledVector(u, Math.sin(a) * k); cam.lookAt(L); }); return this.jpeg(q);
  }
  save(what) { const a = document.createElement('a'); a.href = typeof what === 'number' ? this.fly({ t: what }) : this.station(what); a.download = `gardens-${what}.jpg`; a.click(); }
  // brightness, contrast, clipping, saturation, grain, and the slope of the spatial spectrum: photographs fall off at about -2 (power), smooth renders steeper
  async metrics(url) {
    const im = new Image(); im.src = url; await im.decode(); const N = 512, c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true }), s = Math.min(im.width, im.height, N * 2); g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, N, N); const D = g.getImageData(0, 0, N, N).data, Y = new Float32Array(N * N); let sat = 0, lo = 0, hi = 0, m = 0;
    for (let i = 0; i < N * N; i++) { const a = D[i * 4], b = D[i * 4 + 1], e = D[i * 4 + 2], x = Math.max(a, b, e), n = Math.min(a, b, e); Y[i] = (.2126 * a + .7152 * b + .0722 * e) / 255; m += Y[i]; sat += x ? (x - n) / x : 0; lo += x < 4; hi += n > 251; } m /= N * N; let v = 0, gr = []; for (const y of Y) v += (y - m) ** 2; for (let y = 1; y < N - 1; y += 3) for (let x = 1; x < N - 1; x += 3) { const i = y * N + x; gr.push(Math.abs(Y[i] * 4 - Y[i - 1] - Y[i + 1] - Y[i - N] - Y[i + N]) / 4.47); } gr.sort((a, b) => a - b);
    const re = Float64Array.from(Y, (y, i) => (y - m) * (.5 - .5 * Math.cos(2 * Math.PI * (i % N) / N)) * (.5 - .5 * Math.cos(2 * Math.PI * Math.floor(i / N) / N))), im2 = new Float64Array(N * N); for (let y = 0; y < N; y++) fft(re, im2, y * N, 1, N); for (let x = 0; x < N; x++) fft(re, im2, x, N, N);
    const P = new Float64Array(N / 2), C = new Float64Array(N / 2); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = Math.round(Math.hypot(x < N / 2 ? x : x - N, y < N / 2 ? y : y - N)); if (k > 0 && k < N / 2) { P[k] += re[y * N + x] ** 2 + im2[y * N + x] ** 2; C[k]++; } } let sx = 0, sy = 0, xx = 0, xy = 0, n = 0; for (let k = 6; k < N * .4; k++) { const a = Math.log(k), b = Math.log(P[k] / C[k]); sx += a; sy += b; xx += a * a; xy += a * b; n++; }
    const f = (x) => +x.toFixed(3); return { mean: f(m), contrast: f(Math.sqrt(v / N / N)), saturation: f(sat / N / N), black: f(lo / N / N), white: f(hi / N / N), grain: f(gr[gr.length >> 2]), slope: f((n * xy - sx * sy) / (n * xx - sx * sx)) };
  }
}
function fft(re, im, o, st, n) { for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const p = o + i * st, q = o + j * st; [re[p], re[q]] = [re[q], re[p]]; [im[p], im[q]] = [im[q], im[p]]; } } for (let l = 2; l <= n; l <<= 1) { const w = -2 * Math.PI / l; for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) { const c = Math.cos(w * k), s = Math.sin(w * k), p = o + (i + k) * st, q = p + l / 2 * st, a = re[q] * c - im[q] * s, b = re[q] * s + im[q] * c; re[q] = re[p] - a; im[q] = im[p] - b; re[p] += a; im[p] += b; } } }
