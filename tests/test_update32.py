"""Fault-injection tests. All writes are within temporary program folders."""
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import updater as u


def package(version=u.VERSION,extra=None):
    files={k:b"# new\n" for k in u.REQUIRED}
    files.update(extra or {})
    m={"format":u.FORMAT,"version":version,"files":{k:u.sha(v) for k,v in files.items()}}
    stream=io.BytesIO()
    with zipfile.ZipFile(stream,"w") as archive:
        archive.writestr(u.MANIFEST,json.dumps(m))
        for name,value in files.items():archive.writestr(name,value)
    return stream.getvalue()


class PowerLoss(BaseException):pass


class UpdateTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        # Match Updater's canonical path even when Windows TEMP uses an 8.3 alias.
        self.root=Path(tmp.name).resolve()
        self.library=self.root/"Bibliotheque"/"mods"/"sample"/"game"/"saves"/"persistent"
        self.library.parent.mkdir(parents=True)
        self.library.write_bytes(b"personal")
        self.original={"app.py":b"# old","catalog.json":b"[]","web/app.js":b"old script","updater.py":b"# old updater"}
        for name,value in self.original.items():
            dest=self.root/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(value)
        self.worker=u.Updater(self.root,"3.1.0-beta.9")

    def tearDown(self):
        self.assertEqual(self.library.read_bytes(),b"personal")

    def scheduled(self):
        stage=self.worker.stage(package())
        self.worker.schedule(stage["id"])
        return stage["id"]

    def fail_at(self,name,exception):
        original=u._replace
        def fail(path,data):
            original(path,data)
            if path==self.root/name and data==b"# new\n":raise exception
        return patch.object(u,"_replace",side_effect=fail)

    def verify_original(self):
        for name in u.REQUIRED|{u.MANIFEST}:
            path=self.root/name
            if name in self.original:self.assertEqual(path.read_bytes(),self.original[name])
            else:self.assertFalse(path.exists(),name)
        self.assertFalse(self.worker.marker.exists())

    def interrupt(self):
        key=self.scheduled()
        with self.fail_at("app.py",PowerLoss()), self.assertRaises(PowerLoss):
            self.worker.apply_pending()
        self.assertTrue(self.worker.marker.exists())
        return self.worker.work/("backup-"+key)

    def test_from_beta_and_newer(self):
        self.assertEqual(u.VERSION,"4.6.0-beta.14")
        with self.assertRaises(ValueError):u.validate_archive(package("3.1.0-beta.9"))
        self.scheduled()
        row=self.worker.apply_pending()
        self.assertEqual(row["status"],"done",row)
        self.assertTrue(row["verified"])
        for name in u.REQUIRED:self.assertEqual((self.root/name).read_bytes(),b"# new\n")
        for name,data in self.original.items():self.assertEqual((self.worker.work/row["backup"]/name).read_bytes(),data)
        self.assertFalse(u.Updater(self.root).recovered)

    def test_failure_after_installing_new_file(self):
        self.scheduled()
        with self.fail_at("web/style.css",OSError("test")):row=self.worker.apply_pending()
        self.assertTrue(row["rollback_ok"],row)
        self.verify_original()

    def test_interruption_and_recovery(self):
        self.interrupt()
        restored=u.Updater(self.root)
        self.assertTrue(restored.recovered)
        self.assertTrue(restored.status()["rollback_ok"])
        self.assertFalse(u.Updater(self.root).recovered)
        self.verify_original()

    def test_second_interruption_during_recovery(self):
        self.interrupt()
        original=u._replace
        def stop(path,data):
            original(path,data)
            if path in [self.root/n for n in self.original]:raise PowerLoss()
        with patch.object(u,"_replace",side_effect=stop),self.assertRaises(PowerLoss):
            u.Updater(self.root)
        self.assertTrue(u.Updater(self.root).recovered)
        self.verify_original()

    def test_backup_damage_blocks_recovery(self):
        backup=self.interrupt()
        (backup/"app.py").write_bytes(b"unexpected")
        with self.assertRaises(ValueError):u.Updater(self.root)
        self.assertTrue(self.worker.marker.exists())
        self.assertEqual((self.root/"app.py").read_bytes(),b"# new\n")

    def test_independent_change_is_not_overwritten(self):
        self.interrupt()
        (self.root/"app.py").write_bytes(b"edited by user")
        with self.assertRaises(ValueError):u.Updater(self.root)
        self.assertEqual((self.root/"app.py").read_bytes(),b"edited by user")
        self.assertTrue(self.worker.marker.exists())

    def test_final_pass_detects_change(self):
        self.scheduled()
        original=u._replace
        def late_change(path,data):
            original(path,data)
            if path==self.root/u.MANIFEST:(self.root/"web/app.js").unlink()
        with patch.object(u,"_replace",side_effect=late_change):row=self.worker.apply_pending()
        self.assertEqual(row["status"],"error")
        self.assertTrue(row["rollback_ok"],row)
        self.verify_original()

    def test_early_failure(self):
        self.scheduled()
        with patch.object(u.shutil,"disk_usage") as space:
            space.return_value.free=0
            row=self.worker.apply_pending()
        self.assertEqual(row["status"],"error")
        self.verify_original()

    def test_tampered_journal(self):
        self.interrupt()
        plan=json.loads(self.worker.marker.read_text())
        plan["files"]["Bibliotheque/library.json"]=[None,"f"*64]
        self.worker.marker.write_text(json.dumps(plan))
        with self.assertRaises(ValueError):u.Updater(self.root)
        self.assertTrue(self.worker.marker.exists())

    def test_unmanaged_names_rejected(self):
        for name in ("Bibliotheque/library.json","web/../Bibliotheque/library.json",".dokishelf-updates/x","runtime/python.exe"):
            with self.assertRaises(ValueError):self.worker.stage(package(extra={name:b"unsafe"}))
        self.verify_original()

    def test_concurrent_apply_refused(self):
        self.scheduled()
        with u._exclusive(self.worker.work):row=self.worker.apply_pending()
        self.assertEqual(row["status"],"error")
        self.verify_original()


if __name__=="__main__":unittest.main()
