import unittest
from unittest.mock import Mock,patch
import doki_journal as j
import updater as u
class Welcome(unittest.TestCase):
 def test_once(self):
    s=Mock(state={})
    self.assertTrue(j.observe(s,[])["invite13"])
    j.patch(s,{"key":"invite13","value":False},ValueError)
    self.assertFalse(j.observe(s,[])["invite13"])
    with self.assertRaises(ValueError):j.patch(s,{"key":"invite13","value":True},ValueError)
 def test_existing(self):
    self.assertNotIn("invite13",j.observe(Mock(state={"journal3":{"history":{}}}),[]))
 def test_default(self):
    with patch.object(u,"RELEASE_FEED","https://updates.invalid/release.json"):
        self.assertTrue(u.automatic_enabled(Mock(state={},closing469=False)))
