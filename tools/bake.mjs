// Bakes sky light, one sun bounce and the lamps into a small 3D grid, so shade is soft and rooms are dark. Workers share the job.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { BufferGeometry, BufferAttribute, Ray, Vector3, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { parseGLB, mergeParts } from '../src/mapmesh.js';
import { LAYERS } from '../src/layers.js';
import { SUN_DIR, SUN, VOL, VOL_MAX, sky } from '../src/light.js';
const [NX, NY, NZ] = VOL.n, TOT = NX * NY * NZ, RAYS = 56, P = f => new URL(f, import.meta.url).pathname;
const MAP = process.argv[2] ?? 'altura';
if (isMainThread) {
  const t0 = Date.now(), rad = new SharedArrayBuffer(TOT * 28), next = new SharedArrayBuffer(4), W = Math.max(2, Math.min(6, cpus().length - 3));
  await Promise.all(Array.from({ length: W }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { rad, next }, argv: [MAP] }); w.on('error', no); w.on('exit', c => c ? no(new Error('worker ' + c)) : ok()); })));
  const F = new Float32Array(rad), bad = i => F[i * 7 + 6] < 0; let nbad = 0; for (let i = 0; i < TOT; i++) if (bad(i)) nbad++;
  // probes stuck inside walls borrow from their neighbours so light does not leak dark or bright through surfaces
  for (let pass = 0; pass < 4; pass++) { const fix = []; for (let y = 0; y < NY; y++) for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { const i = (y * NZ + z) * NX + x; if (!bad(i)) continue; const s = new Array(6).fill(0); let n = 0;
      for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const X = x + a, Y = y + b, Z = z + c; if (X < 0 || Y < 0 || Z < 0 || X >= NX || Y >= NY || Z >= NZ) continue; const k = (Y * NZ + Z) * NX + X; if (bad(k)) continue; n++; for (let q = 0; q < 6; q++) s[q] += F[k * 7 + q]; } if (n) fix.push([i, s.map(v => v / n)]); }
    for (const [i, s] of fix) { F.set(s, i * 7); F[i * 7 + 6] = 1; } }
  // two RGBA8 volumes: colour (square-root coded), then main light direction
  const out = Buffer.alloc(TOT * 8); for (let i = 0; i < TOT; i++) { for (let k = 0; k < 3; k++) { out[i * 4 + k] = Math.min(255, Math.sqrt(Math.max(0, F[i * 7 + k]) / VOL_MAX) * 255); out[TOT * 4 + i * 4 + k] = Math.max(0, Math.min(255, (F[i * 7 + 3 + k] * .5 + .5) * 255)); } out[i * 4 + 3] = out[TOT * 4 + i * 4 + 3] = 255; }
  writeFileSync(P(`../public/maps/${MAP}/light.bin`), out); console.log(`light grid ${NX}x${NY}x${NZ}, ${RAYS} rays, ${W} workers, ${((Date.now() - t0) / 1000).toFixed(1)} s, ${nbad} probes inside walls`);
} else {
  const b = readFileSync(P(`../public/maps/${MAP}/altura.glb`)), glb = parseGLB(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); glb.parts = glb.parts.filter(p => !/^d_(house|tower|isle|cyp_far|farrock|tuft|flower|paper|ivy|wire|bulb)/.test(p.name));
  const g = mergeParts(glb, ['both', 'decor'])[0], geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(g.position, 3)); geo.setIndex(new BufferAttribute(g.index.slice(), 1));
  const bvh = new MeshBVH(geo, { indirect: false }), idx = geo.index.array, avg = JSON.parse(readFileSync(P('../src/layer-avg.json'))), A = LAYERS.map(l => avg[l[0]]);
  const lights = JSON.parse(readFileSync(P(`../maps/${MAP}/out/lights.json`))).map(l => ({ p: new Vector3(l[0], l[2], -l[1]), c: [l[3] * l[6], l[4] * l[6], l[5] * l[6]], skip: l[7] }));
  const walk = JSON.parse(readFileSync(P(`../public/maps/${MAP}/altura.json`))).walk, inW = (x, y) => { let c = false; for (let i = 0, j = walk.length - 1; i < walk.length; j = i++) { const [a, b] = walk[i], [d, e] = walk[j]; if ((b <= y) !== (e <= y) && x < a + (y - b) * (d - a) / (e - b)) c = !c; } return c; };
  const near = (x, y) => { for (let a = -3; a <= 3; a += 3) for (let b = -3; b <= 3; b += 3) if (inW(x + a, y + b)) return true; return false; };   // only light the places players can see up close
  const F = new Float32Array(workerData.rad), C = new Int32Array(workerData.next), sun = new Vector3(...SUN_DIR), ray = new Ray(), sr = new Ray(), o = new Vector3(), dir = [];
  for (let i = 0; i < RAYS; i++) { const y = 1 - 2 * (i + .5) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.39996323; dir.push(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  const skyc = dir.map(d => sky(d.y));
  for (;;) { const row = Atomics.add(C, 0, 1); if (row >= NY * NZ) break; const y = Math.floor(row / NZ), z = row % NZ;
    for (let x = 0; x < NX; x++) { const i = row * NX + x; o.set(VOL.min[0] + x * VOL.step[0], VOL.min[1] + y * VOL.step[1], VOL.min[2] + z * VOL.step[2]); if (!near(o.x, -o.z)) { F.set([.52, .47, .66, .1, .5, .1, 1], i * 7); continue; } const s = [0, 0, 0], L = [0, 0, 0]; let back = 0;
      for (let k = 0; k < RAYS; k++) { ray.origin.copy(o); ray.direction.copy(dir[k]); const h = bvh.raycastFirst(ray, DoubleSide); let c = skyc[k];
        if (h) { if (h.face.normal.dot(dir[k]) > 0) { back++; continue; } const v = idx[h.faceIndex * 3], a = A[g.tint[v * 4 + 3]], al = [0, 1, 2].map(q => a[q] * (g.tint[v * 4 + q] / 255) ** 2), nd = Math.max(0, h.face.normal.dot(sun)); let lit = 0;
          if (nd > 0) { sr.origin.copy(h.point).addScaledVector(h.face.normal, .02); sr.direction.copy(sun); lit = bvh.raycastFirst(sr, DoubleSide) ? 0 : nd; } c = al.map((q, m) => q * (SUN[m] * lit * .34 + .20 + .05 * m)); }
        const w = c[0] * .3 + c[1] * .55 + c[2] * .15; for (let m = 0; m < 3; m++) s[m] += c[m]; L[0] += dir[k].x * w; L[1] += dir[k].y * w; L[2] += dir[k].z * w; }
      if (back > RAYS * .28) { F[i * 7 + 6] = -1; continue; }
      for (let m = 0; m < 3; m++) { s[m] /= RAYS; L[m] /= RAYS; }
      for (const l of lights) { sr.direction.copy(l.p).sub(o); const d = sr.direction.length(); if (d > 8) continue; sr.direction.divideScalar(d || 1); sr.origin.copy(o); if (d > .4 + l.skip) { const h = bvh.raycastFirst(sr, DoubleSide); if (h && h.distance < d - .25 - l.skip) continue; }
        const f = (1 - (d / 8) ** 2) ** 2 / (d * d + .7); for (let m = 0; m < 3; m++) s[m] += l.c[m] * f; const w = (l.c[0] * .3 + l.c[1] * .55 + l.c[2] * .15) * f; L[0] += sr.direction.x * w; L[1] += sr.direction.y * w; L[2] += sr.direction.z * w; }
      const lum = s[0] * .3 + s[1] * .55 + s[2] * .15 || 1; F.set([...s, L[0] / lum, L[1] / lum, L[2] / lum, 1], i * 7); } }
  parentPort.close();
}
