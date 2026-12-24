import os,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import doki_workspace as w

class Checkpoints(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.lib=Path(tmp.name)/'library.json'
        self.old=b'{"mods":[],"tiers":[]}'
        self.lib.write_bytes(self.old)
        self.snapshot=self.lib.with_name('library.before-update.json')

    def test_locked(self):
        real=os.replace
        calls=[]
        def locked(src,dest):
            calls.append(src)
            if len(calls)<3:raise PermissionError
            real(src,dest)
        with patch.object(os,'replace',locked):
            w.write_library(self.lib,{'notes':'été'})
        self.assertEqual(len(calls),3)
        self.assertEqual(json.loads(self.lib.read_bytes()),{'notes':'été'})

    def test_failure(self):
        with patch.object(os,'replace',side_effect=PermissionError),patch.object(w.time,'sleep'):
            with self.assertRaises(PermissionError):w.write_library(self.lib,{})
        self.assertEqual(self.lib.read_bytes(),self.old)
        self.assertEqual(list(self.lib.parent.glob('*.tmp')),[])

    def test_checkpoint(self):
        w.before_update(self.lib)
        self.assertEqual(self.snapshot.read_bytes(),self.old)
        self.lib.write_bytes(b'{}')
        with self.assertRaises(ValueError):w.before_update(self.lib)
        self.assertEqual(self.snapshot.read_bytes(),self.old)

    def test_flush_failure(self):
        with patch.object(os,'fsync',side_effect=OSError):
            with self.assertRaises(OSError):w.write_library(self.lib,{})
        self.assertEqual(self.lib.read_bytes(),self.old)
