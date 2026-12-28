// Reads the Sculta GLB and merges it into a few big meshes. Shared by the game and the light bake (no DOM, no three.js needed).
import { LAYERS, LAYER_INDEX } from './layers.js';
const quat = (q, s, t) => { const [x, y, z, w] = q ?? [0, 0, 0, 1], [a, b, c] = s ?? [1, 1, 1], [d, e, f] = t ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, d, e, f]; };
const mul = (A, B) => { const o = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = A[r] * B[c * 3] + A[3 + r] * B[c * 3 + 1] + A[6 + r] * B[c * 3 + 2] + (c === 3 ? A[9 + r] : 0); return o; };

export function parseGLB(buf, layers = LAYER_INDEX) {
  const dv = new DataView(buf), jl = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bin = 28 + jl;
  const acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const off = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), st = v.byteStride ? v.byteStride / T.BYTES_PER_ELEMENT : n; if (st === n && off % T.BYTES_PER_ELEMENT === 0) return new T(buf, off, a.count * n);
    const o = new T(a.count * n), sz = T.BYTES_PER_ELEMENT, get = { 5126: 'getFloat32', 5125: 'getUint32', 5123: 'getUint16', 5121: 'getUint8' }[a.componentType]; for (let k = 0; k < a.count; k++) for (let m = 0; m < n; m++) o[k * n + m] = dv[get](off + (k * st + m) * sz, true); return o; };
  const parts = [], walk = (i, M) => { const n = j.nodes[i], W = mul(M, quat(n.rotation, n.scale, n.translation)); if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) {
      const m = j.materials[p.material], layer = layers[m.name.split('#')[0]]; if (layer == null) throw new Error('unknown texture layer ' + m.name);
      parts.push({ name: n.name, M: W, pos: p.attributes.POSITION, nor: p.attributes.NORMAL, idx: p.indices, layer, tint: m.pbrMetallicRoughness.baseColorFactor, emi: m.emissiveFactor ?? [0, 0, 0] }); }
    for (const c of n.children ?? []) walk(c, W); };
  for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  const cache = new Map(), get = i => { if (!cache.has(i)) cache.set(i, acc(i)); return cache.get(i); };
  return { parts, get };
}

// kinds: 'draw' = everything visible, 'solid' = what the player and bullets hit, 'water' = the thin water sheets
const kind = n => n.startsWith('col_') ? 'col' : n.startsWith('w_') ? 'water' : n.startsWith('d_') ? 'decor' : 'both';
const FAR = /^d_(house|tower|isle|cyp_far|farrock|under)/;
// keyOf sorts parts into your own groups. Invisible player blockers get material 255 so bullets can ignore them.
export function mergeParts({ parts, get }, want, cell = 0, keyOf = null) {
  const groups = new Map();
  for (const p of parts) { const k = kind(p.name); if (!want.includes(k)) continue; const key = keyOf ? keyOf(p.name) : !cell ? 'all' : FAR.test(p.name) ? 'far' : (() => { // cell from the part centre
      const v = get(p.pos); let x = 0, z = 0; const n = v.length / 3; for (let i = 0; i < n; i++) { x += v[i * 3]; z += v[i * 3 + 2]; } x /= n; z /= n; const X = p.M[0] * x + p.M[6] * z + p.M[9], Zz = p.M[2] * x + p.M[8] * z + p.M[11]; return Math.floor(X / cell) + ',' + Math.floor(Zz / cell); })();
    (groups.get(key) ?? groups.set(key, []).get(key)).push(p); }
  const out = [];
  for (const [key, list] of groups) {
    let V = 0, I = 0; for (const p of list) { V += get(p.pos).length / 3; I += get(p.idx).length; }
    const position = new Float32Array(V * 3), normal = new Int8Array(V * 4), tint = new Uint8Array(V * 4), emis = new Uint8Array(V * 4), index = new Uint32Array(I); let v = 0, i = 0;
    for (const p of list) { const P = get(p.pos), N = get(p.nor), X = get(p.idx), M = p.M, s = [0, 3, 6].map(k => M[k] ** 2 + M[k + 1] ** 2 + M[k + 2] ** 2), c = [...p.tint.slice(0, 3).map(t => Math.sqrt(t) * 255), p.name.startsWith('col_clip') ? 255 : p.layer], e = p.emi.map(t => Math.sqrt(t) * 255);
      const flip = M[0] * (M[4] * M[8] - M[5] * M[7]) - M[3] * (M[1] * M[8] - M[2] * M[7]) + M[6] * (M[1] * M[5] - M[2] * M[4]) < 0;
      for (let k = 0; k < P.length; k += 3, v++) { const x = P[k], y = P[k + 1], z = P[k + 2], a = N[k] / s[0], b = N[k + 1] / s[1], d = N[k + 2] / s[2];
        for (let r = 0; r < 3; r++) position[v * 3 + r] = M[r] * x + M[3 + r] * y + M[6 + r] * z + M[9 + r];
        const nx = M[0] * a + M[3] * b + M[6] * d, ny = M[1] * a + M[4] * b + M[7] * d, nz = M[2] * a + M[5] * b + M[8] * d, l = 127 / (Math.hypot(nx, ny, nz) || 1); normal[v * 4] = nx * l; normal[v * 4 + 1] = ny * l; normal[v * 4 + 2] = nz * l;
        tint.set(c, v * 4); emis[v * 4] = e[0]; emis[v * 4 + 1] = e[1]; emis[v * 4 + 2] = e[2]; }
      const base = v - P.length / 3; for (let k = 0; k < X.length; k += 3) { index[i++] = base + X[k]; index[i++] = base + X[k + (flip ? 2 : 1)]; index[i++] = base + X[k + (flip ? 1 : 2)]; } }
    out.push({ key, position, normal, tint, emis, index });
  }
  return out;
}
