// Every weapon as data. Damage rows: [up to this many metres, head, body, leg]. Curves: [shot number, degrees]. Angles are in degrees, times in seconds.
// speed = share of the 6.75 m/s base run. move = extra spread while walking, running, in the air, crouch-walking.
const RIFLE = { walk: [3, 5], run: 6, air: 13, crouch: .8 };
export const WEAPONS = {
  pistol: { name: 'Civic', kind: 'Sidearm', slot: 2, cost: 0, dmg: [[30, 78, 26, 22.1], [50, 66, 22, 18.7]], rate: 6.75, auto: false, mag: 12, res: 36, reload: 1.75, equip: .75, speed: .85, pen: 'low', recover: .3,
    pitch: [[0, 0], [3, 1]], yaw: [[0, 0]], error: [[0, .4], [1, .8], [3, 1.8]], move: { walk: [1.1, 2.1], run: 2.3, air: 7, crouch: .5 }, alt: { type: 'burst', rays: 3, ammo: 3, rate: 2.22, error: 1.9 } },
  revolver: { name: 'Magistrate', kind: 'Sidearm', slot: 2, cost: 800, dmg: [[30, 159.5, 55, 46.75], [50, 145, 50, 42.5]], rate: 4, auto: false, mag: 6, res: 24, reload: 2.25, equip: 1, speed: .8, pen: 'high', recover: .5,
    pitch: [[0, 0], [1, 1], [2, 2]], yaw: [[0, 0]], error: [[0, .25], [1, 1.1], [2, 2.75]], move: { walk: [1.2, 3], run: 3, air: 7, crouch: .5 } },
  smg: { name: 'Wisp', kind: 'SMG', slot: 1, cost: 1600, silent: true, dmg: [[15, 78, 26, 22.1], [30, 66, 22, 18.7], [50, 60, 20, 17]], rate: 13.333, auto: true, mag: 30, res: 90, reload: 2.25, equip: .75, speed: .85, pen: 'low', recover: .45, protect: 5, runKick: 1.8,
    pitch: [[0, 0], [1, .15], [2, .5], [9, 5], [11, 5.4]], yaw: [[0, 0], [6, 0], [13, 1.25]], error: [[0, .4], [2, .85], [5, 1.05], [7, 1.4]], move: { walk: [1, 2.5], run: 2.5, air: 10, crouch: .15 }, ads: { zoom: 1.15, rate: 12, speed: .76, errMul: 1, errAdd: -.15, kick: 1, time: .18 } },
  shotgun: { name: 'Quarrel', kind: 'Shotgun', slot: 1, cost: 850, pellets: 15, dmg: [[8, 34, 17, 14], [12, 26, 13, 11.05], [50, 18, 9, 7.65]], rate: 1.1, auto: false, mag: 5, res: 10, reload: 2.5, equip: 1, speed: .75, pen: 'low', recover: .5,
    pitch: [[0, 0]], yaw: [[0, 0]], error: [[0, 3]], move: { walk: [1, 2], run: 2, air: 4, crouch: .5 }, alt: { type: 'airburst', rays: 5, ammo: 1, rate: 1.1, error: 2.4, at: 7.5 } },
  silent: { name: 'Hush', kind: 'Rifle', slot: 1, cost: 2900, silent: true, dmg: [[20, 156, 39, 33.15], [50, 140, 35, 29.75]], rate: 11, auto: true, mag: 30, res: 60, reload: 2.5, equip: 1, speed: .8, pen: 'medium', recover: .35, protect: 8, runKick: 1.8,
    pitch: [[0, 0], [1, .3], [2, .7], [7, 6.4], [9.08, 6.767], [12.3, 6.474], [15.28, 6.963], [18.2, 6.673], [21.13, 7.124], [24.75, 6.705], [27.91, 7.092]], yaw: [[0, 0], [3.16, .092], [13, 1.8], [15.56, 1.737], [18.19, 1.835], [20.34, 1.703], [22, 1.805], [24.02, 1.699], [26.21, 1.825], [28.09, 1.714]],
    error: [[0, .2], [1, .28], [2, .36], [4, .9]], move: RIFLE, ads: { zoom: 1.25, rate: 9.9, speed: .76, errMul: 1.15, errAdd: -.12, kick: .7, time: .2 } },
  rifle: { name: 'Corsair', kind: 'Rifle', slot: 1, cost: 2900, dmg: [[50, 160, 40, 34]], rate: 9.75, auto: true, mag: 25, res: 50, reload: 2.5, equip: 1, speed: .8, pen: 'medium', recover: .375, protect: 6, runKick: 1.8,
    pitch: [[0, 0], [1, .4], [2, .9], [7, 7.6], [8.77, 7.455], [10.49, 8.084], [12.8, 7.535], [14.87, 8.163], [17.61, 7.773], [19.82, 8.362], [22.2, 7.931]], yaw: [[0, 0], [3, .15], [12.35, 2], [14.95, 1.938], [17.17, 2.081], [19.31, 1.938], [21.81, 2.119], [24.05, 1.92]],
    error: [[0, .25], [1, .3], [2, .35], [5, 1]], move: RIFLE, ads: { zoom: 1.25, rate: 8.775, speed: .76, errMul: 1.15, errAdd: -.13, kick: .7, time: .2 } },
  sniper: { name: 'Monarch', kind: 'Sniper', slot: 1, cost: 4700, dmg: [[50, 255, 150, 120]], rate: .6, auto: false, mag: 5, res: 10, reload: 3.7, equip: 1.5, speed: .76, pen: 'high', recover: .5, crouchErr: .9,
    pitch: [[0, 0]], yaw: [[0, 0]], error: [[0, 5], [.35, 5.25]], move: { walk: [10, 15], run: 15, air: 15, crouch: 7.5 }, ads: { zoom: 2.5, zoom2: 5, scope: true, rate: .6, speed: .72, errMul: 0, errAdd: 0, kick: 1, time: .28 } },
  // knife timings and reach are our own numbers
  knife: { name: 'Edge', kind: 'Melee', slot: 3, cost: 0, melee: true, dmg: [[50, 50, 50, 50]], back: 100, rate: 1.8, auto: true, equip: .6, speed: 1, reach: 2.1, alt: { type: 'stab', rate: 1, dmg: 75, back: 150 }, error: [[0, 0]], pitch: [[0, 0]], yaw: [[0, 0]], recover: .3 }
};
export const ORDER = ['pistol', 'revolver', 'smg', 'shotgun', 'silent', 'rifle', 'sniper', 'knife'];
export const curve = (c, x) => { if (x <= c[0][0]) return c[0][1]; for (let i = 1; i < c.length; i++) if (x <= c[i][0]) { const [a, b] = c[i - 1], [d, e] = c[i]; return b + (e - b) * (x - a) / (d - a); } return c[c.length - 1][1]; };
export const damage = (w, metres, zone) => { const r = w.dmg.find(q => metres <= q[0]) ?? w.dmg[w.dmg.length - 1]; return r[zone === 'head' ? 1 : zone === 'leg' ? 3 : 2]; };
// Shield soaks 66% of each hit until it runs out. Changes the target, returns true when it dies.
export const wound = (t, dmg) => { const s = Math.min(t.shield, dmg * .66); t.shield -= s; t.hp -= dmg - s; return t.hp < .5; };
