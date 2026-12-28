// The sky as a high-range cube picture: clouds far brighter than white where the sun catches them. It is the backdrop and also what every shiny surface reflects,
// blurred to match how rough the surface is. Painted once while loading, so it costs one lookup per pixel in play.
import * as THREE from 'three';
export function bakeSky(renderer, SKY_GLSL, NOISE, size = 1024) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), s = new THREE.Scene();
  const m = new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }',
    fragmentShader: `varying vec3 d; ${SKY_GLSL}${NOISE}
float fbm(vec3 p){ float a=.5,r=0.; for(int i=0;i<7;i++){ r+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.52; } return r; }
float cover(vec3 v){ vec3 q=v*vec3(5.,11.,5.); q+=(vec3(n3(q*.7+4.),n3(q*.7+19.),n3(q*.7+37.))-.5)*1.1; return smoothstep(.47,.78,fbm(q)); }
void main(){ vec3 v=normalize(d), c=skyBase(v); float k=cover(v)*smoothstep(-.12,.12,v.y)*(1.-smoothstep(.55,.95,v.y)*.55); if(k>.002){ float thick=cover(normalize(v+SUNDIR*.045)), lit=exp(-thick*1.5), s=max(dot(v,SUNDIR),0.); vec3 cloud=mix(vec3(.86,.77,.86),vec3(1.62,1.34,1.18),lit)+vec3(2.6,1.9,1.2)*pow(s,10.)*(1.-k)*lit; c=mix(c,cloud,k*.74); } gl_FragColor=vec4(c,1.); }` }));
  s.add(m); const auto = renderer.autoClear; renderer.autoClear = true; new THREE.CubeCamera(.1, 20, rt).update(renderer, s); renderer.autoClear = auto; m.geometry.dispose(); m.material.dispose(); return rt.texture;
}
