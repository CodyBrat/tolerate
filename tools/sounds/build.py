#!/usr/bin/env python3
# Cuts and mixes the game's sounds out of real recordings. Every sound below is a list of cuts; nothing here can make a tone or noise.
# usage: python3 tools/sounds/build.py [folder from fetch.sh]     needs numpy and ffmpeg. Writes public/sounds/pack.flac and src/sound-pack.json
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
RAW = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/Library/Caches/tolerate-sounds')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); SR = 48000
LIB = 'lib/x/Prepared SFX Library/'

# file, start s, length s, gain dB. at: when it starts. rate: playback speed. fi/fo: fades. snap: move the start onto the bang itself. pan -1..1
def c(f, t, n, db=0, at=0, hp=0, lp=0, rate=1, fi=.0008, fo=None, snap=False, pan=0, mono=False): return dict(f=f, t=t, n=n, db=db, at=at, hp=hp, lp=lp, rate=rate, fi=fi, fo=n * .6 if fo is None else fo, snap=snap, pan=pan, mono=mono)
def gun(f, t, n, db=0, **k): return c(LIB + f, t - .02, n, db, snap=True, **k)
def bsb(i, t, n, db=0, **k): return c(f'bsb/{i}.flac', t, n, db, **k)
def vs(f, n, db=0, t=0, **k): return c(f'vsco/{f}.wav', t, n, db, **k)
def note(f, base, midi, n, db=0, **k): return vs(f, n, db, rate=2 ** ((midi - base) / 12), **k)
glock = lambda m, n, db=0, **k: note(*min((('glock_medium_G4', 79), ('glock_medium_C5', 84), ('glock_medium_G5', 91), ('glock_medium_C6', 96)), key=lambda q: abs(q[1] - m)), m, n, db, **k)
brass = lambda m, n, db=0, **k: note(*min((('MOHorn_sus_F2_v3_1', 53), ('MOHorn_sus_A2_v3_1', 57), ('MOHorn_sus_C3_v3_1', 60), ('Sum_SHTrumpet_sus_G3_v3_rr1', 67), ('Sum_SHTrumpet_sus_D4_v3_rr1', 74)), key=lambda q: abs(q[1] - m)), m, n, db, **k)
bone = lambda m, n, db=0, **k: note(*min((('tenortbn_sus_F2_v3_1', 53), ('tenortbn_sus_C3_v3_1', 60), ('tenortbn_sus_F3_v3_1', 65)), key=lambda q: abs(q[1] - m)), m, n, db, **k)
cello = lambda m, n, db=0, **k: note(*min((('susvib_D2_v3_1', 50), ('susvib_A2_v3_1', 57), ('susvib_C3_v3_1', 60)), key=lambda q: abs(q[1] - m)), m, n, db, **k)
punch = lambda i, n, db=0, **k: c(f'punch/x/hits/hit{i:02}.mp3.flac', 0, n, db, snap=True, **k)
brk = lambda f, t, n, db=0, **k: c(f'brk/x/bfh1_{f}.ogg', t, n, db, **k)
mw = lambda f, t, n, db=0, **k: c(f'mw/x/{f}.ogg', t, n, db, **k)
shells = lambda f, t, n, db=0, **k: c(f'shells/x/ShotgunSounds/{f}.mp3', t, n, db, **k)

S = {}  # name -> (loudness: 50 ms RMS in dB, drive: how hard it is pushed into the limiter, cuts)
def add(name, loud, cuts, drive=0): S[name] = (loud, drive, cuts)

# ---- shots. near: the gun's own blast, a second rifle recording for weight, the street answering, the action clacking
AK, AKM = 'AK-47/C_28P.wav', 'AK-47/C_31P.wav'
for i, t in enumerate((.61, 3.25, 6.02, 9.15)): add(f'rifle{i}', -11, [gun(AK, t, .5, 0), bsb('2854' if i % 2 else '2853', 0, .5, -9, lp=1500, hp=50, snap=True), gun(AKM, .33 if i % 2 else 4.41, .8, -11, hp=140, lp=6000, at=.012, fi=.012), c('hrel/a.wav', 1.10, .07, -19, at=.035, hp=1200)], 7)
for i, (f, t) in enumerate((('AR-15/D_32P.wav', .70), ('AR-15/D_32P.wav', 5.64), ('Savage 10 .300 Blackout/T_27P.wav', .95), ('Savage 10 .300 Blackout/T_27P.wav', 4.96))): add(f'silent{i}', -16, [gun(f, t, .17, 0, hp=70, lp=1500, fi=.003), gun(f, t, .06, -13, hp=1800, lp=6500, fi=.002), bsb('1992' if i % 2 else '1993', .075, .08, -17, at=.012, hp=900), c('hrel/a.wav', 1.03, .06, -21, at=.045, hp=1500)], 6)
for i, t in enumerate((.31, 3.50, 6.72)): add(f'smg{i}', -18, [gun('Carl Gustav M45/G_31P.wav', t, .11, 0, hp=110, lp=2100, fi=.002), gun('Carl Gustav M45/G_31P.wav', t, .04, -11, hp=2200, lp=8000, fi=.0015), bsb('1993', .08, .06, -15, at=.02, hp=1300)], 5)
for i, t in enumerate((1.40, 6.44, 10.66)): add(f'pistol{i}', -14, [gun('Walther PPQ/X_39P.wav', t, .4, 0), gun('Bersa/F_47P.wav', .33 if i % 2 else 4.40, .4, -5, hp=90), gun('Walther PPQ/X_31P.wav', 5.24 if i % 2 else 1.08, .5, -12, at=.015, hp=200, lp=6500, fi=.01), bsb('2853', 0, .35, -8, lp=1900, hp=80, snap=True, rate=1.12), bsb('1986', .33, .07, -18, at=.03, hp=1500)], 5)
for i, t in enumerate((.80, 6.21, .80)): add(f'revolver{i}', -10, [gun('Smith & Wesson 642/V_27P.wav', t, .5, 0), gun('1911/A_42P.wav', .94 if i % 2 else 5.0, .5, -2, rate=.86), bsb('2854', 0, .6, -5, lp=1100, hp=42, snap=True, rate=.85 if i < 2 else .8), gun('Smith & Wesson 642/V_22P.wav', .67 if i % 2 else 5.5, .9, -13, at=.02, hp=160, lp=5000, fi=.015)], 8)
for i, (f, t) in enumerate((('Nova/O_21P.wav', .43), ('Model 12/K_22P.wav', .84), ('CD/H_21P.wav', 3.07))): add(f'shotgun{i}', -9.5, [gun(f, t, .5, 0), gun('Nova/O_17P.wav', 3.70 if i % 2 else .69, .9, -8, at=.008, hp=100, lp=7000, fi=.01), bsb('2853', 0, .6, -4, lp=900, hp=40, rate=.78, snap=True), c('bang/x/bang_06.ogg', 0, .6, -14, lp=3500, hp=120, at=.01)], 9)
for i, t in enumerate((.57, 5.66)): add(f'sniper{i}', -8, [gun('Tikka/W_29P.wav', t, .6, 0, hp=45), gun('1917/B_24P.wav', 1.30 if i else 6.73, .5, -3, hp=45), bsb('2854', 0, .9, -3, lp=1000, hp=36, rate=.72, snap=True), gun('Tikka/W_24P.wav', .75 if i else 5.37, 1.6, -9, at=.02, hp=120, lp=6000, fi=.02), c('bang/x/cannon_02.ogg', 0, 1.5, -15, at=.05, lp=1800, hp=50, fi=.03)], 9)
# the same guns heard down the street: recorded from further away
for i, t in enumerate((.33, 4.41)): add(f'rifle_far{i}', -14, [gun(AKM, t, 1.1, 0, hp=70, lp=5500)], 8)
for i, t in enumerate((1.08, 5.24)): add(f'pistol_far{i}', -17, [gun('Walther PPQ/X_31P.wav', t, .9, 0, hp=100, lp=5000)], 8)
for i, t in enumerate((.67, 5.50)): add(f'revolver_far{i}', -14, [gun('Smith & Wesson 642/V_22P.wav', t, 1.1, 0, hp=60, lp=5000), bsb('2854', 0, .7, -8, lp=700, rate=.85, snap=True)], 8)
for i, t in enumerate((.69, 3.70)): add(f'shotgun_far{i}', -13, [gun('Nova/O_17P.wav', t, 1.1, 0, hp=60, lp=5000), bsb('2853', 0, .7, -7, lp=700, rate=.8, snap=True)], 8)
for i, t in enumerate((.75, 5.37)): add(f'sniper_far{i}', -11, [gun('Tikka/W_24P.wav', t, 1.6, 0, hp=50, lp=5000), bsb('2854', 0, 1, -6, lp=700, rate=.7, snap=True)], 9)

# ---- handling
add('pump', -20, [c('scock/a.wav', .03, .42, 0, hp=120)])
add('bolt_open', -23, [bsb('1986', .05, .2, 0, rate=.82, hp=150), c('arrel/a.wav', 1.03, .1, -8, at=.1, hp=300)])
add('bolt_close', -22, [c('arrel/a.wav', 1.17, .28, 0, hp=150), bsb('1986', .29, .15, -8, at=.085, rate=.85)])
add('mag_out_pistol', -27, [bsb('1994', .035, .2, 0), c('prel/a.wav', .10, .2, -4, at=.03)])
add('mag_in_pistol', -24, [bsb('1989', .30, .2, 0, hp=90), c('hrel/a.wav', .59, .16, -8, at=.0)])
add('slide', -23, [bsb('1986', .05, .4, 0)])
add('mag_out', -25, [c('arrel/a.wav', .13, .25, 0), bsb('1995', .07, .1, -9, rate=.85), c('prel/a.wav', .1, .22, -8, at=.07)])
add('mag_in', -22, [c('hrel/a.wav', .59, .2, -3), bsb('1990', .35, .2, 0, rate=.88, at=.0), punch(14, .06, -16, at=.1, lp=300)])
add('charge', -21, [c('hrel/a.wav', 1.02, .5, 0, hp=140)])
add('mag_out_smg', -27, [c('prel/a.wav', .06, .3, 0), bsb('1993', .08, .09, -8, at=.02)])
add('mag_in_smg', -24, [c('clip2/a.wav', .03, .17, 0, hp=120), bsb('1989', .33, .12, -8)])
add('charge_smg', -23, [c('prel/a.wav', 1.255, .3, 0, hp=170)])
for i, t in enumerate((1.13, 2.19, 3.25)): add(f'shell{i}', -26, [shells('4 Shell Reload', t, .55, 0, fo=.1)])
add('rack', -21, [shells('Rack', .61, .45, 0, fo=.12)])
add('cyl_open', -25, [bsb('1995', .07, .13, 0, rate=.8), c('clip2/a.wav', .03, .12, -6, at=.02, rate=1.1)])
add('brass', -31, [bsb('1355', .05, .55, 0, hp=700), bsb('1356', .02, .6, -3, at=.045, hp=700, rate=1.06), bsb('1355', .05, .5, -5, at=.10, rate=.93, hp=700)])
add('cyl_load', -26, [bsb('1990', .35, .17, 0), bsb('1994', .03, .14, -7, at=.13, hp=600)])
add('cyl_close', -22, [bsb('1992', .07, .14, 0, rate=.85), c('clip2/a.wav', .09, .1, -4, hp=250)])
add('dry', -26, [bsb('1993', .08, .12, 0, hp=500), bsb('1995', .075, .06, -8, at=.012, hp=900)])
add('equip_small', -28, [c('prel/a.wav', .05, .28, -5), bsb('1986', .05, .4, 0, at=.17)])
add('equip_big', -26, [c('arrel/a.wav', .1, .3, -2), c('hrel/a.wav', .59, .16, -3, at=.17), c('arrel/a.wav', 1.17, .25, 0, at=.32, hp=150)])
for i, (n, t) in enumerate((('2574', .1), ('2575', .1), ('2577', .72))): add(f'draw{i}', -27, [bsb(n, t, .62, 0, fi=.03, fo=.35)])
add('zoom_in', -33, [bsb('2544', .06, .12, 0, hp=400, rate=1.15)])
add('zoom_out', -35, [bsb('2544', .565, .16, 0, hp=300, fi=.004)])

# ---- body: cloth, boots on stone, blade
F = 'fant/x/Fantozzi-footsteps/flac/Fantozzi-Stone'
for i, (f, b, t) in enumerate((('L1', '1319', .53), ('R1', '1319', .925), ('L2', '1319', 4.0), ('R2', '1319', 6.32), ('L3', '0606', .68), ('R3', '0606', 1.505), ('L1', '0606', 2.275), ('R2', '0606', 3.05))): add(f'step{i}', -25, [c(F + f + '.flac', .09 if f == 'L3' else 0, .2, -5, hp=170, lp=7500, fo=.13, rate=1 if i < 6 else 1.09, mono=True), bsb(b, t, .13, 0, hp=70, lp=5200, fi=.004, fo=.09, snap=True), punch(14, .07, -17, lp=240)])
add('jump', -29, [c(F + 'L3.flac', .1, .16, 0, hp=250, lp=5000), bsb('1797', .12, .25, -9, lp=1400)])
for i, (f, t) in enumerate((('R2', 1.505), ('L2', .68))): add(f'land{i}', -20, [c(F + f + '.flac', 0, .24, -3, hp=110), bsb('0606', t, .14, 0, hp=70, snap=True), punch(10, .16, -4, lp=420), c(F + 'R1.flac', .1, .16, -8, at=.045, hp=200)])
for i, n in enumerate(('1795', '1797', '1800')): add(f'swing{i}', -24, [bsb(n, (.2, .12, .2)[i], .34, 0, fi=.03, fo=.18, hp=150, rate=1.15)])
add('swing_heavy', -22, [bsb('1795', .12, .5, 0, fi=.05, fo=.22, hp=90, rate=.85), bsb('1800', .2, .35, -5, at=.05, rate=.95, fi=.03)])
add('stab_wall', -19, [vs('BrakeDrum1_Hammer_v3_Sum', .22, -5, hp=900, fo=.18), brk('rock_hit_01', 0, .13, 0), brk('rock_falling_06', 0, .3, -8, at=.03)])
add('stab_body', -18, [punch(16, .2, 0, hp=50), bsb('0127', .1, .3, -3, hp=500, fi=.005)])

# ---- hits and kills
for i, n in enumerate((6, 10, 14)): add(f'body{i}', -19, [punch(n, .13, 0, hp=80, lp=3800, fo=.09), c('qub/x/qubodupImpact/qubodupImpactMeat02.flac', 0, .12, -5, hp=300, fo=.08)], 3)
for i, r in enumerate((1, 1.04, .97)): add(f'head{i}', -15, [vs('Anvil_Hit1_v3_Sum', .28, 10, hp=1500, rate=r * .8, fo=.22), brk('glass_hit_01', .005, .22, -3, hp=1400, rate=r), mw('metal_hit_02', 0, .26, -7, hp=1800, rate=r, fo=.2), punch(10, .09, -2, lp=2600, hp=90)], 4)
add('break', -19, [brk('glass_breaking_04', .03, .55, 0, hp=900), brk('glass_breaking_02', 0, .35, -3, hp=700), mw('metal_hit_05', 0, .2, -9, hp=300)])
SCALE = (67, 69, 72, 74, 76, 79)  # each kill in a row rings higher
for i, m in enumerate(SCALE): add(f'kill{i}', -15, [vs('BDrumNewhit_v7_rr1_Sum', .28, 0, hp=45, lp=900, fo=.2), glock(m + 12, .75, -5, at=.012), note('Marimba_hit_Outrigger_C4_loud_01', 72, m, .5, 1, at=.012), note('TB_hit_C5_v4_rr1', 84, m + 19 - 7, .8, -13, at=.07, hp=500), punch(10, .1, -7, lp=1200)], 3)
add('kill_head', -25, [vs('Triangle6-Hit_v2_rr1_Sum', .9, 0, hp=1800, fo=.7), glock(96, .6, -8, at=.05)])
for i, n in enumerate((11, 15, 18)): add(f'hurt{i}', -16, [punch(n, .24, 0, hp=45, lp=2400), c('qub/x/qubodupImpact/qubodupImpactMeat01.flac', 0, .15, -6, hp=250)], 3)
for i, cuts in enumerate(([brk('rock_hit_01', 0, .13), brk('rock_falling_05', .02, .4, -7, at=.02)], [brk('rock_breaking_02', .055, .14, snap=True), brk('rock_falling_08', 0, .3, -6, at=.03)], [c('sfx2/x/sfx100v2_stones_02.ogg', .01, .4, snap=True)], [c('sfx2/x/sfx100v2_stones_03.ogg', 0, .3), c('qub/x/qubodupImpact/qubodupImpactStone.flac', 0, .16, -8, hp=200)], [brk('rock_falling_06', 0, .35), brk('rock_hit_01', 0, .1, -4, rate=.85)])): add(f'wall{i}', -20, cuts)

# ---- the spike
add('beep', -19, [bsb('1417', .1, .1, 0, rate=1.12, fi=.002, fo=.02, hp=250, lp=6500), bsb('3527', 0, .09, -8, rate=1.05, fo=.02)])
add('key', -26, [bsb('3527', 0, .08, 0, fo=.02), bsb('1993', .085, .05, -4, hp=1200)])
add('latch', -20, [bsb('3062', 0, .5, 0, hp=90, fo=.4), bsb('1990', .35, .2, -6)])
add('planted', -14, [bsb('3062', 0, 1.2, 2, hp=45), vs('BDrumNewhit_v7_rr1_Sum', .9, 2, hp=40), vs('gongHit_f', 1.9, -3, lp=1600, fo=1.5), brass(55, 1.1, -9, at=.05, fi=.03, fo=.7), brass(62, 1.1, -11, at=.05, fi=.03, fo=.7)], 4)
add('defusing', -22, [bsb('1572', .95, 1.35, 0, fi=.1, fo=.12, hp=150), bsb('1990', .35, .2, 3), bsb('3527', 0, .09, -10, at=.18, rate=1.2, fo=.02)])
add('half', -22, [bsb('3527', 0, .09, 0, rate=1.2, fo=.02), bsb('3527', 0, .09, 0, at=.13, rate=1.6, fo=.02), bsb('1993', .085, .06, -4, hp=900)])
add('defused', -15, [bsb('3062', 0, .8, -2, hp=60, rate=1.1), glock(79, 1.2, -4, at=.08), glock(84, 1.2, -4, at=.18), glock(91, 1.4, -4, at=.28), brass(60, 1.2, -5, at=.08, fi=.03, fo=.7), brass(67, 1.1, -6, at=.18, fi=.03, fo=.7), vs('BDrumNewhit_v6_rr1_Sum', .5, 0)], 3)
add('blown', -6.5, [bsb('1807', 0, .2, 2, rate=.55, hp=28), bsb('1806', 0, .69, 2, rate=.6, hp=28), bsb('1808', 0, .32, 0, rate=.42, hp=28, at=.03), c('bang/x/cannon_02.ogg', 0, 1.8, 0, rate=.7, hp=35), c('bang/x/bang_09.ogg', 0, 1.1, -2, rate=.6, at=.02), bsb('1023', 0, 4, -2, at=.02, hp=30, fo=2.5), c('sfx2/x/sfx100v2_thunder_01.ogg', .75, 3, -9, at=.25, fi=.3, fo=1.8, hp=35), brk('rock_falling_03', 0, .85, -11, at=.55, pan=-.5), brk('rock_falling_01', 0, .92, -11, at=.95, pan=.5), brk('glass_breaking_06', 0, .9, -15, at=.35, pan=.3), mw('metal_falling_01', .1, 1.6, -17, at=.8, pan=-.3)], 9)
add('pick', -24, [bsb('1990', .35, .22, 0), mw('tools_01', .2, .3, -8, at=.05, hp=400), bsb('3527', 0, .07, -14, at=.12, rate=1.2, fo=.02)])
add('drop', -20, [c('sfx1/x/slam_04.ogg', .03, .27, 0, hp=70, snap=True), mw('metal_hit_05', 0, .25, -5, hp=200)])

# ---- rounds, shop, menu
add('barrier', -18, [vs('susCymb1-cresc-Short_v1', 1.0, 6, t=.35, rate=1.25, fi=.1, fo=.35, hp=300), mw('metal_sheet_03', 0, .5, -4, at=.35), vs('BDrumNewhit_v7_rr1_Sum', .6, 6, at=.42), brass(60, .8, -6, at=.4, fi=.02, fo=.5), brass(67, .8, -7, at=.4, fi=.02, fo=.5)], 3)
add('tick', -27, [vs('Claves1_Hit_v3_rr1_Sum', .09, 0, fo=.07), bsb('1993', .085, .05, -9, hp=1000)])
add('ui', -31, [c('sfx2/x/sfx100v2_switch_01.ogg', .01, .1, 0, hp=250)])
add('buy', -24, [bsb('1989', .30, .2, 0), c('hrel/a.wav', .64, .1, -5, at=.06), glock(91, .4, -13, at=.07)])
add('poor', -25, [note('Marimba_hit_Outrigger_C4_loud_01', 72, 60, .12, 0, fo=.07), note('Marimba_hit_Outrigger_C4_loud_01', 72, 55, .2, 0, at=.12, fo=.12), c('sfx2/x/sfx100v2_switch_02.ogg', .01, .1, -8)])
T = 'Timpani3_Hit_v4_rr1_Sum'
add('won', -14, [vs(T, 1.6, 2), vs(T, 1.8, 3, at=.42), vs('susCymb1-hit_f_rr1', 2.4, 0, at=.42, hp=400, fo=1.9)] + [f(m, 2.3, d, at=.42, fi=.02, fo=1.5) for f, m, d in ((bone, 50, -4), (bone, 57, -6), (brass, 62, -3), (brass, 66, -6), (brass, 69, -4), (brass, 74, -6), (cello, 50, -5))] + [brass(m, .32, d, at=.0, fi=.01, fo=.12) for m, d in ((57, -5), (62, -4), (69, -7))] + [brass(m, .2, d, at=.22, fi=.01, fo=.09) for m, d in ((57, -5), (62, -4), (69, -7))], 3)
add('lost', -16, [vs(T, 1.8, 1, rate=.84), vs(T, 2, 1, at=.55, rate=.75), vs('gongHit_f', 2.6, -6, at=.55, lp=1500, fo=2)] + [f(m, .62, d, fi=.03, fo=.2) for f, m, d in ((bone, 50, -5), (brass, 57, -6), (brass, 65, -7), (cello, 50, -5))] + [f(m, 2.3, d, at=.55, fi=.04, fo=1.7) for f, m, d in ((bone, 46, -5), (brass, 53, -6), (brass, 62, -8), (cello, 46, -4), (cello, 58, -7))], 3)
# a switch thrown in a big hall: used as the echo that every loud sound is sent through
add('echo', -20, [bsb('3062', .004, 1.5, 0, hp=180, lp=6000, fi=.002, fo=1.3)])

def cut(k):
    # snapped cuts are read a little long, then moved onto the first loud sample
    p = os.path.join(RAW, k['f']); n = k['n']; t = max(0, k['t']); af = [f'atrim=start={t}:duration={n + (.25 if k["snap"] else 0)}', 'asetpts=PTS-STARTPTS', 'aresample=48000']
    if k['rate'] != 1: af += [f'asetrate={round(SR * k["rate"])}', 'aresample=48000']
    if k['hp']: af.append(f'highpass=f={k["hp"]}')
    if k['lp']: af.append(f'lowpass=f={k["lp"]}')
    r = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', p, '-af', ','.join(af), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True); x = np.frombuffer(r.stdout, np.float32).reshape(-1, 2).astype(np.float64)
    if len(x) < 200: raise SystemExit(f'nothing cut from {k["f"]} at {k["t"]}: {r.stderr.decode()[-200:]}')
    if k['mono']: x = np.repeat(x.mean(1, keepdims=True), 2, 1)
    if k['snap']:
        a = np.abs(x).max(1); w = int(.45 * SR); q = int(a[:w].argmax()); lo = max(0, q - int(.012 * SR)); s = lo + int(np.argmax(a[lo:q + 1] > a[q] * .08)); x = x[max(0, s - 24):]
    x = x[:int(n / k['rate'] * SR)] / (np.abs(x).max() + 1e-9) * 10 ** (k['db'] / 20)   # every cut starts from the same peak, so gains compare
    i, o = max(2, int(k['fi'] * SR)), min(len(x) - 2, int(k['fo'] / k['rate'] * SR)); x[:i] *= np.linspace(0, 1, i)[:, None]; x[-o:] *= (np.cos(np.linspace(0, np.pi, o)) * .5 + .5)[:, None]
    if k['pan']: x = x * [min(1, 1 - k['pan']), min(1, 1 + k['pan'])]
    return int(k['at'] * SR), x
def loud(x):
    w = int(.05 * SR); e = np.concatenate([[0], np.cumsum((x ** 2).mean(1))]); w = min(w, len(x)); return 10 * np.log10(((e[w:] - e[:-w]) / w).max() + 1e-12)
def mix(item):
    name, (target, drive, cuts) = item; P = [cut(k) for k in cuts]; y = np.zeros((max(a + len(x) for a, x in P), 2))
    for a, x in P: y[a:a + len(x)] += x
    if drive: y = y / np.abs(y).max() * 10 ** (drive / 20); y = np.tanh(y)                 # rounds off the spike of the blast so the body comes up, like a finished game shot
    g = 10 ** ((target - loud(y)) / 20); pk = np.abs(y).max() * g; top = .97
    if pk > top:                                                                           # too peaky for its loudness: push it into a soft limiter until both fit
        for _ in range(30):
            z = np.tanh(y * g / top) * top; d = target - loud(z)
            if abs(d) < .1 or g > 60: break
            g *= 10 ** (d / 20)
        y = z
    else: y = y * g
    return name, y

if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex: done = list(ex.map(mix, S.items()))
    gap = int(.02 * SR); at = gap; parts = [np.zeros((gap, 2))]; index = {}
    for name, y in done: index[name] = [round(at / SR, 5), round(len(y) / SR, 4)]; parts += [y, np.zeros((gap, 2))]; at += len(y) + gap
    pack = np.concatenate(parts); os.makedirs(ROOT + '/public/sounds', exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-sample_fmt', 's16', '-compression_level', '12', ROOT + '/public/sounds/pack.flac'], input=pack.astype(np.float32).tobytes(), check=True)
    json.dump(index, open(ROOT + '/src/sound-pack.json', 'w'), separators=(',', ':'))
    print(f'{len(index)} sounds, {at / SR:.1f} s, {os.path.getsize(ROOT + "/public/sounds/pack.flac") / 1e6:.2f} MB, from {len({k["f"] for _, _, q in S.values() for k in q})} recordings')
    if '-v' in sys.argv:
        for name, y in done: print(f'{name:16} {len(y) / SR:5.2f}s loud {loud(y):6.1f} peak {20 * np.log10(np.abs(y).max()):5.1f}')
