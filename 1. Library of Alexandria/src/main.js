// Entry point: loading, mode switching (walk / fly-through), time of day, video export
import * as THREE from 'three';
import { QUALITY, TIMES } from './config.js';
import { Engine } from './core/engine.js';
import { SHARED } from './core/materials.js';
import { buildTextures } from './textures/procedural.js';
import { buildWorld } from './world/world.js';
import { Walker } from './controls/walk.js';
import { CUTS, DURATION, applyCamera, exposure, meterCurve, sample, setCurve } from './cinema/flythrough.js';
import { CURVES } from './cinema/exposure.js';
import { LiveRecorder, renderOffline, save } from './cinema/recorder.js';
import { current, initLang, put } from './i18n.js';

const $ = (s) => document.querySelector(s), qs = new URLSearchParams(location.search); const canvas = $('#view');
const quality = { ...(QUALITY[qs.get('q')] || QUALITY.high) }; const tick = () => new Promise((r) => setTimeout(r, 0));
const progress = async (label, k) => { put($('#load-label'), label); $('#load-bar').style.transform = `scaleX(${k})`; await tick(); };
initLang($('#btn-lang')); const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function boot() {
  const t0 = performance.now(), log = (s) => console.log(`[boot] ${s} ${(performance.now() - t0).toFixed(0)}ms`);
  const eng = new Engine(canvas, quality); await progress('Making materials', .02); const T = await buildTextures((k) => progress('Making materials', .02 + k * .25)); SHARED.uNoise.value = T.noise.albedo; log('textures');
  const world = await buildWorld(eng, T, (l, k) => { if (qs.has('lab')) log(l); return progress(l, .27 + k * .4); }); log('world'); eng.setWorld(world.meshes, world.solids, world.lamps); await progress('Preparing shaders', .68); await eng.warm(); log('shaders');
  const t = TIMES[qs.get('time')] ? qs.get('time') : 'afternoon'; await eng.setTime(t, (l, k) => progress(l, .72 + k * .28)); log('light'); app(eng, world, t); log('ready');
}

function app(eng, world, timeKey) {
  const cam = eng.camera, walker = new Walker(cam, canvas, world.solids, world.people.list); let mode = 'walk', clock = 0, fly = 0, last = performance.now(), scale = quality.pixelRatio, busy = false, live = null, ev = null, slow = 0, fast = 0, frames = 0, metered = null, metering = false;
  // Fly-through exposure: use the pre-metered curves in cinema/exposure.js, or meter on the spot if there are none
  const expose = () => { const c = qs.has('meter') ? null : CURVES[eng.timeKey]; if (c) { setCurve(c); return c; } return meterCurve(eng, world, SHARED.uTime); };
  const quiet = (on) => document.body.classList.toggle('quiet', on), hint = $('#hint'), say = (s = '', ...a) => put(hint, s, ...a), bar = $('#track i'); $('#hud').hidden = false; $('#loader').hidden = true; walker.place(-66, 7, -1.35);
  const size = () => { const dpr = Math.min(devicePixelRatio || 1, 1.5), cap = Math.min(1, 1920 / (innerWidth * dpr)); eng.resize(Math.max(320, Math.round(innerWidth * dpr * cap * scale)), Math.max(180, Math.round(innerHeight * dpr * cap * scale))); };
  const setMode = (m) => { mode = m; $('#btn-walk').setAttribute('aria-pressed', m === 'walk'); $('#btn-fly').setAttribute('aria-pressed', m === 'fly'); walker.enabled = m === 'walk'; eng.pipe.reset = true; ev = null; if (m === 'fly') { fly = 0; say(); } else { bar.style.transform = 'scaleX(0)'; cam.fov = 58; cam.updateProjectionMatrix(); say('Click the scene to start walking. WASD to move, mouse to look, Shift to run, Esc to release'); } };
  const toWalk = () => { if (mode === 'fly') { const p = cam.position.clone(), e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); setMode('walk'); p.y > 6 ? walker.place(-66, 7, -1.35) : walker.place(p.x, p.z, e.y, p.y - 1.6); } else setMode('walk'); };
  $('#btn-walk').onclick = () => { toWalk(); walker.lock.lock(); }; $('#btn-fly').onclick = () => { walker.lock.unlock(); setMode('fly'); }; canvas.onclick = () => { if (busy) return; if (mode === 'fly') toWalk(); walker.lock.lock(); };
  walker.lock.addEventListener('lock', () => { say(); quiet(true); }); walker.lock.addEventListener('unlock', () => { quiet(false); if (mode === 'walk') say('Click the scene to keep walking. WASD to move, mouse to look, Shift to run, Esc to release'); });
  let idle; const wake = () => { if (walker.lock.isLocked) return; quiet(false); clearTimeout(idle); idle = setTimeout(() => { if (mode === 'fly' && !busy && !$('#rec-dialog').open) quiet(true); }, 2600); }; addEventListener('pointermove', wake); addEventListener('keydown', wake);
  const sel = $('#time'); for (const [k, v] of Object.entries(TIMES)) { const o = new Option('', k, false, k === timeKey); put(o, v.label); sel.add(o); } sel.onchange = async () => { if (busy) return; busy = true; say('Recalculating the light'); await tick(); try { await eng.setTime(sel.value); expose(); size(); } finally { busy = false; say(); last = performance.now(); } };
  // ---- recording ----
  const dlg = $('#rec-dialog'); let abort = null; const lock = (b) => { for (const i of ['#btn-walk', '#btn-fly', '#time']) $(i).disabled = b; }; $('#btn-rec').onclick = () => { if (abort) { abort(); return; } walker.lock.unlock(); dlg.showModal(); }; $('#rec-close').onclick = () => dlg.close();
  const name = () => `alexandria-library-${eng.timeKey}`; const endRec = () => { abort = null; lock(false); put($('#btn-rec'), 'Save video'); };
  $('#rec-live').onclick = () => { dlg.close(); try { live = new LiveRecorder(canvas); setMode('fly'); live.start(); lock(true); put($('#btn-rec'), 'Stop recording'); say('Recording'); abort = async () => { const r = live; live = null; endRec(); say('Preparing the file'); const b = await r.stop(); save(b, name() + (b.type.includes('mp4') ? '.mp4' : '.webm')); say('Video saved.'); }; } catch (e) { live = null; say(e.message); } };
  $('#rec-hq').onclick = async () => { dlg.close(); const ac = new AbortController(); busy = true; lock(true); put($('#btn-rec'), 'Stop rendering'); abort = () => ac.abort(); const s0 = performance.now(); try { eng.resize(1920, 1080); const b = await renderOffline({ canvas, w: 1920, h: 1080, spp: 10, signal: ac.signal, renderFrame: frameHQ, onProgress: (k) => { const el = (performance.now() - s0) / 1000, pc = Math.round(k * 100); k > .03 ? say('Rendering {0}%, about {1} min left', pc, Math.ceil(el * (1 - k) / k / 60)) : say('Rendering {0}%', pc); bar.style.transform = `scaleX(${k})`; } }); if (b) save(b, name() + '-hq.webm'); say(b ? 'Video saved.' : 'Rendering stopped.'); } catch (e) { say(e.message); } finally { busy = false; endRec(); size(); const done = current(hint); setMode(mode); say(...done); /* keep the result message when the mode is restored */ last = performance.now(); } };
  // 24 fps, 90-degree shutter: split a frame into n sub-frames and move camera, people and lens together
  function frameHQ(t, spp = 10) { eng.pipe.ev = exposure(eng, t); spp = Math.round(spp * Math.min(3.5, Math.max(1, sample(t, {}).ap / .0022))); /* the wider the aperture, the more samples fill the blur disc */ eng.pipe.renderAccum(eng.sun, spp, (i, n) => { const tt = t + (i / n) / 96; SHARED.uTime.value = tt; const r = Math.sqrt((i + .5) / n), a = i * 2.39996; applyCamera(cam, tt, [Math.cos(a) * r, Math.sin(a) * r]); world.update(tt, cam.position); }); }

  function loop(now) {
    requestAnimationFrame(loop); if (busy) return; const dt = Math.min(.1, (now - last) / 1000); last = now; clock += dt; SHARED.uTime.value = clock; world.update(clock, cam.position);
    if (mode === 'fly') { if (CUTS.some((c) => fly < c && fly + dt >= c)) eng.pipe.reset = true; fly += dt; if (fly >= DURATION) { if (abort) abort(); fly = 0; eng.pipe.reset = true; ev = null; } applyCamera(cam, fly); eng.pipe.ev = exposure(eng, fly); bar.style.transform = `scaleX(${fly / DURATION})`; SHARED.uTime.value = fly; world.update(fly, cam.position); }
    else { walker.update(dt); const b = eng.exposureAt(cam.position), e = metered === null ? b : eng.adjust(b, metered); if (!(frames++ % 12) && !metering) { metering = true; eng.pipe.meterAsync().then((m) => { metered = m; }, () => {}).finally(() => { metering = false; }); } ev = ev === null ? e : ev + (e - ev) * (1 - Math.exp(-dt * 1.9)); eng.pipe.ev = ev; }
    eng.pipe.renderRealtime(eng.sun);
    // lower the resolution in steps when the frame rate drops (fixed while recording)
    if (!live && !qs.has('fixed')) { if (dt > 1 / 38) { slow++; fast = 0; } else { fast++; slow = Math.max(0, slow - 1); } if (slow > 45 && scale > .5) { scale = Math.max(.5, scale - .1); slow = 0; size(); } else if (fast > 600 && scale < quality.pixelRatio) { scale = Math.min(quality.pixelRatio, scale + .1); fast = 0; size(); } }
  }
  addEventListener('resize', size); const curveEV = expose(); size(); setMode(reduced || qs.get('mode') === 'walk' ? 'walk' : 'fly'); if (!qs.has('lab')) requestAnimationFrame(loop);

  // capture hook for testing (exposed only with ?lab in the address)
  if (qs.has('lab')) { const toJ = (q) => canvas.toDataURL('image/jpeg', q); window.__lib = { eng, world, walker, THREE, SHARED, frameHQ, setMode, renderOffline, applyCamera, exposure, LiveRecorder, curveEV, fly: ({ t, spp = 10, w = 1920, h = 1080, q = .9 }) => { eng.resize(w, h); frameHQ(t, spp); return toJ(q); },
    shot: ({ pos, look, fov = 45, ev = null, spp = 24, w = 1600, h = 900, t = 3, ap = 0, q = .92, rt = 0 }) => { eng.resize(w, h); const P = new THREE.Vector3(...pos), L = new THREE.Vector3(...look); cam.fov = fov; cam.updateProjectionMatrix(); eng.pipe.ev = eng.exposureAt(P); if (ev === null) { cam.position.copy(P); cam.lookAt(L); world.update(t, P); eng.pipe.renderAccum(eng.sun, 1); eng.pipe.ev = eng.adjust(eng.pipe.ev, eng.pipe.meter()); } else eng.pipe.ev = ev; const d = L.clone().sub(P).normalize(), r = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, d); if (rt) { eng.pipe.reset = true; for (let i = 0; i < rt; i++) { const tt = t + i / 60; SHARED.uTime.value = tt; world.update(tt, P); cam.position.copy(P).addScaledVector(r, (i - rt) * .01); cam.lookAt(L); eng.pipe.renderRealtime(eng.sun); } return toJ(q); }
      eng.pipe.renderAccum(eng.sun, spp, (i, n) => { const a = i * 2.39996, rr = Math.sqrt((i + .5) / n) * ap, tt = t + (i / n) / 96; world.update(tt, P); SHARED.uTime.value = tt; cam.position.copy(P).addScaledVector(r, Math.cos(a) * rr).addScaledVector(u, Math.sin(a) * rr); cam.lookAt(L); }); return toJ(q); } }; }
  window.__ready = true;
}
boot().catch((e) => { console.error(e.stack || e); put($('#load-label'), 'Could not open the scene. {0}', e.message); window.__fail = String(e.stack || e); });
