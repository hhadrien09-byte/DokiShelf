import tempfile,unittest,zipfile
from pathlib import Path
from unittest.mock import patch
import app,doki_storage44 as storage,doki_care as care,discovery,doki_v22

class Remove454(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory(dir=Path.cwd())
        self.addCleanup(tmp.cleanup)
        self.s=app.Shelf(Path(tmp.name)/'profile')
        self.s.extras.enabled=False
        self.zip=Path(tmp.name)/'test.zip'
        with zipfile.ZipFile(self.zip,'w') as archive:archive.writestr('game/script.rpy','test')
        self.key=discovery.catalog()[0]['id']
        self.m=self.s.import_mod(self.zip,'test.zip',self.key)
        self.m.update(notes='Example',tier=self.s.state['tiers'][0]['id'],rating=8)
        self.mid=self.m['id']
        self.root=self.s.moddir(self.mid)
        self.slot=self.root/'installed/game/saves/1.save'
        self.slot.parent.mkdir(parents=True)
        self.slot.write_bytes(b'progress')
        (self.root/'installed/game/extra.rpa').write_bytes(b'game')
        self.s.save()
    def op(self,k='uninstall',confirmed=True):
        return storage.action(self.s,dict(id=self.mid,action=k,confirmed=confirmed))
    def test_roundtrip(self):
        self.assertTrue(self.op()['savedBytes'])
        self.assertFalse((self.root/'payload').exists())
        self.assertFalse((self.root/'installed').exists())
        v=self.s.view()
        self.assertFalse(v['catalog'][0]['installed'])
        self.assertTrue(v['mods'][0]['tier'])
        self.assertFalse(v['mods'][0]['ready'])
        for i in range(2):
            if i:self.op()
            restored=self.s.import_mod(self.zip,'new.zip',self.key)
            self.assertEqual(restored['id'],self.mid)
            self.assertEqual(restored['notes'],'Example')
            self.assertEqual((self.root/'payload/game/saves/1.save').read_bytes(),b'progress')
            self.assertEqual(len(self.s.state['mods']),1)
    def test_remove_and_recover(self):
        self.op('remove')
        self.assertFalse(self.s.state['mods'])
        self.assertFalse(self.slot.exists())
        care.recover(self.s,self.mid)
        self.assertTrue(self.s.record(self.mid)['uninstalled'])
        self.s.import_mod(self.zip,'manual.zip',reinstall_id=self.mid)
        self.assertEqual((self.root/'payload/game/saves/1.save').read_bytes(),b'progress')
    def test_no_confirmation(self):
        for op in ('uninstall','remove'):
            with self.assertRaises(ValueError):self.op(op,False)
        self.assertTrue(self.slot.exists())
    def test_active(self):
        with patch.object(self.s,'active_mods',return_value={self.mid}):
            with self.assertRaises(ValueError):self.op('remove')
        self.assertTrue(self.slot.exists())
    def test_failure(self):
        with patch.object(self.s,'save',side_effect=OSError('read only')):
            for op in ('uninstall','remove'):
                with self.assertRaises(OSError):self.op(op)
                self.assertEqual(self.slot.read_bytes(),b'progress')
                self.assertNotIn('uninstalled',self.s.record(self.mid))
    def test_archived(self):
        self.op('archive')
        self.op()
        self.assertFalse((self.root/'cold.zip').exists())
        self.assertEqual(next(self.root.rglob('1.save')).read_bytes(),b'progress')
    def test_sort(self):
        self.assertEqual(doki_v22.appearance({})['library_sort'],'recent')
        self.assertEqual(doki_v22.appearance({'library_sort':'default'})['library_sort'],'default')
        self.assertEqual(doki_v22.appearance({'library_sort':'recent'})['library_sort'],'recent')
