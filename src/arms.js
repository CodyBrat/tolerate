// What the player is holding: switching, firing clock, recoil, spread, aiming and reloading. No browser needed, so tests drive it directly.
import { WEAPONS, curve } from './weapons.js';
const ACCURATE = .275; // below this share of full speed a moving shot is as good as a still one
export class Arms {
  constructor(emit = () => {}, rng = Math.random) { this.emit = emit; this.rng = rng; this.t = 0; this.slots = { 1: 'rifle', 2: 'pistol', 3: 'knife' }; this.ammo = {}; for (const k in WEAPONS) this.fill(k); this.id = null; this.last = 'pistol';
    this.next = 0; this.heat = 0; this.top = 0; this.lastShot = -9; this.count = 0; this.side = 1; this.flipAt = 0; this.off = { p: 0, y: 0 }; this.kick = { p: 0, y: 0 }; this.ads = 0; this.zoomStep = 0; this.busy = null; this.was = {}; this.queued = -9; this.landed = -9; this.air = false; this.pending = null; this.take('rifle'); }
  get w() { return WEAPONS[this.id]; } get mag() { return this.ammo[this.id].mag; } get res() { return this.ammo[this.id].res; }
  fill(k) { this.ammo[k] = { mag: WEAPONS[k].mag ?? 0, res: WEAPONS[k].res ?? 0 }; }
  give(k) { this.slots[WEAPONS[k].slot] = k; this.fill(k); this.id = null; this.take(k); }
  take(k) { if (!k || k === this.id) return; this.last = this.id ?? this.last; this.id = k; this.calm(); this.ads = 0; this.zoomStep = 0; this.next = 0; this.pending = null; this.queued = -9; this.busy = { what: 'equip', from: this.t, to: this.t + this.w.equip }; this.emit({ type: 'equip', id: k }); }
  slot(n) { this.take(this.slots[n]); }
  swap() { this.take(Object.values(this.slots).includes(this.last) ? this.last : this.slots[2]); }
  // back to a pistol and knife
  strip() { this.slots = { 1: null, 2: 'pistol', 3: 'knife' }; this.fill('pistol'); this.id = null; this.take('pistol'); }
  // hand over the main weapon, rounds included
  release() { const id = this.slots[1]; if (!id) return null; const a = { id, ...this.ammo[id] }; this.slots[1] = null; if (this.id === id) { this.id = null; this.take(this.slots[2]); } return a; }
  calm() { this.heat = this.top = this.count = 0; this.off.p = this.off.y = 0; this.side = this.rng() < .5 ? -1 : 1; }
  progress(what) { return this.busy?.what === what ? Math.min(1, (this.t - this.busy.from) / (this.busy.to - this.busy.from)) : -1; }
  get aiming() { return !!this.w.ads && this.ads > .6; }
  get speed() { return this.w.ads && this.ads > .5 ? this.w.ads.speed : this.w.speed; }
  get zoom() { const a = this.w.ads; if (!a) return 1; const z = a.scope && this.zoomStep === 2 ? a.zoom2 : a.zoom, k = a.scope ? (this.ads > .7 ? 1 : 0) : this.ads * this.ads * (3 - 2 * this.ads); return 1 + (z - 1) * k; }
  startReload() { const a = this.ammo[this.id]; if (this.w.melee || this.busy || a.mag >= this.w.mag || a.res <= 0) return false; this.zoomStep = 0; this.busy = { what: 'reload', from: this.t, to: this.t + this.w.reload, empty: a.mag === 0 }; this.emit({ type: 'reload', id: this.id, empty: a.mag === 0 }); return true; }
  // body = { speed: share of full run speed 0..1, ground, crouch }
  moveError(b) { const m = this.w.move; if (!m) return 0; let e = 0; if (!b.ground) e = m.air; else if (b.speed >= ACCURATE) e = b.crouch ? m.crouch : b.speed > .62 ? m.run : m.walk[0] + (m.walk[1] - m.walk[0]) * (b.speed - ACCURATE) / (.62 - ACCURATE);
    const s = this.t - this.landed; if (b.ground && s < .225) e += .7 * (1 - s / .225); return e; }
  spread(b, base = curve(this.w.error, this.heat)) { const w = this.w; let e = base * (b.crouch && b.ground ? w.crouchErr ?? .85 : 1); if (this.aiming) e = Math.max(0, e * w.ads.errMul + w.ads.errAdd); return e + this.moveError(b); }
  recoil(b) { const w = this.w, h = this.heat < .5 ? 0 : this.heat + 1, k = (this.aiming ? w.ads.kick : 1) * (b.crouch && b.ground ? .85 : 1); // the curve is read one shot ahead, the first shot is dead on
    if (w.protect && this.count >= w.protect && this.t - this.flipAt > .6 && this.rng() < .1) { this.side = -this.side; this.flipAt = this.t; }
    const want = curve(w.yaw, h) * this.side * k; this.off.y += Math.max(-.95, Math.min(.95, want - this.off.y)); this.off.p = curve(w.pitch, h) * k * (b.speed > .62 && b.ground ? w.runKick ?? 1 : 1); return this.off; }
  disc(e) { const r = e * Math.sqrt(this.rng()), a = this.rng() * Math.PI * 2; return [r * Math.cos(a), r * Math.sin(a)]; }
  shoot(b, alt) { const w = this.w, a = this.ammo[this.id], n = alt ? w.alt.rays : w.pellets ?? 1, o = this.recoil(b), e = this.spread(b, alt ? w.alt.error : undefined), rays = []; for (let i = 0; i < n; i++) rays.push(this.disc(e));
    a.mag -= alt ? Math.min(a.mag, w.alt.ammo) : 1; this.emit({ type: 'shot', id: this.id, alt, rays, pitch: o.p, yaw: o.y, error: e, n: this.count, aimed: this.aiming, left: a.mag }); this.count++; this.heat = Math.min(this.heat + (alt ? 3 : 1), w.mag); this.top = this.heat; this.lastShot = this.t; }
  update(dt, i, b) { // i = { fire, alt, reload }
    const end = this.t + dt, w = this.w, press = i.fire && !this.was.fire, pressAlt = i.alt && !this.was.alt; if (this.air && b.ground) this.landed = end; this.air = !b.ground; this.t = end;
    if (this.busy && end >= this.busy.to) { if (this.busy.what === 'reload') { const a = this.ammo[this.id], n = Math.min(w.mag - a.mag, a.res); a.mag += n; a.res -= n; this.emit({ type: 'reloaded', id: this.id }); } this.busy = null; }
    if (i.reload && !this.was.reload) this.startReload();
    if (w.ads) { if (w.ads.scope) { if (pressAlt && !this.busy) { this.zoomStep = (this.zoomStep + 1) % 3; this.emit({ type: 'zoom', step: this.zoomStep }); } } else this.zoomStep = i.alt && !this.busy ? 1 : 0;
      const bolt = w.ads.scope && end - this.lastShot < .95 / w.rate && this.count > 0 && end - this.lastShot > .06, on = this.zoomStep && !this.busy && !bolt; this.ads = Math.max(0, Math.min(1, this.ads + (on ? dt : -dt * 1.4) / w.ads.time)); }
    const rate = this.aiming ? w.ads.rate : w.rate, gap = 1 / rate;
    if (this.heat > 0 && end - this.lastShot > gap * 1.15) { this.heat = Math.max(0, this.heat - this.top / w.recover * dt); if (!this.heat) this.calm(); }
    if (press) this.queued = end; const altShot = pressAlt && w.alt; if (altShot) this.queuedAlt = end;
    if (w.melee) this.swing(end, i, dt); else if (!this.busy) {
      const want = w.auto ? i.fire : end - this.queued < .12, wantAlt = w.alt && end - (this.queuedAlt ?? -9) < .12; const a = this.ammo[this.id];
      if (want || wantAlt) { if (this.next < end - Math.max(gap, dt)) this.next = Math.max(end - dt, 0) + (press || altShot ? dt : 0); // idle for a while: start a fresh clock
        while (this.next <= end + 1e-9 && a.mag > 0) { this.shoot(b, !!wantAlt); this.next += 1 / (wantAlt ? w.alt.rate : rate); if (!w.auto) { this.queued = this.queuedAlt = -9; break; } } }
      if (a.mag <= 0 && end >= this.next) { if (press) this.emit({ type: 'dry' }); this.startReload(); } }
    // what the view shows: eases toward the recoil offset while firing and back to zero after
    const hot = this.heat > 0 && end - this.lastShot < gap * 1.3, k = 1 - Math.exp(-dt * (hot ? 22 : 11)); this.kick.p += ((hot ? this.off.p : 0) - this.kick.p) * k; this.kick.y += ((hot ? this.off.y : 0) - this.kick.y) * k;
    this.was = { fire: i.fire, alt: i.alt, reload: i.reload };
  }
  swing(end, i) { if (this.pending && end >= this.pending.at) { const p = this.pending; this.pending = null; this.emit({ type: 'melee', heavy: p.heavy }); }
    if (this.busy || this.pending || end < this.next) return; const heavy = !!i.alt; if (!i.fire && !heavy) return; this.count++; this.lastShot = end; this.next = end + 1 / (heavy ? this.w.alt.rate : this.w.rate); this.pending = { at: end + (heavy ? .28 : .12), heavy }; this.emit({ type: 'swing', heavy, n: this.count }); }
}
