// Where a bullet goes: through the map (with wall penetration) and into a target's head, body or legs.
import { Ray, Vector3, DoubleSide } from 'three';
import { LAYER_INDEX } from './layers.js';
// Cost of one metre of each material against the weapon's budget. Anything not listed stops every bullet.
const COST = { wood: .75, planks: .75, panel: .9, fabric: .2, paper: .2, leaf: .15, petal: .15, glass: .3, bark: 1, metal: 1.8, crystal: 1.6, glow: 1, plaster: 2.6, rooftile: 1.6, water: .3 }, BUDGET = { low: .45, medium: 1, high: 2 };
const cost = []; for (const k in COST) cost[LAYER_INDEX[k]] = COST[k];
export const CLIP = 255; const ray = new Ray();
// solid = { bvh, tint } where every fourth tint value is the material. Returns the stretches of open air with the damage left in each, plus every hole made.
export function traceMap(solid, o, d, far = 150, pen = 'low') {
  ray.origin.copy(o); ray.direction.copy(d); const mat = h => solid.tint[h.face.a * 4 + 3], hits = solid.bvh.raycast(ray, DoubleSide, 0, far).filter(h => mat(h) !== CLIP).sort((a, b) => a.distance - b.distance);
  const segs = [], marks = []; let keep = 1, from = 0, deep = 0, start = null;
  for (const h of hits) { const n = h.face.normal, into = n.x * d.x + n.y * d.y + n.z * d.z < 0;
    if (into) { if (deep++ === 0) { start = h; segs.push({ from, to: h.distance, keep }); marks.push({ at: h.point.clone(), n: n.clone(), layer: mat(h), out: false }); } }
    else if (deep > 0 && --deep === 0) { const c = cost[mat(start)]; if (c === undefined) return { segs, marks, end: start.distance }; keep -= c * (h.distance - start.distance) / BUDGET[pen]; if (keep < .12) return { segs, marks, end: start.distance }; marks.push({ at: h.point.clone(), n: n.clone(), layer: mat(h), out: true }); from = h.distance; } }
  if (deep > 0) return { segs, marks, end: start.distance }; segs.push({ from, to: far, keep }); return { segs, marks, end: far };
}
export const keepAt = (path, t) => { for (const s of path.segs) if (t >= s.from - 1e-6 && t <= s.to + 1e-6) return s.keep; return 0; };

// Target shapes in its own axes: x forward, y left, z up. [zone, ax, ay, az, bx, by, bz, radius]
export const BODY = [['head', .012, 0, 1.705, .012, 0, 1.735, .118], ['body', 0, .07, 1.0, 0, .07, 1.37, .132], ['body', 0, -.07, 1.0, 0, -.07, 1.37, .132], ['body', 0, 0, 1.45, 0, 0, 1.56, .07],
  ['body', 0, .232, 1.41, 0, .262, .8, .06], ['body', 0, -.232, 1.41, 0, -.262, .8, .06], ['leg', 0, .092, .86, 0, .104, .07, .086], ['leg', 0, -.092, .86, 0, -.104, .07, .086]];
const capsule = (ox, oy, oz, dx, dy, dz, s, k) => { const ax = s[1], ay = s[2], az = s[3] * k, bx = s[4], by = s[5], bz = s[6] * k, r = s[7], ux = bx - ax, uy = by - ay, uz = bz - az, px = ox - ax, py = oy - ay, pz = oz - az, uu = ux * ux + uy * uy + uz * uz, ud = ux * dx + uy * dy + uz * dz, up = ux * px + uy * py + uz * pz, dp = dx * px + dy * py + dz * pz, pp = px * px + py * py + pz * pz;
  const a = uu - ud * ud, b = uu * dp - up * ud, c = uu * pp - up * up - r * r * uu, h = b * b - a * c; if (h >= 0 && a > 1e-9) { const t = (-b - Math.sqrt(h)) / a, y = up + t * ud; if (y > 0 && y < uu) return t; }
  let best = Infinity; for (const [cx, cy, cz] of [[ax, ay, az], [bx, by, bz]]) { const x = ox - cx, y = oy - cy, z = oz - cz, q = x * dx + y * dy + z * dz, m = q * q - (x * x + y * y + z * z - r * r); if (m >= 0) best = Math.min(best, -q - Math.sqrt(m)); } return best; };
// o and d use three.js axes. target = { pos: Vector3 at the feet, face: angle in map axes, tall: 1 standing, less when crouched }
export function traceBody(target, o, d) { const c = Math.cos(target.face), s = Math.sin(target.face), x = o.x - target.pos.x, y = -(o.z - target.pos.z), z = o.y - target.pos.y, dx = d.x, dy = -d.z, ox = c * x + s * y, oy = -s * x + c * y, ex = c * dx + s * dy, ey = -s * dx + c * dy, tall = target.tall ?? 1; let best = null;
  for (const q of BODY) { const t = capsule(ox, oy, z, ex, ey, d.y, q, tall); if (t > 0 && t < Infinity && (!best || t < best.t)) best = { t, zone: q[0] }; } return best; }
// One bullet: the map first, then the nearest living target it still reaches.
export function bullet(solid, targets, o, d, w, far = 150) { const path = traceMap(solid, o, d, far, w.pen); let hit = null;
  for (const t of targets) { if (!t.alive) continue; const h = traceBody(t, o, d); if (h && h.t < path.end && (!hit || h.t < hit.t)) hit = { ...h, target: t, keep: keepAt(path, h.t) }; }
  if (hit) { path.marks = path.marks.filter(m => m.at.distanceTo(o) < hit.t); hit.at = new Vector3().copy(d).multiplyScalar(hit.t).add(o); } return { hit, marks: path.marks, end: hit ? hit.t : path.end }; }
// Is there nothing solid between two points?
const see = new Vector3(); export function sight(solid, a, b) { see.subVectors(b, a); const L = see.length(); if (L < .01) return true; ray.origin.copy(a); ray.direction.copy(see).multiplyScalar(1 / L); const f = solid.bvh.raycastFirst(ray, DoubleSide); if (!f || f.distance >= L - .02) return true; if (solid.tint[f.face.a * 4 + 3] !== CLIP) return false; return !solid.bvh.raycast(ray, DoubleSide, 0, L - .02).some(h => solid.tint[h.face.a * 4 + 3] !== CLIP); }
// Turns an aim (radians) plus offsets in degrees into a direction. Yaw offsets are positive to the right.
export function aimDir(yaw, pitch, recoilP, recoilY, dx, dy, out = new Vector3()) { const R = Math.PI / 180, p = Math.min(1.56, pitch + recoilP * R), y = yaw - recoilY * R, cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(y), sy = Math.sin(y), a = Math.tan(dx * R), b = Math.tan(dy * R); // camera right, up, forward
  return out.set(-sy * cp + cy * a + sy * sp * b, sp + cp * b, -cy * cp - sy * a + cy * sp * b).normalize(); }
