// Practice targets: some stand, some strafe like a player. They take damage, fall, and come back. Rules only, drawing is in botview.js.
import { Vector3, Box3, Line3 } from 'three';
import { traceMap } from './hit.js'; import { wound } from './weapons.js';
const HOME = [['Attacker Spawn', 5, 3], ['A Lobby', 1, 1], ['A Main', 1, 0], ['A Site', 2, 1], ['A Garden', 1, 0], ['Mid Top', 1, 1], ['Mid Quay', 1, 0], ['Mid Bottom', 1, 1], ['Market', 1, 0], ['B Lobby', 1, 1], ['B Main', 1, 0], ['B Site', 2, 1], ['Defender Spawn', 3, 2]]; // place, how many, how many of them strafe
const NAMES = ['Dummy', 'Rook', 'Tin', 'Pascal', 'Bolt', 'Cog', 'Hinge', 'Rivet', 'Spool', 'Gasket', 'Lathe', 'Shim', 'Flange', 'Dowel', 'Truss', 'Mortar', 'Trowel', 'Anvil', 'Caliper', 'Washer', 'Bracket'];
const down = new Vector3(0, -1, 0);
export class Bots {
  constructor(solid, meta, seed = 11) { this.solid = solid; this.s = seed; this.list = []; this.t = 0; this._b = new Box3(); this._l = new Line3(); this._p = new Vector3(); this._q = new Vector3(); let n = 0;
    for (const [place, count, movers] of HOME) for (let i = 0; i < count; i++) { const strafe = i < movers, at = this.find(meta.callouts.filter(c => c[0] === place), strafe, meta); if (!at) continue; this.list.push({ id: n, name: NAMES[n++ % NAMES.length], place, home: at.pos, pos: at.pos.clone(), axis: at.axis, face: at.face, baseFace: at.face, strafe, off: 0, v: 0, want: 0, turnAt: 0, hp: 100, shield: 50, alive: true, diedAt: 0, hitAt: -9, hitZone: '', fall: 1, step: 0 }); } }
  rnd() { this.s = this.s * 16807 % 2147483647; return this.s / 2147483647; }
  free(p, r, h = 1.8) { // nothing solid inside a standing body of radius r
    const a = this._l.start.set(p.x, p.y + r + .12, p.z), b = this._l.end.set(p.x, p.y + h - Math.min(r, .4), p.z), box = this._b.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(r); let ok = true; this.solid.bvh.shapecast({ intersectsBounds: q => q.intersectsBox(box), intersectsTriangle: t => { if (t.closestPointToSegment(this._l, this._p, this._q) < r) { ok = false; return true; } } }); return ok; }
  floor(x, y) { const h = traceMap(this.solid, new Vector3(x, 9, -y), down, 14).marks.filter(m => !m.out && m.n.y > .95); return h.map(m => m.at.y); }
  find(rects, strafe, meta) { for (let k = 0; k < 400; k++) { const r = rects[Math.floor(this.rnd() * rects.length)], x = r[1] + this.rnd() * (r[3] - r[1]), y = r[2] + this.rnd() * (r[4] - r[2]), f = this.floor(x, y); if (!f.length) continue;
      const pos = new Vector3(x, f[f.length - 1], -y); if (!this.free(pos, .8) || this.list.some(b => b.home.distanceTo(pos) < 3) || Object.values(meta.spawns).flat().some(s => Math.hypot(s[0] - x, s[1] - y) < 4)) continue;
      const face = place(meta, x, y), axis = [-Math.sin(face), Math.cos(face)]; if (strafe) { let ok = true; for (let o = -2.2; o <= 2.2 && ok; o += .4) { const X = x + axis[0] * o, Y = y + axis[1] * o, q = this.floor(X, Y); ok = q.length > 0 && Math.abs(q[q.length - 1] - pos.y) < .06 && this.free(new Vector3(X, pos.y, -Y), .42); } if (!ok) continue; } return { pos, face, axis }; } return null; }
  hurt(b, dmg, zone) { b.hitAt = this.t; b.hitZone = zone; const shield = b.shield; const dead = wound(b, dmg); if (dead) { b.alive = false; b.hp = 0; b.diedAt = this.t; b.fall = this.rnd() < .5 ? -1 : 1; } return { dead, broke: shield > 0 && b.shield <= 0 }; }
  update(dt, eye) { this.t += dt; for (const b of this.list) { if (!b.alive) { if (this.t - b.diedAt > 3) Object.assign(b, { alive: true, hp: 100, shield: 50, off: 0, v: 0, hitAt: -9 }), b.pos.copy(b.home); continue; }
      const dx = eye.x - b.pos.x, dy = -(eye.z - b.pos.z), near = Math.hypot(dx, dy) < 45, want = near ? Math.atan2(dy, dx) : b.baseFace; let e = want - b.face; e = Math.atan2(Math.sin(e), Math.cos(e)); b.face += Math.max(-4 * dt, Math.min(4 * dt, e));
      if (b.strafe) { if (this.t > b.turnAt) { b.want = b.want && this.rnd() < .25 ? 0 : b.off > 1.2 ? -1 : b.off < -1.2 ? 1 : this.rnd() < .5 ? -1 : 1; b.turnAt = this.t + .35 + this.rnd() * .75; } if (b.off * b.want > 1.9) b.want = -b.want;
        const v = b.want * 5.4; b.v += Math.max(-40 * dt, Math.min(40 * dt, v - b.v)); b.off = Math.max(-2.2, Math.min(2.2, b.off + b.v * dt)); b.pos.set(b.home.x + b.axis[0] * b.off, b.home.y, b.home.z - b.axis[1] * b.off); b.step += Math.abs(b.v) * dt; } } }
}
const place = (meta, x, y) => { const s = meta.spawns, a = x < 50 ? s.att[0] : s.dfn[0]; return Math.atan2(a[1] - y, a[0] - x); };
