"""Read-only library survey, with a separate opt-in static asset repair."""
from collections import defaultdict
import os
from pathlib import Path
import re
import stat
import time
import unicodedata

import doki_care as care
import doki_runtime42 as runtime
import doki_safety40 as safety
import doki_v26 as studio
import doki_vault as vault


_MAX_ENTRIES = 100_000
_MAX_SECONDS = 8
_ASSETS = {"game/audio.rpa", "game/fonts.rpa", "game/images.rpa",
           "renpy/common/_transparent_tile.png", "renpy/common/DejaVuSans.ttf",
           "renpy/common/DejaVuSans-Bold.ttf"}
_START = re.compile(
    r"(?i)\b(?:total time (?:before|until|to) (?:first )?(?:interaction|interface|first frame)(?: ready)?"
    r"|(?:total )?start[- ]?up(?: time)?|time to first frame)"
    r"\s*(?:[:=]|took|in|completed in)\s*(\d{1,7}(?:[.,]\d{1,6})?)\s*(ms|s|seconds?)\b"
)
_RENDER = re.compile(r"(?i)\b(?:gl(?:2|es|error)?|opengl(?:es)?|egl|direct3d|d3d\d*|angle2?|shader|renderer|rendering|vulkan|gl_invalid_\w+)\b")
_FAILURE = re.compile(r"(?i)\b(?:fail(?:ed|ure)?|error|glerror|exception|unsupported|could not|unable to|gl_invalid_\w+)\b")
_SAVE = re.compile(r"""(?m)^[ \t]*(?:define[ \t]+)?config\.save_directory\s*=\s*['"]([^'"\r\n]{1,180})['"]""")


def _log(root):
    # Read a bounded prefix. Do not treat "Interface start took ..." (a
    # single phase) as the total launch time or return private log text.
    text = care.text_at(root, "log.txt")
    ms, errors = None, 0
    for line in text.splitlines():
        line = line[:1024]
        found = _START.search(line)
        if found:
            duration = float(found[1].replace(",", ".")) * (1 if found[2].lower() == "ms" else 1000)
            if 0 < duration <= 3600000:
                ms = round(duration)
        if (_RENDER.search(line) and _FAILURE.search(line)
            and not re.search(r"(?i)\b(?:no error|0 errors|without error|error:\s*0x0+)\b",line)):
            errors += 1
    return ms, errors


def _measure(folder, deadline):
    """Logical bytes, bounded traversal. Never descend into reparse points."""
    size = seen = 0
    pending = [folder]
    while pending:
        path = pending.pop()
        if time.monotonic() >= deadline:
            return size, True
        with os.scandir(path) as entries:
            for entry in entries:
                seen += 1
                if seen > _MAX_ENTRIES or (seen % 512 == 0 and time.monotonic() >= deadline):
                    return size, True
                info = entry.stat(follow_symlinks=False)
                if getattr(info, "st_file_attributes", 0) & 1024:
                    raise ValueError("Reparse point")
                if stat.S_ISDIR(info.st_mode):
                    pending.append(entry.path)
                elif stat.S_ISREG(info.st_mode):
                    size += info.st_size
                else:
                    raise ValueError("Special file")
    return size, False


def _base(s):
    # Check ancestors of the resources accessed by standalone_requirements.
    base = care.safe_child(s.root, "base")
    if base.is_dir():
        care.safe_child(base, "game/python-packages/singleton.py")
        care.safe_child(base, "DDLC.exe")
    return base


def _can_repair(base, root, missing):
    assets = _ASSETS.intersection(missing)
    return bool(assets and (base / "DDLC.exe").is_file() and all(
        care.safe_child(base, n).is_file() and not care.safe_child(root, n).exists()
        for n in assets
    ))


def _inspect(s, m, row, deadline):
    if not studio.ID.fullmatch(str(m["id"])):
        raise ValueError("Invalid id")
    folder = s.moddir(m["id"])
    vault.regular(folder.parent)
    issues = row["issues"]
    if not folder.is_dir():
        issues.append("missing")
        return ""
    vault.regular(folder)
    row["bytes"], row["partial"] = _measure(folder, deadline)
    if row["partial"]:
        return ""
    if (folder / studio.COLD).is_file():
        issues.append("archive")
        return ""
    payload = runtime._payload(folder, m)
    if not payload.is_dir():
        issues.append("missing")
        return ""
    base = _base(s)
    if m["mode"] == "standalone":
        root = payload
        if not m.get("exe") or not care.safe_child(root, m["exe"]).is_file():
            issues.append("exe")
        if not (root / "game").is_dir():
            issues.append("missing")
        if not issues:
            missing = s.standalone_requirements(m)
            if missing:
                issues.append("resources")
                row["repairable"] = _can_repair(base, root, missing)
        row["engine"] = runtime._version(root)
    else:
        root = folder / "installed"
        compatibility = runtime.inspect(s, m)
        reason = compatibility["reason"]
        if reason in ("mismatch", "access", "base", "missing"):
            issues.append(reason)
        if root.exists() and not (root / "DDLC.exe").is_file():
            issues.append("exe")
        row["engine"] = runtime._version(root) if root.is_dir() else compatibility["baseVersion"]
    if root.is_dir():
        row["startupMs"], row["renderErrors"] = _log(root)
        if row["renderErrors"] >= 2:
            issues.append("render")
    for path in (root / "game", payload if m["mode"] == "gamefiles" else payload / "game"):
        if path.is_dir():
            match = _SAVE.search(care.text_at(path, "options.rpy"))
            if match:
                return match[1].strip().casefold()
    return ""


def _key(m):
    metadata = m.get("metadata") or {}
    catalog = str(metadata.get("catalog_id") or "").strip()
    label = unicodedata.normalize("NFKC", str(m["title"])).casefold()
    title = "".join(c for c in label if c.isalnum())
    version = str(metadata.get("version") or "").strip().casefold()
    if catalog:
        return ("catalog", catalog, version)
    if title:
        return ("title", title, version)


def _survey(s, mods):
    rows = []
    matches, saves = defaultdict(list), defaultdict(list)
    deadline = time.monotonic() + _MAX_SECONDS
    for m in mods:
        row = dict(id=m["id"], title=m["title"], bytes=0, partial=False, duplicates=[],
                   issues=[], engine="", startupMs=None, renderErrors=0, repairable=False)
        rows.append(row)
        try:
            key = _key(m)
            if key:
                matches[key].append(row)
            if time.monotonic() >= deadline:
                row["partial"] = True
                continue
            save = _inspect(s, m, row, deadline)
            if save:
                saves[save].append(row)
        except (ValueError, OSError, TypeError, KeyError, AttributeError):
            row.update(partial=True, repairable=False)
            row["issues"].append("access")
    groups = 0
    for group in matches.values():
        if len(group) > 1:
            groups += 1
            for row in group:
                row["duplicates"] = [r["id"] for r in group[:21] if r is not row][:20]
    for group in saves.values():
        if len(group) > 1:
            for row in group:
                row["issues"].append("conflict")
    return dict(mods=rows, bytes=sum(r["bytes"] for r in rows),
                partial=any(r["partial"] for r in rows), duplicateGroups=groups)


def action(s, d):
    op = d.get("action", "list")
    if op == "list":
        # Avoid blocking launcher operations during directory traversal.
        with s.lock:
            mods = [dict(m) for m in s.state["mods"]]
        return _survey(s, mods)
    if op == "repair":
        with s.lock:
            m = s.record(d.get("id"))
            studio.ensure_idle(s, m["id"])
            row = _survey(s, [m])["mods"][0]
            if not row["repairable"]:
                raise ValueError("Aucune ressource réparable / No repairable asset")
            return safety.repair_base(s, m["id"])
    raise ValueError("Action invalide / Invalid action")

