// Sun, sky and fog numbers used by both the bake and the shaders. three.js axes: x = map X, y = up, z = -map Y. Colours are linear.
const n = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
export const SUN_DIR = n([-0.52, 0.72, 0.50]);
export const SUN = [3.9, 3.0, 2.15], SKY_TOP = [0.62, 0.62, 0.90], SKY_LOW = [1.12, 0.94, 1.02], GROUND = [0.52, 0.44, 0.52];
export const FOG = [0.70, 0.60, 0.74], VOL_MAX = 3.0;
export const VOL = { min: [-24, -0.6, -78], step: [1, 0.8, 1], n: [138, 19, 129] };
export const sky = (y) => { const t = Math.max(0, y) ** 0.6; return y < 0 ? GROUND : SKY_LOW.map((c, i) => c + (SKY_TOP[i] - c) * t); };
