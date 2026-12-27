#!/usr/bin/env python3
"""ALTURA - Tolerate's first map. Mirrored Ascent layout with a new three-level canal mid.

Writes a Sculta script, builds it to GLB and writes the gameplay data the game reads.
Run: npm run map      (or: python3 maps/altura/build.py [--script-only])

Axes (Sculta, metres, Z up): X runs attackers -> defenders, Y runs B (south) -> A (north).
Part names drive the game:  d_*  drawn, no collision   col_*  collision only   everything else  both
"""
import json, math, os, random, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.dirname(os.path.dirname(HERE))
OUT = f'{HERE}/out'; PUB = f'{GAME}/public/maps/altura'
rnd = random.Random(7)
src = json.load(open(f'{HERE}/outline.json'))
mir = lambda p: (round(-p[1], 2), p[0])
WALK = [mir(p) for p in src['walk'][0]]
VOIDS = [[mir(p) for p in v] for v in src['voids']]

# ------------------------------------------------------------------ 2D helpers
def inside(p, l):
    c = False
    for (x1, y1), (x2, y2) in zip(l, l[1:] + l[:1]):
        if (y1 <= p[1]) != (y2 <= p[1]) and p[0] < x1 + (p[1]-y1)*(x2-x1)/(y2-y1): c = not c
    return c
def walkable(x, y): return inside((x, y), WALK) and not any(inside((x, y), v) for v in VOIDS)
def inr(x, y, r): return r[0] <= x <= r[2] and r[1] <= y <= r[3]

# ------------------------------------------------------------------ height zones (first match wins)
# name, rect, z (or (axis, from, z0, to, z1)), floor material, side material
Z = []
def zone(name, r, z, top='cobble', side='stoneblock', stairs=True): Z.append(dict(name=name, r=r, z=z, top=top, side=side, stairs=stairs))
CANAL = 0.0
zone('spawn_steps', (11, 31, 16.5, 38.6), ('x', 11, 2, 16.5, 4))
zone('att_bridge', (-11, -3, -5, 6.2), ('x', -5, 2, -11, 3.8), 'pave')
zone('att_bridge_top', (-22.5, -6.5, -11, 8.7), 3.8, 'slate')
zone('att_side', (-11, -6.7, -5, 8.9), 2)
zone('att_spawn', (-7.2, -15.6, 13.6, 8.9), 2)
zone('att_spawn_n', (-3.6, 8.9, 13.6, 31.2), 2)
zone('att_spawn_nn', (-0.8, 31.2, 13.6, 40), 2)
zone('att_spawn_e', (13.6, 1.5, 16.5, 16.2), 2)
zone('mid_top', (16.5, 15, 25, 38.6), 4)
zone('a_lobby', (15, 38.6, 43.4, 51), 4)
# the new mid
zone('canal_steps', (25, 14, 33.4, 21.2), ('x', 25, 4, 33.4, CANAL), 'pave')
zone('loggia', (25, 21.2, 55, 25.3), 4, 'slate')
zone('canal', (33.4, 8.6, 45.5, 21.2), CANAL, 'pave')
zone('canal_basin', (45.5, 15.5, 54.7, 21.2), CANAL, 'pave')
zone('quay_steps', (45.5, 8.6, 49.8, 15.5), ('x', 45.5, CANAL, 49.8, 2), 'pave')
zone('quay_e', (49.8, 8.6, 54.5, 15.5), 2, 'pave')
zone('quay_s', (34, 1.5, 54.5, 8.6), 2, 'pave')
zone('catwalk', (45, 25.3, 55, 38.8), 4, 'slate')
zone('mid_bottom', (54.5, 2, 61.5, 21), 2, 'cobble')
zone('pizza_steps', (61.5, 2, 64.8, 21), ('x', 61.5, 2, 64.8, 3), 'pave')
zone('tree', (55, 30, 66.5, 49.5), 4, 'dirt')
zone('a_main', (43.4, 38.6, 54.9, 77), 4)
zone('a_front', (54.9, 49.5, 60.7, 72), 4)
zone('a_lawn_s', (60.7, 49.5, 64.9, 58.2), 4.12, 'grass')
zone('a_lawn_n', (60.7, 63.4, 64.9, 72), 4.12, 'grass')
zone('a_steps', (60.7, 58.2, 64.9, 63.4), ('x', 60.7, 4, 64.9, 5), 'pave')
zone('a_site', (64.9, 49.5, 78, 72), 5, 'slate')
zone('garden_steps', (66.5, 36, 69.5, 47), ('x', 66.5, 4, 69.5, 3), 'pave')
zone('garden_e', (69.5, 35.2, 78, 47), 3, 'grass')
zone('window', (78, 36, 84.9, 46), 8, 'planks', 'stoneblock')
zone('heaven_s', (78, 46, 84.9, 55), 8, 'planks', 'stoneblock')
zone('hell', (78, 55, 84.9, 66), 5, 'slate')
zone('heaven_n', (78, 66, 84.9, 72), 8, 'planks', 'stoneblock')
zone('ct_ramp', (90, 35.2, 97, 46.3), ('y', 35.2, 3, 46.3, 8), 'pave')
zone('ct_upper', (90, 46.3, 97.8, 51), 8, 'pave')
zone('ct_upper_w', (84.9, 44, 90, 51), 8, 'pave')
zone('garden', (71.8, 28.2, 98.5, 35.2), 3, 'grass')
zone('pizza', (64.8, 9.6, 88, 26), 3)
zone('market_plat_land', (78.4, -5.3, 81.6, -3.45), 3, 'tile')
zone('market_stairs', (78.4, -9.4, 81.6, -5.3), ('y', -5.3, 3, -9.4, 1), 'pave')
zone('market_plat', (71.4, -8.9, 78.4, -3.45), 3, 'tile')
zone('market', (64.8, -3.45, 80.6, 9.6), 3, 'tile')
zone('ct_ledge', (86.5, -1.5, 90.8, 6), 3)
zone('ct_lane', (90.8, -8, 97, 6), ('y', 6, 3, -8, 1), 'cobble', stairs=False)
zone('def_spawn', (87.4, 6, 111, 28.2), 3, 'pave')
zone('ct_b', (87.2, -17.5, 97, -1.5), 1)
zone('b_drop', (47.1, -31, 51, -23), ('x', 47.1, 2, 51, 1), 'tile')
zone('b_main', (47.1, -31, 63.4, -4), 1, 'tile')
zone('b_lane_ramp', (63.4, -22, 68.1, -17), ('y', -17, 1, -22, 2), 'cobble')
zone('b_lane', (63.4, -41, 68.1, -22), 2, 'cobble')
zone('b_path', (63.4, -17.6, 87.2, -3.45), 1)
zone('b_site', (68.1, -50, 88, -17.6), 1, 'mud')
zone('b_lobby', (13.6, -30.3, 47.1, 1.5), 2, 'cobble2')

def ramp(z, x, y):
    ax, a, z0, b, z1 = z; t = ((x if ax == 'x' else y) - a)/(b-a); return z0 + (z1-z0)*max(0, min(1, t))
def floor_z(x, y):
    for q in Z:
        if inr(x, y, q['r']): return ramp(q['z'], x, y) if isinstance(q['z'], tuple) else q['z']
    return None

# ------------------------------------------------------------------ buildings carved by the walkable area
# rect, roof height, wall style. Earlier entries win where two overlap.
STY = dict(tan=('plaster', (.92, .82, .69)), cream=('plaster', (.95, .90, .82)), orange=('plaster', (.92, .66, .48)),
           terra=('plaster', (.86, .56, .45)), blue=('plaster', (.74, .79, .92)), lilac=('plaster', (.80, .76, .84)),
           brick=('brick', (1, 1, 1)), rbrick=('brick', (.95, .70, .68)), stone=('stoneblock', (.98, .96, .97)), modern=('panel', (.95, .92, .88)))
B = [  # inner blocks
 ((24.4, 25.2, 50, 38.9), 11.5, 'modern'), ((50, 35.6, 57.4, 48), 11.5, 'stone'), ((49.5, 48, 57.4, 58.6), 12.5, 'stone'),
 ((77.85, 50.4, 78.2, 57.75), 10.4, 'blue'), ((57.4, 50.7, 78.2, 41.5), 12.5, 'blue'), ((77.7, 34.9, 90.7, 45.3), 14, 'lilac'),
 ((53.6, 13, 64.5, 32), 11.5, 'cream'), ((64.5, 13, 77, 37), 13, 'orange'), ((77, 13, 91.2, 30), 11, 'stone'), ((62.6, 32, 73.2, 41.4), 11.5, 'stone'),
 ((9.6, 15, 18.1, 32.2), 10.5, 'terra'), ((9.6, -9.6, 26, 15), 12, 'rbrick'), ((18.1, 13.2, 26, 17), 10.5, 'tan'), ((26, -9.6, 40.5, 16.6), 10, 'tan'),
 ((78.6, -10.6, 91.4, 18.2), 11, 'terra'), ((42.4, -25, 56, 9.6), 10.5, 'orange'), ((56, -11, 64.4, 9.2), 9.5, 'rbrick'), ((64.4, -10.6, 78.6, 10.4), 11, 'terra'),
 # thin dividing walls
 ((16.3, 37.0, 20.7, 37.35), 8, 'tan'), ((42.9, 38.8, 43.8, 42.2), 12.5, 'stone'), ((42.9, 46.0, 43.8, 49.6), 12.5, 'stone'), ((43.6, 65.7, 45.8, 68.8), 12.5, 'stone'), ((43.6, 38.8, 50.2, 40.85), 12.5, 'stone'),
 ((46.75, -30.4, 47.35, -28.1), 9.2, 'orange'), ((53.75, 31.7, 55.7, 32.85), 11.5, 'cream'), ((62.6, -29.4, 64.1, -13.95), 8.5, 'rbrick'),
 # around the outside, clockwise from A main
 ((34, 49.0, 43.75, 76), 12.5, 'stone'), ((38, 75.2, 55, 86), 11, 'tan'), ((49.6, 63.0, 56.4, 75.2), 11, 'stone'),
 ((15.2, 49.2, 34, 60), 7.6, 'stone'), ((9.8, 36.8, 16.4, 60), 9, 'tan'), ((-9, 38.9, 9.8, 50), 12, 'rbrick'),
 ((55, 70.7, 92, 84), 15, 'cream'), ((83.4, 49.5, 95, 70.7), 12.8, 'lilac'), ((95, 27.8, 107, 61), 12, 'brick'),
 ((107, 27.8, 121, 40), 11, 'tan'), ((95.7, -3, 122, 10.1), 9.4, 'orange'), ((95.7, -28, 107, -3), 9, 'rbrick'),
 ((86.6, -41, 95.7, -14.0), 7.2, 'brick'), ((62, -52, 98, -40), 5.2, 'brick'), ((48, -41, 64, -29.1), 8.5, 'orange'),
 ((37, -41, 48, -29.0), 9.5, 'brick'), ((14, -30, 26.8, -15), 10.5, 'terra'),
]
B = [((min(r[0], r[2]), min(r[1], r[3]), max(r[0], r[2]), max(r[1], r[3])), h, s) for r, h, s in B]
# solid mass above enclosed rooms: rect, underside, top, style
ROOF = [((66.2, -3.5, 80.2, 8.0), 6.9, 11, 'terra'), ((47.0, -30.2, 56.2, -5.4), 5.4, 9.2, 'orange'), ((69.8, -49.2, 85.2, -40.2), 4.6, 5.2, 'brick'),
        ((78.0, 37.4, 84.4, 45.0), 10.9, 14, 'lilac')]
# doorways: rect of the gap, floor, clear height, top of the wall above, style, round arch?
NECK = [((42.9, 42.13, 43.8, 46.04), 4, 3.7, 12.5, 'stone', 1), ((57.62, 47.8, 62.0, 48.9), 4, 3.0, 12.5, 'blue', 0),
        ((63.9, 39.5, 64.6, 43.2), 4, 3.4, 11.5, 'stone', 1), ((53.85, 32.75, 55.5, 36.15), 4, 3.3, 11.5, 'cream', 1),
        ((39.65, 2.6, 43.1, 2.95), 2, 2.9, 5.4, 'tan', 0), ((46.88, -28.2, 47.25, -23.8), 2, 3.3, 9.2, 'orange', 1),
        ((62.9, -14.15, 63.75, -9.7), 1, 3.3, 9.5, 'rbrick', 1), ((86.8, -14.15, 87.6, -9.7), 1, 3.3, 7.2, 'brick', 1),
        ((72.0, -40.55, 74.35, -40.1), 1, 2.8, 4.7, 'brick', 1), ((80.5, -40.55, 82.95, -40.1), 1, 2.8, 4.7, 'brick', 1),
        ((73.4, -3.95, 76.95, -3.2), 3, 3.1, 11, 'terra', 1), ((87.2, 17.7, 87.75, 22.2), 3, 3.6, 11, 'stone', 1),
        ((90.4, 28.0, 96.1, 28.9), 3, 4.2, 11, 'stone', 1)]

# ------------------------------------------------------------------ script writer
S = []; n_id = [0]
def w(s): S.append(s)
def uid(p): n_id[0] += 1; return f'{p}_{n_id[0]}'
f = lambda v: ('%.3f' % v).rstrip('0').rstrip('.') if '.' in '%.3f' % v else str(v)
pts = lambda l: '[' + ','.join(f'({f(a)},{f(b)})' for a, b in l) + ']'
tup = lambda t: '(' + ','.join(f(v) for v in t) + ')'
TINT = {}
def mat(m, t=(1, 1, 1), emi=None):
    # name = texture layer, optionally "#n" for a tint variant
    k = (m, tuple(t), emi); 
    if k not in TINT: TINT[k] = m if (t == (1, 1, 1) and not emi) else f'{m}#{len(TINT)}'
    e = f', emissive={tup(emi)}' if emi else ''
    return f'mat("{TINT[k]}", color={tup(t)}, roughness=0.8{e})'
def sm(style): return mat(*STY[style])
def box(name, x0, y0, z0, x1, y1, z1, m, bevel=0):
    if x1 < x0: x0, x1 = x1, x0
    if y1 < y0: y0, y1 = y1, y0
    b = f' | bevel(all,{bevel})' if bevel else ''
    w(f'{name} = box({f(x1-x0)},{f(y1-y0)},{f(z1-z0)},at=({f((x0+x1)/2)},{f((y0+y1)/2)},{f((z0+z1)/2)})){b} | {m}')
PROTO = {}   # kit piece -> list of (proto name) ; placements collected and written once
PLACE = {}
def proto(kit, expr):   # each kit may hold several single-material pieces
    n = f'_{kit}_{len(PROTO.setdefault(kit, []))}'; PROTO[kit].append(n); w(f'{n} = {expr}')
def put(kit, x, y, z, a=0, s=(1, 1, 1), tilt=(0, 0)):
    PLACE.setdefault(kit, []).append(((x, y, z), (tilt[0], tilt[1], a), s if isinstance(s, tuple) else (s, s, s)))
SOLID = set()   # kits that block the player

# ------------------------------------------------------------------ floors
def floors():
    for i, q in enumerate(Z):
        x0, y0, x1, y1 = q['r']; n = q['name']; side = mat(q['side'], (.82, .80, .80))
        top = mat(q['top'])
        if isinstance(q['z'], tuple):
            ax, a, z0, b, z1 = q['z']; lo = min(z0, z1)
            prof = [(a, z0), (b, z1), (b, lo-1.5), (a, lo-1.5)]
            pl, d0, d1 = ('xz', y0, y1) if ax == 'x' else ('yz', x0, x1)
            if q['stairs']:
                k = max(2, round(abs(z1-z0)/0.18)); run = (b-a)/k; st = [(a, lo-1.5)]
                for j in range(k):
                    zt = z0 + (z1-z0)*(j+1 if z1 > z0 else j)/k
                    st += [(a+run*j, zt), (a+run*(j+1), zt)]
                st += [(b, lo-1.5)]
                clean = [p for j, p in enumerate(st) if j == 0 or p != st[j-1]]
                w(f'd_fl_{n} = extrude2d({pts(clean)},{f(d0)},{f(d1)},plane="{pl}") | {top}')
                w(f'col_{n} = extrude2d({pts(prof)},{f(d0)},{f(d1)},plane="{pl}") | {top}')
            else: w(f'fl_{n} = extrude2d({pts(prof)},{f(d0)},{f(d1)},plane="{pl}") | {top}')
        else:
            z = q['z']; box(f'fb_{n}', x0, y0, -2.5, x1, y1, z-0.12, side); box(f'fl_{n}', x0, y0, z-0.12, x1, y1, z, top)

# ------------------------------------------------------------------ walls
def walls():
    big = [(-60, -90), (160, -90), (160, 120), (-60, 120)]
    holes = ','.join(pts(v) for v in VOIDS)
    w(f'_walk = extrude2d({pts(WALK)}, -9, 40, holes=[{holes}])')
    for i, (r, h, s) in enumerate(B):
        cuts = ''
        for r2, _, _ in B[:i]:
            if r2[0] < r[2] and r2[2] > r[0] and r2[1] < r[3] and r2[3] > r[1]:
                cuts += f' | cut(box({f(r2[2]-r2[0])},{f(r2[3]-r2[1])},60,at=({f((r2[0]+r2[2])/2)},{f((r2[1]+r2[3])/2)},5)))'
        w(f'b{i} = box({f(r[2]-r[0])},{f(r[3]-r[1])},{f(h+4)},at=({f((r[0]+r[2])/2)},{f((r[1]+r[3])/2)},{f((h-4)/2)})){cuts} | cut(_walk) | {sm(s)}')
    for i, (r, z0, z1, s) in enumerate(ROOF): box(f'roof{i}', r[0], r[1], z0, r[2], r[3], z1-0.02*i-.01, sm(s))
    for i, (r, z, h, top, s, rnd_) in enumerate(NECK):
        x0, y0, x1, y1 = r; al = 'x' if (x1-x0) > (y1-y0) else 'y'
        a0, a1, t0, t1 = (x0, x1, y0, y1) if al == 'x' else (y0, y1, x0, x1); c = (a0+a1)/2; R = (a1-a0)/2 - 0.12
        zs = z + h - (min(R, h-1.9) if rnd_ else 0); rz = min(R, h-1.9)
        arc = [(c+R*math.cos(math.radians(t)), zs+rz*math.sin(math.radians(t))) for t in range(0, 181, 15)] if rnd_ else [(c+R, z+h), (c-R, z+h)]
        pl = 'xz' if al == 'x' else 'yz'
        # wall over the opening, then a stone surround standing slightly proud of it
        w(f'nk{i} = extrude2d({pts([(a0, zs if rnd_ else z+h), (a0, top), (a1, top), (a1, zs if rnd_ else z+h)] + arc)},{f(t0)},{f(t1)},plane="{pl}") | {sm(s)}')
        o = 0.34; outer = [(c+(R+o)*math.cos(math.radians(t)), zs+(rz+o)*math.sin(math.radians(t))) for t in range(180, -1, -15)] if rnd_ else [(c-R-o, z+h+.4), (c+R+o, z+h+.4)]
        ring = [(c+R, z), *arc, (c-R, z), (c-R-o, z), *outer, (c+R+o, z)]
        w(f'd_nk{i} = extrude2d({pts(ring)},{f(t0-.12)},{f(t1+.12)},plane="{pl}") | {mat("trim", (.93, .88, .80))}')

# ------------------------------------------------------------------ facades: every wall edge gets trim, windows, pipes, lamps
def owner(x, y):
    for r, h, s in B:
        if inr(x, y, r): return h, s
    return None
def segments():
    for ring in [WALK] + VOIDS:
        for a, b in zip(ring, ring[1:] + ring[:1]):
            L = math.dist(a, b)
            if L < 0.25: continue
            m = ((a[0]+b[0])/2, (a[1]+b[1])/2); n = (-(b[1]-a[1])/L, (b[0]-a[0])/L)
            if not walkable(m[0]+n[0]*.12, m[1]+n[1]*.12): n = (-n[0], -n[1])
            if not walkable(m[0]+n[0]*.12, m[1]+n[1]*.12): continue
            yield a, b, L, n
LOW = []
def facades():
    enclosed = [r for r, *_ in ROOF]
    for a, b, L, n in segments():
        ang = math.degrees(math.atan2(n[1], n[0])) - 90
        u = ((b[0]-a[0])/L, (b[1]-a[1])/L); at = lambda t, o=0: (a[0]+u[0]*t+n[0]*o, a[1]+u[1]*t+n[1]*o)
        own = owner(*at(L/2, -.15))
        # split long edges where the owner changes or the floor height changes
        k = max(1, int(L/1.0)); runs = []
        for j in range(k):
            p = at(L*(j+.5)/k, -.15); q = at(L*(j+.5)/k, .25); key = (owner(*p), floor_z(*q))
            if runs and runs[-1][0][0] == key[0] and runs[-1][0][1] is not None and key[1] is not None and abs(runs[-1][0][1]-key[1]) < .05: runs[-1][2] = L*(j+1)/k
            else: runs.append([key, L*j/k, L*(j+1)/k])
        for (ow, fz), t0, t1 in runs:
            if fz is None: continue
            l = t1-t0; c = at((t0+t1)/2)
            if ow is None: LOW.append((c, ang, l, fz, n)); continue
            h, s = ow; mid = at((t0+t1)/2, .4); ind = any(inr(*mid, r) for r in enclosed)
            hang = 78 <= mid[0] <= 84.9 and 55 <= mid[1] <= 66
            put('plinth', *c, fz-.1, ang, (l+.02, 1, 1))
            if ind or hang or L < 0.9: continue
            put('cornice', *c, h, ang, (l+.3, 1, 1))
        if own is None or L < 1.8: continue
        h, s = own; fz = floor_z(*at(L/2, .3)); mid = at(L/2, .4)
        if fz is None: continue
        ind = any(inr(*mid, r) for r in enclosed) or (78 <= mid[0] <= 84.9 and 55 <= mid[1] <= 66)
        if ind:
            for t in ([L/2] if L < 7 else [L*.25, L*.75]): put('lantern', *at(t), fz+2.3, ang)
            continue
        fm = max(floor_z(*at(L*t, .3)) or 0 for t in (.05, .5, .95))
        if s == 'modern':
            m = max(1, int(L/2.6))
            for j in range(m):
                t = L*(j+.5)/m; put('mwin', *at(t), fm+3.4, ang); put('mfin', *at(t+1.2 if t+1.2 < L else t), fm+.2, ang, (1, 1, h-fm-.6))
            continue
        gap = 3.3; m = int((L-.6)/gap); off = (L-m*gap)/2
        rows = int((h-fm-3.6)//3.3) + 1 if h-fm > 5.2 else 0
        for r in range(rows):
            for j in range(m):
                if rnd.random() < .22: continue
                t = off+gap*(j+.5); zz = fm+3.5+3.3*r
                if zz+1.9 > h-.3: continue
                kit = 'gwin' if s in ('rbrick',) else ('win' if rnd.random() < .7 else 'bwin')
                put(kit, *at(t), zz, ang)
                if r == 0 and kit == 'win' and rnd.random() < .3: put('flowerbox', *at(t), zz-.12, ang)
        for j in range(m):
            t = off+gap*(j+.5); q = rnd.random(); z = floor_z(*at(t, .3)) or fm
            flat = abs((floor_z(*at(max(0, t-.8), .3)) or 0)-(floor_z(*at(min(L, t+.8), .3)) or 9)) < .02
            if q < .17 and flat: put('door', *at(t), z, ang)
            elif q < .27: put('vent', *at(t), z+1.9+rnd.random()*.5, ang)
            elif q < .40: put('poster', *at(t), z+1.2+rnd.random()*.3, ang, (1, 1, 1), (0, rnd.uniform(-4, 4)))
            elif q < .46 and s not in ('stone',): put('smallwin', *at(t), z+1.7, ang)
        if L > 3.5:
            for t in [L*.12] + ([L*.62] if L > 11 else []): put('pipe', *at(t), fz-.2, ang, (1, 1, h-fz+.2))
            for t in ([L*.5] if L < 14 else [L*.25, L*.75]): put('lamp', *at(t), fz+3.0, ang)
            if rnd.random() < .5:
                for _ in range(int(L/2.4)): put('ivy', *at(rnd.uniform(.4, L-.4)), h-rnd.uniform(.1, .9), ang, (rnd.uniform(.8, 1.5), 1, rnd.uniform(.8, 1.9)))
    for c, ang, l, fz, n in LOW:
        put('lowwall', *c, fz-.6, ang, (l+.05, 1, 1)); put('coping', *c, fz+1.0, ang, (l+.2, 1, 1))
        w(f'{uid("col_clip")} = box({f(l+.4)},0.3,7) | rot(0,0,{f(ang)}) | move({f(c[0]-n[0]*.18)},{f(c[1]-n[1]*.18)},{f(fz+3.3)}) | {mat("trim")}')

# ------------------------------------------------------------------ the kit (local axes: +y out of the wall, x along it)
WOOD = (.74, .52, .34); DARK = (.30, .30, .34); STONE = (.93, .88, .80); GREEN = (.66, .80, .44)
def kit():
    T = lambda *a, **k: mat(*a, **k)
    proto('plinth', f'box(1,0.1,0.62,at=(0,0.05,0.31)) | {T("trim", (.70, .66, .64))}')
    proto('cornice', f'extrude2d([(0,-0.45),(0.12,-0.45),(0.2,-0.22),(0.34,-0.18),(0.38,0),(0,0.06)],-0.5,0.5,plane="yz") | {T("trim", STONE)}')
    proto('lowwall', f'box(1,0.36,1.62,at=(0,-0.18,0.81)) | {T("brick", (.95, .78, .72))}')
    proto('coping', f'box(1,0.5,0.14,at=(0,-0.18,0.07)) | {T("trim", STONE)}')
    # shuttered window
    fr = 'box(1.36,0.14,1.9,at=(0,0.05,0.95)) | cut(box(1.0,0.5,1.5,at=(0,0.05,0.95))) | add(box(1.6,0.3,0.1,at=(0,0.12,0))) | add(box(1.5,0.22,0.12,at=(0,0.08,1.96)))'
    proto('win', f'{fr} | {T("trim", STONE)}')
    sh = 'box(0.52,0.06,1.5,at=({x},0.13,0.95)) | cut(box(0.38,0.06,0.62,at=({x},0.17,0.58))) | cut(box(0.38,0.06,0.62,at=({x},0.17,1.3)))'
    proto('win', f'[{sh.format(x=-.94)}, {sh.format(x=.94)}] | {T("wood", (.46, .56, .46))}')
    proto('win', f'[box(0.05,0.05,1.5,at=(0,0.05,0.95)), box(0.46,0.05,0.05,at=(-0.26,0.05,1.05)), box(0.46,0.05,0.05,at=(0.26,0.05,1.05))] | {T("wood", WOOD)}')
    proto('win', f'box(1.0,0.03,1.5,at=(0,0.0,0.95)) | {T("glass", (.30, .34, .44))}')
    # barred window
    proto('bwin', f'{fr} | {T("trim", STONE)}')
    proto('bwin', f'[box(0.035,0.035,1.5,at=(x*0.2,0.1,0.95)) for x in range(-2,3)] | {T("metal", DARK)}')
    proto('bwin', f'box(1.0,0.03,1.5,at=(0,0.0,0.95)) | {T("glass", (.26, .28, .36))}')
    # pointed gothic window
    def pointed(w_, h_, y0, y1, o=0): 
        half = w_/2+o; P = [(-half, -o), (half, -o), (half, h_)]
        P += [(half*(1-(i/6)**1.5), h_+(half*1.45)*math.sin(i/6*math.pi/2)) for i in range(1, 7)]
        P += [(-x, z) for x, z in reversed(P[2:-1])]; return P
    proto('gwin', f'extrude2d({pts(pointed(.9, 1.15, 0, 0, .2))},-0.02,0.16,plane="xz",holes=[{pts(pointed(.9, 1.15, 0, 0))}]) | {T("trim", STONE)}')
    proto('gwin', f'extrude2d({pts(pointed(.88, 1.15, 0, 0))},-0.02,0.04,plane="xz") | {T("glass", (.30, .34, .48))}')
    proto('gwin', f'[box(0.05,0.05,1.7,at=(0,0.06,0.85)), box(0.86,0.05,0.05,at=(0,0.06,0.7))] | {T("metal", DARK)}')
    proto('smallwin', f'box(0.7,0.12,0.7,at=(0,0.03,0.35)) | cut(box(0.48,0.5,0.48,at=(0,0.03,0.35))) | {T("trim", STONE)}')
    proto('smallwin', f'[box(0.48,0.03,0.48,at=(0,0.0,0.35)), box(0.03,0.04,0.48,at=(-0.1,0.05,0.35)), box(0.03,0.04,0.48,at=(0.1,0.05,0.35))] | {T("metal", DARK)}')
    # arched door
    arc = lambda R, z, a=0, b=180: [(R*math.cos(math.radians(t)), z+R*math.sin(math.radians(t))) for t in range(a, b+1, 15)]
    ring = [(.62, 0)] + arc(.62, 2.0) + [(-.62, 0), (-.9, 0)] + list(reversed(arc(.9, 2.0))) + [(.9, 0)]
    proto('door', f'extrude2d({pts(ring)},-0.02,0.2,plane="xz") | {T("trim", STONE)}')
    proto('door', f'extrude2d({pts([(-.62, 0), (.62, 0)] + arc(.62, 2.0))},-0.02,0.05,plane="xz") | add(box(0.03,0.04,2.0,at=(0,0.06,1.0))) | add([box(0.4,0.05,0.7,at=(x,0.06,z)) for (x,z) in [(-0.3,0.6),(0.3,0.6),(-0.3,1.5),(0.3,1.5)]]) | {T("wood", (.60, .42, .30))}')
    proto('door', f'[sphere(0.045,segs=10,at=(0.08,0.12,1.05)), box(1.5,0.35,0.1,at=(0,0.17,0.05))] | {T("trim", (.75, .68, .55))}')
    proto('vent', f'box(0.7,0.28,0.5,at=(0,0.14,0.25)) | bevel(all,0.03) | cut([box(0.5,0.1,0.03,at=(0,0.28,0.1+i*0.08)) for i in range(4)]) | {T("metal", (.62, .64, .66))}')
    proto('vent', f'tube([(0.3,0.08,0.4),(0.55,0.08,0.4),(0.55,0.08,2.2)],r=0.025) | {T("metal", (.45, .45, .5))}')
    proto('poster', f'box(0.6,0.02,0.85,at=(0,0.012,0.42)) | {T("paper", (.93, .84, .66))}')
    proto('poster', f'box(0.42,0.02,0.4,at=(0.04,0.022,0.52)) | {T("paper", (.80, .36, .26))}')
    proto('pipe', f'cyl(0.06,1,segs=10,at=(0,0.1,0.5)) | {T("metal", (.50, .48, .50))}')
    proto('lamp', f'[tube([(0,0.0,0),(0,0.35,0.1),(0,0.75,0.02)],r=0.025), box(0.14,0.04,0.34), cone(0.17,0.05,0.16,segs=12,at=(0,0.75,-0.1))] | {T("metal", DARK)}')
    proto('lamp', f'cyl(0.09,0.2,segs=10,at=(0,0.75,-0.25)) | {T("glow", (1, .78, .45), emi=(1, .62, .26))}')
    proto('lantern', f'[tube([(0,0.0,0.25),(0,0.2,0.32),(0,0.26,0.2)],r=0.018), box(0.1,0.03,0.3,at=(0,0.0,0.15)), cone(0.13,0.02,0.12,segs=6,at=(0,0.26,0.16)), cyl(0.1,0.03,segs=6,at=(0,0.26,-0.2))] | {T("metal", DARK)}')
    proto('lantern', f'cyl(0.085,0.28,segs=6,at=(0,0.26,-0.04)) | {T("glow", (1, .74, .40), emi=(1, .58, .22))}')
    proto('flowerbox', f'box(1.1,0.3,0.24,at=(0,0.32,0.1)) | {T("wood", (.78, .40, .28))}')
    proto('flowerbox', f'[icosphere(0.2,1,at=(x*0.24,0.34+0.04*(x%2),0.3)) for x in range(-2,3)] | {T("leaf", GREEN)}')
    proto('flowerbox', f'[icosphere(0.07,1,at=(x*0.13,0.42+0.05*(x%3),0.42+0.05*(x%2))) for x in range(-3,4)] | {T("petal", (.95, .45, .55))}')
    vr = random.Random(3); vine = []
    for i in range(26):
        t = i/26; vine.append(f'icosphere({.17-.07*t:.3f},0) | scale(1,0.5,1.15) | rot({vr.randint(-40, 40)},{vr.randint(-40, 40)},{vr.randint(0, 90)}) | move({vr.uniform(-.55, .55)*(1-.65*t):.3f},{vr.uniform(.04, .13):.3f},{.12-1.45*t+vr.uniform(-.1, .1):.3f})')
    proto('ivy', f'[{", ".join(vine)}] | flat() | {T("leaf", (.62, .74, .42))}')
    # the modern block
    proto('mwin', f'extrude2d([(-0.95,0),(0.95,0),(0.95,1.7),(-0.6,1.7),(-0.95,1.2)],-0.02,0.16,plane="xz",holes=[[(-0.8,0.14),(0.8,0.14),(0.8,1.56),(-0.52,1.56),(-0.8,1.14)]]) | {T("metal", (.62, .60, .58))}')
    proto('mwin', f'extrude2d([(-0.8,0.14),(0.8,0.14),(0.8,1.56),(-0.52,1.56),(-0.8,1.14)],-0.02,0.05,plane="xz") | {T("crystal", (.45, 1, .80), emi=(.10, .55, .40))}')
    proto('mfin', f'box(0.07,0.12,1,at=(0,0.04,0.5)) | {T("metal", (.58, .56, .55))}')
    # crates
    proto('crate', f'box(2,2,2,z0=0) | cut([box(1.6,0.12,1.6,at=(0,-1,1)),box(1.6,0.12,1.6,at=(0,1,1)),box(0.12,1.6,1.6,at=(-1,0,1)),box(0.12,1.6,1.6,at=(1,0,1))]) | {T("wood", (.86, .62, .42))}')
    proto('crate', f'[box(0.16,0.05,2.1) | rot(0,45,0) | move(0,-0.965,1), box(0.16,0.05,2.1) | rot(0,45,0) | move(0,0.965,1), box(0.05,0.16,2.1) | rot(45,0,0) | move(0.965,0,1), box(0.05,0.16,2.1) | rot(45,0,0) | move(-0.965,0,1)] | {T("wood", (.72, .50, .34))}')
    # crystal crate: dark frame, glowing faces
    e = lambda ax: '[' + ','.join(f'box({",".join("2.04" if i == ax else "0.13" for i in range(3))},at=({",".join("0" if i == ax else str(p[(i-ax-1) % 3 if (i-ax-1) % 3 < 2 else 0]) for i in range(3))}))' for p in ((-.955, -.955), (.955, -.955), (-.955, .955), (.955, .955))) + ']'
    proto('xcrate', f'{e(0)} + {e(1)} + {e(2)} | {T("metal", (.34, .36, .40))} | move(0,0,1.02)')
    proto('xcrate', f'box(1.86,1.86,1.86,at=(0,0,1.02)) | {T("crystal", (.40, 1, .76), emi=(.08, .52, .36))}')
    dg = 'box(0.06,0.04,2.55) | rot(0,{a},0) | move(0,{y},1.02)'
    proto('xcrate', f'[{dg.format(a=45, y=-.95)}, {dg.format(a=45, y=.95)}, {dg.format(a=45, y=-.95)} | rot(0,0,90), {dg.format(a=45, y=.95)} | rot(0,0,90)] | {T("metal", (.34, .36, .40))}')
    proto('stoneblock', f'[box(1.9,0.9,0.62,at=(0,0.46,0.32)) | bevel(all,0.05), box(1.2,0.86,0.62,at=(-0.34,-0.46,0.32)) | bevel(all,0.05), box(0.62,0.86,0.62,at=(0.62,-0.46,0.32)) | bevel(all,0.05), box(0.9,1.8,0.62,at=(-0.48,0,0.96)) | bevel(all,0.05), box(0.9,1.8,0.62,at=(0.48,0,0.96)) | bevel(all,0.05), box(1.86,1.8,0.55,at=(0,0,1.56)) | bevel(all,0.05)] | {T("trim", (.88, .78, .64))}')
    proto('barrel', f'revolve([(0,0),(0.3,0),(0.38,0.3),(0.4,0.48),(0.38,0.66),(0.3,0.96),(0,0.96)],segs=16) | {T("wood", (.62, .42, .28))}')
    proto('barrel', f'[pipe(0.395,0.33,0.05,at=(0,0,0.22)), pipe(0.395,0.33,0.05,at=(0,0,0.74))] | {T("metal", DARK)}')
    proto('well', f'revolve([(0,0),(1.5,0),(1.5,0.2),(1.2,0.2),(1.2,0.4),(0.78,0.4),(0.7,0.62),(0.72,1.0),(0.88,1.1),(0.88,1.28),(0,1.28)],segs=24) | {T("trim", (.90, .85, .78))}')
    proto('well', f'cyl(0.72,0.1,segs=24,at=(0,0,1.3)) | {T("metal", (.55, .55, .58))}')
    proto('bench', f'[box(2,0.13,0.05,at=(0,-0.18+i*0.16,0.46)) for i in range(3)] + [box(2,0.04,0.13,at=(0,0.26,0.62+i*0.17)) for i in range(2)] | {T("wood", (.82, .46, .34))}')
    proto('bench', f'[box(0.06,0.5,0.44,at=(-0.85,0,0.22)), box(0.06,0.5,0.44,at=(0.85,0,0.22)), box(0.06,0.05,0.9,at=(-0.85,0.29,0.45)), box(0.06,0.05,0.9,at=(0.85,0.29,0.45))] | {T("metal", DARK)}')
    proto('post', f'revolve([(0,0),(0.2,0),(0.2,0.25),(0.1,0.4),(0.055,0.6),(0.045,3.2),(0.1,3.3),(0,3.35)],segs=10) | {T("metal", (.24, .34, .32))}')
    proto('post', f'[tube([(-0.6,0,3.3),(-0.3,0,3.05),(0.3,0,3.05),(0.6,0,3.3)],r=0.03), cone(0.17,0.04,0.14,segs=8,at=(-0.6,0,3.72)), cone(0.17,0.04,0.14,segs=8,at=(0.6,0,3.72)), cone(0.17,0.04,0.14,segs=8,at=(0,0,3.94))] | {T("metal", (.24, .34, .32))}')
    proto('post', f'[cyl(0.12,0.32,segs=8,at=(x,0,z)) for (x,z) in [(-0.6,3.5),(0.6,3.5),(0,3.7)]] | {T("glow", (1, .82, .5), emi=(1, .66, .30))}')
    proto('cypress', f'revolve([(0,0.5),(0.42,0.7),(0.62,1.3),(0.58,2.2),(0.42,3.3),(0.22,4.3),(0,5.0)],segs=14) | {T("leaf", (.56, .74, .30))}')
    proto('cypress', f'[icosphere(0.34,1,at=(0.42*cos(i*1.9),0.42*sin(i*1.9),0.9+i*0.27)) for i in range(9)] | {T("leaf", (.66, .84, .34))}')
    proto('cypress', f'revolve([(0,0),(0.3,0),(0.46,0.28),(0.4,0.55),(0.48,0.62),(0,0.62)],segs=14) | {T("trim", (.80, .46, .32))}')
    proto('pot', f'revolve([(0,0),(0.24,0),(0.36,0.3),(0.32,0.46),(0.38,0.54),(0,0.54)],segs=14) | {T("trim", (.80, .46, .32))}')
    proto('pot', f'[icosphere(0.4,2,at=(0,0,0.86)), icosphere(0.2,1,at=(0.24,0.1,0.72)), icosphere(0.2,1,at=(-0.2,-0.16,1.08))] | {T("leaf", GREEN)}')
    proto('bush', f'[icosphere(0.6,2,at=(0,0,0.4)), icosphere(0.45,1,at=(0.5,0.1,0.32)), icosphere(0.42,1,at=(-0.45,0.2,0.34)), icosphere(0.4,1,at=(0.1,-0.42,0.3))] | {T("leaf", (.58, .78, .34))}')
    bl = ','.join(f'cone(0.02,0,{h},segs=4) | rot({rx},{ry},0) | move({x},{y},{h/2-.02})' for x, y, h, rx, ry in [(0, 0, .34, 6, 0), (.09, .04, .27, -14, 18), (-.08, .05, .29, 10, -20), (.03, -.09, .24, 24, 6), (-.05, -.07, .3, 14, -10), (.13, -.05, .2, 10, 26), (-.14, 0, .21, -6, -28)])
    proto('tuft', f'[{bl}] | {T("leaf", (.62, .84, .36))}')
    for nm, c in (('flower', (1, .84, .25)), ('flowerp', (.78, .34, .86))):
        proto(nm, f'[cone(0.012,0.01,0.3,segs=4,at=(0,0,0.15)), cone(0.012,0.01,0.24,segs=4,at=(0.12,0.05,0.12)), cone(0.012,0.01,0.22,segs=4,at=(-0.09,0.1,0.11))] | {T("leaf", (.5, .7, .3))}')
        proto(nm, f'[icosphere(0.055,1,at=(0,0,0.31)), icosphere(0.05,1,at=(0.12,0.05,0.25)), icosphere(0.05,1,at=(-0.09,0.1,0.23))] | {T("petal", c)}')
    proto('paper', f'box(0.3,0.21,0.006,z0=0) | {T("paper", (.95, .92, .84))}')
    proto('drain', f'cyl(0.32,0.03,segs=16,at=(0,0,0.0)) | cut([box(0.44,0.04,0.1,at=(0,-0.16+i*0.08,0.02)) for i in range(5)]) | {T("metal", (.42, .40, .42))}')
    proto('stepstone', f'cyl(0.42,0.08,segs=7,at=(0,0,0.01)) | {T("trim", (.76, .72, .70))}')
    proto('column', f'revolve([(0,0),(0.34,0),(0.34,0.14),(0.27,0.24),(0.22,0.34),(0.19,2.4),(0.24,2.46),(0.3,2.62),(0,2.62)],segs=16) | add(box(0.7,0.7,0.16,at=(0,0,2.7))) | {T("trim", STONE)}')
    proto('baluster', f'revolve([(0,0),(0.09,0),(0.09,0.08),(0.05,0.14),(0.1,0.32),(0.05,0.56),(0.09,0.64),(0.09,0.72),(0,0.72)],segs=8) | {T("trim", STONE)}')
    proto('rock', f'icosphere(1,2) | scale(1,0.85,0.75) | intersect(box(1.7,1.5,1.3) | rot(12,20,30)) | {T("stoneblock", (.72, .66, .70))}')
    fruit = lambda x, c: f'[icosphere(0.075,1,at=({x}+0.15*(i%4)-0.22,-0.24+0.16*(i//4),0.82+0.05*(i//4))) for i in range(16)] | {T("petal", c)}'
    proto('stall', f'[box(2.5,1.0,0.7,at=(0,0,0.35)), box(2.5,0.06,0.9,at=(0,-0.42,0.45))] + [box(0.8,0.86,0.12,at=(x*0.82,0,0.76)) for x in range(-1,2)] | {T("wood", (.72, .50, .34))}')
    for x, c in ((-.82, (.95, .30, .16)), (0, (.62, .80, .22)), (.82, (1, .62, .16))): proto('stall', fruit(x, c))
    proto('stall', f'[box(0.07,0.07,2.3,at=(x,y,1.15)) for (x,y) in [(-1.25,-0.5),(1.25,-0.5),(-1.25,0.5),(1.25,0.5)]] | {T("wood", (.54, .38, .28))}')
    for k, c in ((0, (.93, .90, .84)), (1, (.84, .30, .24))):
        proto('stall', f'[box(0.225,1.5,0.04) | rot(-16,0,0) | move(-1.24+i*0.45+{k}*0.225,-0.05,2.36) for i in range(6)] | {T("fabric", c)}')
        proto('awning', f'[box(0.25,1.2,0.04) | rot(-24,0,0) | move(-1.5+i*0.5+{k}*0.25,0.55,-0.24) for i in range(6)] + [box(0.25,0.03,0.22,at=(-1.5+i*0.5+{k}*0.25,1.1,-0.58)) for i in range(6)] | {T("fabric", c)}')
    proto('shutter', f'[box(2.2,0.08,0.11,at=(0,0.03,0.07+i*0.125)) for i in range(19)] | {T("metal", (.72, .66, .56))}')
    proto('shutter', f'[box(0.16,0.2,2.5,at=(-1.18,0.08,1.25)), box(0.16,0.2,2.5,at=(1.18,0.08,1.25)), box(2.6,0.24,0.2,at=(0,0.1,2.5))] | {T("trim", (.78, .72, .64))}')
    proto('sign', f'box(2.8,0.1,0.8) | bevel(all,0.03) | move(0,0.08,0) | {T("wood", (.44, .24, .20))}')
    proto('dish', f'[revolve([(0,0),(0.3,0.06),(0.45,0.16),(0.43,0.19),(0.28,0.1),(0,0.04)],segs=14) | rot(60,0,0) | move(0,0.4,0.5), tube([(0,0,0),(0,0.2,0.2),(0,0.35,0.5)],r=0.03)] | {T("metal", (.70, .70, .72))}')
    # breakable-looking mechanical panel and door
    proto('panel', f'box(2.7,0.16,2.7,at=(0,0.08,1.45)) | bevel(vertical,0.2) | cut(box(2.0,0.1,2.0,at=(0,0.16,1.45))) | cut(box(0.05,0.1,2.7,at=(0,0.16,1.45))) | {T("metal", (.74, .70, .70))}')
    proto('panel', f'[box(0.09,0.05,0.7,at=(0,0.16,1.45))] + [box(0.8,0.04,0.05,at=(x,0.16,z)) for (x,z) in [(-0.85,2.72),(0.85,2.72),(-0.85,0.18),(0.85,0.18)]] + [box(0.05,0.04,0.8,at=(x,0.16,z)) for (x,z) in [(-1.28,2.3),(1.28,2.3),(-1.28,0.6),(1.28,0.6)]] | {T("glow", (.2, 1, .95), emi=(.06, .95, .88))}')

# ------------------------------------------------------------------ props that block the player
SOLID |= {'crate', 'xcrate', 'stoneblock', 'barrel', 'well', 'bench', 'post', 'cypress', 'pot', 'column', 'stall', 'lowwall', 'coping', 'rock'}
def P(kit, x, y, a=0, s=1, dz=0):
    if not walkable(x, y): print('  prop off the floor:', kit, x, y)
    put(kit, x, y, floor_z(x, y)+dz, a, s)
def scatter(kit, r, n, s=(.8, 1.3), dz=0):
    for _ in range(n):
        for _try in range(30):
            x, y = rnd.uniform(r[0], r[2]), rnd.uniform(r[1], r[3])
            if walkable(x, y): P(kit, x, y, rnd.uniform(0, 360), rnd.uniform(*s), dz); break
def balustrade(x0, y0, x1, y1, z, solid=True):
    L = math.dist((x0, y0), (x1, y1)); a = math.degrees(math.atan2(y1-y0, x1-x0)); n = max(2, round(L/.34)); c = ((x0+x1)/2, (y0+y1)/2)
    for i in range(n): t = (i+.5)/n; put('baluster', x0+(x1-x0)*t, y0+(y1-y0)*t, z+.12)
    put('rail', *c, z, a, (L+.1, 1, 1))
    if solid: w(f'{uid("col_bal")} = box({f(L)},0.26,1) | rot(0,0,{f(a)}) | move({f(c[0])},{f(c[1])},{f(z+.5)}) | {mat("trim")}')

def mid():
    """Three-level canal mid: loggia (4 m) over quays (2 m) over a drained canal (0 m), tied together by a humped bridge."""
    tr, sl = mat('trim', STONE), mat('trim', (.72, .70, .72))
    # bridge from the loggia down to the south quay. The canal passes underneath.
    x0, x1 = 38.9, 43.3
    top = [(21.3, 4), (19.4, 4.02), (17.2, 3.86), (14.6, 3.38), (11.6, 2.68), (8.5, 2)]
    under = [(8.5, .6), (9.3, 1.35), (10.6, 1.95), (12.4, 2.5), (14.6, 2.86), (16.8, 3.02), (19, 2.75), (20.4, 2.1), (21.3, 1.2)]
    w(f'bridge = extrude2d({pts(top+under)},{x0},{x1},plane="yz") | {mat("stoneblock", (1, .96, .92))}')
    lift = lambda d: [(y, z+d) for y, z in top]
    w(f'bridge_deck = extrude2d({pts(lift(.06)+list(reversed(lift(-.05))))},{x0+.3},{x1-.3},plane="yz") | {mat("cobble")}')
    for i, x in enumerate((x0, x1-.34)):
        body = top[1:]; w(f'bridge_wall{i} = extrude2d({pts([(y, z+.86) for y, z in body]+[(y, z-.1) for y, z in reversed(body)])},{x},{x+.34},plane="yz") | {mat("brick", (.95, .80, .74))}')
        w(f'bridge_cap{i} = extrude2d({pts([(y, z+1.0) for y, z in body]+[(y, z+.86) for y, z in reversed(body)])},{x-.06},{x+.4},plane="yz") | {tr}')
    ring = [(y, z+.02) for y, z in under]; 
    for i, x in enumerate((x0-.08, x1-.02)): w(f'd_bridge_arch{i} = extrude2d({pts(ring+[(y, z+.34) for y, z in reversed(under)])},{x},{x+.1},plane="yz") | {tr}')
    for x in (x0+.17, x1-.17): 
        for y, z in ((8.5, 2), (19.3, 4)): box(uid('bpost'), x-.28, y-.28, z-.2, x+.28, y+.28, z+1.25, tr, .04); put('lantern', x, y, z+1.45, 0)
    # loggia: arcade on the canal side, timber ceiling and tiled roof
    cols = [25.6, 29.9, 34.3, 38.6, 43.6, 47.4, 51.1, 54.4]
    for x in cols: put('column', x, 21.55, 4, 0, (1, 1, 1.05))
    for a, b in zip(cols, cols[1:]):
        c = (a+b)/2; R = (b-a)/2-.3; arcp = [(c+R*math.cos(math.radians(t)), 6.95+min(R, 1.0)*math.sin(math.radians(t))) for t in range(0, 181, 15)]
        w(f'{uid("arcade")} = extrude2d({pts([(a, 6.95), (a, 8.5), (b, 8.5), (b, 6.95)]+arcp)},21.36,21.74,plane="xz") | {mat("plaster", STY["cream"][1])}')
        if not (a < 41 < b): balustrade(a+.3, 21.5, b-.3, 21.5, 4)
    w(f'loggia_ceil = box(30.2,4.3,0.2,at=(39.8,23.2,8.55)) | {mat("planks", (.70, .52, .38))}')
    for i in range(14): box(f'd_beam{i}', 25.6+i*2.18, 21.4, 8.25, 25.8+i*2.18, 25.2, 8.46, mat('wood', (.55, .38, .27)))
    w(f'loggia_roof = extrude2d([(21,8.62),(25.2,10.2),(25.2,10.42),(21,8.84)],24.8,55,plane="yz") | {mat("rooftile", (1, .95, .92))}')
    # quay edges and canal walls
    for i, (a, b, c, d) in enumerate([(34.8, 8.35, 38.6, 8.75), (43.6, 8.35, 45.6, 8.75), (45.3, 8.3, 50, 8.72), (49.6, 15.3, 54.4, 15.75)]): box(f'quay_edge{i}', a, b, 1.86, c, d, 2.12, tr, .03)
    balustrade(50.2, 15.52, 54.2, 15.52, 2)
    for x, y in ((36.6, 8.5), (45, 8.5)): put('bollard', x, y, 2.1)
    # water left in the basin, moored gondola as cover, iron water-gate at the far end
    w(f'w_canal = box(8.6,5.4,0.02,at=(50,18.4,0.1)) | {mat("water")}'); w(f'w_canal2 = box(5.2,6.6,0.02,at=(36.6,12.9,0.04)) | {mat("water")}')
    gondola(49.6, 18.6, .02, 8)
    w(f'd_grate = box(0.1,3.4,2.6,at=(54.3,18.4,1.3)) | cut([box(1,0.42,2.2,at=(54.3,17.05+i*0.54,1.3)) for i in range(6)]) | {mat("metal", DARK)}')
    # lock gate with the two mechanical panels either side of the mid-link door
    put('panel', 37.6, 2.93, 2, 0); put('panel', 45.1, 2.93, 2, 0); put('panel', 37.6, 2.6, 2, 180); put('panel', 45.1, 2.6, 2, 180)
    # glass lantern over the mid-link door and a crystal prism at mid top
    w(f'd_prism = cone(1.5,0,1.7,segs=4,at=(23.2,22.8,4.85)) | rot(0,0,0) | {mat("crystal", (.45, 1, .80), emi=(.10, .55, .40))}')
    P('xcrate', 19.2, 17.3, 0, .85); P('crate', 21.2, 17.1, 12, .55); P('crate', 23.9, 35.2, 0, .6)
    P('stoneblock', 47.6, 6.1, 90, .75); P('bench', 51.6, 3.4, 180); P('pot', 53.6, 4.2, 0, 1.1); P('barrel', 35.6, 6.9); P('barrel', 36.4, 7.4, 0, .9)
    P('crate', 35.9, 19.2, 20, .7); P('crate', 46.7, 30.6, 0, .75); P('pot', 47, 36.8); P('drain', 41, 23.2)

def gondola(x, y, z, a):
    secs = [(-4.4, .02, 1.35, .05), (-3.8, .2, .75, .12), (-2.6, .52, .45, .1), (-1, .68, .4, .0), (1, .68, .4, .0), (2.6, .5, .48, .1), (3.7, .2, .85, .2), (4.3, .02, 1.5, .5)]
    # hull lofted along its length, then turned to lie flat
    prof = lambda hw, top, bot: [(-hw, -top), (-hw*.72, -bot-.02), (hw*.72, -bot-.02), (hw, -top)]
    body = ','.join(f'({f(l)},{pts([(-hw, top), (-hw*.7, bot), (hw*.7, bot), (hw, top)][::-1])})' for l, hw, top, bot in secs)
    n = uid('gondola')
    w(f'_{n} = loft([{body}]) | rot(90,0,0) | rot(0,0,90)')
    w(f'{n} = _{n} | rot(0,0,{a}) | move({x},{y},{z}) | {mat("wood", (.38, .46, .54))}')
    ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
    for i, t in enumerate((-1.4, 0, 1.4)): w(f'{n}_s{i} = box(0.35,1.24,0.06) | rot(0,0,{a}) | move({f(x+t*ca)},{f(y+t*sa)},{z+.46}) | {mat("wood", (.80, .48, .30))}')

def site_a():
    tr = mat('trim', STONE)
    # white copings round the sunken lawns, flanking the site steps
    for i, r in enumerate([(64.6, 50, 65.2, 58.2), (64.6, 63.4, 65.2, 70.8), (60.7, 57.75, 65.2, 58.35), (60.7, 63.25, 65.2, 63.85)]): box(f'coping_a{i}', *r[:2], 3.6, *r[2:], 5.32, tr, .05)
    for r, n in (((61, 50.2, 64.4, 57.5), 60), ((61, 64.2, 64.4, 70.4), 50)): scatter('tuft', r, n); scatter('flower', r, 10)
    # generator
    m = mat('metal', (.30, .32, .38))
    w(f'gen_body = box(5.8,1.9,1.7,at=(70.65,54.75,6.75)) | bevel(top_rim,0.3) | {m}'); w(f'gen_base = box(5.9,2.0,0.55,at=(70.65,54.75,5.28)) | {mat("metal", (.24, .25, .30))}')
    w(f'd_gen_ribs = [box(0.12,2.06,1.6,at=(68.1+i*1.28,54.75,6.3)) for i in range(5)] | {mat("metal", (.40, .42, .48))}')
    w(f'd_gen_stripe = box(3.2,0.03,0.24,at=(71.2,55.71,7.05)) | {mat("fabric", (.86, .24, .22))}')
    w(f'd_gen_fan = cyl(0.62,0.1,segs=20,axis=x,at=(67.7,54.75,6.6)) | cut([box(0.3,0.1,1.0) | rot(i*60,0,0) | move(67.65,54.75,6.6) for i in range(3)]) | {mat("glow", (1, .62, .2), emi=(1, .45, .08))}')
    w(f'd_gen_ring = pipe(0.78,0.62,0.16) | rot(0,90,0) | move(67.7,54.75,6.6) | {mat("metal", (.24, .25, .30))}')
    for i, p in enumerate([[(73.4, 55.2, 5.3), (74.6, 56.8, 5.05), (73.2, 58.6, 5.05), (74.8, 60.4, 5.05), (77.8, 60.8, 5.05)], [(68, 55.8, 5.2), (67, 57.4, 5.05), (68.4, 60, 5.05), (66.8, 62.6, 5.05)]]):
        w(f'd_cable{i} = tube([{",".join(tup(q) for q in p)}],r=0.05) | {mat("metal", (.22, .22, .26))}')
    P('xcrate', 71.8, 62.9, 4, .98); P('stoneblock', 71.2, 64.9, 90, 1)
    # tall boxed-in crate with scaffold poles, and back-corner stack
    w(f'tallcrate = box(2.2,2.1,3.0,at=(66.8,69.7,6.5)) | {mat("planks", (.86, .60, .40))}'); w(f'd_tallcap = box(2.36,2.26,0.16,at=(66.8,69.7,8.06)) | {mat("metal", (.62, .66, .68))}')
    w(f'd_tallpoles = [cyl(0.05,3.3,segs=8,at=(x,y,6.6)) for (x,y) in [(65.6,68.55),(68.0,68.55),(65.6,70.8),(68.0,70.8)]] + [cyl(0.045,2.7,segs=8,axis=x,at=(66.8,68.5,z)) for z in [5.7,7.4]] | {mat("metal", (.72, .68, .62))}')
    P('stoneblock', 76.8, 69.7, 0, 1); P('crate', 77.0, 67.6, 0, .55); P('crate', 57, 69.4, 0, .95); P('crate', 57.1, 67.4, 8, .5)
    scatter('paper', (65.5, 51, 77.5, 70), 60, (.7, 1.3), .01)
    # heaven: plywood walkway over the pocket, scaffold and hung sheets in front
    ply = mat('planks', (.90, .66, .46))
    box('hell_deck', 78, 55, 7.72, 84.9, 66, 8, ply); 
    for i, y in enumerate((55.4, 58.9, 62.4, 65.6)): box(f'hell_post{i}', 78.1, y-.12, 5, 78.34, y+.12, 7.8, mat('wood', (.66, .46, .32)))
    w(f'd_heaven_cap = box(0.6,7.5,0.16,at=(77.92,54.15,10.46)) | {tr}')
    box('heaven_lip', 77.85, 57.8, 7.9, 78.2, 70.8, 8.25, mat('wood', (.80, .58, .40)))
    for i, (a, b) in enumerate(((57.9, 61.3), (64.6, 70.6))):
        box(f'heaven_sheet{i}', 77.86, a, 8.2, 77.98, b, 9.05, mat('fabric', (.93, .90, .86)))
        w(f'd_sheet{i} = sheet([[(77.8+0.07*sin(i*1.7),{a}+(({b}-{a})*i/14),9.1),(77.72+0.1*sin(i*1.7+0.6),{a}+(({b}-{a})*i/14),8.2),(77.74+0.13*sin(i*1.7+1),{a}+(({b}-{a})*i/14),7.0+0.12*sin(i*2.3))] for i in range(15)],t=0.03) | {mat("fabric", (.95, .92, .88))}')
    w(f'd_scaf = [cyl(0.045,5.2,segs=8,at=(77.7,57.9+i*2.55,7.5)) for i in range(6)] + [cyl(0.04,12.8,segs=8,axis=y,at=(77.7,64.2,z)) for z in [9.1,10.0]] | {mat("metal", (.74, .68, .58))}')
    w(f'd_backscaf = [cyl(0.045,4.4,segs=8,at=(83.6,51+i*2.4,10.2)) for i in range(9)] + [cyl(0.04,19.6,segs=8,axis=y,at=(83.6,60.6,z)) for z in [9.0,10.2,11.6]] | {mat("metal", (.74, .68, .58))}')
    P('crate', 82.6, 68.6, 0, .7, 0); put('crate', 82.9, 52.3, 8, 0, .6); put('crate', 80.6, 41.2, 8, 90, .5)
    box('win_sill', 77.7, 39.9, 7.6, 78.3, 43.0, 9.0, mat('stoneblock', (1, .97, .92))); box('win_top', 77.7, 39.9, 10.7, 78.3, 43.0, 13.9, mat('plaster', STY['lilac'][1]))
    box('win_low', 77.7, 39.9, 2, 78.3, 43.0, 7.7, mat('stoneblock', (1, .97, .92)))
    # church front along the north wall: pilasters, arches, big door
    for i, x in enumerate((56.2, 60.4, 64.6, 69.2, 73.6, 78, 82.6)):
        z = 8.4; w(f'd_pil{i} = box(0.9,0.5,0.7,at=({x},70.72,{z+.35})) | add(cyl(0.34,4.6,segs=14,at=({x},70.72,{z+2.9}))) | add(box(0.95,0.5,0.5,at=({x},70.72,{z+5.4}))) | {tr}')
    w(f'd_entab = extrude2d([(70.85,14.2),(70.2,14.2),(70.0,14.7),(69.7,14.8),(69.6,15.3),(70.85,15.4)],55,84,plane="yz") | {tr}')
    # A door: heavy shutter housing with cyan bars, standing open
    d = mat('metal', (.34, .35, .40))
    for i, r in enumerate([(57.25, 47.55, 57.75, 49.1), (61.85, 47.55, 62.35, 49.1)]): box(f'door_jamb{i}', *r[:2], 4, *r[2:], 8.4, d, .05)
    box('door_head', 57.3, 47.6, 6.9, 62.3, 49.05, 11.4, d, .12)
    for i, (y, a) in enumerate(((47.55, -1), (49.1, 1))):
        w(f'd_door_bars{i} = [box(1.5,0.05,0.09,at=(59.8,{y+.02*a},7.4+i*0.62)) for i in range(4)] | {mat("glow", (.2, 1, .95), emi=(.06, .95, .88))}')
        w(f'd_door_tri{i} = cone(0.34,0.02,0.04,segs=3) | rot(90,0,0) | move(59.8,{y+.03*a},10.4) | {mat("glow", (1, .86, .6), emi=(1, .72, .35))}')

def site_b():
    tr = mat('trim', STONE)
    for n, (x0, y0, x1, y1, z) in dict(mk=(66.4, -3.3, 80, 7.9, 6.9), bm=(47.2, -29.4, 56.1, -5.6, 5.4)).items():
        box(f'd_ceil_{n}', x0, y0, z-.12, x1, y1, z-.02, mat('planks', (.74, .58, .46)))
        L = y1-y0; k = int(L/2.2)
        for i in range(k+1): yy = y0+.2+(L-.4)*i/k; box(f'd_beam_{n}{i}', x0, yy-.13, z-.42, x1, yy+.13, z-.12, mat('wood', (.56, .42, .33)))
    box('lane_edge', 67.95, -40.2, .9, 68.35, -22.2, 2.28, tr, .03)
    P('xcrate', 75.1, -31.6, 0, 1); P('xcrate', 77.2, -31.4, 6, 1); put('xcrate', 76.1, -31.5, 3.05, 45, 1)
    P('xcrate', 85.7, -28.9, 4, 1); put('xcrate', 85.6, -28.8, 3.05, 22, 1); P('crate', 69.4, -23.9, 0, .85); P('crate', 71.1, -23.6, 14, .5)
    # plank boat shed between path and site
    pl = mat('planks', (.82, .68, .56))
    box('shed_back', 69.4, -22.9, 1, 84.4, -22.6, 4.2, pl); box('shed_l', 69.4, -22.9, 1, 69.7, -18.6, 4.0, pl); box('shed_r', 84.1, -22.9, 1, 84.4, -18.6, 4.0, pl)
    w(f'shed_roof = extrude2d([(-23.6,4.55),(-20.6,5.5),(-17.6,4.2),(-17.6,4.06),(-20.6,5.34),(-23.6,4.41)],68.8,85,plane="yz") | {mat("planks", (.88, .78, .70))}')
    for i, x in enumerate((69.6, 74.4, 79.3, 84.2)): box(f'shed_post{i}', x-.12, -18.4, 1, x+.12, -18.16, 4.35, mat('wood', (.62, .44, .32)))
    gondola(76.8, -20.7, 1.0, 180); P('crate', 82.6, -21.6, 0, .6); P('barrel', 71, -21.8); P('barrel', 70.6, -20.9, 0, .9)
    # terrace over the boat house with balustrade looking down on the site
    for a, b in ((66, -40.4), ): balustrade(64.2, -40.45, 86.4, -40.45, 5.2, False)
    balustrade(86.9, -40.2, 86.9, -15.4, 7.2, False)
    for x in (66, 71.5, 78, 84): put('bush', x, -42.3, 5.2, x*7, 1.3)
    put('bush', 88.5, -34, 7.2, 0, 1.5); put('bush', 88.8, -26, 7.2, 40, 1.4)
    w(f'w_puddle1 = cyl(1,0.012,segs=20) | scale(2.6,1.5,1) | move(73.5,-36.4,1.012) | {mat("water")}'); w(f'w_puddle2 = cyl(1,0.012,segs=20) | scale(1.8,2.6,1) | move(81.6,-33.5,1.012) | {mat("water")}')
    w(f'w_puddle3 = cyl(1,0.012,segs=20) | scale(3,1.3,1) | move(77.5,-44.6,1.012) | {mat("water")}')
    gondola(75.2, -47.2, 1.72, 3)
    for i, x in enumerate((73, 77.2)): box(f'trestle{i}', x-.12, -47.95, 1, x+.12, -46.45, 1.78, mat('wood', (.62, .46, .34)))
    w(f'd_hoist = [cyl(0.03,1.4,segs=6,at=(x,-44.6,4.0)) for x in [72.6,76.6]] + [box(0.24,8,0.26,at=(x,-44.6,4.45)) for x in [72.6,76.6,81]] | {mat("wood", (.58, .46, .38))}')
    P('crate', 83.6, -47.4, 10, .7); P('barrel', 71.4, -42, 0); scatter('paper', (69, -39, 86, -24), 24, (.7, 1.2), .012)
    # B main
    P('crate', 61.7, -25, 0, .95); P('crate', 60, -24.4, 20, .5); P('barrel', 48.3, -29, 0); scatter('paper', (50, -29, 63, -8), 18, (.7, 1.2), .01)
    # platform behind the site: guard rail round the drop
    for r in ((71.5, -8.75, 78.3, -8.75), (71.55, -8.75, 71.55, -4.2)): balustrade(*r, 3)
    box('plat_wall', 78.25, -9.2, .8, 78.5, -5.4, 3.95, mat('stoneblock', (1, .97, .92)))
    P('pot', 72.4, -7.8); P('crate', 87.9, -16.8, 0, .7) if walkable(87.9, -16.8) else None

def rest():
    tr = mat('trim', STONE)
    # A lobby and main
    P('crate', 27.9, 48.3, 0, 1); P('crate', 27.4, 46.6, 6, .55); P('xcrate', 33.8, 39.95, 0, .95); put('xcrate', 33.8, 39.95, floor_z(33.8, 40)+1.95, 0, .95); P('crate', 42, 48.6, 0, .7); put('crate', 41.9, 48.7, 5.4, 9, .5)
    P('cypress', 16.8, 48.5, 0, .95); P('drain', 22, 43.4); P('drain', 38, 44.5)
    for x, y in ((49.2, 74.6), (48.4, 74.7), (49.3, 73.8)): P('barrel', x, y)
    put('barrel', 48.9, 74.5, 4.94); P('crate', 53, 41.6, 0, .75); P('pot', 46.3, 67.2); P('bench', 49.4, 56, -90); scatter('paper', (44, 42, 49.8, 74), 26, (.7, 1.2), .01); P('stall', 48.9, 68.2, 90, .8)
    # tree courtyard
    tree(62.6, 32.4, 4, 1.0); scatter('tuft', (56, 31, 64, 47), 46); P('cypress', 57, 46.6, 0, .85); P('drain', 60, 40)
    # garden
    planter(78.9, 33.9, 2.1, 1.3); planter(76.9, 41.6, 2.0, 1.5); P('barrel', 75.4, 43.4); P('crate', 77.2, 38, 12, .45)
    scatter('tuft', (72, 29, 97, 35), 130); scatter('tuft', (70, 36, 77.5, 46), 60); scatter('flowerp', (72, 29, 97, 35), 16); scatter('flower', (70, 29, 97, 45), 16)
    # pizza and market
    P('crate', 69.8, 18.9, 0, 1); P('crate', 71.5, 18, 15, .5); P('stall', 67.9, 1.5, 90, .95); P('stall', 77.9, 4.8, -90, .95); P('crate', 68, -2.3, 0, .7); P('barrel', 78, 0); P('barrel', 78.2, 1)
    P('pot', 86.6, 11, 0, 1.2); P('bench', 84.4, 23.4, 0); P('drain', 84, 14)
    # shopfronts, awnings, signs
    for x, y, a in ((57.9, 19.05, 180), (30, 49.42, 180), (84.4, 24.1, 180), (34, -8.82, 180)):
        z = floor_z(x, y-.4) if a == 180 else 2; put('shutter', x, y, z, a); put('awning', x, y, z+3.25, a); put('sign', x, y, z+3.75, a)
    # B lobby
    kiosk(37, -27.7, 2); P('bench', 30, -28.8, 0); P('pot', 28, -28.6); P('drain', 32, -20); P('drain', 24, -12); P('pot', 46, -14.4, 0, 1.1); P('crate', 45.6, 1.4, 0, .7)
    w(f'corner_steps = [cyl(3.4-i*0.55,0.2,segs=32,at=(46.9,-14.2,2.1+i*0.2)) for i in range(4)] | intersect(box(4.4,4.4,3,at=(44.7,-16.4,2.6))) | {tr}')
    # attacker plaza
    P('well', 5.1, .7); kiosk(-4.5, -8.4, 2); P('bench', -2.6, 14, 90); P('bench', -2.6, 22, 90); P('cypress', -2.4, 18, 0, .9); P('post', -3.8, 8); P('post', -3.9, -4.6); P('post', 8.8, 37.5); P('pot', 9, 25, 0, 1.2); P('crate', 4.6, 34.1, 8, 1); P('crate', 2.8, 33.7, 20, .5)
    P('crate', -1.6, 28.9, 0, 1); P('bench', 6, -13.8, 0); P('pot', 8.4, -13.6); P('pot', 3.6, -13.6)
    for y0, y1 in ((-2.9, -2.9), (6.0, 6.0)):
        w(f'{uid("bridge_rail")} = extrude2d([(-5,1.9),(-11,3.7),(-19,3.7),(-19,4.85),(-11,4.85),(-5,3.05)],{y0-.18},{y0+.18},plane="xz") | {mat("trim", (.80, .78, .80))}')
    for x, y in ((-5, -3.4), (-5, 6.6), (-15, -3.4), (-15, 6.4)): put('post', x, y, 1.95 if x > -6 else 3.8, 90)
    for i in range(16): put('rock', -23.5-rnd.random()*3, rnd.uniform(-7, 9), 2.6+rnd.random()*1.4, rnd.random()*360, rnd.uniform(.4, 1.2))
    # defender plaza
    P('well', 98.2, 18.8); 
    for y in (12.5, 25.5): P('bench', 106, y, 0 if y > 20 else 180); P('pot', 103.4, y); P('pot', 108.6, y)
    P('post', 109, 11.6); P('post', 109, 26.4); P('cypress', 91, 26.8, 0, .9); P('cypress', 109.4, 19, 0, 1); P('bench', 89.4, 4, -90)
    # string lights and wires between the houses
    for i, (a, b, sag) in enumerate([((43.9, 60, 9), (50, 64, 9), .9), ((43.9, 52, 9.4), (50, 55, 9), 1), ((16, 44, 7), (34, 49, 7.2), 1.4), ((55.2, 36, 9), (65, 44, 9.4), 1.2), ((64.5, 16, 8.6), (72, 23.6, 9), 1), ((27, -15, 8), (43, -5, 8.6), 1.4), ((36, 2.6, 9), (54, 9, 8.8), 1.8), ((91, 10, 9), (96, 28, 9.4), 1.3)]):
        N = 12; Q = [tuple(a[k]+(b[k]-a[k])*t/N - (sag*4*(t/N)*(1-t/N) if k == 2 else 0) for k in range(3)) for t in range(N+1)]
        w(f'd_wire{i} = tube([{",".join(tup(q) for q in Q)}],r=0.018) | {mat("metal", (.18, .18, .2))}')
        for q in Q[1:-1]: put('bulb', q[0], q[1], q[2])
    # broken upper wall and cables for grime: extra lamps down the dark halls
    for x, y, z, a in ((49.5, -20, 3.4, 90), (52.5, -6.2, 3.4, 180), (71, 7.6, 5.6, 180), (75, -3, 5.6, 0)): put('lamp', x, y, z, a) if walkable(x, y) else None

def planter(x, y, sz, h):
    z = floor_z(x, y); n = uid('planter'); s = mat('trim', (.84, .82, .74))
    w(f'{n} = box({sz},{sz},{h},at=({x},{y},{f(z+h/2)})) | cut([box({sz-.5},0.1,{h-.5},at=({x},{f(y-sz/2)},{f(z+h/2)})),box({sz-.5},0.1,{h-.5},at=({x},{f(y+sz/2)},{f(z+h/2)})),box(0.1,{sz-.5},{h-.5},at=({f(x-sz/2)},{y},{f(z+h/2)})),box(0.1,{sz-.5},{h-.5},at=({f(x+sz/2)},{y},{f(z+h/2)}))]) | {s}')
    w(f'd_{n}_rose = [cyl(0.28,0.1,segs=12,axis=y,at=({x},{f(y-sz/2+.03)},{f(z+h/2)})), cyl(0.28,0.1,segs=12,axis=x,at=({f(x-sz/2+.03)},{y},{f(z+h/2)})), box({sz+.16},{sz+.16},0.14,at=({x},{y},{f(z+h)}))] | {s}')
    w(f'd_{n}_soil = box({sz-.3},{sz-.3},0.1,at=({x},{y},{f(z+h+.05)})) | {mat("grass")}')
    for _ in range(14): put('tuft', x+rnd.uniform(-.8, .8)*sz/2.2, y+rnd.uniform(-.8, .8)*sz/2.2, z+h+.08, rnd.random()*360, rnd.uniform(.8, 1.3))
def kiosk(x, y, z):
    n = uid('kiosk'); w(f'{n} = cyl(1.75,2.5,segs=8,at=({x},{y},{z+1.25})) | {mat("planks", (.62, .40, .32))}')
    w(f'd_{n}_base = cyl(1.85,0.5,segs=8,at=({x},{y},{z+.25})) | {mat("trim", (.66, .62, .62))}'); w(f'{n}_roof = cone(2.35,0.25,1.0,segs=8,at=({x},{y},{z+3.0})) | {mat("metal", (.42, .50, .54))}')
    w(f'd_{n}_knob = sphere(0.18,segs=10,at=({x},{y},{z+3.6})) | {mat("metal", (.42, .50, .54))}')
    put('shutter', x, y+1.6, z+.1, 0, (.55, 1, .85)); put('shutter', x, y-1.6, z+.1, 180, (.55, 1, .85))
def tree(x, y, z, s, solid=True):
    n = uid('tree' if solid else 'd_tree'); b = mat('bark')
    w(f'{n} = tube([({x},{y},{z-.3}),({f(x-.15*s)},{f(y+.2*s)},{f(z+1.6*s)}),({f(x+.1*s)},{f(y+.5*s)},{f(z+3.4*s)}),({f(x-.3*s)},{f(y+1.0*s)},{f(z+5.4*s)})],r={.42*s}) | {b}')
    for i, (dx, dy, dz) in enumerate([(1.9, 1.2, 6.2), (-2.1, 1.4, 6.4), (.3, 2.6, 6.8)]): w(f'd_{n}_b{i} = tube([({f(x)},{f(y+.45*s)},{f(z+3.3*s)}),({f(x+dx*.5*s)},{f(y+dy*.6*s)},{f(z+dz*.75*s)}),({f(x+dx*s)},{f(y+dy*s)},{f(z+dz*s)})],r={.17*s}) | {b}')
    for i in range(16): put('foliage', x+rnd.uniform(-2.8, 2.8)*s, y+1.2*s+rnd.uniform(-2.6, 2.6)*s, z+rnd.uniform(5.8, 8.2)*s, rnd.random()*360, rnd.uniform(.8, 1.35)*s)

def backdrop():
    """Floating islands with houses, seen through the fog. Drawn only."""
    proto('house', f'box(8,7,9,z0=0) | {mat("plaster", (.86, .66, .52))}'); proto('house', f'extrude2d([(-4,9),(4,9),(0,12)],-4.6,4.6,plane="yz") | {mat("rooftile", (1, .9, .86))}')
    proto('house', f'[box(1.0,0.1,1.5,at=(x*2.4,-3.5,z)) for (x,z) in [(-1,2.5),(0,2.5),(1,2.5),(-1,6),(0,6),(1,6)]] + [box(1.0,0.1,1.5,at=(x*2.4,3.5,z)) for (x,z) in [(-1,2.5),(0,2.5),(1,2.5),(-1,6),(0,6),(1,6)]] | {mat("glass", (.3, .32, .42))}')
    proto('tower', f'box(5,5,22,z0=0) | {mat("brick", (.95, .72, .70))}'); proto('tower', f'cone(3.7,0,5,segs=4) | rot(0,0,45) | move(0,0,24.4) | {mat("rooftile", (1, .9, .86))}')
    proto('tower', f'[box(5.5,5.5,0.6,at=(0,0,z)) for z in [9,18,21.8]] | {mat("trim", STONE)}')
    proto('isle', f'revolve([(0,-26),(3,-22),(7,-13),(12,-7),(18,-2.5),(21,-0.6),(20.4,0),(0,0)],segs=11) | flat() | {mat("stoneblock", (.62, .54, .58))}')
    proto('isle', f'cyl(20,0.3,segs=11,at=(0,0,0.1)) | {mat("grass")}')
    for i in range(20):
        a = i/20*2*math.pi + rnd.uniform(-.1, .1); R = rnd.uniform(105, 190); x, y, z = 44+R*1.1*math.cos(a), 12+R*math.sin(a), rnd.uniform(-22, 16)
        s = rnd.uniform(.7, 1.6); put('isle', x, y, z, rnd.random()*360, (s, s, s*rnd.uniform(.7, 1.3)))
        for _ in range(rnd.randint(3, 6)):
            r, t = rnd.uniform(2, 12)*s, rnd.random()*6.28; put('house', x+r*math.cos(t), y+r*math.sin(t), z, rnd.choice((0, 90, 20, 70)), rnd.uniform(.8, 1.5))
        if rnd.random() < .6: put('tower', x, y, z, rnd.random()*90, rnd.uniform(.7, 1.2))
        for _ in range(6): r, t = rnd.uniform(6, 17)*s, rnd.random()*6.28; put('cyp_far', x+r*math.cos(t), y+r*math.sin(t), z, 0, rnd.uniform(1.4, 2.6))
    for i in range(150):
        a = rnd.random()*6.28; R = rnd.uniform(85, 170); put('farrock', 44+R*math.cos(a), 12+R*math.sin(a), rnd.uniform(-20, 45), rnd.random()*360, rnd.uniform(.6, 3.4), (rnd.uniform(-40, 40), rnd.uniform(-40, 40)))
    # the block of rock the town stands on
    w(f'd_under = loft([(-34,{pts(oval(18, 14))}),(-20,{pts(oval(44, 38))}),(-9,{pts(oval(68, 58))}),(-3.2,{pts(oval(80, 72))})]) | flat() | {mat("stoneblock", (.60, .53, .57))}')
    # rooftops standing on the inner blocks and edges
    for x0, y0, x1, y1, z in [(55, 14.5, 63.6, 30, 11.5), (66, 15, 76, 35, 13), (78.5, 14.5, 90, 28.5, 11), (11, 16.5, 17.5, 31, 10.5), (12.5, -7, 25, 13, 12), (28, -7.5, 34, 14, 10), (57.5, -9.5, 63.5, 8, 9.5), (81.5, -8, 90, 8, 11), (45, -11, 55, 1.5, 10.5),
                              (35, 51, 43, 75, 12.5), (40, 77, 54, 85, 11), (-8, 40.5, 9, 49, 12), (56, 73, 91, 83, 15), (96.5, 30, 106, 60, 12), (97.5, -2, 121, 9, 9.4), (97, -27, 106, -4, 9), (49, -40.5, 63, -31, 8.5), (15, -29, 26, -16, 10.5), (64, 44, 77, 49, 12.5), (86, 51, 94, 70, 12.8), (79.5, 36.5, 89, 44, 14)]: hip(x0, y0, x1, y1, z)
    for x, y, z in ((60, 28, 11.5), (70, 20, 15), (83, 17, 13), (22, 5, 14), (14, 20, 12), (40, 60, 15), (75, 78, 18), (101, 40, 14), (112, 4, 11), (55, -36, 10)): box(uid('d_chim'), x-.4, y-.4, z-1, x+.4, y+.4, z+2.2, mat('brick'))
    for x, y, z in ((58, 14, 11.6), (30, 15.6, 10.1), (68, 35, 13.1)): put('dish', x, y, z, rnd.random()*360)
    put('tower', 88, -48, 5, 0, .9); put('tower', 20, 56, 7, 10, .8); tree(66, -47, 5.2, .8, False); tree(24, 55, 7.4, .9, False); tree(92, -36, 7, .8, False)
def oval(a, b): return [(44+a*math.cos(t/18*math.pi)*(1+.05*math.sin(t*2.7)), 16+b*math.sin(t/18*math.pi)*(1+.05*math.sin(t*1.9))) for t in range(36)]
def hip(x0, y0, x1, y1, z):
    lx, ly = x1-x0, y1-y0; m = mat('rooftile', (1, .95, .92)); r = min(lx, ly)*.27
    if lx >= ly: w(f'{uid("d_roof")} = extrude2d([({f(y0-.6)},{f(z)}),({f(y1+.6)},{f(z)}),({f((y0+y1)/2)},{f(z+r)})],{f(x0-.5)},{f(x1+.5)},plane="yz") | {m}')
    else: w(f'{uid("d_roof")} = extrude2d([({f(x0-.6)},{f(z)}),({f(x1+.6)},{f(z)}),({f((x0+x1)/2)},{f(z+r)})],{f(y0-.5)},{f(y1+.5)},plane="xz") | {m}')

def flush():
    for kit, pl in PLACE.items():
        pre = '' if kit in SOLID else 'd_'
        for i in range(0, len(pl), 500):
            c = pl[i:i+500]
            for j, p in enumerate(PROTO[kit]):
                w(f'inst({p}, at=[{",".join(tup(q[0]) for q in c)}], rot=[{",".join(tup(q[1]) for q in c)}], scale=[{",".join(tup(q[2]) for q in c)}], name="{pre}{kit}_{j}_{i}")')

def main():
    kit()
    proto('rail', f'[box(1,0.3,0.12,at=(0,0,0.06)), box(1,0.34,0.14,at=(0,0,0.93))] | {mat("trim", STONE)}')
    proto('bollard', f'revolve([(0,0),(0.16,0),(0.12,0.4),(0.18,0.55),(0,0.62)],segs=12) | {mat("metal", DARK)}')
    proto('foliage', f'[icosphere(1.15,2), icosphere(0.8,1,at=(0.9,0.2,-0.2)), icosphere(0.8,1,at=(-0.8,0.4,0.1)), icosphere(0.75,1,at=(0.1,-0.9,0))] | {mat("leaf", (.52, .74, .32))}')
    proto('cyp_far', f'revolve([(0,0),(0.6,0.5),(0.5,2.4),(0,5)],segs=7) | {mat("leaf", (.45, .6, .34))}')
    proto('farrock', f'icosphere(1,1) | scale(1.2,0.9,0.8) | intersect(box(1.6,1.3,1.2) | rot(20,33,15)) | intersect(box(1.5,1.7,1.1) | rot(-25,10,50)) | flat() | {mat("stoneblock", (.62, .56, .62))}')
    proto('bulb', f'sphere(0.06,segs=8,rings=6,at=(0,0,-0.09)) | {mat("glow", (1, .86, .55), emi=(1, .72, .36))}')
    SOLID.discard('bollard')
    floors(); walls(); facades(); mid(); site_a(); site_b(); rest(); backdrop(); flush()
    os.makedirs(OUT, exist_ok=True); os.makedirs(PUB, exist_ok=True)
    open(f'{OUT}/altura.sculta', 'w').write('\n'.join(S)+'\n')
    rect = lambda r: [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]
    meta = dict(name='ALTURA', walk=WALK, voids=VOIDS,
        sites=[dict(id='A', rect=[65.2, 50.6, 78, 70.8]), dict(id='B', rect=[68.4, -40.1, 86.7, -23])],
        spawns=dict(att=[[2, 8, 2], [5, 6, 2], [0, 4, 2], [7, 10, 2], [3, 12, 2]], dfn=[[101, 15, 3], [103, 18, 3], [102, 22, 3], [99, 24, 3], [105, 20, 3]]),
        zones=[dict(name=q['name'], r=q['r'], z=q['z']) for q in Z],
        callouts=[['Attacker Spawn', -7, -17, 14, 42], ['A Lobby', 15, 38.6, 43.4, 51], ['A Main', 43.4, 38.6, 54.9, 77], ['A Site', 54.9, 49.5, 78, 72], ['A Heaven', 78, 46, 84.9, 72], ['A Window', 78, 36, 84.9, 46], ['A Tree', 55, 30, 66.5, 49.5],
                  ['A Garden', 66.5, 28.2, 98.5, 35.2], ['A Garden', 66.5, 35.2, 78, 47], ['Mid Top', 16.5, 15, 25, 38.6], ['Mid Loggia', 25, 21.2, 55, 25.3], ['Mid Catwalk', 45, 25.3, 55, 38.8], ['Mid Canal', 25, 8.6, 54.7, 21.2], ['Mid Quay', 34, 1.5, 54.5, 15.5], ['Mid Link', 34, -14.5, 48.5, 1.5], ['Mid Bottom', 54.5, 2, 64.8, 21],
                  ['Pizza', 64.8, 9.6, 88, 26], ['Market', 64.8, -3.45, 80.6, 9.6], ['B Platform', 68, -9.4, 82, -3.45], ['B Lobby', 13.6, -31, 47.1, -8], ['B Main', 47.1, -31, 63.4, -4], ['B Boat House', 69, -50, 86, -40.3], ['B Site', 63.4, -41, 88, -3.45], ['CT', 84.9, 35.2, 98, 51], ['CT', 86.5, -17.5, 97, 6], ['Defender Spawn', 87, 6, 113, 28.2]])
    LK = dict(lamp=((0, .75, -.25), (1, .74, .46), 1.2), lantern=((0, .26, -.04), (1, .74, .46), .9), post=((0, 0, 3.6), (1, .7, .36), 2.2), bulb=((0, 0, -.1), (1, .74, .4), .16), xcrate=((0, 0, 1.02), (.35, 1, .78), .7), mwin=((0, .5, .9), (.4, 1, .82), .1), panel=((0, .5, 1.45), (.2, 1, .95), .5))
    lights = []
    for k, (o, c, i) in LK.items():
        for (x, y, z), (_, _, a), sc in PLACE.get(k, []):
            t = math.radians(a); lights.append([round(x+o[0]*math.cos(t)-o[1]*math.sin(t), 2), round(y+o[0]*math.sin(t)+o[1]*math.cos(t), 2), round(z+o[2], 2), *c, i, 1.0 if k == 'xcrate' else .12])
    lights += [[59.8, y, 8.2, .2, 1, .95, 1.4, .1] for y in (47.2, 49.5)] + [[67.4, 54.75, 6.6, 1, .5, .15, 1.6, .1], [81.4, 60.5, 7.2, 1, .7, .4, 1.4, .1], [81, 41, 10.4, 1, .75, .45, 1.6, .1], [23.2, 22.8, 5, .3, 1, .75, 1.2, 1.6]]
    json.dump(lights, open(f'{OUT}/lights.json', 'w'))
    json.dump(meta, open(f'{PUB}/altura.json', 'w'), separators=(',', ':'))
    print(f'{len(S)} statements, {sum(map(len, PLACE.values()))} placements, {len(TINT)} materials')
    if '--script-only' in sys.argv: return
    r = subprocess.run([f'{GAME}/node_modules/.bin/sculta', 'eval', '--scene', '--out', f'{PUB}/altura.glb', f'{OUT}/altura.sculta'], capture_output=True, text=True)
    t = (r.stdout+r.stderr); open(f'{OUT}/build.log', 'w').write(t); print(t[:300] if r.returncode == 0 else t[-1800:]); print('exit', r.returncode)
    sys.exit(r.returncode)
if __name__ == "__main__": main()
