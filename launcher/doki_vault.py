"""Local profiles. Restore into a fresh profile; never rewrite a live library."""
import hashlib
import json
import os
from pathlib import Path, PureWindowsPath
import re
import shutil
import tempfile
import time
import uuid
import zipfile

import doki_v26
import enhanced


def regular(path):
    if path.is_symlink() or getattr(path.stat(), "st_file_attributes", 0) & 1024:
        raise ValueError("Lien ou jonction refusé / Links are not supported")
    return path


def directory(path):
    path.mkdir(exist_ok=True)
    return regular(path)


def digest(path):
    h = hashlib.sha256()
    with regular(path).open("rb") as f:
        for chunk in iter(lambda: f.read(1024**2), b""):
            h.update(chunk)
    return h.hexdigest()


def tree(root, categories):
    """Include empty directories. An unreadable subtree invalidates the copy."""
    for category in categories:
        path = root/category
        try:
            path.lstat()
        except FileNotFoundError:
            continue
        todo = [path]
        while todo:
            item = regular(todo.pop())
            st = item.stat()
            if item.is_dir():
                todo.extend(item.iterdir())
                yield item, 0, st.st_mtime_ns
            elif item.is_file():
                yield item, st.st_size, st.st_mtime_ns
            else:
                raise ValueError("Fichier spécial refusé / Unsupported special file")


def verified_copy(root, categories, target):
    snapshot = sorted(tree(root, categories))
    if not any(item.is_file() for item,_,_ in snapshot):
        raise ValueError("Aucun fichier à sauvegarder / No files to back up")
    if sum(size for _,size,_ in snapshot) + 32*1024**2 > shutil.disk_usage(target.parent).free:
        raise ValueError("Espace disque insuffisant / Insufficient disk space")
    tmp = target.with_suffix(".partial")
    try:
        with zipfile.ZipFile(tmp,"x",zipfile.ZIP_DEFLATED,compresslevel=3,strict_timestamps=False) as archive:
            for item,_,mtime in snapshot:
                doki_v26.write_snapshot_entry(archive,regular(item),item.relative_to(root).as_posix(),mtime)
        if sorted(tree(root,categories)) != snapshot:
            raise ValueError("Fichiers modifiés durant la copie / Files changed during backup")
        with zipfile.ZipFile(tmp) as archive:
            if archive.testzip() is not None or len(archive.infolist()) != len(snapshot):
                raise ValueError("Copie invalide / Invalid backup")
        tmp.rename(target)
    finally:
        tmp.unlink(missing_ok=True)


def checked_parts(info):
    parts = info.orig_filename.removesuffix("/").split("/")
    if any(not p or p in (".","..") or p.endswith((" ",".")) or ":" in p or chr(92) in p
           or PureWindowsPath(p).is_reserved() or chr(0) in p for p in parts):
        raise ValueError("Chemin invalide / Invalid path")
    return parts

def unpack(path, target):
    # Only verified local snapshots. Preserve the wrapper and every path exactly.
    with zipfile.ZipFile(path) as archive:
        if sum(i.file_size for i in archive.infolist()) + 32*1024**2 > shutil.disk_usage(target).free:
            raise ValueError("Espace disque insuffisant / Insufficient disk space")
        for info in archive.infolist():
            parts = checked_parts(info)
            out = target.joinpath(*parts)
            if info.is_dir():
                out.mkdir(parents=True,exist_ok=True)
                continue
            out.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(info) as src, out.open("xb") as dest:
                shutil.copyfileobj(src, dest, 1024**2)
            doki_v26.restore_mtime(info,out)


def same_file(archive,game,path):
    with archive.open(path.relative_to(game).as_posix()) as a, regular(path).open("rb") as b:
        while True:
            data=a.read(1024**2)
            if data!=b.read(1024**2):return False
            if not data:return True

def candidates(path):
    path = Path(str(path).strip().strip('"'))
    if not path.is_absolute() or str(path).startswith("\\\\") or not regular(path).is_dir():
        raise ValueError("Chemin absolu local requis / Enter an absolute local path")
    for parent in path.parents:
        regular(parent)
    for i, folder in enumerate([path, *list_children(path)]):
        if not (folder/"game").is_dir():
            continue
        regular(folder/"game")
        runtime = all((folder/p).is_dir() for p in ("lib", "renpy"))
        if runtime or any(p.suffix.lower() in (".rpa",".rpy",".rpyc") for p in (folder/"game").iterdir()):
            yield {"path":str(folder), "runtime":runtime and any(folder.glob("*.exe"))}


def list_children(path):
    for i,p in enumerate(path.iterdir()):
        if i >= 500:
            break
        if p.is_dir() and not p.is_symlink() and not getattr(p.stat(),"st_file_attributes",0)&1024:
            yield p


class Vault:
    def __init__(self, path):
        self.home = path.resolve()
        self.home.mkdir(parents=True,exist_ok=True)
        self.store = directory(self.home/".vault")
        self.registry = self.store/"profiles.json"
        if self.registry.exists():
            data = json.loads(regular(self.registry).read_text(encoding="utf-8"))
            self.profiles, self.active = data["profiles"], data["next"]
        else:
            self.profiles, self.active = {"main":"Principal"}, "main"
        self.next = self.active
        self.root = self.location(self.active)
        self.snap = directory(self.root/"vault-copies")

    def location(self,key):
        if key == "main":
            return self.home
        if key not in self.profiles or not re.fullmatch("[a-f0-9]{16}", key):
            raise ValueError("Profil inconnu / Unknown profile")
        return regular(self.store/key)

    def profile(self):
        return {"id":self.active,"name":self.profiles[self.active]}

    def select(self,key,name=None):
        profiles = dict(self.profiles)
        if name:
            profiles[key] = name
        else:
            self.location(key)
        enhanced.atomic_json(self.registry, {"profiles":profiles, "next":key})
        self.next, self.profiles = key, profiles

    def snapshot(self,root,parts,mid,automatic=False):
        key = uuid.uuid4().hex
        path = self.snap/(key+".zip")
        verified_copy(root,parts,path)
        row = dict(id=key,mid=mid,automatic=automatic,time=time.time(),bytes=path.stat().st_size,sha256=digest(path))
        enhanced.atomic_json(path.with_suffix(".json"),row)
        return row

    def read(self,key):
        if not re.fullmatch("[a-f0-9]{32}",key):
            raise ValueError("Identifiant invalide / Invalid ID")
        return json.loads(regular(self.snap/(key+".json")).read_text(encoding="utf-8"))

    def saves(self,shelf,mid):
        m = shelf.record(mid)
        folder = regular(shelf.moddir(mid))
        game = (folder/"payload"/m["relative"] if m["mode"]=="standalone" else folder/"installed")/"game"
        if not game.is_dir() or not game.resolve().is_relative_to(folder.resolve()):
            raise ValueError("Lance le mod une fois / Launch the mod first")
        for p in [game,*game.parents]:
            regular(p)
            if p==folder:
                break
        return game

    def inventory(self):
        rows=[]
        invalid=0
        for p in regular(self.snap).glob("*.json"):
            if not re.fullmatch("[a-f0-9]{32}",p.stem):continue
            try:
                row=self.read(p.stem)
                if (not isinstance(row,dict) or row.get("id")!=p.stem or
                    not re.fullmatch("(?:[a-f0-9]{32})?",row["mid"]) or
                    not re.fullmatch("[a-f0-9]{64}",row["sha256"]) or
                    not isinstance(row["bytes"],int) or not isinstance(row["time"],(float,int))
                    or not 0<=row["time"]<1e11):
                    raise ValueError()
                rows.append(row)
            except (OSError,ValueError,TypeError,KeyError):
                invalid+=1
        return sorted(rows,key=lambda x:x["time"],reverse=True),invalid

    def inspect_copy(self,key):
        row=self.read(key)
        archive=regular(self.snap/(key+".zip"))
        if row.get("id")!=key or archive.stat().st_size!=row["bytes"] or digest(archive)!=row["sha256"]:
            raise ValueError("Archive modifiée / Archive integrity check failed")
        with zipfile.ZipFile(archive) as z:
            seen=set()
            size=count=0
            for info in z.infolist():
                parts=checked_parts(info)
                name="/".join(parts).lower()
                if name in seen or (row["mid"] and parts[0]!="saves"):
                    raise ValueError("Contenu incohérent / Invalid backup contents")
                seen.add(name)
                if not info.is_dir():
                    count+=1
                    size+=info.file_size
            if not count or z.testzip() is not None:
                raise ValueError("Copie illisible / Unreadable backup")
            if not row["mid"]:
                state=json.loads(z.read("library.json"))
                if not isinstance(state,dict) or not isinstance(state.get("mods"),list) or not isinstance(state.get("tiers"),list):
                    raise ValueError("Bibliothèque incompatible / Invalid library")
        return {"files":count,"size":size,"space":shutil.disk_usage(self.snap).free>=size+32*1024**2}

    def batch(self,shelf):
        copies,_=self.inventory()
        latest={}
        for rec in copies:latest.setdefault(rec["mid"],rec)
        result={"saved":0,"same":0,"empty":0,"failed":[]}
        for mod in shelf.state["mods"]:
            mid=mod["id"]
            try:
                folder=shelf.moddir(mid)
                game=(folder/"payload"/mod["relative"] if mod["mode"]=="standalone" else folder/"installed")/"game"
                if not (game/"saves").exists():
                    result["empty"]+=1
                    continue
                game=self.saves(shelf,mid)
                files=[p for p,_,_ in tree(game,["saves"]) if p.is_file()]
                if not files:
                    result["empty"]+=1
                    continue
                prev=latest.get(mid)
                if prev:
                    path=self.snap/(prev["id"]+".zip")
                    if path.is_file() and digest(path)==prev["sha256"]:
                        with zipfile.ZipFile(path) as old:
                            names={i.filename for i in old.infolist() if not i.is_dir()}
                            if names=={p.relative_to(game).as_posix() for p in files} and all(
                                same_file(old,game,p) for p in files):
                                result["same"]+=1
                                continue
                self.snapshot(game,["saves"],mid)
                result["saved"]+=1
            except (OSError,ValueError,zipfile.BadZipFile,RuntimeError,KeyError):
                result["failed"].append(mid)
        return result

    def action(self,shelf,form):
        op = form["action"]
        if str(op).startswith("rp-"):
            import doki_renpy
            return doki_renpy.action(shelf,form)
        if op == "list":
            rows,invalid=self.inventory()
            return dict(profiles=self.profiles,active=self.active,pending=self.next,path=str(self.snap),
                        copies=rows,invalid=invalid,free=shutil.disk_usage(self.snap).free)
        if op=="verify":
            try:return self.inspect_copy(form["id"])
            except (KeyError,ValueError,TypeError,OSError,RuntimeError,zipfile.BadZipFile):
                raise ValueError("Copie absente ou endommagée / Missing or damaged backup") from None
        if op == "scan":
            return {"folders":list(candidates(form["path"]))}
        doki_v26.ensure_idle(shelf)
        if op=="batch":return self.batch(shelf)
        if op == "switch":
            self.select(form["id"])
        elif op == "new":
            name = str(form["name"]).strip()
            if not 1<=len(name)<=40 or name.casefold() in (n.casefold() for n in self.profiles.values()):
                raise ValueError("Nom vide, trop long ou déjà pris / Invalid or duplicate name")
            key = uuid.uuid4().hex[:16]
            (self.store/key).mkdir()
            self.select(key,name)
        elif op == "import":
            source = Path(form["path"])
            if not any(Path(r["path"])==source for r in candidates(source)):
                raise ValueError("Dossier incompatible / Unsupported folder")
            if self.home.is_relative_to(source.resolve()) or source.resolve().is_relative_to(self.home):
                raise ValueError("Choisis un dossier externe / Choose an external folder")
            with tempfile.TemporaryDirectory(dir=self.snap) as tmp:
                archive = Path(tmp)/"source.zip"
                verified_copy(source,[p.name for p in source.iterdir()],archive)
                row=shelf.import_mod(archive,source.name+".zip")
                return {"imported":row["title"]}
        elif op == "backup":
            mid = form.get("mid","")
            if mid:
                game = self.saves(shelf,mid)
                self.snapshot(game,["saves"],mid)
            else:
                shelf.save()
                self.snapshot(self.root,["library.json","mods","base","sessions","mod-copies"],"")
        elif op == "restore":
            key = form["id"]
            row = self.read(key)
            archive = self.snap/(key+".zip")
            if not self.inspect_copy(key)["space"]:
                raise ValueError("Espace disque insuffisant / Insufficient disk space")
            if not row["mid"]:
                new = uuid.uuid4().hex[:16]
                with tempfile.TemporaryDirectory(dir=self.store) as temp:
                    stage = Path(temp)/"copy"
                    stage.mkdir()
                    unpack(archive,stage)
                    state = json.loads((stage/"library.json").read_text(encoding="utf-8"))
                    if not isinstance(state.get("mods"),list) or not isinstance(state.get("tiers"),list):
                        raise ValueError("Copie invalide / Invalid backup")
                    stage.rename(self.store/new)
                self.select(new,"Restore · "+new[:8])
            else:
                game = self.saves(shelf,row["mid"])
                current = game/"saves"
                with tempfile.TemporaryDirectory(dir=game) as temp:
                    stage = Path(temp)
                    unpack(archive,stage)
                    if not (stage/"saves").is_dir():
                        raise ValueError("Copie invalide / Invalid backup")
                    old = self.snap/("previous-"+uuid.uuid4().hex)
                    if current.exists():
                        regular(current)
                        if any(current.iterdir()):
                            self.snapshot(game,["saves"],row["mid"])
                        current.rename(old)
                    try:
                        (stage/"saves").rename(current)
                    except OSError:
                        if old.exists():
                            old.rename(current)
                        raise
        else:
            raise ValueError("Action inconnue / Unknown action")
        return {"ok":True}

