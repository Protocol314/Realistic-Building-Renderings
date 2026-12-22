// full-screen pass helper
import * as THREE from 'three';
const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export class FullScreen {
  constructor(renderer) {
    this.renderer = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh);
  }
  material(fragmentShader, uniforms, extra = {}) {
    return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  }
  render(mat, target, clear = false) {
    const r = this.renderer, prev = r.autoClear; r.autoClear = clear;
    this.mesh.material = mat; r.setRenderTarget(target); r.render(this.scene, this.cam); r.autoClear = prev;
  }
}
