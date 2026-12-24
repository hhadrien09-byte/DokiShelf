"""Protocol tests run the actual embedded Python, without starting a game."""
import os
from pathlib import Path
import tempfile
import textwrap
import types
import unittest
from unittest.mock import patch

import doki_panel as panel


class BridgeTest(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.folder=self.root/("a"*32)
        self.folder.mkdir()
        self.t=1800000000
        self.slots={"1-1":"original"}
        self.opened=[]
        self.screens={"say"}
        self.menu_allowed=True
        env=patch.dict(os.environ,{"DOKISHELF_MENU_314":str(self.folder/"return314.txt"),
                                   "DOKISHELF_EVENT_317":self.folder.name})
        clock=patch("time.time",side_effect=lambda:self.t)
        env.start();self.addCleanup(env.stop)
        clock.start();self.addCleanup(clock.stop)
        def menu(name):
            def invoke():
                self.opened.append((name,panel.status(self.folder)))
            return type("Menu",(),{"get_sensitive":lambda _:self.menu_allowed,
                                   "__call__":lambda _:invoke()})()
        self.api=types.SimpleNamespace(
            store=types.SimpleNamespace(_menu=False,main_menu=False,_game_menu_screen="save"),
            get_screen=self.screens.__contains__, has_screen=lambda name:name in ("save","load"),
            show_screen=self.screens.add,hide_screen=self.screens.discard,
            restart_interaction=lambda:None,newest_slot=lambda:next(reversed(self.slots),None),
            can_load=self.slots.__contains__,list_slots=lambda:list(self.slots),
            save=lambda name,extra_info:self.slots.__setitem__(name,extra_info),
            load=lambda name:self.opened.append(name),notify=lambda msg:None
        )
        snippet=panel.SOURCE.decode("ascii").split("init 990 python:\n")[1].split("screen dokishelf_resume_40():")[0]
        self.ctx=dict(renpy=self.api,config=types.SimpleNamespace(interact_callbacks=[]),ShowMenu=menu)
        exec(textwrap.dedent(snippet),self.ctx)
        self.ctx["_dks314_check"]()
        self.assertIn("dokishelf_bridge_42",self.screens)
        self.tick=self.ctx["_dks42_tick"]
        self.tick()

    def send(self,name):
        state=panel.command(self.folder,name)
        self.assertEqual(state["pending"],name)
        self.assertEqual(state["result"],"")
        self.tick()
        state=panel.status(self.folder)
        self.assertEqual(state["action"],name)
        self.assertEqual(state["pending"],"")
        return state

    def test_exit_save_while_paused(self):
        self.api.quit=lambda:self.opened.append("quit")
        self.send("pause")
        self.send("quick")
        quick=self.api.newest_slot()
        state=self.send("quit")
        self.assertFalse(state["paused"])
        self.assertTrue(state["exit_saved"])
        self.tick()
        self.assertEqual(self.opened,["quit"])
        self.assertEqual(len(self.slots),3)
        self.assertEqual(self.slots[quick],"DokiShelf")
        self.assertEqual(self.slots["1-1"],"original")
        self.assertTrue(self.api.newest_slot().startswith("dokishelf-exit-"))

    def test_exit_without_playable_scene(self):
        self.api.quit=lambda:self.opened.append("quit")
        self.api.store.main_menu=True
        self.t+=3;self.tick()
        self.assertFalse(self.send("quit")["exit_saved"])
        self.assertEqual(self.opened,["quit"])
        self.assertEqual(self.slots,{"1-1":"original"})

    def test_exit_failure_stays_open(self):
        self.api.quit=lambda:self.opened.append("quit")
        self.send("pause")
        for side in (IOError("full"),None):
            with patch.object(self.api,"save",side_effect=side):
                state=self.send("quit")
                self.assertEqual(state["result"],"failed")
                self.assertFalse(state["exit_saved"])
                self.assertTrue(state["paused"])
        self.slots["dokishelf-exit-"+"c"*32]="preserved"
        with patch.object(panel.secrets,"token_hex",return_value="c"*32):
            self.assertEqual(self.send("quit")["result"],"failed")
        self.assertEqual(self.slots["dokishelf-exit-"+"c"*32],"preserved")
        panel.command(self.folder,"quit")
        self.menu_allowed=False
        self.tick()
        self.assertEqual(panel.status(self.folder)["result"],"failed")
        self.assertFalse(self.opened)

    def test_history_and_night_filter(self):
        with self.assertRaises(ValueError):panel.command(self.folder,"history")
        self.api.has_screen=lambda name:name in ("save","load","history")
        self.t+=3;self.tick()
        self.assertTrue(panel.status(self.folder)["can_history"])
        self.send("pause")
        self.assertTrue(self.send("night")["night"])
        self.assertTrue(panel.status(self.folder)["paused"])
        self.assertFalse(self.send("history")["paused"])
        self.assertEqual(self.opened[-1][0],"history")
        self.assertFalse(self.send("day")["night"])

    def test_only_registered_translations(self):
        prefs=self.api.store._preferences=types.SimpleNamespace(language=None)
        self.api.known_languages=lambda:{"de","fr_ca","french"}
        self.api.change_language=lambda x:setattr(prefs,"language",x)
        self.t+=3;self.tick()
        self.assertTrue(self.send("french")["french"])
        self.assertEqual(prefs.language,"french")
        self.assertFalse(self.send("original")["french"])
        self.assertIsNone(prefs.language)
        self.api.known_languages=lambda:{"de","fr_fake"}
        self.t+=3;self.tick()
        self.assertFalse(panel.status(self.folder)["can_french"])
        with self.assertRaises(ValueError):panel.command(self.folder,"french")

    def test_older_panel_does_not_offer_exit_save(self):
        path=self.folder/"bridge42.ack"
        fields=path.read_text("ascii").split()
        path.write_text(" ".join(fields[:8]+fields[-1:]),"ascii")
        self.assertTrue(panel.status(self.folder)["ready"])
        self.assertFalse(panel.status(self.folder)["bridge43"])
        for action in ("history","night","day","quit","french","original"):
            with self.assertRaises(ValueError):panel.command(self.folder,action)

    def test_pause_resume_and_lease(self):
        self.assertTrue(self.send("pause")["paused"])
        for _ in range(10):
            self.t+=3;self.tick()
            self.assertTrue(panel.status(self.folder)["paused"])
        self.assertFalse(self.send("resume")["paused"])
        self.send("pause")
        self.t+=16
        self.tick()
        state=panel.status(self.folder)
        self.assertFalse(state["paused"])
        self.assertEqual(state["result"],"disconnected")
        self.send("pause")
        self.ctx["_dks42_resume"]()
        self.assertFalse(panel.status(self.folder)["paused"])

    def test_pause_to_menu_ack_precedes_game_context(self):
        for name in ("save","load"):
            self.send("pause")
            self.assertFalse(self.send(name)["paused"])
            opened,state=self.opened[-1]
            self.assertEqual((opened,state["action"],state["result"]),(name,name,"ok"))
            self.assertFalse(state["paused"])
            self.tick()
        self.assertEqual(len(self.opened),2)

    def test_quick_is_unique_and_resume_compatible(self):
        self.send("pause")
        self.assertTrue(self.send("quick")["paused"])
        self.tick()
        self.assertEqual(len(self.slots),2)
        latest=self.api.newest_slot()
        self.assertTrue(latest.startswith("dokishelf-"))
        self.ctx["_dks40_load"]()
        self.assertEqual(self.opened[-1],latest)
        self.assertEqual(self.send("quick")["result"],"ok")
        self.assertEqual(len(self.slots),3)
        self.assertEqual(self.slots["1-1"],"original")
        self.slots["dokishelf-"+"c"*32]="preserved"
        with patch.object(panel.secrets,"token_hex",return_value="c"*32):
            self.assertEqual(self.send("quick")["result"],"unavailable")
        self.assertEqual(self.slots["dokishelf-"+"c"*32],"preserved")

    def test_unavailable_menu_and_changed_context(self):
        self.api.store.main_menu=True
        self.t+=3;self.tick()
        self.assertFalse(panel.status(self.folder)["can_save"])
        for name in ("quick","save"):
            with self.assertRaises(ValueError):panel.command(self.folder,name)
        self.assertEqual(self.send("load")["result"],"ok")
        self.api.store.main_menu=False
        self.t+=3;self.tick()
        panel.command(self.folder,"quick")
        self.menu_allowed=False
        self.tick()
        self.assertEqual(panel.status(self.folder)["result"],"unavailable")
        self.assertEqual(len(self.slots),1)

    def test_pending_expiration_and_stale_status(self):
        panel.command(self.folder,"quick")
        with self.assertRaises(ValueError):panel.command(self.folder,"save")
        self.t+=10
        self.assertFalse(panel.status(self.folder)["ready"])
        self.tick()
        self.assertEqual(panel.status(self.folder)["result"],"timeout")
        self.assertEqual(len(self.slots),1)

    def test_bad_messages_and_other_sessions(self):
        with self.assertRaises(ValueError):panel.command(self.folder,"../../load")
        self.assertFalse(panel.status(self.root)["ready"])
        other=self.root/("b"*32)
        other.mkdir()
        (other/"bridge42.ack").write_bytes((self.folder/"bridge42.ack").read_bytes())
        self.assertFalse(panel.status(other)["ready"])
        (self.folder/"bridge42.req").write_text(other.name+" "+"d"*32+" load "+str(self.t))
        self.tick()
        self.assertFalse(self.opened)
        for data in (b"\xff",b"x"*1000,b"0 1 2"):
            (self.folder/"bridge42.ack").write_bytes(data)
            self.assertFalse(panel.status(self.folder)["ready"])

    def test_failure_does_not_trigger_retry(self):
        self.api.save=lambda *args,**kwargs:(_ for _ in ()).throw(IOError("full"))
        self.assertEqual(self.send("quick")["result"],"failed")
        self.tick()
        self.assertEqual(len(self.slots),1)
        self.slots.clear()
        self.t+=3;self.tick()
        self.assertFalse(panel.status(self.folder)["newest"])


if __name__=="__main__":
    unittest.main()
