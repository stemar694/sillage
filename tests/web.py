"""Bundle the upstream test fixture using the same JS target as the installer."""
from pathlib import Path
import os, subprocess
source = Path("build/sdk/tests/install_test.mjs").read_text()
mock = source[source.index("const HS ="):source.index("const image = Uint8Array.from")]
mock += source[source.index("class FakeDock"):source.index("\n}\n",source.index("class FakeDock"))+3]
Path("build/fake.js").write_text("""
import {frame,parse,crc32,CMD} from "./sdk/docs/dock.js";
import {pack7,unpack7} from "./sdk/docs/install/fm1ota.js";
import {logicalImage} from "./sdk/docs/install/fm1install.js";
const eq=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i]);
""" + mock + "\nmodule.exports={FakeFM1,FakeDock,logicalImage};")
subprocess.run([os.environ.get("ESBUILD","esbuild"),
    "build/fake.js","--bundle","--platform=node","--target=es2019",
    '--define:import.meta.url="file:///install/index.html"', "--outfile=build/mock.cjs"],check=True)
subprocess.run(["node","tests/web.js"],check=True,timeout=120)
