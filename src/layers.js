// One entry per texture layer. tile = metres covered by one repeat, spec = how shiny, avg = mean colour used by the light bake (filled by tools/textures.mjs).
export const LAYERS = [
  ['plaster', 2.4, 0.04], ['brick', 1.8, 0.05], ['stoneblock', 3.0, 0.06], ['cobble', 1.9, 0.16], ['cobble2', 2.3, 0.22], ['slate', 3.2, 0.24],
  ['pave', 2.6, 0.14], ['tile', 2.8, 0.30], ['grass', 2.2, 0.02], ['dirt', 2.6, 0.03], ['mud', 3.4, 0.42], ['wood', 1.6, 0.08],
  ['planks', 2.0, 0.06], ['panel', 3.2, 0.12], ['metal', 1.8, 0.40], ['rooftile', 1.8, 0.05], ['leaf', 0.9, 0.05], ['trim', 2.2, 0.07],
  ['fabric', 1.4, 0.02], ['paper', 1.0, 0.02], ['petal', 1.0, 0.04], ['bark', 1.2, 0.03], ['glass', 1.4, 0.85], ['crystal', 1.9, 0.70],
  ['glow', 1.0, 0.0], ['water', 3.0, 1.0]
];
export const LAYER_INDEX = Object.fromEntries(LAYERS.map((l, i) => [l[0], i]));
