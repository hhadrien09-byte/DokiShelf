"""Exercise Windows UI startup decisions without opening any real windows."""
from pathlib import Path
import io, sys, os, unittest
from unittest.mock import patch, Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import app

@unittest.skipUnless(os.name=="nt","Windows UI")
class Startup(unittest.TestCase):
    def setUp(self):
        for p in (patch.dict(os.environ,{"DOKISHELF_BROWSER":"0"}),
                  patch.object(Path,"is_file",return_value=True),
                  patch.object(Path,"exists",return_value=True)):
            p.start()
            self.addCleanup(p.stop)
        self.url="http://127.0.0.1:23456"
        def mocked(target):
            p=patch(target)
            self.addCleanup(p.stop)
            return p.start()
        self.process=mocked("app.subprocess.Popen")
        self.default=mocked("app.webbrowser.open")
        self.retry=mocked("app.native_recovery")
        self.retry.return_value=False
    def test_native_ready(self):
        self.process.return_value=Mock(stdout=io.BytesIO(b"READY\r\n"))
        app.open_window(self.url)
        self.assertEqual(self.process.call_count,1)
        self.assertEqual(self.process.call_args[0][0][1],"23456")
        self.default.assert_not_called()
    def test_no_runtime(self):
        self.retry.return_value=True
        self.process.side_effect=[Mock(stdout=io.BytesIO(b""),poll=lambda:1),Mock(stdout=io.BytesIO(b"READY\n"))]
        app.open_window(self.url)
        self.assertEqual(self.process.call_count,2)
        self.assertEqual(self.process.call_args[0][0][1],"23456")
        self.default.assert_not_called()
    def test_edge_failure(self):
        self.process.side_effect=OSError("test")
        app.open_window(self.url)
        self.retry.assert_called_once()
        self.default.assert_not_called()
    def test_upgrade_from_30(self):
        with patch.object(Path,"is_file",return_value=False):
            app.open_window(self.url)
        self.assertEqual(self.process.call_count,1)
        self.assertIn("--app="+self.url,self.process.call_args[0][0])
    def test_user_browser_override(self):
        os.environ["DOKISHELF_BROWSER"]="1"
        app.open_window(self.url)
        self.assertIn("--app="+self.url,self.process.call_args[0][0])
        self.assertEqual(self.process.call_count,1)

if __name__=="__main__":unittest.main()
