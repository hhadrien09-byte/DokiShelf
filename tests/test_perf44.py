import os,tempfile,unittest
from pathlib import Path
import app,doki_care,enhanced

class Perf44(unittest.TestCase):
 def setUp(self):
    tmp=tempfile.TemporaryDirectory()
    self.addCleanup(tmp.cleanup)
    self.s=app.Shelf(Path(tmp.name)/'profile')
    self.mid='a'*32
    self.s.state['mods']=[dict(id=self.mid,title='sample',mode='standalone',relative='.',metadata={},exe='sample.exe')]
    self.save=self.s.moddir(self.mid)/'payload'/'game'/'saves'/'slot.save'
    self.save.parent.mkdir(parents=True)
    self.save.write_bytes(b'old')
 def backup(self):
    return doki_care.autosave(self.s,self.mid)['id']
 def test_bytes(self):
    ids=[self.backup() for _ in range(3)]
    self.assertIn(self.backup(),ids)
    st=self.save.stat()
    self.save.write_bytes(b'new')
    os.utime(self.save,ns=(st.st_atime_ns,st.st_mtime_ns))
    new=self.backup()
    self.assertNotIn(new,ids)
    (self.s.vault.snap/(new+'.zip')).write_bytes(b'broken')
    self.assertNotIn(self.backup(),ids+[new])
 def test_session(self):
    p=self.s.root/'sessions'/self.mid
    p.mkdir(parents=True)
    for n in (10,20):
        enhanced.atomic_json(p/'session.json',dict(title='sample',mod_id=self.mid,status='finished',started=1,seconds=n))
        self.assertEqual(enhanced.session_rows(self.s.root)[0]['seconds'],n)

