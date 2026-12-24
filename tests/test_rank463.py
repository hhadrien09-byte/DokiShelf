import app,copy,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch

class Board(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.s=app.Shelf(Path(tmp.name)/'profile')
        self.rank=self.s.state['tiers'][0]['id']
        a,b,c=['%032x'%i for i in range(3)]
        self.before=[[a,self.rank],[b,None],[c,None]]
        self.after=[[b,self.rank],[c,self.rank],[a,self.rank]]
        self.s.state['mods']=[dict(id=k,title=k,tier=t,notes='note',rating=8,uninstalled=k==c) for k,t in self.before]
        self.s.save()
        self.original=copy.deepcopy(self.s.state)
    def test_save_undo(self):
        self.s.rank_board(self.before,self.after)
        saved=json.loads(self.s.statefile.read_bytes())
        self.assertEqual([[m['id'],m['tier']] for m in saved['mods']],self.after)
        self.assertEqual(len(saved['studio']['history']),2)
        self.s.rank_board(self.after,self.before)
        self.assertEqual(self.original['mods'],self.s.state['mods'])
    def test_invalid(self):
        for target in [[],self.after[:-1],self.after[:2]+self.after[:1],self.after[:2]+[['invalid',None]],self.after[:2]+[[self.after[2][0],'missing']]]:
            with self.assertRaises(app.AppError):self.s.rank_board(self.before,target)
            self.assertEqual(self.original,self.s.state)
    def test_stale(self):
        with self.assertRaises(app.AppError):self.s.rank_board(self.after,self.before)
        self.assertEqual(self.original,self.s.state)
    def test_write_failure(self):
        with patch.object(self.s,'save',side_effect=PermissionError()):
            with self.assertRaises(PermissionError):self.s.rank_board(self.before,self.after)
        self.assertEqual(self.original,self.s.state)
