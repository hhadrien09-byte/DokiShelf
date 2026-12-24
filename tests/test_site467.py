"""Windows protocol integration without a renderer or a network transfer."""
from pathlib import Path
import tempfile,unittest,sys,threading,secrets
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"launcher"))
import app,discovery

class SiteLinks(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.server=app.LocalServer(("127.0.0.1",0),app.Handler)
        self.addCleanup(self.server.server_close)
        self.server.shelf=app.Shelf(Path(tmp.name))
        self.server.token=secrets.token_hex(32)
        self.server.site_requests={}
        self.shelf=self.server.shelf
        dispatch=patch.object(self.shelf.downloads,"_dispatch")
        dispatch.start()
        self.addCleanup(dispatch.stop)
        self.uri='dokishelf://install/exit-spoof'

    def test_running_without_ui(self):
        addr='http://127.0.0.1:'+str(self.server.server_address[1])
        threading.Thread(target=self.server.serve_forever,daemon=True).start()
        self.addCleanup(self.server.shutdown)
        app.forward_install(addr,self.uri)
        app.forward_install(addr,self.uri)
        self.server.site_requests.clear()
        app.forward_install(addr,self.uri)
        jobs=self.shelf.downloads.list()
        self.assertEqual(len(jobs),1)
        self.assertEqual(jobs[0]['catalog_id'],'exit-spoof')
        self.assertEqual(jobs[0]['status'],'queued')
        self.assertEqual(jobs[0]['id'],self.server.site_requests['exit-spoof'][0])
        self.assertEqual(jobs[0]['url'],next(x['download'] for x in discovery.catalog({}) if x['id']=='exit-spoof'))

    def test_offline(self):
        self.shelf.state.setdefault('journal3',{})['offline']=True
        app.site_request(self.server,app.web_mod(self.uri))
        self.assertEqual(self.server.site_requests['exit-spoof'][0],'offline')
        self.assertFalse(self.shelf.downloads.list())

    def test_existing(self):
        self.shelf.state['mods']=[{'title':'Exit Spoof','metadata':{'catalog_id':'exit-spoof'}}]
        app.site_request(self.server,app.web_mod(self.uri))
        self.assertEqual(self.server.site_requests['exit-spoof'][0],'installed')
        self.assertFalse(self.shelf.downloads.list())

    def test_sources(self):
        row=next(x for x in discovery.catalog({}) if not x.get('download'))
        app.site_request(self.server,row['id'])
        self.assertEqual(self.server.site_requests[row['id']][0],'sources')
        self.assertFalse(self.shelf.downloads.list())

    def test_retry_when_notification_is_stale(self):
        app.site_request(self.server,'exit-spoof')
        key=self.shelf.downloads.list()[0]['id']
        self.shelf.downloads.jobs[key]['status']='error'
        app.site_request(self.server,'exit-spoof')
        self.assertNotEqual(key,self.server.site_requests['exit-spoof'][0])
        self.assertEqual(len(self.shelf.downloads.list()),2)

    def test_offline_then_online(self):
        self.shelf.state.setdefault('journal3',{})['offline']=True
        app.site_request(self.server,'exit-spoof')
        self.shelf.state['journal3']['offline']=False
        app.site_request(self.server,'exit-spoof')
        self.assertEqual(self.shelf.downloads.list()[0]['status'],'queued')

    def test_reject_invalid(self):
        for suffix in ('missing-id-not-in-catalog','exit-spoof/','exit-spoof?url=test','bad%20link',''):
            with self.assertRaises(app.AppError):
                app.web_mod('dokishelf://install/'+suffix)
        self.assertFalse(self.shelf.downloads.list())

if __name__=='__main__':unittest.main()

