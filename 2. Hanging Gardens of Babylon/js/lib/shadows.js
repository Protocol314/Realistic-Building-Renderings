// Four-cascade sun shadows (depth atlas) + PCSS penumbra
import * as THREE from 'three';

const R = [10, 38, 150, 1700];
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4();

export class SunShadows {
  constructor(renderer, scene, size) {
    this.renderer = renderer; this.scene = scene; this.cams = []; this.frame = 0; this.far = new THREE.Vector3(1e6, 0, 0);
    for (let i = 0; i < 4; i++) { const c = new THREE.OrthographicCamera(-R[i], R[i], R[i], -R[i], 0, 1); c.matrixAutoUpdate = true; this.cams.push(c); }
    this.uniforms = {
      uShadow: { value: null },
      uCsm: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) },
      uCsmInfo: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
      uPenumbra: { value: 1 },
    };
    this.setSize(size);
  }
  setSize(size) {
    this.size = size; if (this.rt) this.rt.dispose();
    const depth = new THREE.DepthTexture(size * 2, size * 2, THREE.FloatType);
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.rt = new THREE.WebGLRenderTarget(size * 2, size * 2, { depthTexture: depth, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.uniforms.uShadow.value = depth; this.dirty = true;
  }
  fit(i, center, r, sun) {
    const cam = this.cams[i], S = this.size;
    // snap to texels in light space so shadows do not shimmer as the camera moves
    cam.position.copy(sun).multiplyScalar(1); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    _m.copy(cam.matrixWorld).invert(); _v.copy(center).applyMatrix4(_m);
    const tx = 2 * r / S; _v.x = Math.round(_v.x / tx) * tx; _v.y = Math.round(_v.y / tx) * tx;
    _v.applyMatrix4(cam.matrixWorld);
    const back = i === 3 ? 2600 : 420, fwd = i === 3 ? 2600 : r * 2 + 260;
    cam.position.copy(_v).addScaledVector(sun, back); cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 0; cam.far = back + fwd;
    cam.updateProjectionMatrix(); cam.lookAt(_v); cam.updateMatrixWorld();
    const ox = (i % 2) * .5, oy = (i >> 1) * .5;
    this.uniforms.uCsm.value[i].set(.25, 0, 0, .25 + ox, 0, .25, 0, .25 + oy, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    this.uniforms.uCsmInfo.value[i].set(tx, .25 / r, cam.far, r);
  }
  render(camera, sun, meshes, all, batches) {
    const r = this.renderer; camera.getWorldDirection(_f);
    const n = this.frame++, jump = !this.last || this.last.distanceToSquared(camera.position) > 9; (this.last ||= new THREE.Vector3()).copy(camera.position); const full = all || this.dirty || jump; // after a cut every cascade belongs to the old place
    const prevAuto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt);
    for (const m of meshes) { m.userData._mat = m.material; m.material = m.userData.depthMat; }
    const S = this.size; if (!this.leaf) this.leaf = [...new Set([...meshes.map((m) => m.geometry), ...batches.list.map((b) => b.g)].filter((g) => g.userData.leaf))]; const thin = (k) => { for (const g of this.leaf) { const c = g.userData.leaf; g.setDrawRange(0, k >= 1 ? Infinity : Math.ceil(g.index.count / c * k) * c); } };
    for (let i = 0; i < 4; i++) {
      if (!full && i !== (n % 2 ? [1, 2, 1, this.far.distanceToSquared(camera.position) > 150 ? 3 : 2][(n % 8) >> 1] : 0)) continue; /* one cascade per frame, the nearest every other time and the widest only after moving on, so all frames cost the same; the matrices are frozen with them and shadows stay aligned */ if (i === 3) this.far.copy(camera.position);
      const center = camera.position.clone().addScaledVector(_f, R[i] * (i === 3 ? 0 : .72));
      this.fit(i, center, R[i], sun);
      this.rt.viewport.set((i % 2) * S, (i >> 1) * S, S, S); this.rt.scissor.copy(this.rt.viewport); this.rt.scissorTest = true;
      r.setRenderTarget(this.rt); r.clear(true, true, false);
      for (const m of meshes) m.visible = m.userData.show !== false && (m.userData.shadowMax === undefined || i <= m.userData.shadowMax) && (m.userData.shadowMin === undefined || i >= m.userData.shadowMin) && !m.userData.noShadow;
      thin((all ? [.60, .38, .22, .12] : [.42, .26, .16, .10])[i]); r.render(this.scene, this.cams[i]); batches.pick(i + 1, this.cams[i]); r.render(batches.scenes[i + 1], this.cams[i]);
    }
    thin(1); for (const m of meshes) { m.material = m.userData._mat; m.visible = m.userData.show !== false && !m.userData.shadowOnly; } // shadowOnly: your own body in first person
    this.rt.scissorTest = false; r.autoClear = prevAuto; this.dirty = false;
  }
}

export const SHADOW_GLSL = /* glsl */`
uniform highp sampler2D uShadow; uniform mat4 uCsm[4]; uniform vec4 uCsmInfo[4]; uniform float uPenumbra; uniform float uFrame;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float ignT(vec2 p){ return ign(p+5.588238*mod(uFrame,64.)); }
int csmPick(vec3 wp, out vec3 c){
  for(int i=0;i<4;i++){ c=(uCsm[i]*vec4(wp,1.)).xyz; vec2 q=(c.xy-vec2(float(i-2*(i/2)),float(i/2))*.5)*2.; if(all(greaterThan(q,vec2(.02)))&&all(lessThan(q,vec2(.98)))&&c.z<.998) return i; } /* past its far plane a cascade knows nothing: use the next one */
  return -1; }
float shadowHard(vec3 wp){ vec3 c; int i=csmPick(wp,c); if(i<0) return 1.; return textureLod(uShadow,c.xy,0.).r < c.z-.00002 ? 0.:1.; }
float sunShadow(vec3 wp, vec3 n, vec3 sun, vec2 frag){
  vec3 c; int i=csmPick(wp,c); if(i<0) return 1.;
  vec4 inf=uCsmInfo[i]; float ndl=clamp(dot(n,sun),0.,1.); float sl=sqrt(1.-ndl*ndl)/max(ndl,.12);
  vec3 p=wp+n*inf.x*(1.1+1.2*(1.-ndl)); c=(uCsm[i]*vec4(p,1.)).xyz;
  float rot=ignT(frag)*6.2831853, far=inf.z; float b0=(inf.x*.8*min(sl,5.)+.002)/far;
  vec2 lo=vec2(float(i-2*(i/2)),float(i/2))*.5+.0006, hi=lo+.4988;
  float pen=inf.x*1.35;
  if(uPenumbra>.5 && i<3){ // blocker search -> penumbra for the sun's angular diameter (0.53 degrees)
    float sr=min(.16+inf.x*2.,.5), sum=0., cnt=0.;
    for(int k=0;k<8;k++){ float f=(float(k)+.5)/8.; float a=float(k)*2.3999632+rot; vec2 o=vec2(cos(a),sin(a))*sqrt(f)*sr*inf.y;
      float z=textureLod(uShadow,clamp(c.xy+o,lo,hi),0.).r; float bb=b0+sr*sqrt(f)*min(sl,4.)/far; if(z<c.z-bb){ sum+=z; cnt+=1.; } }
    if(cnt<.5) return 1.; float dist=(c.z-sum/cnt)*far; pen=clamp(dist*.0047*1.15*uPenumbra,inf.x*1.2,.5); }
  float s=0.; const int N=14;
  for(int k=0;k<N;k++){ float f=(float(k)+.5)/float(N); float a=float(k)*2.3999632+rot; float rr=sqrt(f)*pen; vec2 o=vec2(cos(a),sin(a))*rr*inf.y;
    float z=textureLod(uShadow,clamp(c.xy+o,lo,hi),0.).r; s+= z<c.z-(b0+rr*min(sl,4.)*.9/far) ? 0.:1.; }
  return s/float(N); }
`;
