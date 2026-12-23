// Scene and renderer: ties together the sky, shadows, baked light and the image pipeline
import * as THREE from 'three';
import { Sky } from './lib/sky.js';
import { SunShadows } from './lib/shadows.js';
import { GlobalIllumination } from './lib/gi.js';
import { Pipeline } from './lib/pipeline.js';
import { share } from './lib/materials.js';

export class Engine {
  constructor(canvas, quality) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!r.getContext().getExtension('EXT_color_buffer_float')) throw new Error('This browser or GPU does not support EXT_color_buffer_float.');
    r.getContext().getExtension('OES_texture_float_linear'); r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.shadowMap.enabled = false; r.setPixelRatio(1);
    this.q = quality; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; /* once per picture, in scenePass, not once per pass */ this.camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 6000); this.camera.layers.enable(1); this.scene.add(this.camera);
    this.sunLight = new THREE.DirectionalLight(0xffffff, 1); this.scene.add(this.sunLight, this.sunLight.target); this.sun = new THREE.Vector3(0, 1, 0);
    this.sky = new Sky(r); this.shadows = new SunShadows(r, this.scene, quality.shadow); this.gi = new GlobalIllumination(r); share(this.shadows.uniforms, this.gi.uniforms);
    this.pipe = new Pipeline(r, { scene: this.scene, camera: this.camera, shadows: this.shadows, gi: this.gi, sky: this.sky, quality });
  }
  setWorld(world) { this.world = world; this.meshes = this.pipe.meshes = world.meshes; this.batches = this.pipe.batches = world.batches; this.pipe.pre = world.pre; this.batches.prepare(); this.gi.voxelize(world.solids); }
  // compile every shader in one go (KHR_parallel_shader_compile) to shorten the first load
  async warm() {
    const r = this.renderer; this.gi.prepare(); this.scene.environment = this.sky.dummyEnv(); if (!this.pipe.w) this.resize(64, 36);
    const fs = new THREE.Scene(), geo = new THREE.PlaneGeometry(2, 2); for (const m of [this.sky.mat, this.sky.probeMat, this.sky.envMat, this.gi.mat, this.gi.accMat, ...this.pipe.materials()]) { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; fs.add(q); }
    const jobs = [r.compileAsync(fs, this.pipe.fs.cam)]; r.setRenderTarget(this.pipe.g); jobs.push(r.compileAsync(this.scene, this.camera), r.compileAsync(this.pipe.pre, this.camera));
    for (const m of this.meshes) { m.userData._mat = m.material; m.material = m.userData.depthMat; } r.setRenderTarget(this.shadows.rt); jobs.push(r.compileAsync(this.scene, this.camera), ...this.batches.scenes.slice(1).map((s) => r.compileAsync(s, this.camera))); for (const m of this.meshes) m.material = m.userData._mat; await Promise.all(jobs);
  }
  resize(w, h) { this.renderer.setSize(w, h, false); this.pipe.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
}
