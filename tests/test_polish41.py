"""Offline save regressions. Temporary libraries, inert data, no launches."""
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import app
import doki_safety40 as safety
import doki_v26 as studio
import doki_vault as vault
import doki_workspace as workspace


class SaveIntegrity(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.s=app.Shelf(self.root/"library")
        self.mid="a"*32
        self.mod=dict(id=self.mid,title="Synthetic",mode="standalone",relative=".",status="Terminé",
                      tier=None,rating=None,play_seconds=0,metadata={"catalog_id":"fixture"},added=1)
        self.s.state["mods"].append(self.mod)
        self.saves=self.s.moddir(self.mid)/"payload"/"game"/"saves"
        self.saves.mkdir(parents=True)
        for name,offset in (("a-new.save",900123400),("z-old.save",100456700)):
            p=self.saves/name
            p.write_bytes(name.encode())
            stamp=1700000000000000000+offset
            os.utime(p,ns=(stamp,stamp))
        self.expected=self.files(self.saves)

    def files(self,folder):
        return {p.name:(p.stat().st_mtime_ns,p.read_bytes()) for p in folder.iterdir()}

    def assert_restored(self,mid):
        self.assertEqual(self.files(self.s.vault.saves(self.s,mid)/"saves"),self.expected)
        self.assertEqual(workspace.latest_game_save(self.s,mid)["name"],"a-new.save")

    def test_vault_keeps_subsecond_order(self):
        row=self.s.vault.snapshot(self.saves.parent,["saves"],self.mid)
        (self.saves/"a-new.save").write_bytes(b"later")
        self.s.vault.action(self.s,dict(action="restore",id=row["id"]))
        self.assert_restored(self.mid)
        self.assertEqual(len(self.s.vault.inventory()[0]),2)

    def test_cold_archive_keeps_subsecond_order(self):
        studio.cold_archive(self.s,self.mod)
        studio.restore(self.s,self.mod)
        self.assert_restored(self.mid)

    def test_legacy_zip_keeps_dos_dates(self):
        legacy=self.root/"old.zip"
        with zipfile.ZipFile(legacy,"w") as archive:
            for name,stamp in (("a-new.save",1700000000),("z-old.save",1600000000)):
                p=self.saves/name
                os.utime(p,(stamp,stamp))
                archive.write(p,"saves/"+name)
        vault.unpack(legacy,self.root)
        self.assertEqual(self.files(self.root/"saves"),self.files(self.saves))

    def test_folder_import_keeps_dates(self):
        path=self.root/"folder.zip"
        vault.verified_copy(self.saves.parent.parent,["game"],path)
        out=self.root/"import"
        out.mkdir()
        prefix=app.safe_extract_zip(path,out)
        self.assertEqual(self.files(out/Path("game/saves").relative_to(prefix)),self.expected)

    def overlay(self):
        self.new="b"*32
        self.s.state["mods"].append({**self.mod,"id":self.new,"mode":"overlay"})
        self.folder=self.s.moddir(self.new)
        (self.folder/"payload"/"game").mkdir(parents=True)
        (self.s.root/"base"/"game").mkdir(parents=True)
        (self.s.root/"base"/"DDLC.exe").write_bytes(b"inert placeholder")

    def transfer(self):
        return safety.action(self.s,dict(action="copy-saves",id=self.mid,target=self.new))

    def test_empty_source_no_install(self):
        self.overlay()
        for p in self.saves.iterdir():p.unlink()
        with self.assertRaises(ValueError):self.transfer()
        self.assertEqual(list(self.folder.iterdir()),[self.folder/"payload"])
        self.assertFalse(self.s.vault.inventory()[0])

    def test_conflict_no_install(self):
        self.overlay()
        conflict=self.folder/"payload"/"game"/"saves"
        conflict.mkdir()
        (conflict/"existing.save").write_bytes(b"keep")
        with self.assertRaises(ValueError):self.transfer()
        self.assertEqual(list(self.folder.iterdir()),[self.folder/"payload"])
        self.assertEqual((conflict/"existing.save").read_bytes(),b"keep")
        self.assert_restored(self.mid)

    def test_publication_failure_no_install(self):
        self.overlay()
        original=Path.rename
        def fail(path,destination):
            if destination==self.folder/"installed":raise PermissionError("locked")
            return original(path,destination)
        with patch.object(Path,"rename",fail),self.assertRaises(PermissionError):self.transfer()
        self.assertEqual(list(self.folder.iterdir()),[self.folder/"payload"])
        self.assert_restored(self.mid)

    def test_transfer_keeps_dates(self):
        self.overlay()
        self.assertEqual(self.transfer()["files"],2)
        self.assert_restored(self.mid)
        self.assert_restored(self.new)

