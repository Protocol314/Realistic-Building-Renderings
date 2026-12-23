// The 60-second fly-through and its export: river bank -> forecourt and gate -> water-lifting room -> galleries -> garden walk -> people and
// details -> royal retreat. Real-time capture with MediaRecorder, or a frame-by-frame render with motion blur and depth of field (WebCodecs)
import * as THREE from 'three';

export const DURATION = 60, FPS = 60, CUTS = [10, 20, 26, 33, 40, 48, 54]; // times at which the shot changes
export const zoomOf = (cam) => .4142 / Math.tan(cam.fov * Math.PI / 360); // how much closer a lens brings things, for the detail switch of the planting
// t (s), position, look-at point, field of view, lens radius (m)
const K = [
  [0, [-188, 1.2, 66], [-14, 10.6, -3], 25, .002], [5, [-181, 1.25, 59], [-14, 10.6, -3], 25.4, .002], [10, [-174, 1.3, 52], [-14, 10.8, -3], 26, .002],
  [10, [-55.8, 1.78, 8.8], [-34, 4.6, -.6], 42, .002], [15, [-51.4, 1.76, 7.4], [-33, 4.7, -.5], 42, .002], [20, [-46.6, 1.74, 5.8], [-31, 4.7, -.4], 43, .002],
  [20, [-31.6, 1.72, .22], [-13.6, 2.5, 0], 46, .002], [26, [-24.6, 1.72, .12], [-13.6, 2.9, 0], 48, .002],
  [26, [-16.6, 1.70, -5.9], [-9.7, 2.9, 2.3], 50, .003], [33, [-15.6, 1.74, -4.6], [-9.7, 4.2, 2.5], 51, .003],
  [33, [-16.0, 6.70, 38.5], [-16.7, 6.35, 20], 42, .003], [40, [-16.1, 6.68, 33.5], [-16.7, 6.35, 15], 43, .003],
  [40, [-16.5, 11.66, 2.2], [-16.3, 11.15, 18], 43, .003], [48, [-16.5, 11.62, 8.0], [-16.3, 11.1, 24], 44, .003],
  [48, [-24.75, 6.52, 5.5], [-27.4, 5.95, 13.4], 35, .005], [54, [-24.6, 6.44, 7.2], [-27.8, 5.92, 13.8], 32, .005],
  [54, [25.8, 26.78, 5.2], [14.6, 25.9, -2.2], 45, .003], [60, [23.9, 26.75, 4.2], [13.2, 25.9, -3.0], 45, .003],
];
const herm = (a, b, ma, mb, h, u) => { const u2 = u * u, u3 = u2 * u; return a * (2 * u3 - 3 * u2 + 1) + ma * h * (u3 - 2 * u2 + u) + b * (-2 * u3 + 3 * u2) + mb * h * (u3 - u2); };
const get = [(k) => k[1][0], (k) => k[1][1], (k) => k[1][2], (k) => k[2][0], (k) => k[2][1], (k) => k[2][2], (k) => k[3], (k) => k[4]];
// do not blend velocity across a cut
const slopes = get.map((g) => K.map((k, i) => { const p = i > 0 && K[i - 1][0] < k[0] ? i - 1 : i, q = i < K.length - 1 && K[i + 1][0] > k[0] ? i + 1 : i; return i === K.length - 1 ? 0 : (g(K[q]) - g(K[p])) / (K[q][0] - K[p][0]); }));
export function sample(t, o = {}) {
  t = Math.max(0, Math.min(DURATION, t)); let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h; const v = get.map((g, q) => herm(g(K[i]), g(K[i + 1]), slopes[q][i], slopes[q][i + 1], h, u));
  // handheld sway grows slightly as the move passes from crane to steadicam
  const hand = .25 + .75 * Math.min(1, Math.max(0, (t - 10) / 10)); const n = (a, b) => Math.sin(t * a + b) * .5 + Math.sin(t * a * 1.93 + b * 1.7) * .3 + Math.sin(t * a * 3.7 + b * 2.9) * .12; o.pos = (o.pos || new THREE.Vector3()).set(v[0] + n(1.1, 1) * .018 * hand, v[1] + (n(1.7, 2) * .014 + Math.sin(t * 9.6) * .003) * hand, v[2] + n(.9, 4) * .018 * hand); const d = Math.hypot(v[3] - v[0], v[4] - v[1], v[5] - v[2]); o.look = (o.look || new THREE.Vector3()).set(v[3] + n(1.3, 6) * .0026 * d * hand, v[4] + n(1.6, 8) * .0024 * d * hand, v[5] + n(1.2, 9) * .0026 * d * hand); o.fov = v[6]; o.ap = Math.max(0, v[7]); o.focus = d; o.roll = n(.8, 3) * .0022 * hand; return o;
}
const _s = {}, _u = new THREE.Vector3(), _r = new THREE.Vector3(), _d = new THREE.Vector3(), _F = new THREE.Vector3();
export function applyCamera(cam, t, lens = null) { const s = sample(t, _s); _d.copy(s.look).sub(s.pos).normalize(); _r.crossVectors(_d, _u.set(0, 1, 0)).normalize(); _u.crossVectors(_r, _d); cam.position.copy(s.pos); _F.copy(s.pos).addScaledVector(_d, s.focus); if (lens) cam.position.addScaledVector(_r, lens[0] * s.ap).addScaledVector(_u, lens[1] * s.ap); cam.up.set(0, 1, 0); cam.lookAt(_F); cam.rotateZ(s.roll); if (Math.abs(cam.fov - s.fov) > 1e-3) { cam.fov = s.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); return s; }
// Exposure: run low-resolution metering renders every 1.5 s of each shot to build the curve; smooth only within a shot
let curve = null; const STEP = 1.5, SHOTS = [0, ...CUTS, DURATION].slice(0, -1).map((a, i) => [a, [...CUTS, DURATION][i]]);
export function setCurve(c) { curve = c; }
export function meterCurve(eng, air, world, time) {
  const c = eng.camera; eng.resize(320, 180);
  return curve = SHOTS.map(([a, b]) => {
    const n = Math.ceil((b - a) / STEP), raw = [];
    for (let k = 0; k <= n; k++) { const t = Math.min(b - .02, a + (b - a) * k / n); applyCamera(c, t); time.value = t; world.update(t, c.position, zoomOf(c)); const base = air.exposureAt(c.position); eng.pipe.ev = base; eng.pipe.renderAccum(eng.sun, 1); raw.push(air.adjust(base, eng.pipe.meter())); }
    return raw.map((_, i) => { let s = 0, w = 0; for (let j = -2; j <= 2; j++) { const q = raw[i + j]; if (q === undefined) continue; const k = Math.exp(-j * j * 1.1); s += q * k; w += k; } return s / w; });
  });
}
export function exposure(t) { const x = Math.max(0, Math.min(DURATION - 1e-3, t)), s = SHOTS.findIndex(([a, b]) => x >= a && x < b), [a, b] = SHOTS[s], v = curve[s], u = (x - a) / (b - a) * (v.length - 1), i = Math.min(v.length - 2, Math.floor(u)); return v[i] + (v[i + 1] - v[i]) * (u - i); }

// Fly-through exposure curves (EV) per time of day, one array per shot, sampled about every 1.5 s. Measured again with ?meter
export const CURVES = {
  afternoon: [[-1.09, -1.085, -1.08, -1.076, -1.071, -1.067, -1.067, -1.065], [-0.956, -0.946, -0.932, -0.916, -0.899, -0.886, -0.873, -0.858], [0.591, 0.597, 0.672, 0.699, 0.7], [1.059, 1.083, 1.117, 1.149, 1.175, 1.199], [1.498, 1.576, 1.528, 1.422, 1.382, 1.43], [0.106, 0.041, -0.04, -0.107, -0.18, -0.239, -0.273], [-0.611, -0.623, -0.638, -0.645, -0.656], [-0.979, -0.984, -0.972, -0.978, -0.991]],
  noon: [[-0.968, -0.961, -0.956, -0.951, -0.946, -0.941, -0.937, -0.934], [-0.848, -0.823, -0.79, -0.754, -0.716, -0.678, -0.641, -0.606], [0.32, 0.218, 0.376, 0.447, 0.45], [0.696, 0.699, 0.7, 0.7, 0.7, 0.7], [1.6, 1.6, 1.6, 1.6, 1.6, 1.6], [-0.153, -0.218, -0.281, -0.337, -0.41, -0.476, -0.517], [-0.987, -1.002, -1.022, -1.028, -1.031], [-0.782, -0.807, -0.837, -0.863, -0.879]],
  dusk: [[-0.103, -0.095, -0.095, -0.088, -0.083, -0.084, -0.082, -0.076], [0.153, 0.146, 0.138, 0.127, 0.119, 0.109, 0.098, 0.092], [1.409, 1.664, 1.965, 2.047, 2.05], [2.442, 2.47, 2.512, 2.555, 2.583, 2.609], [2.571, 2.658, 2.693, 2.599, 2.506, 2.498], [1.464, 1.416, 1.35, 1.296, 1.223, 1.147, 1.094], [0.932, 0.914, 0.885, 0.878, 0.868], [0.333, 0.305, 0.283, 0.268, 0.266]],
  night: [[6.35, 6.345, 6.336, 6.345, 6.35, 6.35, 6.35, 6.35], [6.124, 6.112, 6.086, 6.042, 6.04, 6.102, 6.134, 6.136], [4.942, 4.406, 4.024, 3.964, 4.113], [4.504, 4.552, 4.59, 4.616, 4.638, 4.638], [6.35, 6.35, 6.35, 6.35, 6.35, 6.35], [6.349, 6.334, 6.29, 6.274, 6.233, 6.138, 6.068], [6.35, 6.346, 6.337, 6.331, 6.329], [5.228, 5.285, 5.398, 5.488, 5.52]]
};

// ---- export ----
export const pickMime = () => ['video/mp4;codecs=avc1.640033', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
export function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }

export class LiveRecorder {
  constructor(canvas) { this.canvas = canvas; }
  start() { this.mime = pickMime(); if (!this.mime) throw new Error('This browser does not support MediaRecorder video capture.'); this.chunks = []; this.stream = this.canvas.captureStream(); /* every picture that is drawn, no other rhythm on top */ this.rec = new MediaRecorder(this.stream, { mimeType: this.mime, videoBitsPerSecond: 24e6 }); this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); }; this.rec.start(1000); }
  stop() { return new Promise((res) => { this.rec.onstop = () => { this.stream.getTracks().forEach((t) => t.stop()); res(new Blob(this.chunks, { type: this.mime.split(';')[0] })); }; this.rec.stop(); }); }
}

// ---- minimal WebM muxer ----
const num = (n, len) => { const a = []; for (let i = len - 1; i >= 0; i--) a.push(Math.floor(n / 2 ** (8 * i)) & 255); return a; };
const idb = (id) => { const a = []; while (id > 0) { a.unshift(id & 255); id = Math.floor(id / 256); } return a; };
const cat = (l) => { const n = l.reduce((a, b) => a + b.length, 0), o = new Uint8Array(n); let p = 0; for (const x of l) { o.set(x, p); p += x.length; } return o; };
const el = (id, body) => { const d = Array.isArray(body) ? cat(body.map((x) => x instanceof Uint8Array ? x : Uint8Array.from(x))) : body; return cat([Uint8Array.from(idb(id)), Uint8Array.from([0x01, ...num(d.length, 7)]), d]); };
const uint = (id, v) => { let l = 1; while (v >= 2 ** (8 * l)) l++; return el(id, Uint8Array.from(num(v, l))); }; const str = (id, s) => el(id, new TextEncoder().encode(s)); const f64 = (id, v) => { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, v); return el(id, new Uint8Array(b.buffer)); };
export function muxWebM(frames, w, h, fps, codec = 'V_VP9') {
  const head = el(0x1A45DFA3, [uint(0x4286, 1), uint(0x42F7, 1), uint(0x42F2, 4), uint(0x42F3, 8), str(0x4282, 'webm'), uint(0x4287, 4), uint(0x4285, 2)]); const info = el(0x1549A966, [uint(0x2AD7B1, 1000000), str(0x4D80, 'hanging-gardens'), str(0x5741, 'hanging-gardens'), f64(0x4489, frames.length * 1000 / fps)]); const tracks = el(0x1654AE6B, [el(0xAE, [uint(0xD7, 1), uint(0x73C5, 1), uint(0x83, 1), str(0x86, codec), uint(0x23E383, Math.round(1e9 / fps)), el(0xE0, [uint(0xB0, w), uint(0xBA, h)])])]); const parts = [info, tracks]; const cues = []; let off = info.length + tracks.length, cl = null, base = 0; const flush = () => { if (!cl) return; const c = el(0x1F43B675, cl); parts.push(c); off += c.length; cl = null; };
  frames.forEach((f, i) => { const ts = Math.round(i * 1000 / fps); if (f.key || !cl) { flush(); base = ts; cl = [uint(0xE7, ts)]; if (f.key) cues.push(el(0xBB, [uint(0xB3, ts), el(0xB7, [uint(0xF7, 1), uint(0xF1, off)])])); } cl.push(el(0xA3, cat([Uint8Array.from([0x81, ...num(ts - base, 2), f.key ? 0x80 : 0]), f.data]))); }); flush(); parts.push(el(0x1C53BB6B, cues)); return new Blob([head, el(0x18538067, parts)], { type: 'video/webm' });
}
export async function renderOffline({ canvas, w, h, spp = 8, t0 = 0, t1 = DURATION, bitrate = 36e6, renderFrame, onProgress, signal }) {
  if (typeof VideoEncoder === 'undefined') throw new Error('High-quality render needs a browser with WebCodecs (Chrome or Edge).');
  const cfg = { codec: 'vp09.00.51.08', width: w, height: h, bitrate, framerate: FPS, latencyMode: 'quality' }; const frames = []; let err = null; const enc = new VideoEncoder({ output: (c) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); frames.push({ key: c.type === 'key', data: d }); }, error: (e) => { err = e; } }); if (!(await VideoEncoder.isConfigSupported(cfg)).supported) throw new Error('No VP9 encoder is available.'); enc.configure(cfg); const n = Math.round((t1 - t0) * FPS);
  for (let i = 0; i < n; i++) { if (signal?.aborted || err) break; renderFrame(t0 + i / FPS, spp); const f = new VideoFrame(canvas, { timestamp: i * 1e6 / FPS, duration: 1e6 / FPS }); enc.encode(f, { keyFrame: i % FPS === 0 }); f.close(); while (enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 4)); if (i % 2 === 0) { onProgress?.(i / n); await new Promise((r) => setTimeout(r, 0)); } }
  await enc.flush(); enc.close(); if (err) throw err; if (signal?.aborted) return null; return muxWebM(frames, w, h, FPS);
}
