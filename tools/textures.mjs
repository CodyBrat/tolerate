// Paints every surface texture from scratch (tileable 512 px albedo, normal, and a map with roughness in red and cavity shade in green) into public/maps/altura/tex.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { LAYERS } from '../src/layers.js';
const N = 512, OUT = new URL('../public/maps/altura/tex/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974634777) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n, mix = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const vn = (u, v, p, s, q = p) => { const x = u * p, y = v * q, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, fa = a * a * (3 - 2 * a), fb = b * b * (3 - 2 * b);
  return mix(mix(h2(mod(i, p), mod(j, q), s), h2(mod(i + 1, p), mod(j, q), s), fa), mix(h2(mod(i, p), mod(j + 1, q), s), h2(mod(i + 1, p), mod(j + 1, q), s), fa), fb); };
const fbm = (u, v, p, s, o = 4, q = p) => { let a = .5, r = 0, t = 0; for (let k = 0; k < o; k++) { r += a * vn(u, v, p << k, s + k, q << k); t += a; a *= .55; } return r / t; };
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
// running-bond blocks: returns id, distance to the joint (in block heights) and position inside
function blocks(u, v, c, r, shift = .5, wob = 0, s = 1) {
  if (wob) { u += (fbm(u, v, 6, s + 50, 2) - .5) * wob; v += (fbm(u, v, 6, s + 60, 2) - .5) * wob; }
  const y = v * r, j = Math.floor(y), x = u * c + mod(j, 2) * shift, i = Math.floor(x), fx = x - i, fy = y - j, a = r / c;
  return { id: h2(mod(i, c), mod(j, r), s), id2: h2(mod(i, c), mod(j, r), s + 9), d: Math.min(Math.min(fx, 1 - fx) * a, Math.min(fy, 1 - fy)), fx, fy };
}
function herring(u, v, n, s = 1, wob = 0) {   // 2:1 bricks laid herringbone; n must be a multiple of 4
  if (wob) { u += (fbm(u, v, 6, s + 50, 2) - .5) * wob; v += (fbm(u, v, 6, s + 60, 2) - .5) * wob; }
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, k = mod(i - j, 4); let bi = i, bj = j, lx = fx, ly = fy, w = 1, h = 1;
  if (k === 0) { w = 2; } else if (k === 1) { w = 2; bi = i - 1; lx = fx + 1; } else if (k === 2) { h = 2; bj = j - 1; ly = fy + 1; } else { h = 2; }
  return { id: h2(mod(bi, n), mod(bj, n), s + (h > 1 ? 7 : 0)), id2: h2(mod(bi, n), mod(bj, n), s + 9), d: Math.min(lx, w - lx, ly, h - ly), fx: lx / w, fy: ly / h };
}
function worley(u, v, p, s) { const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0;
  for (let m = -1; m < 2; m++) for (let n = -1; n < 2; n++) { const q = i + m, r = j + n, dx = q + .15 + .7 * h2(mod(q, p), mod(r, p), s) - x, dy = r + .15 + .7 * h2(mod(q, p), mod(r, p), s + 1) - y, d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; id = h2(mod(q, p), mod(r, p), s + 2); } else if (d < b) b = d; }
  return { a, e: b - a, id }; }
// painted stone: joint, chipped face, light catching the upper edges
const stone = (b, u, v, cols, joint, jw, s, rough = .16) => { const n = fbm(u, v, 8, s, 4), ch = fbm(u, v, 24, s + 5, 3), d = b.d + (ch - .5) * .1, m = ss(jw * .5, jw * 1.6, d); let c = mixc(cols[0], cols[1], b.id); if (cols[2] && b.id2 > .82) c = mixc(c, cols[2], .7);
  c = mul(c, .84 + n * .32 + (b.id2 - .5) * .14); const edge = ss(jw, jw * 2, d) * (1 - ss(jw * 2.2, jw * 4.5, d)); c = mul(c, 1 + edge * (b.fy > .5 ? .2 : -.08)); return [mixc(joint, c, m), m * (.62 + (b.id - .5) * .22) + n * rough + ch * .06]; };
const T = {
  plaster(u, v) { const n = fbm(u, v, 4, 1, 5), b = fbm(u, v, 3, 9, 4, 14), k = ss(.62, .72, fbm(u, v, 7, 21, 4)); return [mul([.93, .92, .90], .82 + n * .24 + (b - .5) * .1 - k * .05), n * .3 - k * .12 + fbm(u, v, 40, 30, 2) * .08]; },
  brick(u, v) { return stone(blocks(u, v, 7, 21, .5, .008, 3), u, v, [[.62, .37, .31], [.73, .47, .38], [.52, .34, .33]], [.64, .56, .51], .11, 3); },
  stoneblock(u, v) { return stone(blocks(u, v, 5, 9, .5, .02, 5), u, v, [[.68, .63, .59], [.77, .71, .65], [.60, .57, .58]], [.52, .47, .46], .055, 5); },
  cobble(u, v) { return stone(herring(u, v, 12, 11, .012), u, v, [[.49, .42, .41], [.61, .52, .48], [.43, .40, .44]], [.33, .29, .30], .09, 11, .22); },
  cobble2(u, v) { return stone(blocks(u, v, 9, 12, .5, .02, 13), u, v, [[.46, .42, .48], [.60, .54, .58], [.42, .40, .48]], [.27, .26, .29], .10, 13, .22); },
  slate(u, v) { return stone(blocks(u, v, 5, 5, 0, .004, 17), u, v, [[.36, .37, .44], [.44, .44, .50], [.32, .34, .42]], [.22, .22, .27], .025, 17, .1); },
  pave(u, v) { return stone(blocks(u, v, 3, 5, .5, .008, 19), u, v, [[.56, .52, .52], [.66, .61, .58], [.50, .48, .52]], [.34, .31, .32], .04, 19, .14); },
  tile(u, v) { return stone(blocks(u, v, 6, 6, 0, .003, 23), u, v, [[.45, .41, .44], [.53, .47, .47], [.41, .39, .44]], [.24, .21, .23], .03, 23, .1); },
  grass(u, v) { const n = fbm(u, v, 5, 31, 4), f = fbm(u, v, 60, 33, 2, 22), t = fbm(u, v, 14, 35, 3); return [mul(mixc([.27, .37, .15], [.46, .55, .22], n * .6 + f * .5), .72 + f * .5), f * .8 + t * .3]; },
  dirt(u, v) { const n = fbm(u, v, 5, 41, 5), w = worley(u, v, 26, 43), p = w.id > .72 ? ss(.36, .2, w.a) : 0; return [mixc(mul(mixc([.50, .38, .26], [.66, .52, .36], n), .82 + fbm(u, v, 40, 45, 2) * .34), [.62, .56, .50], p * .7), n * .5 + p * .5]; },
  mud(u, v) { const n = fbm(u, v, 4, 51, 5), g = fbm(u, v, 32, 53, 3); return [mul(mixc([.31, .28, .29], [.48, .42, .38], ss(.3, .7, n)), .8 + g * .4), ss(.3, .7, n) * .6 + g * .22]; },
  wood(u, v) { const j = Math.floor(v * 5), fy = v * 5 - j, id = h2(mod(j, 5), 1, 61), g = fbm(u + id, v, 3, 63 + mod(j, 5), 4, 48), e = ss(0, .06, Math.min(fy, 1 - fy)); return [mul([.92, .86, .78], (.62 + g * .5 + (id - .5) * .14) * mix(.5, 1, e) * (1 + (fy > .9 ? .08 : 0))), e * .5 + g * .22]; },
  planks(u, v) { const j = Math.floor(v * 7), fy = v * 7 - j, id = h2(mod(j, 7), 1, 71), x = mod(u + id, 1), sx = Math.min(x, 1 - x) * 14, g = fbm(u, v, 3, 73 + mod(j, 7), 4, 56), e = ss(0, .07, Math.min(fy, 1 - fy, sx)); return [mul([.80, .72, .64], (.64 + g * .46 + (id - .5) * .22) * mix(.42, 1, e)), e * .6 + g * .2]; },
  panel(u, v) { const x = u * 2.0 % 1, y = v * 1.0, e = ss(0, .014, Math.min(x, 1 - x)), n = fbm(u, v, 3, 81, 5), st = fbm(u, v, 20, 83, 3, 3); return [mul([.90, .88, .84], (.80 + n * .2 + (st - .5) * .12) * mix(.55, 1, e)), e * .7 + n * .08]; },
  metal(u, v) { const n = fbm(u, v, 5, 91, 5), s = fbm(u, v, 3, 93, 3, 60), r = ss(.66, .8, fbm(u, v, 9, 95, 4)); return [mixc(mul([.86, .87, .90], .72 + n * .3 + (s - .5) * .1), [.55, .44, .36], r * .3), n * .2 - r * .1]; },
  rooftile(u, v) { const j = Math.floor(v * 6), fy = v * 6 - j, x = u * 9, i = Math.floor(x), fx = x - i, id = h2(i, mod(j, 6), 101), b = Math.sin(fx * Math.PI), n = fbm(u, v, 12, 103, 3); return [mul(mixc([.64, .36, .29], [.78, .50, .40], id), (.45 + b * .5) * (.72 + (1 - fy) * .36) * (.8 + n * .4)), b * .7 + (1 - fy) * .5]; },
  leaf(u, v) { const w = worley(u, v, 11, 111), w2 = worley(u + .37, v + .21, 19, 113), n = fbm(u, v, 4, 115, 3); return [mul(mixc([.44, .58, .30], [.86, .92, .62], w.id * .5 + n * .5), .46 + ss(0, .4, w.e) * .42 + ss(0, .3, w2.e) * .22), ss(0, .5, w.e) * .7 + ss(0, .4, w2.e) * .35]; },
  trim(u, v) { const n = fbm(u, v, 5, 121, 5), c = ss(.68, .78, fbm(u, v, 13, 123, 4)); return [mul([.92, .89, .85], .78 + n * .28 - c * .12), n * .25 - c * .2]; },
  fabric(u, v) { const n = fbm(u, v, 5, 131, 4, 3), w = (Math.sin(u * 402.1) * Math.sin(v * 402.1)) * .03; return [mul([.95, .94, .92], .80 + n * .24 + w), n * .6]; },
  paper(u, v) { const n = fbm(u, v, 9, 141, 4), l = ss(.35, .5, vn(u, v, 24, 143, 10)) * (Math.floor(v * 26) % 2); return [mul([.97, .95, .90], .84 + n * .18 - l * .16), n * .1]; },
  petal(u, v) { const n = fbm(u, v, 8, 151, 3); return [mul([1, 1, 1], .78 + n * .28), n * .2]; },
  bark(u, v) { const n = fbm(u, v, 9, 161, 4, 3), r = ss(.35, .6, n); return [mul(mixc([.30, .23, .18], [.56, .45, .35], r), .8 + fbm(u, v, 30, 163, 2) * .35), r]; },
  glass(u, v) { const n = fbm(u, v, 3, 171, 3); return [mul([.86, .90, .96], .7 + n * .4), n * .06]; },
  crystal(u, v) { const x = mod(u * 2 + v * 2, 1), y = mod(u * 2 - v * 2, 1), l = Math.min(x, 1 - x, y, 1 - y), i = h2(Math.floor(u * 2 + v * 2), Math.floor(u * 2 - v * 2 + 8), 181); return [mul([.94, 1, .98], (.62 + i * .4) * mix(1.3, 1, ss(0, .03, l))), i * .5]; },
  glow() { return [[1, 1, 1], 0]; },
  water(u, v) { const n = fbm(u, v, 5, 191, 4); return [mul([.42, .52, .55], .8 + n * .3), n * .35]; }
};
const png = (file, buf) => new Promise((ok, no) => { const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${N}x${N}`, '-i', '-', '-q:v', '3', '-pix_fmt', 'yuvj444p', file]); p.stderr.pipe(process.stderr); p.on('close', c => c ? no(new Error(file)) : ok()); p.stdin.end(buf); });
// how rough each surface is (0 = mirror, 1 = chalk) and how much worn high spots are smoother than the gaps
const ROUGH = { plaster: [.90, .10], brick: [.86, .16], stoneblock: [.80, .22], cobble: [.60, .34], cobble2: [.54, .34], slate: [.48, .28], pave: [.60, .30], tile: [.36, .30], grass: [.92, .06], dirt: [.96, .05], mud: [.62, .30], wood: [.58, .24], planks: [.74, .18], panel: [.56, .16], metal: [.36, .30], rooftile: [.76, .20], leaf: [.52, .20], trim: [.80, .14], fabric: [.95, .04], paper: [.90, .05], petal: [.72, .10], bark: [.94, .08], glass: [.05, .02], crystal: [.10, .04], glow: [1, 0], water: [.03, 0] };
// average height around each texel, wrapping at the edges
const soft = (H, r) => { let A = H; for (const [dx, dy] of [[1, 0], [0, 1]]) { const B = new Float32Array(N * N); for (let a = 0; a < N; a++) { const at = i => A[dx ? a * N + mod(i, N) : mod(i, N) * N + a]; let t = 0; for (let i = -r; i <= r; i++) t += at(i); for (let i = 0; i < N; i++) { B[dx ? a * N + i : i * N + a] = t / (2 * r + 1); t += at(i + r + 1) - at(i - r); } } A = B; } return A; };
const avg = {}, STR = { grass: 3, leaf: 5, metal: 1.2, panel: 2.4, water: 1.4, glass: .5 };
await Promise.all(LAYERS.map(async ([name]) => {
  const col = Buffer.alloc(N * N * 3), nor = Buffer.alloc(N * N * 3), H = new Float32Array(N * N), sum = [0, 0, 0];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [c, h] = T[name](x / N, 1 - (y + 1) / N); H[y * N + x] = h; for (let k = 0; k < 3; k++) { const q = cl(c[k]); col[(y * N + x) * 3 + k] = q * 255; sum[k] += q ** 2.2; } }
  const s = (STR[name] ?? 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = (a, b) => H[mod(b, N) * N + mod(a, N)], dx = (g(x - 1, y) - g(x + 1, y)) * s, dy = (g(x, y + 1) - g(x, y - 1)) * s, l = Math.hypot(dx, dy, 1), o = (y * N + x) * 3; nor[o] = (dx / l * .5 + .5) * 255; nor[o + 1] = (dy / l * .5 + .5) * 255; nor[o + 2] = (1 / l * .5 + .5) * 255; }
  avg[name] = sum.map(v => +(v / N / N).toFixed(4)); await png(`${OUT}${name}.jpg`, col); await png(`${OUT}${name}_n.jpg`, nor);
  const near = soft(H, 5), wide = soft(H, 20), [base, wear] = ROUGH[name], map = Buffer.alloc(N * N * 3); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, up = H[i] - wide[i], g = fbm(x / N, 1 - (y + 1) / N, 14, 301, 3) - .5; map[i * 3] = cl(base - up * wear * 1.6 + g * wear * .9, .02) * 255; map[i * 3 + 1] = cl(1 - Math.max(0, near[i] - H[i]) * 1.5 - Math.max(0, wide[i] - H[i]) * .9, .25) * 255; map[i * 3 + 2] = cl(H[i]) * 255; } await png(`${OUT}${name}_m.jpg`, map);
}));
writeFileSync(new URL('../src/layer-avg.json', import.meta.url), JSON.stringify(avg));
console.log('textures', LAYERS.length);
