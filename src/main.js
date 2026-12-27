import * as THREE from 'three';
import { loadWorld } from './world.js';
import { Player } from './player.js';
import { Hud } from './hud.js';
const $ = s => document.querySelector(s), q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas: $('#game'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70.53, 1, .06, 700); cam.rotation.order = 'YXZ';
// 103 degrees across at 16:9, the vertical angle stays fixed on wider screens
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); document.documentElement.style.setProperty('--u', Math.min(innerWidth / 1920, innerHeight / 1080)); const m = $('#minimap'), s = Math.round(382 * Math.min(innerWidth / 1920, innerHeight / 1080) * Math.min(devicePixelRatio, 2)); if (m.width !== s) m.width = m.height = s; };
addEventListener('resize', resize); resize();
const world = await loadWorld('altura', renderer, scene, t => { $('#status').textContent = t; }).catch(e => { $('#status').textContent = 'Map failed to load: ' + e.message; throw e; });
const player = new Player(world.bvh), hud = new Hud(world.meta); let side = q.get('side') === 'def' ? 'dfn' : 'att', si = 0;
const respawn = () => { const l = world.meta.spawns[side], s = l[si++ % l.length]; player.home = [...s, side === 'att' ? -Math.PI / 2 : Math.PI / 2]; player.spawn(...player.home); };
respawn();
const keys = {}, KEY = { KeyW: 'fwd', KeyS: 'back', KeyA: 'left', KeyD: 'right', ArrowUp: 'fwd', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'walk', ControlLeft: 'crouch', KeyC: 'crouch' };
let sens = +(localStorage.getItem('tolerate.sens') ?? .4); const live = () => document.pointerLockElement === renderer.domElement;
addEventListener('keydown', e => { if (KEY[e.code]) { keys[KEY[e.code]] = true; if (live()) e.preventDefault(); } if (e.code === 'KeyT' && !e.repeat) { side = side === 'att' ? 'dfn' : 'att'; respawn(); } if (e.code === 'KeyR' && !e.repeat) respawn(); });
addEventListener('keyup', e => { if (KEY[e.code]) keys[KEY[e.code]] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
// one count turns 0.07 degrees at sensitivity 1
addEventListener('mousemove', e => { if (live()) player.look(e.movementX, e.movementY, sens * .07 * Math.PI / 180); });
const lock = async () => { try { await renderer.domElement.requestPointerLock({ unadjustedMovement: true }); } catch { await renderer.domElement.requestPointerLock(); } };
$('#play').onclick = lock; $('#sens').value = sens; $('#sensv').textContent = sens; $('#sens').oninput = e => { sens = +e.target.value; $('#sensv').textContent = sens; localStorage.setItem('tolerate.sens', sens); };
document.addEventListener('pointerlockchange', () => { if (live()) entered = true; document.body.classList.toggle('playing', live()); });
document.body.classList.add('ready'); $('#play').focus();
let last = performance.now(), free = null, entered = false;
const frame = now => { const dt = Math.min(.1, (now - last) / 1000); last = now; world.uniforms.uTime.value = now / 1000; if (!free) { if (entered) { player.update(dt, keys); cam.position.copy(player.eye); cam.rotation.set(player.pitch, player.yaw, 0); }
    else { const s = Math.sin(now / 9000); cam.position.set(35.6 + s * .5, 6.6, -5.2); cam.rotation.set(-.12, -1.02 + s * .05, 0); } } renderer.render(scene, cam); hud.draw(player, dt); };
renderer.setAnimationLoop(frame);
// used by the automated checks
window.T = { world, scene, player, keys, cam, renderer, view(x, y, z, yaw, pitch = 0) { free = true; cam.position.set(x, z, -y); cam.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180, 0); }, walk() { free = null; entered = true; }, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }) };
