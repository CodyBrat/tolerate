// Loads the map, builds its textures and lighting, and gives back what to draw and what to collide with.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { parseGLB, mergeParts } from './mapmesh.js';
import { LAYERS } from './layers.js';
import { bakeSky } from './sky.js';
import { SUN, SUN_DIR, FOG, VOL, VOL_MAX, SKY_TOP, SKY_LOW, GROUND } from './light.js';

export const v3 = a => `vec3(${a.map(x => x.toFixed(4)).join(',')})`;
export const SKY_GLSL = `
#define SUNDIR ${v3(SUN_DIR)}
vec3 skyBase(vec3 d){ float t=pow(max(d.y,0.),.6); vec3 c=mix(${v3(SKY_LOW)},${v3(SKY_TOP)},t); return mix(c,${v3(FOG)},smoothstep(.16,-.05,d.y)); }
vec3 skyGlow(vec3 d){ float s=max(dot(d,SUNDIR),0.); return vec3(1.,.72,.42)*(pow(s,6.)*.22+pow(s,90.)*.5); }
vec3 skyColor(vec3 d){ return skyBase(d)+skyGlow(d); }`;
// reflections of the baked sky, blurrier the rougher the surface. The clouds drift by turning the picture very slowly.
export const SKYBOX = `
uniform samplerCube tSky;
vec3 drift(vec3 d,float t){ float a=t*.0004,c=cos(a),s=sin(a); return vec3(c*d.x-s*d.z,d.y,s*d.x+c*d.z); }
vec3 skyAt(vec3 d,float rough,float t){ return textureLod(tSky,drift(d,t),rough*8.).rgb+skyGlow(d)*(1.-rough*.6); }`;
// how a shiny surface answers a light: GGX spread, F0 = reflection seen head on
export const SHINE = `
float ggx(float nh,float nl,float nv,float r){ float a=r*r,a2=a*a,d=nh*nh*(a2-1.)+1.,k=(r+1.)*(r+1.)*.125; return a2/(3.1416*d*d)*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }
vec3 fres(vec3 F0,float c){ return F0+(1.-F0)*pow(1.-c,5.); }`;
export const NOISE = `
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
// Age and weather, worked out from noise at the spot being drawn, so no two metres of the town look alike. uNoise: 0 = clean, 1 = as designed.
// Kept softer than the characters' own contrast, and fine grain fades out before it gets smaller than a pixel, so it never hides an enemy or shimmers.
const noiseBlock = () => { const n = 64, d = new Uint8Array(n ** 3); let h = 7; for (let i = 0; i < d.length; i++) { h = Math.imul(h ^ h >>> 15, 2246822519) + 0x9e3779b9 | 0; d[i] = (h ^ h >>> 13) >>> 24; } const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t; };   // random values once; the shader blends between them
const WEATHER = `
uniform sampler3D tNoise; float ns(vec3 p){ vec3 i=floor(p),f=p-i; return texture(tNoise,(i+f*f*(3.-2.*f)+.5)/64.).r; }
float seen(float px,float f){ return 1.-smoothstep(.22,.6,px*f); }   // fades a pattern out before its cells get smaller than a pixel
void weather(int L,float up,inout vec3 alb,inout vec3 nt){
  if(L==16||L==19||L==20||L>=22) return; float px=length(fwidth(vW)); bool flat_=up>.7, hard=L<=7||L==17; vec3 c=alb;
  float bend=ns(vW*.8+31.)-.5; vec3 w=vW+bend*vec3(1.9,-1.4,1.6); float a=ns(w*.23+17.)*.5+ns(w*.95+41.)*.32+ns(w*3.4+5.)*.18, b=ns(w*.37+83.)*.58+ns(w*1.6+61.)*.29+ns(w*5.1+29.)*.13;
  c*=mix(vec3(.90,.95,1.04),vec3(1.10,1.02,.91),smoothstep(.32,.68,a))*(1.06+(b-.5)*.52);
  if(hard&&flat_){ float wet=smoothstep(.53,.62,b), dust=smoothstep(.56,.72,a)*(1.-wet); c*=1.-.40*wet; gR=mix(gR,.15,wet); nt.xy*=1.-.45*wet; c=mix(c,vec3(.42,.35,.29),dust*.24); }
  else if((hard||L==13)&&up<.5){ float run=ns(vec3(w.x*2.4,vW.y*.17,w.z*2.4)+13.)*.62+mix(.5,ns(vec3(vW.x*7.5,vW.y*.34,vW.z*7.5)),seen(px,7.5))*.38; run=smoothstep(.50,.70,run)*smoothstep(.34,.54,b); c*=mix(vec3(1.),vec3(.60,.59,.59),run*.85);
    if(L==1||L==2){ float moss=smoothstep(.58,.70,a)*smoothstep(.35,.65,ns(vW*4.3+9.)); c=mix(c,vec3(.17,.19,.09),moss*.38); c*=1.+.16*(ns(floor(vec3(vW.x*1.7,vW.y*3.,vW.z*1.7))+.5)-.5); } }
  else if(L==11||L==12){ c*=mix(1.,.66,smoothstep(.54,.70,b)); c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.12,1.04,.95),smoothstep(.52,.70,a)*.34); }
  else if(L==14){ vec3 q=vW*3.1+(vec3(a,b,bend)-.5)*5.; float rust=smoothstep(.52,.66,b)*smoothstep(.42,.74,ns(q)*.6+ns(q.zxy*2.7)*.4); c=mix(c,vec3(.27,.125,.06),rust*.45); gR=mix(gR,.92,rust); }
  else if(L==15){ c=mix(c,vec3(.36,.33,.21),smoothstep(.57,.70,a)*.42); c*=mix(1.,.68,smoothstep(.54,.68,b)); }
  else if(L==8||L==9){ c*=mix(vec3(1.),vec3(1.24,1.04,.62),smoothstep(.50,.68,a)*.75); }
  if(L!=8&&L!=18){ float s1=seen(px,37.), s2=seen(px,96.), s3=seen(px,14.); if(s1>0.) c*=1.+.17*s1*(ns(vW*37.)-.5); if(s2>0.) c*=1.+.14*s2*(ns(vW*96.)-.5); if(s3>0.&&(hard||L==13)) nt.xy+=(vec2(ns(vW*14.+3.),ns(vW*14.+71.))-.5)*.30*s3; }
  alb=mix(alb,c,uNoise);
}`;

// Sun shadow whose edge widens with distance from what casts it. First look for blockers around the spot, then blur by how far away they are.
// Offsets are in metres on the plane facing the sun. The map holds the far side of everything, so surfaces do not shade themselves.
const SHW = 156, SHH = 148, SHD = 240, SOFTSUN = `
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 disc(int i,int n,float a){ float r=sqrt((float(i)+.5)/float(n)),t=float(i)*2.3999632+a; return vec2(cos(t),sin(t))*r; }
float softSun(sampler2D m,vec4 sc,float lift){ vec3 s=sc.xyz/sc.w; if(s.x<0.||s.y<0.||s.x>1.||s.y>1.||s.z>1.) return 1.; if(lift==0.&&dot(vN,SUNDIR)<=0.) return 0.; float z=s.z*${SHD}.-.055-lift, a=ign(gl_FragCoord.xy)*6.2832, sum=0., hit=0.; const vec2 K=1./vec2(${SHW}.,${SHH}.);
  for(int i=0;i<9;i++){ vec2 o=disc(i,9,a)*.30; float d=textureLod(m,s.xy+o*K,0.).r*${SHD}.; if(d<z-.02){ sum+=d; hit+=1.; } } if(hit==0.) return 1.; float w=clamp((z-sum/hit)*.021,.026,.30); if(hit==9.&&w<.2) return 0.;
  float lit=0.; for(int i=0;i<18;i++){ vec2 o=disc(i,18,a+1.)*w; lit+=step(z-.02,textureLod(m,s.xy+o*K,0.).r*${SHD}.); } return lit/18.; }`;
// extra = channel of the _m map kept in alpha: 0 roughness, 1 cavity shade
async function textureArray(base, suffix, srgb, aniso, extra) {
  const N = 512, data = new Uint8Array(N * N * 4 * LAYERS.length), cv = new OffscreenCanvas(N, N), cx = cv.getContext('2d', { willReadFrequently: true });
  const load = s => Promise.all(LAYERS.map(async ([n]) => createImageBitmap(await (await fetch(`${base}${n}${s}.jpg`)).blob(), { imageOrientation: 'flipY' }))), [bmps, maps] = await Promise.all([load(suffix), load('_m')]), px = b => { cx.drawImage(b, 0, 0); b.close(); return cx.getImageData(0, 0, N, N).data; };
  bmps.forEach((b, i) => { const o = i * N * N * 4; data.set(px(b), o); const m = px(maps[i]); for (let k = 0; k < N * N; k++) data[o + k * 4 + 3] = m[k * 4 + extra]; });
  const t = new THREE.DataArrayTexture(data, N, N, LAYERS.length); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function volumes(buf) {
  const [x, y, z] = VOL.n, n = x * y * z * 4, mk = o => { const t = new THREE.Data3DTexture(new Uint8Array(buf, o, n), x, z, y); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
  return [mk(0), mk(n)];
}

export async function loadWorld(name, renderer, scene, onStep = () => {}) {
  const base = `${import.meta.env.BASE_URL}maps/${name}/`, get = async f => (await fetch(base + f)).arrayBuffer();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  onStep('Loading map'); const [glbBuf, lightBuf, meta, tAlb, tNor] = await Promise.all([get('altura.glb'), get('light.bin'), fetch(base + 'altura.json').then(r => r.json()), textureArray(base + 'tex/', '', true, aniso, 1), textureArray(base + 'tex/', '_n', false, aniso, 0)]);
  onStep('Building streets'); const [vCol, vDir] = volumes(lightBuf), glb = parseGLB(glbBuf);

  const uniforms = { tAlb: { value: tAlb }, tNor: { value: tNor }, vCol: { value: vCol }, vDir: { value: vDir }, uTime: { value: 0 }, uNoise: { value: 1 }, tNoise: { value: noiseBlock() }, uTile: { value: LAYERS.map(l => 1 / l[1]) }, tSky: { value: bakeSky(renderer, SKY_GLSL, NOISE) }, tMirror: { value: null }, uMirrorY: { value: -99 }, uRes: { value: new THREE.Vector2(1, 1) } };
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff }); mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aTint; attribute vec4 aEmis; varying vec3 vW; varying vec3 vN; varying vec3 vTint; flat varying float vLay; varying vec3 vEmis;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vW=position; vN=normal; vTint=aTint.rgb*aTint.rgb; vLay=floor(aTint.a*255.+.5); vEmis=aEmis.rgb*aEmis.rgb;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; precision highp sampler3D;
      uniform sampler2DArray tAlb,tNor; uniform sampler3D vCol,vDir; uniform float uTime,uNoise; uniform float uTile[${LAYERS.length}]; 
      varying vec3 vW; varying vec3 vN; varying vec3 vTint; flat varying float vLay; varying vec3 vEmis; float gR; float gAO; vec3 gN; vec3 gAmb;
      #ifdef WATER
      uniform sampler2D tMirror; uniform float uMirrorY; uniform vec2 uRes;
      #endif
      ${SKY_GLSL}${NOISE}${SKYBOX}${SHINE}${WEATHER}${SOFTSUN}
      vec2 face(vec3 p,vec3 a){ return a.y>a.x&&a.y>a.z?vec2(p.x,-p.z):a.x>a.z?vec2(-p.z*sign(vN.x),p.y):vec2(p.x*sign(vN.z),p.y); }
      vec3 volume(vec3 p,vec3 n,out vec3 dir){ vec3 q=(p+n*.62-${v3(VOL.min)})/vec3(${VOL.step.map(x => x.toFixed(2)).join(',')}); q=(q+.5)/vec3(${VOL.n.map(x => x.toFixed(1)).join(',')}); vec3 c=texture(vCol,q.xzy).rgb; dir=texture(vDir,q.xzy).rgb*2.-1.; return c*c*${VOL_MAX.toFixed(1)}; }`)
      .replace('#include <map_fragment>', `
      int L=int(vLay+.5); vec3 gn=normalize(vN), an=abs(gn); vec2 P=face(vW,an); vec2 uv=P*uTile[L]; vec2 dx=dFdx(uv),dy=dFdy(uv); vec3 aw=an;
      if(L==25) uv+=vec2(sin(uTime*.35+vW.x*.8),cos(uTime*.3+vW.z*.7))*.05;
      vec4 ta=textureGrad(tAlb,vec3(uv,vLay),dx,dy), tn=textureGrad(tNor,vec3(uv,vLay),dx,dy); vec3 alb=ta.rgb*vTint, nt=tn.rgb*2.-1.; gAO=ta.a; gR=tn.a;
      float big=n3(vW*.35)*.6+n3(vW*1.1+7.)*.4;
      if(L==0&&an.y<.5){ // render worn away to the brick underneath, mostly low down and at the edges
        float m=n3(vW*vec3(.55,.75,.55)+3.)*.62+n3(vW*2.3)*.26+n3(vW*7.)*.12; float e=smoothstep(.615,.63,m); if(e>0.){ vec2 b=P*uTile[1]; vec2 bx=dFdx(b),by=dFdy(b); vec4 bt=textureGrad(tAlb,vec3(b,1.),bx,by), bm=textureGrad(tNor,vec3(b,1.),bx,by); vec3 bc=bt.rgb; bc=mix(bc,vTint*.8,.28); alb=mix(alb,bc,e); nt=mix(nt,bm.rgb*2.-1.,e); gAO=mix(gAO,bt.a,e); gR=mix(gR,bm.a,e); } alb*=1.-.34*smoothstep(.585,.614,m)*(1.-smoothstep(.614,.632,m)); alb*=1.-.14*smoothstep(.5,.8,n3(vec3(vW.x*1.7,vW.y*.12,vW.z*1.7))); }
      if((L==3||L==4||L==5||L==6)&&an.y>.7){ float g=smoothstep(.67,.80,n3(vW*.42+11.)*.7+n3(vW*2.7)*.3); vec2 b=P*uTile[8]; alb=mix(alb,texture(tAlb,vec3(b,8.)).rgb*vec3(.95,.95,.9),g*.85*(1.-smoothstep(.2,.8,nt.z*nt.z-.55)*.4)); gR=mix(gR,.95,g); } // moss and grass between stones
      if(L==8&&an.y>.7){ float g=smoothstep(.56,.68,n3(vW*.5+23.)*.75+n3(vW*3.1)*.25); vec2 b=P*uTile[9]; alb=mix(alb,texture(tAlb,vec3(b,9.)).rgb*.82,g); }
      if(L==10){ float w=smoothstep(.45,.62,n3(vW*.6+5.)); gR=mix(gR,.07,w); alb*=mix(1.,.62,w); nt=mix(nt,vec3(0,0,1),w*.9); }
      if(uNoise>0.) weather(L,an.y,alb,nt);
      alb*=.86+.34*big; alb=mix(vec3(dot(alb,vec3(.3,.55,.15))),alb,.80);
      vec3 T,B; if(an.y>an.x&&an.y>an.z){T=vec3(1,0,0);B=vec3(0,0,-1);} else if(an.x>an.z){T=vec3(0,0,-sign(vN.x));B=vec3(0,1,0);} else {T=vec3(sign(vN.z),0,0);B=vec3(0,1,0);}
      gN=normalize(gn*max(nt.z,.25)+(T*nt.x+B*nt.y)*(L==22||L==24?0.:.9)); diffuseColor.rgb=alb;`)
      .replace('#include <normal_fragment_begin>', `vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normalize((viewMatrix*vec4(gn,0.)).xyz); float faceDirection=1.;`).replace('#include <normal_fragment_maps>', '')
      .replace('#include <emissivemap_fragment>', `gR=clamp(gR,.045,1.); gAO=mix(1.,gAO,.62); totalEmissiveRadiance=vEmis*(L==24?vec3(3.2):L==23?.62*alb/max(vTint,vec3(.05)):vec3(1.));`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/, 'softSun( directionalShadowMap[ i ], vDirectionalShadowCoord[ i ], 0. )'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 dv; gAmb=volume(vW,gn,dv); float k=clamp(1.+dot(dv,gN)*1.25,.25,2.4); reflectedLight.indirectDiffuse+=gAmb*k*diffuseColor.rgb*1.22*gAO; reflectedLight.directDiffuse*=mix(1.,gAO,.35); }`)
      .replace('#include <opaque_fragment>', `
        { vec3 V=normalize(cameraPosition-vW), S=SUNDIR; float nv=clamp(dot(V,gN),.03,1.), occ=clamp(dot(gAmb,vec3(.4)),0.,1.)*mix(1.,gAO,.8); vec3 sun=reflectedLight.directDiffuse/max(diffuseColor.rgb*mix(1.,gAO,.35),vec3(.05));   // sunlight that lands here, shadow included
          vec3 F0=L==14?mix(vec3(.04),diffuseColor.rgb*1.2,.65):vec3(L==22||L==23?.10:.04), R=reflect(-V,normalize(mix(gn,gN,.7))), H=normalize(V+S);
          #ifdef WATER
          { vec2 q=vec2(n3(vec3(vW.xz*2.3,uTime*.45))-.5,n3(vec3(vW.zx*2.3+9.,uTime*.4))-.5); R=reflect(-V,normalize(vec3(q.x*.05,1.,q.y*.05))); vec2 at=gl_FragCoord.xy/uRes; vec3 m=skyAt(R,.02,uTime)*occ; if(abs(vW.y-uMirrorY)<.15) m=texture(tMirror,clamp(vec2(at.x+q.x*.022,1.-at.y+q.y*.03),.002,.998)).rgb; float f=.30+.70*pow(1.-max(V.y,0.),3.); outgoingLight=mix(outgoingLight*.8,m,f); diffuseColor.a=mix(.55,1.,f); }
          #else
          if(L!=24){ vec3 Fe=F0+(max(vec3(1.-gR),F0)-F0)*pow(1.-nv,5.); outgoingLight+=skyAt(R,gR,uTime)*Fe*occ*(1.-gR*.45)*(L==16||L==8?.5:1.); }
          // light that enters thin things and comes out the other side: leaves, petals, cloth, paper and grass glow when the sun is behind them; crystal carries it inside
          #if NUM_DIR_LIGHT_SHADOWS > 0
          if(L==16||L==18||L==19||L==20||L==8){ float back=clamp(-dot(gn,S)*.6+.4,0.,1.), through=pow(clamp(dot(-V,normalize(S+gN*.35)),0.,1.),3.); float lit=softSun(directionalShadowMap[0],vDirectionalShadowCoord[0],L==8?.12:.45); vec3 deep=pow(max(diffuseColor.rgb,vec3(.001)),vec3(.8))*(L==16||L==8?vec3(1.1,1.25,.45):vec3(1.15,.95,.8)); outgoingLight+=deep*${v3(SUN.map(x => x / Math.PI))}*lit*(back*.38+through*.75)*(L==8?.35:L==18||L==19?.45:1.); }
          #endif
          if(L==23){ float in_=pow(nv,2.); outgoingLight+=diffuseColor.rgb*(gAmb*.35+sun*.5)*in_; }
          #endif
          float nl=max(dot(gN,S),0.); outgoingLight+=min(sun*3.1416*ggx(max(dot(gN,H),0.),max(nl,.05),nv,max(gR,.09)),vec3(9.))*fres(F0,max(dot(V,H),0.)); }
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `
        { vec3 V=vW-cameraPosition; float d=length(V); float f=1.-exp(-pow(max(d-14.,0.)*.0052,1.25)); f=max(f,smoothstep(2.,-26.,vW.y)*.94); vec3 fc=mix(${v3(FOG)},skyColor(normalize(V)),.35); gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,clamp(f,0.,.97)); }`)
      .replace('#include <tonemapping_fragment>', '').replace('#include <fog_fragment>', '');
    // fog must be mixed in linear light, before tone mapping
    const i = s.fragmentShader.indexOf('{ vec3 V=vW-cameraPosition;'), j = s.fragmentShader.indexOf('#include <colorspace_fragment>'); const fog = s.fragmentShader.slice(i, s.fragmentShader.indexOf('\n', i) + 1);
    s.fragmentShader = (s.fragmentShader.slice(0, i) + s.fragmentShader.slice(i + fog.length)).replace('#include <colorspace_fragment>', fog + '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>');
  };
  const toGeo = g => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.position, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.normal, 4, true)); b.setAttribute('aTint', new THREE.BufferAttribute(g.tint, 4, true)); b.setAttribute('aEmis', new THREE.BufferAttribute(g.emis, 4, true)); b.setIndex(new THREE.BufferAttribute(g.index, 1)); b.computeBoundingSphere(); b.computeBoundingBox(); return b; };
  let tris = 0;
  for (const g of mergeParts(glb, ['both', 'decor'], 24)) { const m = new THREE.Mesh(toGeo(g), mat); m.castShadow = g.key !== 'far'; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); tris += g.index.length / 3; }
  const water = [], wet = mat.clone(); wet.onBeforeCompile = mat.onBeforeCompile; wet.defines = { ...wet.defines, WATER: 1 }; wet.transparent = true; for (const g of mergeParts(glb, ['water'], 0, n => n)) { const m = new THREE.Mesh(toGeo(g), wet); m.receiveShadow = true; m.userData.y = m.geometry.boundingBox.max.y; water.push(m); scene.add(m); }

  // the town never moves, so the sun's shadow map is drawn once
  const sun = new THREE.DirectionalLight(new THREE.Color(...SUN.map(x => x / SUN[0])), SUN[0]), c = new THREE.Vector3(44, 0, -14); sun.position.copy(c).addScaledVector(new THREE.Vector3(...SUN_DIR), 140); sun.target.position.copy(c); sun.castShadow = true;
  const big = Math.min(8192, renderer.capabilities.maxTextureSize); sun.shadow.mapSize.set(big, big); Object.assign(sun.shadow.camera, { left: -SHW / 2, right: SHW / 2, top: SHH / 2, bottom: -SHH / 2, near: 20, far: 20 + SHD }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 1.6; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; scene.add(sun, sun.target);

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTime: uniforms.uTime, tSky: uniforms.tSky }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `varying vec3 d; uniform float uTime; ${SKY_GLSL}${SKYBOX} void main(){ vec3 v=normalize(d); float s=max(dot(v,SUNDIR),0.); gl_FragColor=vec4(skyAt(v,0.,uTime)+vec3(9.,7.2,5.)*smoothstep(.99925,.99965,s)+vec3(.9,.7,.45)*pow(s,900.),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); skyMesh.frustumCulled = false; skyMesh.renderOrder = 10; scene.add(skyMesh);

  onStep('Laying collision'); const solid = mergeParts(glb, ['both', 'col'])[0], cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(solid.position, 3)); cg.setIndex(new THREE.BufferAttribute(solid.index, 1)); const bvh = new MeshBVH(cg);
  return { meta, water, sun, bvh, solid: { bvh, tint: solid.tint }, uniforms, tris, solidTris: solid.index.length / 3 };
}
