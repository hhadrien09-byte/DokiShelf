# -*- coding: utf-8 -*-
from __future__ import unicode_literals
import io, os, sys, json, shutil, tempfile, zipfile, stat, time, unicodedata, re
from os.path import join, exists, basename, dirname
try:
    text = unicode
except NameError:
    text = str

base_files = ['game/'+i+'.rpa' for i in ('images','fonts','audio')]
blocked = ('.exe','.dll','.pyd','.so','.sh','.save','.dylib','.bat','.cmd','.lnk','.log','.app','.ipa')
def scan(z,kind):
    entries=[]
    roots=set()
    total=0
    if len(z.infolist())>25000:
        raise ValueError('Trop de fichiers.')
    for e in z.infolist():
        n=e.orig_filename
        if not isinstance(n,text):
            n=n.decode('utf8' if e.flag_bits&0x800 else 'cp437')
        if n.startswith('__MACOSX/') or n.endswith('/'): continue
        n=unicodedata.normalize('NFC',n)
        if ('\\' in n or ':' in n or any(v in ('','.','..') for v in n.split('/'))
            or any(ord(v)<32 for v in n) or stat.S_ISLNK(e.external_attr>>16) or e.flag_bits&1):
            raise ValueError('ZIP non compatible ou chemin invalide.')
        total+=e.file_size
        if total>2500*1024**2 or e.file_size>1300*1024**2:
            raise ValueError('Archive trop volumineuse.')
        if kind=='mod' and re.search(r'(^|/)lib/(py3|python3)',n.lower()):
            raise ValueError('Ce mod requiert Ren’Py 8.')
        m=re.match(r'^(.*?)(?:^|/)game/(.+)$',n,re.I)
        if m and m.group(2).lower().endswith(('.rpa','.rpy','.rpyc')):
            roots.add(n[:-len(m.group(2))])
        entries.append((n,e))
    if len(roots)>1: raise ValueError('Plusieurs jeux dans ce ZIP.')
    scripts=[n for n,e in entries if n.lower().endswith(('.rpa','.rpy','.rpyc'))]
    if not scripts: raise ValueError('Aucun script Ren’Py trouvé.')
    root=next(iter(roots)) if roots else min([n[:n.rfind('/')+1] for n in scripts],key=len)
    selected={}
    for n,e in entries:
        if re.search(r'(^|/)characters/[^/]+\.chr$',n,re.I):
            path='characters/'+basename(n).lower()
        elif n.startswith(root):
            path='game/'+n[len(root):]
        else: continue
        key=path.lower()
        if kind=='base' and key not in base_files and not key.startswith('characters/'): continue
        if key.startswith(('game/cache/','game/saves/','game/lib/','game/renpy/')) or key.endswith(blocked) or basename(key) in ('persistent','firstrun','traceback.txt'): continue
        if key in selected: raise ValueError('Deux fichiers portent le même nom.')
        selected[key]=(key if kind=='base' else path,e)
    if kind=='base' and not all(s in selected for s in base_files):
        raise ValueError('Sélectionne le ZIP PC original de DDLC.')
    if kind=='mod' and not any(k.endswith(('.rpy','.rpyc')) or (k.endswith('.rpa') and k not in base_files) for k in selected):
        raise ValueError('ZIP du mod attendu.')
    return selected

def write(path,obj):
    with io.open(path,'w',encoding='utf8') as f: f.write(text(json.dumps(obj,ensure_ascii=True)))
def read(path):
    with io.open(path,encoding='utf8') as f: return json.load(f)
def mkdir(path):
    if not exists(path): os.makedirs(path)
def install(folder,path,kind,tick=lambda:None):
    if kind not in ('base','mod'): raise ValueError('Type inconnu.')
    base=join(folder,'base')
    if kind=='mod' and not exists(base): raise ValueError('Importe DDLC en premier.')
    stage=tempfile.mkdtemp(dir=folder)
    try:
        with zipfile.ZipFile(path) as z:
            files=scan(z,kind)
            for name,e in files.values():
                out=join(stage,name)
                mkdir(dirname(out))
                src=z.open(e)
                try:
                    with open(out,'wb') as dst:
                        size=0
                        while True:
                            chunk=src.read(1024*1024)
                            if not chunk: break
                            size+=len(chunk)
                            if size>e.file_size: raise ValueError('Taille incorrecte.')
                            dst.write(chunk)
                            tick()
                        if size!=e.file_size: raise ValueError('Fichier tronqué.')
                finally: src.close()
        if kind=='base':
            os.rename(stage,base)
            return
        for d,_,names in os.walk(base):
            for name in names:
                src=join(d,name)
                rel=os.path.relpath(src,base)
                if rel.lower() in files: continue
                out=join(stage,rel)
                mkdir(dirname(out))
                # Never share writable inodes with other games.
                with open(src,'rb') as origin,open(out,'wb') as dest:
                    while True:
                        buf=origin.read(1024*1024)
                        if not buf: break
                        dest.write(buf)
                        tick()
        identity='m'+os.urandom(10).hex() if sys.version_info[0]>=3 else 'm'+os.urandom(10).encode('hex').decode('ascii')
        write(join(stage,'title.json'),dict(name=basename(path)[:-4],id=identity))
        os.rename(stage,join(folder,identity))
    finally:
        if exists(stage): shutil.rmtree(stage)

def choose():
    from pyobjus import autoclass
    ui=autoclass('DSShelf')
    lib=join(os.path.expanduser('~'),'Library')
    folder=join(lib,'Application Support','DokiShelf')
    mkdir(folder)
    message='Importe le ZIP PC de DDLC, puis celui de ton mod.'
    last=[0]
    def pump():
        now=time.time()
        if now-last[0]>.065:
            ui.tick()
            last[0]=now
    while True:
        items=[read(join(folder,d,'title.json')) for d in os.listdir(folder) if re.match('^m[0-9a-f]{20}$',d) and exists(join(folder,d,'title.json'))]
        items.sort(key=lambda i:i['name'].lower())
        write(join(lib,'shelf.json'),dict(items=items,base=exists(join(folder,'base')),message=message))
        ui.nextAction()
        action=read(join(lib,'action.json'))
        os.remove(join(lib,'action.json'))
        if action.get('play') in [i['id'] for i in items] and re.match('^m[0-9a-f]{20}$',action['play']):
            ui.finish()
            return join(folder,action['play'])
        try:
            install(folder,action['path'],action['import'],pump)
            message='Import terminé.'
        except Exception as e:
            message='Import impossible · '+text(e)[:150]

