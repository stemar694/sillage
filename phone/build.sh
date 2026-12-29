#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p docs/play
"${ZIG:-zig}" cc -target wasm32-freestanding -std=c99 -O3 -nostdlib -fno-builtin -Iphone/inc -Ibuild/sdk/firmware/dock \
  -Wl,--no-entry -s \
  phone/host.c src/SILLAGE/scent.c -o docs/play/sillage.wasm
