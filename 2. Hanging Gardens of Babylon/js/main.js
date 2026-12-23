// Entry point: loading, viewpoints (overview, on foot, pigeon, fly-through), time of day, sound, video export
import * as THREE from 'three';
import { QUALITY, TIMES, where } from './lib/config.js';
import { Engine } from './scene-init.js';
import { Atmosphere, addMotes } from './lighting-atmosphere.js';
import { SHARED } from './lib/materials.js';
import { Builder } from './lib/builder.js';
import { buildPalette, buildTextures } from './pbr-textures.js';
import { buildArchitecture } from './gardens-architecture.js';
import { buildSurroundings } from './lib/surroundings.js';
import { buildFlora, buildProps, buildWater } from './props-flora.js';
import { People, generate } from './crowd-motion.js';
import { Pigeon } from './lib/pigeon.js';
import { CollisionWorld, PointerLockControls, Walker } from './fps-controls.js';
import { Input } from './lib/input.js';
import { Orbit } from './lib/orbit.js';
import { Bird } from './lib/bird.js';
import { Ambience } from './lib/ambience.js';
import { Pacer } from './lib/pacer.js';
import { CURVES, CUTS, DURATION, LiveRecorder, applyCamera, exposure, meterCurve, renderOffline, sample, save, setCurve, zoomOf } from './flythrough-recorder.js';
import { current, initLang, put } from './lib/i18n.js';

const $ = (s) => document.querySelector(s), qs = new URLSearchParams(location.search); const canvas = $('#view'), labs = qs.has('lab') || qs.has('audit');
const quality = { ...(QUALITY[qs.get('q')] || QUALITY.high) }; const tick = () => new Promise((r) => setTimeout(r, 0));
const progress = async (label, k) => { put($('#load-label'), label); $('#load-bar').style.transform = `scaleX(${k})`; await tick(); };
initLang($('#btn-lang')); const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function boot() {
  const t0 = performance.now(), log = (s) => labs && console.log(`[boot] ${s} ${(performance.now() - t0).toFixed(0)}ms`);
  const eng = new Engine(canvas, quality), figs = generate(); figs.catch(() => {}); /* reported where it is awaited */ await progress('Making materials', .02); const T = await buildTextures((k) => progress('Making materials', .02 + k * .25)); SHARED.uNoise.value = T.noise.albedo; log('textures');
  const M = buildPalette(T), b = new Builder(eng.scene, M); await progress('Terraces and galleries', .30); const info = buildArchitecture(b); log('architecture'); await progress('River and city', .38); buildSurroundings(b, M); log('land'); await progress('Planting', .42); buildFlora(b, M, info, T); log('flora');
  await progress('Water and objects', .52); buildWater(b, M, info); const made = await figs, props = buildProps(b, M, info, T, made); b.build(); addMotes(eng.scene); log('props'); await progress('People', .60); const people = new People(b, T, made, info), visitor = people.visitor(), pigeon = new Pigeon(b); log('people');
  const world = { M, meshes: b.meshes, batches: b.batches, pre: b.pre, solids: b.solids, lamps: props.lamps, people, visitor, pigeon, update(t, cam, zoom = 1) { props.update(t); people.update(t, cam); if (cam) b.batches.lod(cam, zoom * quality.lod); } };
  eng.setWorld(world); await progress('Preparing shaders', .68); await eng.warm(); log('shaders'); const air = new Atmosphere(eng, props.lamps), t = TIMES[qs.get('time')] ? qs.get('time') : 'afternoon'; await air.set(t, (l, k) => progress(l, .72 + k * .28)); log('light'); await app(eng, air, world, t); log('ready');
}

async function app(eng, air, world, timeKey) {
  const cam = eng.camera, mouse = new PointerLockControls(canvas), input = new Input(canvas, mouse), col = new CollisionWorld(world.solids); let mode = '', clock = 0, fly = 0, last = performance.now(), busy = false, live = null, ev = null, frames = 0, metered = null, metering = false;
  // Viewpoints, following the same scheme throughout: an icon enters a viewpoint, the same icon again returns to the overview, C switches between first and third person
  const views = { view: new Orbit(cam, col, input), walk: new Walker(cam, col, input, world.people, world.visitor), bird: new Bird(cam, col, input, world.pigeon, reduced) }, { walk: walker, bird } = views;
  const coarse = matchMedia('(pointer: coarse)').matches, look = 'Drag to look, hold a second finger on the screen to move ahead. Choose the same icon again for the overview', HELP = coarse ? { view: 'Drag to look around, pinch to zoom. Choose the person to walk or the bird to fly', walk: look, bird: look } : { view: 'Drag to look around, scroll to zoom, right-drag to slide. Choose the person to walk or the bird to fly', walk: 'Click the scene to look with the mouse, Esc to let go. WASD to walk, Shift to run, Space to jump, C for first or third person. Choose the person again for the overview', bird: 'Click the scene to look with the mouse, Esc to let go. WASD to fly, Space to climb, Shift to sink, C for first or third person. Choose the bird again for the overview' };
  // Fly-through exposure: use the pre-measured curves in flythrough-recorder.js, or meter on the spot if there are none
  const expose = () => { const c = qs.has('meter') ? null : CURVES[air.key]; if (c) { setCurve(c); return c; } return meterCurve(eng, air, world, SHARED.uTime); };
  const update = (t, fine = 1) => { world.update(t, cam.position, zoomOf(cam) * fine); air.update(t, cam.position); };
  const quiet = (on) => document.body.classList.toggle('quiet', on), hint = $('#hint'), bar = $('#track i'); let fade; const say = (s = '', ...a) => { clearTimeout(fade); hint.classList.remove('faded'); put(hint, s, ...a); }, help = () => { say(HELP[mode]); if (HELP[mode]) fade = setTimeout(() => hint.classList.add('faded'), 9000); }; $('#hud').hidden = false; $('#loader').hidden = true;
  const pace = new Pacer(() => size()), size = () => { const scale = quality.pixelRatio * pace.scale, dpr = Math.min(devicePixelRatio || 1, 1.5), cap = Math.min(1, 1920 / (innerWidth * dpr)); eng.resize(Math.max(320, Math.round(innerWidth * dpr * cap * scale)), Math.max(180, Math.round(innerHeight * dpr * cap * scale))); };
  // measure the light once on arrival, so a new viewpoint does not open too bright or too dark
  const settle = () => { const b = air.exposureAt(cam.position); cam.updateMatrixWorld(); update(clock); eng.pipe.ev = b; eng.pipe.renderAccum(eng.sun, 1); metered = eng.pipe.meter(); ev = eng.pipe.ev = air.adjust(b, metered); eng.pipe.reset = true; };
  const BTN = { walk: '#btn-walk', bird: '#btn-bird', film: '#btn-fly' };
  const setMode = (m) => {
    const from = mode; views[from]?.leave();
    // step off where the bird sits or the film stopped, and let the bird take off beside you
    if (m === 'walk' && from === 'bird' && bird.height() < 1.3 && walker.fits(bird.pos)) walker.place(bird.pos.x, bird.pos.z, bird.yaw, bird.pos.y); else if (m === 'walk' && from === 'film' && walker.fits(cam.position)) { const p = cam.position; walker.place(p.x, p.z, new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').y, p.y - 1.6); }
    if (m === 'bird' && from === 'walk') { const f = walker.feet, s = Math.sin(walker.yaw), c = Math.cos(walker.yaw); [1.2, .7, 0].some((d) => bird.place(f.x - s * d, f.y + 2.05, f.z - c * d, walker.yaw)); }
    mode = m; for (const [k, b] of Object.entries(BTN)) $(b).setAttribute('aria-pressed', k === m); eng.pipe.reset = true; eng.pipe.carry(null); ev = null; bar.style.transform = 'scaleX(0)'; quiet(false); input.set(views[m] || null); if (m === 'film') { fly = 0; say(); } else { views[m].enter(); settle(); help(); }
  };
  for (const [k, b] of Object.entries(BTN)) $(b).onclick = () => { setMode(mode === k ? 'view' : k); canvas.focus({ preventScroll: true }); };
  canvas.addEventListener('pointerdown', () => { if (mode === 'film' && !busy && !live) setMode('view'); });
  let idle; const wake = () => { quiet(false); clearTimeout(idle); idle = setTimeout(() => { if (mode === 'film' && !busy && !$('#rec-dialog').open) quiet(true); }, 2600); }; addEventListener('pointermove', wake); addEventListener('keydown', wake);
  const sound = new Ambience((p) => where(p)), snd = $('#btn-sound'), first = (e) => { if (e.target.closest?.('#btn-sound')) return; for (const n of ['pointerup', 'keydown']) removeEventListener(n, first); if (sound.on) sound.start(); }; for (const n of ['pointerup', 'keydown']) addEventListener(n, first); snd.onclick = () => { const on = sound.ctx || !sound.on ? sound.toggle() : (sound.start(), true); snd.setAttribute('aria-pressed', on); };
  const sel = $('#time'); for (const [k, v] of Object.entries(TIMES)) { const o = new Option('', k, false, k === timeKey); put(o, v.label); sel.add(o); } sel.onchange = async () => { if (busy) return; busy = true; say('Recalculating the light'); canvas.focus({ preventScroll: true }); await tick(); try { await air.set(sel.value); expose(); size(); if (views[mode]) settle(); } finally { busy = false; say(); last = performance.now(); } };
  // ---- recording ----
  const dlg = $('#rec-dialog'); let abort = null; const lock = (b) => { for (const i of ['#btn-walk', '#btn-bird', '#btn-fly', '#time']) $(i).disabled = b; }; $('#btn-rec').onclick = () => { if (abort) { abort(); return; } dlg.showModal(); }; $('#rec-close').onclick = () => dlg.close();
  const name = () => `hanging-gardens-of-babylon-${air.key}`; const endRec = () => { abort = null; lock(false); put($('#btn-rec'), 'Save video'); };
  $('#rec-live').onclick = () => { dlg.close(); try { live = new LiveRecorder(canvas); setMode('film'); live.start(); lock(true); put($('#btn-rec'), 'Stop recording'); say('Recording'); abort = async () => { const r = live; live = null; endRec(); say('Preparing the file'); const b = await r.stop(); save(b, name() + (b.type.includes('mp4') ? '.mp4' : '.webm')); say('Video saved.'); }; } catch (e) { live = null; say(e.message); } };
  $('#rec-hq').onclick = async () => { dlg.close(); const ac = new AbortController(); busy = true; lock(true); put($('#btn-rec'), 'Stop rendering'); abort = () => ac.abort(); const s0 = performance.now(); try { eng.resize(1920, 1080); const b = await renderOffline({ canvas, w: 1920, h: 1080, spp: 8, signal: ac.signal, renderFrame: frameHQ, onProgress: (k) => { const el = (performance.now() - s0) / 1000, pc = Math.round(k * 100); k > .03 ? say('Rendering {0}%, about {1} min left', pc, Math.ceil(el * (1 - k) / k / 60)) : say('Rendering {0}%', pc); bar.style.transform = `scaleX(${k})`; } }); if (b) save(b, name() + '-hq.webm'); say(b ? 'Video saved.' : 'Rendering stopped.'); } catch (e) { say(e.message); } finally { busy = false; endRec(); size(); const done = current(hint); setMode(mode === 'film' ? 'view' : mode); say(...done); /* keep the result message when the mode is restored */ last = performance.now(); } };
  // 60 fps, 180-degree shutter: split a frame into n sub-frames and move camera, people and lens together
  function frameHQ(t, spp = 8) { eng.pipe.ev = exposure(t); spp = Math.round(spp * Math.min(3.5, Math.max(1, sample(t, {}).ap / .0022))); /* the wider the aperture, the more samples fill the blur disc */ eng.pipe.renderAccum(eng.sun, spp, (i, n) => { const tt = t + (i / n) / 120; SHARED.uTime.value = tt; const r = Math.sqrt((i + .5) / n), a = i * 2.39996; applyCamera(cam, tt, [Math.cos(a) * r, Math.sin(a) * r]); update(tt, 2); }); }

  function loop(now) {
    requestAnimationFrame(loop); if (busy || !pace.due(now)) return; const t0 = performance.now(), dt = Math.min(.1, (now - last) / 1000), cut = mode === 'film' && CUTS.some((c) => fly < c && fly + dt >= c); last = now; clock += dt;
    if (mode === 'film') { if (cut) eng.pipe.reset = true; fly += dt; if (fly >= DURATION) { if (abort) abort(); fly = 0; eng.pipe.reset = true; ev = null; } applyCamera(cam, fly); eng.pipe.ev = exposure(fly); bar.style.transform = `scaleX(${fly / DURATION})`; SHARED.uTime.value = fly; update(fly); }
    else { const v = views[mode], w = mode === 'walk'; v.update(dt); SHARED.uTime.value = clock; update(clock); eng.pipe.carry(v.third ? (w ? walker.me.grp.position : bird.pos) : null, w ? .62 : .42, w ? .03 : -.42, w ? 1.95 : .42, w ? .16 : bird.perched ? 0 : .38); const b = air.exposureAt(cam.position), e = metered === null ? b : air.adjust(b, metered); if (frames++ % 12 === 11 && !metering) { metering = true; eng.pipe.meterAsync().then((m) => { metered = m; }, () => {}).finally(() => { metering = false; }); } ev = ev === null ? e : ev + (e - ev) * (1 - Math.exp(-dt * 1.9)); eng.pipe.ev = ev; }
    eng.pipe.renderRealtime(eng.sun); sound.update(dt, cam, mode === 'bird' ? bird.speed : 0);
    if (!live && !qs.has('fixed')) pace.adapt(performance.now() - t0, cut || mode !== 'film'); // the resolution stays fixed while recording
  }
  addEventListener('resize', size); const curveEV = expose(); size();
  // draw one frame of every shot in advance, so buffers are filled now and not in the middle of the film
  for (const c of [0, ...CUTS]) for (const t of [c + .1, c + 3, c + 5.8]) { applyCamera(cam, t); update(t); eng.shadows.dirty = true; eng.pipe.renderRealtime(eng.sun); }
  setMode(BTN[qs.get('mode')] ? qs.get('mode') : 'view'); if (qs.get('lab') !== '1') requestAnimationFrame(loop); // ?lab=1 stops the clock, ?lab=live keeps it running

  // frames and measurements for review, only with ?audit or ?lab in the address
  if (labs) { const { Audit } = await import('./real-audit.js'); window.__lib = Object.assign(new Audit({ eng, air, world, canvas, frameHQ, update }), { pace, views, walker, bird, sound, THREE, SHARED, setMode, renderOffline, applyCamera, exposure, LiveRecorder, curveEV, col, mouse }); }
  window.__ready = true;
}
boot().catch((e) => { console.error(e.stack || e); put($('#load-label'), 'Could not open the scene. {0}', e.message); window.__fail = String(e.stack || e); });
