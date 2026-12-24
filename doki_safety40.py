"""Local protection for DokiShelf. No automatic repair, deletion of saves or remote sync."""
import hashlib
from pathlib import Path
import re
import tempfile

import discovery
import doki_care as care
import doki_v26 as studio
import doki_vault as vault


def cache(s,clean=False):
    """Only handle recognized downloader pairs. Never sweep a whole directory."""
    with s.downloads.lock:
        folder=s.root/"download-cache"
        result={"bytes":0,"files":0,"protected":0,"removed":0}
        if not folder.exists():return result
        vault.regular(folder)
        protected={hashlib.sha256(r["url"].encode()).hexdigest() for r in s.downloads.jobs.values()
                   if r["status"] in s.downloads.live}
        protected.update(hashlib.sha256(url.encode()).hexdigest() for url in s.downloads.finalizing)
        for part in folder.glob("*.part"):
            if not re.fullmatch("[a-f0-9]{64}",part.stem):continue
            if part.stem in protected:
                result["protected"]+=1
                continue
            info=part.with_suffix(".json")
            try:
                for p in (part,info):
                    if not vault.regular(p).is_file() or p.stat().st_nlink!=1:raise ValueError()
                meta=discovery.load_json(info,{})
                if not isinstance(meta,dict):continue
                url=discovery.clean_url(meta.get("url"))
                if not url or hashlib.sha256(url.encode()).hexdigest()!=part.stem:continue
                size=part.stat().st_size
                if clean:
                    part.unlink()
                    result["removed"]+=1
                    info.unlink(missing_ok=True)
                result["bytes"]+=size
                result["files"]+=1
            except (OSError,ValueError):
                result["protected"]+=1
        return result


def _present(path):
    try:path.lstat()
    except FileNotFoundError:return False
    return True


def _external(s,value):
    root=Path(str(value).strip().strip('"'))
    if not root.is_absolute() or str(root).startswith("\\\\") or ".." in root.parts:
        raise ValueError("Choisis un dossier local absolu / Choose an absolute local folder")
    for p in [*reversed(root.parents),root]:vault.regular(p)
    if not root.is_dir():raise ValueError("Dossier requis / Directory required")
    if s.root.resolve().is_relative_to(root.resolve()) or root.resolve().is_relative_to(s.vault.home):
        raise ValueError("Choisis un autre emplacement / Choose an external location")
    return root


def _candidate(s,mid,value):
    m=s.record(mid)
    if _present(s.moddir(mid)):raise ValueError("Le dossier existe déjà / Folder already present")
    root=_external(s,value)
    for rel in (Path("."),Path(mid),Path("mods")/mid):
        item=care.safe_child(root,rel)
        if item.name!=mid or not item.is_dir():continue
        payload=care.safe_child(item,Path("payload")/m["relative"])
        if not payload.is_dir():continue
        if m["mode"]=="standalone" and (not m.get("exe") or not care.safe_child(payload,m["exe"]).is_file()):continue
        return item
    raise ValueError("Aucun dossier correspondant à cet identifiant / No matching folder ID")


def _reconnect(s,mid,value):
    source=_candidate(s,mid,value)
    dest=s.moddir(mid)
    vault.regular(s.modsdir)
    # Copy to a disposable location, never link to mutable external code.
    with tempfile.TemporaryDirectory(dir=s.modsdir) as tmp:
        path=Path(tmp)/"source.zip"
        stage=Path(tmp)/"restored"
        stage.mkdir()
        vault.verified_copy(source,[p.name for p in source.iterdir()],path)
        vault.unpack(path,stage)
        if _present(dest):raise ValueError("Destination occupée / Destination already present")
        stage.rename(dest)
    return {"ok":True}


def _check_destination(dest):
    if _present(dest) and any(vault.regular(dest).iterdir()):
        raise ValueError("Destination non vide. Aucune sauvegarde remplacée. / Destination not empty. No saves replaced.")


def _copy_saves(s,old,new):
    previous=s.record(old)
    current=s.record(new)
    cid=previous.get("metadata",{}).get("catalog_id")
    if old==new or not cid or cid!=current.get("metadata",{}).get("catalog_id"):
        raise ValueError("Deux versions de la même fiche sont requises / Choose two versions of the same listing")
    game=s.vault.saves(s,old)
    folder=vault.regular(s.moddir(new))
    installed=folder/"installed"
    fresh=current["mode"]!="standalone" and not _present(installed)
    if fresh:
        if not (folder/"payload").is_dir():
            raise ValueError("Restaure cette version / Unarchive this version")
        for group in ("base","mods"):
            vault.regular(s.root/group)
        care.safe_child(folder/"payload",current["relative"])
        for _ in vault.tree(folder,["payload"]):pass
        for _ in vault.tree(s.root,["base"]):pass
    else:
        dest=s.vault.saves(s,new)/"saves"
        _check_destination(dest)
    # Keep an independent manual copy even if the automatic rotation is off.
    record=s.vault.snapshot(game,["saves"],old)
    info=s.vault.inspect_copy(record["id"])
    archive=s.vault.snap/(record["id"]+".zip")
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        vault.unpack(archive,Path(tmp))
        stage=Path(tmp)/"saves"
        if not stage.is_dir():raise ValueError("Copie incomplète / Incomplete backup")
        # Publish a new installation only after the save transfer succeeds.
        if fresh:
            prepared=Path(tmp)/"installed"
            s.prepare(current,staged=prepared)
            dest=vault.regular(prepared/"game")/"saves"
        _check_destination(dest)
        if _present(dest):
            vault.regular(dest).rmdir() # Fails if another process created a save.
            try:stage.rename(dest)
            except OSError:
                dest.mkdir(exist_ok=True)
                raise
        else:
            stage.rename(dest)
        if fresh:
            if _present(installed):raise ValueError("Installation modifiée / Installation changed")
            prepared.rename(installed)
    return {"files":info["files"],"backup":record["id"]}


def repair_base(s,mid):
    m=s.record(mid)
    if m["mode"]!="standalone":raise ValueError("Version autonome requise / Standalone game required")
    root=care.safe_child(s.moddir(mid),Path("payload")/m["relative"])
    allowed={"game/audio.rpa","game/fonts.rpa","game/images.rpa","renpy/common/_transparent_tile.png",
             "renpy/common/DejaVuSans.ttf","renpy/common/DejaVuSans-Bold.ttf"}
    missing=[name for name in s.standalone_requirements(m) if name in allowed]
    base=s.root/"base"
    if not missing:
        raise ValueError("Aucune ressource statique réparable. Vérifie la base DDLC dans les paramètres. / No static assets to repair. Check the DDLC base in settings.")
    if not base.is_dir() or not (base/"DDLC.exe").is_file() or not all(care.safe_child(base,n).is_file() for n in missing):
        raise ValueError("Configure la base DDLC complète / Set up a complete DDLC base")
    for name in missing:
        target=care.safe_child(root,name)
        source=care.safe_child(base,name)
        s.copy_missing_resource(source,target)
        if vault.digest(source)!=vault.digest(target):raise ValueError("Vérification impossible / Verification failed")
    return {"fixed":len(missing)}


def _summary(s):
    backups,_=s.vault.inventory()
    latest={}
    for row in s.track():
        latest.setdefault(row["mod_id"],row)
    copies={}
    for p in care.versions(s).glob("*.json"):
        if not re.fullmatch("[0-9a-f]{32}",p.stem):continue
        try:
            row=care.version_data(s,p.stem)
            if row["time"]>copies.get(row["mid"],{}).get("time",0):copies[row["mid"]]=row
        except (ValueError,OSError,TypeError,KeyError):continue
    mods=[]
    for m in s.state["mods"]:
        mid=m["id"]
        session=latest.get(mid,{})
        cid=m.get("metadata",{}).get("catalog_id","")
        row={"id":mid,"title":m["title"],"source":m.get("source",""),"catalog":cid,
             "missing":not _present(s.moddir(mid)),"crash":session.get("status") in ("crash","interrupted"),
             "session":session.get("id"),"copy":copies.get(mid,{}).get("id"),"added":m.get("added",0)}
        if row["crash"]:row["issues"]=care.scan(s,m)["issues"]
        mods.append(row)
    auto=[b for b in backups if b.get("automatic")]
    return {"mods":mods,"cache":cache(s),"keep":care.options(s)["keep"],
            "automatic":len(auto),"last":auto[0]["time"] if auto else None}


def action(s,d):
    op=d.get("action")
    if op=="size":
        if s.state.get("journal3",{}).get("offline"):raise ValueError("Mode hors ligne / Offline")
        size=discovery.archive_size(d.get("url"))
        return {"bytes":size,"oversize":bool(size and size>discovery.MAX_DOWNLOAD)}
    with s.lock:
        if op=="list":return _summary(s)
        if op=="clean":return cache(s,True)
        studio.ensure_idle(s)
        mid=d.get("id")
        if op=="repair-base":return repair_base(s,mid)
        if op=="find":return {"path":str(_candidate(s,mid,d.get("path","")))}
        if op=="restore-folder":return _reconnect(s,mid,d.get("path",""))
        if op=="copy-saves":return _copy_saves(s,mid,d.get("target"))
        if op in ("check","repair"):
            key=d.get("copy")
            if care.version_data(s,key)["mid"]!=mid:raise ValueError("Copie incompatible / Backup mismatch")
            return care.apply_copy(s,key,"verify" if op=="check" else "repair")
        raise ValueError("Action invalide / Invalid action")
