"""Run from the application folder with python -m unittest discover -s tests."""
import tempfile
from pathlib import Path
import unittest
import zipfile

from app import Shelf
import doki_vault as vault


class VaultTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)
        self.root = self.path / "data"
        self.s = Shelf(self.root)

    def call(self,action,**kw):
        return self.s.vault.action(self.s,dict(action=action,**kw))

    def test_isolation(self):
        self.call("new", name="Deux")
        self.assertEqual(self.s.root,self.root.resolve())
        other = Shelf(self.root)
        self.assertNotEqual(other.root,self.s.root)
        self.assertEqual(other.vault.profile()["name"],"Deux")
        other.vault.action(other,dict(action="switch",id="main"))
        self.assertEqual(Shelf(self.root).root,self.s.root)
        with self.assertRaises(ValueError):
            self.call("switch", id="../bad")

    def test_import_saves_and_full_restore(self):
        game = self.path/"games"/"Book"/"game"
        saves = game/"saves"
        saves.mkdir(parents=True)
        for folder in ("lib","renpy"):
            p=game.parent/folder
            p.mkdir()
            (p/"stub").touch()
        (game.parent/"Book.exe").touch()
        (saves/"persistent").write_text("1")
        folders=self.call("scan",path=str(self.path/"games"))["folders"]
        self.assertEqual(len(folders),1)
        self.call("import",path=folders[0]["path"])
        m = self.s.state["mods"][0]
        self.assertEqual(m["mode"],"standalone")
        mid = m["id"]
        live = self.s.vault.saves(self.s,mid)/"saves"/"persistent"
        self.call("backup",mid=mid)
        row=self.call("list")["copies"][0]
        live.write_text("2")
        self.assertEqual((saves/"persistent").read_text(),"1")
        self.call("restore",id=row["id"])
        self.assertEqual(live.read_text(),"1")
        self.assertEqual(len(self.call("list")["copies"]),2)
        self.call("backup")
        row=self.call("list")["copies"][0]
        live.write_text("3")
        self.call("restore",id=row["id"])
        other=Shelf(self.root)
        self.assertEqual((other.vault.saves(other,mid)/"saves"/"persistent").read_text(),"1")
        self.assertEqual(live.read_text(),"3")

    def test_tamper(self):
        self.call("backup")
        row = self.call("list")["copies"][0]
        (self.s.vault.snap/(row["id"]+".zip")).write_bytes(b"bad")
        with self.assertRaises(ValueError):
            self.call("restore",id=row["id"])
        self.assertEqual(self.call("list")["pending"],"main")

    def test_traversal(self):
        archive = self.path/"bad.zip"
        with zipfile.ZipFile(archive,"w") as z:
            z.writestr("../outside","bad")
        with self.assertRaises(ValueError):
            vault.unpack(archive,self.root)
        self.assertFalse((self.path/"outside").exists())
