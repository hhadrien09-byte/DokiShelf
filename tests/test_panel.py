import sys,unittest,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import doki_panel as panel
class PanelTest(unittest.TestCase):
 def setUp(self):
    tmp=tempfile.TemporaryDirectory()
    self.addCleanup(tmp.cleanup)
    self.game=Path(tmp.name)
    self.src=self.game/(panel.NAME+'.rpy')
    self.twin=self.game/(panel.NAME+'.rpyc')
 def test_cycle(self):
    other=self.game/'screens.rpy'
    other.write_bytes(b"untouched")
    panel.prepare(self.game,True)
    self.assertEqual(self.src.read_bytes(),panel.SOURCE)
    self.twin.write_bytes(b'compiled')
    panel.clean(self.game)
    self.assertEqual(list(self.game.iterdir()),[other])
    self.assertEqual(other.read_bytes(),b'untouched')
 def test_existing(self):
    for p in (self.twin,self.src):
        p.write_bytes(b'game')
        with self.assertRaises(ValueError):panel.prepare(self.game,True)
        self.assertEqual(p.read_bytes(),b'game')
 def test_recover(self):
    panel.prepare(self.game,True)
    panel.prepare(self.game,False)
    self.assertFalse(self.src.exists())
 def test_signal(self):
    f=self.game/'return314.txt'
    for b in (b'1'*21,b'open',b'../../',b''):
        f.write_bytes(b)
        self.assertEqual(panel.signal(self.game),'')
    f.write_bytes(b'123456')
    self.assertEqual(panel.signal(self.game),'123456')

