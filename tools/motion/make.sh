#!/bin/sh
# Rebuilds public/figures/moves.bin with NVIDIA's MotionBricks. Takes under a minute on an M5, no NVIDIA card needed.
#   git clone https://github.com/NVlabs/motionbricks && cd motionbricks && git lfs pull     (758 MB model and the clips)
#   python3 -m venv venv && venv/bin/pip install numpy onnxruntime
#   PYTHON=venv/bin/python sh tools/motion/make.sh path/to/motionbricks [path/to/mmm_v6_soma_fp32.onnx]
set -e; cd "$(dirname "$0")/../.."; R=$1; O=${2:-$R/motionbricks/assets/onnx/soma/mmm_v6_soma_fp32.onnx}; P=${PYTHON:-python3}; T=$(mktemp -d); export PYTHONDONTWRITEBYTECODE=1
s() { $P tools/motion/sessions.py "$R" "$O" "$T/$1.npz" $2 $3 $4 $1; }
s still 3 12 16; s mix 3 42 11; s dash 24 4.2 14; s flips 8 9 15; s fast 1 20 13
mkdir -p public/figures; $P tools/motion/bake.py "$R" "${OUT:-public/figures/moves.bin}" "$T"/still.npz "$T"/mix.npz "$T"/dash.npz "$T"/flips.npz "$T"/fast.npz
