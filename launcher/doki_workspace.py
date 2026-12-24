"""Atomic, versioned profile preferences. Library data never leaves its existing profile."""
import copy,json,re,os,uuid,shutil,time

def _publish(dest,raw,verify=False):
    temp=dest.with_name("library-"+uuid.uuid4().hex+".tmp")
    try:
        with temp.open("xb") as f:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        if verify and temp.read_bytes()!=raw:
            raise ValueError("Copie incomplète")
        for delay in (.04,.10,.25,.5,None):
            try:
                os.replace(temp,dest)
                return
            except PermissionError:
                if delay is None:raise
                time.sleep(delay)
    finally:
        temp.unlink(missing_ok=True)

def write_library(lib,state):
    _publish(lib,json.dumps(state,ensure_ascii=False,indent=2).encode("utf-8"))

def before_update(lib):
    # Keep one verified checkpoint next to the library, outside program rollback.
    raw=lib.read_bytes()
    data=json.loads(raw)
    if not isinstance(data,dict) or not all(isinstance(data.get(k),list) for k in ("mods","tiers")):
        raise ValueError("Bibliothèque incompatible.")
    _publish(lib.with_name("library.before-update.json"),raw,verify=True)

def validate(data,depth=0):
    if depth>20:raise ValueError("JSON trop imbriqué")
    if isinstance(data,dict):
        for k,v in data.items():
            if k in ("__proto__","constructor","prototype") or len(k)>400:raise ValueError("Clé refusée")
            validate(v,depth+1)
    if isinstance(data,list):
        for v in data:validate(v,depth+1)

def put(s,form):
    key=form.get("key")
    if not isinstance(key,str) or not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]{0,62}",key) or key in ("constructor","prototype"):
        raise ValueError("Clé refusée")
    value=form["value"]
    validate(value)
    if len(json.dumps(value,ensure_ascii=False,allow_nan=False).encode())>512000:raise ValueError("500 Ko maximum")
    prev=s.state.get("workspace31",{})
    data=dict(prev)
    if value is None:data.pop(key,None)
    else:data[key]=value
    if len(data)>100 or len(json.dumps(data,ensure_ascii=False).encode())>5*1024**2:raise ValueError("5 Mo maximum")
    s.state["workspace31"]=data
    try:s.save()
    except Exception:
        s.state["workspace31"]=prev
        raise
    return {"ok":True}

def backup(lib,name="library.pre-3.1.json"):
    dest=lib.with_name(name)
    if dest.exists() or not lib.exists():return
    _publish(dest,lib.read_bytes(),verify=True)

def journal_aliases(s,catalog,match):
    # Only fields involved in matching affect these links. Catalog updates
    # restart the process. Sheet and local overrides may change while it runs.
    def fields(m):
        return (m.get("id"),m.get("title"),m.get("source"),
                (m.get("metadata") or {}).get("catalog_id"),tuple(m.get("aliases") or ()))
    signature=(tuple(map(fields,s.state["mods"])),
               tuple(map(fields,s.state.get("catalog_extra",[]))),
               tuple((k,fields(v)) for k,v in s.state.get("sheet_cache",{}).items() if k.startswith("sync-")))
    previous=getattr(s,"_journal_aliases",None)
    if not previous or previous[0]!=signature:
        s._journal_aliases=(signature,combine(s,catalog(s.state),match))
    return s._journal_aliases[1]

def combine(s,rows,match):
    # Link only explicit or unambiguous matches, keep local annotations untouched.
    j=s.state.get("journal3",{})
    marks=j.get("marks",{})
    aliases={}
    for m in s.state["mods"]:
        hit=match(m,rows)
        if hit:aliases[m["id"]]=hit["id"]
    return aliases

def linked_patch(s,form,patch,error,aliases):
    key=form.get("key")
    mid=form.get("id")
    if not isinstance(mid,str) or key not in ("fav","wish","tags","content","language","date","compare"):
        return patch(s,form,error)
    original=s.state.get("journal3",{})
    group=aliases.get(mid,mid)
    ids=[k for k,v in aliases.items() if v==group]
    if not ids:return patch(s,form,error)
    proposed=copy.deepcopy(original)
    marks=proposed.setdefault("marks",{})
    for k in ids:
        if k in marks:marks[k].pop(key,None)
    s.state["journal3"]=proposed
    try:return patch(s,{**form,"id":group},error)
    except Exception:
        s.state["journal3"]=original
        raise

def latest_game_save(s,mid):
    """Read only a screenshot from a local Ren'Py save. No state deserialization."""
    import base64,zipfile,struct,itertools,zlib
    from doki_vault import regular
    try:
        folder=regular(s.vault.saves(s,mid)/"saves")
        paths=[regular(p) for p in itertools.islice(folder.iterdir(),2000) if p.suffix.lower()==".save" and p.is_file()]
        if not paths:return {}
        item=max(paths,key=lambda p:p.stat().st_mtime_ns)
        info={"name":item.name[:160],"time":int(item.stat().st_mtime)}
        if item.stat().st_size>32*1024**2:return info
        try:
            with zipfile.ZipFile(item) as z:
                image=z.getinfo("screenshot.png")
                if image.file_size>2*1024**2 or image.flag_bits&1 or image.compress_type not in (0,8):return info
                with z.open(image) as f:raw=f.read(2*1024**2+1)
                if raw[:8]==b"\x89PNG\r\n\x1a\n" and raw[12:16]==b"IHDR" and len(raw)>=24 and all(0<n<=4096 for n in struct.unpack(">II",raw[16:24])):
                    info["image"]="data:image/png;base64,"+base64.b64encode(raw).decode("ascii")
        except (KeyError,OSError,zipfile.BadZipFile,RuntimeError,ValueError,zlib.error):pass
        return info
    except (OSError,ValueError):return {}

