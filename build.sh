#!/bin/sh
# sh build.sh engine stops after the engine. tools/add.py needs it before the rest can be made.
set -eu
cd "$(dirname "$0")"
if [ -z "${BLOOD_WASM_LD:-}" ] && [ -x .cache/wasm-ld ]; then export BLOOD_WASM_LD="$PWD/.cache/wasm-ld"; fi
python3 names.py
cd engine
blood build isar --target wasm32-unknown-unknown --emit cdylib --release -o ../city.wasm
cd ..
if [ "${1:-}" = engine ]; then exit; fi
node tools/far.mjs
node traffic/build.mjs
node bundle.mjs
