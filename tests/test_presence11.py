import unittest,threading,io,os
from unittest.mock import patch
import enhanced as e

class RichPresence(unittest.TestCase):
 def setUp(self):
    self.state={"enhanced":{"discord":True,"rpc":{"show_library":True}}}
 def test_optin(self):
    self.assertFalse(e.settings({})["discord"])
    self.assertIsNone(e.library_presence({"enhanced":{"discord":True}},False))
    self.assertEqual(e.library_presence(self.state,False)[0],"1584367181867524136")
    self.assertIsNone(e.library_presence(self.state,True))
    self.state["enhanced"]["discord_id"]="123456789012345678"
    self.assertEqual(e.library_presence(self.state,False)[0],"123456789012345678")
 def test_private(self):
    for k,v in [("journal3","offline"),("workspace31","private40")]:
        self.assertIsNone(e.library_presence({**self.state,k:{v:True}},False))
 def test_links(self):
    with patch.object(e,"DOWNLOAD_URL","https://example.org/"):
        cfg={"link":"https://example.org/mod","image":"https://example.org/cover"}
        game=e.make_activity("Test",10,cfg,now=100)
        self.assertEqual(len(game["buttons"]),2)
        self.assertEqual(game["timestamps"]["start"],10)
        self.assertEqual(game["assets"]["large_image"],cfg["image"])
        self.assertNotIn("buttons",e.make_activity("Test",10,{**cfg,"show_button":False}))
        lib=e.make_activity("Secret",10,{"library":True,"lang":"fr"})
        self.assertNotIn("Secret",str(lib))
        self.assertNotIn("timestamps",lib)
        self.assertIn("bibliothèque",lib["details"])
 def test_transition(self):
    from types import SimpleNamespace
    shelf=SimpleNamespace(state=self.state,lock=threading.RLock(),live_sessions=set(),processes={},last_seen=e.time.monotonic())
    events=[]
    class Clock:
        def wait(self,interval):
            index=len(events)
            if index==1:shelf.live_sessions.add("game")
            if index==2:shelf.live_sessions.clear()
            return index>=3
    class Worker:
        def __init__(self,target,args,daemon):self.stop=args[4]
        def start(self):events.append("start")
        def is_alive(self):return not self.stop.is_set()
        def join(self,*a):pass
    class Stop:
        def __init__(self):self.stopped=False
        def is_set(self):return self.stopped
        def set(self):self.stopped=True;events.append("stop")
    with patch.object(e.threading,"Thread",Worker),patch.object(e.threading,"Event",Stop):
        e.monitor_library(shelf,Clock())
    self.assertEqual(events,["start","stop","start","stop"])
 @unittest.skipUnless(os.name=="nt","Windows IPC")
 def test_ipc(self):
    stop=threading.Event()
    frames=[]
    stream=io.BytesIO()
    def recv(s):
        if len(frames)==1:return 1,{"evt":"READY"}
        if len(frames)==2:return 1,{"evt":"ERROR"}
        stop.set()
        return 1,{"evt":None}
    with patch("builtins.open",return_value=stream),patch.object(e,"send_frame",side_effect=lambda s,o,p:frames.append(p)),patch.object(e,"read_frame",side_effect=recv):
        e.discord_loop(None,"DokiShelf",0,e.DISCORD_APP_ID,stop,{"library":True})
    self.assertEqual(frames[0]["client_id"],e.DISCORD_APP_ID)
    self.assertEqual(frames[1]["args"]["activity"]["details"],"Browsing the library")
    self.assertIsNone(frames[-1]["args"]["activity"])
