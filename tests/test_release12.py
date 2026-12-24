import json,unittest,os,tempfile,threading
from types import SimpleNamespace
from unittest.mock import patch,Mock
from pathlib import Path
import updater as u

class Feed(unittest.TestCase):
 def setUp(self):
    self.row=json.loads('{\n  "version": "4.6.0-beta.12",\n  "sha256": "fd1e94779f5e2424db40807a6b94f0889a0ef19babc273cb118bb5dfbe929a67",\n  "edition": "public",\n  "signature": "esDns+HS3rpbKOw2PiMko1zHhRt9tN9iN7yOGqlQc2hnWGYLrROOD3CoWILeD6uKuSUpYibtXlaXqkSC/T37gAE4GjqpqPbxQC/7krMpFcVQjZrinju2byswmnwcJ3XxC5cUev459tp84Z0ajLxr3uvjTGBidrHiEqJgXffIUF/gKof+2EePSEL6dVAu2JNLnIdmgToyc+t+FBplf0LLhHT4kC7epsqe/dMCXN/GPJQ7AktghDD6JGiUcPlbyVXdxr6dDA3SrBtUKamjpO3WB2ROt9YpC21f0tHgbwmUcORTn4+96Sb4Xm/r2qauds4UerrSEfhdD4OMi26NkuIHbZt/2RcoByR0wZjEUI1C4nnACcAhMvn7bovdbGCwHuUatCKFjnEPasLEdc2wMRXX5146l4Ypr6RKQtMTvqWm+8LB7InPMIfpH+8PXLz3nXnqpuldBo++tj1nA5+4MxeH+oEhpC2sARUddgrsR55MMNqjGJhRRSUptoSPbEXaYt5T"\n}')
    self.feed=patch.object(u,"RELEASE_FEED","https://updates.invalid/release.json")
    self.feed.start()
    self.addCleanup(self.feed.stop)
    self.s=SimpleNamespace(state={"journal3":{"installUpdates":True}},root="profile",lock=threading.RLock(),
        active_mods=lambda:[],busy=False,downloads=SimpleNamespace(list=lambda:[]),statefile="library.json",
        updater=SimpleNamespace(current="4.6.0-beta.11",pending=None,staged=None))
 @unittest.skipUnless(os.name=="nt","Windows release verification")
 def test_signature(self):
    u.verify_release(self.row)
    for k,v in [("version","99.1.0"),("sha256","1"*64),("edition","other"),("signature","A"*512),("signature",None)]:
        with self.assertRaises(ValueError):u.verify_release({**self.row,k:v})
 def test_offline(self):
    with patch.object(u,"check_release") as check:
        for prefs in [{"installUpdates":False},{"installUpdates":True,"offline":True}]:
            self.s.state["journal3"]=prefs
            u.prepare_automatic(self.s)
        check.assert_not_called()
 def test_protect(self):
    s=self.s
    s.prepared12=(s.root,self.row["version"],u.sha(b"zip"),b"zip")
    backup=Mock()
    for key,value in [("active_mods",lambda:["game"]),("removing",{"a":1}),("busy",True),("root","new"),("downloads",SimpleNamespace(list=lambda:[{"status":"downloading"}]))]:
        with patch.object(s,key,value,create=True):self.assertFalse(u.schedule_on_exit(s,backup))
    s.state["journal3"]["installUpdates"]=False
    self.assertFalse(u.schedule_on_exit(s,backup))
    backup.assert_not_called()
 def test_corrupt(self):
    with patch.object(u,"check_release",return_value={**self.row,"available":True}),patch.object(u,"_release_bytes",return_value=b"changed"):
        with self.assertRaises(ValueError):u.prepare_automatic(self.s)
        self.assertFalse(getattr(self.s,"prepared12",None))
 def test_https(self):
    with self.assertRaises(ValueError):u._release_bytes("http://updates.invalid/file",100)
    with self.assertRaises(ValueError):u._release_bytes("https://elsewhere.invalid/file",100)
