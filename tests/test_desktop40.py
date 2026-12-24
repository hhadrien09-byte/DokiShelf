from pathlib import Path
import tempfile,unittest,sys,types
from unittest.mock import patch
import doki_desktop40 as desk
import doki_panel

class Desktop(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        main=patch.object(desk,"gallery",return_value=self.root)
        main.start();self.addCleanup(main.stop)
    def test_gallery(self):
        name='DokiShelf-20260101-125904-'+'a'*32+'.png'
        path=self.root/name
        path.write_bytes(b'\x89PNG\r\n\x1a\nTEST')
        (self.root/'private.png').write_bytes(b'test')
        self.assertEqual(desk.action(None,{'action':'gallery'})['names'],[name])
        self.assertEqual(desk.shot(name),path.read_bytes())
        for value in (None,'../'+name,'private.png',name+':extra'):
            with self.assertRaises(ValueError):desk.shot(value)
        path.write_bytes(b'Not a PNG')
        with self.assertRaises(ValueError):desk.shot(name)
    def test_combined_gallery(self):
        import threading
        mid='a'*32
        shelf=types.SimpleNamespace(lock=threading.Lock(),state={'mods':[{'id':mid}]},moddir=lambda k:self.root/k)
        folder=self.root/mid/'screenshots'
        folder.mkdir(parents=True)
        a='DokiShelf-20260101-125904-'+'b'*32+'.png'
        b='c'*32+'.png'
        for p in (self.root/a,folder/b,self.root/'private.png',folder/'other.png'):
            p.write_bytes(b'\x89PNG\r\n\x1a\nTEST')
        (folder/('f'*32+'.png')).mkdir()
        result=desk.action(shelf,{'action':'photos'})
        self.assertEqual({(r['mid'],r['name']) for r in result['photos']},{('',a),(mid,b)})
        self.assertEqual(result['missing'],1)
    def test_photo_trash(self):
        import threading
        mid='a'*32
        shelf=types.SimpleNamespace(lock=threading.Lock(),state={'mods':[{'id':mid}]},
             moddir=lambda k:self.root/k,record=lambda k:self.assertEqual(k,mid))
        folder=self.root/mid/'screenshots'
        folder.mkdir(parents=True)
        for path in (self.root/('DokiShelf-20260101-125904-'+'b'*32+'.png'),folder/('c'*32+'.png')):
            data=b'\x89PNG\r\n\x1a\nTEST'
            path.write_bytes(data)
            row,=desk.action(shelf,{'action':'photos'})['photos']
            def op(action,**extra):
                return desk.photo_action(shelf,{**row,'action':action,**extra})
            for bad in ({},{'name':'../'+path.name,'confirmed':True},{'revision':'old','confirmed':True}):
                with self.assertRaises(ValueError):op('trash-photo',**bad)
            self.assertTrue(path.exists())
            op('trash-photo',confirmed=True)
            self.assertFalse(path.exists())
            self.assertEqual(op('trash-image'),data)
            self.assertEqual(len(desk.action(shelf,{'action':'photos','trash':True})['photos']),1)
            path.write_bytes(b'other')
            with self.assertRaises(ValueError):op('restore-photo')
            self.assertEqual(path.read_bytes(),b'other')
            path.unlink()
            op('restore-photo')
            self.assertEqual(path.read_bytes(),data)
            op('trash-photo',confirmed=True)
            with self.assertRaises(ValueError):op('purge-photo')
            op('purge-photo',confirmed=True)
            self.assertEqual(desk.action(shelf,{'action':'photos','trash':True})['photos'],[])
    def test_shutter_after_save(self):
        import io,wave
        shelf=types.SimpleNamespace(state={})
        name='DokiShelf-20260101-125904-'+'d'*32+'.png'
        event={'action':'shutter','name':name}
        sound=unittest.mock.Mock(SND_MEMORY=4,SND_NODEFAULT=2)
        with patch.dict(sys.modules,{'winsound':sound}):
            with self.assertRaises(FileNotFoundError):desk.action(shelf,event)
            (self.root/name).write_bytes(b'\x89PNG\r\n\x1a\nTEST')
            self.assertTrue(desk.action(shelf,event)['ok'])
            shelf.state={'workspace31':{'shotSound457':False}}
            self.assertFalse(desk.action(shelf,event)['ok'])
            sound.PlaySound.assert_called_once()
            with wave.open(io.BytesIO(sound.PlaySound.call_args.args[0])) as data:
                self.assertTrue(.1<data.getnframes()/data.getframerate()<.25)
    def test_startup_is_opt_in(self):
        with patch.object(desk,'startup') as startup:
            desk.action(None,{'action':'startup'})
            startup.assert_called_once_with(None,None)
            with self.assertRaises(ValueError):desk.action(None,{'action':'startup','enabled':'false'})
    def test_load_hook(self):
        import textwrap,os
        init=textwrap.dedent(doki_panel.SOURCE.decode('ascii').split('init 990 python:\n')[1].split('screen dokishelf_resume_40():')[0])
        callbacks=[];log=[]
        api=types.SimpleNamespace(store=None,get_screen=lambda k:k=='main_menu',show_screen=log.append,hide_screen=lambda k:None,newest_slot=lambda:'1-1',can_load=lambda slot:True,load=log.append,notify=log.append)
        ctx={'renpy':api,'config':types.SimpleNamespace(interact_callbacks=callbacks)}
        exec(init,ctx)
        with patch.dict(os.environ,{'DOKISHELF_MENU_314':'menu','DOKISHELF_RESUME40':'1'}):
            callbacks[0]();callbacks[0]()
            self.assertEqual(log.count('dokishelf_resume_40'),1)
            ctx['_dks40_load']()
            self.assertEqual(log[-1],'1-1')
            api.can_load=lambda k:False
            ctx['_dks40_load']()
            self.assertIn('indisponible',log[-1])

