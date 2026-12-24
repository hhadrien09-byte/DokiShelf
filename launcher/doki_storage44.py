"""Local, opt-in storage maintenance. Never inspect save contents as code."""
import os
from pathlib import Path
import shutil
import stat
import uuid
import zipfile

import doki_care as care
import doki_runtime42 as runtime
import doki_v26 as studio
import doki_vault as vault


# Only engine-produced bytecode/analysis artifacts, never arbitrary cache files.
_NAMES = ("bytecode.rpyb", "bytecode-39.rpyb", "bytecode-310.rpyb",
          "bytecode-311.rpyb", "bytecode-312.rpyb", "bytecode-313.rpyb",
          "pyanalysis.rpyb", "py3analysis.rpyb", "screens.rpyb")


def _root(s, mid):
    folder = studio.storage_path(s.moddir(mid))
    vault.regular(folder.parent)
    return vault.regular(folder)


def _identity(p):
    data = vault.regular(p).stat()
    if not stat.S_ISREG(data.st_mode) or data.st_nlink != 1:
        raise ValueError("Fichier spécial ou lié / Special or linked file")
    return data.st_dev, data.st_ino, data.st_size, data.st_mtime_ns


def _cache(folder, m):
    root = runtime._payload(folder, m) if m["mode"] == "standalone" else care.safe_child(folder, "installed")
    if not root.is_dir():
        return []
    cache = care.safe_child(root, "game/cache")
    if not cache.is_dir():
        return []
    files = []
    for name in _NAMES:
        p = cache / name
        if not os.path.lexists(p):
            continue
        identity = _identity(p)
        with p.open("rb") as f:
            if name == "screens.rpyb":
                f.seek(16)
            header = f.read(2)
        if header in (b"x\x01", b"x\x5e", b"x\x9c", b"x\xda"):
            files.append((p, identity))
    return files


def _describe(s, m, active):
    row = dict(id=m["id"], title=m["title"], active=m["id"] in active, archived=False,
               cacheBytes=0, cacheCount=0, canArchive=False, canRestore=False, canClean=False)
    if m.get("uninstalled"):return dict(row,uninstalled=True)
    try:
        folder = _root(s, m["id"])
        target = folder / studio.COLD
        if os.path.lexists(target):
            _identity(target)
            row.update(archived=True, canRestore=not row["active"] and not any(
                os.path.lexists(folder/n) for n in studio.ROOTS))
        else:
            files = _cache(folder, m)
            row.update(cacheBytes=sum(i[2] for _,i in files), cacheCount=len(files),
                       canClean=bool(files) and not row["active"],
                       canArchive=not row["active"] and care.safe_child(folder, "payload").is_dir())
    except (OSError, ValueError):
        pass
    return row


def _snapshot(folder):
    items = sorted(vault.tree(folder, studio.ROOTS))
    if not any(p.is_file() and p.relative_to(folder).parts[0]=="payload" for p,_,_ in items):
        raise ValueError("Mod incomplet / Missing mod files")
    seen = set()
    for path,_,_ in items:
        rel = path.relative_to(folder)
        if len(rel.parts)==1 and (not path.is_dir() or not any(path.iterdir())):
            raise ValueError("Installation incomplète / Incomplete installation")
        if path.is_file():
            _identity(path)
        key = rel.as_posix().casefold()
        if key in seen:
            raise ValueError("Fichiers en conflit / Conflicting filenames")
        seen.add(key)
    return items


def _archive(folder):
    # The existing launch path reads cold.zip and requires paths below
    # payload/ and installed/. Keep empty subfolders and nanosecond save times.
    target = folder / studio.COLD
    if os.path.lexists(target):
        raise ValueError("Déjà archivé / Already archived")
    items = _snapshot(folder)
    size = sum(n for _,n,_ in items)
    if shutil.disk_usage(folder).free < size + 32*1024**2:
        raise ValueError("Espace disque insuffisant / Insufficient disk space")
    key = uuid.uuid4().hex
    tmp = folder/(".archive44-"+key+".tmp")
    staged = folder/(".original44-"+key)
    staged.mkdir()
    moved = []
    try:
        with zipfile.ZipFile(tmp,"x",zipfile.ZIP_DEFLATED,compresslevel=3,strict_timestamps=False) as archive:
            for path,_,mtime in items:
                rel = path.relative_to(folder)
                if len(rel.parts)>1:
                    studio.write_snapshot_entry(archive, vault.regular(path), rel.as_posix(), mtime)
        if _snapshot(folder)!=items:
            raise ValueError("Fichiers modifiés / Files changed")
        with zipfile.ZipFile(tmp) as archive:
            for entry in archive.infolist():
                parts = vault.checked_parts(entry)
                if any(part.split(".")[0].strip().upper() in ("CONIN$", "CONOUT$") for part in parts):
                    raise ValueError("Nom réservé / Reserved name")
                if not entry.is_dir() and not vault.same_file(archive,folder,folder.joinpath(*parts)):
                    raise ValueError("Copie invalide / Invalid backup")
        packed = tmp.stat().st_size
        tmp.rename(target)
        try:
            for name in studio.ROOTS:
                if os.path.lexists(folder/name):
                    (folder/name).rename(staged/name)
                    moved.append(name)
            if [(folder/p.relative_to(staged),n,t) for p,n,t in _snapshot(staged)]!=items:
                raise ValueError("Fichiers modifiés / Files changed")
        except Exception:
            for name in reversed(moved):
                (staged/name).rename(folder/name)
            target.unlink()
            raise
        # The verified copy is now authoritative. Never remove originals if
        # verification or rollback failed.
        shutil.rmtree(staged,ignore_errors=True)
        return dict(ok=True, files=sum(len(p.relative_to(folder).parts)>1 for p,_,_ in items),
                    savedBytes=max(0,size-packed) if not staged.exists() else 0)
    finally:
        tmp.unlink(missing_ok=True)
        try:staged.rmdir()
        except OSError:pass


def action(s, d):
    if d.get("action")=="removals":return {"removals":removal_jobs(s)}
    if d.get("background") is True:return enqueue_removal(s,d)
    with s.lock:
        op = d.get("action")
        if op == "list":
            active = s.active_mods()
            rows = [_describe(s,m,active) for m in s.state["mods"]]
            return dict(mods=rows, cacheBytes=sum(r["cacheBytes"] for r in rows),
                        cacheCount=sum(r["cacheCount"] for r in rows))
        mid = d.get("id")
        m = s.record(mid)
        if op in ("uninstall","remove") and d.get("confirmed") is True:
            return uninstall(s,m,op=="remove")
        studio.ensure_idle(s, mid)
        folder = _root(s,mid)
        if op=="archive":
            return _archive(folder)
        if op=="restore":
            _identity(folder/studio.COLD)
            studio.restore(s,m)
            return dict(ok=True,files=0,savedBytes=0)
        if op=="clean" and not os.path.lexists(folder/studio.COLD):
            files = _cache(folder,m)
            for path,identity in files:
                if _identity(path)!=identity:
                    raise ValueError("Cache modifié / Cache changed")
                path.unlink()
            return dict(ok=True,files=len(files),savedBytes=sum(i[2] for _,i in files))
        raise ValueError("Action indisponible / Action unavailable")



# Only files in the two managed installation trees are eligible for removal.
# Keep saves outside them, alongside the artwork, journal and screenshot library.
def _personal(rel):
    parts=[p.casefold() for p in rel.parts]
    name=parts[-1]
    return (any(p in ("saves","screenshots","savegames","save","saves_backup") for p in parts)
            or name.startswith(("persistent","screenshot"))
            or name.endswith((".save",".save.bak",".sav")))


def uninstall(s,m,remove=False,progress=lambda step:None):
    import discovery
    mid=m["id"]
    with s.lock:
        studio.ensure_idle(s,mid)
        if m.get("uninstalled"):
            if remove:care.trash(s,mid)
            return dict(ok=True,savedBytes=0)
    folder=_root(s,mid)
    cold=folder/studio.COLD
    if os.path.lexists(cold):
        _identity(cold)
        studio.restore(s,m)
    items=_snapshot(folder)
    token=uuid.uuid4().hex
    stage=folder/(".uninstall-"+token)
    keep=folder/("retained-"+token)
    stage.mkdir()
    moved=[]
    saved=0
    try:
        progress("backup")
        # Keep the original trees intact until all personal copies verify.
        for path,size,_ in items:
            rel=path.relative_to(folder)
            if not _personal(rel):
                saved+=size
                continue
            dst=keep/rel
            if path.is_dir():
                dst.mkdir(parents=True,exist_ok=True)
            else:
                dst.parent.mkdir(parents=True,exist_ok=True)
                shutil.copy2(path,dst)
                if vault.digest(path)!=vault.digest(dst):
                    raise ValueError("Échec de copie / Backup verification failed")
        progress("verify")
        for root in studio.ROOTS:
            if os.path.lexists(folder/root):
                (folder/root).rename(stage/root)
                moved.append(root)
        if [(folder/p.relative_to(stage),n,t) for p,n,t in _snapshot(stage)]!=items:
            raise ValueError("Fichiers modifiés / Files changed")
        with s.lock:
            if s.record(mid) is not m:raise ValueError("Mod modifié / Entry changed")
            original=dict(m)
            try:
                hit=discovery.match_mod(m,discovery.catalog(s.state))
                m.update(uninstalled=True,retained=keep.name if keep.exists() else "",
                         reinstall_id=hit["id"] if hit else "")
                if remove:care.trash(s,mid)
                else:s.save()
            except Exception:
                m.clear()
                m.update(original)
                raise
    except Exception:
        for root in reversed(moved):
            (stage/root).rename(folder/root)
        stage.rmdir()
        if keep.exists():shutil.rmtree(keep,ignore_errors=True)
        raise
    progress("cleanup")
    # Once committed, even a Windows lock on obsolete files cannot lose a save.
    shutil.rmtree(stage,ignore_errors=True)
    return dict(ok=True,savedBytes=0 if stage.exists() else saved,cleanupPending=stage.exists())


def reinstall(s,m,record):
    import re
    if m["id"] in getattr(s,"removing",{}) or not m.get("uninstalled") or m["id"] in s.active_mods():
        raise ValueError("Réinstallation indisponible / Cannot reinstall")
    dest=_root(s,m["id"])
    src=_root(s,record["id"])
    if any(os.path.lexists(dest/n) for n in (*studio.ROOTS,studio.COLD)):
        raise ValueError("Fichiers déjà présents / Existing installation detected")
    key=m.get("retained")
    if key:
        if not re.fullmatch(r"retained-[a-f0-9]{32}",key):raise ValueError("Invalid backup")
        keep=vault.regular(dest/key)
        old=Path("payload")/m["relative"]/"game" if m["mode"]=="standalone" else Path("installed/game")
        new=Path("payload")/record["relative"]
        if record["mode"]!="gamefiles":new=new/"game"
        slots=care.safe_child(keep,old/"saves")
        if not slots.exists() and m["mode"]!="standalone":
            # Reinstall followed by uninstall before the first launch.
            raw=Path("payload")/m["relative"]
            slots=care.safe_child(keep,(raw if m["mode"]=="gamefiles" else raw/"game")/"saves")
        if slots.is_dir():
            out=care.safe_child(src,new/"saves")
            for path,_,_ in vault.tree(slots.parent,["saves"]):
                if path.is_file():_identity(path)
            shutil.copytree(slots,out,dirs_exist_ok=True,copy_function=shutil.copy2)
            for path,_,_ in vault.tree(slots.parent,["saves"]):
                if path.is_file() and vault.digest(path)!=vault.digest(out/path.relative_to(slots)):
                    raise ValueError("Erreur de restauration / Restore failed")
    previous=dict(m)
    (src/"payload").rename(dest/"payload")
    try:
        m.update({k:record[k] for k in ("mode","relative","exes","exe","archive_root","source")})
        if previous.get("exe") in m["exes"]:m["exe"]=previous["exe"]
        for k in ("uninstalled","retained","reinstall_id"):m.pop(k,None)
        s.save()
    except Exception:
        m.clear()
        m.update(previous)
        (dest/"payload").rename(src/"payload")
        raise
    shutil.rmtree(src,ignore_errors=True)
    return m

# Reserve a mod before returning to the UI. Only metadata and commits share
# the library lock. File scanning, backup verification and cleanup can overlap.
def removal_jobs(s):
    with s.lock:
        return [dict(j) for j in getattr(s,"removal_rows",{}).values()]

def enqueue_removal(s,d):
    from concurrent.futures import ThreadPoolExecutor
    mid=d.get("id")
    if d.get("confirmed") is not True or d.get("action") not in ("uninstall","remove"):
        raise ValueError("Confirmation requise / Confirmation required")
    with s.lock:
        if s.updater.pending or getattr(s,"closing469",False):
            raise ValueError("Arrêt en cours / Shutting down")
        m=s.record(mid)
        if not hasattr(s,"removing"):
            s.removing={}
            s.removal_rows={}
            s.removal_pool=ThreadPoolExecutor(max_workers=2,thread_name_prefix="DokiShelf-uninstall")
        if mid in s.removing:raise ValueError("Désinstallation déjà prévue / Already queued")
        if mid in s.active_mods():raise ValueError("Ferme ce jeu / Close this game")
        if len(s.removing)>=32:raise ValueError("File pleine / Queue full")
        for key in list(s.removal_rows):
            if len(s.removal_rows)<40:break
            if s.removal_rows[key]["status"] in ("done","error"):del s.removal_rows[key]
        key="rm-"+uuid.uuid4().hex
        row=dict(id=key,mid=mid,title=m["title"],remove=d["action"]=="remove",
                 status="queued",phase="queued",removal=True)
        s.removing[mid]=None
        s.removal_rows[key]=row
        try:s.removal_pool.submit(_remove_job,s,m,row)
        except Exception:
            del s.removing[mid],s.removal_rows[key]
            raise
        return dict(row)

def removal_error(exc):
    if isinstance(exc,FileNotFoundError):
        return "Fichier ou dossier absent. Vérifie le dossier du mod. / File or folder missing. Check the mod folder."
    if getattr(exc,"winerror",None) in (32,33):
        return "Ferme les fichiers ouverts du mod et réessaie. / Close the mod’s open files and retry."
    if isinstance(exc,PermissionError):
        return "Accès refusé. Vérifie les droits du dossier. / Access denied. Check folder permissions."
    if isinstance(exc,OSError):
        return "Erreur de stockage / Storage error (%s)" % (getattr(exc,"winerror",None) or exc.errno)
    return str(exc)[:240]


def _remove_job(s,m,row):
    import threading
    mid=m["id"]
    def progress(step):
        with s.lock:row["phase"]=step
    try:
        with s.lock:
            s.removing[mid]=threading.get_ident()
            row.update(status="working",phase="scan")
            if s.record(mid) is not m:raise ValueError("Mod modifié / Entry changed")
        result=uninstall(s,m,row["remove"],progress)
        with s.lock:row.update(result,status="done")
    except Exception as exc:
        with s.lock:row.update(status="error",error=removal_error(exc))
    finally:
        with s.lock:s.removing.pop(mid,None)

