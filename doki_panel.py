"""Temporary Ren'Py menu extension for the native launcher."""
from pathlib import Path
import os, stat, hashlib
NAME="zz_dokishelf_menu_314"
SOURCE=r'''# DokiShelf menu 3.1.4
init -999 python hide:
    # Old DDLC templates query a Windows component missing on newer PCs.
    import os, sys
    # SDL exclusive fullscreen cannot survive reparenting. The host owns F11.
    # Mask the live preference only, retaining the original in the save dict.
    if os.name == "nt" and os.environ.get("DOKISHELF_EVENT_317") and os.environ.get("RENPY_DISABLE_FULLSCREEN") == "1":
        _prefs = renpy.game.preferences
        _cls = type(_prefs)
        if "fullscreen" in vars(_prefs) and not hasattr(_cls, "fullscreen"):
            _cls.fullscreen = property(lambda self: False, lambda self, value: None)
    if os.name == "nt" and sys.version_info[0] == 2 and os.environ.get("DOKISHELF_EVENT_317"):
        import subprocess
        def _version_probe(*args, **kw):
            import subprocess, sys
            original = subprocess._dks42_original
            powershell = "powershell (Get-WmiObject -class Win32_OperatingSystem).Version"
            if len(args) == 1 and args[0] in ("wmic os get version", powershell):
                try:
                    import ctypes as ct
                    fields = (ct.c_uint32 * 71)()
                    fields[0] = ct.sizeof(fields)
                    if ct.windll.ntdll.RtlGetVersion(ct.byref(fields)) == 0:
                        version = "%d.%d.%d" % tuple(fields[1:4])
                        if args[0] == powershell:
                            return version + "\r\n"
                        return "Version  \r\r\n" + version + "  \r\r\n\r\r\n"
                except (ImportError, AttributeError, OSError, ValueError):
                    pass
            return original(*args, **kw)
        if not hasattr(subprocess, "_dks42_original"):
            subprocess._dks42_original = subprocess.check_output
            subprocess.check_output = _version_probe

init 989 python hide:
    import subprocess
    if hasattr(subprocess, "_dks42_original"):
        subprocess.check_output = subprocess._dks42_original

init 990 python:
    def _dks317_wake():
        import os
        session = os.environ.get("DOKISHELF_EVENT_317", "")
        if len(session) != 32 or not all(c in "0123456789abcdef" for c in session):
            return False
        try:
            import ctypes as ct
            kernel = ct.WinDLL("kernel32")
            open_event = kernel.OpenEventW
            open_event.argtypes = [ct.c_uint, ct.c_int, ct.c_wchar_p]
            open_event.restype = ct.c_void_p
            kernel.SetEvent.argtypes = [ct.c_void_p]
            kernel.CloseHandle.argtypes = [ct.c_void_p]
            handle = open_event(2, 0, u"Local\\DokiShelf.Return." + session)
            if handle:
                try:
                    return bool(kernel.SetEvent(handle))
                finally:
                    kernel.CloseHandle(handle)
        except Exception:
            pass
        return False
    def _dks314_signal():
        import os
        import time
        if _dks317_wake():
            return
        target = os.environ.get("DOKISHELF_MENU_314")
        if target:
            try:
                with open(target, "wb") as stream:
                    stream.write(str(int(time.time()*1000000)).encode("ascii"))
            except IOError:
                renpy.notify("DokiShelf - erreur / error")
    def _dks314_check():
        import os
        if not os.environ.get("DOKISHELF_MENU_314"):
            return
        if _dks42_folder() and not renpy.get_screen("dokishelf_bridge_42"):
            renpy.show_screen("dokishelf_bridge_42")
        visible = getattr(renpy.store, "_menu", False) or getattr(renpy.store, "main_menu", False) or renpy.get_screen("main_menu") or renpy.get_screen("game_menu")
        if renpy.get_screen("main_menu") and os.environ.pop("DOKISHELF_RESUME40", None) == "1":
            renpy.show_screen("dokishelf_resume_40")
        if visible and not renpy.get_screen("dokishelf_menu_314"):
            renpy.show_screen("dokishelf_menu_314")
        elif not visible and renpy.get_screen("dokishelf_menu_314"):
            renpy.hide_screen("dokishelf_menu_314")
    if _dks314_check not in config.interact_callbacks:
        config.interact_callbacks.append(_dks314_check)
    def _dks314_label():
        import os
        return u"Back to DokiShelf" if os.environ.get("DOKISHELF_LANG_314") == "en" else u"Retour \u00e0 DokiShelf"

    def _dks40_load():
        renpy.hide_screen("dokishelf_resume_40")
        try:
            slot = renpy.newest_slot()
            if slot and renpy.can_load(slot):
                renpy.load(slot)
                return
        except (AttributeError, IOError, ValueError, TypeError):
            pass
        renpy.notify("DokiShelf - No compatible save / Sauvegarde indisponible")

    def _dks42_folder():
        import os
        key = os.environ.get("DOKISHELF_EVENT_317", "")
        path = os.environ.get("DOKISHELF_MENU_314", "")
        folder = os.path.dirname(path)
        if len(key) == 32 and all(c in "0123456789abcdef" for c in key) and os.path.isabs(folder) and os.path.basename(folder) == key and os.path.basename(path) == "return314.txt":
            return folder
        return None

    def _dks42_read(folder, name, size):
        import os, stat
        try:
            path = os.path.join(folder, name)
            if not stat.S_ISREG(os.lstat(path).st_mode) or os.path.islink(path):
                return None
            with open(path, "rb") as f:
                data = f.read(257)
            row = data.decode("ascii").split()
            if len(data) <= 256 and len(row) == size and row[0] == os.path.basename(folder) and row[-1].isdigit():
                return row
        except (OSError, IOError, ValueError):
            pass
        return None

    def _dks42_allowed(name):
        try:
            s = renpy.store
            if getattr(s, "_in_replay", False) or not renpy.has_screen(name):
                return False
            main = getattr(s, "main_menu", False) or renpy.get_screen("main_menu")
            menu = main or getattr(s, "_menu", False)
            if name in ("save", "history") and main:
                return False
            if not menu and (not getattr(s, "_game_menu_screen", None) or not (renpy.get_screen("say") or renpy.get_screen("choice"))):
                return False
            if any(renpy.get_screen(k) for k in ("confirm", "yesno_prompt", "input")):
                return False
            return bool(ShowMenu(name).get_sensitive())
        except Exception:
            return False

    def _dks43_lang():
        try:
            if not callable(renpy.change_language):
                return None, False
            current = renpy.store._preferences.language
            keys = ("french", "fr", "fr_fr", "francais", u"fran\u00e7ais", "fr_ca", "fra", "vf")
            choices = [(keys.index(k), c) for c in renpy.known_languages() for k in (c.lower().replace("-", "_"),) if k in keys]
            if choices:
                if any(c == current for _, c in choices):
                    return current, True
                return min(choices)[1], False
        except Exception:
            pass
        return None, False

    def _dks42_send(folder):
        import os, time, tempfile
        tick = _dks42_tick
        now = int(time.time())
        try:
            slot = renpy.newest_slot()
            newest = bool(slot and renpy.can_load(slot))
        except Exception:
            newest = False
        lang, french = _dks43_lang()
        flags = [tick.paused, _dks42_allowed("save"), _dks42_allowed("load"), newest,
                 _dks42_allowed("history"), tick.night, tick.exit_saved, bool(lang), french]
        data = " ".join([os.path.basename(folder), tick.token, tick.action, tick.result] + [str(int(bool(x))) for x in flags] + [str(now)])
        tmp = None
        try:
            dst = os.path.join(folder, "bridge42.ack")
            fd, tmp = tempfile.mkstemp(dir=folder, prefix="ack42-")
            with os.fdopen(fd, "wb") as stream:
                stream.write(data.encode("ascii"))
            if hasattr(os, "replace"):
                os.replace(tmp, dst)
            elif os.name == "nt":
                import ctypes
                def wide(p):
                    return p if isinstance(p, type(u"")) else p.decode("mbcs")
                if not ctypes.windll.kernel32.MoveFileExW(wide(tmp), wide(dst), 1):
                    return
            else:
                os.rename(tmp, dst)
            tmp = None
            tick.last = now
        except (OSError, IOError, ValueError, AttributeError):
            pass
        finally:
            if tmp:
                try:
                    os.remove(tmp)
                except OSError:
                    pass

    def _dks42_resume():
        tick = _dks42_tick
        tick.paused = False
        tick.action = "resume"
        tick.result = "ok"
        folder = _dks42_folder()
        if folder:
            _dks42_send(folder)
        renpy.restart_interaction()

    def _dks42_caption():
        import os
        return u"Resume" if os.environ.get("DOKISHELF_LANG_314") == "en" else u"Reprendre"

    def _dks43_save(token, exiting):
        try:
            slot = ("dokishelf-exit-" if exiting else "dokishelf-") + token
            if renpy.can_load(slot) or slot in renpy.list_slots():
                return "failed" if exiting else "unavailable"
            renpy.save(slot, extra_info="DokiShelf - Exit" if exiting else "DokiShelf")
            if renpy.can_load(slot) and slot in renpy.list_slots():
                return "ok"
        except Exception:
            pass
        return "failed"

    def _dks42_tick():
        import os, time
        tick = _dks42_tick
        folder = _dks42_folder()
        now = int(time.time())
        if not folder:
            if tick.paused:
                _dks42_resume()
            return
        if tick.paused:
            lease = _dks42_read(folder, "bridge42.live", 2)
            if not lease or not -2 <= now - int(lease[1]) <= 15:
                tick.paused = False
                tick.result = "disconnected"
                _dks42_send(folder)
                renpy.restart_interaction()
        row = _dks42_read(folder, "bridge42.req", 4)
        if not row or row[1] == tick.token or len(row[1]) != 32 or not all(c in "0123456789abcdef" for c in row[1]) or row[2] not in ("pause", "resume", "save", "load", "quick", "quit", "quitsave", "history", "night", "day", "french", "original"):
            if abs(now - tick.last) >= 2:
                _dks42_send(folder)
            return
        tick.token, tick.action = row[1], "quit" if row[2] == "quitsave" else row[2]
        tick.exit_saved = False
        action = tick.action
        tick.result = "ok"
        if not -2 <= now - int(row[3]) <= 8:
            tick.result = "timeout"
        elif action == "quit":
            if _dks42_allowed("save"):
                tick.result = _dks43_save(tick.token, True)
                tick.exit_saved = tick.result == "ok"
            elif row[2] == "quitsave":
                tick.result = "failed"
            if tick.result != "ok":
                _dks42_send(folder)
                return
            tick.paused = False
            _dks42_send(folder)
            renpy.quit()
            return
        elif action == "night" or action == "day":
            tick.night = action == "night"
            renpy.restart_interaction()
        elif action == "french" or action == "original":
            lang, french = _dks43_lang()
            if not lang:
                tick.result = "unavailable"
            else:
                try:
                    target = lang if action == "french" else None
                    if renpy.store._preferences.language != target:
                        renpy.change_language(target)
                    if renpy.store._preferences.language != target:
                        tick.result = "failed"
                except Exception:
                    tick.result = "failed"
        elif action == "pause" or action == "resume":
            tick.paused = action == "pause"
            renpy.restart_interaction()
        elif not _dks42_allowed("save" if action == "quick" else action):
            tick.result = "unavailable"
        elif action == "quick":
            tick.result = _dks43_save(tick.token, False)
        else:
            tick.paused = False
            renpy.restart_interaction()
            _dks42_send(folder)
            try:
                ShowMenu(action)()
            except (AttributeError, TypeError, ValueError, IOError, OSError):
                tick.result = "failed"
        _dks42_send(folder)
    _dks42_tick.paused = False
    _dks42_tick.night = _dks42_tick.exit_saved = False
    _dks42_tick.token = _dks42_tick.action = _dks42_tick.result = "-"
    _dks42_tick.last = 0


screen dokishelf_resume_40():
    timer 0.1 action Function(_dks40_load)

screen dokishelf_bridge_42():
    modal _dks42_tick.paused
    zorder 990
    timer 0.15 repeat True action Function(_dks42_tick, _update_screens=False)
    if _dks42_tick.night:
        add Solid("#1e0e1e60")
    if _dks42_tick.paused:
        add Solid("#11101c18")
        key "game_menu" action Function(_dks42_resume)
        key "dismiss" action NullAction()
        key "rollback" action NullAction()
        textbutton _dks42_caption():
            xalign 0.5
            yalign 0.025
            background Solid("#201828d9")
            hover_background Solid("#794d6d")
            xpadding 14
            ypadding 7
            text_color "#ffffff"
            text_size 18
            action Function(_dks42_resume)

screen dokishelf_menu_314():
    zorder 85
    textbutton _dks314_label():
        xalign 0.985
        yalign 0.025
        background Solid("#16141bd9")
        hover_background Solid("#482c44ef")
        xpadding 14
        ypadding 8
        text_color "#ffffff"
        text_hover_color "#ffcee0"
        text_size 18
        action Function(_dks314_signal)
'''.encode("ascii")

def regular(p):
    try:
        s=p.lstat()
        return stat.S_ISREG(s.st_mode) and not getattr(s,"st_file_attributes",0)&1024
    except OSError:return False

def clean(game):
    src=game/(NAME+".rpy")
    twin=game/(NAME+".rpyc")
    legacy={"11e87051bf69d858026e6cdae5156fd8f73929d175c1160cb4798a419e041a1d",
            "4df209f0dfe4f47591cecdfaabeb3660410e00f59b8a2727e3c1842d80878904",
            "30e5f1375049b2e6c3c4e1d3d2b13b955e0477d70734f9e7407a2e9b5e4ab47e",
            "4766aa612e1a832eaf8428d7eab206eac3cb8cd30e819378ad6bd4273acb2ccd",
            "bf854b3eb619967376d851e201920fca3f284303912a6ed611a75462d811d765",
            "bc1dd125e1976499340f2b98dd3ba6eccc7576255c8ab21c10c5de0172783974"}
    if regular(src) and src.stat().st_size<=max(16384,len(SOURCE)) and (src.read_bytes()==SOURCE or hashlib.sha256(src.read_bytes()).hexdigest() in legacy):
        if regular(twin):twin.unlink()
        src.unlink()

def prepare(game,enabled):
    if not game.is_dir() or getattr(game.lstat(),"st_file_attributes",0)&1024:
        if enabled:raise ValueError("Dossier game indisponible. Choisis le mode classique.")
        return
    clean(game)
    if not enabled:return
    if any(os.path.lexists(game/(NAME+ext)) for ext in (".rpy",".rpyc",".rpym",".rpymc")):
        raise ValueError("Extension de menu déjà présente. Choisis le mode classique.")
    with (game/(NAME+".rpy")).open("xb") as f:f.write(SOURCE)

def signal(folder):
    p=folder/"return314.txt"
    if regular(p) and p.stat().st_size<=20:
        with p.open('rb') as f:data=f.read(21)
        if data.isdigit() and len(data)<=20:return data.decode('ascii')
    return ""

# File messages are bounded ASCII records within a per-launch session, not
# requests for arbitrary paths or save names. The game alone calls Ren'Py.
import secrets
import threading
import time
import tempfile

_ACTIONS = ("pause", "resume", "save", "load", "quick", "quit", "history", "night", "day", "french", "original")
_RESULTS = ("ok", "failed", "unavailable", "timeout", "disconnected")
_GUARD = threading.RLock()

def _token(value):
    return len(value)==32 and all(c in "0123456789abcdef" for c in value)

def _valid_folder(folder):
    try:
        info=folder.lstat()
        return (_token(folder.name) and stat.S_ISDIR(info.st_mode)
                and not getattr(info,"st_file_attributes",0)&1024)
    except OSError:
        return False

def _read(folder,name,size):
    p=folder/name
    try:
        if regular(p):
            with p.open("rb") as f:
                record=f.read(257)
            parts=record.decode("ascii").split()
            if len(record)<=256 and (len(parts) in size if isinstance(size,tuple) else len(parts)==size) and parts[0]==folder.name and parts[-1].isdigit():
                return parts
    except (OSError,ValueError):
        pass
    return None

def _send(folder,name,*fields):
    fd,tmp=tempfile.mkstemp(dir=folder,prefix="send42-")
    try:
        with os.fdopen(fd,"wb") as stream:
            stream.write((" ".join([folder.name,*fields,str(int(time.time()))])).encode("ascii"))
        os.replace(tmp,folder/name)
    finally:
        try:os.unlink(tmp)
        except OSError:pass

def status(folder):
    """Poll during pause. A missing launcher heartbeat releases the modal."""
    folder=Path(folder)
    state=dict(ready=False,paused=False,pending="",action="",result="",age=None,
               can_save=False,can_load=False,newest=False,can_history=False,
               bridge43=False,night=False,exit_saved=False,can_french=False,french=False)
    with _GUARD:
        if not _valid_folder(folder):return state
        now=int(time.time())
        ack=_read(folder,"bridge42.ack",(9,14))
        if not (ack and (ack[1]=="-" or _token(ack[1])) and ack[2] in ("-",*_ACTIONS)
                and ack[3] in ("-",*_RESULTS) and all(f in ("0","1") for f in ack[4:-1])):
            return state
        age=now-int(ack[-1])
        if age < -2 or age>6:return state
        state.update(ready=True,paused=ack[4]=="1",age=max(0,age),
                     can_save=ack[5]=="1",can_load=ack[6]=="1",newest=ack[7]=="1",
                     action="" if ack[2]=="-" else ack[2],result="" if ack[3]=="-" else ack[3])
        if len(ack)==14:
            state.update(bridge43=True,can_history=ack[8]=="1",night=ack[9]=="1",exit_saved=ack[10]=="1",
                         can_french=ack[11]=="1",french=ack[12]=="1")
        req=_read(folder,"bridge42.req",4)
        if req and req[2]=="quitsave":req[2]="quit"
        if req and _token(req[1]) and req[2] in _ACTIONS and req[1]!=ack[1]:
            if -2<=now-int(req[3])<=8:
                state.update(pending=req[2],action="",result="")
            else:
                state.update(action=req[2],result="timeout")
        if state["paused"]:
            lease=_read(folder,"bridge42.live",2)
            if not lease or now-int(lease[1])>=2:
                try:_send(folder,"bridge42.live")
                except OSError:pass
        return state

def command(folder,action):
    """Queue at most one command. Acknowledgement comes from the game."""
    if action not in _ACTIONS:raise ValueError("Commande de jeu inconnue / Unknown game command")
    folder=Path(folder)
    with _GUARD:
        state=status(folder)
        if not state["ready"]:raise ValueError("Jeu non connecté / Game not connected")
        if state["pending"]:raise ValueError("Commande en cours / Command pending")
        if ((action in ("save","quick") and not state["can_save"])
                or (action in ("history","night","day","quit") and not state["bridge43"])
                or (action=="history" and not state["can_history"])
                or (action in ("french","original") and not state["can_french"])
                or (action=="load" and not state["can_load"])):
            raise ValueError("Action indisponible ici / Action unavailable here")
        try:
            if action=="pause":_send(folder,"bridge42.live")
            if action=="quit" and state["can_save"]:action="quitsave"
            _send(folder,"bridge42.req",secrets.token_hex(16),action)
        except OSError as exc:
            raise ValueError("Session inaccessible / Session inaccessible") from exc
        return status(folder)

