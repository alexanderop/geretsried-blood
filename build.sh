#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ -x .cache/wasm-ld ]; then export BLOOD_WASM_LD="$PWD/.cache/wasm-ld"; fi
python3 names.py
cd engine
blood build isar --target wasm32-unknown-unknown --emit cdylib --release -o ../city.wasm
cd ..
node traffic/build.mjs
node bundle.mjs
