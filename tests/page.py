import base64, hashlib, json, re
from pathlib import Path
assert list(Path("docs").iterdir()) == [Path("docs/index.html")]
page = Path('docs/index.html').read_text()
releases = json.loads(Path('installer/release.json').read_text())
packages=re.findall('octet-stream">([^<]+)',page)
assert len(packages)==len(releases)==1
for i,(release,data) in enumerate(zip(releases,packages)):
    assert f'<option value="{i}">{release["version"]} · ' in page
    assert release['product']=='FM-1_996'
    assert release['version'] in page
    assert release['file']=='SILLAGE-'+release['version']+'.fwsc'
    blob = base64.b64decode(data,validate=True)
    assert hashlib.sha256(blob).hexdigest()==release['sha256']
    print('Verified',release['file'],len(blob),'bytes')
assert 'data:audio/wav;base64,UklG' in page
assert 'navigator.requestMIDIAccess' in page
assert not re.search('(/home/|@FIRMWARE@|@JS@|@ART@)',page)
