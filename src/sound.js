// Every sound is a real recording: public/sounds/pack.flac holds them all, sound-pack.json says where each one starts and how long it is. Cut by tools/sounds/build.py, then weighted by tools/sounds/tune.mjs.
import WHERE from './sound-pack.json';
const TAKES = {}; for (const k in WHERE) (TAKES[k.startsWith('kill') ? k : k.replace(/\d+$/, '')] ??= []).push(k);
// How loud each reload sits under its own gun.
const RELOAD = { rifle: .4, silent: 1.06, smg: .55, pistol: .68, revolver: .7, shotgun: .45, sniper: .54 };
const ECHO = { rifle: .3, silent: .16, smg: .08, pistol: .24, revolver: .38, shotgun: .36, sniper: .5 };
export class Sound {
  constructor() { this.on = false; this.volume = +(globalThis.localStorage?.getItem('tolerate.vol') ?? .7); this.log = []; this.wet = 1; this.away = 0; this.last = {}; this.hands = []; this.file = fetch(import.meta.env.BASE_URL + 'sounds/pack.flac').then(r => { if (!r.ok) throw new Error(`pack.flac: ${r.status}`); return r.arrayBuffer(); }); this.file.catch(() => {}); }
  start() {
    if (this.on) { this.c.resume(); return; } const c = this.c = new AudioContext({ latencyHint: 'interactive' }); this.on = true; const out = this.out = this.bus = c.createGain(), lim = c.createDynamicsCompressor();
    out.gain.value = this.volume; lim.threshold.value = -5; lim.knee.value = 5; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .14; out.connect(lim).connect(c.destination); const cv = this.echo = c.createConvolver(), eg = c.createGain(); eg.gain.value = .9; cv.connect(eg).connect(out);
    this.ready = this.file.then(b => c.decodeAudioData(b)).then(p => { const [t, n] = WHERE.echo, r = p.sampleRate, ir = c.createBuffer(2, n * r | 0, r); for (let k = 0; k < 2; k++) ir.copyToChannel(p.getChannelData(k).subarray(t * r | 0, (t * r | 0) + ir.length), k); cv.buffer = ir; this.pack = p; }).catch(e => console.error('sounds did not load', e));
  }
  level(v) { this.volume = v; localStorage.setItem('tolerate.vol', v); if (this.on) this.out.gain.value = v; }
  // plays one take of a sound, never the same take twice in a row
  take(n, vol = 1, { at = 0, rate = 1, vary = 0, echo = 0, low = 0 } = {}) {
    const all = TAKES[n]; if (!all || !this.pack) return; let i = Math.random() * all.length | 0; if (all.length > 1 && i === this.last[n]) i = (i + 1) % all.length; this.last[n] = i; const [t, len] = WHERE[all[i]], c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.pack; s.playbackRate.value = rate * (1 + (Math.random() - .5) * vary); g.gain.value = vol;
    let end = s.connect(g); if (low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; end = g.connect(f); } end.connect(this.bus); if (echo) { const e = c.createGain(); e.gain.value = echo * this.wet; end.connect(e).connect(this.echo); } s.start(c.currentTime + Math.max(0, at), t, len); return s;
  }
  play(n, a) { this.log.push(n); if (this.log.length > 60) this.log.shift(); if (this.pack) this['_' + n]?.(a); }
  // the same sound from somewhere in the town: quieter, duller and to one side. ear = camera, far = distance where it is gone
  from(p, ear, n, a, far = 60) { const dx = p.x - ear.position.x, dy = p.y - ear.position.y, dz = p.z - ear.position.z, d = Math.hypot(dx, dy, dz); if (d > far) return; this.log.push(n + '@'); if (this.log.length > 60) this.log.shift(); if (!this.pack) return; const c = this.c, y = ear.rotation.y, side = d < .5 ? 0 : (dx * Math.cos(y) - dz * Math.sin(y)) / d, g = c.createGain(), f = c.createBiquadFilter(), s = c.createStereoPanner(), k = (1 - d / far) ** 1.3 / (1 + d * .07); g.gain.value = k; f.type = 'lowpass'; f.frequency.value = 900 + 15000 * Math.exp(-d / 16); s.pan.value = side * .85; g.connect(f).connect(s).connect(this.out); this.bus = g; this.wet = Math.min(1, k * 1.6); this.away = Math.max(d, .01); try { this['_' + n]?.(a); } finally { this.bus = this.out; this.wet = 1; this.away = 0; } setTimeout(() => s.disconnect(), 6000); }
  // reload noises stop when the hands do something else
  busy(s) { if (s) this.hands.push(s); } free() { for (const s of this.hands) s.stop(); this.hands = []; }
  _shot(id) { if (!this.away) this.free(); const far = this.away > 24 && TAKES[id + '_far'] ? '_far' : ''; this.take(id + far, 1, { vary: .03, echo: ECHO[id] }); if (this.away > 14) return; if (id === 'shotgun') this.take('pump', .8, { at: .27 }); if (id === 'sniper') { this.take('bolt_open', .9, { at: .4 }); this.take('bolt_close', .9, { at: .84 }); } }
  _dry() { this.take('dry', 1, { vary: .06 }); }
  _equip(id) { this.free(); this.take(id === 'knife' ? 'draw' : id === 'pistol' || id === 'revolver' || id === 'smg' ? 'equip_small' : 'equip_big', 1, { vary: .05 }); }
  // every part lands on the same moment of the reload the arms animation shows. lead: how far into the recording its click is
  _reload({ time, id, empty }) {
    const level = RELOAD[id] ?? .6; this.free(); const on = (n, share, lead, vol = 1) => this.busy(this.take(n, vol * level, { at: time * share - lead, vary: .03 }));
    if (id === 'shotgun') { for (let i = 0; i < 4; i++) on('shell', .21 + i * .175, .2); on('rack', .9, .13); return; } if (id === 'revolver') { on('cyl_open', .14, .03); on('brass', .27, .02); on('cyl_load', .6, .13); on('cyl_close', .8, .02); return; }
    const k = id === 'pistol' ? '_pistol' : id === 'smg' ? '_smg' : ''; on('cyl_load', .04, .03, .45); on('mag_out' + k, .18, .09); on('mag_in' + k, .59, .09); on('mag_in_smg', .68, .09, .5); if (empty) { if (k === '_pistol') on('slide', .77, .1); else if (k) on('charge_smg', .82, .04); else on('charge', .77, .08); }
  }
  _hit(z) { if (z === 'head') this.take('head', 1, { vary: .03, echo: .08 }); else this.take('body', 1, { vary: .08 }); } _break() { this.take('break', 1, { vary: .05, echo: .06 }); }
  _kill({ n, head }) { this.take('kill' + Math.min(Math.max(n, 1) - 1, 5), 1, { at: .03, echo: .12 }); if (head) this.take('kill_head', 1, { at: .1, echo: .15 }); }
  // other people's steps come through clearer than your own, so you can hear them coming
  _step({ run, soft }) { this.take('step', (run ? 1 : .3) * (this.away ? 2.6 : .8), { vary: .12, low: run && !soft ? 0 : 1500, echo: run ? .05 : 0 }); } _jump() { this.take('jump', this.away ? 2 : 1, { vary: .1 }); } _land(v) { this.take('land', (.35 + .65 * v) * (this.away ? 1.6 : 1), { vary: .08, echo: .06 }); }
  _swing(heavy) { this.take(heavy ? 'swing_heavy' : 'swing', 1, { vary: .1 }); } _stab(kind) { this.take(kind === 'body' ? 'stab_body' : 'stab_wall', 1, { vary: .08, echo: .06 }); }
  _wall(d) { this.take('wall', .9 / (1 + d * .12), { at: d / 340, vary: .2, echo: .08 }); } _zoom(on) { this.take(on ? 'zoom_in' : 'zoom_out'); } _ui() { this.take('ui'); } _hurt() { this.take('hurt', 1, { vary: .08 }); }
  _beep(fast) { this.take('beep', 1.5, { rate: fast ? 1.15 : 1, echo: .12 }); } _planting() { this.take('latch', .7); for (let i = 0; i < 7; i++) this.take('key', 1, { at: .25 + i * .5, rate: .7 + i * .06 }); } _planted() { this.take('planted', 1, { echo: .15 }); }
  _defusing() { this.take('defusing', 1, { echo: .05 }); } _half() { this.take('half', 1.2); } _defused() { this.take('defused', 1, { echo: .15 }); } _blown() { this.take('blown', 1.3, { echo: .4 }); }
  _pick() { this.take('pick'); } _drop() { this.take('drop', 1, { vary: .06, echo: .05 }); } _barrier() { this.take('barrier', 1, { echo: .1 }); } _tick() { this.take('tick'); } _buy() { this.take('buy', 1, { vary: .04 }); } _poor() { this.take('poor'); } _won() { this.take('won', 1, { echo: .1 }); } _lost() { this.take('lost', 1, { echo: .1 }); }
}
