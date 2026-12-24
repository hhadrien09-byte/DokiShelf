import tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from app import Shelf
class RecoveryTests(unittest.TestCase):
 def setUp(self):
    root=tempfile.TemporaryDirectory()
    self.addCleanup(root.cleanup)
    self.s=Shelf(Path(root.name))
    self.v=self.s.vault
    self.mid="a"*32
    self.s.state["mods"].append(dict(id=self.mid,relative=".",mode="standalone",title="demo",play_seconds=0,status="demo",tier=None,rating=None,added=1))
    self.folder=self.s.moddir(self.mid)/"payload"/"game"/"saves"
    self.folder.mkdir(parents=True)
    self.file=self.folder/"1-1.save"
    self.file.write_bytes(b"data")
 def op(self,action,**kw):
    return self.v.action(self.s,dict(action=action,**kw))
 def first(self):
    return self.op('list')['copies'][0]['id']
 def test_changed_equal_length(self):
    self.assertEqual(self.op('batch')['saved'],1)
    self.assertEqual(self.op('batch')['same'],1)
    self.file.write_bytes(b"diff")
    self.assertEqual(self.op('batch')['saved'],1)
    self.assertEqual(len(self.op("list")["copies"]),2)
 def test_verify_read_only(self):
    self.op("batch")
    self.file.write_bytes(b"new")
    self.assertEqual(self.op("verify",id=self.first())["files"],1)
    self.assertEqual(self.file.read_bytes(),b"new")
 def test_bad_index(self):
    self.op("batch")
    (self.v.snap/("c"*32+".json")).write_bytes(b"bad")
    self.assertEqual(self.op("list")["invalid"],1)
    self.assertEqual(len(self.op("list")["copies"]),1)
 def test_tamper_no_replace(self):
    self.op("batch")
    key=self.first()
    (self.v.snap/(key+".zip")).write_bytes(b"bad")
    for action in ('verify','restore'):
        with self.assertRaises(ValueError):self.op(action,id=key)
    self.assertEqual(self.file.read_bytes(),b"data")
    self.assertEqual(self.op("batch")["saved"],1)
 def test_idle_only(self):
    self.s.busy=True
    with self.assertRaises(ValueError):self.op('batch')
 def test_partial(self):
    with patch.object(self.v,'snapshot',side_effect=OSError()):
        self.assertEqual(self.op('batch')['failed'],[self.mid])
    self.assertEqual(self.file.read_bytes(),b"data")
 def test_empty(self):
    self.file.unlink()
    self.assertEqual(self.op('batch')['empty'],1)

