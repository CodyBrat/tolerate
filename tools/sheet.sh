#!/bin/sh
# contact sheet: tools/sheet.sh out.jpg a.jpg b.jpg ... (2 across)
o=$1; shift; n=$#; in=""; f=""; l=""; i=0
for x in "$@"; do in="$in -i $x"; f="$f[$i]scale=960:540[v$i];"; l="$l$((i%2*960))_$((i/2*540))|"; i=$((i+1)); done
s=""; i=0; while [ $i -lt $n ]; do s="$s[v$i]"; i=$((i+1)); done
ffmpeg -y -loglevel error $in -filter_complex "$f${s}xstack=inputs=$n:layout=${l%|}" $o
