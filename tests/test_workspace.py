import unittest,tempfile,zipfile,base64,json
from unittest.mock import Mock
from pathlib import Path
import doki_workspace as w,doki_journal as j

class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.s=Mock()
        self.s.state={"journal3":{"marks":{"local":{"wish":True,"tags":"keep"}}}}
        self.s.vault.saves.return_value=self.root
    def test_backup(self):
        p=self.root/"library.json"
        p.write_bytes(b'{"mods":[]}')
        w.backup(p)
        p.write_bytes(b'{}')
        w.backup(p)
        self.assertEqual((self.root/"library.pre-3.1.json").read_bytes(),b'{"mods":[]}')
    def test_scope(self):
        w.put(self.s,{"key":"memNotes","value":{"a":"b"}})
        self.assertEqual(self.s.state["workspace31"]["memNotes"]["a"],"b")
        for key,value in [("../a",True),("foo",{"__proto__":{}}),("foo","x"*512001)]:
            with self.assertRaises(ValueError):w.put(self.s,{"key":key,"value":value})
    def test_rollback(self):
        self.s.save.side_effect=OSError()
        with self.assertRaises(OSError):w.put(self.s,{"key":"memNotes","value":"1"})
        self.assertNotIn("memNotes",self.s.state["workspace31"])
    def test_linked(self):
        r=w.linked_patch(self.s,{"key":"wish","id":"local","value":False},j.patch,ValueError,{"local":"cat"})
        self.assertEqual(r["marks"]["local"],{"tags":"keep"})
        self.assertFalse(r["marks"]["cat"]["wish"])
    def test_batch(self):
        with self.assertRaises(ValueError):j.patch(self.s,{"key":"batchTags","value":{"local":"x","bad/":"x"}},ValueError)
        self.assertEqual(self.s.state["journal3"]["marks"]["local"]["tags"],"keep")
    def test_save(self):
        (self.root/"saves").mkdir()
        with zipfile.ZipFile(self.root/"saves"/"1.save","w") as z:
            z.writestr("screenshot.png",Path("web/club.png").read_bytes())
            z.writestr("log",b"not a serialized object")
        self.assertIn("image",w.latest_game_save(self.s,"mid"))
    def test_bad_save(self):
        (self.root/"saves").mkdir()
        (self.root/"saves"/"2.save").write_bytes(b"old format")
        self.assertNotIn("image",w.latest_game_save(self.s,"mid"))

