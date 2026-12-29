#!/bin/sh
set -eu
cd "$(dirname "$0")"
export JIELI_TOOLCHAIN="${JIELI_TOOLCHAIN:-$PWD/build/jieli}"
export AC79_SDK="${AC79_SDK:-$PWD/build/ac79}"
sdk="${FM1_DOCK:-$PWD/build/sdk}"
export PYTHONPATH="$sdk/tools"
python3 - <<'PY'
import hashlib
import build, fm1pkg_make
for name, expected in build.SDK_SHA256.items():
    if hashlib.sha256(fm1pkg_make.sdk_file(name)).hexdigest() != expected:
        raise SystemExit("Unexpected AC79 SDK file: " + name)
PY
mkdir -p build
sdk=$(python3 src/loader/prepare.py "$sdk")
python3 "$sdk/tools/build.py" --board fm1 --modules "$PWD/src/SILLAGE" \
    --name SILLAGE --app-name SILLAGE --identity FM-1_996 --release 0.1.0
file=SILLAGE-0.1.0.fwsc
python3 - "$sdk/build/$file" <<'PY'
import sys
import fm1_install as installer
product, image = installer.load_package(sys.argv[1], False)
if product != "FM-1_996" or installer.package_board(image) != "fm1":
    raise SystemExit("Unexpected firmware identity or board")
print("Installer package checks passed for", product)
PY
cp "$sdk/build/$file" build/
(cd build && sha256sum "$file" > "$file.sha256")
