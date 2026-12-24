from pathlib import Path
import tempfile,time,sys,unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import app,enhanced
class LaunchTests(unittest.TestCase):
 def setUp(self):
    temp=tempfile.TemporaryDirectory()
    self.addCleanup(temp.cleanup)
    self.s=app.Shelf(Path(temp.name))
    self.mid="a"*32
    self.s.state['mods']=[dict(id=self.mid,relative='.',mode='standalone',title='test',play_seconds=0,status='En cours')]
    (self.s.moddir(self.mid)/'payload').mkdir(parents=True)
    self.folder=self.s.root/'sessions'/('b'*32)
    self.folder.mkdir(parents=True)
    self.write('running')
    self.s.track()
 def write(self,state):
    enhanced.atomic_json(self.folder/'session.json',dict(mod_id=self.mid,status=state,pid=333,game_embed=True,started=time.time(),heartbeat=time.time(),seconds=0))
 def test_poll_reads_only_live_session(self):
    with patch.object(enhanced,'session_rows',side_effect=AssertionError):
        self.assertEqual(self.s.panel_snapshot()[self.mid]['game_pid'],333)
        (self.folder/'return314.txt').write_text('123')
        self.assertEqual(self.s.panel_snapshot()[self.mid]['game_return'],'123')
        self.write('finished')
        self.assertEqual(self.s.panel_snapshot(),{})
 def test_bootstrap(self):
    self.write('starting')
    self.assertEqual(self.s.panel_snapshot()[self.mid]['game_pid'],0)
    self.write('running')
    self.assertEqual(self.s.panel_snapshot()[self.mid]['game_pid'],333)
 def test_heartbeat(self):
    enhanced.atomic_json(self.folder/'session.json',dict(mod_id=self.mid,status='running',heartbeat=0))
    self.assertEqual(self.s.panel_snapshot(),{})

