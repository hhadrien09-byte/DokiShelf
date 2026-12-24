import tempfile,unittest
from types import SimpleNamespace
from pathlib import Path
from unittest.mock import patch,MagicMock
import app
class ProfileRestart(unittest.TestCase):
 def test_restart_after_update(self):
    with tempfile.TemporaryDirectory() as d:
        home=Path(d).resolve()
        s=app.Shelf(home)
        s.vault.action(s,dict(action="new",name="Other"))
        other=app.Shelf(home)
        self.assertNotEqual(other.root,home)
        other.updater=MagicMock()
        other.updater.apply_pending.return_value={"status":"done"}
        other.extras=MagicMock()
        server=MagicMock(server_address=("127.0.0.1",53000))
        with patch.object(app,'Shelf',return_value=other),patch.object(app,'LocalServer',return_value=server),patch.object(app.subprocess,"Popen") as start:
            app.serve_launcher(SimpleNamespace(data=home,port=53000,no_browser=True,silent=False,after_update=False),MagicMock())
            args=start.call_args.args[0]
            root=Path(args[args.index("--data")+1])
            self.assertEqual(root,home)
        restored=app.Shelf(root)
        self.assertEqual(restored.root,other.root)
        self.assertEqual(len(restored.vault.profiles),2)
