from pathlib import Path
import sys,hashlib,zipfile,json,os
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import updater as u
web=root/'docs'
feed=web/'updates'
downloads=web/'downloads'
meta=json.loads((feed/'release.json').read_bytes())
assert u.EDITION=='public' and meta['version']==u.VERSION
u.verify_release(meta)
raw=(feed/(meta['sha256']+'.zip')).read_bytes()
assert u.sha(raw)==meta['sha256']
data=u.validate_archive(raw)
assert data['version']==u.VERSION
with zipfile.ZipFile(next(downloads.glob('*Portable.zip'))) as portable:
 assert portable.testzip() is None
 for name,blob in data['entries'].items():
    assert (root/name).read_bytes()==blob==portable.read('DokiShelf/'+name),name
 assert not any('/bibliotheque/' in name.lower() or name.endswith(('.pfx','.key','.env')) for name in portable.namelist())
 for name in ['runtime/LICENSE.txt','desktop/LICENSE.txt','desktop/NOTICE.txt']:
    assert portable.read('DokiShelf/'+name)
rows=json.loads(data['entries']['catalog.json'])
assert len(rows)==926
assert not any(m.get('sheet_image') or m.get('art_url') or m.get('sheet_info',{}).get('description') or m.get('sheet_info',{}).get('notes') for m in rows)
assert not json.loads(data['entries']['web/catalog-art.json'])
assert (web/'icons.js').read_text('utf8').strip()=='const ICONS={};'
lines=(downloads/'SHA256SUMS.txt').read_text('ascii').splitlines()
assert len(lines)==2
for line in lines:
 digest,name=line.split()
 assert u.VERSION in name and name in (web/'index.html').read_text('utf8')
 assert digest==u.sha((downloads/name).read_bytes())
print('PASS public update signature, hashes, portable files, notices and catalog')

