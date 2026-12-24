import unittest
from types import SimpleNamespace
from doki_workspace import journal_aliases

class JournalCache(unittest.TestCase):
    def setUp(self):
        self.mod=dict(id='local',title='Mod')
        self.store=SimpleNamespace(state=dict(mods=[self.mod]))
    def links(self):
        return journal_aliases(self.store,lambda s: [],lambda m,r:dict(id=m.get('metadata',{}).get('catalog_id','cat')))
    def test_rating_keeps_links(self):
        old=self.links()
        self.mod['rating']=8
        self.assertIs(old,self.links())
    def test_catalog_override(self):
        self.links()
        self.mod['metadata']=dict(catalog_id='new')
        self.assertEqual(self.links(),{'local':'new'})
    def test_matching_changes(self):
        for row,key,value in [(self.mod,'source','new'),(self.mod,'title','title'),(self.store.state,'catalog_extra',[dict(id='ext')]),(self.store.state,'sheet_cache',{'sync-1':dict(title='edit')})]:
            old=self.links()
            row[key]=value
            self.assertIsNot(old,self.links())
