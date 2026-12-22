// Video export. (1) MediaRecorder real-time capture (2) WebCodecs high-quality render: many sub-frames per frame give motion blur and depth of field
import { DURATION, FPS } from './flythrough.js';

export const pickMime = () => ['video/mp4;codecs=avc1.640033', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
export function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }

export class LiveRecorder {
  constructor(canvas) { this.canvas = canvas; }
  start() { this.mime = pickMime(); if (!this.mime) throw new Error('This browser does not support MediaRecorder video capture.'); this.chunks = []; this.stream = this.canvas.captureStream(30); this.rec = new MediaRecorder(this.stream, { mimeType: this.mime, videoBitsPerSecond: 24e6 }); this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); }; this.rec.start(1000); }
  stop() { return new Promise((res) => { this.rec.onstop = () => { this.stream.getTracks().forEach((t) => t.stop()); res(new Blob(this.chunks, { type: this.mime.split(';')[0] })); }; this.rec.stop(); }); }
}

// ---- minimal WebM muxer ----
const num = (n, len) => { const a = []; for (let i = len - 1; i >= 0; i--) a.push(Math.floor(n / 2 ** (8 * i)) & 255); return a; };
const idb = (id) => { const a = []; while (id > 0) { a.unshift(id & 255); id = Math.floor(id / 256); } return a; };
const cat = (l) => { const n = l.reduce((a, b) => a + b.length, 0), o = new Uint8Array(n); let p = 0; for (const x of l) { o.set(x, p); p += x.length; } return o; };
const el = (id, body) => { const d = Array.isArray(body) ? cat(body.map((x) => x instanceof Uint8Array ? x : Uint8Array.from(x))) : body; return cat([Uint8Array.from(idb(id)), Uint8Array.from([0x01, ...num(d.length, 7)]), d]); };
const uint = (id, v) => { let l = 1; while (v >= 2 ** (8 * l)) l++; return el(id, Uint8Array.from(num(v, l))); }; const str = (id, s) => el(id, new TextEncoder().encode(s)); const f64 = (id, v) => { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, v); return el(id, new Uint8Array(b.buffer)); };
export function muxWebM(frames, w, h, fps, codec = 'V_VP9') {
  const head = el(0x1A45DFA3, [uint(0x4286, 1), uint(0x42F7, 1), uint(0x42F2, 4), uint(0x42F3, 8), str(0x4282, 'webm'), uint(0x4287, 4), uint(0x4285, 2)]); const info = el(0x1549A966, [uint(0x2AD7B1, 1000000), str(0x4D80, 'alexandria'), str(0x5741, 'alexandria'), f64(0x4489, frames.length * 1000 / fps)]); const tracks = el(0x1654AE6B, [el(0xAE, [uint(0xD7, 1), uint(0x73C5, 1), uint(0x83, 1), str(0x86, codec), uint(0x23E383, Math.round(1e9 / fps)), el(0xE0, [uint(0xB0, w), uint(0xBA, h)])])]); const parts = [info, tracks]; const cues = []; let off = info.length + tracks.length, cl = null, base = 0; const flush = () => { if (!cl) return; const c = el(0x1F43B675, cl); parts.push(c); off += c.length; cl = null; };
  frames.forEach((f, i) => { const ts = Math.round(i * 1000 / fps); if (f.key || !cl) { flush(); base = ts; cl = [uint(0xE7, ts)]; if (f.key) cues.push(el(0xBB, [uint(0xB3, ts), el(0xB7, [uint(0xF7, 1), uint(0xF1, off)])])); } cl.push(el(0xA3, cat([Uint8Array.from([0x81, ...num(ts - base, 2), f.key ? 0x80 : 0]), f.data]))); }); flush(); parts.push(el(0x1C53BB6B, cues)); return new Blob([head, el(0x18538067, parts)], { type: 'video/webm' });
}
export async function renderOffline({ canvas, w, h, spp = 10, t0 = 0, t1 = DURATION, bitrate = 36e6, renderFrame, onProgress, signal }) {
  if (typeof VideoEncoder === 'undefined') throw new Error('High-quality render needs a browser with WebCodecs (Chrome or Edge).');
  const cfg = { codec: 'vp09.00.51.08', width: w, height: h, bitrate, framerate: FPS, latencyMode: 'quality' }; const frames = []; let err = null; const enc = new VideoEncoder({ output: (c) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); frames.push({ key: c.type === 'key', data: d }); }, error: (e) => { err = e; } }); if (!(await VideoEncoder.isConfigSupported(cfg)).supported) throw new Error('No VP9 encoder is available.'); enc.configure(cfg); const n = Math.round((t1 - t0) * FPS);
  for (let i = 0; i < n; i++) { if (signal?.aborted || err) break; renderFrame(t0 + i / FPS, spp); const f = new VideoFrame(canvas, { timestamp: i * 1e6 / FPS, duration: 1e6 / FPS }); enc.encode(f, { keyFrame: i % 48 === 0 }); f.close(); while (enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 4)); if (i % 2 === 0) { onProgress?.(i / n); await new Promise((r) => setTimeout(r, 0)); } }
  await enc.flush(); enc.close(); if (err) throw err; if (signal?.aborted) return null; return muxWebM(frames, w, h, FPS);
}
