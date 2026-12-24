from pathlib import Path
import tempfile,unittest,sys,os,zipfile,shutil
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import app,doki_storage44 as storage,doki_v26 as studio

class LongStoragePaths(unittest.TestCase):
 def setUp(self):
  tmp=tempfile.TemporaryDirectory(dir=studio.storage_path(Path(tempfile.gettempdir())))
  self.addCleanup(tmp.cleanup)
  self.s=app.Shelf(Path(tmp.name)/'Library')
  self.s.extras.enabled=False
  self.archive=Path(tmp.name)/'long.zip'
  with zipfile.ZipFile(self.archive,'w') as archive:archive.writestr('game/script.rpy','test')
  self.mod=self.s.import_mod(self.archive,'test.zip')
  self.mod.update(notes='my note',tier=self.s.state['tiers'][0]['id'])
  self.home=studio.storage_path(self.s.moddir(self.mod['id']))
  self.long=Path('épisode-long-'+'x'*65)/('nested-'+'y'*66)/('another-'+'z'*55)
  self.game=self.home/'payload'/self.long/'game'
  self.game.mkdir(parents=True)
  (self.game/'file.rpa').write_bytes(b'game')
  self.slot=self.home/'installed/game/saves'/self.long/'sauvegarde.save'
  self.slot.parent.mkdir(parents=True)
  self.slot.write_bytes(b'preserved')
  self.assertGreater(len(str(self.slot)),280)
  self.s.save()
 def test_deep_uninstall_and_reinstall(self):
  result=storage.uninstall(self.s,self.mod)
  self.assertFalse(result['cleanupPending'])
  self.assertFalse((self.home/'payload').exists())
  self.assertEqual((self.home/self.mod['retained']/self.slot.relative_to(self.home)).read_bytes(),b'preserved')
  new=self.s.import_mod(self.archive,'test.zip',reinstall_id=self.mod['id'])
  self.assertEqual(new['notes'],'my note')
  self.assertTrue(new['tier'])
  self.assertEqual(next((self.home/'payload').rglob('*.save')).read_bytes(),b'preserved')
 def test_cold_archive_and_cleanup(self):
  storage.action(self.s,{'id':self.mod['id'],'action':'archive'})
  self.assertTrue((self.home/studio.COLD).is_file())
  storage.uninstall(self.s,self.mod)
  self.assertFalse((self.home/studio.COLD).exists())
  self.assertEqual(next(self.home.rglob('*.save')).read_bytes(),b'preserved')
 def test_deep_rollback(self):
  with patch.object(self.s,'save',side_effect=OSError('read only')):
   with self.assertRaises(OSError):storage.uninstall(self.s,self.mod)
  self.assertEqual(self.slot.read_bytes(),b'preserved')
  self.assertTrue((self.game/'file.rpa').exists())
  self.assertFalse(self.mod.get('uninstalled'))
 def test_real_hardlink_rejected(self):
  outside=self.home.parent/'outside.txt'
  outside.write_bytes(b'outside')
  linked=self.game/'linked.rpa'
  try:os.link(outside,linked)
  except (NotImplementedError,OSError) as exc:self.skipTest(str(exc))
  with self.assertRaises(ValueError):storage.uninstall(self.s,self.mod)
  self.assertEqual(outside.read_bytes(),b'outside')
  self.assertEqual(linked.read_bytes(),b'outside')
  self.assertEqual(self.slot.read_bytes(),b'preserved')
  self.assertFalse(self.mod.get('uninstalled'))
 def test_missing_folder_not_removed(self):
  self.home.rename(self.home.with_name('offline'))
  with self.assertRaises(FileNotFoundError):storage.uninstall(self.s,self.mod,True)
  self.assertIn(self.mod,self.s.state['mods'])
  self.assertNotIn(str(self.home),storage.removal_error(FileNotFoundError(str(self.home))))
 @unittest.skipUnless(os.name=='nt','Windows namespace')
 def test_windows_path_namespaces(self):
  for path in [Path(r'C:\library\mods'),Path(r'\\server\share\games')]:
   converted=studio.storage_path(path)
   self.assertTrue(str(converted).startswith('\\\\?\\'))
   self.assertEqual(studio.storage_path(converted),converted)
  with self.assertRaises(ValueError):studio.storage_path(Path(r'C:\folder\..\escape'))
if __name__=='__main__':unittest.main()

