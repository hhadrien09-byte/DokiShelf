"""Synthetic files only. No desktop, network, real installation or launches."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import app
import discovery
import doki_care as care
import doki_safety40 as safety


class Protection40(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.temp=Path(temp.name)
        self.s=app.Shelf(self.temp/"profile")
        self.old="a"*32
        self.new="b"*32
        for key in (self.old,self.new):
            mod={"id":key,"title":"Synthetic","mode":"standalone","status":"À faire","rating":None,
                 "relative":".","exe":"Example.exe","play_seconds":0,"metadata":{"catalog_id":"fixture"}}
            self.s.state["mods"].append(mod)
            root=self.s.moddir(key)/"payload"
            (root/"game").mkdir(parents=True)
            (root/"Example.exe").write_bytes(b"synthetic")
        self.from_game=self.s.moddir(self.old)/"payload"/"game"
        self.to_game=self.s.moddir(self.new)/"payload"/"game"
        (self.from_game/"saves").mkdir()
        (self.from_game/"saves"/"persistent").write_bytes(b"one")
        (self.from_game/"saves"/"1-1.save").write_bytes(b"two")
        self.s.save()

    def call(self,op,**kw):
        return safety.action(self.s,{"action":op,**kw})

    def test_default_and_opt_out(self):
        self.assertEqual(care.options(self.s)["keep"],3)
        snapshot=care.autosave(self.s,self.old)
        self.assertEqual(self.s.vault.inspect_copy(snapshot["id"])["files"],2)
        self.s.state["care"]={"keep":0}
        self.assertIsNone(care.autosave(self.s,self.old))
        self.assertEqual(len(self.s.vault.inventory()[0]),1)

    def test_restarts_keep_distinct_saves(self):
        old=care.autosave(self.s,self.old)
        (self.from_game/"saves"/"persistent").write_bytes(b"new")
        for _ in range(5):care.autosave(self.s,self.old)
        copies=self.s.vault.inventory()[0]
        self.assertEqual(len(copies),3)
        self.assertIn(old["id"],[c["id"] for c in copies])

    def test_update_copy(self):
        self.assertEqual(self.call("copy-saves",id=self.old,target=self.new)["files"],2)
        self.assertEqual((self.to_game/"saves"/"persistent").read_bytes(),b"one")
        self.assertEqual((self.from_game/"saves"/"1-1.save").read_bytes(),b"two")
        self.assertFalse(self.s.vault.inventory()[0][0]["automatic"])
        (self.to_game/"saves"/"persistent").write_bytes(b"target")
        with self.assertRaises(ValueError):self.call("copy-saves",id=self.old,target=self.new)
        self.assertEqual((self.to_game/"saves"/"persistent").read_bytes(),b"target")

    def test_mismatch_refused(self):
        self.s.record(self.new)["metadata"]["catalog_id"]="other"
        with self.assertRaises(ValueError):self.call("copy-saves",id=self.old,target=self.new)
        self.assertFalse((self.to_game/"saves").exists())

    def test_moved_folder(self):
        moved=self.temp/"external"/"mods"/self.old
        moved.parent.mkdir(parents=True)
        self.s.moddir(self.old).rename(moved)
        self.assertTrue(self.call("list")["mods"][0]["missing"])
        r=self.call("find",id=self.old,path=str(moved.parent.parent))
        self.assertEqual(r["path"],str(moved))
        self.call("restore-folder",id=self.old,path=r["path"])
        self.assertEqual((self.from_game/"saves"/"persistent").read_bytes(),b"one")
        self.assertTrue(moved.exists())
        with self.assertRaises(ValueError):self.call("restore-folder",id=self.old,path=r["path"])

    def test_moved_wrong_id(self):
        moved=self.temp/"outside"
        self.s.moddir(self.old).rename(moved)
        with self.assertRaises(ValueError):self.call("find",id=self.old,path=str(moved))
        self.assertFalse(self.s.moddir(self.old).exists())

    def test_repair_after_crash(self):
        copy=care.checkpoint(self.s,self.old)
        exe=self.from_game.parent/"Example.exe"
        exe.unlink()
        with patch.object(self.s,"track",return_value=[{"id":"c"*32,"mod_id":self.old,"status":"crash"}]):
            row=self.call("list")["mods"][0]
        self.assertTrue(row["crash"])
        self.assertEqual(row["copy"],copy["id"])
        self.assertIn("exe",row["issues"])
        self.assertFalse(exe.exists())
        self.assertEqual(self.call("check",id=self.old,copy=row["copy"])["missing"],1)
        self.assertFalse(exe.exists())
        self.assertEqual(self.call("repair",id=self.old,copy=row["copy"])["fixed"],1)
        self.assertTrue(exe.exists())
        self.assertEqual((self.from_game/"saves"/"persistent").read_bytes(),b"one")

    def test_base_assets(self):
        base=self.s.root/"base"
        (base/"game").mkdir(parents=True)
        (base/"DDLC.exe").touch()
        for name in ("fonts.rpa","audio.rpa","images.rpa"):
            (base/"game"/name).write_bytes(b"fixture")
        (self.from_game/"images.rpa").write_bytes(b"custom")
        (self.from_game.parent/"ExitMusicRedux.py").touch()
        self.assertEqual(self.call("repair-base",id=self.old)["fixed"],2)
        self.assertEqual((self.from_game/"images.rpa").read_bytes(),b"custom")
        self.assertEqual((self.from_game/"audio.rpa").read_bytes(),b"fixture")

    def test_cache(self):
        urls=["https://example.org/a.zip","https://example.org/b.zip"]
        jobs=self.s.downloads
        for url in urls:
            part,info=jobs.cache_paths(url)
            part.write_bytes(b"temp")
            info.write_text(json.dumps({"url":url}))
        extra=part.parent/"foreign.txt"
        extra.write_text("protected")
        with patch("threading.Thread.start"):
            key=jobs.start(urls[0])
        jobs.jobs[key]["status"]="paused";jobs.finalizing.clear()
        visible=self.call("list")["cache"]
        self.assertEqual((visible["protected"],visible["files"]),(1,1))
        self.assertEqual(self.call("clean")["removed"],1)
        self.assertTrue(jobs.cache_paths(urls[0])[0].exists())
        self.assertFalse(part.exists())
        self.assertTrue(extra.exists())

    def test_head(self):
        url="https://example.org/test.zip"
        with patch.object(discovery,"open_public") as opening:
            response=opening.return_value.__enter__.return_value
            response.status=200
            response.geturl.return_value=url
            response.headers={"Content-Length":"1234","Content-Type":"application/zip"}
            self.assertEqual(self.call("size",url=url)["bytes"],1234)
            self.assertEqual(opening.call_args.kwargs["method"],"HEAD")
            response.read.assert_not_called()
            response.headers["Content-Type"]="text/html"
            self.assertIsNone(self.call("size",url=url)["bytes"])
            self.s.state["journal3"]={"offline":True}
            with self.assertRaises(ValueError):self.call("size",url=url)
            self.assertEqual(opening.call_count,2)

    def test_pc_selection(self):
        links=["App-Android.zip","App-v1.2-pc.zip","App-v3.0-beta-pc.zip","App-v1.10-win64.zip"]
        urls=["https://example.org/"+x for x in links]
        row={"download":urls[0],"download_alternatives":urls[1:]}
        opts=discovery.catalog_download_options(row)["options"]
        self.assertTrue(opts[0]["recommended"])
        self.assertEqual(opts[0]["url"],urls[-1])
        self.assertEqual(opts[-1]["mode"],"browser")
        entries=[(x,u,False,"") for x,u in zip(links,urls)]
        with patch.object(discovery,"drive_folder_entries",return_value=entries):
            rows=discovery.drive_browse("https://drive.google.com/drive/folders/123456789012345")["entries"]
        self.assertEqual(rows[0]["name"],links[-1])
        self.assertTrue(rows[0]["recommended"])
        self.assertFalse(rows[-1]["selectable"])


if __name__=="__main__":unittest.main()
