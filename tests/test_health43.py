"""Temporary synthetic files only. No launches, network, or external data."""
import copy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import app
import doki_health43 as health


class LibraryHealth(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.s = app.Shelf(Path(tmp.name) / "profile")
        self.mod = self.add("a", "Synthetic")
        self.root = self.s.moddir(self.mod["id"]) / "payload"

    def add(self, letter, title):
        mod = dict(id=letter*32, title=title, mode="standalone", exe="Example.exe", relative=".",
                   metadata={}, status="Test", play_seconds=0)
        self.s.state["mods"].append(mod)
        root = self.s.moddir(mod["id"]) / "payload"
        (root / "game").mkdir(parents=True)
        (root / "Example.exe").write_bytes(b"fixture")
        return mod

    def report(self):
        return health.action(self.s, {"action":"list"})

    def repair(self):
        return health.action(self.s, {"action":"repair", "id":self.mod["id"]})

    def test_log_and_bytes_read_only(self):
        log = (b"secret label\nInterface start took 0.1s\nTotal time before interaction: 2.343s\n"
               b"OpenGL error: unavailable\nFailed to initialize renderer: gl2\nOpenGL no error\n")
        (self.root / "log.txt").write_bytes(log)
        (self.root / "game" / "saves").mkdir()
        (self.root / "game" / "saves" / "private.save").write_bytes(b"history")
        before = copy.deepcopy(self.s.state)
        files = list(self.s.root.rglob("*"))
        result = self.report()
        self.assertEqual(self.s.state, before)
        self.assertEqual(list(self.s.root.rglob("*")), files)
        self.assertNotIn("secret", json.dumps(result))
        row = result["mods"][0]
        self.assertEqual(row["startupMs"], 2343)
        self.assertEqual(row["renderErrors"], 2)
        self.assertEqual(row["issues"], ["render"])
        self.assertFalse(result["partial"])
        self.assertEqual(result["bytes"], len(log) + 14)

    def test_no_invented_startup(self):
        path = self.root / "log.txt"
        path.write_bytes(b"Interface start took 0.2s\nShader compilation failed\n")
        row = self.report()["mods"][0]
        self.assertIsNone(row["startupMs"])
        self.assertNotIn("render", row["issues"])
        path.write_bytes(b"Startup time: 834 ms\n")
        self.assertEqual(self.report()["mods"][0]["startupMs"], 834)

    def test_conflicts_and_duplicate_versions(self):
        other = self.add("b", "Syn-thetic")
        third = self.add("c", "Synthetic")
        third["metadata"]["version"] = "2"
        for m in (other, self.mod):
            options = self.s.moddir(m["id"]) / "payload/game/options.rpy"
            options.write_text('define config.save_directory = "private-location"', encoding="utf-8")
        result = self.report()
        self.assertNotIn("private-location", json.dumps(result))
        self.assertEqual(result["duplicateGroups"], 1)
        self.assertEqual(result["mods"][0]["duplicates"], [other["id"]])
        self.assertIn("conflict", result["mods"][1]["issues"])
        self.assertFalse(result["mods"][2]["duplicates"])
        self.assertFalse(result["mods"][2]["issues"])

    def test_archive_missing_invalid_path(self):
        (self.root.parent / "cold.zip").write_bytes(b"preserve")
        second = self.add("b", "Absent")
        self.s.moddir(second["id"]).rename(self.s.root / "elsewhere")
        self.add("c", "Invalid")["relative"] = "../../base"
        result = self.report()
        self.assertEqual([r["issues"] for r in result["mods"]], [["archive"],["missing"],["access"]])
        self.assertTrue(result["partial"])
        self.assertEqual((self.root.parent / "cold.zip").read_bytes(), b"preserve")

    def test_bounds(self):
        with patch.object(health, "_MAX_ENTRIES", 1):
            self.assertTrue(self.report()["partial"])
            self.assertFalse(self.report()["mods"][0]["repairable"])

    def test_only_missing_static_assets(self):
        (self.root / "ExitMusicRedux.py").touch()
        (self.root / "game/images.rpa").write_bytes(b"custom")
        self.assertFalse(self.report()["mods"][0]["repairable"])
        base = self.s.root / "base"
        (base / "game").mkdir(parents=True)
        (base / "DDLC.exe").write_bytes(b"inert")
        for name in ("audio.rpa", "images.rpa", "fonts.rpa", "scripts.rpa"):
            (base / "game" / name).write_bytes(b"base")
        self.assertTrue(self.report()["mods"][0]["repairable"])
        self.s.busy = True
        with self.assertRaises(ValueError):self.repair()
        self.s.busy = False
        self.assertEqual(self.repair(), {"fixed":2})
        self.assertEqual((self.root / "game/images.rpa").read_bytes(), b"custom")
        self.assertFalse((self.root / "game/scripts.rpa").exists())
        self.assertFalse(self.report()["mods"][0]["repairable"])
        with self.assertRaises(ValueError):self.repair()

    def test_no_script_repair(self):
        self.mod["source"] = "Renpy8-DDLCMod"
        for name in ("audio.rpa", "images.rpa", "fonts.rpa"):
            (self.root / "game" / name).touch()
        self.assertIn("resources", self.report()["mods"][0]["issues"])
        with self.assertRaises(ValueError):self.repair()
        self.assertFalse((self.root / "game/python-packages").exists())

