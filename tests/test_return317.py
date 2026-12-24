import sys,unittest,tempfile,json
from pathlib import Path
from unittest.mock import patch,Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import enhanced

class ReturnTests(unittest.TestCase):
 def test_temporary_lock(self):
    with tempfile.TemporaryDirectory() as tmp:
        dest=Path(tmp)/'session.json'
        original=enhanced.os.replace
        errors=[1,2]
        def busy(src,path):
            if errors:errors.pop();raise PermissionError('busy')
            return original(src,path)
        with patch.object(enhanced.os,'replace',busy):
            enhanced.atomic_json(dest,dict(status='running'))
        self.assertEqual(json.loads(dest.read_bytes()),dict(status='running'))
 def test_ready_worker_consumed_once(self):
    w=enhanced.ReadyWorker()
    p=Mock()
    p.poll.return_value=None
    w.proc=p
    self.assertIs(w.take('session','game.exe',{}),p)
    self.assertIsNone(w.take('session','game.exe',{}))
    p.stdin.close.assert_called_once()
 def test_worker_dead_before_click(self):
    w=enhanced.ReadyWorker()
    w.proc=Mock()
    w.proc.poll.return_value=1
    self.assertIsNone(w.take('slot','game.exe',{}))
 def test_heartbeat_not_fatal(self):
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)
        enhanced.atomic_json(folder/'session.json',dict(mod_id='a'*32,status='starting'))
        write=enhanced.atomic_json
        def deny_live(path,row):
            if row['status']=='running':raise PermissionError('busy')
            write(path,row)
        def wait(proc,exe,baseline,start,publish):
            publish(5,777,False)
            return 0,7,False
        with patch.object(enhanced,'atomic_json',deny_live),patch.object(enhanced,'windows_game_processes',return_value={}),patch.object(enhanced.subprocess,'Popen',return_value=Mock(pid=777)),patch.object(enhanced,'wait_game',wait):
            enhanced.worker(folder,folder/'game.exe',{'crash_reports':False})
        row=enhanced.read_json(folder/'session.json')
        self.assertEqual((row['status'],row['seconds']),('finished',7))

