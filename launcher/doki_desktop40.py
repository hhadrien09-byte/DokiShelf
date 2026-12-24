"""Opt-in Windows integration. All launch paths are fixed and profile scoped."""
import ctypes,os,re,stat,subprocess,sys
from pathlib import Path
SHOT=re.compile(r'DokiShelf-\d{8}-\d{6}-[a-fA-F0-9]{32}\.png')
def special(key):
    buf=ctypes.create_unicode_buffer(260)
    if os.name!="nt" or ctypes.windll.shell32.SHGetFolderPathW(None,key,None,0,buf)!=0 or not buf.value:
        raise ValueError("Dossier Windows inaccessible / Folder unavailable")
    return Path(buf.value)

def plain(p,directory=False):
    st=p.lstat()
    if getattr(st,'st_file_attributes',0)&1024 or not (stat.S_ISDIR if directory else stat.S_ISREG)(st.st_mode):
        raise ValueError("Chemin redirigé / Redirected path")
    return st

def gallery():
    return special(39)/"DokiShelf"

def shot(name):
    if not isinstance(name,str) or not SHOT.fullmatch(name):raise ValueError("Capture invalide / Invalid screenshot")
    root=gallery()
    plain(root,True)
    p=root/name
    if plain(p).st_size>48*1024**2:raise ValueError("Capture trop grande / Screenshot too large")
    data=p.read_bytes()
    if not data.startswith(b'\x89PNG\r\n\x1a\n'):raise ValueError('PNG invalide / Invalid PNG')
    return data

def launcher(s):
    root=Path(__file__).resolve().parent
    exe=Path(sys.executable).with_name("pythonw.exe")
    if not exe.is_file() or not (root/"desktop"/"DokiWindow.exe").is_file():raise ValueError("Version de bureau requise / Desktop build required")
    return exe,root,['-B',str(root/'app.py'),'--data',str(s.vault.home)]

def startup(s,change=None):
    import winreg
    exe,root,args=launcher(s)
    cmd=subprocess.list2cmdline([str(exe),*args,'--silent'])
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER,r'Software\Microsoft\Windows\CurrentVersion\Run',0,winreg.KEY_READ|(winreg.KEY_SET_VALUE if change is not None else 0)) as key:
        name="DokiShelf"
        try:current=winreg.QueryValueEx(key,name)[0]
        except FileNotFoundError:current=None
        if change is not None:
            if current not in (None,cmd):raise ValueError("Autre installation déjà configurée / Another installation is registered")
            if change is True:
                if len(cmd)>260:raise ValueError("Chemin trop long / Path too long")
                winreg.SetValueEx(key,name,0,winreg.REG_SZ,cmd)
            elif current==cmd:winreg.DeleteValue(key,name)
            return startup(s)
        return current==cmd

def shortcut(s,key):
    with s.lock:
        m=s.record(key)
        name=re.sub(r'[^\w .()\-]+','_',str(m['title']))[:72].strip('. ') or 'Mod'
    exe,root,args=launcher(s)
    dest=special(16)/('DokiShelf - '+name+' '+key[:6]+'.lnk')
    if os.path.lexists(dest):raise ValueError('Raccourci déjà présent / Shortcut already exists')
    shell=special(37)/'WindowsPowerShell'/'v1.0'/'powershell.exe'
    env=dict(os.environ,DKS_EXE=str(exe),DKS_ARGS=subprocess.list2cmdline([*args,'--mod',key]),DKS_FOLDER=str(root),DKS_ICON=str(root/'desktop'/'DokiWindow.exe'),DKS_DEST=str(dest))
    code="""$ErrorActionPreference='Stop'
$link=(New-Object -ComObject WScript.Shell).CreateShortcut($env:DKS_DEST)
$link.TargetPath=$env:DKS_EXE
$link.Arguments=$env:DKS_ARGS
$link.WorkingDirectory=$env:DKS_FOLDER
$link.IconLocation=$env:DKS_ICON+',0'
$link.Save()"""
    result=subprocess.run([str(shell),'-NonInteractive','-NoProfile','-Command',code],env=env,cwd=shell.parent,creationflags=0x08000000,timeout=18,capture_output=True)
    if result.returncode or not dest.is_file():raise ValueError("Création impossible / Shortcut unavailable")
    return {'ok':True}

def photo_action(s,d):
    mid=d.get('mid')
    name=d.get('name')
    op=d['action']
    if not isinstance(mid,str) or not isinstance(name,str):
        raise ValueError('Invalid screenshot')
    with s.lock:
        if mid:
            if not re.fullmatch(r'[a-f0-9]{32}\.png',name):raise ValueError('Invalid screenshot')
            s.record(mid)
            base=s.moddir(mid)
            plain(base.parent,True)
            plain(base,True)
            root=base/'screenshots'
        else:
            if not SHOT.fullmatch(name):raise ValueError('Invalid screenshot')
            root=gallery()
        plain(root,True)
        trash=root/'.trash455'
        if op=='trash-photo':trash.mkdir(exist_ok=True)
        if os.path.lexists(trash):plain(trash,True)
        folder=trash if op in ('restore-photo','purge-photo','trash-image') or (op=='photo-folder' and d.get('trash') is True) else root
        plain(folder,True)
        p=folder/name
        st=plain(p)
        if st.st_nlink!=1 or st.st_size>48*1024**2 or d.get('revision')!=photo_revision(st):
            raise ValueError('Capture modifiée, actualise la galerie / Screenshot changed, refresh the gallery')
        with p.open('rb') as f:
            if f.read(8)!=b'\x89PNG\r\n\x1a\n':raise ValueError('Invalid PNG')
            if op=='trash-image':
                f.seek(0)
                return f.read()
        if op=='photo-folder':
            os.startfile(str(folder))
            return {'ok':True}
        if op in ('trash-photo','purge-photo') and d.get('confirmed') is not True:
            raise ValueError('Confirmation required')
        if op=='purge-photo':
            p.unlink()
        elif op in ('trash-photo','restore-photo'):
            target=(root if folder==trash else trash)/name
            if os.path.lexists(target):raise ValueError('Fichier déjà présent / File already exists')
            p.rename(target)
        else:raise ValueError('Invalid action')
        return {'ok':True}

def photo_revision(st):
    return f"{st.st_ino}-{st.st_size}-{st.st_mtime_ns}"


def shutter_wave():
    """Short, original two-stage mechanical shutter, mono 16-bit PCM."""
    import io,math,random,struct,wave
    rate=24000
    rng=random.Random(457)
    out=io.BytesIO()
    frames=bytearray()
    last=0
    for i in range(int(.195*rate)):
        t=i/rate
        noise=rng.uniform(-1,1)
        high=noise-last
        last=noise
        v=0
        for start,level,freq,decay in ((0,.7,1620,.013),(.017,.32,850,.019),(.082,1,1120,.021),(.094,.55,520,.026)):
            dt=t-start
            if dt>=0:
                v+=level*min(1,dt*2400)*math.exp(-dt/decay)*(.42*high+.32*math.sin(math.tau*freq*dt)+.24*math.sin(math.tau*freq*.43*dt))
        frames.extend(struct.pack('<h',int(8300*v)))
    with wave.open(out,'wb') as audio:
        audio.setparams((1,2,rate,0,'NONE','not compressed'))
        audio.writeframes(frames)
    return out.getvalue()


def shutter(name):
    if not isinstance(name,str) or not SHOT.fullmatch(name):raise ValueError("Invalid screenshot")
    root=gallery()
    plain(root,True)
    p=root/name
    plain(p)
    with p.open('rb') as f:
        if f.read(8)!=b'\x89PNG\r\n\x1a\n':raise ValueError("Invalid PNG")
    import winsound
    winsound.PlaySound(shutter_wave(),winsound.SND_MEMORY|winsound.SND_NODEFAULT)
    return {'ok':True}


def action(s,d):
    op=d.get("action")
    if op=='shutter':
        if s.state.get('workspace31',{}).get('shotSound457') is False:return {'ok':False}
        return shutter(d.get('name'))
    if op in ('photo-folder','trash-photo','restore-photo','purge-photo'):return photo_action(s,d)
    if op=='photos':
        with s.lock:
            folders=[(m['id'],s.moddir(m['id'])) for m in s.state['mods']]
        rows=[]
        missing=0
        for mid,base in [('',gallery()),*folders]:
            folder=base/'screenshots' if mid else base
            try:
                if not folder.exists():continue
                plain(base,True)
                plain(folder,True)
                if d.get('trash') is True:
                    folder=folder/'.trash455'
                    if not folder.exists():continue
                    plain(folder,True)
                for p in folder.iterdir():
                    if not (re.fullmatch(r'[a-f0-9]{32}\.png',p.name) if mid else SHOT.fullmatch(p.name)):continue
                    try:
                        st=plain(p)
                        if st.st_size>48*1024**2:raise ValueError()
                        rows.append(dict(mid=mid,name=p.name,time=int(st.st_mtime*1000),revision=photo_revision(st)))
                    except (OSError,ValueError):missing+=1
            except (OSError,ValueError):missing+=1
        return {'photos':sorted(rows,key=lambda x:x['time'],reverse=True),'missing':missing}
    if op=='gallery':
        root=gallery()
        if not root.exists():return {'names':[]}
        plain(root,True)
        names=sorted((p.name for p in root.iterdir() if SHOT.fullmatch(p.name)),reverse=True)
        return {'names':names[:2000]}
    if op=='startup':
        change=d.get('enabled')
        if change is not None and type(change)!=bool:raise ValueError('Invalid setting')
        return {'enabled':startup(s,change)}
    if op=='shortcut':return shortcut(s,d.get('id'))
    raise ValueError("Action invalide / Invalid action")

