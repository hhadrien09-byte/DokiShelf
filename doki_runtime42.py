"""Use the user's own Windows DDLC engine for content-only mods.

Inspection reads local text and metadata only. A compatible new mod gets an
independent copy in the existing installed/ layout, never a shared live tree.
This is a compatibility check, not a sandbox or proof of engine authenticity.
"""
from pathlib import Path
import re
import tempfile

import doki_care as care
import doki_v26 as studio
import doki_vault as vault


_VERSION = re.compile(
    r"(?m)^[ \t]*(?:version_tuple|version_only|version|version_info)\s*=\s*"
    r"[^\n0-9]{0,48}(\d{1,3})[.,]\s*(\d{1,3})[.,]\s*(\d{1,5})"
)
_NATIVE = {".exe", ".dll", ".pyd", ".py", ".pyc", ".pyo", ".pyw", ".pth", ".zip"}
_ENTRY = ("DDLC.exe", "DDLC.py", "renpy/__init__.py", "renpy/version.py", "renpy/vc_version.py")


def _version(root):
    for name in _ENTRY[2:]:
        found = _VERSION.search(care.text_at(root, name))
        if found:
            return ".".join(found.groups())
    return ""


def _engine(root):
    return (all(care.safe_child(root, n).is_dir() for n in ("renpy", "game", "lib"))
            and care.safe_child(root, "DDLC.exe").is_file()
            and care.safe_child(root, "renpy/__init__.py").is_file())


def _native(p):
    return p.name.casefold() in {"renpy", "lib", "python", "pythonlib"} or p.suffix.lower() in _NATIVE


def _payload(folder, m):
    relative = Path(m.get("relative", "."))
    if relative.anchor or ".." in relative.parts or any(
        ":" in part or part.endswith((" ", ".")) for part in relative.parts
    ):
        raise ValueError("Invalid mod path")
    return care.safe_child(folder, Path("payload") / relative)


def _classify(s, m, result):
    mode = result["mode"]
    if mode not in ("gamefiles", "overlay"):
        return "standalone"
    folder = s.moddir(m["id"])
    vault.regular(folder.parent)
    if not folder.is_dir():
        return "missing"
    vault.regular(folder)
    if (folder / studio.COLD).is_file():
        return "archive"
    base = care.safe_child(s.root, "base")
    if not base.is_dir() or not _engine(base):
        return "base"
    result["baseVersion"] = _version(base)
    payload = _payload(folder, m)
    if not payload.is_dir():
        return "missing"
    if mode == "overlay" and not care.safe_child(payload, "game").is_dir():
        return "missing"
    if any(_native(p) for p in payload.iterdir()):
        return "bundled"
    installed = care.safe_child(folder, "installed")
    if not installed.exists():
        return "ready"
    if not installed.is_dir() or not _engine(installed):
        return "mismatch"
    result["installedVersion"] = _version(installed)
    if result["installedVersion"] != result["baseVersion"]:
        return "mismatch"
    # No repeated content hashing in the normal launch path. Size/version
    # comparisons detect obvious drift but are not an integrity check.
    for name in _ENTRY:
        src = care.safe_child(base, name)
        dest = care.safe_child(installed, name)
        if src.is_file() != dest.is_file() or (src.is_file() and src.stat().st_size != dest.stat().st_size):
            return "mismatch"
    return "installed"


def inspect(s, m):
    result = dict(eligible=False, mode=m.get("mode", ""), baseVersion="", installedVersion="")
    try:
        reason = _classify(s, m, result)
    except (OSError, ValueError, TypeError, KeyError):
        reason = "access"
    result.update(reason=reason, eligible=reason in ("ready", "installed"))
    return result


def prepare(s, m):
    """Called under Shelf.lock, before autosave and the ordinary session hooks."""
    report = inspect(s, m)
    if not report["eligible"]:
        raise ValueError("Moteur local incompatible / Local runtime incompatible: " + report["reason"])
    folder = s.moddir(m["id"])
    installed = folder / "installed"
    if report["reason"] == "installed":
        return installed / "DDLC.exe"

    base = s.root / "base"
    payload = _payload(folder, m)
    # copytree follows links by default. Reject linked source descendants before
    # making a copy, including user-edited junctions under game/ or lib/.
    for root in (base, payload):
        for _ in vault.tree(root.parent, [root.name]):
            pass
    with tempfile.TemporaryDirectory(prefix="runtime-", dir=folder) as temp:
        stage = Path(temp) / "installed"
        s.prepare(m, staged=stage)
        if not _engine(vault.regular(stage)):
            raise ValueError("Copie du moteur incomplète / Incomplete runtime copy")
        for name in _ENTRY:
            src = care.safe_child(base, name)
            dest = care.safe_child(stage, name)
            if src.is_file() != dest.is_file() or (src.is_file() and vault.digest(src) != vault.digest(dest)):
                raise ValueError("Moteur modifié pendant la copie / Runtime changed during copy")
        if installed.exists() or installed.is_symlink():
            raise ValueError("Installation déjà présente / Installation already exists")
        stage.rename(installed)
    return installed / "DDLC.exe"

