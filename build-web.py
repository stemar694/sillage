"""Produce a self-contained offline installer with the SDK's Web MIDI updater."""
from pathlib import Path
import io, wave
import json, re, base64, hashlib, html, os, subprocess, sys
root = Path(__file__).resolve().parent
os.chdir(root)
build = root / 'build'
sdk = build / 'sdk'
sys.path.insert(0,str(sdk / 'tools'))
import fm1_install

releases = json.loads(Path("installer/release.json").read_text())
tags, options = [], []
# Recover older releases by digest from the last published installer.
site_html = root / 'docs/index.html'
archive = {}
if site_html.exists():
    for encoded in re.findall('octet-stream">([^<]+)',site_html.read_text()):
        payload = base64.b64decode(encoded, validate=True)
        archive[hashlib.sha256(payload).hexdigest()] = payload
for i, release in enumerate(releases):
    fw = build / release["file"]
    if i and not fw.exists() and release["sha256"] in archive:
        fw.write_bytes(archive[release["sha256"]])
    product, image = fm1_install.load_package(fw,False)
    raw = fw.read_bytes()
    if (product != release['product'] or fm1_install.package_board(image) != 'fm1'
            or hashlib.sha256(raw).hexdigest() != release['sha256']):
        raise SystemExit('Firmware verification failed for ' + fw.name)
    name = 'firmware' if not i else f'firmware-{i}'
    data = base64.b64encode(raw).decode()
    tags.append(f'<script id="{name}" type="application/octet-stream">{data}</script>')
    title = html.escape(release['version'] + ' · ' + release['label'])
    options.append(f'<option value="{i}">{title}</option>')
tool = os.getenv('ESBUILD', 'esbuild')
js = subprocess.check_output([tool,'web/install.js','--bundle','--preserve-symlinks','--target=es2019',
    '--legal-comments=inline','--define:import.meta.url="file:///install/index.html"'],text=True)
page = Path('web/install.html').read_text().replace('@OPTIONS@',''.join(options))
page = page.replace('@LICENSE@',html.escape((sdk/'LICENSE').read_text()))
page = page.replace('@FIRMWARE@','\n'.join(tags))
page = page.replace('@JS@',js)
subprocess.check_call(['cc','-std=c99','-O2','tests/preview.c','src/SILLAGE/scent.c','-lm','-o','build/preview'])
art = subprocess.check_output(['build/preview']).decode()
audio = io.BytesIO()
with wave.open(audio,'wb') as wav:
    wav.setparams((1,2,44100,0,'NONE','uncompressed'))
    for i in range(4):
        wav.writeframes((build/(str(i)+'.raw')).read_bytes())
page=page.replace('@ART@',art).replace('@AUDIO@',base64.b64encode(audio.getvalue()).decode())
site = root / 'docs'
site.mkdir(exist_ok=True)
(site/'index.html').write_bytes(page.encode())
