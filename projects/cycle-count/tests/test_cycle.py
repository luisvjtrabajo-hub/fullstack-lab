import unittest,tempfile,threading,json
from pathlib import Path
from urllib.request import urlopen,Request
from urllib.error import HTTPError
from backend.server import make_server
from backend.store import *
class CycleTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'cycle.sqlite';self.db=connect(self.path);initialize(self.db)
    def tearDown(self):self.db.close();self.tmp.cleanup()
    def test_expected_difference_and_validation(self):
        self.assertEqual(snapshot(self.db)['summary']['counted'],0)
        s=update_count(self.db,1,9)
        self.assertEqual(s['items'][0]['expected'],12);self.assertEqual(s['items'][0]['difference'],-3)
        self.assertEqual(s['summary']['absolute_difference'],3)
        self.assertTrue(s['items'][0]['counted_at'].endswith('-05:00'))
        for invalid in (-1,1.5,True,'4'):
            with self.assertRaises(DomainError):update_count(self.db,1,invalid)
        self.assertEqual(update_count(self.db,2,0)['items'][1]['counted'],0)
        with self.assertRaises(DomainError):submit_review(self.db,'Todavía faltan registros')
    def test_review_reopen_close_and_audit(self):
        for item in snapshot(self.db)['items']:update_count(self.db,item['id'],item['expected']-1)
        with self.assertRaises(DomainError):submit_review(self.db,'corta')
        s=submit_review(self.db,'Diferencias del ejemplo verificadas.')
        self.assertEqual(s['state'],'review')
        with self.assertRaises(DomainError):update_count(self.db,1,4)
        self.assertEqual(reopen(self.db)['state'],'open')
        update_count(self.db,1,12)
        submit_review(self.db,'Se corrigió el primer conteo.')
        s=close_cycle(self.db);self.assertEqual(s['state'],'closed');self.assertTrue(s['closed_at'].endswith('-05:00'))
        self.assertEqual([i['expected'] for i in s['items']],[p[3] for p in PRODUCTS])
        for action in (lambda:update_count(self.db,1,4),lambda:reopen(self.db),lambda:close_cycle(self.db)):
            with self.assertRaises(DomainError):action()
        self.assertEqual(s['events'][0]['action'],'closed')
        self.db.close();self.db=connect(self.path);initialize(self.db);self.assertEqual(snapshot(self.db)['state'],'closed')
    def test_http_flow(self):
        server=make_server(self.path);t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
        base='http://127.0.0.1:'+str(server.server_port)
        def get(path):return json.load(urlopen(base+path))
        def post(path,data):return json.load(urlopen(Request(base+path,json.dumps(data).encode(),{'Content-Type':'application/json'},method='POST')))
        try:
            self.assertIn(b'CicloStock',urlopen(base+'/').read())
            self.assertEqual(urlopen(base+'/style.css').status,200);self.assertEqual(urlopen(base+'/app.js').status,200)
            with self.assertRaises(HTTPError) as ctx:post('/api/close',{})
            self.assertEqual(ctx.exception.code,409)
            for item in get('/api/cycle')['items']:post('/api/count',{'item_id':item['id'],'counted':item['expected']})
            self.assertEqual(post('/api/review',{'note':''})['state'],'review')
            self.assertEqual(post('/api/close',{})['state'],'closed')
        finally:server.shutdown();server.server_close();t.join()
if __name__=='__main__':unittest.main()
