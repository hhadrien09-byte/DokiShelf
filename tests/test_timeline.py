import tempfile,unittest,time
from pathlib import Path
from unittest.mock import patch
import app,enhanced

class TimelineTests(unittest.TestCase):
 def setUp(self):
    root=tempfile.TemporaryDirectory()
    self.addCleanup(root.cleanup)
    self.s=app.Shelf(Path(root.name))
    now=int(time.time())
    self.rows=[dict(id='%032x'%i,mod_id='b'*32 if 0<i<251 else 'a'*32,title="test",started=now-300*i,seconds=60 if i else 0,status="finished",saves=0,choices=0,dialogues=0,path="private",telemetry={"personal":1}) for i in range(252)]
 def test_history(self):
    with patch.object(enhanced,'session_rows',return_value=self.rows):
        data=self.s.timeline319()['sessions']
    self.assertEqual(len(data),252)
    self.assertEqual(set(data[0]),{'id','mod_id','title','started','ended','seconds','status'})
 def test_old_session(self):
    self.s.state['mods']=[dict(id='a'*32,mode="standalone",relative=".",title="test",status="À faire",play_seconds=0,exe="foo.exe",rating=None,tier=None,cover=None,notes="",source="test.zip",added=1)]
    with patch.object(enhanced,'session_rows',return_value=self.rows):
        data=self.s.view()
    self.assertEqual(len(data['sessions']),250)
    self.assertEqual(data['mods'][0]['last_session319'],self.rows[-1]['started'])
    self.assertNotIn('last_session319',self.s.state['mods'][0])


