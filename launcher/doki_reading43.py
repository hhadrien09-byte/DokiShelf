"""Read local thumbnails and warm a bounded set of engine files. Never unpack game state."""
from pathlib import Path
import base64, itertools, struct, zipfile, zlib, os, time, threading
from doki_vault import regular

_WARM=threading.Lock()
_recent={}
def warm(s, mid):
    with s.lock:
        if not s.state.get('workspace31',{}).get('play40',{}).get('warm43') or s.panel_snapshot():
            return {'bytes':0}
        try:game=s.vault.saves(s,mid)
        except (ValueError,OSError):return {'bytes':0}
    total=0
    if not _WARM.acquire(False):return {'bytes':0}
    try:
        now=time.monotonic()
        if now-_recent.get(str(game),-600)<300:return {'bytes':0}
        _recent.clear()
        _recent[str(game)]=now
        for parent,names in ((game.parent/'renpy',('main.py','bootstrap.py','__init__.py')),
                             (game/'cache',('bytecode.rpyb','bytecode-39.rpyb','screens.rpyb','analysis.rpyb')),
                             (game,('scripts.rpa','screens.rpyc','script.rpyc'))):
            if total>=12*1024**2:break
            try:
                regular(parent)
                for name in names:
                    try:
                        f=regular(parent/name)
                        if not f.is_file() or f.stat().st_nlink!=1:continue
                        with f.open('rb') as stream:
                            for _ in range(24):
                                if total>=12*1024**2:break
                                data=stream.read(256*1024)
                                if not data:break
                                total+=len(data)
                    except (ValueError,OSError):continue
            except (ValueError,OSError):continue
        return {'bytes':total}
    finally:_WARM.release()

def preview(file):
    if file.stat().st_size>32*1024**2:return ''
    with zipfile.ZipFile(file) as z:
        image=z.getinfo('screenshot.png')
        if image.file_size>640*1024 or image.flag_bits&1 or image.compress_type not in (0,8):return ''
        with z.open(image) as f:raw=f.read(640*1024+1)
        if (len(raw)>=24 and raw[:8]==b'\x89PNG\r\n\x1a\n' and raw[12:16]==b'IHDR'
                and all(0<n<=2048 for n in struct.unpack('>II',raw[16:24]))):
            return 'data:image/png;base64,'+base64.b64encode(raw).decode('ascii')
    return ''

def scenes(s,mid):
    candidates=[]
    with s.lock:
        try:
            game=s.vault.saves(s,mid)
            folder=regular(game/'saves')
            for item in itertools.islice(folder.iterdir(),2000):
                if item.suffix.lower()!='.save':continue
                try:
                    if regular(item).is_file() and item.stat().st_nlink==1:
                        candidates.append((item.stat().st_mtime_ns,item))
                except (ValueError,OSError):continue
        except (OSError,ValueError):return {'items':[]}
    items=[]
    for stamp,file in sorted(candidates,reverse=True)[:6]:
        rec={'name':file.name[:160],'time':stamp//10**9}
        try:
            if regular(folder)==folder and regular(file).stat().st_mtime_ns==stamp:
                rec['image']=preview(file)
        except (OSError,ValueError,RuntimeError,zipfile.BadZipFile,KeyError,zlib.error):pass
        items.append(rec)
    return {'items':items}

