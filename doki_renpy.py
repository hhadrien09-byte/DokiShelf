"""Opt-in local Ren'Py snapshots. Never parse or execute save contents."""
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

import doki_care
import doki_v26
import doki_vault as vault
import enhanced


def component(name):
    if (not isinstance(name,str) or not name or len(name)>240 or name.endswith((".", " "))
            or re.search(r'[<>:"/\\|?*\x00-\x1f]',name) or PureWindowsPath(name).is_reserved()):
        raise ValueError("Nom de dossier invalide / Invalid folder name")
    return name


def allowed(name):
    return name.lower().endswith(".save") or name.lower() == "persistent"


def source():
    path=Path(os.environ.get("APPDATA",""))
    if not path.is_absolute():return None
    root=vault.regular(path)/"RenPy"
    if not root.is_dir():return None
    return vault.regular(root)


def files(folder):
    result=[]
    for p in vault.regular(folder).iterdir():
        if allowed(p.name):
            component(p.name)
            st=vault.regular(p).stat()
            if p.is_file():result.append((p.name,st.st_size,st.st_mtime_ns))
    return sorted(result)


def store(s):
    return vault.directory(s.root/"renpy-copies")


def identity(name):
    return hashlib.sha256(name.encode("utf8")).hexdigest()


def read(folder,key):
    if not isinstance(key,str) or not re.fullmatch("[a-f0-9]{32}",key):raise ValueError("ID")
    r=json.loads(vault.regular(folder/(key+".json")).read_bytes())
    if (not isinstance(r,dict) or r.get("id")!=key or not component(r["folder"])
            or not isinstance(r["time"],int) or not isinstance(r["count"],int)
            or not isinstance(r["size"],int) or not re.fullmatch("[a-f0-9]{64}",r["sha256"])):
        raise ValueError("Index")
    return {k:r[k] for k in ("id","folder","time","count","size","sha256")}


def listing(s):
    root=source()
    backups=[]
    invalid=0
    dest=store(s)
    for p in dest.glob("*.json"):
        try:backups.append(read(dest,p.stem))
        except (OSError,ValueError,TypeError,KeyError):invalid+=1
    backups.sort(key=lambda r:r["time"],reverse=True)
    links={}
    for m in s.state["mods"]:
        name=doki_care.scan(s,m)["save"]
        if name:links.setdefault(name.casefold(),[]).append(m["title"])
    items=[]
    if root:
        for folder in root.iterdir():
            if not folder.is_dir():continue
            try:
                name=component(folder.name)
                rows=files(folder)
                if rows:
                    items.append(dict(key=identity(name),name=name,mods=links.get(name.casefold(),[]),
                                      count=len(rows),size=sum(r[1] for r in rows),
                                      time=max(r[2] for r in rows)//10**9))
            except (OSError,ValueError):invalid+=1
    return dict(items=sorted(items,key=lambda r:r["time"],reverse=True),backups=backups,invalid=invalid)


def checked(dest,key):
    r=read(dest,key)
    path=dest/(key+".zip")
    if vault.digest(path)!=r["sha256"]:raise ValueError("Empreinte invalide / Invalid checksum")
    with zipfile.ZipFile(path) as z:
        names=set()
        for i in z.infolist():
            name=component(i.orig_filename)
            if not allowed(name) or name.casefold() in names or i.is_dir():
                raise ValueError("Archive invalide / Invalid archive")
            names.add(name.casefold())
        if (not names or len(names)!=r["count"] or sum(i.file_size for i in z.infolist())!=r["size"]
                or z.testzip() is not None):raise ValueError("Copie illisible / Unreadable backup")
    return r,path


def backup(s,folder):
    rows=files(folder)
    if not rows:raise ValueError("Aucune partie / No saves")
    dest=store(s)
    key=uuid.uuid4().hex
    target=dest/(key+".zip")
    vault.verified_copy(folder,[r[0] for r in rows],target)
    try:
        if files(folder)!=rows:raise ValueError("Fichiers modifiés / Files changed")
        row=dict(id=key,folder=folder.name,time=int(time.time()),count=len(rows),
                 size=sum(r[1] for r in rows),sha256=vault.digest(target))
        enhanced.atomic_json(dest/(key+".json"),row)
    except Exception:
        target.unlink(missing_ok=True)
        raise
    return row


def recovery(s,key):
    dest=store(s)
    row,path=checked(dest,key)
    root=vault.directory(s.root/"renpy-recovered")
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        stage=Path(tmp)/"saves"
        stage.mkdir()
        vault.unpack(path,stage)
        target=root/(time.strftime("%Y%m%d-%H%M%S")+"-"+uuid.uuid4().hex[:8])
        stage.rename(target)
    return {"path":str(target),"count":row["count"],"folder":row["folder"]}


def action(s,form):
    op=form["action"]
    if op=="rp-list":return listing(s)
    if op=="rp-verify":return checked(store(s),form["id"])[0]
    if op=="rp-reveal":
        root=vault.regular(s.root/"renpy-recovered")
        if os.name!="nt" or not root.is_dir():raise ValueError("Dossier absent / Folder missing")
        os.startfile(str(root))
        return {"ok":True}
    doki_v26.ensure_idle(s)
    if op=="rp-recover":return recovery(s,form["id"])
    if op!="rp-backup":raise ValueError("Action inconnue / Unknown action")
    keys=form.get("keys")
    if not isinstance(keys,list) or not 1<=len(keys)<=500 or any(not isinstance(k,str) for k in keys):
        raise ValueError("Sélection invalide / Invalid selection")
    root=source()
    if not root:raise ValueError("Ren’Py introuvable / Ren’Py not found")
    found={identity(p.name):p for p in root.iterdir() if p.is_dir()}
    if not set(keys)<=found.keys():raise ValueError("Actualise la liste / Refresh the list")
    result={"saved":0,"failed":[]}
    for key in dict.fromkeys(keys):
        folder=found[key]
        try:
            component(folder.name)
            backup(s,folder)
            result["saved"]+=1
        except (OSError,ValueError,RuntimeError,zipfile.BadZipFile):
            result["failed"].append(folder.name)
    return result
