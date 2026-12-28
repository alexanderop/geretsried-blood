#!/bin/sh
# sh build.sh engine stops after the engine. tools/add.py needs it before the rest can be made.
set -eu
cd "$(dirname "$0")"
# The first linker that starts. One in .cache may have lost its libraries in an update.
if [ -z "${BLOOD_WASM_LD:-}" ]; then
  for linker in "$PWD/.cache/wasm-ld" "$(command -v wasm-ld || true)"; do
    if [ -x "$linker" ] && ("$linker" --version; exit) >/dev/null 2>&1; then export BLOOD_WASM_LD="$linker"; break; fi
  done
fi
python3 names.py
cd engine
blood build isar --target wasm32-unknown-unknown --emit cdylib --release -o ../city.wasm
cd ..
if [ "${1:-}" = engine ]; then exit; fi
node tools/far.mjs
node traffic/build.mjs
node bundle.mjs
