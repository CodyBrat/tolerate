// What bots know about Altura: barrier lines, ways in, places to hold. [x, y] in map axes, look = the point they watch.
// wall: [axis, position, from, to]. Attackers wait on the low side of theirs, defenders on the high side.
export const ALTURA = {
  walls: { att: [['x', 43.4, 38, 51.5], ['x', 25, 13.6, 25.8], ['y', 1.5, 33.4, 48.8], ['x', 47.1, -31.5, -7.5]], dfn: [['x', 54.9, 25.8, 73], ['x', 54.6, 1.6, 25.8], ['x', 63.4, -42, -3.4]] },
  stage: { A: [[41, 44], [40, 46], [38, 42.5], [36, 47], [23, 23]], B: [[45, -26], [44, -24], [42, -28], [40, -22], [38, -4]] },
  // ways in, the last point is the edge of the site
  ways: { A: [{ by: 'A Main', p: [[47, 44.5], [47, 60.6], [58, 60.8]] }, { by: 'A Tree', p: [[30, 23.3], [50, 23.6], [53, 34.4], [59.8, 44], [59.8, 51]] }], B: [{ by: 'B Main', p: [[49, -26.4], [57.4, -26.4], [57.8, -12], [66, -12]] }, { by: 'Market', p: [[41, -6], [41.3, 3], [52, 11], [66, 12.5], [74.5, 3], [75, -6]] }] },
  hold: { A: [{ at: [81.4, 60], look: [60, 60.8] }, { at: [76, 67], look: [61, 60.8] }, { at: [75.5, 53], look: [59.8, 52] }, { at: [73, 41], look: [60, 42] }, { at: [81, 50], look: [59, 52] }], B: [{ at: [80, -36], look: [66, -18] }, { at: [85, -26], look: [65, -14] }, { at: [74, -6.5], look: [60, -13] }, { at: [71, -40], look: [66, -24] }, { at: [84, -13], look: [66, -12] }], M: [{ at: [68, 14], look: [54, 11] }, { at: [58.5, 18], look: [50, 13] }] },
  sites: { A: [72, 60], B: [77, -31] }
};
export const TACTICS = { altura: ALTURA };
export const crosses = (w, x, y, x2, y2) => { const [ax, at, lo, hi] = w, a = ax === 'x' ? x : y, b = ax === 'x' ? x2 : y2, s = ax === 'x' ? (y + y2) / 2 : (x + x2) / 2; return s >= lo && s <= hi && (a < at) !== (b < at); };
