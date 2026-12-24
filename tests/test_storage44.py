from pathlib import Path
import tempfile,unittest,zlib,copy
from types import SimpleNamespace
from unittest.mock import patch
import app,doki_storage44 as storage,doki_v26 as studio


class Storage44(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory(dir=Path.cwd())
        self.addCleanup(tmp.cleanup)
        self.s=app.Shelf(Path(tmp.name)/'profile')
        self.m=dict(id='a'*32,mode='standalone',title='Example',status='En cours',relative='.')
        self.s.state['mods'].append(self.m)
        self.folder=self.s.moddir(self.m['id'])
        self.game=self.folder/'payload'/'game'
        self.cache=self.game/'cache'
        self.cache.mkdir(parents=True)
        self.slot=self.game/'saves'/'a.save'
        self.slot.parent.mkdir()
        self.slot.write_bytes(b'only copy')
        self.generated=self.cache/'bytecode.rpyb'
        self.generated.write_bytes(zlib.compress(b'example'))

    def call(self,op):
        return storage.action(self.s,{'action':op,'id':self.m['id']})

    def test_roundtrip(self):
        ext=self.folder/'installed'/'game'/'saves'
        ext.mkdir(parents=True)
        (ext/'persistent').write_bytes(b'preferences')
        (ext/'empty').mkdir()
        old=copy.deepcopy(self.m)
        stamp=self.slot.stat().st_mtime_ns
        self.assertTrue(self.call('list')['mods'][0]['canArchive'])
        self.call('archive')
        self.assertTrue(self.call('list')['mods'][0]['canRestore'])
        self.assertFalse(self.game.exists())
        self.call('restore')
        self.assertEqual(self.m,old)
        self.assertEqual(self.slot.read_bytes(),b'only copy')
        self.assertEqual(self.slot.stat().st_mtime_ns,stamp)
        self.assertTrue((ext/'empty').is_dir())
        self.assertEqual((ext/'persistent').read_bytes(),b'preferences')
        self.assertEqual(self.call('list')['cacheCount'],1)

    def test_quarantined_archive_compatibility(self):
        self.call('archive')
        studio.restore(self.s,self.m)
        self.assertEqual(self.slot.read_bytes(),b'only copy')

    def test_clean(self):
        data=zlib.compress(b'do not touch')
        for n in ('secret.save','persistent','mod.rpyb','script.rpy','user.txt'):
            (self.cache/n).write_bytes(data)
        (self.cache/'screens.rpyb').write_bytes(b'not a cache')
        self.assertEqual(self.call('clean')['files'],1)
        self.assertFalse(self.generated.exists())
        self.assertEqual(len(list(self.cache.iterdir())),6)
        self.assertEqual(self.slot.read_bytes(),b'only copy')

    def test_archive_collision(self):
        self.call('archive')
        self.game.mkdir(parents=True)
        with self.assertRaises(ValueError):self.call('restore')
        self.assertTrue((self.folder/studio.COLD).is_file())

    def test_cannot_modify_live(self):
        with patch.object(self.s,'active_mods',return_value={self.m['id']}):
            self.assertFalse(self.call('list')['mods'][0]['canClean'])
            for op in ('archive','clean','restore'):
                with self.assertRaises(ValueError):self.call(op)
        self.assertTrue(self.generated.exists())

    def test_copy_failure(self):
        with patch.object(storage.vault,'same_file',return_value=False):
            with self.assertRaises(ValueError):self.call('archive')
        self.assertFalse((self.folder/studio.COLD).exists())
        self.assertEqual(self.slot.read_bytes(),b'only copy')

    def test_rollback(self):
        real=storage._snapshot
        def snapshot(folder):
            if folder.name.startswith('.original44-'):raise ValueError('changed')
            return real(folder)
        with patch.object(storage,'_snapshot',snapshot):
            with self.assertRaises(ValueError):self.call('archive')
        self.assertFalse((self.folder/studio.COLD).exists())
        self.assertEqual(self.slot.read_bytes(),b'only copy')

    def test_link_skip(self):
        stat=Path.stat
        def linked(path,*args,**kwargs):
            st=stat(path,*args,**kwargs)
            if path not in (self.generated,studio.storage_path(self.generated)):return st
            return SimpleNamespace(st_mode=st.st_mode,st_size=st.st_size,st_mtime_ns=st.st_mtime_ns,st_nlink=2,st_file_attributes=0)
        with patch.object(Path,'stat',linked):
            for op in ('archive','clean'):
                with self.assertRaises(ValueError):self.call(op)
        self.assertTrue(self.generated.exists())

    def test_traversal(self):
        self.m['relative']='../other'
        with self.assertRaises(ValueError):self.call('clean')
        self.assertFalse(self.call('list')['mods'][0]['canClean'])

