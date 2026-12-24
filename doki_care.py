"""Profile-local maintenance. Called with the shelf lock held."""
import copy
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
import time
import uuid
import zipfile

import discovery
import doki_v26 as studio
import doki_vault as vault
import enhanced


def options(s):
    return {"keep":3,"limit":0,**s.state.get("care",{})}


def trash(s,mid):
    studio.ensure_idle(s,mid)
    m=s.record(mid)
    d=studio.studio(s)
    old=copy.deepcopy(d)
    bin_=s.state.setdefault("recycle",{})
    if mid in bin_:raise ValueError("ID déjà présent / Duplicate ID")
    row={"mod":m,"time":time.time(),"index":s.state["mods"].index(m),
         "collections":[c["id"] for c in d["collections"] if mid in c["mods"]],
         "ranks":{k:r[mid] for k,r in d["character_tiers"].items() if mid in r},
         "position":d["queue"].index(mid) if mid in d["queue"] else -1}
    bin_[mid]=row
    s.state["mods"].remove(m)
    d["queue"]=[x for x in d["queue"] if x!=mid]
    for c in d["collections"]:c["mods"]=[x for x in c["mods"] if x!=mid]
    for ranks in d["character_tiers"].values():ranks.pop(mid,None)
    for k in ("remaining","winners"):
        if k in d["tournament"]:d["tournament"][k]=[x for x in d["tournament"][k] if x!=mid]
    try:s.save()
    except Exception:
        del bin_[mid]
        s.state["mods"].insert(row["index"],m)
        s.state["studio"]=old
        raise
    s.extras.forget(mid)


def recover(s,mid):
    row=s.state.get("recycle",{}).get(mid)
    if not row or row["mod"]["id"]!=mid or any(m["id"]==mid for m in s.state["mods"]):
        raise ValueError("Restauration impossible / Cannot restore")
    s.moddir(mid) # validates ID; retain the record even if files are unavailable
    d=studio.studio(s)
    old=copy.deepcopy(d)
    s.state["mods"].insert(row["index"],row["mod"])
    for c in d["collections"]:
        if c["id"] in row["collections"] and mid not in c["mods"]:c["mods"].append(mid)
    if row["position"]>=0 and mid not in d["queue"]:d["queue"].insert(row["position"],mid)
    for k,v in row["ranks"].items():d["character_tiers"].setdefault(k,{})[mid]=v
    del s.state["recycle"][mid]
    try:s.save()
    except Exception:
        s.state["recycle"][mid]=row
        s.state["mods"].remove(row["mod"])
        s.state["studio"]=old
        raise


def _unchanged44(game,store,row):
    """Compare actual bytes, names and save ordering, never just size/date."""
    try:
        path=vault.regular(store.snap/(row["id"]+".zip"))
        if path.stat().st_size!=row["bytes"] or vault.digest(path)!=row["sha256"]:return False
        before=sorted(vault.tree(game,["saves"]))
        with zipfile.ZipFile(path) as z:
            if len(z.infolist())!=len(before):return False
            for entry,(file,size,stamp) in zip(z.infolist(),before):
                name=file.relative_to(game).as_posix()
                if entry.is_dir():
                    if entry.orig_filename!=name+"/" or not file.is_dir():return False
                    continue
                if (entry.orig_filename!=name or entry.file_size!=size or
                    entry.comment!=b"DokiShelf-mtime-ns="+str(stamp).encode("ascii")):return False
                with z.open(entry) as old,vault.regular(file).open("rb") as current:
                    while True:
                        chunk=old.read(256*1024)
                        if chunk!=current.read(256*1024):return False
                        if not chunk:break
        return before==sorted(vault.tree(game,["saves"]))
    except (OSError,ValueError,RuntimeError,zipfile.BadZipFile,EOFError):
        return False


def autosave(s,mid):
    count=options(s)["keep"]
    if count not in (3,5,10):return
    m=s.record(mid)
    root=s.moddir(mid)
    if not root.exists():return
    # A missing game directory is normal before first launch or after cold archiving.
    # An inaccessible save folder or a link must not silently bypass protection.
    game=safe_child(root,Path("payload")/m["relative"]/"game" if m["mode"]=="standalone" else Path("installed/game"))
    if not game.exists():return
    game=s.vault.saves(s,mid)
    if not any(item.is_file() for item,_,_ in vault.tree(game,["saves"])):return
    copies=[r for r in s.vault.inventory()[0] if r.get("automatic") is True and r["mid"]==mid]
    if len(copies)==count and _unchanged44(game,s.vault,copies[0]):
        return copies[0]
    new=s.vault.snapshot(game,["saves"],mid,automatic=True)
    s.vault.inspect_copy(new["id"])
    records=[]
    for row in copies:
        path=s.vault.snap/(row["id"]+".json")
        if row.get("automatic") is True and row.get("id")==path.stem and row.get("mid")==mid and path.stem!=new["id"]:
            records.append((row["time"],path,row["sha256"]))
    # A succession of restarts with unchanged saves should not evict the last
    # distinct recoverable state. Prefer recent, verified, distinct archives.
    if len(records)>=count:
        seen={new["sha256"]}
        unique=[];duplicates=[]
        for _,path,digest in sorted(records,reverse=True):
            archive=path.with_suffix(".zip")
            if not archive.is_file() or vault.digest(archive)!=digest:continue
            (duplicates if digest in seen else unique).append((archive,path))
            seen.add(digest)
        for archive,path in (unique+duplicates)[count-1:]:
            archive.unlink()
            path.unlink()
    return new


def before_import(s,record):
    # Imports never replace an existing mod. Protect known predecessors as well.
    cid=record.get("metadata",{}).get("catalog_id")
    if not cid or not options(s)["keep"]:return
    matches=[m for m in s.state["mods"] if m.get("metadata",{}).get("catalog_id")==cid]
    if not matches:return
    active=s.active_mods()
    for mod in matches:
        if mod["id"] in active:raise ValueError("Ferme la version en cours / Close the running version")
        autosave(s,mod["id"])


def safe_child(folder,name):
    rel=Path(name)
    if rel.anchor or ".." in rel.parts:raise ValueError("Chemin invalide / Invalid path")
    current=vault.regular(folder)
    for part in rel.parts:
        current=current/part
        if current.exists() or current.is_symlink():vault.regular(current)
    return current


def text_at(root,name):
    path=safe_child(root,name)
    if path.is_file():
        with path.open("rb") as f:return f.read(256*1024).decode("utf-8-sig","replace")
    return ""


def scan(s,m):
    mid=m["id"]
    folder=s.moddir(mid)
    result={"id":mid,"title":m["title"],"version":m.get("metadata",{}).get("version",""),
            "source":m.get("source",""),"save":"","engine":"","issues":[]}
    try:
        if not folder.is_dir():result["issues"].append("missing");return result
        vault.regular(folder)
        if (folder/studio.COLD).is_file():result["issues"].append("archive");return result
        payload=safe_child(folder,"payload"/Path(m.get("relative",".")))
        if not payload.is_dir():result["issues"].append("missing")
        if m["mode"]=="standalone":
            root=payload
            if not m.get("exe") or not safe_child(root,m["exe"]).is_file():result["issues"].append("exe")
            elif s.standalone_requirements(m):result["issues"].append("resources")
        else:
            root=safe_child(folder,"installed")
            if not (s.root/"base"/"DDLC.exe").is_file():result["issues"].append("base")
            if not root.exists():root=s.root/"base"
            elif not (root/"DDLC.exe").is_file():result["issues"].append("exe")
        if root.is_dir():
            for source in ("renpy/__init__.py","renpy/version.py","renpy/vc_version.py"):
                match=re.search(r"(?m)^[ \t]*(?:version_tuple|version|version_only)\s*=\s*[^\n0-9]{0,40}(\d+)[.,] *(\d+)[.,] *(\d+)",text_at(root,source))
                if match:result["engine"]=".".join(match.groups());break
        candidates=[(root,"game/options.rpy"),(payload,"options.rpy" if m["mode"]=="gamefiles" else "game/options.rpy")]
        for base,name in candidates:
            if not base.is_dir() or base==s.root/"base":continue
            match=re.search(r"""(?m)^\s*(?:define\s+)?config\.save_directory\s*=\s*['"]([^'"\r\n]{1,180})['"]""",text_at(base,name))
            if match:result["save"]=match[1];break
    except (ValueError,OSError):result["issues"].append("access")
    return result


def versions(s):
    return vault.directory(s.root/"mod-copies")


def checkpoint(s,mid):
    m=s.record(mid)
    root=vault.regular(s.moddir(mid))
    key=uuid.uuid4().hex
    target=versions(s)/(key+".zip")
    vault.verified_copy(root,[p.name for p in root.iterdir()],target)
    meta={"mid":mid,"mod":copy.deepcopy(m),"id":key,"time":time.time(),
          "bytes":target.stat().st_size,"sha256":vault.digest(target)}
    enhanced.atomic_json(target.with_suffix(".json"),meta)
    return meta


def version_data(s,key):
    if not isinstance(key,str) or not re.fullmatch("[0-9a-f]{32}",key):raise ValueError("ID")
    data=json.loads(vault.regular(versions(s)/(key+".json")).read_text(encoding="utf-8"))
    if data["id"]!=key or data["mid"]!=data["mod"]["id"]:raise ValueError("ID")
    s.moddir(data["mid"])
    return data


def apply_copy(s,key,action):
    meta=version_data(s,key)
    source=versions(s)/(key+".zip")
    if vault.digest(source)!=meta["sha256"]:raise ValueError("Copie modifiée / Backup changed")
    if action=="clone":
        m=meta["mod"]
        m["id"]=uuid.uuid4().hex
        m["play_seconds"]=0
        m["added"]=time.time()
        target=s.moddir(m["id"])
        target.mkdir()
        try:
            vault.unpack(source,target)
            safe_child(target,"payload"/Path(m.get("relative",".")))
            if m.get("exe"):safe_child(target,m["exe"])
            s.state["mods"].append(m)
            try:s.save()
            except Exception:
                s.state["mods"].remove(m)
                raise
        except Exception:
            shutil.rmtree(target,ignore_errors=True)
            raise
        return {"id":m["id"]}
    folder=vault.regular(s.moddir(s.record(meta["mid"])["id"]))
    if (folder/studio.COLD).is_file():raise ValueError("Restaure le mod archivé avant cette opération / Unarchive the mod first")
    missing=[];changed=[];fixed=[];checked=0
    with zipfile.ZipFile(source) as archive:
        for i in archive.infolist():
            parts=Path(i.filename).parts
            if not parts or parts[0] not in ("installed","payload") or i.is_dir():continue
            if any(p.casefold() in ("saves","cache") for p in parts):continue
            path=safe_child(folder,i.filename)
            checked+=1
            if not path.exists():
                missing.append(i.filename)
                if action=="repair":
                    path.parent.mkdir(parents=True,exist_ok=True)
                    with tempfile.TemporaryDirectory(dir=folder) as temp:
                        file=Path(temp)/"restored"
                        with archive.open(i) as src,file.open("xb") as out:shutil.copyfileobj(src,out)
                        if path.exists():raise ValueError("Fichier apparu / File already exists")
                        file.rename(path)
                    fixed.append(i.filename)
            else:
                h=hashlib.sha256()
                with archive.open(i) as src:
                    for chunk in iter(lambda:src.read(1024**2),b""):h.update(chunk)
                if not path.is_file() or h.hexdigest()!=vault.digest(path):changed.append(i.filename)
    return dict(checked=checked,missing=len(missing),changed=len(changed),fixed=len(fixed),examples=(missing+changed)[:8])


def export_copy(s,key,destination):
    """Export one verified pair to a new folder. No service credentials or sync."""
    meta=version_data(s,key)
    dest=Path(str(destination).strip().strip('"'))
    if not dest.is_absolute() or str(dest).startswith("\\\\") or ".." in dest.parts:
        raise ValueError("Dossier local requis / Local folder required")
    for item in [*reversed(dest.parents),dest]:vault.regular(item)
    if not dest.is_dir() or dest.resolve().is_relative_to(s.vault.home):
        raise ValueError("Choisis un dossier externe / Choose an external folder")
    root=versions(s)
    source=root/(key+".zip")
    if vault.digest(source)!=meta["sha256"]:raise ValueError("Copie modifiée / Backup changed")
    if shutil.disk_usage(dest).free < source.stat().st_size+32*1024**2:
        raise ValueError("Espace disque insuffisant / Not enough free space")
    folder=dest/("DokiShelf-"+key)
    if folder.exists():raise ValueError("Copie déjà présente / Copy already exists")
    with tempfile.TemporaryDirectory(dir=dest) as tmp:
        stage=Path(tmp)/"copy"
        stage.mkdir()
        target=stage/source.name
        shutil.copyfile(source,target)
        if vault.digest(target)!=meta["sha256"]:raise ValueError("Erreur de copie / Copy failed")
        enhanced.atomic_json(target.with_suffix(".json"),meta)
        stage.rename(folder)
    return {"destination":str(folder)}


def action(s,d):
    op=d.get("action")
    if op=="list":
        mods=[scan(s,m) for m in s.state["mods"]]
        for m in mods:
            m["conflicts"]=[o["title"] for o in mods if m["save"] and o is not m and o["save"].casefold()==m["save"].casefold()]
            m["related"]=[o["source"] for o in mods if o is not m and discovery.norm(o["title"])==discovery.norm(m["title"])]
        trash_rows=[dict(id=k,title=v["mod"]["title"],time=v["time"]) for k,v in s.state.get("recycle",{}).items()]
        copies=[]
        for path in versions(s).glob("*.json"):
            if re.fullmatch("[0-9a-f]{32}",path.stem):
                v=version_data(s,path.stem)
                copies.append(dict(id=v["id"],mid=v["mid"],title=v["mod"]["title"],source=v["mod"].get("source",""),time=v["time"],bytes=v["bytes"]))
        return dict(mods=mods,trash=trash_rows,copies=sorted(copies,key=lambda x:-x["time"]),
                    options=options(s),free=shutil.disk_usage(s.root).free,path=str(versions(s)))
    if op=="settings":
        if d.get("keep") not in (0,3,5,10) or d.get("limit") not in (0,1,2,5,10,20,50):raise ValueError("Paramètres / Settings")
        s.state["care"]={"keep":int(d["keep"]),"limit":int(d["limit"])}
        s.save()
        return {"ok":True}
    studio.ensure_idle(s)
    key=d.get("id")
    if op=="recover":recover(s,key)
    elif op=="checkpoint":checkpoint(s,key)
    elif op=="export":return export_copy(s,key,d.get("path",""))
    elif op in ("verify","repair","clone"):return apply_copy(s,key,op)
    else:raise ValueError("Action invalide / Invalid action")
    return {"ok":True}
