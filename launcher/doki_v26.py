"""Local organization tools. No game scripts are modified."""
import collections
import datetime as dt
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import time
import uuid
import urllib.parse as u
import zipfile

import discovery
import enhanced

ID = re.compile(r"[a-f0-9]{32}")
CHARACTERS = ("Natsuki", "Sayori", "Yuri", "Monika", "Autres")
COLD = "cold.zip"
ROOTS = ("payload", "installed")

def studio(shelf):
    d = shelf.state.setdefault("studio", {})
    for key, default in (("collections", []), ("queue", []), ("character_tiers", {}), ("history", []), ("tournament", {})):
        d.setdefault(key, default)
    return d

def record_change(shelf, m, previous):
    current = {k: m.get(k) for k in ("tier", "rating")}
    if current != previous:
        history = studio(shelf)["history"]
        history.append({"id": m["id"], "title": m["title"], "at": time.time(), "before": previous, "after": current})
        del history[:-5000]

def character_matches(m, character):
    chars = {str(c).casefold() for c in m.get("metadata", {}).get("characters", [])}
    if character == "Autres":
        return not chars.intersection(c.casefold() for c in CHARACTERS[:-1])
    return character.casefold() in chars

def version(value):
    match = re.search(r"(?i)(?:^|[\s_\-])v?(\d{1,4}(?:\.\d{1,4}){1,3})(?=$|[^\d.])", str(value or ""))
    if not match: return None
    parts = tuple(map(int, match[1].split(".")))
    return parts + (0,) * (4-len(parts))

def update_info(m, row):
    local = m.get("metadata", {}).get("version") or str(m.get("source", "")).rsplit(".", 1)[0]
    row=row or {}
    remote = row.get("version") or row.get("sheet_info", {}).get("version", "")
    if not remote:
        # Only explicitly versioned archive filenames, not dates, runtime numbers,
        # or opaque Google Drive IDs. Do not guess if multiple versions conflict.
        candidates=set()
        for link in [row.get("download",""),*(row.get("download_alternatives") or [])]:
            for part in u.unquote(u.urlsplit(link).path).split("/"):
                if not part.lower().endswith((".zip",".rar")):continue
                match=re.search(r"(?i)(?:^|[-_ ])v(\d+\.\d+(?:\.\d+){0,2})(?=[-_ .]|$)",part)
                if match:candidates.add(match[1])
        if len(candidates)==1:remote=candidates.pop()
    a, b = version(local), version(remote)
    return {"local": m.get("metadata", {}).get("version") or (".".join(map(str, a[:3])) if a else ""),
            "available": str(remote), "state": "new" if a and b and b > a else "current" if a and b else "unknown",
            "page": (row or {}).get("page", "") or m.get("metadata", {}).get("page", "")}

def diagnose(shelf, m):
    folder = shelf.moddir(m["id"])
    payload = folder / "payload" / m.get("relative", ".")
    if (folder/COLD).is_file() and not (folder/"payload").is_dir():
        return {"level": "archived", "messages": ["Archive locale : restauration automatique au lancement."]}
    issues = []; info = []
    if not payload.is_dir(): issues.append("Fichiers du mod absents.")
    if m["mode"] == "standalone":
        if not m.get("exe") or not (payload/m["exe"]).is_file(): issues.append("Exécutable absent.")
        missing = shelf.standalone_requirements(m)
        if missing:
            if all((shelf.root/"base"/name).is_file() for name in missing): info.append("Fichiers DDLC manquants réparables depuis la base.")
            else: issues.append("Base DDLC requise : "+", ".join(missing))
    elif not (shelf.root/"base"/"DDLC.exe").is_file(): issues.append("Importe une base DDLC Windows propre.")
    if not issues: info.append("Structure reconnue ; vérification statique uniquement.")
    return {"level":"warning" if issues else "ok","messages":issues+info}

def ensure_idle(shelf, mid=None):
    import threading
    removing=getattr(shelf,"removing",{})
    own=mid in removing and removing[mid]==threading.get_ident()
    if removing and (mid is None or mid in removing and not own):
        raise ValueError("Désinstallation en cours / Uninstall in progress")
    if (shelf.busy and not own) or (shelf.active_mods() if mid is None else mid in shelf.active_mods()):
        raise ValueError("Ferme les jeux concernés et attends la fin des imports.")
    if hasattr(shelf,"extras"):
        with shelf.extras.lock:
            if shelf.extras.running and (mid is None or mid==shelf.extras.running) or any(mid is None or mid==x for x in shelf.extras.queue):
                raise ValueError("Attends la fin de l’analyse des scripts.")
    if own:return
    if shelf.downloads.finalizing or any(r["status"] in ("queued","downloading","importing") for r in shelf.downloads.list()):
        raise ValueError("Attends la fin des téléchargements.")

def iter_files(root, categories):
    for category in categories:
        base = root/category
        if not base.exists(): continue
        if base.is_symlink() or getattr(base.stat(), "st_file_attributes", 0) & 1024: raise ValueError("Lien ou jonction non pris en charge.")
        if base.is_file():
            yield base, category; continue
        for parent, dirs, files in os.walk(base, followlinks=False):
            for name in dirs+files:
                p=Path(parent)/name
                if p.is_symlink() or getattr(p.stat(), "st_file_attributes", 0) & 1024:
                    raise ValueError("Lien ou jonction non pris en charge : "+name)
            for name in files:
                p=Path(parent)/name
                if not p.is_file(): raise ValueError("Fichier spécial non pris en charge.")
                yield p,p.relative_to(root).as_posix()

def write_snapshot_entry(archive, path, name, mtime_ns):
    # ZIP's local timestamp alone cannot distinguish saves made in the same
    # two-second interval. A per-entry comment leaves the file tree unchanged.
    archive.write(path,name)
    if not archive.infolist()[-1].is_dir():
        archive.infolist()[-1].comment=b"DokiShelf-mtime-ns="+str(mtime_ns).encode("ascii")


def restore_mtime(info,path):
    precise=re.fullmatch(rb"DokiShelf-mtime-ns=(-?[0-9]{1,19})",info.comment)
    if precise:
        ns=int(precise[1])
        if -(2**63)<ns<2**63:
            os.utime(path,ns=(path.stat().st_atime_ns,ns))
            return
    # Older copies only stored the local DOS timestamp. Some third-party
    # archives have no valid date and must remain importable.
    try:
        stamp=int(dt.datetime(*info.date_time).timestamp())
    except (ValueError, OverflowError, OSError):
        return
    os.utime(path,ns=(path.stat().st_atime_ns,stamp*10**9))


def verified_zip(root, categories, target, external=None):
    temp=target.with_name(target.name+"."+uuid.uuid4().hex+".tmp")
    try:
        snapshot=[(p, name, p.stat().st_size, p.stat().st_mtime_ns) for p,name in iter_files(root,categories)]
        if external:
            for p,name in iter_files(external.parent,[external.name]):
                snapshot.append((p,"RenPy-AppData/"+p.relative_to(external).as_posix(),p.stat().st_size,p.stat().st_mtime_ns))
        if not snapshot: raise ValueError("Aucun fichier à sauvegarder.")
        if shutil.disk_usage(target.parent).free < sum(x[2] for x in snapshot)+32*1024**2:
            raise ValueError("Espace disque insuffisant pour une copie de secours.")
        with zipfile.ZipFile(temp,"w",zipfile.ZIP_DEFLATED,compresslevel=3,allowZip64=True) as z:
            for p,name,size,mtime in snapshot:
                write_snapshot_entry(z,p,name,mtime)
                if (p.stat().st_size,p.stat().st_mtime_ns)!=(size,mtime): raise ValueError("Un fichier a été modifié pendant la sauvegarde.")
        with zipfile.ZipFile(temp) as z:
            if z.testzip() is not None or len(z.infolist()) != len(snapshot):
                raise ValueError("La vérification de l’archive a échoué.")
        os.replace(temp,target)
        return sum(x[2] for x in snapshot)
    finally:temp.unlink(missing_ok=True)

def cold_archive(shelf,m):
    ensure_idle(shelf,m["id"])
    if m["status"]!="Terminé":raise ValueError("Seuls les mods terminés peuvent être compressés.")
    folder=shelf.moddir(m["id"]); target=folder/COLD
    if target.exists():raise ValueError("Une archive existe déjà. Restaure-la avant de recommencer.")
    if not (folder/"payload").is_dir():raise ValueError("Fichiers du mod absents.")
    original=verified_zip(folder,ROOTS,target)
    # First rename both directories. If either rename fails, rollback the first.
    moved=[]
    try:
        for name in ROOTS:
            p=folder/name
            if p.exists():
                temp=folder/(".cold-"+name+"-"+uuid.uuid4().hex)
                p.rename(temp);moved.append((p,temp))
    except OSError:
        for p,temp in reversed(moved):temp.rename(p)
        target.unlink(missing_ok=True);raise
    # Verified ZIP stays authoritative even if cleanup of redundant files fails.
    for p,temp in moved:shutil.rmtree(temp,ignore_errors=True)
    return {"saved_bytes":max(0,original-target.stat().st_size),"archive_bytes":target.stat().st_size}

def storage_path(folder):
    """Use extended Windows paths only for internal file operations.
    Keep the normal form for library metadata, process launches and Explorer.
    Never resolve junctions here. Callers must still validate each component.
    """
    folder=Path(folder)
    if os.name!="nt":return folder
    if ".." in folder.parts:raise ValueError("Invalid storage path")
    path=str(folder.absolute())
    if path.startswith("\\\\?\\"):return Path(path)
    if path.startswith("\\\\.\\"):raise ValueError("Invalid device path")
    if path.startswith("\\\\"):return Path("\\\\?\\UNC\\"+path[2:])
    if not re.match(r"^[A-Za-z]:\\",path):raise ValueError("Invalid storage path")
    return Path("\\\\?\\"+path)


def restore(shelf,m):
    folder=storage_path(shelf.moddir(m["id"])); target=folder/COLD
    if not target.is_file():return
    if any((folder/n).exists() for n in ROOTS):
        raise ValueError("Dossiers et archive présents simultanément. Conserve les deux, vérifie le dossier du mod avant restauration.")
    stage=folder/(".restore-"+uuid.uuid4().hex);stage.mkdir()
    moved=[]
    try:
        with zipfile.ZipFile(target) as z:
            entries=z.infolist()
            if sum(i.file_size for i in entries)+32*1024**2 > shutil.disk_usage(folder).free:raise ValueError("Espace disque insuffisant pour restaurer le mod.")
            seen=set()
            reserved={"CON","PRN","AUX","NUL","CONIN$","CONOUT$"}|{prefix+n for prefix in ("COM","LPT") for n in "123456789¹²³"}
            for info in entries: 
                name=info.filename
                p=PurePosixPath(name)
                if (not p.parts or p.parts[0] not in ROOTS or len(p.parts)<2 or "\\" in name
                    or any(x in (".","..") or x.endswith((".", " ")) or re.search(r'[<>:"|?*\x00-\x1f]',x) for x in p.parts)
                    or any(x.split(".")[0].rstrip(" ").upper() in reserved or len(x.encode("utf-16-le"))//2>255 for x in p.parts)
                    or stat.S_ISLNK(info.external_attr>>16) or str(p).casefold() in seen):
                    raise ValueError("Archive locale incompatible : restauration annulée.")
                seen.add(str(p).casefold())
                dst=stage.joinpath(*p.parts)
                if info.is_dir():dst.mkdir(parents=True,exist_ok=True)
                else:
                    dst.parent.mkdir(parents=True,exist_ok=True)
                    with z.open(info) as src,dst.open("xb") as out:shutil.copyfileobj(src,out,1024*1024)
                    restore_mtime(info,dst)
        if not (stage/"payload").is_dir():raise ValueError("Archive incomplète.")
        for n in ROOTS:
            if (stage/n).exists():
                (stage/n).rename(folder/n);moved.append(n)
        target.unlink()
    except Exception:
        for n in reversed(moved):
            if (folder/n).exists():(folder/n).rename(stage/n)
        raise
    finally:shutil.rmtree(stage,ignore_errors=True)

def backup(shelf,include_renpy=False):
    ensure_idle(shelf)
    folder=shelf.root/"backups";folder.mkdir(exist_ok=True)
    target=folder/("DokiShelf-"+dt.datetime.now().strftime("%Y%m%d-%H%M%S")+"-"+uuid.uuid4().hex[:6]+".zip")
    shelf.save()
    external=None
    if include_renpy:
        if os.name!="nt" or not os.environ.get("APPDATA"):raise ValueError("Dossier AppData disponible sous Windows uniquement.")
        external=Path(os.environ["APPDATA"])/"RenPy"
        if not external.is_dir():raise ValueError("Le dossier AppData/RenPy est introuvable.")
    verified_zip(shelf.root,["library.json","mods","base","sessions"],target,external)
    return {"file":str(target),"bytes":target.stat().st_size}

def details(shelf, result, rows, catalog):
    d=studio(shelf);mods=result["mods"];byid={m["id"]:m for m in mods}
    groups=collections.defaultdict(list);sources=collections.defaultdict(list)
    for m in mods:
        key=m.get("metadata",{}).get("catalog_id") or discovery.norm(m["title"])
        groups[key].append(m["id"])
        sources[discovery.norm(m["title"])].append(m["id"])
        folder=shelf.moddir(m["id"])
        m["archived"]=(folder/COLD).is_file() and not (folder/"payload").exists()
        if m["archived"]:m["ready"]=True
        m["diagnosis"]=diagnose(shelf,m)
        m["mod_update"]=update_info(m,discovery.match_mod(m,catalog))
        ss=folder/"screenshots"
        m["screenshots"]=[p.name for p in sorted(ss.glob("*.png"),reverse=True)[:100] if re.fullmatch(r"[a-f0-9]{32}\.png",p.name)] if ss.is_dir() else []
    days=collections.defaultdict(int);year=collections.defaultdict(lambda:{"seconds":0,"sessions":0,"mods":set()})
    for r in rows:
        day=dt.datetime.fromtimestamp(r["started"]).date()
        if r.get("seconds",0)>0:
            days[day.isoformat()]+=r["seconds"]
            y=year[str(day.year)];y["seconds"]+=r["seconds"];y["sessions"]+=1;y["mods"].add(r["mod_id"])
    for m in mods:
        completed=str(m.get("personal",{}).get("completed_date",""))
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}",completed):year[completed[:4]]
    years={k:{**v,"mods":len(v["mods"]),"completed":sum(str(m.get("personal",{}).get("completed_date","")).startswith(k+"-") for m in mods)} for k,v in year.items()}
    duplicates=list({tuple(sorted(v)) for v in list(groups.values())+list(sources.values()) if len(v)>1})
    result["studio"]={**d,"duplicates":sorted(duplicates),"days":dict(days),"years":years,"cache":cache_info(shelf.root),
        "longest_session":max((r.get("seconds",0) for r in rows),default=0),
        "manual_sessions":[r for r in rows if r.get("manual") is True][:1000],
        "collections":[{**c,"mods":[x for x in c["mods"] if x in byid]} for c in d["collections"]],
        "queue":[x for x in d["queue"] if x in byid]}
    return result

def cache_info(root):
    folder=root/"download-cache"
    if not folder.is_dir():return {"bytes":0,"files":0}
    files=list(folder.glob("*.part"))
    sizes=[];entries=[]
    for p in files:
        try:
            size=p.stat().st_size;sizes.append(size)
            d=discovery.load_json(p.with_suffix(".json"),{})
            url=d.get("url","")
            if discovery.clean_url(url) and hashlib.sha256(url.encode()).hexdigest()==p.stem and size>0:
                entries.append({"url":url,"title":d.get("title",""),"filename":d.get("filename",""),"catalog_id":d.get("catalog_id",""),"complete":bool(d.get("complete")),"bytes":size})
        except (OSError,ValueError,TypeError):pass
    return {"bytes":sum(sizes),"files":len(sizes),"entries":entries[:20]}

def apply(shelf, form):
    action=form.get("action");mid=form.get("id")
    d=studio(shelf)
    if action=="backup":return backup(shelf,form.get("include_renpy") is True)
    if action=="cache-clear":
        ensure_idle(shelf);shutil.rmtree(shelf.root/"download-cache",ignore_errors=True);return {}
    if action=="collection-create":
        name=str(form.get("name","")).strip()[:80]
        if not name or len(d["collections"])>=100:raise ValueError("Nom vide ou limite de collections atteinte.")
        d["collections"].append({"id":uuid.uuid4().hex,"name":name,"mods":[]})
    elif action.startswith("collection-"):
        c=next((c for c in d["collections"] if c["id"]==form.get("collection")),None)
        if not c:raise ValueError("Collection introuvable.")
        if action=="collection-remove":d["collections"].remove(c)
        elif action=="collection-rename":
            name=str(form.get("name","")).strip()[:80]
            if not name:raise ValueError("Nom vide.")
            c["name"]=name
        elif action=="collection-toggle":
            shelf.record(mid)
            if mid in c["mods"]:c["mods"].remove(mid)
            else:c["mods"].append(mid)
        else:raise ValueError("Action inconnue.")
    elif action=="manual-remove":
        if not ID.fullmatch(str(mid)):raise ValueError("Session invalide.")
        folder=shelf.root/"sessions"/mid
        r=enhanced.read_json(folder/"session.json",{}) or {}
        if r.get("manual") is not True:raise ValueError("Seules les sessions manuelles peuvent être supprimées.")
        shutil.rmtree(folder)
    elif action=="tournament":
        ids=form.get("remaining",[]);winners=form.get("winners",[])
        if not isinstance(ids,list) or not isinstance(winners,list) or len(ids)+len(winners)>500 or len(set(ids+winners))!=len(ids+winners):raise ValueError("Tournoi invalide.")
        for x in ids+winners:shelf.record(x)
        d["tournament"]={"remaining":ids,"winners":winners}
    else:
        m=shelf.record(mid)
        if action=="queue-toggle":
            if mid in d["queue"]:d["queue"].remove(mid)
            else:d["queue"].append(mid)
        elif action=="queue-move":
            q=d["queue"]
            if mid in q:
                i=q.index(mid);j=i+(-1 if form.get("direction")=="up" else 1)
                if 0<=j<len(q):q[i],q[j]=q[j],q[i]
        elif action=="character-tier":
            char=form.get("character");tier=form.get("tier")
            if char not in CHARACTERS or not character_matches(m,char):raise ValueError("Personnage invalide.")
            if tier is not None and tier not in {t["id"] for t in shelf.state["tiers"]}:raise ValueError("Tier invalide.")
            d["character_tiers"].setdefault(char,{})[mid]=tier
        elif action=="manual-time":
            minutes=form.get("minutes")
            if type(minutes) is not int or not 1<=minutes<=1440:raise ValueError("Entre 1 et 1440 minutes.")
            day=dt.date.fromisoformat(str(form.get("date")))
            if day>dt.date.today():raise ValueError("La date est dans le futur.")
            now=dt.datetime.combine(day,dt.time(12)).timestamp()
            folder=shelf.root/"sessions"/uuid.uuid4().hex;folder.mkdir(parents=True)
            enhanced.atomic_json(folder/"session.json",{"mod_id":mid,"title":m["title"],"started":now,"ended":now+minutes*60,"seconds":minutes*60,"status":"finished","hook_status":"Ajout manuel","manual":True})
        elif action=="archive":return cold_archive(shelf,m)
        elif action=="restore":ensure_idle(shelf,mid);restore(shelf,m)
        elif action=="capture":
            if type(form.get("enabled")) is not bool:raise ValueError("Réglage invalide.")
            m["capture"]=form["enabled"]
        elif action=="banner-remove":
            for ext in ("png","jpg","webp"):(shelf.moddir(mid)/("banner."+ext)).unlink(missing_ok=True)
            m.pop("banner",None);m.pop("banner_rev",None)
        else:raise ValueError("Action inconnue.")
    shelf.save()
    return {}
