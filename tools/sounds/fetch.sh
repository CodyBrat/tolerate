#!/bin/zsh
# Downloads the raw recordings that build.py cuts the game's sounds from (about 230 MB). usage: fetch.sh [folder]
set -u; D=${1:-$HOME/Library/Caches/tolerate-sounds}; O=https://opengameart.org/sites/default/files; S=https://bigsoundbank.com/UPLOAD/flac; V=https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master
get() { mkdir -p $D/${1:h}; [ -s $D/$1 ] || { curl -sfL -C - --retry 3 --max-time 1200 -A Mozilla/5.0 $2 -o $D/$1.part && mv $D/$1.part $D/$1 || echo "missing: $1"; } }
pack() { [ -d $D/$1/x ] && return; get $1/pack $2 && mkdir -p $D/$1/x && bsdtar -xf $D/$1/pack -C $D/$1/x; }
pack lib "$O/Prepared%20SFX%20Library.7z" & pack fant $O/Fantozzi-footsteps.7z & pack shells $O/shotgunsounds.zip & pack mw $O/100-CC0-wood-metal-SFX.zip & pack sfx1 $O/100-CC0-SFX_0.zip & pack sfx2 $O/sfx_100_v2.zip &
pack bang $O/25-CC0-bang-sfx.zip & pack brk $O/sfx_breaking_and_falling.zip & pack punch $O/independent_nu_ljudbank-hits_and_punches.7z & pack qub $O/qubodupImpact.7z & wait
for p in arrel:assaultriflereload1_0 prel:gunreload1 hrel:reload scock:shotguncock_0 clip2:clipload2; do get ${p%%:*}/a.wav $O/${p#*:}.wav & done; wait
for i in 0127 0606 1023 1319 1355 1356 1417 1572 1795 1797 1800 1806 1807 1808 1986 1989 1990 1992 1993 1994 1995 2544 2574 2575 2576 2577 2853 2854 3062 3527; do get bsb/$i.flac $S/$i.flac & done; wait
P=$V/Percussion; for f in Glock/glock_medium_{C5,C6,C7,G4,G5} TB_hit_{C4,C5,F5,G4}_v4_rr1 TB_hit_F5_v3_rr1 Marimba/Marimba_hit_Outrigger_C4_loud_01 Anvil_Hit1_v3_Sum BrakeDrum1_Hammer_v3_Sum BDrumNewhit_v{6,7}_rr1_Sum Claves1_Hit_v3_rr1_Sum gongHit_f susCymb1-cresc-Short_v1 susCymb1-hit_f_rr1 Timpani/Timpani{3,5}_Hit_v{3,4}_rr1_Sum Triangle6-Hit_v2_rr1_Sum; do [[ $f == *F5_v4* || $f == *Timpani5*v4* ]] || get vsco/${f:t}.wav $P/$f.wav & done; wait
for f in "Brass/F%20Horn/sus/MOHorn_sus_"{A2,C3,F2,D2}_v3_1 "Brass/Trumpet/sus/Sum_SHTrumpet_sus_"{C3,G3,D4,C5}_v3_rr1 "Brass/Tenor%20Trombone/sus/tenortbn_sus_"{F2,C3,F3}_v3_1 "Strings/Cello%20Section/susvib/susvib_"{A2,C3,D2}_v3_1; do get vsco/${f:t}.wav $V/$f.wav & done; wait; echo "recordings are in $D"
