import unittest
from unittest.mock import Mock
import enhanced

class EngineSwitch(unittest.TestCase):
    def test_variant(self):
        main=r'C:\Mods\demo\Game-32.exe'
        for path,ok in [(r'lib\windows-i686\Game.exe',True),(r'lib\helper.exe',False),(r'Game.exe',False),(r'lib\..\..\other\Game.exe',False)]:
            self.assertEqual(enhanced.game_process_path('C:\\Mods\\demo\\'+path,main),ok)
    def test_worker_replaced(self):
        t=[0]
        proc=Mock(pid=21)
        proc.poll.side_effect=lambda:None if t[0]<.15 else 0
        def snapshot(_):
            pid=22 if t[0]<.1 else 23
            return {(pid,1):'pythonw.exe'} if t[0]<.4 else {}
        changes=[]
        enhanced.wait_game(proc,'Game.exe',{},0,lambda _,pid,f:changes.append(pid),
            lambda:t[0],lambda delay:t.__setitem__(0,t[0]+delay),snapshot)
        self.assertEqual(changes,[22,23])

