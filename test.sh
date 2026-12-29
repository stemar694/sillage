#!/bin/sh
set -eu
mkdir -p build
cc -std=c99 -O2 -Ibuild/sdk/firmware/dock tests/smoke.c src/SILLAGE/scent.c -lm -o build/smoke
build/smoke
cc -std=c99 -Isrc/SILLAGE tests/loading.c -o build/loading
build/loading
