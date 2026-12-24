# -*- coding: utf-8 -*-
from __future__ import unicode_literals
import unittest, zipfile, shutil, tempfile, os
from os.path import join, exists
import shelf

class Library(unittest.TestCase):
    def setUp(self):
        self.home=shelf.text(tempfile.mkdtemp())
        self.path=join(self.home,'Test.zip')
        self.root=join(self.home,'library')
        os.mkdir(self.root)
    def tearDown(self):
        shutil.rmtree(self.home)
    def archive(self,files,kind='mod'):
        with zipfile.ZipFile(self.path,'w',zipfile.ZIP_DEFLATED) as z:
            for n in files:
                entry=zipfile.ZipInfo(n)
                entry.filename=n
                entry.compress_type=zipfile.ZIP_DEFLATED
                z.writestr(entry,b'x'*100)
        shelf.install(self.root,self.path,kind)
    def original(self):
        self.archive(['DDLC/'+x for x in shelf.base_files]+['DDLC/game/scripts.rpa','DDLC/characters/yuri.chr'],'base')
    def test_import(self):
        self.original()
        self.archive(['Demo/game/scripts.rpa','Demo/game/été.png','Demo/game/saves/1.save','Demo/game/old.dll'])
        folder=join(self.root,next(k for k in os.listdir(self.root) if k!='base'))
        for p in shelf.base_files+['game/scripts.rpa','game/été.png','characters/yuri.chr']:
            self.assertTrue(exists(join(folder,p)),p)
        self.assertFalse(exists(join(folder,'game/saves/1.save')))
        self.assertFalse(exists(join(folder,'game/old.dll')))
        self.assertEqual(shelf.read(join(folder,'title.json'))['name'],'Test')
    def test_incomplete(self):
        self.assertRaises(ValueError,self.archive,['game/images.rpa'],'base')
        self.assertEqual(os.listdir(self.root),[])
    def test_paths(self):
        self.original()
        for bad in ['game/../script.rpy','/game/script.rpy','game/C:/script.rpy','game/a\\script.rpy']:
            self.assertRaises(ValueError,self.archive,[bad])
            self.assertEqual(os.listdir(self.root),['base'])
    def test_duplicate(self):
        self.original()
        self.assertRaises(ValueError,self.archive,['game/a.rpy','game/A.rpy'])
    def test_engine(self):
        self.original()
        self.assertRaises(ValueError,self.archive,['game/a.rpy','lib/python3.12/foo'])
    def test_separate(self):
        self.original()
        self.archive(['script.rpy'])
        self.archive(['script.rpy'])
        self.assertEqual(len(os.listdir(self.root)),3)
if __name__=='__main__': unittest.main()

