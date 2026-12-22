// Extends MeshStandardMaterial / MeshPhysicalMaterial with:
// - cascaded sun shadows, probe GI, indoor specular occlusion
// - procedural weathering in world space (block joints, rain streaks, dust, grime, cracks)
// - direct / indirect / normal / indirect specular written to separate MRT targets, so post-processing can composite AO and SSR correctly
import * as THREE from 'three';
import { SHADOW_GLSL } from './shadows.js';
import { GI_GLSL } from './gi.js';

export const SHARED = {
  uTime: { value: 0 }, uFrame: { value: 0 }, uSunDirW: { value: new THREE.Vector3(0, 1, 0) }, uSunE: { value: new THREE.Color() },
  uNoise: { value: null }, uWind: { value: 1 },
  uLampPos: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uPpl: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1e4, 0, 0)) }, uDesk: { value: Array.from({ length: 6 }, () => new THREE.Vector4(1e4, 0, 1, 0)) }, uLampTab: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uLampCol: { value: new THREE.Color() },
};
export function share(...sets) { for (const s of sets) Object.assign(SHARED, s); }

const VPARS = /* glsl */`
varying vec3 vWP; varying vec3 vWN; varying float vInst; varying vec2 vUvM;
uniform float uTime, uWind;
#ifdef WIND
attribute float aSway;
vec3 windOff(vec3 wp, float s){ float g=.6+.4*sin(uTime*.37+wp.x*.05)+.3*sin(uTime*.83+wp.z*.09); return uWind*g*s*vec3(sin(uTime*1.3+wp.x*.6+wp.y*.4)*.6+.5, sin(uTime*2.1+wp.x*1.3+wp.z)*.22, sin(uTime*1.7+wp.z*.7+wp.y*.5)*.45); }
#endif
`;
const VMAIN = /* glsl */`
vec4 wp_=vec4(transformed,1.); vec3 wn_=objectNormal; vInst=0.;
#ifdef USE_INSTANCING
  wp_=instanceMatrix*wp_; wn_=mat3(instanceMatrix)*wn_; vInst=fract(dot(instanceMatrix[3].xyz,vec3(.731,1.37,.913))*3.17);
#endif
wp_=modelMatrix*wp_; vWN=normalize(mat3(modelMatrix)*wn_); vUvM=uv;
#ifdef WIND
  wp_.xyz+=windOff(wp_.xyz,aSway);
#endif
vWP=wp_.xyz;
vec4 mvPosition=viewMatrix*wp_; gl_Position=projectionMatrix*mvPosition;
`;

const FPARS = /* glsl */`
layout(location=1) out highp vec4 gInd; layout(location=2) out highp vec4 gNrm; layout(location=3) out highp vec4 gSpc;
varying vec3 vWP; varying vec3 vWN; varying float vInst; varying vec2 vUvM;
uniform vec3 uSunDirW; uniform sampler2D uNoise; uniform vec4 uLampPos[8],uLampTab[8],uDesk[6]; uniform vec3 uPpl[8]; uniform vec3 uLampCol; uniform float uTime;
uniform sampler2D uAlb, uNrm; uniform vec4 uMat; /* x: 1/tile size, y: normal strength, z: roughness offset, w: colour contrast */
uniform vec4 uBlock; /* block length, height, joint width, per-block colour variation */
uniform vec4 uAge;   /* rain streaks, floor grime, dust, cracks */
uniform vec4 uLevel; /* base floor y, eaves y, hand grime, polish wear */
uniform vec3 uTint, uStain; uniform float uTransl; uniform vec3 uTranslCol;
${SHADOW_GLSL}${GI_GLSL}
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 h23(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float gSh=1.; /* shadow of the small steps between stones */
vec3 nz(vec2 p){ return texture2D(uNoise,p).rgb; }
struct Surf{ vec3 alb; vec3 n; float rgh; float ao; };
`;

// stone / plaster surface projected in world space
const SURF_WORLD = /* glsl */`
vec3 gBh=vec3(.5);
void planeS(vec2 p, vec3 T, vec3 B, vec3 Ng, float w, float isFloor, inout vec3 A, inout vec3 Nn, inout float R, inout float O){
  vec2 dx=dFdx(p), dy=dFdy(p); float fp=max(length(dx),length(dy)); vec2 uv=p; float joint=0.; vec2 jn=vec2(0.); vec3 bh=vec3(.5); vec2 tilt=vec2(0.);
  #ifdef BLOCKS
    vec2 bl=uBlock.xy; vec3 wob=nz(p*.9)-.5; vec2 q=p+wob.xy*(bl.x>50.?.0005:.012); if(bl.x>50.) q.y+=h11(floor(vInst*97.)+3.)*bl.y; /* drum heights are staggered from column to column */ float row=floor(q.y/bl.y); float rh=h11(row*1.7+floor(vInst*97.)+isFloor*13.);
    float bx=bl.x*(.82+.36*rh); float ox=(mod(row,2.)*.5+rh*.22)*bx; float col=floor((q.x+ox)/bx); vec2 f=vec2(q.x+ox-col*bx,q.y-row*bl.y);
    bh=h23(vec2(col+floor(vInst*61.)*7.,row*1.31)+isFloor*31.); vec2 e=min(f,vec2(bx,bl.y)-f); float d=min(e.x,e.y);
    vec3 nc=nz(p*3.1); float chip=smoothstep(.74,.92,nc.r)*.0055+smoothstep(.45,.8,nc.b)*.0018; float jw=uBlock.z*(.80+.45*nc.g)+chip*min(1.,uBlock.z*uBlock.z*62000.)*(bl.x>50.?.10:1.);
    vec2 f2=vec2(length(vec2(dx.x,dy.x)),length(vec2(dx.y,dy.y))); vec2 v2=clamp(jw/max(f2*.6,vec2(1e-4)),0.,1.); vec2 j2=(1.-smoothstep(vec2(jw)-f2*.6,vec2(jw)+f2*.6+.0015,e))*min(vec2(1.),v2*1.15); joint=max(j2.x,j2.y)*(.72+.28*nc.g); float vis=e.x<e.y?v2.x:v2.y;
    float edge=1.-smoothstep(jw,jw+.014,d); vec2 sgn=e.x<e.y?vec2(f.x<bx*.5?-1.:1.,0.):vec2(0.,f.y<bl.y*.5?-1.:1.); jn=sgn*edge*.42*vis;
    tilt=(bh.xy-.5)*mix(.026,.024,isFloor);
    /* each stone projects by a few millimetres more or less, so raking sun throws thin shadows onto its neighbour */
    if(bl.x<50.){ float sN=dot(uSunDirW,Ng); if(sN>.03){ vec2 sP=vec2(dot(uSunDirW,T),dot(uSunDirW,B)); float hh=mix(.011,.007,isFloor), sx=sP.x>0.?1.:-1., sy=sP.y>0.?1.:-1., ex=sP.x>0.?bx-f.x:f.x, ey=sP.y>0.?bl.y-f.y:f.y; vec3 nX=h23(vec2(col+sx+floor(vInst*61.)*7.,row*1.31)+isFloor*31.);
      float r2=row+sy, rh2=h11(r2*1.7+floor(vInst*97.)+isFloor*13.), bx2=bl.x*(.82+.36*rh2), ox2=(mod(r2,2.)*.5+rh2*.22)*bx2, c2=floor((q.x+ox2)/bx2); vec3 nY=h23(vec2(c2+floor(vInst*61.)*7.,r2*1.31)+isFloor*31.);
      vec2 sw=min(max(vec2(nX.y,nY.y)-bh.y,0.)*hh*abs(sP)/sN*(.9+.2*nc.r),vec2(.07)); float fw=max(fp,.0008); vec2 s2_=(1.-smoothstep(sw-fw*.5,sw+fw*.5,vec2(ex,ey)))*min(vec2(1.),sw/fw); gSh*=1.-w*.92*max(s2_.x,s2_.y); } } uv=p+bh.xy*17.3; if(bh.z>.5) uv=vec2(-uv.x,uv.y); if(bh.x>.5){ uv.y=-uv.y; }
    /* tooling marks: direction and depth differ per stone */ if(bl.x<50.&&isFloor<.5){ float ta=(bh.x-.5)*2.4, tk=smoothstep(.0075,.0015,fp)*(.25+.75*bh.z); vec2 tq=vec2(p.x*cos(ta)+p.y*sin(ta),p.y*cos(ta)-p.x*sin(ta)); float t1=nz(vec2(tq.x*9.,tq.y*1.3)+bh.xy*7.).r-.5, t2=nz(vec2(tq.x*8.6+.13,tq.y*1.3)+bh.xy*7.).b-.5; tilt+=vec2(cos(ta),sin(ta))*(t1+t2)*.30*tk; }
  #else
    uv=p+vInst*13.7;
  #endif
  vec2 s=uv*uMat.x, sx=dx*uMat.x, sy=dy*uMat.x;
  vec3 a=textureGrad(uAlb,s,sx,sy).rgb; vec3 n=textureGrad(uNrm,s,sx,sy).rgb;
  // a second frequency breaks up tile repetition
  vec2 s2=mat2(.8,-.6,.6,.8)*s*.37+.31; vec3 a2=textureGrad(uAlb,s2,sx*.37,sy*.37).rgb; vec3 m=nz(p*.11+vInst); float k=smoothstep(.35,.65,m.g);
  a=mix(a,a2,k*.65);
  /* remove the large blotches that would repeat with every tile and keep only the fine grain; the position-based weathering below supplies the large stains */
  { vec3 lf=mix(textureLod(uAlb,s,5.5).rgb,textureLod(uAlb,s2,5.5).rgb,k*.65), av=textureLod(uAlb,s,10.).rgb; a*=mix(vec3(1.),av/max(lf,vec3(.02)),.80); } vec2 nn=(n.xy*2.-1.)*uMat.y;
  a*=1.+(bh.z-.5)*uBlock.w*1.15+(bh.x-.5)*uBlock.w*vec3(.20,0.,-.26);
  a*=mix(vec3(1.),vec3(.50,.44,.37),joint*(uBlock.x>50.?.42:.85));
  if(w>.5) gBh=bh; A+=w*a; R+=w*(n.z+(bh.y-.5)*.10+joint*.3); O+=w*(1.-joint*.75);
  Nn+=w*(T*(nn.x+jn.x+tilt.x)+B*(nn.y+jn.y+tilt.y)); }
Surf surfaceWorld(vec3 P, vec3 Ng){
  Surf s; vec3 A=vec3(0.),Nn=vec3(0.); float R=0.,O=0.; vec3 w=pow(abs(Ng),vec3(7.)); w/=w.x+w.y+w.z; w=max(vec3(0.),w-.06); w/=w.x+w.y+w.z;
  if(w.x>0.) planeS(P.zy,vec3(0,0,1),vec3(0,1,0),Ng,w.x,0.,A,Nn,R,O);
  if(w.y>0.) planeS(P.xz,vec3(1,0,0),vec3(0,0,1),Ng,w.y,1.,A,Nn,R,O);
  if(w.z>0.) planeS(P.xy,vec3(1,0,0),vec3(0,1,0),Ng,w.z,0.,A,Nn,R,O);
  // --- weathering ---
  float up=clamp(Ng.y,0.,1.), side=1.-smoothstep(.35,.75,abs(Ng.y)); vec2 hp=abs(Ng.x)>abs(Ng.z)?P.zy:P.xy; vec2 pp=mix(hp,P.xz,step(.7,abs(Ng.y)));
  #ifdef BLOCKS
  vec2 pb=pp+gBh.xy*vec2(9.7,6.1); /* stains do not run on past a single stone */
  #else
  vec2 pb=pp;
  #endif
  vec3 m1=nz(pp*.043+.13), m2=nz(pb*.21+.57), m3=nz(pb*1.3+.21), mg=nz(pp*.21+.57);
  A*=mix(vec3(1.),mix(vec3(.80,.77,.72),vec3(1.12,1.09,1.04),smoothstep(.25,.75,m1.r*.35+m2.g*.65)),uMat.w);
  A=mix(A,A*uStain,smoothstep(.58,.88,m2.r*.70+m1.b*.40)*.45*uMat.w);
  if(uAge.x>0.&&side>0.){ // rain streaks running down from the eaves
    float st=nz(vec2(hp.x*.83,hp.y*.035)).r*.6+nz(vec2(hp.x*2.7,hp.y*.05+.3)).g*.4; st=mix(st,st*.62+nz(vec2(hp.x*9.3,hp.y*.09+.7)).b*.38,.8); float fall=smoothstep(0.,1.,1.-(uLevel.y-P.y)/(5.5*(.4+m1.g))); fall*=step(P.y,uLevel.y+.5);
    float pt=smoothstep(.40,.66,nz(vec2(hp.x*.12+.7,hp.y*.03)).b*.7+mg.r*.3); float k=smoothstep(.48,.74,st)*(.12+.88*fall)*pt*uAge.x*side; A*=mix(vec3(1.),vec3(.50,.455,.40),k*.8); R+=k*.05; }
  if(uAge.y>0.){ float g=(1.-smoothstep(.0,.55+.5*m2.b,P.y-uLevel.x))*side; g=clamp(g*(.7+.8*smoothstep(.3,.7,mg.g)),0.,1.); g*=.55+.6*m3.g; A*=mix(vec3(1.),vec3(.60,.52,.42),clamp(g*uAge.y,0.,1.)); }
  if(uAge.z>0.){ float du=smoothstep(.55,.95,up)*smoothstep(.34,.66,m2.b*.6+m3.r*.4+m1.g*.25-.05)*uAge.z; A=mix(A,vec3(.56,.46,.33),du*.62); R=mix(R,.95,du*.8); Nn*=1.-du*.55; }
  if(uAge.w>0.){ // fine cracks: angular segments along Voronoi edges; only some edges split, and they thin out towards the ends
    float cm=smoothstep(.50,.64,m1.r); if(cm>0.){ vec2 cp=pb*vec2(.74,.52)+(m3.xy-.5)*.045+(nz(pb*.8+.7).xy-.5)*.20, ci=floor(cp), cf=cp-ci; float d1=9.,d2=9.; vec2 r1=vec2(0.),r2=vec2(1.),i1=vec2(0.),i2=vec2(0.);
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)), id=ci+g, r=g+h23(id+5.).xy-cf; float d=dot(r,r); if(d<d1){ d2=d1; r2=r1; i2=i1; d1=d; r1=r; i1=id; } else if(d<d2){ d2=d; r2=r; i2=id; } }
      float ed=dot(.5*(r1+r2),normalize(r2-r1))*1.6, er=h21(i1+i2+.37), fp=length(fwidth(pp))*.5; float tp=smoothstep(.36,.62,m3.g*.5+m2.g*.5); float lw=(.0009+.0032*er*er)*tp; float k=(1.-smoothstep(lw*.5,lw+fp,ed))*min(1.,2.*lw/max(fp,1e-4))*step(.50,er)*cm*uAge.w; A*=1.-k*.75; O*=1.-k*.4; } }
  if(uLevel.z>0.){ // grime and polish at hand height (0.8-1.7 m)
    float h=P.y-uLevel.x; float k=smoothstep(.55,1.05,h)*(1.-smoothstep(1.45,1.95,h))*(.35+.9*m2.g)*uLevel.z*side; A*=mix(vec3(1.),vec3(.74,.65,.54),k*.75); R-=k*.26; Nn*=1.-k*.4; }
  if(uLevel.w>0.){ float k=smoothstep(.38,.62,m1.g*.7+m2.r*.3)*uLevel.w*smoothstep(.8,.95,up); R-=k*.20; A*=1.-k*.07; }
  s.alb=max(A*uTint,vec3(.004)); s.rgh=clamp(R+uMat.z,.08,1.); s.ao=O; s.n=normalize(Ng+Nn); return s; }
`;

// surfaces with their own UVs in metres: timber, cloth, papyrus, bronze and so on
const SURF_UV = /* glsl */`
Surf surfaceUV(vec3 P, vec3 Ng, vec3 Nv){
  Surf s; vec2 uv=vUvM*uMat.x+vec2(vInst*7.31,vInst*3.77); vec3 a=texture2D(uAlb,uv).rgb, n=texture2D(uNrm,uv).rgb;
  vec3 dp1=dFdx(P), dp2=dFdy(P); vec2 d1=dFdx(vUvM), d2=dFdy(vUvM); vec3 p2=cross(dp2,Ng), p1=cross(Ng,dp1); vec3 T=p2*d1.x+p1*d2.x, B=p2*d1.y+p1*d2.y; float inv=1./sqrt(max(max(dot(T,T),dot(B,B)),1e-20));
  vec2 nn=(n.xy*2.-1.)*uMat.y; vec3 N=normalize(Ng+(T*nn.x+B*nn.y)*inv);
  vec2 pp=P.xz*.7+P.y*.61; vec3 m1=nz(pp*.17), m2=nz(pp*.9+.4);
  a*=mix(vec3(1.),mix(vec3(.74,.72,.69),vec3(1.14,1.12,1.08),smoothstep(.25,.75,m1.r*.5+m2.g*.5)),uMat.w); a*=1.+(vInst-.5)*uBlock.w;
  float du=smoothstep(.6,.95,Ng.y)*smoothstep(.35,.7,m2.b*.6+m1.g*.4)*uAge.z; a=mix(a,vec3(.50,.42,.31),du*.5);
  float h=P.y-uLevel.x; float k=smoothstep(.6,1.,h)*(1.-smoothstep(1.4,1.9,h))*(.3+.9*m1.g)*uLevel.z; a*=1.-k*.25;
  s.alb=max(a*uTint,vec3(.003)); s.rgh=clamp(n.z+uMat.z+du*.3-k*.18,.06,1.); s.ao=1.; s.n=N; return s; }
`;

const SURF_CALL = /* glsl */`
#include <normal_fragment_maps>
vec3 Ngeo=normalize(vWN)*(gl_FrontFacing?1.:-1.); float gAo=1.;
#ifdef SURF_W
{ Surf sf=surfaceWorld(vWP,Ngeo); diffuseColor.rgb=sf.alb; roughnessFactor=sf.rgh; gAo=sf.ao; normal=normalize((viewMatrix*vec4(sf.n,0.)).xyz);
  #ifdef USE_COLOR
  diffuseColor.rgb*=vColor.rgb;
  #endif
}
#endif
#ifdef SURF_U
{ Surf sf=surfaceUV(vWP,Ngeo,normal); diffuseColor.rgb=sf.alb; roughnessFactor=sf.rgh; gAo=sf.ao; normal=normalize((viewMatrix*vec4(sf.n,0.)).xyz);
  #ifdef USE_COLOR
  diffuseColor.rgb*=vColor.rgb;
  #endif
}
#endif
SURF_EXTRA
`;

export const LIGHT_EXTRA = /* glsl */`
#include <lights_fragment_maps>
vec3 Nw=normalize((vec4(normal,0.)*viewMatrix).xyz); vec3 Vw=normalize(cameraPosition-vWP); vec3 Rw=reflect(-Vw,Nw);
GiS gs=giSample(vWP+GIOFF,Ngeo);
if(vWP.x>24.&&vWP.x<44.&&abs(vWP.z)<5.&&vWP.y>2.&&vWP.y<2.74){ float up=.35+.65*max(Ngeo.y,0.); for(int i=0;i<6;i++){ vec2 h=vWP.xz-uDesk[i].xy; float s=uDesk[i].z; h*=s; float dy=2.78-vWP.y, k=.16+dy*.42; vec2 a=smoothstep(vec2(.95,.41)+k,vec2(.95,.41)-k,abs(h)); gAo*=1.-.62*a.x*a.y*up; if(vWP.y<2.46){ vec2 q=abs(h-vec2(.05,.80)); float k2=.06+(2.49-vWP.y)*.36; vec2 b2=smoothstep(vec2(.23,.19)+k2,vec2(.23,.19)-k2,q); gAo*=1.-.60*b2.x*b2.y*up; } } }
{ vec3 gd=giDiffuse(gs,Nw)*3.14159265; irradiance=mix(irradiance,gd,gs.w);
  // specular: PMREM only where the direction sees sky, probe radiance everywhere else
  vec3 pr=giRadiance(gs,Rw); float sv=giSkyVis(gs,Rw); sv=smoothstep(.12,.75,sv); radiance=mix(radiance,mix(pr,radiance,sv),gs.w); }
#ifdef TRANSL
{ float bk=saturate(dot(-Nw,uSunDirW)); reflectedLight.directDiffuse+=uTranslCol*diffuseColor.rgb*gSunE*bk*uTransl/3.14159265; irradiance+=giDiffuse(gs,-Nw)*3.14159265*uTransl*.6*uTranslCol; }
#endif
/* alabaster windows above the stacks and gallery: treat the nearest window as an area light on the frames, ceiling and shelf tops */
if(vWP.x>20.1&&vWP.x<52.3&&abs(vWP.z)>7.&&abs(vWP.z)<11.1&&vWP.y>3.&&vWP.y<12.){ float sz=sign(vWP.z), xc=21.8+3.2*clamp(floor((vWP.x-20.2)/3.2),0.,9.), up=step(7.6,vWP.y); vec3 C=vec3(xc,mix(6.67,10.52,up),sz*11.02), dl=C-vWP; float d2=dot(dl,dl); vec3 l=dl/sqrt(d2);
  float E=max(dot(vec3(0.,0.,sz),uSunDirW),0.)*.8+.16, ar=mix(1.35,1.26,up); irradiance+=directionalLights[0].color*E*mix(.31,.54,up)*mix(vec3(1.,.74,.45),vec3(1.,.87,.66),up)*ar*max(dot(l,Nw),0.)*max(l.z*sz,0.)/(d2+.35)*smoothstep(1.6,1.0,abs(vWP.x-xc)); }
/* at the feet: indirect light blocked by people standing nearby */ if(Ngeo.y>.6) for(int i=0;i<8;i++){ vec3 q=vWP-uPpl[i]; if(abs(q.y)>.2) continue; float d2=dot(q.xz,q.xz); if(d2<1.) gAo*=1.-.48*exp(-d2/.16)-.34*exp(-d2/.030); }
for(int i=0;i<8;i++){ if(uLampPos[i].w<=0.) continue; vec3 ld=uLampPos[i].xyz-vWP; float r2=dot(ld,ld); if(r2>200.) continue; vec3 l=ld/sqrt(r2);
  IncidentLight il; il.direction=normalize((viewMatrix*vec4(l,0.)).xyz); /* table tops and lampstand dishes block light from below */ float lv=1.; { vec4 tb=uLampTab[i]; float yT=uLampPos[i].y-.077, dy=yT-vWP.y; if(tb.w>.5&&dy>.012){ vec2 h=mix(vWP.xz,uLampPos[i].xz,dy/(uLampPos[i].y-vWP.y))-tb.xy; float cs=cos(tb.z),sn=sin(tb.z); h=vec2(h.x*cs-h.y*sn,h.x*sn+h.y*cs); float q=tb.w>1.5?length(h)-.092:max(abs(h.x)-.95,abs(h.y)-.41); lv=smoothstep(-.012,.012,q); } } if(lv<=0.) continue;
  il.color=uLampCol*uLampPos[i].w*lv/(r2+.02); il.visible=true; RE_Direct(il,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }
`;

const OUT = /* glsl */`
{ vec3 sheenA=vec3(0.);
#ifdef USE_SHEEN
  sheenA=sheenSpecularDirect+sheenSpecularIndirect*.6;
#endif
#ifdef USE_CLEARCOAT
  sheenA+=(clearcoatSpecularDirect+clearcoatSpecularIndirect)*material.clearcoat*.9;
#endif
float refl=dot(material.specularColorBlended,vec3(.333))*material.dfg.x+material.dfg.y;
gl_FragColor=vec4(reflectedLight.directDiffuse+reflectedLight.directSpecular+totalEmissiveRadiance+sheenA,1.);
gInd=vec4(reflectedLight.indirectDiffuse*mix(1.,gAo,.7),refl); gNrm=vec4(normal,material.roughness); 
#ifdef HULLR
reflectedLight.indirectSpecular=reflectedLight.indirectSpecular*mix(vec3(1.),vec3(.24,.19,.15),hullR); gl_FragColor.rgb-=reflectedLight.directSpecular*hullR*.8;
#endif
gSpc=vec4(reflectedLight.indirectSpecular*gAo,dot(diffuseColor.rgb,vec3(.333))); }
`;

let sunPatched = null;
function lightsBegin() {
  if (sunPatched) return sunPatched;
  let c = THREE.ShaderChunk.lights_fragment_begin;
  const a = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (!c.includes(a)) throw new Error('Unexpected three.js shader chunk layout');
  c = c.replace(a, `${a}\n\t\t{ float sh_=dot(Ngeo,uSunDirW)>-.35?sunShadow(vWP,Ngeo,uSunDirW,gl_FragCoord.xy):0.; if(vWP.x>20.1&&vWP.x<52.3&&abs(vWP.z)<10.6&&vWP.y>2.&&vWP.y<15.7) sh_*=.27; /* sunlight filtered by the window grilles and screens */ sh_*=gSh; gSunE=directLight.color*sh_; directLight.color=gSunE*smoothstep(-.02,.06,dot(Ngeo,uSunDirW)+WRAP); }`);
  return sunPatched = 'vec3 gSunE=vec3(0.);\n' + c;
}

const DEF = { mode: 'world', tile: 2, nrm: 1, rough: 0, contrast: 1, block: null, age: [0, 0, 0, 0], level: [0, 100, 0, 0], tint: [1, 1, 1], stain: [.86, .72, .55] };

export function surface(tex, o = {}) {
  const p = { ...DEF, ...o };
  const Cls = o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new Cls({ color: 0xffffff, roughness: .8, metalness: p.metal || 0, side: p.side || THREE.FrontSide, vertexColors: !!p.vcol, envMapIntensity: 1, ...(o.physical || {}) });
  const v4 = (a) => new THREE.Vector4(...a);
  const local = {
    uAlb: { value: tex?.albedo || null }, uNrm: { value: tex?.normal || null },
    uMat: { value: v4([1 / p.tile, p.nrm, p.rough, p.contrast]) }, uBlock: { value: v4(p.block || [1, 1, 0, p.vary || 0]) }, uAge: { value: v4(p.age) }, uLevel: { value: v4(p.level) },
    uTint: { value: new THREE.Vector3(...p.tint) }, uStain: { value: new THREE.Vector3(...p.stain) }, uTransl: { value: p.transl || 0 }, uTranslCol: { value: new THREE.Vector3(...(p.translCol || [1, 1, .5])) }, ...(o.uniforms || {}),
  };
  m.defines = { ...(m.defines || {}), WRAP: (p.wrap || 0).toFixed(3) };
  m.defines.GIOFF = `vec3(${(p.giOff || [0, 0, 0]).map((v) => v.toFixed(3)).join(',')})`;
  if (p.mode === 'world') m.defines.SURF_W = ''; if (p.mode === 'uv') m.defines.SURF_U = '';
  if (p.block) m.defines.BLOCKS = ''; if (p.transl) m.defines.TRANSL = ''; if (p.wind) m.defines.WIND = '';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, SHARED, local);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS + (o.vpars || ''))
      .replace('#include <project_vertex>', (o.vmain || '') + VMAIN);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS + (p.mode === 'world' ? SURF_WORLD : p.mode === 'uv' ? SURF_UV : '') + (o.fpars || ''))
      .replace('#include <normal_fragment_maps>', SURF_CALL.replace('SURF_EXTRA', o.extra || ''))
      .replace('#include <lights_fragment_begin>', lightsBegin())
      .replace('#include <lights_fragment_maps>', LIGHT_EXTRA)
      .replace('#include <opaque_fragment>', OUT)
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '').replace('#include <fog_fragment>', '').replace('#include <premultiplied_alpha_fragment>', '').replace('#include <dithering_fragment>', '');
  };
  const key = [m.defines.GIOFF, p.mode, !!p.block, !!p.transl, !!p.wind, p.wrap || 0, o.key || '', o.vmain || '', o.extra || ''].join('|');
  m.customProgramCacheKey = () => key;
  m.userData.local = local; m.userData.wind = !!p.wind; m.userData.alpha = o.alpha || null;
  return m;
}

// depth material for shadows (shares wind sway and alpha cut-out)
const depthCache = new Map();
export function depthMaterial(src) {
  const wind = !!src.userData.wind, alpha = src.userData.alpha; const key = `${wind}|${alpha ? alpha.uuid : ''}`;
  if (depthCache.has(key)) return depthCache.get(key);
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, alphaMap: alpha || null, alphaTest: alpha ? .4 : 0 });
  if (wind) m.defines = { WIND: '' };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: SHARED.uTime, uWind: SHARED.uWind });
    if (wind) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS.replace(/varying[^;]+;/g, ''))
      .replace('#include <project_vertex>', `vec4 wp_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp_=instanceMatrix*wp_;\n#endif\nwp_=modelMatrix*wp_; wp_.xyz+=windOff(wp_.xyz,aSway); vec4 mvPosition=viewMatrix*wp_; gl_Position=projectionMatrix*mvPosition;`);
  };
  m.customProgramCacheKey = () => 'depth' + wind; depthCache.set(key, m); return m;
}
