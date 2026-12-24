from pathlib import Path
import tempfile,threading,unittest,zipfile,struct,os
from unittest.mock import Mock
import doki_reading43 as r

class Reading(unittest.TestCase):
 def setUp(self):
    temp=tempfile.TemporaryDirectory()
    self.addCleanup(temp.cleanup)
    self.game=Path(temp.name)/'game'
    self.folder=self.game/'saves'
    self.folder.mkdir(parents=True)
    self.s=Mock(lock=threading.RLock(),state={})
    self.s.vault.saves.return_value=self.game
    self.s.panel_snapshot.return_value={}
 def test_scenes(self):
    for i in range(9):
        name=self.folder/(str(i)+'.save')
        with zipfile.ZipFile(name,'w') as z:
            z.writestr('screenshot.png',b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR'+struct.pack('>II',10000 if i==8 else 1,1))
            z.writestr('log','private')
        os.utime(name,(1700000000+i,)*2)
    rows=r.scenes(self.s,'m')['items']
    self.assertEqual(len(rows),6)
    self.assertEqual(rows[0]['name'],'8.save')
    self.assertFalse(rows[0]['image'])
    self.assertTrue(rows[1]['image'].startswith('data:image/png;base64,'))
    self.assertNotIn('private',str(rows))
 def test_bad_save(self):
    (self.folder/'a.save').write_bytes(b'unreadable')
    self.assertNotIn('image',r.scenes(self.s,'m')['items'][0])
 def test_warm(self):
    (self.game/'scripts.rpa').write_bytes(b'1234')
    self.assertEqual(r.warm(self.s,'m')['bytes'],0)
    self.s.state={'workspace31':{'play40':{'warm43':True}}}
    self.s.panel_snapshot.return_value={'m':{}}
    self.assertEqual(r.warm(self.s,'m')['bytes'],0)
    self.s.panel_snapshot.return_value={}
    self.assertEqual(r.warm(self.s,'m')['bytes'],4)
    self.assertEqual(r.warm(self.s,'m')['bytes'],0)

