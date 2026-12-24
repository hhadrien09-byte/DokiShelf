"""Optional DokiShelf enhancements: independent session records and local IPC."""
import hashlib
import functools
import json
import ntpath
import os
import re
import shutil
import struct
import subprocess
import sys
import threading
import time
import uuid
import urllib.parse
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
# Legacy gameplay tracking remains disabled. The menu only signals a return.
FEATURES = {"crash_reports": True, "discord": False}
RETIRED_FEATURES = {"autosave", "quit_save", "last_choice", "progress"}
IDENT = re.compile(r"[a-f0-9]{32}")
HOOK = "zz_dokishelf_enhanced_17"
MARKER = b"# DokiShelf Enhanced 1.7 - managed file"
SESSION_CONFIG = ".dokishelf-enhanced-session-17.json"
CONFIG_MARKER = "DokiShelf Enhanced session"
LOG_LIMIT = 256 * 1024
HEARTBEAT = 5
STALE = 90

def atomic_json(path, data):
    path = Path(path)
    tmp = path.with_name(path.name + "." + uuid.uuid4().hex + ".tmp")
    try:
        tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        # Windows readers may briefly deny replacing a file they hold open.
        for delay in (0,.005,.015,.04,.08,.16):
            if delay:time.sleep(delay)
            try:
                os.replace(tmp, path)
                break
            except PermissionError:
                if delay==.16:raise
    finally:
        tmp.unlink(missing_ok=True)

def read_json(path, default=None):
    try:
        if path.stat().st_size > 4 * 1024 * 1024:
            return default
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else default
    except (OSError, ValueError):
        return default

DISCORD_APP_ID="1584367181867524136"
# Set to the official HTTPS landing page once published.
DOWNLOAD_URL="https://hhadrien09-byte.github.io/DokiShelf/#download"

def private_session(state):
    return state.get("journal3",{}).get("offline") or state.get("workspace31",{}).get("private40")

def library_presence(state,busy):
    if busy or private_session(state):return None
    cfg=settings(state)
    if not cfg["discord"] or not cfg["rpc"]["show_library"]:return None
    return (cfg["discord_id"],state.get("journal3",{}).get("lang","en"),cfg["rpc"]["show_button"])

def monitor_library(shelf, shutdown):
    active=None
    worker=None
    stop=threading.Event()
    try:
        while not shutdown.wait(1):
            with shelf.lock:
                target=library_presence(shelf.state,shelf.processes or shelf.live_sessions is None or shelf.live_sessions or time.monotonic()-shelf.last_seen>60)
            if worker and (target!=active or not worker.is_alive()):
                stop.set()
                if worker.is_alive():continue
                worker=None
            if target and not worker:
                active=target
                client,lang,buttons=target
                stop=threading.Event()
                cfg={"library":True,"lang":lang,"show_button":buttons}
                worker=threading.Thread(target=discord_loop,args=(None,"DokiShelf",time.time(),client,stop,cfg),daemon=True)
                worker.start()
    finally:
        stop.set()
        if worker:worker.join(.4)

def add_download(activity,config):
    url=public_link(DOWNLOAD_URL)
    if url and len(url)<=512 and config.get("show_button",True):
        label="Télécharger DokiShelf" if config.get("lang")=="fr" else "Download DokiShelf"
        buttons=activity.setdefault("buttons",[])
        if not any(b["url"]==url for b in buttons):buttons.append({"label":label,"url":url})
    return activity

RPC_DEFAULTS = {
    "show_library":False,
    "art_mode":"auto","fallback_image":"","small_image":"",
    "details":"{mod}","state":"DDLC • {total}",
    "show_total":True,"show_session":True,"show_button":True,
    "button_label":"Télécharger le mod"}
def public_link(value):
    value=str(value or "").strip()[:2048]
    try:
        p=urllib.parse.urlsplit(value)
        if p.scheme=="https" and p.hostname and not p.username and not p.password and p.port in (None,443) and p.hostname.lower() not in ("localhost","127.0.0.1") and not p.hostname.lower().endswith((".local",".localhost")):
            return value
    except ValueError:pass
    return ""

def asset_value(value):
    value=str(value or "").strip()
    if not value:return ""
    if re.fullmatch(r"[a-zA-Z0-9_-]{1,128}",value):return value
    link=public_link(value)
    if link:return link
    raise ValueError("Indique une clé d’asset Discord ou une URL HTTPS publique, pas un fichier local.")

def validate_rpc(fields):
    if not isinstance(fields,dict):raise ValueError("Réglages Discord invalides.")
    result={}
    if "art_mode" in fields:
        if fields["art_mode"] not in ("auto","app","custom"):raise ValueError("Mode d’image Discord inconnu.")
        result["art_mode"]=fields["art_mode"]
    for k in ("fallback_image","small_image"):
        if k in fields:result[k]=asset_value(fields[k])
    for k in ("details","state","button_label"):
        if k in fields:
            result[k]=str(fields[k] or "").strip()[:(32 if k=="button_label" else 128)]
    for k in ("show_total","show_session","show_button","show_library"):
        if k in fields:
            if type(fields[k]) is not bool:raise ValueError("Réglage Discord invalide.")
            result[k]=fields[k]
    return result

def validate_mod_rpc(fields):
    if not isinstance(fields,dict):raise ValueError("Réglages Discord du mod invalides.")
    out={}
    if "image" in fields:out["image"]=asset_value(fields["image"])
    if "link" in fields:
        out["link"]=public_link(fields["link"])
        if fields["link"] and not out["link"]:raise ValueError("Lien Discord HTTPS invalide.")
    return out

def settings(state):
    result = dict(FEATURES)
    stored = state.get("enhanced") or {}
    for key in FEATURES:
        if type(stored.get(key)) is bool:
            result[key] = stored[key]
    result["discord_id"] = str(stored.get("discord_id") or DISCORD_APP_ID)
    rpc=dict(RPC_DEFAULTS)
    try:rpc.update(validate_rpc(stored.get("rpc",{})))
    except ValueError:pass
    if "button_label" not in (stored.get("rpc") or {}) and state.get("journal3",{}).get("lang","en")!="fr":
        rpc["button_label"]="Discover this mod"
    result["rpc"]=rpc
    return result

def options(state, mod):
    result = settings(state)
    override = mod.get("enhanced") or {}
    for k in FEATURES:
        if type(override.get(k)) is bool:
            result[k] = override[k]
    return result

def presence_config(config,mod,total_seconds):
    rpc=dict(RPC_DEFAULTS);rpc.update(config.get("rpc",{}))
    d=mod.get("metadata",{}) or {};custom=mod.get("rpc",{}) or {}
    fallback=rpc.get("fallback_image","")
    image=""
    try:
        if rpc["art_mode"]=="auto":image=asset_value(custom.get("image","") or d.get("art_url","") or fallback)
        elif rpc["art_mode"]=="custom":image=asset_value(fallback)
    except ValueError:image=""
    return {**rpc,"lang":config.get("lang","en"),"image":image,"known_art":bool(custom.get("image") or d.get("art_url")),"custom_image":bool(custom.get("image")),"mod_page":public_link(d.get("page","")),
            "link":public_link(custom.get("link","") or d.get("page","")),"total_seconds":max(0,int(total_seconds))}

def short_time(seconds):
    seconds=max(0,int(seconds))
    return (str(seconds//3600)+" h "+str(seconds%3600//60).zfill(2)+" min") if seconds>=3600 else str(seconds//60)+" min"

def render_template(template,title,total,session,show_total,show_session):
    return str(template).replace("{mod}",title).replace("{total}",("Total : "+short_time(total)) if show_total else "").replace("{session}",("Session : "+short_time(session)) if show_session else "").strip(" •·|-")[:128]

def make_activity(title,started,config,now=None,minimal=False):
    if config.get("library"):
        activity={"details":"Parcourt la bibliothèque" if config.get("lang")=="fr" else "Browsing the library","instance":False}
        return activity if minimal else add_download(activity,config)
    now=time.time() if now is None else now
    elapsed=max(0,int(now-started));total=max(0,int(config.get("total_seconds",0)))+elapsed
    show_total=config.get("show_total",True);show_session=config.get("show_session",True)
    details=render_template(config.get("details","{mod}"),title,total,elapsed,show_total,show_session)
    state=render_template(config.get("state","DDLC • {total}"),title,total,elapsed,show_total,show_session)
    templates=config.get("details","")+config.get("state","")
    if show_total and "{total}" not in templates:
        state=(state+" • Total : "+short_time(total)).strip(" •")[:128]
    activity={"details":details or title[:128],"state":state or "DDLC • DokiShelf","instance":False}
    if show_session:activity["timestamps"]={"start":int(started)}
    if minimal:return activity
    assets={}
    if config.get("image"):assets.update(large_image=config["image"],large_text=title[:128])
    if config.get("small_image"):assets.update(small_image=config["small_image"],small_text="DokiShelf")
    if assets:activity["assets"]=assets
    if config.get("show_button",True) and config.get("link") and len(config["link"])<=512:
        activity["buttons"]=[{"label":(config.get("button_label") or "Télécharger le mod")[:32],"url":config["link"][:512]}]
    return add_download(activity,config)

def is_owned_compiled(path):
    """Recognize orphaned DokiShelf bytecode without deserializing/executing it."""
    try:
        if path.is_symlink() or path.stat().st_size > 4 * 1024 * 1024:
            return False
        data = path.read_bytes()
        if data.startswith(b"RENPY RPC2"):
            offset = 10
            payload = None
            while offset + 12 <= len(data):
                slot, start, length = struct.unpack_from("<III", data, offset)
                offset += 12
                if slot == 0:
                    break
                if slot == 1 and 0 <= start < len(data) and 0 < length <= len(data) - start:
                    payload = data[start:start+length]
                    break
            if payload is None:
                return False
        else:
            payload = data
        decompressor = zlib.decompressobj()
        raw = decompressor.decompress(payload, 16 * 1024 * 1024)
        return bool(decompressor.eof and
                    b"dokishelf_enhanced_panel" in raw and b"DOKISHELF_ENHANCED" in raw)
    except (OSError, ValueError, zlib.error, struct.error):
        return False

def cleanup_game(game):
    """Delete only the previous DokiShelf script, compiled twin, and session marker."""
    result = {"removed": 0, "warnings": []}
    if not game.is_dir():
        return result
    target = game / (HOOK + ".rpy")
    compiled = game / (HOOK + ".rpyc")
    marker = game / SESSION_CONFIG
    try:
        owned_source = False
        if target.is_file() and not target.is_symlink():
            with target.open("rb") as file:
                owned_source = file.read(len(MARKER)) == MARKER
        # The source marker proves ownership of its own compiled twin. If the
        # source is gone, identify the compiled file by its unique constants.
        if compiled.exists():
            if not compiled.is_symlink() and (owned_source or (not target.exists() and is_owned_compiled(compiled))):
                compiled.unlink()
                result["removed"] += 1
            else:
                result["warnings"].append("Script compilé du même nom non identifié (conservé)")
        if owned_source:
            target.unlink()
            result["removed"] += 1
        elif target.exists():
            result["warnings"].append("Script du même nom non identifié (conservé)")
        if marker.is_file() and not marker.is_symlink():
            staged = read_json(marker, {}) or {}
            if staged.get("marker") == CONFIG_MARKER:
                marker.unlink()
                result["removed"] += 1
    except OSError as exc:
        result["warnings"].append("Retrait impossible : " + str(exc))
    return result

def bounded_file(path):
    try:
        with path.open("rb") as f:
            f.seek(0, 2)
            size = f.tell()
            f.seek(max(0, size - LOG_LIMIT))
            return f.read(LOG_LIMIT)
    except OSError:
        return b""

def fingerprint(path):
    try:
        s = path.stat()
        return (s.st_mtime_ns, s.st_size, hashlib.sha256(bounded_file(path)).hexdigest())
    except OSError:
        return None

def crash_artifacts(folder, before, report, exit_code, error=None):
    """Never include saves or scan outside the launched game's directory."""
    changed = []
    for name in ("traceback.txt", "errors.txt"):
        p = folder / name
        if fingerprint(p) is not None and fingerprint(p) != before.get(name):
            changed.append(name)
    if not (changed or exit_code not in (0, None) or error):
        return False
    report.mkdir(exist_ok=True)
    for name in changed + ["log.txt"]:
        data = bounded_file(folder / name)
        if data:
            (report / name).write_bytes(data)
    if error:
        (report / "launch-error.txt").write_text(str(error), encoding="utf-8")
    (report / "summary.txt").write_text(
        "DokiShelf – diagnostic local\nCode de sortie : %s\nFichiers nouveaux/modifiés : %s\n" %
        (exit_code, ", ".join(changed) or "aucun"), encoding="utf-8")
    return True

@functools.lru_cache(maxsize=384)
def _session_file44(path,stamp,size,inode):
    return read_json(path)

def _session_record44(path):
    # Workers publish through atomic replacement. Never share a mutable
    # record with statistics, which adds derived fields to each result.
    try:
        st=path.stat()
        if st.st_size>16384:return read_json(path)
        row=_session_file44(path,st.st_mtime_ns,st.st_size,st.st_ino)
        return dict(row) if row else None
    except OSError:return None

def session_rows(root):
    now = time.time()
    folder = root / "sessions"
    rows = []
    if not folder.is_dir():
        return rows
    for p in folder.iterdir():
        if not p.is_dir() or not IDENT.fullmatch(p.name):
            continue
        row = _session_record44(p / "session.json")
        if not row or not IDENT.fullmatch(str(row.get("mod_id", ""))):
            continue
        if row.get("status") in ("starting", "running") and now - row.get("heartbeat", 0) > STALE:
            row["status"] = "interrupted"
            row["ended"] = row.get("heartbeat", row.get("started"))
        row["id"] = p.name
        telemetry = read_json(p / "telemetry.json", {}) or {}
        row["dialogues"] = max(0, int(telemetry.get("dialogues", 0)))
        row["choices"] = max(0, int(telemetry.get("choices", 0)))
        row["saves"] = max(0, int(telemetry.get("saves", 0)))
        row["hook_status"] = str(telemetry.get("status", row.get("hook_status", "")))[:200]
        if telemetry:
            version = telemetry.get("hook_version", "1.7")
            interactions = int(telemetry.get("interactions", 0))
            row["hook_status"] = "Ren’Py " + str(version) + " · " + row["hook_status"]
            if version != "1.7":
                row["hook_status"] += " · " + str(interactions) + " interactions"
                if telemetry.get("menu_detected"):
                    row["hook_status"] += " · Menu détecté"
            if telemetry.get("error"):
                row["hook_status"] += " · " + str(telemetry["error"])[:200]
        elif row["hook_status"].startswith("Activé") and (row["status"] not in ("starting", "running") or now-row["started"] >= 15):
            row["hook_status"] = "Ren’Py : module non détecté (aucune donnée)"
        row["discord_status"] = (read_json(p / "presence.json", {}) or {}).get("status", "")
        rows.append(row)
    return sorted(rows, key=lambda x: x["started"], reverse=True)

ACHIEVEMENTS = [
    ("first", "Premier chapitre", "Terminer 1 mod", "finished", 1),
    ("ten", "Collectionneur", "Terminer 10 mods", "finished", 10),
    ("twentyfive", "Grand lecteur", "Terminer 25 mods", "finished", 25),
    ("fifty", "Vétéran du club", "Terminer 50 mods", "finished", 50),
    ("hundred", "Légende du club", "Terminer 100 mods", "finished", 100),
    ("tenhours", "Une belle aventure", "Jouer 10 heures", "hours", 10*3600),
    ("fiftyhours", "Passionné", "Jouer 50 heures", "hours", 50*3600),
    ("hundredhours", "Cent heures de littérature", "Jouer 100 heures", "hours", 100*3600),
    ("sessions25", "Habitué du club", "Lancer 25 sessions", "sessions", 25),
    ("choices100", "Maître des décisions", "Voir 100 choix", "choices", 100),
]
def statistics(state, rows):
    # Existing play_seconds is the historical total before this version.
    total = sum(max(0, m.get("play_seconds", 0)) for m in state["mods"])
    total += sum(max(0, r.get("seconds", 0)) for r in rows)
    per_mod = {}
    for r in rows:
        per_mod[r["mod_id"]] = per_mod.get(r["mod_id"], 0) + max(0, r.get("seconds", 0))
    finished = set(state.get("finished_mods", []))
    finished.update(m["id"] for m in state["mods"] if m["status"] == "Terminé")
    stats = {"hours": total, "finished": len(finished), "sessions": len(rows),
             "choices": sum(r["choices"] for r in rows), "dialogues": sum(r["dialogues"] for r in rows),
             "saves": sum(r["saves"] for r in rows), "crashes": sum(r.get("status") == "crash" for r in rows)}
    unlocked = dict(state.get("achievements", {}))
    achievements = []
    for key, title, description, metric, target in ACHIEVEMENTS:
        amount = stats[metric]
        if amount >= target and key not in unlocked:
            unlocked[key] = time.time()
        if metric == "choices" and key not in unlocked:
            continue
        achievements.append({"id": key, "title": title, "description": description,
                             "value": min(amount, target), "target": target,
                             "unlocked": unlocked.get(key), "metric": metric})
    changed = sorted(finished) != sorted(state.get("finished_mods", [])) or unlocked != state.get("achievements", {})
    if changed:
        state["finished_mods"] = sorted(finished)
        state["achievements"] = unlocked
    return stats, per_mod, achievements, changed

class ReadyWorker:
    """Keep one private, idle session monitor. No game is opened on warmup."""
    def __init__(self):
        self.lock=threading.Lock()
        self.proc=None
        self.closed=False
    def warm(self):
        if os.name!="nt":return
        def start():
            with self.lock:
                if self.closed or self.proc is not None:return
                try:
                    program=Path(sys.executable).with_name("python.exe")
                    if not program.is_file():return
                    self.proc=subprocess.Popen([str(program),"-B","-S",str(HERE/"enhanced.py"),"--standby"],
                        cwd=HERE,stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP|subprocess.DETACHED_PROCESS)
                except OSError:pass
        threading.Thread(target=start,daemon=True).start()
    def take(self,folder,exe,config):
        with self.lock:
            proc,self.proc=self.proc,None
        if proc is None:return None
        try:
            if proc.poll() is not None:return None
            packet=json.dumps([str(folder),str(exe),config],ensure_ascii=True).encode("ascii")
            if len(packet)>65534:return None
            proc.stdin.write(packet+b"\n")
            proc.stdin.flush()
            return proc
        except OSError:return None
        finally:
            try:proc.stdin.close()
            except OSError:pass
    def close(self):
        with self.lock:
            self.closed=True
            if self.proc is not None:
                try:self.proc.stdin.close()
                except OSError:pass
                self.proc=None

def create_session(root, mod, exe, config, hook_status, standby=None):
    folder = root / "sessions" / uuid.uuid4().hex
    folder.mkdir(parents=True)
    now = time.time()
    atomic_json(folder / "session.json", {"mod_id": mod["id"], "title": mod["title"],
          "started": now, "heartbeat": now, "seconds": 0, "status": "starting",
          "hook_status": hook_status,"game_embed":bool(config.get("game_embed"))})
    # Worker receives only its own config, never passes it to the game.
    env = os.environ.copy()
    env.pop("DOKISHELF_ENHANCED", None)
    worker_config = {k: config[k] for k in (*FEATURES, "discord_id", "presence", "capture","game_embed","panel_lang","resume40") if k in config}
    if standby is not None:
        ready=standby.take(folder,exe,worker_config)
        if ready is not None:return ready,folder
    env["DOKISHELF_WORKER_CONFIG"] = json.dumps(worker_config, ensure_ascii=True)
    args = [sys.executable, "-S", str(HERE / "enhanced.py"), "--worker", str(folder), str(exe)]
    flags = 0
    if os.name == "nt":
        flags = subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS
    try:
        proc = subprocess.Popen(args, cwd=str(HERE), env=env, creationflags=flags,
                                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError as e:
        row = read_json(folder / "session.json")
        row.update(status="crash", ended=time.time(), error=str(e))
        atomic_json(folder / "session.json", row)
        raise
    return proc, folder

def send_frame(stream, op, payload):
    data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    stream.write(struct.pack("<II", op, len(data)) + data)

def read_frame(stream):
    def exact(n):
        buf = b""
        while len(buf) < n:
            block = stream.read(n-len(buf))
            if not block:
                raise IOError("Discord IPC disconnected")
            buf += block
        return buf
    op, size = struct.unpack("<II", exact(8))
    if size > 1024 * 1024:
        raise IOError("Discord IPC frame too large")
    return op, json.loads(exact(size).decode("utf-8"))

def discord_loop(folder, title, started, client_id, stop, presence=None):
    """Native desktop RPC; never requests account tokens or OAuth."""
    def status(value):
        if folder is None:return
        try:
            atomic_json(folder / "presence.json", {"status": value})
        except OSError:
            pass
    if not re.fullmatch(r"[0-9]{15,22}", client_id):
        status("Application ID manquant")
        return
    if os.name != "nt":
        status("Windows requis")
        return
    while not stop.is_set():
        stream = None
        try:
            for n in range(10):
                try:
                    stream = open(r"\\.\pipe\discord-ipc-" + str(n), "r+b", buffering=0)
                    break
                except OSError:
                    continue
            if stream is None:
                raise IOError("Discord desktop absent")
            send_frame(stream, 0, {"v": 1, "client_id": client_id})
            op, payload = read_frame(stream)
            if op != 1 or payload.get("evt") != "READY":
                raise IOError("Discord a refusé la connexion")
            cfg=dict(presence or {})
            # Unknown mods: resolve an original public thumbnail from the catalog page
            # in this background thread. No game files or local covers are uploaded.
            if cfg.get("art_mode")=="auto" and not cfg.get("known_art") and cfg.get("mod_page"):
                try:
                    import discovery
                    cfg["image"]=discovery.lookup_page(cfg["mod_page"]).get("art_url","") or cfg.get("fallback_image","")
                except Exception:cfg["image"]=cfg.get("fallback_image","")
            def publish(activity):
                send_frame(stream,1,{"cmd":"SET_ACTIVITY","args":{"pid":os.getpid(),"activity":activity},"nonce":uuid.uuid4().hex})
                op,payload=read_frame(stream)
                return op==1 and payload.get("evt")!="ERROR"
            if stop.is_set():return
            activity=make_activity(title,started,cfg)
            minimal=False
            if not publish(activity):
                # Older RPC implementations may reject custom assets/buttons.
                minimal=True
                if not publish(make_activity(title,started,cfg,minimal=True)):
                    raise IOError("Discord a refusé la présence")
            status("Connecté · mode simple" if minimal else "Connecté")
            while not stop.wait(15):
                if not publish(make_activity(title,started,cfg,minimal=minimal)):
                    raise IOError("Discord déconnecté")
            try:
                send_frame(stream, 1, {"cmd": "SET_ACTIVITY", "args": {"pid": os.getpid(),
                            "activity": None}, "nonce": uuid.uuid4().hex})
            except OSError:
                pass
        except (OSError, ValueError, TypeError):
            status("Discord indisponible")
        finally:
            if stream:
                stream.close()
        stop.wait(15)

# Ren'Py on Windows may use a small starter EXE that immediately launches the
# actual game executable in lib/windows-* (or a Python/Ren'Py runtime).
# Track only game/runtime executables in this mod's own installation folder,
# not any process with the same name elsewhere or the player's other mods.
def game_process_name(name, exe):
    low=ntpath.basename(name).casefold()
    base=ntpath.basename(str(exe)).casefold()
    return low in (base,re.sub(r"-(?:32|64)\.exe$",".exe",base)) or bool(re.fullmatch(r"(?:python(?:w|[0-9.]+)?|renpy(?:w)?|renpy-launcher)\.exe",low))

def game_process_path(path, exe):
    if not game_process_name(path,exe):return False
    root=ntpath.normcase(ntpath.abspath(ntpath.dirname(str(exe))))
    target=ntpath.normcase(ntpath.abspath(str(path)))
    main=ntpath.normcase(ntpath.abspath(str(exe)))
    if target==main:return True
    try:relative=ntpath.relpath(target,root)
    except ValueError:return False
    parts=relative.split("\\")
    return len(parts)>=2 and parts[0] in ("lib","renpy") and ".." not in parts

def windows_game_processes(exe):
    """Return {(PID, creation time): image basename} for this exact game folder.
    None indicates unavailable enumeration, not an empty process list.
    No WMI, external package, Python process console or game-script changes.
    """
    if os.name!="nt":return None
    import ctypes
    from ctypes import wintypes as w
    class PROCESSENTRY32W(ctypes.Structure):
        _fields_=[("dwSize",w.DWORD),("cntUsage",w.DWORD),("th32ProcessID",w.DWORD),
                  ("th32DefaultHeapID",ctypes.c_size_t),("th32ModuleID",w.DWORD),
                  ("cntThreads",w.DWORD),("th32ParentProcessID",w.DWORD),
                  ("pcPriClassBase",w.LONG),("dwFlags",w.DWORD),("szExeFile",w.WCHAR*260)]
    try:
        k=ctypes.WinDLL("kernel32",use_last_error=True)
        k.CreateToolhelp32Snapshot.argtypes=[w.DWORD,w.DWORD];k.CreateToolhelp32Snapshot.restype=w.HANDLE
        for fn in (k.Process32FirstW,k.Process32NextW):
            fn.argtypes=[w.HANDLE,ctypes.POINTER(PROCESSENTRY32W)];fn.restype=w.BOOL
        k.OpenProcess.argtypes=[w.DWORD,w.BOOL,w.DWORD];k.OpenProcess.restype=w.HANDLE
        k.CloseHandle.argtypes=[w.HANDLE];k.CloseHandle.restype=w.BOOL
        k.QueryFullProcessImageNameW.argtypes=[w.HANDLE,w.DWORD,w.LPWSTR,ctypes.POINTER(w.DWORD)];k.QueryFullProcessImageNameW.restype=w.BOOL
        k.GetProcessTimes.argtypes=[w.HANDLE,*([ctypes.POINTER(w.FILETIME)]*4)];k.GetProcessTimes.restype=w.BOOL
        snap=k.CreateToolhelp32Snapshot(0x00000002,0)
        if snap in (None,ctypes.c_void_p(-1).value):return None
        found={}
        try:
            e=PROCESSENTRY32W();e.dwSize=ctypes.sizeof(e)
            if not k.Process32FirstW(snap,ctypes.byref(e)):return None
            while True:
                if game_process_name(e.szExeFile,exe):
                    handle=k.OpenProcess(0x1000,False,e.th32ProcessID)
                    if handle:
                        try:
                            buf=ctypes.create_unicode_buffer(32768);length=w.DWORD(len(buf))
                            if k.QueryFullProcessImageNameW(handle,0,buf,ctypes.byref(length)) and game_process_path(buf.value,exe):
                                created,closed,kernel,user=(w.FILETIME() for _ in range(4))
                                if k.GetProcessTimes(handle,ctypes.byref(created),ctypes.byref(closed),ctypes.byref(kernel),ctypes.byref(user)):
                                    stamp=(int(created.dwHighDateTime)<<32)|int(created.dwLowDateTime)
                                    found[(int(e.th32ProcessID),stamp)]=ntpath.basename(buf.value)
                        finally:k.CloseHandle(handle)
                if not k.Process32NextW(snap,ctypes.byref(e)):break
        finally:k.CloseHandle(snap)
        return found
    except (OSError,ValueError,AttributeError):return None

def wait_game(proc,exe,baseline,start,publish,clock=time.monotonic,sleep=time.sleep,snapshot=windows_game_processes):
    """Return (exit code, counted seconds, runtime followed).
    Brief handoff grace is not counted after the last live process disappears.
    Snapshot unavailable -> stick to the normal direct-process wait.
    """
    if baseline is None:
        while True:
            try:return proc.wait(timeout=HEARTBEAT),int(clock()-start),False
            except subprocess.TimeoutExpired:publish(int(clock()-start),proc.pid,False)
    previous=set(baseline)
    last_alive=start;last_publish=start;seen_runtime=False;missing_since=None;published_pid=proc.pid
    while True:
        now=clock();exit_code=proc.poll()
        candidates=snapshot(exe)
        current={key:name for key,name in (candidates or {}).items() if key not in previous and key[0]!=proc.pid}
        active=exit_code is None or bool(current)
        if active:
            last_alive=now;missing_since=None
            if current:seen_runtime=True
            pid=next(iter(current))[0] if current else proc.pid
            if now-last_publish>=HEARTBEAT or pid!=published_pid:
                published_pid=pid
                publish(int(now-start),pid,seen_runtime);last_publish=now
        else:
            if missing_since is None:
                missing_since=now
                # Last positive poll is at most one second earlier.
                last_alive=now
            if now-missing_since>=(8 if not seen_runtime and missing_since-start<10 else 4):
                return None if seen_runtime else exit_code,int(last_alive-start),seen_runtime
        # Ren'Py's bootstrap often hands off to its runtime almost immediately.
        sleep(.08 if now-start<2 else 1)

def screenshot_png(width,height,bgrx):
    def chunk(tag,data):
        return struct.pack(">I",len(data))+tag+data+struct.pack(">I",zlib.crc32(tag+data)&0xffffffff)
    rows=[]
    for y in range(height):
        row=bgrx[y*width*4:(y+1)*width*4]
        rgb=bytearray(width*3);rgb[0::3]=row[2::4];rgb[1::3]=row[1::4];rgb[2::3]=row[0::4]
        rows.append(b"\0"+rgb)
    return b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",width,height,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(b"".join(rows),3))+chunk(b"IEND",b"")

def capture_game_window(pid,folder):
    """Only capture the client area of a visible foreground window owned by the tracked PID."""
    if os.name!="nt":return False
    import ctypes as c
    from ctypes import wintypes as w
    u=c.WinDLL("user32",use_last_error=True);g=c.WinDLL("gdi32",use_last_error=True)
    def sig(lib,name,restype,*args):
        f=getattr(lib,name);f.restype=restype;f.argtypes=args;return f
    handle=w.HANDLE;ptr=c.c_void_p
    foreground=sig(u,"GetForegroundWindow",handle)
    getpid=sig(u,"GetWindowThreadProcessId",w.DWORD,handle,c.POINTER(w.DWORD))
    rect=sig(u,"GetClientRect",w.BOOL,handle,c.POINTER(w.RECT))
    getdc=sig(u,"GetDC",handle,handle)
    releasedc=sig(u,"ReleaseDC",c.c_int,handle,handle)
    show=sig(u,"IsWindowVisible",w.BOOL,handle)
    iconic=sig(u,"IsIconic",w.BOOL,handle)
    printwindow=sig(u,"PrintWindow",w.BOOL,handle,handle,w.UINT)
    create=sig(g,"CreateCompatibleDC",handle,handle)
    bitmap=sig(g,"CreateCompatibleBitmap",handle,handle,c.c_int,c.c_int)
    select=sig(g,"SelectObject",handle,handle,handle)
    delobj=sig(g,"DeleteObject",w.BOOL,handle);deldc=sig(g,"DeleteDC",w.BOOL,handle)
    bits=sig(g,"GetDIBits",c.c_int,handle,handle,w.UINT,w.UINT,ptr,ptr,w.UINT)
    hwnd=foreground();owner=w.DWORD();getpid(hwnd,c.byref(owner))
    if not hwnd or owner.value!=pid or not show(hwnd) or iconic(hwnd):return False
    r=w.RECT()
    if not rect(hwnd,c.byref(r)):return False
    width,height=r.right-r.left,r.bottom-r.top
    if not (64<=width<=4096 and 64<=height<=2160):return False
    hdc=getdc(hwnd)
    if not hdc:return False
    dc=bmp=old=None
    try:
        dc=create(hdc);bmp=bitmap(hdc,width,height)
        if not dc or not bmp:return False
        old=select(dc,bmp)
        if not old:return False
        # PW_CLIENTONLY | PW_RENDERFULLCONTENT; never fall back to desktop BitBlt.
        if not printwindow(hwnd,dc,3):return False
        select(dc,old);old=None
        bmi=c.create_string_buffer(struct.pack("<IiiHHIIiiII",40,width,-height,1,32,0,width*height*4,0,0,0,0))
        data=c.create_string_buffer(width*height*4)
        if bits(hdc,bmp,0,height,data,bmi,0)!=height:return False
        getpid(hwnd,c.byref(owner))
        if foreground()!=hwnd or owner.value!=pid:return False
        raw=data.raw
        if not any(raw[i] or raw[i+1] or raw[i+2] for i in range(0,len(raw),4*max(1,width//32))):return False
        folder.mkdir(parents=True,exist_ok=True)
        existing=list(folder.glob("*.png"))
        if len(existing)>=100:return False
        target=folder/(uuid.uuid4().hex+".png");tmp=target.with_suffix(".tmp")
        try:tmp.write_bytes(screenshot_png(width,height,raw));os.replace(tmp,target)
        finally:tmp.unlink(missing_ok=True)
        return True
    finally:
        if old and dc:select(dc,old)
        if bmp:delobj(bmp)
        if dc:deldc(dc)
        releasedc(hwnd,hdc)

def worker(folder, exe, config=None):
    row = read_json(folder / "session.json")
    if config is None:config = json.loads(os.environ.get("DOKISHELF_WORKER_CONFIG", "{}"))
    start = time.monotonic()
    before = {name: fingerprint(exe.parent / name) for name in ("traceback.txt", "errors.txt")}
    exit_code, error = None, None
    elapsed=None
    stop = threading.Event()
    presence = None
    proc = None
    def heartbeat():
        # A failed telemetry write must never end monitoring a live game.
        try:atomic_json(folder / "session.json",row)
        except OSError:pass
    try:
        game_env = os.environ.copy()
        game_env.pop("DOKISHELF_WORKER_CONFIG", None)
        game_env.pop("DOKISHELF_ENHANCED", None)
        game_env.pop("DOKISHELF_MENU_314",None)
        game_env.pop("DOKISHELF_EVENT_317",None)
        game_env.pop("DOKISHELF_RESUME40",None)
        if config.get("game_embed"):
            game_env["DOKISHELF_EVENT_317"]=folder.name
            if config.get("resume40"):game_env["DOKISHELF_RESUME40"]="1"
            game_env["RENPY_DISABLE_FULLSCREEN"]="1"
            game_env["DOKISHELF_MENU_314"]=str(folder/"return314.txt")
            game_env["DOKISHELF_LANG_314"]=config.get("panel_lang","fr")
        baseline=windows_game_processes(exe)
        proc = subprocess.Popen([str(exe)], cwd=str(exe.parent), stdin=subprocess.DEVNULL,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=game_env)
        row.update(status="running", pid=proc.pid, heartbeat=time.time())
        heartbeat()
        if config.get("discord"):
            presence = threading.Thread(target=discord_loop, args=(folder, row["title"], row["started"],
                                          config.get("discord_id", ""), stop,config.get("presence",{})), daemon=True)
            presence.start()
        next_capture=60
        capture_thread=None
        def try_capture(pid):
            try:capture_game_window(pid,folder.parent.parent/"mods"/row["mod_id"]/"screenshots")
            except Exception:pass
        def publish(seconds,pid,followed):
            nonlocal next_capture,capture_thread
            if config.get("capture") and seconds>=next_capture and (capture_thread is None or not capture_thread.is_alive()):
                next_capture=seconds+600
                capture_thread=threading.Thread(target=try_capture,args=(pid,),daemon=True)
                capture_thread.start()
            row.update(seconds=seconds,heartbeat=time.time(),pid=pid)
            if followed:row["tracking"]="Processus Ren’Py associé"
            heartbeat()
        exit_code,elapsed,followed=wait_game(proc,exe,baseline,start,publish)
        if followed:row["tracking"]="Processus Ren’Py associé"
    except OSError as e:
        error = str(e)
    finally:
        if config.get("game_embed") and (elapsed is not None or proc is None):
            try:
                import doki_panel
                doki_panel.clean(exe.parent/"game")
            except OSError:pass
        stop.set()
        if presence:
            presence.join(timeout=0.5)
        is_crash = bool(error or exit_code not in (0, None))
        if config.get("crash_reports", True):
            try:
                is_crash = crash_artifacts(exe.parent, before, folder / "diagnostic", exit_code, error) or is_crash
            except OSError:
                pass
        now = time.time()
        row.update(seconds=int(time.monotonic()-start) if elapsed is None else elapsed, heartbeat=now, ended=now,
                   exit_code=exit_code, status="crash" if is_crash else "finished",
                   report=(folder / "diagnostic").is_dir())
        if error:
            row["error"] = error
        atomic_json(folder / "session.json", row)

if __name__ == "__main__" and len(sys.argv) == 4 and sys.argv[1] == "--worker":
    worker(Path(sys.argv[2]), Path(sys.argv[3]))
elif __name__ == "__main__" and sys.argv[1:]==["--standby"]:
    import ctypes as _ctypes
    from ctypes import wintypes as _wintypes
    packet=sys.stdin.buffer.readline(65536)
    if packet.endswith(b"\n"):
        directory,executable,config=json.loads(packet)
        folder,exe=Path(directory),Path(executable)
        row=read_json(folder/"session.json",{})
        mid=row.get("mod_id","")
        if (row.get("status")=="starting" and IDENT.fullmatch(mid) and
                IDENT.fullmatch(folder.name) and folder.parent.name=="sessions" and
                exe.resolve().is_relative_to((folder.parent.parent/"mods"/mid).resolve())):
            worker(folder,exe,config)
