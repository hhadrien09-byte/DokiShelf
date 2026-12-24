import sys,unittest,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import app

class ArchiveTest(unittest.TestCase):
 def setUp(self):
    tmp=tempfile.TemporaryDirectory()
    self.addCleanup(tmp.cleanup)
    self.s=app.Shelf(Path(tmp.name))
    self.m=dict(id='a'*32,mode='standalone',relative='Redux',exe='ExitMusicRedux.exe')
    self.p=self.s.moddir(self.m['id'])/'payload'/'Redux'
    self.g=self.p/'game'
    self.g.mkdir(parents=True)
    (self.g/'scripts.rpa').write_bytes(b'mod')
    self.b=self.s.root/'base'
    (self.b/'game').mkdir(parents=True,exist_ok=True)
    (self.b/'DDLC.exe').touch()
    for name in ['scripts','audio','images','fonts']:(self.b/'game'/(name+'.rpa')).write_bytes(b'base')
 def test_redux(self):
    (self.g/'audio.rpa').write_bytes(b'custom')
    self.s.complete_standalone(self.m,self.p)
    for name in ['images','fonts']:self.assertEqual((self.g/(name+'.rpa')).read_bytes(),b'base')
    self.assertEqual((self.g/'scripts.rpa').read_bytes(),b'mod')
    self.assertEqual((self.g/'audio.rpa').read_bytes(),b'custom')
    self.assertEqual(self.s.standalone_requirements(self.m),[])
 def test_renamed(self):
    self.m['exe']='Unknown.exe'
    self.assertEqual(self.s.standalone_requirements(self.m),[])
    (self.p/'traceback.txt').write_text('Exception: DDLC archive files not found in /game folder.')
    self.assertEqual(len(self.s.standalone_requirements(self.m)),3)
 def test_incomplete(self):
    (self.b/'game/images.rpa').unlink()
    with self.assertRaises(app.AppError):self.s.complete_standalone(self.m,self.p)
    self.assertFalse((self.g/'audio.rpa').exists())

