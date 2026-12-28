# Plays the game's own movement (run, walk, crouch, strafe, stop, flip, turn) through MotionBricks and records what it does.
#   python tools/motion/sessions.py <motionbricks repo> <mmm_v6_soma_fp32.onnx> <out.npz> [chains] [seconds] [seed] [mode]
import sys, time; from bricks import *
CLIPS = { 'stand': { 'idle': ('locomotion/idle/idle_loop_001__A268', 0, 0), 'F': ('locomotion/bs_1d_linear/run_loop_180_R_003__A331', .475, 180), 'B': ('locomotion/bs_2d_directional/jog_ff_loop_360_R_very_fast_001__A454', .892, 0), 'L': ('locomotion/bs_2d_directional/jog_ff_loop_270_R_very_fast_002__A455_M', .508, -90), 'R': ('locomotion/bs_2d_directional/jog_ff_loop_270_R_very_fast_002__A455', .508, 90) },
  'crouch': { 'idle': ('locomotion/idle/crouch_idle_001__A529', 0, None), 'F': ('locomotion/bs_2d_directional_crouch/crouch_ff_loop_180_R_001__A196', 1.55, None), 'B': ('locomotion/bs_2d_directional_crouch/crouch_ff_loop_360_R_001__A196', 2.575, None), 'L': ('locomotion/bs_2d_directional_crouch/crouch_ff_loop_270_R_002__A196_M', 2.1, None), 'R': ('locomotion/bs_2d_directional_crouch/crouch_ff_loop_270_R_002__A196', 2.1, None) } }
WAY = {'F': (1, 0), 'B': (-1, 0), 'L': (0, 1), 'R': (0, -1)}; RUN, WALK, CROUCH, FAST = 5.4, 3.24, 1.78, 6.75
class Library: # four target poses for each direction, facing +Z, first pose standing on the origin
    def __init__(s, rig): s.rig = rig; s.sets = {k: {d: s.cut(*v) for d, v in q.items()} for k, q in CLIPS.items()}
    def local(s, R): p = s.rig.par; return m2q(np.stack([R[..., j, :, :] if p[j] < 0 else mul(np.swapaxes(R[..., p[j], :, :], -1, -2), R[..., j, :, :]) for j in range(30)], -3))
    def cut(s, path, t, face=None):
        c = s.rig.clip(path); f = int(round(t*HZ)); f = min(f, len(c['root'])-4); h = s.rig.heading(c['pos']); face = np.round(np.degrees(np.arctan2(np.sin(h).mean(), np.cos(h).mean()))/90)*90 if face is None else face; A = turn(-np.radians(face)); r = c['root'][f:f+4]; r = (r-r[0]*[1, 0, 1]) @ A.T; return r, s.local(mul(A, c['rot'][f:f+4]))
    def blend(s, stance, v, top): # v = (forward, left) in m/s
        S = s.sets[stance]; x, y = v[0]/top, v[1]/top; a = {('F' if x > 0 else 'B'): abs(x), ('L' if y > 0 else 'R'): abs(y)}; n = max(1, abs(x)+abs(y)); a = {k: w/n for k, w in a.items() if w > 1e-6}; a['idle'] = max(0, 1-sum(a.values())); r, q, ref = 0, 0, S['idle'][1]
        for k, w in a.items(): R, Q = S[k]; r = r+R*w; q = q+w*np.where((Q*ref).sum(-1, keepdims=True) < 0, -Q, Q)
        q = q/np.linalg.norm(q, axis=-1, keepdims=True); sp = math.hypot(*v); g = np.array(r); d = np.linalg.norm((g[3]-g[0])[[0, 2]])/3*HZ; want = np.array([v[1], 0, v[0]])/HZ # the root moves the way it is told, at the speed it is told
        if sp > .05: g[:, [0, 2]] = g[0, [0, 2]]+(np.arange(4)[:, None]*want)[:, [0, 2]]
        return g, q
    def world(s, q):
        G = q2m(q)
        for j in range(1, 30): G[..., j, :, :] = mul(G[..., s.rig.par[j], :, :], G[..., j, :, :])
        return G
class Chain: # one character walking about
    def __init__(s, lib, rng, script): s.lib, s.rng, s.script = lib, rng, script; r, q = lib.sets['stand']['idle']; s.root = [x for x in r]; s.rot = [x for x in lib.world(q)]; s.con = [np.ones(4)]*4; s.v = np.zeros(2); s.a = np.zeros(2); s.face = 0.; s.spin = 0.; s.buf = None; s.k = 0; s.stance = 'stand'; s.cmd = dict(v=np.zeros(2), stance='stand', face=0.); s.next = 0; s.made = None; s.log = []; s.t = 0; s.calm = 0
    def tick(s): # one frame of input and smoothing. True when new motion is needed.
        if s.t >= s.next: s.cmd, hold = s.script(s); s.next = s.t+hold
        s.t += 1/HZ; w = s.cmd['v']; k = 10. if np.dot(w, w) > np.dot(s.v, s.v) else 12.; dt = 1/HZ; e = math.exp(-k*dt); x = s.v-w; j = s.a+x*k; s.v = w+(x+j*dt)*e; s.a = (s.a-j*k*dt)*e # critically damped
        d = math.atan2(math.sin(s.cmd['face']-s.face), math.cos(s.cmd['face']-s.face)); s.face += max(-7*dt, min(7*dt, d*.35)); s.stance = s.cmd['stance']
        if s.buf is None or s.k >= len(s.buf[0])-s.early: return True
        g = s.made; return g['stance'] != s.stance or np.linalg.norm(w-g['cmd']) > .4 and np.linalg.norm(s.v-g['v']) > .28*max(1.5, np.linalg.norm(g['v'])) and s.k > 3 or abs(math.atan2(math.sin(s.face-g['face']), math.cos(s.face-g['face']))) > .5 and s.k > 5 or not np.dot(w, w) and np.dot(g['cmd'], g['cmd']) and np.linalg.norm(s.v) < 1.2
    def ask(s):
        c = s.cmd['v']; go = np.dot(c, c) > 0; v = s.v if np.linalg.norm(s.v) > .3 or not go else c*.35; v = v*.45+c*.55 if go else v; here = s.root[-1]*[1, 0, 1]; A = turn(s.face); s.made = dict(stance=s.stance, v=s.v.copy(), face=s.face, cmd=c.copy()); top = 3.3 if s.stance == 'stand' else 1.5
        if go: sp = np.linalg.norm(v); r, q = s.lib.blend(s.stance, v, top); ahead = np.array([v[1], 0, v[0]])*(.85 if s.stance == 'stand' else .8); s.early = 9; cnt = (7, 8, 9) if sp > 2.5 else (7, 8, 9, 10)
        else: # stop: settle into the idle clip a little further on
            S = CLIPS[s.stance]['idle']; c = s.lib.rig.clip(S[0]); s.calm = s.calm+1.3 if s.calm and s.calm+3 < len(c['root'])/HZ else s.rng.uniform(.1, 2); r, q = s.lib.cut(S[0], s.calm, S[2]); ahead = np.array([s.v[1], 0, s.v[0]])*.16; s.early = 3; cnt = (6, 7, 8) if np.linalg.norm(s.v) > .3 else (8, 9, 10, 11)
        if go: s.calm = 0
        R = s.lib.world(q); return np.array(s.root[-4:]), np.array(s.rot[-4:]), (r+ahead) @ A.T+here, mul(A, R), cnt
    def play(s): i = s.k; s.root.append(s.buf[0][i]); s.rot.append(s.buf[1][i]); s.con.append(s.buf[2][i]); s.k += 1; s.log.append((s.cmd['v'][0], s.cmd['v'][1], s.v[0], s.v[1], s.face, s.stance == 'crouch'))
def wander(kind): # what a player does with the keys
    def f(c):
        R = c.rng; keys = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]; crouch = kind == 'crouch' or kind == 'mix' and R.random() < (.5 if c.stance == 'crouch' else .18); was = c.cmd['v']; stop = R.random() < (.16 if np.dot(was, was) else 0); face = c.cmd['face']+(R.uniform(-1.6, 1.6) if R.random() < .35 else 0)
        if stop: return dict(v=np.zeros(2), stance='crouch' if crouch else 'stand', face=face), R.uniform(.5, 1.6)
        d = np.array(keys[R.integers(8)], float); d /= np.linalg.norm(d)
        if np.dot(was, was) and R.random() < .3: d = -was/np.linalg.norm(was) # counter-strafe
        sp = CROUCH if crouch else FAST if kind == 'fast' else R.choice([RUN, RUN, RUN, WALK]); return dict(v=d*sp, stance='crouch' if crouch else 'stand', face=face), R.uniform(.35, 1.7)
    return f
def steady(d, sp, stance): d = np.array(d, float); n = np.linalg.norm(d); v = d/n*sp if n else d; return lambda c: (dict(v=v if c.t > .2 else v*0, stance=stance, face=0.), .3)
KEYS = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]
def dash(d, sp, stance): # stand, go, stop
    d = np.array(d, float); d /= np.linalg.norm(d); return lambda c: (dict(v=d*sp if .5 < c.t < 3.1 else d*0, stance=stance, face=0.), .1)
def flips(d, sp, stance): # left, right, left, right, as in every gunfight
    d = np.array(d, float); d /= np.linalg.norm(d); return lambda c: (dict(v=-c.cmd['v'] if np.dot(c.cmd['v'], c.cmd['v']) else d*sp, stance=stance, face=c.cmd['face']+(c.rng.uniform(-.5, .5) if c.rng.random() < .3 else 0)), c.rng.uniform(.3, 1.0))
def run(mb, scripts, seconds, seed=1, say=print):
    lib = Library(mb.rig); C = [Chain(lib, np.random.default_rng(seed*100+i), f) for i, f in enumerate(scripts)]; t0 = time.time(); gens = 0
    for n in range(int(seconds*HZ)):
        need = [c for c in C if c.tick()]; groups = {}
        for c in need: a = c.ask(); groups.setdefault(a[4], []).append((c, a))
        for cnt, l in groups.items():
            out = mb.generate(*[np.array([a[i] for _, a in l]) for i in range(4)], counts=cnt); gens += len(l)
            for (c, _), o in zip(l, out): c.buf = o; c.k = 1
        for c in C: c.play()
        if n % 60 == 59: say(f'{(n+1)/HZ:.0f} s of motion, {gens} generations, {time.time()-t0:.0f} s', flush=True)
    return [dict(root=np.array(c.root[4:]), rot=np.array(c.rot[4:]), con=np.array(c.con[4:]), log=np.array(c.log, float)) for c in C]
if __name__ == '__main__':
    a = sys.argv; mb = Bricks(a[1], a[2]); n, sec, seed, kind = int(a[4]), float(a[5]), int(a[6]), a[7]; plan = [steady((0, 0), 0, t) for t in ('stand', 'stand', 'crouch')] if kind == 'still' else [dash(d, v, t) for v, t in ((RUN, 'stand'), (WALK, 'stand'), (CROUCH, 'crouch')) for d in KEYS] if kind == 'dash' else [flips(d, v, t) for v, t in ((RUN, 'stand'), (CROUCH, 'crouch')) for d in ((0, 1), (0, -1), (1, 1), (1, 0))][:n] if kind == 'flips' else [wander(kind)]*n; res = run(mb, plan, sec, seed); np.savez_compressed(a[3], **{f'{k}{i}': v.astype(np.float32) for i, r in enumerate(res) for k, v in r.items()})
