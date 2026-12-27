#!/usr/bin/env python3
"""Layout checks that need no engine: every walkable spot has a floor, every doorway is open, all key places connect on foot."""
import re, sys, os
sys.argv = ['x', '--script-only']; here = os.path.dirname(os.path.abspath(__file__))
g = {'__file__': f'{here}/build.py', '__name__': 'b'}; exec(open(f'{here}/build.py').read(), g)
walk, fz = g['walkable'], g['floor_z']; S = .25; bad = {}; cells = {}
for i in range(int(-24/S), int(113/S)):
    for j in range(int(-51/S), int(78/S)):
        x, y = i*S, j*S
        if walk(x, y):
            z = fz(x, y); cells[i, j] = z
            if z is None: bad.setdefault((round(x/3)*3, round(y/3)*3), 0); bad[round(x/3)*3, round(y/3)*3] += 1
print('walkable m2', round(len(cells)*S*S), 'no floor cells', sum(bad.values()), dict(list(bad.items())[:20]))
for i, n in enumerate(g['NECK']):
    r = n[0]; c = ((r[0]+r[2])/2, (r[1]+r[3])/2)
    if not walk(*c): print('NECK', i, 'blocked at', c)
# flood fill with a 0.55 m step limit up, any drop down
def fill(s):
    k = (round(s[0]/S), round(s[1]/S)); seen = {k}; q = [k]
    while q:
        a = q.pop()
        for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            b = (a[0]+d[0], a[1]+d[1])
            if b in seen or cells.get(b) is None or cells[b]-cells[a] > .55: continue
            seen.add(b); q.append(b)
    return seen
P = dict(att=(2, 8), dfn=(101, 17), a_site=(72, 60), b_site=(80, -36), heaven=(81, 60), window=(81, 41), loggia=(48, 23), canal=(40, 14), basin=(50, 20), quay=(46, 5), market=(74, 3), pizza=(84, 16), boathouse=(77, -45), garden=(85, 32), tree=(60, 40), a_main=(47, 60), b_main=(56, -20))
ok = True
for s in ('att', 'dfn', 'canal', 'b_site'):
    seen = fill(P[s]); miss = [k for k, p in P.items() if (round(p[0]/S), round(p[1]/S)) not in seen]; print(s, 'reaches', len(P)-len(miss), '/', len(P), 'missing', miss); ok &= not miss
sys.exit(0 if ok and not bad else 1)
