// Render pipeline: MRT G-buffer -> GTAO -> SSR -> volumetric light / aerial perspective -> TAA (real time) or sub-frame accumulation (recording) -> bloom -> film camera post
import * as THREE from 'three';
import { where } from './config.js';
import { FullScreen } from './fullscreen.js';
import { SHADOW_GLSL } from './shadows.js';
import { GI_GLSL } from './gi.js';
import { SKY_LOOKUP } from './sky.js';
import { SHARED } from './materials.js';

const HF = THREE.HalfFloatType, NEAR = THREE.NearestFilter, LIN = THREE.LinearFilter;
const COMMON = /* glsl */`
precision highp float; precision highp sampler2D; precision highp sampler3D; varying vec2 vUv;
uniform sampler2D tDepth; uniform mat4 uInvProj, uInvView, uProj; uniform vec2 uRes; uniform vec3 uCam;
vec3 viewPos(vec2 uv, float d){ vec4 p=uInvProj*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }
float depthAt(vec2 uv){ return textureLod(tDepth,uv,0.).r; }
`;
const IGN = `float ign2(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;

const AO = /* glsl */`${COMMON}${IGN}
uniform sampler2D tNrm; uniform float uFrameN, uSlices; const float PI=3.14159265;
// GTAO (horizon based): contact shadows and crevice shading
void main(){
  float d=depthAt(vUv); if(d>=1.){ gl_FragColor=vec4(1.); return; }
  vec3 P=viewPos(vUv,d), V=normalize(-P), N=normalize(texture(tNrm,vUv).xyz); float n0=ign2(gl_FragCoord.xy+5.588238*mod(uFrameN,64.)), n1=fract(n0*7.13+.37*mod(uFrameN,8.));
  float radius=1.35; float pix=radius*uProj[1][1]*.5*uRes.y/max(-P.z,.05); pix=clamp(pix,4.,uRes.y*.32); float vis=0.; int SL=int(uSlices);
  for(int s=0;s<SL;s++){ float phi=(float(s)+n0)*PI/float(SL); vec2 om=vec2(cos(phi),sin(phi)); vec3 D=vec3(om,0.); vec3 oD=D-dot(D,V)*V; vec3 ax=normalize(cross(D,V)); vec3 pn=N-ax*dot(N,ax); float pl=length(pn); float sg=sign(dot(oD,pn)); float cn=clamp(dot(pn,V)/max(pl,1e-4),0.,1.); float n=sg*acos(cn);
    float h[2]; for(int sd=0;sd<2;sd++){ float low=cos(n+(sd==0?-1.:1.)*PI*.5); float hc=low; const int ST=6;
      for(int k=0;k<ST;k++){ float t=(float(k)+n1)/float(ST); t*=t; vec2 off=(sd==0?-1.:1.)*om*(t*pix+1.2)/uRes; vec2 q=vUv+off; if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))) break; vec3 S=viewPos(q,depthAt(q))-P; float l=length(S); float c=dot(S/max(l,1e-5),V); float w=clamp(1.-(l/radius)*(l/radius),0.,1.); hc=max(hc,mix(low,c,w)); }
      h[sd]=hc; }
    float h0=-acos(clamp(h[0],-1.,1.)), h1=acos(clamp(h[1],-1.,1.)); h0=n+max(h0-n,-PI*.5); h1=n+min(h1-n,PI*.5);
    vis+=pl*.25*((cn+2.*h0*sin(n)-cos(2.*h0-n))+(cn+2.*h1*sin(n)-cos(2.*h1-n))); }
  gl_FragColor=vec4(clamp(vis/float(SL),0.,1.),-P.z,0.,1.); }`;

const AOBLUR = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uRes;
void main(){ vec2 c=texture2D(tAO,vUv).rg; float s=0.,w=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 t=texture2D(tAO,vUv+vec2(x,y)/uRes).rg; float k=exp(-abs(t.g-c.g)/(.012*c.g+.004))*exp(-float(x*x+y*y)*.18); s+=t.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`;

const SSR = /* glsl */`${COMMON}${IGN}
uniform sampler2D tNrm,tCol,tInd; uniform float uFrameN,uMaxR;
void main(){ gl_FragColor=vec4(0.); float d=depthAt(vUv); if(d>=1.) return; vec4 nr=texture(tNrm,vUv); float refl=texture(tInd,vUv).a; if(nr.w>.62||refl<.004) return;
  vec3 P=viewPos(vUv,d), N=normalize(nr.xyz), V=normalize(P); float a=nr.w*nr.w; vec2 xi=vec2(ign2(gl_FragCoord.xy+5.588238*mod(uFrameN,64.)),ign2(gl_FragCoord.yx+vec2(47.,13.)+3.1*mod(uFrameN,64.)));
  float ph=6.2831853*xi.x, ct=sqrt((1.-xi.y*.85)/(1.+(a*a-1.)*xi.y*.85)), st=sqrt(max(0.,1.-ct*ct)); vec3 up=abs(N.z)<.99?vec3(0,0,1):vec3(1,0,0); vec3 T=normalize(cross(up,N)),B=cross(N,T); vec3 H=normalize(T*st*cos(ph)+B*st*sin(ph)+N*ct); vec3 R=reflect(V,H); if(dot(R,N)<=0.) return;
  float len=(.10-P.z*.0045)*(1.+xi.x), t=len; vec3 q=P+N*(.01-P.z*.0014); float prev=0.; const int S=36;
  for(int i=0;i<S;i++){ vec3 p=q+R*t; if(p.z>-.05) return; vec4 c=uProj*vec4(p,1.); vec2 uv=c.xy/c.w*.5+.5; if(uv.y<0.||uv.y>1.||uv.x<-.35||uv.x>1.35) return; float ox=max(-uv.x,uv.x-1.); if(ox>0.) uv.x=uv.x<0.?-uv.x:2.-uv.x; /* past the edge of the picture: mirror what is there, which beats a hole */
    float sd=depthAt(uv); float sz=viewPos(uv,sd).z; float dz=sz-p.z; float th=max(.25,(t-prev)*1.3);
    if(dz>0.&&dz<th&&sd<1.){ float lo=prev,hi=t; for(int k=0;k<5;k++){ float m=(lo+hi)*.5; vec3 pm=q+R*m; vec4 cm=uProj*vec4(pm,1.); vec2 um=cm.xy/cm.w*.5+.5; float zm=viewPos(um,depthAt(um)).z; if(zm>pm.z){ hi=m; uv=um; } else lo=m; }
      float ey=smoothstep(0.,.08,uv.y)*smoothstep(0.,.08,1.-uv.y); float f=ey*smoothstep(.35,.10,ox)*(1.-smoothstep(.45,.62,nr.w)); vec3 cc=texture(tCol,uv).rgb+texture(tInd,uv).rgb; cc*=min(1.,uMaxR/max(max(cc.r,max(cc.g,cc.b)),1e-4)); gl_FragColor=vec4(cc,f); return; }
    prev=t; t*=1.17; t+=len*.35; } }`;

const VOL = /* glsl */`${COMMON}
uniform vec3 uSunDirW,uSunE; uniform float uSteps; uniform float uDust; uniform float uTime; uniform sampler2D uNoise;
${SHADOW_GLSL}${GI_GLSL}
// scattering by indoor dust: integrate along the shadow map -> shafts of light from the windows
void main(){ float d=depthAt(vUv); vec3 V=viewPos(vUv,min(d,.99999)); vec3 W=(uInvView*vec4(V,1.)).xyz; vec3 r=W-uCam; float L=length(r); r/=L; L=min(L,60.);
  vec3 S=vec3(0.); float T=1.; int N=int(uSteps); float j=ignT(gl_FragCoord.xy); float c=dot(r,uSunDirW); float g=.62; float ph=mix(.0796,(1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5)),.7); float prev=0.;
  for(int i=0;i<N;i++){ float f=(float(i)+j)/float(N); float t=L*f; float ds=L/float(N); vec3 p=uCam+r*t;
    float in1=inV1(p)?1.:0.;
    float n=texture(uNoise,p.xz*.045+vec2(uTime*.004,p.y*.05)).g*.6+texture(uNoise,p.xy*.11-uTime*.006).b*.4; float den=uDust*mix(.0007*exp(-max(p.y,0.)*.045),.0062,in1)*(.35+1.3*n);
    if(den<=0.) continue; float sh=shadowHard(p); GiS s=giSample(p,vec3(0.)); vec3 amb=vec3(s.r.x,s.g.x,s.b.x)*s.w;
    vec3 li=uSunE*sh*ph*1.95+amb*.27; float a=1.-exp(-den*ds); S+=T*li*a*.96; T*=1.-a; }
  gl_FragColor=vec4(S,T); }`;

const COMP = /* glsl */`${COMMON}${SKY_LOOKUP}
uniform sampler2D tCol,tInd,tNrm,tSpc,tAO,tSSR,tVol,uSky; uniform vec3 uSunDirW,uSunE; uniform float uHazeK,uStars; uniform vec2 uVolRes;
float hs(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 stars(vec3 d){ vec3 s=vec3(0.); vec3 q=d*170.; vec3 c=floor(q); float h=hs(c); if(h>.985){ vec3 o=vec3(hs(c+7.),hs(c+13.),hs(c+29.))*.6+.2; float r=length(q-c-o); float m=pow(hs(c+41.),6.); s=mix(vec3(1.,.82,.62),vec3(.75,.86,1.),hs(c+53.))*(.10+1.6*m)*exp(-r*r*mix(90.,40.,m)); } return s; }
vec3 aoMB(float ao, vec3 al){ vec3 a=2.0404*al-.3324,b=-4.7951*al+.6417,c=2.7552*al+.6903; return max(vec3(ao),((ao*a+b)*ao+c)*ao); }
void main(){ float d=depthAt(vUv); vec3 V=viewPos(vUv,min(d,.9999999)); vec3 W=(uInvView*vec4(V,1.)).xyz; vec3 r=normalize(W-uCam); vec3 col; float dist=length(V);
  // volumetric light: depth-aware upsampling
  vec4 vol=vec4(0.); float ws=0.; float zc=-V.z; for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec2 q=(floor(vUv*uVolRes-.5)+vec2(x,y)+.5)/uVolRes; float z=-viewPos(q,min(depthAt(q),.9999999)).z; float w=1./(.05+abs(z-zc)/max(zc,.1)); vol+=texture(tVol,q)*w; ws+=w; } vol/=ws;
  if(d>=1.){ vec3 sk=textureLod(uSky,skyUV(vec3(r.x,max(r.y,.0005),r.z)),0.).rgb; float c=dot(r,uSunDirW); float s=smoothstep(.9999830,.9999915,c); float lim=sqrt(clamp((c-.999983)/.000017,0.,1.)); col=sk+uSunE*s*(.4+.6*lim)*900.+stars(r)*uStars*smoothstep(.02,.35,r.y); col=col*vol.a+vol.rgb; gl_FragColor=vec4(min(col,vec3(3000.)),1.); return; }
  vec4 c0=texture(tCol,vUv), c1=texture(tInd,vUv), c3=texture(tSpc,vUv), nr=texture(tNrm,vUv); float ao=texture(tAO,vUv).r; vec3 al=vec3(c3.a);
  float nv=clamp(dot(normalize(nr.xyz),normalize(-V)),0.,1.); float so=clamp(pow(nv+ao,exp2(-16.*nr.w-1.))-1.+ao,0.,1.); vec4 ss=texture(tSSR,vUv); vec3 spec=mix(c3.rgb*so,ss.rgb*c1.a,ss.a);
  col=c0.rgb+c1.rgb*mix(vec3(ao),aoMB(ao,al),.6)+spec;
  // aerial perspective: extinction by distance and altitude plus sky in-scatter
  float hA=max(uCam.y,0.), hB=max(W.y,0.); float hm=exp(-.5*(hA+hB)/900.); vec3 beta=vec3(1.06,1.18,1.45)*uHazeK*hm; vec3 T=exp(-beta*max(0.,dist-8.));
  vec3 fd=normalize(vec3(r.x,max(r.y,0.)*.5+.03,r.z)); vec3 fc=textureLod(uSky,skyUV(fd),4.).rgb*.92; col=col*T+fc*(1.-T);
  col=col*vol.a+vol.rgb; gl_FragColor=vec4(min(max(col,vec3(0.)),vec3(400.)),1.); }`;

const TAA = /* glsl */`${COMMON}
uniform sampler2D tCur,tHist; uniform mat4 uPrevVP; uniform vec2 uJit; uniform float uReset,uStill; uniform vec4 uOwn; uniform vec3 uOwnD; uniform vec2 uOwnY; uniform float uOwnK;
vec3 y(vec3 c){ return vec3(.25*c.r+.5*c.g+.25*c.b,.5*c.r-.5*c.b,-.25*c.r+.5*c.g-.25*c.b); } vec3 iy(vec3 c){ return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z); }
vec3 tm(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 itm(vec3 c){ return c/max(1e-4,1.-max(c.r,max(c.g,c.b))); }
vec3 hist(vec2 uv){ vec2 p=uv*uRes, c=floor(p-.5)+.5, f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f); vec2 w12=w1+w2; vec2 a=(c-1.)/uRes,b=(c+w2/w12)/uRes,e=(c+2.)/uRes;
  vec4 r=vec4(texture(tHist,vec2(b.x,a.y)).rgb,1.)*w12.x*w0.y+vec4(texture(tHist,vec2(a.x,b.y)).rgb,1.)*w0.x*w12.y+vec4(texture(tHist,b).rgb,1.)*w12.x*w12.y+vec4(texture(tHist,vec2(e.x,b.y)).rgb,1.)*w3.x*w12.y+vec4(texture(tHist,vec2(b.x,e.y)).rgb,1.)*w12.x*w3.y; return max(r.rgb/r.a,0.); }
void main(){ vec2 px=1./uRes; vec3 cur=tm(texture(tCur,vUv).rgb); if(uReset>.5){ gl_FragColor=vec4(itm(cur),1.); return; }
  float d=1.; vec2 bo=vec2(0.); vec3 m1=vec3(0.),m2=vec3(0.),mn=vec3(9.),mx=vec3(-9.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 q=vUv+vec2(i,j)*px; vec3 c=y(tm(texture(tCur,q).rgb)); m1+=c; m2+=c*c; mn=min(mn,c); mx=max(mx,c); float z=depthAt(q); if(z<d){ d=z; bo=vec2(i,j)*px; } }
  vec3 W=(uInvView*vec4(viewPos(vUv+bo,d),1.)).xyz; float own=0.; { vec3 q=W-uOwn.xyz; if(length(q.xz)<uOwn.w&&q.y>uOwnY.x&&q.y<uOwnY.y){ W-=uOwnD; own=uOwnK; } else if(uOwnK>.3){ /* where beating wings were a moment ago */ vec3 o=uInvView[3].xyz,r=normalize(W-o),e=uOwn.xyz-o; e-=r*max(0.,dot(e,r)); own=uOwnK*(1.-smoothstep(.85,1.,length(e)/uOwn.w)); } } /* your own figure moves with the camera */ vec4 p=uPrevVP*vec4(W,1.); vec2 pv=p.xy/p.w*.5+.5; vec2 vel=(vUv+bo)-pv; vec2 h=vUv-vel; if(any(lessThan(h,vec2(0.)))||any(greaterThan(h,vec2(1.)))){ gl_FragColor=vec4(itm(cur),1.); return; }
  m1/=9.; m2/=9.; vec3 sg=sqrt(max(vec3(0.),m2-m1*m1)); float g=mix(1.25,6.,uStill); vec3 a=mix(max(mn,m1-g*sg),m1-g*sg,uStill),b=mix(min(mx,m1+g*sg),m1+g*sg,uStill); vec3 hh=y(tm(hist(h))); vec3 ce=(a+b)*.5,ex=(b-a)*.5+1e-4; vec3 v=hh-ce; vec3 u=abs(v/ex); float mu=max(u.x,max(u.y,u.z)); if(mu>1.) hh=ce+v/mu;
  float k=mix(.085,.035,uStill)+clamp(length(vel*uRes)*.004,0.,.12); gl_FragColor=vec4(itm(iy(mix(hh,y(cur),max(k,own)))),1.); }`;

const ACC = `precision highp float; varying vec2 vUv; uniform sampler2D tCur; uniform float uW; void main(){ vec3 c=texture2D(tCur,vUv).rgb; float m=max(c.r,max(c.g,c.b)); c*=min(1.,90./max(m,1e-4)); gl_FragColor=vec4(c*uW,uW); }`;
const NORM = `precision highp float; varying vec2 vUv; uniform sampler2D tCur; void main(){ vec4 c=texture2D(tCur,vUv); gl_FragColor=vec4(c.rgb/max(c.a,1e-5),1.); }`;
const DOWN = `precision highp float; varying vec2 vUv; uniform sampler2D tCur; uniform vec2 uPx; uniform float uFirst; vec3 s(vec2 o){ vec3 c=texture2D(tCur,vUv+o*uPx).rgb; if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c/=1.+l*.02; } return c; }
void main(){ vec3 c=s(vec2(0.))*.125; c+=(s(vec2(-2,2))+s(vec2(2,2))+s(vec2(-2,-2))+s(vec2(2,-2)))*.03125; c+=(s(vec2(0,2))+s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2)))*.0625; c+=(s(vec2(-1,1))+s(vec2(1,1))+s(vec2(-1,-1))+s(vec2(1,-1)))*.125; gl_FragColor=vec4(c,1.); }`;
const UP = `precision highp float; varying vec2 vUv; uniform sampler2D tCur; uniform vec2 uPx; uniform float uK; void main(){ vec3 c=vec3(0.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ float w=(i==0?2.:1.)*(j==0?2.:1.); c+=w*texture2D(tCur,vUv+vec2(i,j)*uPx).rgb; } gl_FragColor=vec4(c/16.*uK,1.); }`;

const FINAL = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tCol,tBloom,tHal; uniform vec2 uRes; uniform vec3 uWB; uniform float uEV,uGrain,uSeedG,uAspect,uSoft,uFade;
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// sensor / film grain: blend per-pixel noise slightly with its neighbours; with no lattice interpolation, no woven pattern appears
float wn(vec2 p){ return h12(p)+h12(p+vec2(71.7,33.1))-1.; }
float gn(vec2 p){ return (wn(p)*1.+(wn(p+vec2(1,0))+wn(p-vec2(1,0))+wn(p+vec2(0,1))+wn(p-vec2(0,1)))*.45+(wn(p+vec2(1,1))+wn(p-vec2(1,1)))*.18)*.70; }
vec3 aces(vec3 c){ const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c=A*c; vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081; return clamp(B*(a/b),0.,1.); }
vec3 srgb(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(.41666))-.055,step(.0031308,c)); }
vec3 tap(vec2 uv){ return texture2D(tCol,uv).rgb; }
// lens MTF: real footage is not sharp at the pixel level
vec3 soft(vec2 uv, float k){ vec2 p=k/uRes; return tap(uv)*.36+(tap(uv+vec2(p.x,0.))+tap(uv-vec2(p.x,0.))+tap(uv+vec2(0.,p.y))+tap(uv-vec2(0.,p.y)))*.12+(tap(uv+p)+tap(uv-p)+tap(uv+vec2(p.x,-p.y))+tap(uv+vec2(-p.x,p.y)))*.04; }
void main(){ vec2 c=vUv-.5; vec2 ca=c*vec2(uAspect,1.); float r2=dot(ca,ca); vec2 uv=.5+c*(1.-.021+.018*r2); float edge=uSoft*(.75+1.5*r2);
  float k=.00055*r2*2.2; vec3 col; col.g=soft(uv,edge).g; col.r=soft(uv+c*k,edge).r; col.b=soft(uv-c*k*1.2,edge).b;
  vec3 bl=texture2D(tBloom,uv).rgb; vec3 ha=texture2D(tHal,uv).rgb; col=mix(col,bl,.072); col+=ha*vec3(.034,.012,.004);
  float vg=1./pow(1.+r2*.42,2.); col*=mix(1.,vg,.6); col*=exp2(uEV)*uWB;
  // print tone: slightly cool shadows, warm highlights, saturation easing off in the highlights
  float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l),col,.86); { float bl=smoothstep(.0,.5,(col.b-max(col.r,col.g*.9))/max(l,1e-3)); col=mix(col,vec3(l)*vec3(.93,1.0,1.10),bl*.30); } col*=mix(vec3(.965,1.,1.045),vec3(1.02,1.,.965),smoothstep(.02,.7,l));
  col=aces(col*1.05); col=mix(col,col*col*(3.-2.*col),.16); /* film contrast */ col=col*(1.-.004)+vec3(.0014,.0015,.0018); 
  vec2 gp=floor(gl_FragCoord.xy), sd=floor(vec2(uSeedG*17.13,uSeedG*9.71)); float gm=gn(gp+sd); vec3 g=vec3(gn(gp+sd+191.),gn(gp+sd+431.),gn(gp+sd+677.)); float L=dot(col,vec3(.299,.587,.114)); float amp=uGrain*(.30+1.0*sqrt(L)*(1.-L*.85)); vec3 o=srgb(col)+(gm*.8+g*.40)*amp; o+=(h12(gl_FragCoord.xy+sd)-.5)/255.; gl_FragColor=vec4(clamp(o,0.,1.)*uFade,1.); }`;

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export class Pipeline {
  constructor(renderer, { scene, camera, shadows, gi, sky, quality }) {
    Object.assign(this, { renderer, scene, camera, shadows, gi, sky, q: quality }); this.fs = new FullScreen(renderer); this.frame = 0; this.ev = 0; this.haze = 1 / 11000; this.grain = .017; this.dust = 1; this.soft = .42; this.fade = 1;
    const v = (x) => ({ value: x }); const cu = this.cu = { tDepth: v(null), uInvProj: v(new THREE.Matrix4()), uInvView: v(new THREE.Matrix4()), uProj: v(new THREE.Matrix4()), uRes: v(new THREE.Vector2()), uCam: v(new THREE.Vector3()), uFrameN: v(0) };
    const F = (f, u, e) => this.fs.material(f, { ...cu, ...u }, e); const S = { ...shadows.uniforms, ...gi.uniforms, uFrame: SHARED.uFrame, uSunDirW: SHARED.uSunDirW, uSunE: SHARED.uSunE, uNoise: SHARED.uNoise, uTime: SHARED.uTime };
    this.mAO = F(AO, { tNrm: v(null), uSlices: v(quality.aoSlices) }); this.mBlur = F(AOBLUR, { tAO: v(null) }); this.mSSR = F(SSR, { tNrm: v(null), tCol: v(null), tInd: v(null), uMaxR: v(4) }); this.mVol = F(VOL, { ...S, uSteps: v(quality.vol), uDust: v(1) });
    this.mComp = F(COMP, { ...S, tCol: v(null), tInd: v(null), tNrm: v(null), tSpc: v(null), tAO: v(null), tSSR: v(null), tVol: v(null), uSky: v(sky.target.texture), uHazeK: v(0), uStars: v(0), uVolRes: v(new THREE.Vector2()) });
    this.mTAA = F(TAA, { tCur: v(null), tHist: v(null), uPrevVP: v(new THREE.Matrix4()), uJit: v(new THREE.Vector2()), uReset: v(1), uStill: v(0), uOwn: v(new THREE.Vector4()), uOwnD: v(new THREE.Vector3()), uOwnY: v(new THREE.Vector2()), uOwnK: v(0) });
    this.mAcc = F(ACC, { tCur: v(null), uW: v(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true }); this.mNorm = F(NORM, { tCur: v(null) });
    this.mDown = F(DOWN, { tCur: v(null), uPx: v(new THREE.Vector2()), uFirst: v(0) }); this.mUp = F(UP, { tCur: v(null), uPx: v(new THREE.Vector2()), uK: v(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.mFinal = F(FINAL, { tCol: v(null), tBloom: v(null), tHal: v(null), uEV: v(0), uWB: v(new THREE.Vector3(1, 1, 1)), uGrain: v(.05), uSeedG: v(0), uAspect: v(1.78), uSoft: v(.42), uFade: v(1) });
    this.vp = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.lastCam = new THREE.Matrix4(); this.reset = true;
  }
  setSize(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; for (const t of this.all || []) t.dispose();
    const mk = (W, H, o = {}) => new THREE.WebGLRenderTarget(W, H, { type: HF, format: THREE.RGBAFormat, depthBuffer: false, minFilter: LIN, magFilter: LIN, ...o });
    const depth = new THREE.DepthTexture(w, h, THREE.FloatType); depth.minFilter = depth.magFilter = NEAR;
    this.g = mk(w, h, { count: 4, depthBuffer: true, depthTexture: depth, minFilter: NEAR, magFilter: NEAR }); this.g.textures[0].minFilter = this.g.textures[0].magFilter = LIN; this.g.textures[1].minFilter = this.g.textures[1].magFilter = LIN;
    this.ao = mk(w, h, { minFilter: NEAR, magFilter: NEAR }); this.ao2 = mk(w, h); this.ssr = mk(w, h); const vw = Math.ceil(w / 2), vh = Math.ceil(h / 2); this.vol = mk(vw, vh); this.hdr = mk(w, h); this.h0 = mk(w, h); this.h1 = mk(w, h); this.acc = mk(w, h, { type: THREE.FloatType }); this.res = mk(w, h);
    this.bl = []; let bw = w, bh = h; for (let i = 0; i < 7 && bh > 12; i++) { bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2); this.bl.push(mk(bw, bh)); } this.blu = this.bl.map(b => mk(b.width, b.height));
    this.all = [this.g, this.ao, this.ao2, this.ssr, this.vol, this.hdr, this.h0, this.h1, this.acc, this.res, ...this.bl, ...this.blu]; this.cu.uRes.value.set(w, h); this.mComp.uniforms.uVolRes.value.set(vw, vh); this.reset = true;
  }
  materials() { return [this.mAO, this.mBlur, this.mSSR, this.mVol, this.mComp, this.mTAA, this.mAcc, this.mNorm, this.mDown, this.mUp, this.mFinal]; }
  jitter(i) { const c = this.camera; c.setViewOffset(this.w, this.h, halton(i % 64 + 1, 2) - .5, halton(i % 64 + 1, 3) - .5, this.w, this.h); }
  // render the scene once -> this.hdr
  scenePass(sun, opts = {}) {
    const r = this.renderer, c = this.camera, f = this.frame++; SHARED.uFrame.value = f; this.cu.uFrameN.value = f; this.scene.updateMatrixWorld(); this.scene.userData.tick = f;
    this.shadows.render(c, sun, this.meshes, opts.all, this.batches); this.batches.pick(0, c);
    this.jitter(f); r.setRenderTarget(this.g); r.setClearColor(0, 0); r.clear(); { const a = r.autoClear, D = this.preMats ||= [...new Set(this.pre.children.map((m) => m.material))]; r.autoClear = false; for (const m of D) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = 1; } r.render(this.pre, c); for (const m of D) m.polygonOffset = false; r.render(this.scene, c); r.autoClear = a; } c.clearViewOffset();
    // use the jittered projection matrix for reconstruction
    this.jitter(f); const u = this.cu; u.tDepth.value = this.g.depthTexture; u.uProj.value.copy(c.projectionMatrix); u.uInvProj.value.copy(c.projectionMatrixInverse); u.uInvView.value.copy(c.matrixWorld); u.uCam.value.setFromMatrixPosition(c.matrixWorld); c.clearViewOffset(); c.updateProjectionMatrix();
    const [t0, t1, t2, t3] = this.g.textures; const fs = this.fs;
    this.mAO.uniforms.tNrm.value = t2; fs.render(this.mAO, this.ao); this.mBlur.uniforms.tAO.value = this.ao.texture; fs.render(this.mBlur, this.ao2);
    const s = this.mSSR.uniforms; s.tNrm.value = t2; s.tCol.value = t0; s.tInd.value = t1; s.uMaxR.value = 1.6 * 2 ** -this.ev; if (this.q.ssr) fs.render(this.mSSR, this.ssr);
    this.mVol.uniforms.uDust.value = this.dust; fs.render(this.mVol, this.vol);
    const m = this.mComp.uniforms; m.tCol.value = t0; m.tInd.value = t1; m.tNrm.value = t2; m.tSpc.value = t3; m.tAO.value = this.ao2.texture; m.tSSR.value = this.ssr.texture; m.tVol.value = this.vol.texture; m.uHazeK.value = this.haze; m.uStars.value = this.stars || 0; fs.render(this.mComp, this.hdr);
  }
  renderRealtime(sun) { this.mAO.uniforms.uSlices.value = Math.min(2, this.q.aoSlices); this.mVol.uniforms.uSteps.value = Math.min(16, this.q.vol);
    const c = this.camera; c.updateMatrixWorld(); const still = this.lastCam.equals(c.matrixWorld); this.lastCam.copy(c.matrixWorld);
    this.scenePass(sun); this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const u = this.mTAA.uniforms; u.tCur.value = this.hdr.texture; u.tHist.value = this.h0.texture; u.uPrevVP.value.copy(this.reset ? this.vp : this.prevVP); u.uReset.value = this.reset ? 1 : 0; u.uStill.value = still ? 1 : 0; this.fs.render(this.mTAA, this.h1); [this.h0, this.h1] = [this.h1, this.h0]; this.prevVP.copy(this.vp); this.reset = false; this.finish(this.h0.texture, null);
  }
  // Sub-frame accumulation: step(i, n) changes camera, time and lens position for each sample
  renderAccum(sun, n, step) { this.mAO.uniforms.uSlices.value = this.q.aoSlices; this.mVol.uniforms.uSteps.value = this.q.vol;
    const r = this.renderer; r.setRenderTarget(this.acc); r.setClearColor(0, 0); r.clear(); const s = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(); a.crossVectors(sun, new THREE.Vector3(0, 1, 0)).normalize(); b.crossVectors(sun, a); this.shadows.uniforms.uPenumbra.value = .82; /* integrate part of the solar disc by jittering the light and the rest with PCSS, which removes banding */
    for (let i = 0; i < n; i++) { step?.(i, n); const rr = Math.sqrt(halton(i + 1, 5)) * .0047 * .57, t = halton(i + 1, 7) * 6.2831853; s.copy(sun).addScaledVector(a, rr * Math.cos(t)).addScaledVector(b, rr * Math.sin(t)).normalize(); this.scenePass(s, { all: n > 8 ? (i % 2 === 0) : true }); this.mAcc.uniforms.tCur.value = this.hdr.texture; this.fs.render(this.mAcc, this.acc); }
    this.shadows.uniforms.uPenumbra.value = 1; this.mNorm.uniforms.tCur.value = this.acc.texture; this.fs.render(this.mNorm, this.res); this.reset = true; this.finish(this.res.texture, null);
  }
  // third person: where your own figure is, so its history follows it instead of smearing over the background; k keeps less history for quick limbs
  carry(p, r = 0, y0 = 0, y1 = 0, k = 0) { const u = this.mTAA.uniforms, o = u.uOwn.value; if (p && o.w) u.uOwnD.value.set(p.x - o.x, p.y - o.y, p.z - o.z); else u.uOwnD.value.set(0, 0, 0); p ? o.set(p.x, p.y, p.z, r) : o.set(0, 0, 0, 0); u.uOwnY.value.set(y0, y1); u.uOwnK.value = k; }
  // Metering: read the smallest bloom level and take a centre-weighted log-average luminance
  meterTarget() { return this.bl[this.bl.length - 1]; }
  static logAvg(buf, w, h) { let s = 0, q = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, f = THREE.DataUtils.fromHalfFloat, l = .2126 * f(buf[o]) + .7152 * f(buf[o + 1]) + .0722 * f(buf[o + 2]); const u = (x + .5) / w - .5, v = (y + .5) / h - .46, k = Math.exp(-(u * u * 5 + v * v * 7)); s += k * Math.log2(l + 1e-4); q += k; } return s / q; }
  meter() { const t = this.meterTarget(), b = new Uint16Array(t.width * t.height * 4); this.renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); return Pipeline.logAvg(b, t.width, t.height); }
  async meterAsync() { const t = this.meterTarget(), w = t.width, h = t.height, b = new Uint16Array(w * h * 4); await this.renderer.readRenderTargetPixelsAsync(t, 0, 0, w, h, b); return Pipeline.logAvg(b, w, h); }
  finish(tex, target) {
    const fs = this.fs, d = this.mDown.uniforms, u = this.mUp.uniforms; let src = tex, W = this.w, H = this.h;
    this.bl.forEach((b, i) => { d.tCur.value = src; d.uPx.value.set(1 / W, 1 / H); d.uFirst.value = i ? 0 : 1; fs.render(this.mDown, b); src = b.texture; W = b.width; H = b.height; });
    const n = this.bl.length; const copy = this.mNorm; const wt = [.34, .24, .16, .11, .08, .05, .04];
    for (let i = n - 1; i >= 0; i--) { const t = this.blu[i]; this.renderer.setRenderTarget(t); this.renderer.setClearColor(0, 0); this.renderer.clear(); u.tCur.value = this.bl[i].texture; u.uPx.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); u.uK.value = wt[i]; fs.render(this.mUp, t); if (i < n - 1) { u.tCur.value = this.blu[i + 1].texture; u.uPx.value.set(1 / this.blu[i + 1].width, 1 / this.blu[i + 1].height); u.uK.value = 1; fs.render(this.mUp, t); } }
    const m = this.mFinal.uniforms; m.tCol.value = tex; m.tBloom.value = this.blu[0].texture; m.tHal.value = this.bl[Math.min(2, n - 1)].texture; m.uEV.value = this.ev; { /* white balance follows the light indoors, as it would on set */ const { room, gallery } = where(this.camera.position), k = Math.min(1, room + .45 * gallery); m.uWB.value.set(1 - .09 * k, 1, 1 + .20 * k); } m.uGrain.value = this.grain; m.uSeedG.value = this.frame % 977; m.uAspect.value = this.w / this.h; m.uSoft.value = this.soft; m.uFade.value = this.fade; fs.render(this.mFinal, target);
  }
}
