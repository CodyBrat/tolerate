// Walks the real player body through the real collision mesh. Run: npm test
import { readFileSync } from 'node:fs'; import { BufferGeometry, BufferAttribute, Vector3 } from 'three'; import { MeshBVH } from 'three-mesh-bvh';
import { parseGLB, mergeParts } from '../src/mapmesh.js'; import { Player, MOVE } from '../src/player.js';
const P = f => new URL(f, import.meta.url), b = readFileSync(P('../public/maps/altura/altura.glb')), meta = JSON.parse(readFileSync(P('../public/maps/altura/altura.json')));
const g = mergeParts(parseGLB(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), ['both', 'col'])[0], geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(g.position, 3)); geo.setIndex(new BufferAttribute(g.index, 1)); const bvh = new MeshBVH(geo);
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; }, DT = 1 / 60;
const at = p => [p.pos.x, -p.pos.z, p.pos.y], f1 = v => v.map(x => x.toFixed(1)).join(', ');
const run = (p, wp, lim = 60) => { let t = 0; for (const [x, y] of wp) { let best = 1e9, stall = 0; for (;;) { const dx = x - p.pos.x, dy = y + p.pos.z, d = Math.hypot(dx, dy); if (d < .5) break; p.yaw = Math.atan2(-dx, dy); p.update(DT, { fwd: true }); t += DT; if (d < best - .02) { best = d; stall = 0; } else stall += DT; if (stall > 1 || t > lim) return { t, stuck: [x, y], here: at(p) }; } } return { t }; };
const A = [6, 6, 2], D = [100, 15, 3], R = {
  'attackers to A site by A main': [A, [[8, 30], [9.5, 34.6], [18, 34.5], [22, 39], [25, 44], [41, 44.1], [47, 44.5], [47, 60.6], [58, 60.8], [68, 60.8], [70, 58]], 5],
  'attackers to B site by B main': [A, [[12, -1], [12, -12], [30, -21], [44, -26], [49, -26.4], [57.4, -26.4], [57.8, -12], [66, -12], [66, -16.5], [66, -26], [69.6, -30], [73, -36]], 1],
  'mid top, down the canal steps, under the bridge, up to pizza': [[20, 34, 4], [[21, 24], [23, 18.5], [29, 18], [35, 17], [38, 14], [44, 13.6], [47, 12], [52, 11], [58, 11], [66, 12.5], [84, 12]], 3],
  'mid top along the loggia, over the bridge, to mid link': [[20, 34, 4], [[21, 24], [30, 23.3], [41.1, 23.2], [41.1, 14], [41.1, 6], [41.3, 0], [41, -6], [38, -18]], 2],
  'loggia to A site by catwalk and tree': [[30, 23.3, 4], [[41, 23.3], [50, 23.6], [51, 32], [53, 34.4], [58, 34.6], [59.8, 44], [59.8, 51], [58.5, 60.8], [68, 60.8]], 5],
  'defenders to A heaven': [D, [[98, 24], [93.2, 25], [93.2, 34], [93.4, 48.4], [82, 48.6], [81.4, 60]], 8],
  'defenders to A site by garden and tree': [D, [[98, 24], [93.2, 25], [93.2, 31.8], [76, 31.6], [73, 39.6], [66, 41.3], [60, 42], [59.8, 51], [58.5, 60.8], [68, 60.8]], 5],
  'defenders to B site by the CT lane': [D, [[93.4, 9], [93.4, -12], [84, -12], [66, -12], [66, -26], [69.6, -30], [80, -36]], 1],
  'defenders to mid by pizza': [D, [[90, 20], [85, 20], [84.8, 13], [66, 12.5], [58, 11], [52, 11]], 2],
  'market to B site down the back stairs': [[84.8, 13, 3], [[75, 11.6], [74.5, 3], [75.2, -4], [80, -4.4], [80, -11], [86, -14], [86, -24]], 1],
  'B site into the boat house and out': [[73, -36, 1], [[73.2, -39], [73.2, -42.5], [81.7, -43], [81.7, -38]], 1] };
for (const [n, [s, wp, z]] of Object.entries(R)) { const p = new Player(bvh); p.home = [...s, 0]; p.spawn(...s, 0); for (let i = 0; i < 20; i++) p.update(DT, {}); const r = run(p, wp); ok(!r.stuck && Math.abs(p.pos.y - z) < .35, `${n}: ${r.stuck ? `stuck at ${f1(r.here)} heading for ${r.stuck}` : r.t.toFixed(1) + ' s, ends at height ' + p.pos.y.toFixed(2)}`); }
{ const p = new Player(bvh); p.home = [2, 8, 2, 0]; p.spawn(2, 8, 2, 0); for (let i = 0; i < 60; i++) p.update(DT, { fwd: true }); const v = Math.hypot(p.vel.x, p.vel.z); ok(Math.abs(v - MOVE.run * MOVE.rifle) < .02, `run speed with a rifle ${v.toFixed(2)} m/s`);
  p.spawn(2, 8, 2, 0); for (let i = 0; i < 20; i++) p.update(DT, {}); const y0 = p.pos.y; let top = 0; p.tick(MOVE.step, { jump: true }); for (let i = 0; i < 200; i++) { p.tick(MOVE.step, {}); top = Math.max(top, p.pos.y - y0); } ok(Math.abs(top - .91) < .03, `jump height ${top.toFixed(2)} m`);
  const go = fps => { p.spawn(0, 10, 2, 0); for (let i = 0; i < fps * 2; i++) p.update(1 / fps, { fwd: true }); return -p.pos.z; }; const a = go(30), c = go(144); ok(Math.abs(a - c) < .06, `same distance at 30 and 144 fps (${a.toFixed(2)} and ${c.toFixed(2)})`); }
{ let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, inW = (x, y, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [d, e] = l[j]; if ((b <= y) !== (e <= y) && x < a + (y - b) * (d - a) / (e - b)) c = !c; } return c; }; let out = 0, fell = 0, mad = 0; const where = [];
  const S = [...meta.spawns.att, ...meta.spawns.dfn, [72, 60, 5], [80, -36, 1], [44, 14, 0], [50, 23, 4], [76, 3, 3], [30, -20, 2]];
  for (const s of S) { const p = new Player(bvh); p.home = [...s, 0]; p.spawn(...s, 0); let inp = {}; for (let i = 0; i < 60 * 45; i++) { if (i % 40 === 0) { p.yaw += (rnd() - .5) * 2.4; inp = { fwd: rnd() < .92, left: rnd() < .2, right: rnd() < .2, jump: rnd() < .4, crouch: rnd() < .12 }; } p.update(DT, inp); if (p.pos.y < -1.5) { fell++; where.push(f1(at(p))); break; } if (p.vel.length() > 20) mad++; }
    const [x, y] = at(p); if (!inW(x, y, meta.walk.map(q => q)) ) { out++; where.push(f1(at(p))); } }
  ok(!fell && !out && !mad, `${S.length} random runners, 45 s each, jumping: ${fell} fell through, ${out} ended outside the map ${where.join(' | ')}`); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
