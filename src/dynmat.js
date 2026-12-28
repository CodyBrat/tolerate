// Shading for things that move: weapons, hands, targets. Uses the town's baked light, its sun and its fog so they sit in the scene.
import * as THREE from 'three';
import { SKY_GLSL, SKYBOX, SHINE, NOISE, v3 } from './world.js';
import { SUN, SUN_DIR, FOG, VOL, VOL_MAX } from './light.js';
import { parseGLB, mergeParts } from './mapmesh.js';
// for simple one-colour effects written as screen colours: turns colour and see-through into linear light, which the final pass expects
export const LINEAR = 'gl_FragColor.rgb=pow(max(gl_FragColor.rgb,0.),vec3(2.2)); gl_FragColor.a=1.-pow(1.-clamp(gl_FragColor.a,0.,1.),2.2);';
export const KINDS = { gunmetal: 0, polymer: 1, skin: 2, fabric: 3, glass: 4, glow: 5 };
// Chamfers are long thin faces. Their corners get a flag so the shader can show them as worn, brighter edges.
const markEdges = g => { const P = g.position, X = g.index, e = g.edge = new Uint8Array(P.length / 3), d = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); for (let i = 0; i < X.length; i += 3) { const a = X[i], b = X[i + 1], c = X[i + 2], u = d(a, b), v = d(b, c), w = d(c, a), s = (u + v + w) / 2, m = Math.max(u, v, w), h = 2 * Math.sqrt(Math.max(0, s * (s - u) * (s - v) * (s - w))) / m; if (h > .0006 && h < .0046 && m > .011) e[a] = e[b] = e[c] = 255; } return g; };
export async function loadParts(url, keyOf) { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return mergeParts(parseGLB(await r.arrayBuffer(), KINDS), ['both'], 0, keyOf).map(markEdges); }
export const toGeo = g => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.position, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.normal, 4, true)); b.setAttribute('aTint', new THREE.BufferAttribute(g.tint, 4, true)); b.setAttribute('aEmis', new THREE.BufferAttribute(g.emis, 4, true)); if (g.edge) b.setAttribute('aEdge', new THREE.BufferAttribute(g.edge, 1, true)); b.setIndex(new THREE.BufferAttribute(g.index, 1)); b.computeBoundingSphere(); return b; };
const SUNL = SUN.map(x => x / Math.PI);
export const VERT = bones => `attribute vec4 aTint; attribute vec4 aEmis; attribute float aEdge; varying float vG; varying vec3 vW,vN,vP,vT,vE; flat varying float vK; ${bones ? 'attribute float aBone; uniform mat4 uB[14];' : ''}
void main(){ vG=aEdge; mat4 M=modelMatrix${bones ? '*uB[int(aBone+.5)]' : ''}; vec4 w=M*vec4(position,1.); vW=w.xyz; vP=position; vN=mat3(M)*normal; vT=aTint.rgb*aTint.rgb; vK=floor(aTint.a*255.+.5); vE=aEmis.rgb*aEmis.rgb; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FRAG = `precision highp sampler3D; varying float vG; varying vec3 vW,vN,vP,vT,vE; flat varying float vK; uniform sampler3D vCol,vDir; uniform vec4 uAt; uniform float uSun,uTime,uHit,uGone; uniform vec3 uFlash,uFlashAt,uRim;
${SKY_GLSL}${NOISE}${SKYBOX}${SHINE}
// tilts the surface by a height pattern, so grain, weave and stipple catch the light like a normal map would
vec3 bump(vec3 N,float h){ vec3 a=dFdx(vW),b=dFdy(vW),p=cross(b,N),q=cross(N,a); float d=dot(a,p); vec3 g=sign(d)*(dFdx(h)*p+dFdy(h)*q); return normalize(abs(d)*N-g); }
vec3 volume(vec3 p,vec3 n,out vec3 dir){ vec3 q=(p+n*.45-${v3(VOL.min)})/vec3(${VOL.step.map(x => x.toFixed(2)).join(',')}); q=(q+.5)/vec3(${VOL.n.map(x => x.toFixed(1)).join(',')}); vec3 c=texture(vCol,q.xzy).rgb; dir=texture(vDir,q.xzy).rgb*2.-1.; return c*c*${VOL_MAX.toFixed(1)}; }
void main(){ int K=int(vK+.5); vec3 N=normalize(vN),V=normalize(cameraPosition-vW); if(uGone>0.){ float g=n3(vP*22.)*.7+n3(vP*60.)*.3; if(g<uGone) discard; }
  vec3 alb=vT; float rough=K==0?.36:K==1?.58:K==2?.55:K==3?.95:.08, metal=K==0?.55:0.;
  float fine=n3(vP*vec3(90.,900.,900.)); if(K==0){ rough+=(fine-.5)*.16; alb*=.94+.12*fine; } else if(K==1){ float s=n3(vP*1500.); alb*=.93+.14*s; } else if(K==3){ float w=sin(vP.x*2400.)*sin(vP.y*2400.+vP.z*2400.); alb*=.94+.05*w+.10*n3(vP*60.); }
  if(K<2){ float wear=vG*smoothstep(.25,.7,n3(vP*70.)*.6+n3(vP*240.)*.4); alb=mix(alb,alb*1.7+vec3(.045,.047,.055),vG*.45+wear*.45); rough-=wear*.1; alb*=mix(1.,.90,smoothstep(.52,.74,n3(vP*vec3(34.,46.,34.)+9.)*.7+n3(vP*160.)*.3)); }
  { float px=length(fwidth(vP)), h=0.; if(K==0) h=(fine-.5)*.00005*(1.-smoothstep(.2,.7,px*900.)); else if(K==1) h=(n3(vP*1100.)-.5)*.00016*(1.-smoothstep(.2,.7,px*1100.)); else if(K==2) h=((n3(vP*900.)-.5)*.00010+(n3(vP*260.)-.5)*.00016)*(1.-smoothstep(.2,.7,px*900.)); else if(K==3) h=(sin(vP.x*2400.)*sin(vP.y*2400.+vP.z*2400.)*.00012)*(1.-smoothstep(.15,.5,px*760.))+(n3(vP*42.)-.5)*.0011*(1.-smoothstep(.3,.8,px*42.)); if(h!=0.) N=bump(N,h); }
  alb*=.93+.14*n3(vP*26.); vec3 dv; vec3 at=uAt.w>.5?uAt.xyz:vW; vec3 amb=volume(at,N,dv); float k=clamp(1.+dot(dv,N)*1.25,.3,2.2); amb*=k*1.22*mix(.72,1.12,N.y*.5+.5);
  vec3 L=${v3(SUN_DIR)}; float nl=dot(N,L); vec3 dl=vec3(max(nl,0.)); if(K==2) dl=clamp((nl+vec3(.42,.20,.12))/vec3(1.42,1.20,1.12),0.,1.); /* light spreads under the skin, red furthest */ vec3 sun=${v3(SUNL)}*uSun;
  vec3 c=alb*(1.-metal*.6)*(amb+sun*dl); if(K==2) c+=alb*vec3(1.,.32,.18)*(.16*pow(1.-max(dot(N,V),0.),2.)*(amb+sun*.5)+sun*.45*pow(clamp(dot(-V,normalize(L+N*.4)),0.,1.),3.));
  vec3 F0=mix(vec3(.04),alb*1.15,metal), H=normalize(L+V); float nh=max(dot(N,H),0.),nv=max(dot(N,V),.05);
  c+=min(sun*3.1416*ggx(nh,max(nl,.05),nv,max(rough,.12))*max(nl,0.),vec3(7.))*fres(F0,max(dot(V,H),0.)); vec3 R=reflect(-V,N); float occ=clamp(dot(amb,vec3(.42)),0.,1.); vec3 Fe=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.); vec3 env=mix(skyAt(R,rough,uTime),amb,rough*.7)*mix(.45,1.,smoothstep(-.5,.4,R.y)); if(K!=3) c+=env*Fe*occ*(1.-rough*.35)*(K==0?1.25:.9);
  if(K==4){ c=mix(vec3(.02,.03,.05),skyAt(R,.03,uTime),.35+.5*pow(1.-nv,3.))*(.4+occ)+min(sun*ggx(nh,max(nl,.05),nv,.1)*.06,vec3(5.)); }
  vec3 fl=uFlashAt-vW; float fd=dot(fl,fl); c+=alb*uFlash*max(dot(N,normalize(fl)),0.)*(.012/(fd+.012));
  c+=vE*2.6; c+=uRim*(.10+.9*pow(1.-max(dot(N,V),0.),2.5)); c=mix(c,vec3(1.6,1.5,1.4),uHit*.55); if(uGone>0.) c+=vec3(1.6,.25,.2)*smoothstep(.12,.0,(n3(vP*22.)*.7+n3(vP*60.)*.3)-uGone);
  if(uAt.w<.5){ float q=length(vW-cameraPosition); float f=1.-exp(-pow(max(q-14.,0.)*.0052,1.25)); c=mix(c,mix(${v3(FOG)},skyColor(-V),.35),clamp(f,0.,.97)*.8); }
  gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export const dynMaterial = (world, { bones = false, held = false } = {}) => new THREE.ShaderMaterial({ vertexShader: VERT(bones), fragmentShader: FRAG, uniforms: { vCol: world.uniforms.vCol, vDir: world.uniforms.vDir, uTime: world.uniforms.uTime, tSky: world.uniforms.tSky, uAt: { value: new THREE.Vector4(0, 0, 0, held ? 1 : 0) }, uSun: { value: 1 }, uHit: { value: 0 }, uGone: { value: 0 }, uFlash: { value: new THREE.Vector3() }, uFlashAt: { value: new THREE.Vector3() }, uRim: { value: new THREE.Vector3() }, ...(bones ? { uB: { value: Array.from({ length: 14 }, () => new THREE.Matrix4()) } } : {}) } });
