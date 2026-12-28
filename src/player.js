// First-person movement on a fixed 128 Hz step. Runs without a browser so tests can drive it.
import { Vector3, Box3, Line3, Matrix4, Ray } from 'three';
export const MOVE = { run: 6.75, rifle: 0.8, walk: 0.6, crouch: 0.33, accel: 46, friction: 38, air: 9, gravity: 17.2, jump: 5.6, eye: 1.72, eyeCrouch: 1.335, crouchTime: 0.27, radius: 0.34, height: 1.86, heightCrouch: 1.36, step: 1 / 128, maxSlope: 0.62 };
export class Player {
  constructor(bvh) { this.bvh = bvh; this.pos = new Vector3(); this.vel = new Vector3(); this.yaw = 0; this.pitch = 0; this.ground = false; this.crouch = 0; this.acc = 0; this.prev = new Vector3(); this.eye = new Vector3(); this.lift = 0; this.mul = MOVE.rifle; this.walls = null; this.low = true; this.slow = 0; this._box = new Box3(); this._a = new Vector3(); this._b = new Vector3(); this._seg = new Line3(); this._d = new Vector3(); this._ray = new Ray(); }
  // mul is the held weapon's share of the base run speed
  get pace() { return Math.min(1, Math.hypot(this.vel.x, this.vel.z) / (MOVE.run * this.mul)); }
  spawn(x, y, z, yaw = 0) { this.pos.set(x, z + .02, -y); this.prev.copy(this.pos); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.acc = 0; this.lift = 0; }   // map axes in, three.js axes inside
  look(dx, dy, sens) { this.yaw -= dx * sens; this.pitch = Math.max(-1.553, Math.min(1.553, this.pitch - dy * sens)); }
  update(dt, input) { this.acc = Math.min(this.acc + dt, .1); while (this.acc >= MOVE.step) { this.prev.copy(this.pos); this.tick(MOVE.step, input); this.acc -= MOVE.step; }
    const k = this.acc / MOVE.step; this.eye.lerpVectors(this.prev, this.pos, k); this.eye.y += MOVE.eye + (MOVE.eyeCrouch - MOVE.eye) * this.crouch + this.lift; }
  tick(h, i) {
    const want = i.crouch || (this.crouch > 0 && this.blockedAbove()) ? 1 : 0; this.crouch += Math.sign(want - this.crouch) * Math.min(h / MOVE.crouchTime, Math.abs(want - this.crouch));
    this.slow = Math.max(0, this.slow - h * 2.2); const max = (1 - .55 * this.slow) * MOVE.run * this.mul * (this.crouch > .5 ? MOVE.crouch / .8 : i.walk ? MOVE.walk : 1), s = Math.sin(this.yaw), c = Math.cos(this.yaw), f = (i.fwd ? 1 : 0) - (i.back ? 1 : 0), r = (i.right ? 1 : 0) - (i.left ? 1 : 0), l = Math.hypot(f, r) || 1;
    // bots pass wish = [x, z], a direction in the world, people pass keys
    const W = i.wish, wx = W ? W[0] * max : (-s * f + c * r) / l * max, wz = W ? W[1] * max : (-c * f - s * r) / l * max, go = W ? W[0] || W[1] : f || r, v = this.vel; const dx = wx - v.x, dz = wz - v.z, d = Math.hypot(dx, dz), rate = this.ground ? (go ? MOVE.accel : MOVE.friction) : MOVE.air * (go ? 1 : .15), k = d ? Math.min(1, rate * h / d) : 0; v.x += dx * k; v.z += dz * k;
    if (this.ground && i.jump) { v.y = MOVE.jump; this.ground = false; } const was = this.ground; v.y -= MOVE.gravity * h; if (was) v.y = Math.max(v.y, -3);
    const y0 = this.pos.y; this.pos.addScaledVector(v, h); this.collide(h, was); if (this.walls) this.fence(); this.lift *= Math.exp(-h * 18);
    if (was && this.ground && Math.abs(this.pos.y - y0) > .06) this.lift = Math.max(-.4, Math.min(.4, this.lift + y0 - this.pos.y)); // smooth small steps
  }
  // spawn barriers: walls = [[axis, position, from, to], ...] in map axes, low = which side this body belongs on
  fence() { const R = MOVE.radius; for (const [ax, at, lo, hi] of this.walls) { const o = ax === 'x' ? -this.pos.z : this.pos.x; if (o < lo - R || o > hi + R) continue; const q = ax === 'x' ? this.pos.x : -this.pos.z, d = this.low ? at - R - q : q - at - R; if (d >= 0 || d < -1.5) continue; const lim = this.low ? at - R : at + R; if (ax === 'x') { this.pos.x = lim; this.vel.x = 0; } else { this.pos.z = -lim; this.vel.z = 0; } } }
  capsule() { const H = MOVE.height + (MOVE.heightCrouch - MOVE.height) * this.crouch, R = MOVE.radius; this._seg.start.set(this.pos.x, this.pos.y + R, this.pos.z); this._seg.end.set(this.pos.x, this.pos.y + H - R, this.pos.z); return this._seg; }
  push() { const seg = this.capsule(), R = MOVE.radius, box = this._box, a = this._a, b = this._b; box.makeEmpty(); box.expandByPoint(seg.start); box.expandByPoint(seg.end); box.min.addScalar(-R); box.max.addScalar(R); let up = 0;
    this.bvh.shapecast({ intersectsBounds: q => q.intersectsBox(box), intersectsTriangle: t => { const d = t.closestPointToSegment(seg, a, b); if (d < R) { const dir = this._d.subVectors(b, a); if (d < 1e-6) t.getNormal(dir); else dir.multiplyScalar(1 / d); if (dir.y > MOVE.maxSlope) { const lift = (R - d) / dir.y; seg.start.y += lift; seg.end.y += lift; up = Math.max(up, dir.y); } else { seg.start.addScaledVector(dir, R - d); seg.end.addScaledVector(dir, R - d); } } } }); return up; }
  collide(h, was) { const v = this.vel, sx = this.pos.x, sy = this.pos.y, sz = this.pos.z; let up = this.push(), seg = this._seg; const dx = seg.start.x - sx, dy = seg.start.y - MOVE.radius - sy, dz = seg.start.z - sz; this.pos.set(seg.start.x, seg.start.y - MOVE.radius, seg.start.z);
    const side = Math.hypot(dx, dz); if (side > 1e-5) { const nx = dx / side, nz = dz / side, into = v.x * nx + v.z * nz; if (into < 0) { // blocked sideways: try a small step up before giving in
          if (was && side > .001 && this.stepUp(-nx, -nz)) up = 1; else { v.x -= nx * into; v.z -= nz * into; } } }
    if (dy < -1e-4 && v.y > 0) v.y = 0; this.ground = up > 0 && v.y <= .01; if (this.ground) v.y = 0; else if (was && v.y <= 0) { const drop = this.floorBelow(.34); if (drop >= 0) { this.pos.y -= drop; this.ground = true; v.y = 0; } }   // stay glued going down ramps
    if (this.pos.y < -12) this.spawn(...this.home); }
  cast(o, d, far) { this._ray.origin.copy(o); this._ray.direction.copy(d); const h = this.bvh.raycastFirst(this._ray, 2); return h && h.distance < far ? h.distance : -1; }
  floorBelow(max) { const d = this.cast(new Vector3(this.pos.x, this.pos.y + .3, this.pos.z), new Vector3(0, -1, 0), max + .3); return d < 0 ? -1 : Math.max(0, d - .3); }
  blockedAbove() { return this.cast(new Vector3(this.pos.x, this.pos.y + 1, this.pos.z), new Vector3(0, 1, 0), MOVE.height - 1 + .04) >= 0; }
  stepUp(x, z) { const S = .42, keep = this.pos.clone(), o = new Vector3(keep.x + x * (MOVE.radius + .08), keep.y + S, keep.z + z * (MOVE.radius + .08)), d = this.cast(o, new Vector3(0, -1, 0), S + .02); if (d < 0 || S - d < .03) return false; this.pos.set(keep.x + x * .14, keep.y + S - d + .004, keep.z + z * .14); const at = this.pos.clone(); this.push(); if (Math.hypot(this._seg.start.x - at.x, this._seg.start.z - at.z) > .03) { this.pos.copy(keep); return false; } return true; }
}
