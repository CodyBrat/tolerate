// Loads the real map for tests, the same way the game does.
import { readFileSync } from 'node:fs'; import { BufferGeometry, BufferAttribute } from 'three'; import { MeshBVH } from 'three-mesh-bvh'; import { parseGLB, mergeParts } from '../src/mapmesh.js'; import { Nav } from '../src/nav.js';
const P = f => new URL('../public/maps/altura/' + f, import.meta.url), b = readFileSync(P('altura.glb')), g = mergeParts(parseGLB(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), ['both', 'col'])[0], geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(g.position, 3)); geo.setIndex(new BufferAttribute(g.index, 1));
export const solid = { bvh: new MeshBVH(geo), tint: g.tint }, meta = JSON.parse(readFileSync(P('altura.json'))), n = readFileSync(P('nav.bin')); export const nav = new Nav(new Int16Array(n.buffer.slice(n.byteOffset, n.byteOffset + n.length)));
export const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
