# MotionBricks (github.com/NVlabs/motionbricks) without its NVIDIA runtime: reads the clips, feeds the ONNX model, and turns its output back into poses. numpy and onnxruntime only.
# Space is the model's own: Y up, metres, heading 0 looks along +Z, left is +X. A pose is (root position [3], rotation of each of the 30 joints in the world [30,3,3]).
import json, math, os
import numpy as np
HZ = 30
def mul(a, b): return np.einsum('...ij,...jk->...ik', a, b)
def turn(a): c, s = np.cos(a), np.sin(a); z, o = np.zeros_like(c), np.ones_like(c); return np.stack([np.stack([c, z, s], -1), np.stack([z, o, z], -1), np.stack([-s, z, c], -1)], -2)
def m2q(m):
    m = np.asarray(m, float); t = np.stack([1+m[..., 0, 0]-m[..., 1, 1]-m[..., 2, 2], 1-m[..., 0, 0]+m[..., 1, 1]-m[..., 2, 2], 1-m[..., 0, 0]-m[..., 1, 1]+m[..., 2, 2], 1+m[..., 0, 0]+m[..., 1, 1]+m[..., 2, 2]], -1); k = t.argmax(-1); a, b, c = m[..., 2, 1]-m[..., 1, 2], m[..., 0, 2]-m[..., 2, 0], m[..., 1, 0]-m[..., 0, 1]; d, e, f = m[..., 0, 1]+m[..., 1, 0], m[..., 0, 2]+m[..., 2, 0], m[..., 1, 2]+m[..., 2, 1]
    q = np.choose(k[..., None], [np.stack([t[..., 0], d, e, a], -1), np.stack([d, t[..., 1], f, b], -1), np.stack([e, f, t[..., 2], c], -1), np.stack([a, b, c, t[..., 3]], -1)]); return q/np.linalg.norm(q, axis=-1, keepdims=True)
def q2m(q): x, y, z, w = np.moveaxis(q, -1, 0); return np.stack([np.stack([1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], -1), np.stack([2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], -1), np.stack([2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)], -1)], -2)
def qmul(a, b): x, y, z, w = np.moveaxis(a, -1, 0); X, Y, Z, W = np.moveaxis(b, -1, 0); return np.stack([w*X+x*W+y*Z-z*Y, w*Y-x*Z+y*W+z*X, w*Z+x*Y-y*X+z*W, w*W-x*X-y*Y-z*Z], -1)
def qinv(q): return q*np.array([-1, -1, -1, 1.])
def qpow(q, w): # a share of a rotation, from none
    q = np.where(q[..., 3:] < 0, -q, q); a = np.arccos(np.clip(q[..., 3:], -1, 1)); s = np.sin(a); k = np.where(s > 1e-6, np.sin(a*w)/np.where(s > 1e-6, s, 1), w); return np.concatenate([q[..., :3]*k, np.cos(a*w)], -1)
class Rig:
    def __init__(self, repo):
        self.repo = repo; self.names = json.load(open(f'{repo}/motionbricks/assets/onnx/soma/soma_n1.json'))['joint_names']; self.offsets = None; self.cache = {}
    def clip(self, path): # every frame of a BVH as local rotations of the model's joints
        if path in self.cache: return self.cache[path]
        names, par, off, chan, stack, end = [], [], [], [], [], False; f = open(f'{self.repo}/assets/motions/soma/{path}.bvh')
        for line in f:
            t = line.split()
            if not t: continue
            if t[0] == 'MOTION': break
            if t[0] in ('ROOT', 'JOINT'): names.append(t[1].split(':')[-1]); par.append(stack[-1] if stack else -1); stack.append(len(names)-1); off.append([0, 0, 0]); chan.append([])
            elif t[0] == 'End': end = True
            elif t[0] == 'OFFSET' and not end: off[stack[-1]] = [float(v)*.01 for v in t[1:4]]
            elif t[0] == 'CHANNELS': chan[stack[-1]] = t[2:]
            elif t[0] == '}':
                if end: end = False
                else: stack.pop()
        n = int(next(f).split()[1]); rate = round(1/float(next(f).split()[2]), 2); D = np.loadtxt(f, ndmin=2); assert D.shape[0] == n
        pos = np.tile(np.array(off, float), (n, 1, 1)); R = np.tile(np.eye(3), (n, len(names), 1, 1)); c = 0
        for j, ch in enumerate(chan):
            for k in ch:
                v = D[:, c]; c += 1; ax = 'XYZ'.index(k[0])
                if k.endswith('position'): pos[:, j, ax] = v*.01
                else: a = np.radians(v); r = np.tile(np.eye(3), (n, 1, 1)); p, q = (ax+1) % 3, (ax+2) % 3; r[:, p, p] = r[:, q, q] = np.cos(a); r[:, p, q] = -np.sin(a); r[:, q, p] = np.sin(a); R[:, j] = mul(R[:, j], r)
        G, P = R.copy(), pos.copy()
        for j in range(len(names)):
            if par[j] >= 0: G[:, j] = mul(G[:, par[j]], R[:, j]); P[:, j] = P[:, par[j]]+np.einsum('nij,nj->ni', G[:, par[j]], pos[:, j])
        idx = [names.index(k) for k in self.names]
        if self.offsets is None:
            self.par = [self.names.index(names[par[i]]) if par[i] >= 0 and names[par[i]] in self.names else -1 for i in idx]; self.offsets = np.array([off[i] for i in idx], float)
            for k in range(1, 30): # finger tips hang from finger joints the model leaves out: tie them to the hand
                if self.par[k] < 0: h = self.par[k] = self.names.index(self.names[k][:self.names[k].index('Hand')+4]); self.offsets[k] = np.median(np.einsum('nji,nj->ni', G[:, idx[h]], P[:, idx[k]]-P[:, idx[h]]), 0)
        step = rate/HZ; at = np.arange(0, n-1e-6, step).round().astype(int); self.cache[path] = out = dict(root=P[at][:, idx[0]], rot=G[at][:, idx], pos=P[at][:, idx], rate=rate); return out
    def fk(self, root, rot): # joint positions
        P = np.zeros(rot.shape[:-2]+(3,)); P[..., 0, :] = root
        for j in range(1, len(self.names)): p = self.par[j]; P[..., j, :] = P[..., p, :]+np.einsum('...ij,j->...i', rot[..., p, :, :], self.offsets[j])
        return P
    def j(self, n): return self.names.index(n)
    def heading(self, P): # which way the hips face
        a = P[..., self.j('RightLeg'), :]-P[..., self.j('LeftLeg'), :]; x, z = a[..., 0], a[..., 2]; return np.arctan2(z, -x)
class Bricks:
    def __init__(self, repo, model, threads=6):
        import onnxruntime as ort; o = ort.SessionOptions(); o.intra_op_num_threads = threads; o.log_severity_level = 3; self.s = ort.InferenceSession(model, o, providers=['CPUExecutionProvider']); self.rig = Rig(repo); self.rig.clip('locomotion/idle/idle_loop_001__A268')
    # context and target: root [N,4,3], rot [N,4,30,3,3]. counts = token counts the model may pick. Returns one (root, rot, contacts) per request, ends matched to the inputs like the original runtime does.
    def generate(self, cr, cR, tr, tR, counts=range(8, 15), given=4):
        N = len(cr); root = np.concatenate([cr, tr], 1); rot = np.concatenate([cR, tR], 1); P = self.rig.fk(root, rot); h = self.rig.heading(P); a = h[:, 3]-math.pi/2; o = root[:, 3]*[1, 0, 1]; B = turn(-a)
        p = np.einsum('nij,nfkj->nfki', B, P-o[:, None, None]); r = np.einsum('nij,nfkjl->nfkil', B, rot); g = p[:, :, 0]; hh = self.rig.heading(p); nx = np.array([1, 2, 3, 3, 5, 6, 7, 7]); dh = hh[:, nx]-hh; dh = np.arctan2(np.sin(dh), np.cos(dh)); v = (g[:, nx]-g)*HZ
        F = lambda x: x.astype(np.float32); has = np.zeros((N, 8), np.int32); has[:, :4+given] = 1; loc = has.copy(); loc[:, 3] = 0; loc[:, 3+given] = 0; allow = np.zeros((N, 11), np.int32); allow[:, [c-6 for c in counts]] = 1
        lp = np.concatenate([(p[:, :, 1:]-(g*[1, 0, 1])[:, :, None]).reshape(N, 8, -1), np.concatenate([r[..., 0], r[..., 1]], -1).reshape(N, 8, -1)], -1)
        out, num = self.s.run(['pred_global_motions', 'pred_num_tokens'], dict(global_root_values=F(np.concatenate([g, np.cos(hh)[..., None], np.sin(hh)[..., None]], -1)), local_root_values=F(np.stack([dh*HZ, v[..., 0], v[..., 2], g[..., 1]], -1)), local_poses=F(lp), has_global_root_values=has, has_local_root_values=loc, has_local_poses=has, allowed_pred_num_tokens=allow))
        res = []
        for i in range(N):
            y = out[i, 3:4*int(num[i])-3].astype(float); six = y[:, 92:272].reshape(len(y), 30, 6); x = six[..., :3]/np.linalg.norm(six[..., :3], axis=-1, keepdims=True); z = np.cross(x, six[..., 3:]); z /= np.linalg.norm(z, axis=-1, keepdims=True); R = np.stack([x, np.cross(z, x), z], -1); A = turn(a[i]); res.append(self.join(y[:, :3] @ A.T+o[i], mul(A, R), (cr[i, 3], cR[i, 3]), (tr[i, 0], tR[i, 0]))+(np.clip(y[:, -4:], 0, 1),))
        return res
    def join(self, root, rot, first, last):
        n = len(root); w = np.linspace(0, 1, n)[:, None]; par = self.rig.par; L = lambda R: np.stack([R[..., j, :, :] if par[j] < 0 else mul(np.swapaxes(R[..., par[j], :, :], -1, -2), R[..., j, :, :]) for j in range(30)], -3)
        q, a, b = m2q(L(rot)), m2q(L(first[1])), m2q(L(last[1])); q = qmul(q, qpow(np.broadcast_to(qmul(qinv(q[0]), a), q.shape), (1-w)[..., None])); e = m2q(L(rot))[-1]; q = q2m(qmul(q, qpow(np.broadcast_to(qmul(qinv(e), b), q.shape), w[..., None]))); G = q.copy()
        for j in range(1, 30): G[:, j] = mul(G[:, par[j]], q[:, j])
        return root+(first[0]-root[0])*(1-w)+(last[0]-root[-1])*w, G
