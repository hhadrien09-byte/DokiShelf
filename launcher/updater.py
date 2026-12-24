"""Signed DokiShelf release checks and transactional installation. Never installs files into the library."""
import hashlib
import io
import json
import os
import re
import shutil
import stat
from contextlib import contextmanager
import threading
import time
import uuid
import zipfile
from pathlib import Path, PurePosixPath

VERSION="4.6.0-beta.14"
MAX_PACKAGE=64*1024**2
MAX_EXPANDED=80*1024**2
MANIFEST="update.json"
REQUIRED={'web/rank463.js','web/rank463.css','web/auto452.js','web/auto452.css','web/photos452.js','web/photos452.css','web/library45.js','web/library45.css','web/detail45.js','web/detail45.css','web/design45.js','web/design45.css','web/desk44.js','web/desk44.css','doki_storage44.py','web/reading43.js','web/reading43.css','doki_health43.py','doki_reading43.py','web/stage42.js','web/stage42.css','doki_runtime42.py','web/folio41.js','web/folio41.css','web/match41.js','web/match41.css','web/shelves40.js','web/safety40.js','web/play40.js','web/shelves40.css','web/play40.css','doki_desktop40.py','doki_safety40.py','web/desktop36.js','web/queue35.js','web/queue35.css','web/reading34.css',"doki_renpy.py",'web/collections319.js','web/collections319.css','web/timeline319.js','web/timeline319.css','web/quick319.js','web/quick319.css','web/agenda318.js','web/agenda318.css','web/compare318.js','web/compare318.css','web/inbox318.js','web/inbox318.css',"doki_panel.py","doki_workspace.py","doki_care.py","web/atlas.js","web/atlas.css","web/look.js","web/look.css","web/memories.js","web/memories.css","web/care.js","web/care.css","web/circle.js","web/circle.css","web/edition.css","web/en.js","doki_sheet_sync.py","doki_journal.py","web/club.png","web/edition.js","doki_vault.py","web/vault.js","web/logo.svg","doki_v26.py","doki_v22.py","doki_extras.py","app.py","enhanced.py","discovery.py","updater.py","catalog.json","web/index.html","web/style.css","web/app.js","web/catalog-art.json","Lancer DokiShelf.cmd","LISEZ-MOI.txt"}
FORMAT="DokiShelf update 1"

def version_tuple(s):
    match=re.fullmatch(r"([0-9]{1,4})\.([0-9]{1,4})(?:\.([0-9]{1,4}))?(?:-(alpha|beta|rc)\.([0-9]{1,5}))?",s) if isinstance(s,str) else None
    if not match:raise ValueError("Version de mise à jour invalide.")
    return (*[int(match[i] or 0) for i in (1,2,3)],("alpha","beta","rc",None).index(match[4]),int(match[5] or 0))

def permitted(name):
    if name in REQUIRED or name==MANIFEST:return True
    # Future launcher modules/assets may use dedicated namespaces; never a
    # mod/data folder or an arbitrary executable.
    return bool(re.fullmatch(r"(?:modules/[a-zA-Z0-9_-]+\.py|web/[a-zA-Z0-9_-]+\.(?:js|css|html|json|png|jpg|webp|svg|woff2|txt|ico)|doki_[a-zA-Z0-9_-]+\.py)",name))

def sha(data):return hashlib.sha256(data).hexdigest()

def validate_archive(blob,current=VERSION):
    if len(blob)>MAX_PACKAGE:raise ValueError("ZIP de mise à jour trop volumineux.")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        infos=z.infolist()
        if len(infos)>200 or sum(i.file_size for i in infos)>MAX_EXPANDED:raise ValueError("Archive de mise à jour trop volumineuse.")
        entries={};canonical=set()
        for i in infos:
            raw=i.orig_filename
            if "\\" in raw or "\x00" in raw or raw.startswith("/") or re.match(r"^[A-Za-z]:",raw) or any(x in (".","..") for x in raw.split("/")) or i.external_attr & 0x400 or stat.S_IFMT(i.external_attr>>16) not in (0,stat.S_IFREG,stat.S_IFDIR):
                raise ValueError("Chemin interdit dans le ZIP de mise à jour.")
            if i.is_dir():
                if raw not in ("DokiShelf/","DokiShelf/web/","DokiShelf/modules/","web/","modules/"):raise ValueError("Dossier inconnu dans le ZIP de mise à jour.")
                continue
            name=raw[len("DokiShelf/"):] if raw.startswith("DokiShelf/") else raw
            if not permitted(name) or name.casefold() in canonical or i.flag_bits&1:raise ValueError("Fichier inconnu, protégé ou en double dans le ZIP : "+name)
            canonical.add(name.casefold());entries[name]=z.read(i)
        if MANIFEST not in entries:raise ValueError("Ce ZIP n'est pas une mise à jour DokiShelf compatible (manifest absent).")
        if len(entries[MANIFEST])>256*1024:raise ValueError("Manifest trop volumineux.")
        manifest=json.loads(entries[MANIFEST].decode("utf-8"))
        if not isinstance(manifest,dict) or manifest.get("format")!=FORMAT:raise ValueError("Manifest de mise à jour non reconnu.")
        version=manifest.get("version")
        if version_tuple(version)<version_tuple(current):raise ValueError("Les anciennes versions ne peuvent pas être installées par le lanceur.")
        hashes=manifest.get("files")
        if not isinstance(hashes,dict) or not REQUIRED.issubset(hashes) or set(hashes)!=set(entries)-{MANIFEST}:raise ValueError("La liste des fichiers du manifest ne correspond pas au ZIP.")
        for name,digest in hashes.items():
            if not isinstance(digest,str) or sha(entries[name])!=digest:raise ValueError("Fichier endommagé : "+name)
            if name.endswith(".py"):
                compile(entries[name],name,"exec")
        return {"version":version,"files":sorted(hashes),"entries":entries}

def _plain(path):
    """Refuse symlinks, junctions and other reparse points, even when dangling."""
    try:info=path.lstat()
    except FileNotFoundError:return
    if stat.S_ISLNK(info.st_mode) or getattr(info,"st_file_attributes",0)&1024:
        raise ValueError("Lien ou jonction refusé : "+path.name)


def _digest(path):
    _plain(path)
    if not path.exists():return None
    if not path.is_file():raise ValueError("Fichier attendu : "+path.name)
    h=hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda:stream.read(1024**2),b""):h.update(chunk)
    return h.hexdigest()


def _sync_dir(path):
    # Windows does not support fsync of directories via Python's os.open.
    if os.name!="nt":
        fd=os.open(path,os.O_RDONLY)
        try:os.fsync(fd)
        finally:os.close(fd)


def _replace(path,data):
    """Flush before same-directory atomic publication, then verify the destination."""
    _plain(path)
    tmp=path.with_name(".doki-"+uuid.uuid4().hex+".tmp")
    try:
        with tmp.open("xb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp,path)
        _sync_dir(path.parent)
        if _digest(path)!=sha(data):raise ValueError("Contrôle après écriture échoué : "+path.name)
    finally:tmp.unlink(missing_ok=True)


@contextmanager
def _exclusive(work):
    # Two profiles can share one application directory.
    path=work/"apply.lock"
    _plain(path)
    with path.open("a+b") as lock:
        lock.seek(0)
        try:
            if os.name=="nt":
                import msvcrt
                msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(lock.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError as exc:raise ValueError("Une autre mise à jour est en cours.") from exc
        yield # Closing the descriptor releases the OS lock, including after process death.


class Updater:
    def __init__(self,root,current=VERSION):
        self.root=Path(root).resolve()
        self.current=current
        self.work=self.root/".dokishelf-updates"
        self.marker=self.work/"transaction.json"
        self.lock=threading.RLock()
        self.staged=None
        self.pending=None
        self.recovered=False
        _plain(self.work)
        _plain(self.marker)
        if self.marker.exists():
            with _exclusive(self.owned_work()):
                if self.marker.exists():
                    row=self._recover("Mise à jour interrompue. Restauration au démarrage.")
                    if not row["rollback_ok"]:
                        raise ValueError("Restauration incomplète. Conserve .dokishelf-updates. "+row["error"])
                    self.recovered=True

    def owned_work(self):
        _plain(self.work)
        self.work.mkdir(exist_ok=True)
        if self.work.resolve().parent!=self.root:raise ValueError("Dossier de mise à jour non valide.")
        return self.work

    def target(self,name):
        if not isinstance(name,str) or not permitted(name):raise ValueError("Fichier non géré.")
        p=self.root.joinpath(*PurePosixPath(name).parts)
        _plain(p.parent)
        _plain(p)
        if not p.resolve().is_relative_to(self.root):raise ValueError("Chemin de mise à jour non valide.")
        return p

    def status(self):
        try:
            _plain(self.work)
            path=self.work/"last-result.json"
            _plain(path)
            if path.is_file() and path.stat().st_size<16384:
                v=json.loads(path.read_text(encoding="utf-8"))
                if isinstance(v,dict):return v
        except (OSError,ValueError):pass
        return {}

    def write_status(self,row):
        _replace(self.owned_work()/"last-result.json",json.dumps(row,ensure_ascii=False).encode("utf-8"))

    def stage(self,blob):
        with self.lock:
            if self.pending or self.marker.exists():raise ValueError("Une mise à jour est déjà en cours.")
            result=validate_archive(blob,self.current)
            for name in result["entries"]:self.target(name)
            identifier=uuid.uuid4().hex
            staging=self.owned_work()/("stage-"+identifier)
            staging.mkdir()
            try:
                _replace(staging/"package.zip",blob)
                if self.staged:self.discard(self.staged["id"])
            except Exception:
                shutil.rmtree(staging,ignore_errors=True)
                raise
            self.staged_sha=sha(blob)
            self.staged={"id":identifier,"version":result["version"],"files":len(result["files"]),"same":version_tuple(result["version"])==version_tuple(self.current)}
            return dict(self.staged)

    def discard(self,identifier):
        with self.lock:
            if not self.staged or self.staged["id"]!=identifier or self.pending:raise ValueError("Mise à jour introuvable.")
            path=self.owned_work()/("stage-"+identifier)
            _plain(path)
            shutil.rmtree(path,ignore_errors=True)
            self.staged=None

    def schedule(self,identifier):
        with self.lock:
            if not self.staged or self.staged["id"]!=identifier or self.pending:raise ValueError("Mise à jour introuvable.")
            self.pending=dict(self.staged)
            return dict(self.pending)

    def _plan(self,entries,identifier,version):
        backup=self.work/("backup-"+identifier)
        backup.mkdir()
        files={}
        total=sum(len(data) for data in entries.values())
        for name,data in entries.items():
            target=self.target(name)
            old=_digest(target)
            if old is not None:total+=target.stat().st_size
            files[name]=[old,sha(data)]
        if shutil.disk_usage(self.root).free<total+32*1024**2:
            raise ValueError("Espace disque insuffisant pour la copie de secours.")
        for name,(old,_) in files.items():
            if old is None:continue
            source=self.target(name)
            dest=backup/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            _plain(dest.parent)
            with source.open("rb") as src,dest.open("xb") as out:
                shutil.copyfileobj(src,out,1024**2)
                out.flush()
                os.fsync(out.fileno())
            if _digest(dest)!=old:raise ValueError("Copie de secours invalide : "+name)
        for folder in {backup,*[(backup/name).parent for name,(old,_) in files.items() if old]}:
            _sync_dir(folder)
        journal={"id":identifier,"version":version,"files":files}
        _replace(self.marker,json.dumps(journal,sort_keys=True).encode("utf-8"))
        return files

    def _restore(self):
        _plain(self.marker)
        if self.marker.stat().st_size>256*1024:raise ValueError("Journal trop volumineux.")
        plan=json.loads(self.marker.read_text(encoding="utf-8"))
        if not isinstance(plan,dict) or not re.fullmatch("[a-f0-9]{32}",str(plan.get("id",""))):
            raise ValueError("Identifiant de restauration incorrect.")
        version_tuple(plan.get("version"))
        files=plan.get("files")
        if (not isinstance(files,dict) or not {"app.py","updater.py",MANIFEST}.issubset(files)
                or len(files)>200 or len(set(k.casefold() for k in files))!=len(files)):
            raise ValueError("Journal de restauration invalide.")
        backup=self.work/("backup-"+plan["id"])
        _plain(backup)
        if not backup.is_dir():raise ValueError("Copie de secours absente.")
        changes=[]
        for name,hashes in files.items():
            target=self.target(name)
            if not isinstance(hashes,list) or len(hashes)!=2:raise ValueError("Journal de restauration invalide.")
            old,new=hashes
            for value in (new,) if old is None else (old,new):
                if not isinstance(value,str) or not re.fullmatch("[a-f0-9]{64}",value):raise ValueError("Empreinte invalide.")
            origin=backup/name
            _plain(origin.parent)
            if _digest(origin)!=old:raise ValueError("Sauvegarde modifiée : "+name)
            actual=_digest(target)
            if actual==old:continue
            if actual not in (new,None):
                raise ValueError("Fichier modifié indépendamment, récupération manuelle : "+name)
            changes.append((name,actual,old,origin))
        # Verify the entire plan before touching anything. Repeating is safe.
        for name,actual,old,origin in reversed(changes):
            target=self.target(name)
            if _digest(target)!=actual:raise ValueError("Fichier modifié : "+name)
            if old is None:
                target.unlink()
                _sync_dir(target.parent)
            else:
                data=origin.read_bytes()
                if sha(data)!=old:raise ValueError("Sauvegarde modifiée : "+name)
                target.parent.mkdir(parents=True,exist_ok=True)
                _replace(target,data)
        for name,(old,_) in files.items():
            if _digest(self.target(name))!=old:raise ValueError("Restauration non vérifiée : "+name)
        return plan

    def _recover(self,reason):
        row={"status":"error","rollback_ok":False,"error":str(reason)[:600],"at":time.time()}
        try:
            plan=self._restore()
            row.update(id=plan["id"],version=plan["version"],backup="backup-"+plan["id"])
            self.marker.unlink()
            row["rollback_ok"]=True
            _sync_dir(self.work)
        except (ValueError,OSError,TypeError,KeyError,RecursionError) as exc:
            row["error"]+=" / "+str(exc)[:600]
        try:self.write_status(row)
        except (OSError,ValueError):pass
        return row

    def _apply(self,row):
        identifier=row["id"]
        staging=self.work/("stage-"+identifier)
        _plain(staging)
        package=staging/"package.zip"
        _plain(package)
        if not package.is_file() or package.stat().st_size>MAX_PACKAGE:raise ValueError("Archive préparée non valide.")
        blob=package.read_bytes()
        if sha(blob)!=self.staged_sha:raise ValueError("Le paquet a changé depuis sa validation.")
        result=validate_archive(blob,self.current)
        if result["version"]!=row["version"]:raise ValueError("La version préparée a changé.")
        entries=result["entries"]
        files=self._plan(entries,identifier,row["version"])
        for name in sorted(entries,key=lambda n:({"updater.py":1,"app.py":2,MANIFEST:3}.get(n,0),n)):
            target=self.target(name)
            old,new=files[name]
            if _digest(target)!=old:raise ValueError("Fichier modifié pendant la mise à jour : "+name)
            if old==new:continue
            target.parent.mkdir(exist_ok=True,parents=True)
            _replace(target,entries[name])
        for name,(_,expected) in files.items():
            if _digest(self.target(name))!=expected:raise ValueError("Contrôle final échoué : "+name)
        row.update(status="done",backup="backup-"+identifier,at=time.time(),verified=True)
        self.write_status(row)
        self.marker.unlink()
        try:_sync_dir(self.work)
        except OSError:pass # Commit is visible. Never report a rollback after committing.
        shutil.rmtree(staging,ignore_errors=True)
        return row

    def apply_pending(self):
        """Apply during shutdown. The journal survives a hard interruption."""
        with self.lock:
            if not self.pending:return None
            row=dict(self.pending)
            try:
                with _exclusive(self.owned_work()):
                    _plain(self.marker)
                    if self.marker.exists():return self._recover("Mise à jour précédente interrompue.")
                    try:return self._apply(row)
                    except Exception as exc:
                        if self.marker.exists():return self._recover(exc)
                        row.update(status="error",error=str(exc)[:600],rollback_ok=True,at=time.time())
                        try:self.write_status(row)
                        except (OSError,ValueError):pass
                        return row
            except (OSError,ValueError) as exc:
                return dict(row,status="error",error=str(exc)[:600],rollback_ok=False,at=time.time())
            finally:
                self.staged=None
                self.pending=None


def recover_startup():
    """Call from app.py before importing other launcher code, never on import."""
    import sys
    root=Path(__file__).resolve().parent
    if Updater(root).recovered:
        os.execv(sys.executable,[sys.executable,str(root/"app.py"),*sys.argv[1:]])

# Publisher-owned, fixed HTTPS endpoint. No user-supplied executable feed.
RELEASE_FEED="https://hhadrien09-byte.github.io/DokiShelf/updates/release.json"
LOCAL_FEED=Path(__file__).resolve().parent/".dokishelf-feed"

def channel_ready():
    if RELEASE_FEED:return True
    try:
        _plain(LOCAL_FEED)
        path=LOCAL_FEED/"release.json"
        _plain(path)
        return path.is_file()
    except (OSError,ValueError):return False

def channel_bytes(name,limit):
    if not re.fullmatch(r"release[.]json|[a-f0-9]{64}[.]zip",name):raise ValueError("Invalid release path")
    if RELEASE_FEED:
        from urllib.parse import urljoin
        return _release_bytes(urljoin(RELEASE_FEED,name),limit)
    path=LOCAL_FEED/name
    _plain(LOCAL_FEED)
    _plain(path)
    if not path.is_file() or path.stat().st_size>limit:raise ValueError("Invalid local release")
    with path.open("rb") as f:data=f.read(limit+1)
    if len(data)>limit:raise ValueError("Oversized local release")
    return data


RELEASE_KEY="UlNBMQAMAAADAAAAgAEAAAAAAAAAAAAAAQABxuNItowANEH4RyZ1V8b4J+1XNOk6ljOu4vmugMdCl4cHRXeJfjCaMnA5hCPLVdyUil+Q7+Z1oA/3NcOECl8EI0JAFYE3A4apnjVNN2+SpBTgyWk6dOd8tjoiK16XFT3ADxYuXzxons79mrl+P2TPwfbcbyGgQG6oaj/Mj+Xn8CV9wTEM/8FdqMV1CSyWjqnam04kNyBcHw4eBV8RDyvuq56oUlNuVE+AIi+UKWUoUgxDQALZfDpX93jJZmt0ILaLHHLhwdyNCyybnPF4ZvMr+d+ROMJkKSWeNZgZPD7zcuAsI/cB5p0wb8Zxv8CJeH0Gtk52487zRwCjkFPIif7ET9KFdT0ZQu2oTh8t2xcAF1XWSU4is4h4w20rOhS2udhDYt/EyLy1tGjOZDm7agQip137tKgI8gFgz7pQaVQhqiCxPtDbhcQF5/OZc6ASfX8AoVGFOuwWoTH+iprHrJs/PISOJzAQ5vDmegWHkDWSwoyU6wrbm+TZfRTuzv+TbYWR"
EDITION="public"

def release_message(version,digest):
    version_tuple(version)
    if not isinstance(digest,str) or not re.fullmatch("[a-f0-9]{64}",digest):
        raise ValueError("Invalid release hash")
    return f"DokiShelf release v1\n{EDITION}\n{version}\n{digest}\n".encode("ascii")

def verify_release(row):
    """Verify RSA-PSS/SHA-256 via Windows CNG. Never trust a key from the feed."""
    import base64,ctypes as c
    if not isinstance(row,dict) or row.get("edition")!=EDITION or os.name!="nt":
        raise ValueError("Invalid release channel")
    message=release_message(row.get("version"),row.get("sha256"))
    signature=row.get("signature")
    if not isinstance(signature,str):raise ValueError("Missing release signature")
    sig=base64.b64decode(signature,validate=True)
    if len(sig)!=384:raise ValueError("Invalid signature size")
    key=base64.b64decode(RELEASE_KEY,validate=True)
    bc=c.WinDLL("bcrypt.dll",winmode=0x800)
    alg=c.c_void_p()
    handle=c.c_void_p()
    class Padding(c.Structure):
        _fields_=[("algorithm",c.c_wchar_p),("salt",c.c_ulong)]
    padding=Padding("SHA256",32)
    digest=hashlib.sha256(message).digest()
    try:
        if bc.BCryptOpenAlgorithmProvider(c.byref(alg),"RSA",None,0) or bc.BCryptImportKeyPair(alg,None,"RSAPUBLICBLOB",c.byref(handle),key,len(key),0):
            raise ValueError("Windows signature provider unavailable")
        if bc.BCryptVerifySignature(handle,c.byref(padding),digest,len(digest),sig,len(sig),8):
            raise ValueError("Signature de mise à jour invalide / Invalid release signature")
    finally:
        if handle:bc.BCryptDestroyKey(handle)
        if alg:bc.BCryptCloseAlgorithmProvider(alg,0)

def automatic_enabled(shelf,exiting=False):
    prefs=shelf.state.get("journal3",{})
    return bool(channel_ready() and prefs.get("installUpdates",True) is True and not prefs.get("offline") and (exiting or not getattr(shelf,"closing469",False)))

def prepare_automatic(shelf):
    with shelf.lock:
        if not automatic_enabled(shelf):return {"configured":channel_ready()}
        profile=shelf.root
        if getattr(shelf,"checking12",False):return {"busy":True}
        shelf.checking12=True
    try:
        row=check_release()
        with shelf.lock:
            if not automatic_enabled(shelf) or profile!=shelf.root:return {}
            shelf.prepared12=None
        if row.get("available"):
            blob=fetch_release(row["sha256"])
            with shelf.lock:
                if not automatic_enabled(shelf) or profile!=shelf.root:return {}
                shelf.prepared12=(profile,row["version"],row["sha256"],blob)
            return {"ready":row["version"]}
        return row
    finally:
        with shelf.lock:shelf.checking12=False

def schedule_on_exit(shelf,backup):
    with shelf.lock:
        item=getattr(shelf,"prepared12",None)
        if not item or not automatic_enabled(shelf,exiting=True) or item[0]!=shelf.root:return False
        worker=shelf.updater
        if worker.pending or worker.staged or shelf.busy or getattr(shelf,"removing",{}) or shelf.active_mods():return False
        if any(r["status"] in ("queued","downloading","importing","paused","confirm_required") for r in shelf.downloads.list()):return False
        _,version,digest,blob=item
        if sha(blob)!=digest or version_tuple(version)<=version_tuple(worker.current):return False
        with worker.lock:
            if worker.pending or worker.staged:return False
            backup(shelf.statefile)
            row=worker.stage(blob)
            worker.schedule(row["id"])
        return True


def _release_bytes(url,limit):
    import discovery
    from urllib.parse import urlsplit
    host=urlsplit(RELEASE_FEED).hostname
    target=urlsplit(url)
    if not host or target.hostname!=host or target.scheme!="https" or target.port not in (443,None) or target.username is not None or target.password is not None or target.fragment or target.query:raise ValueError("Hôte de publication non autorisé.")
    with discovery.open_public(url,timeout=12) as response:
        if response.status!=200 or response.geturl()!=url:raise ValueError("Réponse de publication inattendue.")
        data=response.read(limit+1)
        if len(data)>limit:raise ValueError("Paquet de publication trop volumineux.")
        return data

def check_release():
    if not channel_ready():return {"configured":False}
    release=json.loads(channel_bytes("release.json",8192))
    if not isinstance(release,dict) or not isinstance(release.get("sha256"),str) or not re.fullmatch("[a-f0-9]{64}",release["sha256"]):
        raise ValueError("Descriptif de publication invalide.")
    verify_release(release)
    v=release.get("version")
    return {"configured":True,"version":v,"sha256":release["sha256"],"available":version_tuple(v)>version_tuple(VERSION)}

def fetch_release(digest):
    from urllib.parse import urljoin
    release=check_release()
    if not release.get("available") or release["sha256"]!=digest:raise ValueError("Publication modifiée ou indisponible.")
    package=channel_bytes(digest+".zip",MAX_PACKAGE)
    if sha(package)!=digest or validate_archive(package)["version"]!=release["version"]:
        raise ValueError("Paquet de publication incohérent.")
    return package
