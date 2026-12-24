"""Only temporary data and synthetic files. Never launch games."""
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
import app
import doki_care as care
import doki_v26
import discovery

class Care(unittest.TestCase):
    def setUp(self):
        store=tempfile.TemporaryDirectory()
        self.addCleanup(store.cleanup)
        self.s=app.Shelf(Path(store.name)/"profile")
        self.mid="1"*32
        self.m=dict(id=self.mid,title="Book",status="À faire",tier=None,play_seconds=0,rating=None,mode="standalone",exe="Book.exe",relative=".",metadata={},source="Book.zip")
        self.s.state["mods"].append(self.m)
        self.root=self.s.moddir(self.mid)/"payload"
        self.saves=self.root/"game"/"saves"
        self.saves.mkdir(parents=True)
        (self.saves/"persistent").write_text("first")
        (self.root/"Book.exe").write_text("dummy")
        (self.root/"renpy").mkdir()
        (self.root/"renpy"/"__init__.py").write_text("version_tuple = (8, 3, 2)")
        (self.root/"game"/"options.rpy").write_text('define config.save_directory = "Shared"')
        self.s.save()
    def call(self,op,**kwargs):
        return care.action(self.s,{"action":op,**kwargs})
    def test_trash(self):
        d=doki_v26.studio(self.s)
        d["collections"]=[dict(id="abc",mods=[self.mid])]
        d["queue"]=[self.mid]
        self.s.remove(self.mid)
        self.assertEqual(self.s.state["mods"],[])
        self.assertTrue(self.root.is_dir())
        self.call("recover",id=self.mid)
        self.assertEqual(self.s.state["mods"],[self.m])
        self.assertEqual(d["collections"][0]["mods"],[self.mid])
        self.assertEqual(d["queue"],[self.mid])
    def test_trash_rollback(self):
        with patch.object(self.s,"save",side_effect=OSError()):
            with self.assertRaises(OSError):self.s.remove(self.mid)
        self.assertEqual(self.s.state["mods"],[self.m])
    def test_rotation(self):
        self.s.vault.action(self.s,dict(action="backup",mid=self.mid))
        self.call("settings",keep=3,limit=1)
        for i in range(5):care.autosave(self.s,self.mid)
        rows=self.s.vault.action(self.s,dict(action="list"))["copies"]
        self.assertEqual(len(rows),4)
        self.assertEqual(sum(r["automatic"] for r in rows),3)
    def test_predecessor(self):
        self.m["metadata"]["catalog_id"]="demo"
        self.call("settings",keep=5,limit=0)
        care.before_import(self.s,{"metadata":{"catalog_id":"other"}})
        self.assertFalse(self.s.vault.action(self.s,{"action":"list"})["copies"])
        care.before_import(self.s,{"metadata":{"catalog_id":"demo"}})
        rows=self.s.vault.action(self.s,{"action":"list"})["copies"]
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]["mid"],self.mid)
    def test_scan(self):
        self.s.state["mods"].append({**self.m,"id":"2"*32})
        import shutil
        shutil.copytree(self.root,self.s.moddir("2"*32)/"payload")
        rows=self.call("list")["mods"]
        self.assertEqual(rows[0]["engine"],"8.3.2")
        self.assertEqual(rows[0]["conflicts"],["Book"])
        self.assertEqual(rows[0]["related"],["Book.zip"])
    def test_repair_and_clone(self):
        key=care.checkpoint(self.s,self.mid)["id"]
        exe=self.root/"Book.exe"
        alt=self.root/"game"/"options.rpy"
        exe.unlink()
        alt.write_text("changed")
        (self.saves/"persistent").write_text("new")
        check=self.call("verify",id=key)
        self.assertEqual((check["changed"],check["missing"]),(1,1))
        self.assertFalse(exe.exists())
        self.assertEqual(self.call("repair",id=key)["fixed"],1)
        self.assertEqual(exe.read_text(),"dummy")
        self.assertEqual(alt.read_text(),"changed")
        copy=self.call("clone",id=key)
        self.assertNotEqual(copy["id"],self.mid)
        self.assertEqual((self.s.moddir(copy["id"])/"payload/game/saves/persistent").read_text(),"first")
        self.assertEqual((self.saves/"persistent").read_text(),"new")
    def test_modified_zip(self):
        key=care.checkpoint(self.s,self.mid)["id"]
        (care.versions(self.s)/(key+".zip")).write_bytes(b"bad")
        with self.assertRaises(ValueError):self.call("clone",id=key)
        self.assertEqual(len(self.s.state["mods"]),1)
    def test_cancel_queue(self):
        d=self.s.downloads
        with patch.object(threading.Thread,"start"):
            keys=[d.start("https://example.org/"+str(i)) for i in range(20)]
            with self.assertRaises(ValueError):d.start("https://example.org/20")
        key=keys[4];d.stop(key)
        d.run(key,d.jobs[key]["url"],"game","",d.cancel[key])
        self.assertEqual(d.jobs[key]["status"],"cancelled")
        self.assertNotIn(d.jobs[key]["url"],d.finalizing)
    def test_export(self):
        key=care.checkpoint(self.s,self.mid)["id"]
        target=self.s.root.parent/"mycopies"
        target.mkdir()
        result=self.call("export",id=key,path=str(target))
        self.assertTrue((Path(result["destination"])/(key+".zip")).exists())
        with self.assertRaises(ValueError):self.call("export",id=key,path=str(target))
        with self.assertRaises(ValueError):self.call("export",id=key,path=str(self.s.root))

    def test_path(self):
        with self.assertRaises(ValueError):care.safe_child(self.root,"../x")
if __name__=="__main__":unittest.main()

