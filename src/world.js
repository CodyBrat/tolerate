// Loads the map, builds its textures and lighting, and gives back what to draw and what to collide with.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { parseGLB, mergeParts } from './mapmesh.js';
import { LAYERS } from './layers.js';
import { SUN, SUN_DIR, FOG, VOL, VOL_MAX, SKY_TOP, SKY_LOW, GROUND } from './light.js';

export const v3 = a => `vec3(${a.map(x => x.toFixed(4)).join(',')})`;
export const SKY_GLSL = `
vec3 skyColor(vec3 d){ float t=pow(max(d.y,0.),.6); vec3 c=mix(${v3(SKY_LOW)},${v3(SKY_TOP)},t); c=mix(c,${v3(FOG)},smoothstep(.16,-.05,d.y)); float s=max(dot(d,${v3(SUN_DIR)}),0.); return c+vec3(1.,.72,.42)*(pow(s,6.)*.22+pow(s,90.)*.5); }`;
export const NOISE = `
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

async function textureArray(base, suffix, srgb, aniso) {
  const N = 512, data = new Uint8Array(N * N * 4 * LAYERS.length), cv = new OffscreenCanvas(N, N), cx = cv.getContext('2d', { willReadFrequently: true });
  const bmps = await Promise.all(LAYERS.map(async ([n]) => createImageBitmap(await (await fetch(`${base}${n}${suffix}.jpg`)).blob(), { imageOrientation: 'flipY' })));
  bmps.forEach((b, i) => { cx.drawImage(b, 0, 0); data.set(cx.getImageData(0, 0, N, N).data, i * N * N * 4); b.close(); });
  const t = new THREE.DataArrayTexture(data, N, N, LAYERS.length); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function volumes(buf) {
  const [x, y, z] = VOL.n, n = x * y * z * 4, mk = o => { const t = new THREE.Data3DTexture(new Uint8Array(buf, o, n), x, z, y); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
  return [mk(0), mk(n)];
}

export async function loadWorld(name, renderer, scene, onStep = () => {}) {
  const base = `${import.meta.env.BASE_URL}maps/${name}/`, get = async f => (await fetch(base + f)).arrayBuffer();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  onStep('Loading map'); const [glbBuf, lightBuf, meta, tAlb, tNor] = await Promise.all([get('altura.glb'), get('light.bin'), fetch(base + 'altura.json').then(r => r.json()), textureArray(base + 'tex/', '', true, aniso), textureArray(base + 'tex/', '_n', false, aniso)]);
  onStep('Building streets'); const [vCol, vDir] = volumes(lightBuf), glb = parseGLB(glbBuf);

  const uniforms = { tAlb: { value: tAlb }, tNor: { value: tNor }, vCol: { value: vCol }, vDir: { value: vDir }, uTime: { value: 0 }, uTile: { value: LAYERS.map(l => 1 / l[1]) }, uSpec: { value: LAYERS.map(l => l[2]) } };
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff }); mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aTint; attribute vec4 aEmis; varying vec3 vW; varying vec3 vN; varying vec3 vTint; flat varying float vLay; varying vec3 vEmis;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vW=position; vN=normal; vTint=aTint.rgb*aTint.rgb; vLay=floor(aTint.a*255.+.5); vEmis=aEmis.rgb*aEmis.rgb;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; precision highp sampler3D;
      uniform sampler2DArray tAlb,tNor; uniform sampler3D vCol,vDir; uniform float uTime; uniform float uTile[${LAYERS.length}]; uniform float uSpec[${LAYERS.length}];
      varying vec3 vW; varying vec3 vN; varying vec3 vTint; flat varying float vLay; varying vec3 vEmis; float gSpec; vec3 gN; vec3 gAmb;
      ${SKY_GLSL}${NOISE}
      vec2 face(vec3 p,vec3 a){ return a.y>a.x&&a.y>a.z?vec2(p.x,-p.z):a.x>a.z?vec2(-p.z*sign(vN.x),p.y):vec2(p.x*sign(vN.z),p.y); }
      vec3 volume(vec3 p,vec3 n,out vec3 dir){ vec3 q=(p+n*.62-${v3(VOL.min)})/vec3(${VOL.step.map(x => x.toFixed(2)).join(',')}); q=(q+.5)/vec3(${VOL.n.map(x => x.toFixed(1)).join(',')}); vec3 c=texture(vCol,q.xzy).rgb; dir=texture(vDir,q.xzy).rgb*2.-1.; return c*c*${VOL_MAX.toFixed(1)}; }`)
      .replace('#include <map_fragment>', `
      int L=int(vLay+.5); vec3 gn=normalize(vN), an=abs(gn); vec2 P=face(vW,an); vec2 uv=P*uTile[L]; vec2 dx=dFdx(uv),dy=dFdy(uv); vec3 aw=an;
      if(L==25) uv+=vec2(sin(uTime*.35+vW.x*.8),cos(uTime*.3+vW.z*.7))*.05;
      vec3 alb=textureGrad(tAlb,vec3(uv,vLay),dx,dy).rgb*vTint; vec3 nt=textureGrad(tNor,vec3(uv,vLay),dx,dy).rgb*2.-1.; gSpec=uSpec[L];
      float big=n3(vW*.35)*.6+n3(vW*1.1+7.)*.4;
      if(L==0&&an.y<.5){ // render worn away to the brick underneath, mostly low down and at the edges
        float m=n3(vW*vec3(.55,.75,.55)+3.)*.62+n3(vW*2.3)*.26+n3(vW*7.)*.12; float e=smoothstep(.615,.63,m); if(e>0.){ vec2 b=P*uTile[1]; vec2 bx=dFdx(b),by=dFdy(b); vec3 bc=textureGrad(tAlb,vec3(b,1.),bx,by).rgb; bc=mix(bc,vTint*.8,.28); alb=mix(alb,bc,e); nt=mix(nt,textureGrad(tNor,vec3(b,1.),bx,by).rgb*2.-1.,e); } alb*=1.-.34*smoothstep(.585,.614,m)*(1.-smoothstep(.614,.632,m)); alb*=1.-.14*smoothstep(.5,.8,n3(vec3(vW.x*1.7,vW.y*.12,vW.z*1.7))); }
      if((L==3||L==4||L==5||L==6)&&an.y>.7){ float g=smoothstep(.67,.80,n3(vW*.42+11.)*.7+n3(vW*2.7)*.3); vec2 b=P*uTile[8]; alb=mix(alb,texture(tAlb,vec3(b,8.)).rgb*vec3(.95,.95,.9),g*.85*(1.-smoothstep(.2,.8,nt.z*nt.z-.55)*.4)); gSpec*=1.-g; } // moss and grass between stones
      if(L==8&&an.y>.7){ float g=smoothstep(.56,.68,n3(vW*.5+23.)*.75+n3(vW*3.1)*.25); vec2 b=P*uTile[9]; alb=mix(alb,texture(tAlb,vec3(b,9.)).rgb*.82,g); }
      if(L==10){ float w=smoothstep(.45,.62,n3(vW*.6+5.)); gSpec=mix(.05,.75,w); alb*=mix(1.,.62,w); nt=mix(nt,vec3(0,0,1),w*.9); }
      alb*=.86+.34*big; alb=mix(vec3(dot(alb,vec3(.3,.55,.15))),alb,.80);
      vec3 T,B; if(an.y>an.x&&an.y>an.z){T=vec3(1,0,0);B=vec3(0,0,-1);} else if(an.x>an.z){T=vec3(0,0,-sign(vN.x));B=vec3(0,1,0);} else {T=vec3(sign(vN.z),0,0);B=vec3(0,1,0);}
      gN=normalize(gn*max(nt.z,.25)+(T*nt.x+B*nt.y)*(L==22||L==24?0.:.9)); diffuseColor.rgb=alb;`)
      .replace('#include <normal_fragment_begin>', `vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normalize((viewMatrix*vec4(gn,0.)).xyz); float faceDirection=1.;`).replace('#include <normal_fragment_maps>', '')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance=vEmis*(L==24?vec3(3.2):L==23?.62*alb/max(vTint,vec3(.05)):vec3(1.));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 dv; gAmb=volume(vW,gn,dv); float k=clamp(1.+dot(dv,gN)*1.25,.25,2.4); reflectedLight.indirectDiffuse+=gAmb*k*diffuseColor.rgb*1.22; }`)
      .replace('#include <opaque_fragment>', `
        { vec3 V=normalize(vW-cameraPosition); vec3 R=reflect(V,mix(gn,gN,.55)); float F=gSpec*(.10+.90*pow(1.-max(dot(-V,gN),0.),5.)); outgoingLight+=skyColor(R)*F*clamp(dot(gAmb,vec3(.4)),0.,1.)*1.3;
          float sp=pow(max(dot(R,${v3(SUN_DIR)}),0.),40.)*gSpec; outgoingLight+=sp*reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.06))*.9; }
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
  for (const g of mergeParts(glb, ['water'])) { const m = new THREE.Mesh(toGeo(g), mat.clone()); m.material.onBeforeCompile = mat.onBeforeCompile; m.material.transparent = true; m.material.opacity = .72; m.receiveShadow = true; scene.add(m); }

  // the town never moves, so the sun's shadow map is drawn once
  const sun = new THREE.DirectionalLight(new THREE.Color(...SUN.map(x => x / SUN[0])), SUN[0]), c = new THREE.Vector3(44, 0, -14); sun.position.copy(c).addScaledVector(new THREE.Vector3(...SUN_DIR), 140); sun.target.position.copy(c); sun.castShadow = true;
  const big = Math.min(8192, renderer.capabilities.maxTextureSize); sun.shadow.mapSize.set(big, big); Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 74, bottom: -74, near: 20, far: 260 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 1.6; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; scene.add(sun, sun.target);

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTime: uniforms.uTime }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `varying vec3 d; uniform float uTime; ${SKY_GLSL}${NOISE} void main(){ vec3 v=normalize(d); vec3 c=skyColor(v); vec3 q=v*vec3(5.,11.,5.)+vec3(uTime*.006,0.,0.); float n=n3(q)*.5+n3(q*2.1)*.27+n3(q*4.3)*.15+n3(q*9.)*.08; float k=smoothstep(.46,.72,n)*smoothstep(-.12,.12,v.y)*(1.-smoothstep(.55,.95,v.y)*.6); c=mix(c,vec3(1.06,.93,.93),k*.62); gl_FragColor=vec4(c,1.); #include <tonemapping_fragment>
      #include <colorspace_fragment> }`.replace('gl_FragColor=vec4(c,1.); #', 'gl_FragColor=vec4(c,1.);\n#') })); skyMesh.frustumCulled = false; skyMesh.renderOrder = 10; scene.add(skyMesh);

  onStep('Laying collision'); const solid = mergeParts(glb, ['both', 'col'])[0], cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(solid.position, 3)); cg.setIndex(new THREE.BufferAttribute(solid.index, 1)); const bvh = new MeshBVH(cg);
  return { meta, bvh, solid: { bvh, tint: solid.tint }, uniforms, tris, solidTris: solid.index.length / 3 };
}
