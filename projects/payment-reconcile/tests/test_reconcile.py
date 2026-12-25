import json, tempfile, threading, unittest
from pathlib import Path
from urllib.request import urlopen,Request
from urllib.error import HTTPError
from backend.db import *
from backend.server import make_server
def csv(*rows): return 'reference,amount,date\n'+'\n'.join(rows)
class Tests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.path=Path(self.temp.name)/'payments.sqlite'
        self.db=connect(self.path);initialize(self.db)
    def tearDown(self):self.db.close();self.temp.cleanup()
    def test_exact_integer_cents(self):
        self.assertEqual(cents_from_string('9.99'),999)
        self.assertEqual(cents_from_string('0.1'),10)
        for bad in ('1.001','0','-1','1,23','1e3'):
            with self.assertRaises(ReconcileError):cents_from_string(bad)
    def test_import_idempotent_atomic(self):
        data=csv('a,2.30,2026-12-20')
        self.assertEqual(import_csv(self.db,'transaction',data),{'inserted':1,'repeated':0})
        self.assertEqual(import_csv(self.db,'transaction',data),{'inserted':0,'repeated':1})
        with self.assertRaises(ReconcileError):import_csv(self.db,'transaction',csv('b,1,2026-12-20','a,3,2026-12-20'))
        self.assertEqual(len(list_pairs(self.db)),1)
        with self.assertRaises(ReconcileError):import_csv(self.db,'settlement',csv('a,1,2026-12-20','A,1,2026-12-20'))
    def test_states_resolution_invalidation_persistence(self):
        import_csv(self.db,'transaction',csv('a,10,2026-12-20','b,20,2026-12-20','c,30,2026-12-20'))
        import_csv(self.db,'settlement',csv('a,10,2026-12-21','b,18,2026-12-21','d,1,2026-12-21'))
        self.assertEqual([p['status'] for p in list_pairs(self.db)],['matched','difference','missing_settlement','missing_transaction'])
        self.assertEqual(list_pairs(self.db)[1]['difference_cents'],-200)
        with self.assertRaises(ReconcileError):resolve_pair(self.db,'A','Justificación válida')
        with self.assertRaises(ReconcileError):resolve_pair(self.db,'C','muy breve')
        self.assertEqual(resolve_pair(self.db,'C','Se validó comprobante ficticio')['status'],'resolved')
        with self.assertRaises(ReconcileError):resolve_pair(self.db,'C','Se validó nuevamente')
        import_csv(self.db,'settlement',csv('c,29,2026-12-22'))
        self.assertEqual(list_pairs(self.db)[2]['status'],'difference')
        self.assertEqual(len(audit(self.db)),1)
        self.db.close();self.db=connect(self.path)
        self.assertEqual(len(list_pairs(self.db)),4)
    def test_http_workflow(self):
        server=make_server(self.path)
        worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
        base='http://127.0.0.1:'+str(server.server_port)
        def get(path):return json.load(urlopen(base+path))
        def post(path,value):return json.load(urlopen(Request(base+path,json.dumps(value).encode(),{'Content-Type':'application/json'},method='POST')))
        try:
            self.assertIn(b'Conciliaci',urlopen(base+'/').read())
            self.assertEqual(urlopen(base+'/app.js').status,200)
            self.assertEqual(urlopen(base+'/style.css').status,200)
            post('/api/import',{'source':'transaction','csv':csv('a,10,2026-12-20')})
            post('/api/import',{'source':'settlement','csv':csv('a,9.99,2026-12-21')})
            self.assertEqual(get('/api/pairs')[0]['difference_cents'],-1)
            self.assertEqual(post('/api/resolve',{'reference':'A','reason':'Diferencia revisada de un centavo'})['status'],'resolved')
            self.assertEqual(len(get('/api/audit')),1)
            with self.assertRaises(HTTPError) as ctx:post('/api/import',{'source':'transaction','csv':csv('a,100,2026-12-20')})
            self.assertEqual(ctx.exception.code,409)
        finally:server.shutdown();server.server_close();worker.join()
if __name__=='__main__': unittest.main()
