"""Only an exact, currently embedded session may receive game commands."""
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
import app

class GameServiceTest(unittest.TestCase):
    def setUp(self):
        tree=tempfile.TemporaryDirectory()
        self.addCleanup(tree.cleanup)
        self.s=app.Shelf.__new__(app.Shelf)
        self.s.lock=threading.RLock()
        self.s.root=Path(tree.name)
        self.mid='b'*32
        self.sid='c'*32
        self.s.state={'mods':[{'id':self.mid,'mode':'standalone'}]}
        self.live={self.mid:dict(game_embed=True,game_pid=228,game_session=self.sid)}
        self.s.panel_snapshot=lambda:self.live
        self.folder=self.s.root/'sessions'/self.sid
        self.folder.mkdir(parents=True)
        self.form=dict(action='pause',id=self.mid,session=self.sid,pid=228)
    def test_exact(self):
        with patch('doki_panel.command',return_value={'pending':'pause'}) as command:
            self.assertEqual(self.s.game42(self.form),{'pending':'pause'})
            command.assert_called_once_with(self.folder,'pause')
    def test_reject(self):
        with patch('doki_panel.command') as command:
            for change in (dict(pid=227),dict(pid='228'),dict(id='d'*32),dict(session='d'*32),
                           dict(session='../bad'),dict(action='kill'),dict(action='quit',session='f'*32),
                           dict(action='quit',pid=229)):
                with self.assertRaises(app.AppError):self.s.game42({**self.form,**change})
            self.live[self.mid]['game_embed']=False
            with self.assertRaises(app.AppError):self.s.game42(self.form)
            self.live.clear()
            with self.assertRaises(app.AppError):self.s.game42(self.form)
            command.assert_not_called()
    def test_legacy_and_inspection(self):
        self.assertFalse(self.s.game42({**self.form,'action':'status'})['ready'])
        self.assertEqual(self.s.game42({'id':self.mid,'action':'runtime'})['reason'],'standalone')
        self.assertFalse(list(self.folder.iterdir()))

