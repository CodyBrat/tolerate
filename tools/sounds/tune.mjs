#!/usr/bin/env node
// Second pass over the recorded pack: gives guns, headshots and kills the weight and ring of a tactical shooter. Adds no outside audio: the extra bass is our own
// recorded drum and explosion, slowed down. Reads the untouched pack from git, so it can be run again and again.   usage: npm run tune
import { execFileSync, spawnSync } from 'node:child_process'; import { statSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../../', import.meta.url).pathname, BASE = '13866b5', SR = 48000, git = f => execFileSync('git', ['-C', ROOT, 'show', `${BASE}:${f}`], { maxBuffer: 1e8 });
const where = JSON.parse(git('src/sound-pack.json')), all = spawnSync('ffmpeg', ['-v', 'error', '-i', '-', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-'], { input: git('public/sounds/pack.flac'), maxBuffer: 1e9 }).stdout, pcm = new Float32Array(all.buffer.slice(all.byteOffset, all.byteOffset + all.length));
// a sound is [left, right]
const raw = k => { const [t, n] = where[k], a = Math.round(t * SR), m = Math.round(n * SR); return [0, 1].map(c => Float64Array.from({ length: m }, (_, i) => pcm[(a + i) * 2 + c])); };
const each = (x, f) => x.map(f), len = x => x[0].length, amp = d => 10 ** (d / 20);
function biquad(x, low, f, q) { const w = 2 * Math.PI * f / SR, c = Math.cos(w), a = Math.sin(w) / 2 / q, b1 = low ? 1 - c : -(1 + c), b0 = Math.abs(b1) / 2, a0 = 1 + a, y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b0 * x2 + 2 * c * y1 - (1 - a) * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
const band = (x, lo, hi) => each(x, y => { if (lo) y = biquad(biquad(y, false, lo, .54), false, lo, 1.3); if (hi) y = biquad(biquad(y, true, hi, .54), true, hi, 1.3); return y; });
const speed = (x, r) => each(x, y => Float64Array.from({ length: Math.floor((y.length - 1) / r) }, (_, i) => { const p = i * r, k = p | 0; return y[k] + (y[k + 1] - y[k]) * (p - k); }));
// loudest moment, in dB, over w seconds
const loud = (x, w = .05) => { const n = Math.min(len(x), w * SR | 0); let s = 0, m = 0; for (let i = 0; i < len(x); i++) { s += x[0][i] ** 2 + x[1][i] ** 2; if (i >= n) s -= x[0][i - n] ** 2 + x[1][i - n] ** 2; if (s > m) m = s; } return 10 * Math.log10(m / 2 / n + 1e-12); };
const mix = (n, parts) => [0, 1].map(c => { const y = new Float64Array(n); for (const [x, g = 1, at = 0] of parts) for (let i = 0, o = at * SR | 0; i < x[c].length && o + i < n; i++) y[o + i] += x[c][i] * g; return y; });
const shape = (x, f) => each(x, y => y.map((v, i) => v * f(i / SR))), unit = x => { const g = amp(-loud(x, .01)); return each(x, y => y.map(v => v * g)); };
// evens out a sound's own fading, so the tail can follow the ring times exactly
const steady = (x, secs = .06) => { const w = secs * SR | 0, p = new Float64Array(len(x) + 1); for (let i = 0; i < len(x); i++) p[i + 1] = p[i] + (x[0][i] ** 2 + x[1][i] ** 2) / 2; return each(x, y => y.map((v, i) => { const a = Math.max(0, i - w), b = Math.min(y.length, i + w); return v / Math.sqrt((p[b] - p[a]) / (b - a) + 1e-9); })); };
const drum = band(raw('planted'), 28, 150), quake = band(raw('blown'), 28, 400), street = band(raw('sniper_far0'), 90, 3000);

// loud: 50 ms level. hz: pitch of the thump. fall: seconds until the thump is 20 dB down. bands: level of <150, 150-600, 600-2500, >2500 Hz against each other.
// ring: seconds until the whole shot is 20 dB and 40 dB down, carried by our street echo and slowed explosion. deep: how much of that is explosion. drum: how hard the thump hits
const G = {
  rifle: { loud: -10.5, hz: 48, fall: .2, bands: [0, -2, -8, -11], n: 1.6, ring: [.205, 1.25], deep: .5 },
  silent: { loud: -15.2, hz: 50, fall: .12, bands: [0, -4, -10, -12], n: 1.0, ring: [.125, .725], deep: .5 },
  smg: { loud: -20.5, hz: 60, fall: .045, bands: [0, 0, -7, -5], n: .09 },
  pistol: { loud: -17.7, hz: 78, fall: .08, bands: [0, 8.5, 2, -4], n: 1.0, ring: [.27, .75], deep: .15, drum: 1.05 },
  revolver: { loud: -13.5, hz: 80, fall: .26, bands: [0, -3, -6, -8], n: 1.5, ring: [.38, 1.22], deep: .6 },
  shotgun: { loud: -12, hz: 45, fall: .2, bands: [0, 4, -2, -1], n: 2.2, ring: [1.1, 1.85], deep: .55 },
  sniper: { loud: -13.8, hz: 70, fall: .26, bands: [0, 0, -3, -4], n: 2.7, ring: [1.6, 2.42], deep: .6 }
};
const FAR = { rifle_far: [-13.5, 50, .16], pistol_far: [-19, 78, .12], revolver_far: [-15.5, 72, .26], shotgun_far: [-14.5, 45, .3], sniper_far: [-15, 60, .35] };
const LEVEL = { draw: -30, swing: -31, swing_heavy: -29, stab_body: -25, stab_wall: -25 };   // the knife is a quiet weapon
const EDGES = [[0, 150], [150, 600], [600, 2500], [2500, 0]];
const thump = (hz, fall, secs) => shape(speed(drum, hz / 88), t => t > secs ? 0 : 10 ** (-t / fall) * Math.min(1, (secs - t) / .03));
// sets how strong each band is without touching its timing
function balance(x, want) { const B = EDGES.map(e => band(x, ...e)), g = [1, 1, 1, 1]; let y = x; for (let k = 0; k < 6; k++) { y = mix(len(x), B.map((b, i) => [b, g[i]])); const now = EDGES.map(e => loud(band(y, ...e), .01)); for (let i = 1; i < 4; i++) g[i] = Math.min(8, Math.max(.05, g[i] * amp((want[i] - (now[i] - now[0])) * .8))); } return y; }
function finish(x, target) { let g = amp(target - loud(x)), y; for (let k = 0; k < 40; k++) { y = each(x, c => c.map(v => { const a = v * g, m = Math.abs(a); return m < .6 ? a : Math.sign(a) * (.6 + .36 * Math.tanh((m - .6) / .36)); })); const d = target - loud(y); if (Math.abs(d) < .05) break; g *= amp(d); } const n = len(y), out = Math.min(n >> 2, .12 * SR | 0); return each(y, c => c.map((v, i) => i > n - out ? v * (.5 + .5 * Math.cos(Math.PI * (i - n + out) / out)) : v)); }
const TAIL = { street: steady(speed(street, .6)), quake: steady(speed(quake, .9)) };
function gun(key, s) {
  const x = unit(raw(key)), n = s.n * SR | 0, y = balance(mix(n, [[x], [unit(thump(s.hz, s.fall, s.n)), s.drum ?? 1.6]]), s.bands); if (!s.ring) return finish(y, s.loud);
  const top = loud(y, .01), [a, b] = s.ring, fade = t => Math.min(1, t / .05) * amp(Math.min(-11, -20 - 20 * (t - a) / (b - a)) + top), bed = mix(n, [[TAIL.street, 1 - s.deep * .5], [TAIL.quake, s.deep]]); return finish(mix(n, [[y], [shape(bed, fade)]]), s.loud);
}
// loudness along the way, [seconds, dB] points joined by straight lines
const curve = P => t => { let i = 1; while (i < P.length - 1 && t > P[i][0]) i++; const [a, x] = P[i - 1], [b, y] = P[i]; return amp(x + (y - x) * Math.min(1, Math.max(0, (t - a) / (b - a)))); };
const cut = (x, a, n) => each(x, y => y.slice(Math.max(0, a * SR | 0), Math.max(0, a * SR | 0) + (n * SR | 0))), busiest = x => { const w = .01 * SR | 0; let m = 0, p = 0; for (let i = 0; i + w <= len(x); i += w) { let s = 0; for (let j = 0; j < w; j++) s += x[0][i + j] ** 2 + x[1][i + j] ** 2; if (s > m) { m = s; p = i; } } return p / SR; };
// gives a short noise its share of energy per band, counted over the whole sound
function share(x, want) { const B = EDGES.map(e => band(x, ...e)), g = [1, 1, 1, 1], all = want.reduce((a, b) => a + b); let y = x; for (let k = 0; k < 8; k++) { y = mix(len(x), B.map((b, i) => [b, g[i]])); const e = EDGES.map(q => band(y, ...q).reduce((a, c) => a + c.reduce((s, v) => s + v * v, 0), 0)), t = e.reduce((a, b) => a + b); for (let i = 0; i < 4; i++) g[i] = Math.min(20, Math.max(.02, g[i] * Math.sqrt(want[i] / all / (e[i] / t + 1e-9)))); } return y; }
// the fifth kill in a row: three rising hits in time with the round-win brass, then that brass an octave down and a triangle ringing out for four and a half seconds
function ace() {
  const n = 4.6, m = n * SR | 0, up = (k, semis) => unit(speed(raw(k), 2 ** (semis / 12))), low = (hz, secs) => unit(speed(drum, hz / 88)), hits = [[up('kill3', 4), .8], [low(73.4), .3], [up('kill5', 2), .75, .39], [low(73.4), .28, .39], [up('kill3', 12), .6, .81], [low(73.4), .2, .81]];
  const brass = unit(steady(speed(cut(raw('won'), .5, 2.35), .5))), bell = unit(steady(speed(raw('kill_head'), 2 ** (-10 / 12) / 4))), ring = mix(m, [[brass, .8], [band(TAIL.quake, 28, 120), .35], [bell, .1]]);
  return finish(mix(m, [...hits, [shape(ring, curve([[0, -30], [.08, -9], [.39, -6], [1, -6], [1.6, -10], [2.4, -16], [3.3, -19], [3.8, -25], [4.4, -36], [4.6, -46]])), 1]]), -14.5);
}
const T = {}; for (const k in where) {
  const kind = k.replace(/\d+$/, ''), x = raw(k);
  if (G[kind]) T[k] = gun(k, G[kind]);
  else if (FAR[kind]) { const [l, hz, fall] = FAR[kind]; T[k] = finish(mix(len(x), [[unit(x)], [unit(thump(hz, fall, .5)), .8]]), l); }
  // a headshot holds its crack for a sixth of a second before it lets go
  else if (kind === 'head') { const m = .6 * SR | 0, hit = balance(mix(m, [[unit(x)], [unit(raw('body1')), .9], [unit(raw('stab_wall')), .8, .004], [unit(thump(78, .22, .4)), .9, .006]]), [0, 0, 3.5, 3.5]), fade = curve([[0, -6], [.02, -2], [.15, -2], [.2, -9], [.26, -18], [.42, -31], [.5, -43], [.6, -62]]), held = share(shape(steady(mix(m, [[unit(x)], [unit(raw('body1')), .9], [thump(78, .5, .5), .6], [TAIL.street, .25]]), .012), fade), [18, 14, 37, 31]); T[k] = finish(mix(m, [[unit(hit), .3], [unit(shape(steady(held, .02), fade)), .9]]), -7); }
  else if (k === 'kill4') T[k] = ace();
  // the knife: the recorded blade with some hand and steel under it, and nothing before it starts
  else if (kind === 'draw') { const at = Math.max(0, busiest(x) - .07), m = .24 * SR | 0; T[k] = finish(share(shape(steady(mix(m, [[unit(cut(x, at, .24))], [unit(raw('equip_small')), .8], [unit(raw('latch')), .6, .05], [thump(80, .2, .2), .15]]), .008), curve([[0, -20], [.012, -6], [.05, -2], [.07, 0], [.1, -1], [.15, -6], [.24, -26]])), [5, 8, 26, 61]), LEVEL.draw); }
  else if (kind === 'swing') { const at = Math.max(0, busiest(x) - .055), m = .17 * SR | 0; T[k] = finish(share(shape(steady(mix(m, [[unit(cut(x, at, .17))], [unit(cut(raw('swing_heavy'), Math.max(0, busiest(raw('swing_heavy')) - .06), .17)), .5], [thump(80, .2, .16), .1]]), .01), curve([[0, -26], [.02, -13], [.045, 0], [.09, -2], [.11, -10], [.17, -28]])), [4, 41, 41, 14]), LEVEL.swing); }
  else if (kind === 'kill') { const m = Math.max(len(x), .85 * SR | 0); T[k] = finish(mix(m, [[unit(x), .95], [unit(speed(drum, [.86, 1.07, .85, .83, .92, .92][+k.slice(4)] * .65)), .95, .01], [shape(unit(quake), t => 10 ** (-1.4 * t) * Math.max(0, 1 - t / .7)), .2, .04]]), -13); }
  else T[k] = LEVEL[kind] ? finish(x, LEVEL[kind]) : x;
}
const gap = .02 * SR | 0, index = {}, total = Object.values(T).reduce((a, x) => a + len(x) + gap, gap), out = new Float32Array(total * 2); let at = gap; for (const k in T) { const x = T[k]; index[k] = [+(at / SR).toFixed(5), +(len(x) / SR).toFixed(4)]; for (let i = 0; i < len(x); i++) { out[(at + i) * 2] = x[0][i]; out[(at + i) * 2 + 1] = x[1][i]; } at += len(x) + gap; }
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', '-', '-sample_fmt', 's16', '-compression_level', '12', ROOT + 'public/sounds/pack.flac'], { input: Buffer.from(out.buffer), maxBuffer: 1e8 }); if (r.status) throw new Error(r.stderr.toString()); writeFileSync(ROOT + 'src/sound-pack.json', JSON.stringify(index)); console.log(`${Object.keys(T).length} sounds, ${(at / SR).toFixed(1)} s, ${(statSync(ROOT + 'public/sounds/pack.flac').size / 1e6).toFixed(2)} MB`);
