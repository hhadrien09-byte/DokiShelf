import tempfile,unittest,os,json
from pathlib import Path
from unittest.mock import patch
import app,doki_renpy as rp

class ExternalSaveTests(unittest.TestCase):
 def setUp(self):
    t=tempfile.TemporaryDirectory()
    self.addCleanup(t.cleanup)
    self.base=Path(t.name)
    mock=patch.dict(os.environ,APPDATA=str(self.base/'mock'))
    mock.start();self.addCleanup(mock.stop)
    self.s=app.Shelf(self.base/'profile')
    self.folder=self.base/'mock'/'RenPy'/'Météore'
    self.folder.mkdir(parents=True)
    for name in ['slot.save','persistent','other.json','x.exe']:
        (self.folder/name).write_bytes(b"demo")
    self.key=rp.identity(self.folder.name)
 def call(self,op,**kw):
    return self.s.vault.action(self.s,dict(action='rp-'+op,**kw))
 def backup(self):
    self.assertEqual(self.call('backup',keys=[self.key,self.key])['saved'],1)
    return self.call('list')['backups'][0]['id']
 def test_opt_in(self):
    self.assertFalse((self.s.root/'renpy-copies').exists())
    self.s.vault.action(self.s,{'action':'batch'})
    self.assertFalse((self.s.root/'renpy-copies').exists())
    self.assertEqual(self.call('list')['items'][0]['count'],2)
 def test_unchanged_original(self):
    key=self.backup()
    (self.folder/'slot.save').write_bytes(b"new")
    self.assertEqual(self.call('verify',id=key)['count'],2)
    dest=Path(self.call('recover',id=key)['path'])
    self.assertTrue(dest.is_relative_to(self.s.root))
    self.assertEqual((self.folder/'slot.save').read_bytes(),b"new")
    self.assertEqual((dest/'slot.save').read_bytes(),b"demo")
    self.assertEqual({p.name for p in dest.iterdir()},{'slot.save','persistent'})
    self.assertNotEqual(dest,Path(self.call('recover',id=key)['path']))
 def test_unknown_folder(self):
    for k in ([],['../'],[str(self.folder)],['g'*64]):
        with self.assertRaises(ValueError):self.call('backup',keys=k)
 def test_lost_source(self):
    key=self.backup()
    with patch.dict(os.environ,APPDATA=''):
        self.assertEqual(self.call('list')['items'],[])
        self.assertEqual(self.call('recover',id=key)['count'],2)
 def test_tamper(self):
    key=self.backup()
    (rp.store(self.s)/(key+'.zip')).write_bytes(b'changed')
    for op in ('recover','verify'):
        with self.assertRaises(ValueError):self.call(op,id=key)
 def test_bad_index(self):
    key=self.backup()
    (rp.store(self.s)/(key+'.json')).write_text('[]')
    self.assertEqual(self.call('list')['invalid'],1)
 def test_running(self):
    key=self.backup()
    self.s.busy=True
    with self.assertRaises(ValueError):self.call('backup',keys=[self.key])
    with self.assertRaises(ValueError):self.call('recover',id=key)
 def test_share(self):
    self.s.state['mods']=[{'title':'A'},{'title':'B'}]
    with patch.object(rp.doki_care,'scan',return_value={'save':'météore'}):
        self.assertEqual(self.call('list')['items'][0]['mods'],['A','B'])
