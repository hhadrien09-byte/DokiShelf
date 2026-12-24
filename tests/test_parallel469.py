import tempfile,unittest,zipfile,threading,sys,json,time
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import app,doki_storage44 as storage,doki_v26 as studio

class ParallelRemoval(unittest.TestCase):
 def setUp(self):
  tmp=tempfile.TemporaryDirectory()
  self.addCleanup(tmp.cleanup)
  self.s=app.Shelf(Path(tmp.name)/'profile')
  self.s.extras.enabled=False
  self.test=Path(tmp.name)/'mod.zip'
  with zipfile.ZipFile(self.test,'w') as archive:archive.writestr('game/script.rpy','fixture')
  self.mods=[]
  for i in range(3):
   m=self.s.import_mod(self.test,'Fixture'+str(i)+'.zip')
   m.update(notes='my note',tier=self.s.state['tiers'][0]['id'])
   slot=self.s.moddir(m['id'])/'installed/game/saves/1.save'
   slot.parent.mkdir(parents=True)
   slot.write_bytes(bytes([i]))
   self.mods.append(m)
  self.s.save()
 def tearDown(self):
  if hasattr(self.s,'removal_pool'):self.s.removal_pool.shutdown(wait=True)
 def queue(self,i,remove=False):
  return storage.action(self.s,dict(id=self.mods[i]['id'],confirmed=True,action='remove' if remove else 'uninstall',background=True))
 def test_parallel(self):
  seen=[threading.Event() for i in range(2)]
  unblock=threading.Event()
  original=storage._snapshot
  def wait(path):
   for i in range(2):
    if path.name==self.mods[i]['id']:
     seen[i].set()
     if not unblock.wait(12):raise TimeoutError()
   return original(path)
  with patch.object(storage,'_snapshot',wait):
   try:
    for i in range(3):self.queue(i,i==2)
    for e in seen:self.assertTrue(e.wait(4))
    with self.assertRaises(ValueError):self.queue(0)
    with self.assertRaises(ValueError):studio.ensure_idle(self.s)
    with self.assertRaises((ValueError,app.AppError)):self.s.launch(self.mods[0]['id'])
    self.assertEqual([j['status'] for j in storage.removal_jobs(self.s)],['working','working','queued'])
    self.assertEqual(len(self.s.view()['mods']),3)
    self.mods[1]['notes']='edited while working'
   finally:unblock.set()
   self.s.removal_pool.shutdown()
  self.assertFalse(self.s.removing)
  self.assertEqual([j['status'] for j in storage.removal_jobs(self.s)],['done']*3)
  self.assertEqual(len(self.s.state['mods']),2)
  self.assertEqual(self.mods[1]['notes'],'edited while working')
  self.assertIn(self.mods[2]['id'],self.s.state['recycle'])
  for i,m in enumerate(self.mods):
   self.assertTrue(m['uninstalled'] and m['tier'])
   self.assertEqual(next(self.s.moddir(m['id']).rglob('1.save')).read_bytes(),bytes([i]))
 def test_isolation(self):
  old=storage._snapshot
  def fail(p):
   if p.name.startswith('.uninstall-') and p.parent.name==self.mods[0]['id']:raise OSError('locked')
   return old(p)
  with patch.object(storage,'_snapshot',fail):
   self.queue(0);self.queue(1)
   self.s.removal_pool.shutdown()
  self.assertEqual([j['status'] for j in storage.removal_jobs(self.s)],['error','done'])
  self.assertTrue((self.s.moddir(self.mods[0]['id'])/'installed/game/saves/1.save').is_file())
  self.assertFalse(self.mods[0].get('uninstalled'))
 def test_refused(self):
  with self.assertRaises(ValueError):storage.action(self.s,dict(id=self.mods[0]['id'],action='remove',background=True))
  with patch.object(self.s,'active_mods',return_value={self.mods[0]['id']}):
   with self.assertRaises(ValueError):self.queue(0)
  self.assertFalse(storage.removal_jobs(self.s))
if __name__=='__main__':unittest.main()
