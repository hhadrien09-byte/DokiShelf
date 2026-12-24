"""Synthetic fixtures only. No engine execution, downloads, or profile access."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import app
import doki_runtime42 as runtime


class ManagedEngine(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.s = app.Shelf(Path(tmp.name) / "library")
        self.base = self.s.root / "base"
        for name in ("renpy", "lib/windows-i686", "game"):
            (self.base / name).mkdir(parents=True)
        for name, data in (
            ("DDLC.exe", b"fixture"),
            ("DDLC.py", b"load"),
            ("renpy/__init__.py", b"version_tuple = (6, 99, 12, 4)\nraise Exception('never execute')"),
            ("lib/windows-i686/python27.dll", b"inert"),
            ("game/scripts.rpa", b"base"),
        ):
            (self.base / name).write_bytes(data)
        self.mod = dict(id="a"*32, mode="overlay", relative="package", title="Example")
        self.s.state["mods"].append(self.mod)
        self.folder = self.s.moddir(self.mod["id"])
        self.payload = self.folder / "payload" / "package"
        (self.payload / "game").mkdir(parents=True)
        (self.payload / "game" / "scripts.rpa").write_bytes(b"mod")
        self.installed = self.folder / "installed"
        self.original = self.snapshot(self.base)

    @staticmethod
    def snapshot(root):
        return {p.relative_to(root): (p.read_bytes(), p.stat().st_mtime_ns)
                for p in root.rglob("*") if p.is_file()}

    def inspect(self):
        return runtime.inspect(self.s, self.mod)

    def test_isolated_overlay(self):
        report = self.inspect()
        self.assertEqual(report["reason"], "ready")
        self.assertEqual(report["baseVersion"], "6.99.12")
        self.assertFalse(self.installed.exists())
        exe = runtime.prepare(self.s, self.mod)
        self.assertEqual(exe, self.installed / "DDLC.exe")
        self.assertFalse(exe.samefile(self.base / "DDLC.exe"))
        self.assertEqual((self.installed / "game" / "scripts.rpa").read_bytes(), b"mod")
        self.assertEqual(self.inspect()["reason"], "installed")
        self.assertEqual(self.snapshot(self.base), self.original)

    def test_gamefiles(self):
        self.mod.update(mode="gamefiles", relative="package/game")
        runtime.prepare(self.s, self.mod)
        self.assertEqual((self.installed / "game" / "scripts.rpa").read_bytes(), b"mod")
        self.assertEqual(self.snapshot(self.base), self.original)

    def test_existing_install_no_copy_no_hash(self):
        runtime.prepare(self.s, self.mod)
        saves = self.installed / "game" / "saves"
        saves.mkdir()
        (saves / "slot.save").write_bytes(b"keep")
        before = self.snapshot(self.installed)
        with patch.object(self.s, "prepare", side_effect=AssertionError), \
             patch.object(runtime.vault, "digest", side_effect=AssertionError):
            self.assertEqual(runtime.prepare(self.s, self.mod), self.installed / "DDLC.exe")
        self.assertEqual(self.snapshot(self.installed), before)

    def test_changed_version_preserved(self):
        runtime.prepare(self.s, self.mod)
        init = self.installed / "renpy" / "__init__.py"
        init.write_text('version_only = "8.3.1"', encoding="utf-8")
        before = self.snapshot(self.installed)
        self.assertEqual(self.inspect()["reason"], "mismatch")
        self.assertEqual(self.inspect()["installedVersion"], "8.3.1")
        with self.assertRaises(ValueError):runtime.prepare(self.s, self.mod)
        self.assertEqual(self.snapshot(self.installed), before)

    def test_standalone_archive_and_missing_base(self):
        self.mod["mode"] = "standalone"
        self.assertEqual(self.inspect()["reason"], "standalone")
        self.mod["mode"] = "overlay"
        cold = self.folder / "cold.zip"
        cold.write_bytes(b"preserve")
        self.assertEqual(self.inspect()["reason"], "archive")
        self.assertEqual(cold.read_bytes(), b"preserve")
        cold.unlink()
        (self.base / "DDLC.exe").unlink()
        self.assertEqual(self.inspect()["reason"], "base")

    def test_bundled_runtime_not_overlaid(self):
        for name in ("ReNpY", "lib", "DDLC.exe", "DDLC.py", "other.DLL"):
            with self.subTest(name=name):
                (self.payload / name).write_bytes(b"replacement")
                self.assertEqual(self.inspect()["reason"], "bundled")
                with self.assertRaises(ValueError):runtime.prepare(self.s, self.mod)
                self.assertFalse(self.installed.exists())
                (self.payload / name).unlink()

    def test_path_escape(self):
        self.mod["relative"] = "../../base"
        self.assertEqual(self.inspect()["reason"], "access")
        with self.assertRaises(ValueError):runtime.prepare(self.s, self.mod)
        self.assertFalse(self.installed.exists())

    def test_damage_in_staging_aborts_publication(self):
        prepare = self.s.prepare
        def damaged(m, *, staged):
            exe = prepare(m, staged=staged)
            exe.write_bytes(b"changed")
            return exe
        with patch.object(self.s, "prepare", side_effect=damaged), self.assertRaises(ValueError):
            runtime.prepare(self.s, self.mod)
        self.assertEqual(list(self.folder.iterdir()), [self.folder / "payload"])
        self.assertEqual(self.snapshot(self.base), self.original)

    def test_competing_install_kept(self):
        prepare = self.s.prepare
        def compete(m, *, staged):
            exe = prepare(m, staged=staged)
            self.installed.mkdir()
            (self.installed / "existing").write_bytes(b"keep")
            return exe
        with patch.object(self.s, "prepare", side_effect=compete), self.assertRaises(ValueError):
            runtime.prepare(self.s, self.mod)
        self.assertEqual((self.installed / "existing").read_bytes(), b"keep")
        self.assertFalse((self.installed / "DDLC.exe").exists())

