# Puts recorded sessions on Tolerate's figure and packs them for the game: python tools/motion/bake.py <motionbricks repo> <out.bin> <sessions.npz>...
# Figure space: x forward, y up, z to its right. One frame = 50 int16: hips xyz (mm), speed forward and left (mm/s), turn rate (mrad/s), flags (1 left foot down, 2 right foot down, 4 crouched), spare, then 14 rotations as xyz of a unit quaternion with w >= 0.
import sys, json, struct; from bricks import *
BONES = ['torso', 'head', 'arml', 'armr', 'forel', 'forer', 'thighl', 'thighr', 'shinl', 'shinr', 'footl', 'footr', 'pelvis', 'belly']
FROM = ['Chest', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg', 'LeftShin', 'RightShin', 'LeftFoot', 'RightFoot', 'Hips', 'Spine2']; TO = {'LeftArm': 'LeftForeArm', 'LeftForeArm': 'LeftHand', 'LeftLeg': 'LeftShin', 'LeftShin': 'LeftFoot', 'LeftFoot': 'LeftToeBase'}; TO.update({k.replace('Left', 'Right'): v.replace('Left', 'Right') for k, v in list(TO.items())})
AX = np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0.]]); LEG, SOLE = .82, .10 # the figure's hip to ankle length and ankle height
def arc(a, b): # shortest rotation taking a to b
    a, b = a/np.linalg.norm(a), b/np.linalg.norm(b); q = np.append(np.cross(a, b), 1+a @ b); return q2m(q/np.linalg.norm(q))
def smooth(x, s): k = np.arange(-int(4*s), int(4*s)+1); w = np.exp(-k*k/(2*s*s)); w /= w.sum(); p = np.pad(x, ((len(k)//2, len(k)//2),)+((0, 0),)*(x.ndim-1), mode='edge'); return np.stack([np.convolve(p[:, i], w, 'valid') for i in range(x.shape[1])], 1)
def main(repo, out, files):
    rig = Rig(repo); c = rig.clip('locomotion/idle/idle_loop_001__A268'); f0 = 0; h = rig.heading(c['pos'][f0]); A = AX @ turn(-h); ref = mul(A, c['rot'][f0]); P = c['pos'][f0] @ A.T; fix = []
    for b, n in zip(BONES, FROM):
        G = np.eye(3)
        if n in TO: d = P[rig.j(TO[n])]-P[rig.j(n)]; G = arc(np.array([1., 0, 0]), d*[1, 0, 1]) if 'Foot' in n else arc(np.array([0, -1., 0]), d)
        fix.append(ref[rig.j(n)].T @ G)
    fix = np.array(fix); idx = [rig.j(n) for n in FROM]; L, R = rig.j('LeftLeg'), rig.j('RightLeg'); leg = np.linalg.norm(rig.offsets[rig.j('LeftShin')])+np.linalg.norm(rig.offsets[rig.j('LeftFoot')]); k = LEG/leg; ank = (P[rig.j('LeftFoot'), 1]+P[rig.j('RightFoot'), 1])/2; rows, cuts = [], []
    for f in files:
        z = np.load(f); i = 0
        while f'root{i}' in z:
            root, rot, con, log = (z[f'{n}{i}'].astype(float) for n in ('root', 'rot', 'con', 'log')); i += 1; n = len(root); face = log[:, 4]; Q = AX @ turn(-face); pos = rig.fk(root, rot); mid = (pos[:, L]+pos[:, R])/2; way = smooth(mid[:, [0, 2]], 3.2); way = np.stack([way[:, 0], np.zeros(n), way[:, 1]], 1); v = np.gradient(way, axis=0)*HZ; v = np.einsum('nij,nj->ni', Q, v); hip = np.einsum('nij,nj->ni', Q, mid-way)*k; hip[:, 1] = (mid[:, 1]-ank)*k+SOLE
            q = m2q(mul(Q[:, None] @ rot[:, idx], fix)); q = np.where(q[..., 3:] < 0, -q, q); rate = np.gradient(np.unwrap(face))*HZ; flag = (con[:, :2].max(1) > .5)*1+(con[:, 2:].max(1) > .5)*2+(log[:, 5] > .5)*4
            row = np.concatenate([hip*1000, v[:, :1]*1000, -v[:, 2:]*1000, rate[:, None]*1000, flag[:, None], np.zeros((n, 1)), q[..., :3].reshape(n, -1)*32767], 1); lo = 8; row = row[lo:n-6]; cuts.append(len(row)); rows.append(row)
    D = np.clip(np.concatenate(rows).round(), -32768, 32767).astype('<i2'); head = json.dumps(dict(hz=HZ, bones=BONES, stride=D.shape[1], cuts=cuts)).encode(); head += b' '*((4-len(head) % 4) % 4); open(out, 'wb').write(struct.pack('<I', len(head))+head+D.tobytes()); print(f'{len(D)} frames, {len(D)/HZ:.0f} s of motion, {len(D.tobytes())/1e6:.2f} MB')
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], sys.argv[3:])
