import unittest,tempfile,threading,json,urllib.request,urllib.error,uuid
from pathlib import Path
from backend.server import make_server
class API(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.db=Path(self.tmp.name)/'db.sqlite';self.start()
    def start(self):
        self.s=make_server(self.db,0);self.url=f'http://127.0.0.1:{self.s.server_port}';self.t=threading.Thread(target=self.s.serve_forever,daemon=True);self.t.start()
    def stop(self):
        self.s.shutdown();self.s.server_close();self.t.join()
    def tearDown(self):self.stop();self.tmp.cleanup()
    def post(self,d):
        req=urllib.request.Request(self.url+'/api/counts',json.dumps(d).encode(),{'Content-Type':'application/json'})
        try:
            with urllib.request.urlopen(req) as r:return r.status,json.load(r)
        except urllib.error.HTTPError as e:return e.code,json.load(e)
    def item(self,sku='CAF-250'):
        with urllib.request.urlopen(self.url+'/api/items') as r:return next(x for x in json.load(r)['items'] if x['sku']==sku)
    def op(self,quantity=0,version=0):return dict(id=str(uuid.uuid4()),sku='CAF-250',quantity=quantity,base_version=version)
    def test_zero_replay_restart(self):
        d=self.op();self.assertEqual(self.post(d)[0],200);self.stop();self.start();self.assertTrue(self.post(d)[1]['replay']);self.assertEqual(self.item()['quantity'],0);self.assertEqual(self.item()['version'],1)
    def test_conflict_and_payload_reuse(self):
        self.post(self.op(8));d=self.op(9);self.assertEqual(self.post(d)[1]['kind'],'version_conflict');self.assertTrue(self.post(d)[1]['replay']);self.assertEqual(self.post({**d,'quantity':10})[1]['kind'],'id_conflict');self.assertEqual(self.item()['quantity'],8);self.assertEqual(self.item()['version'],1)
    def test_bad_count(self):
        for value in (-1,False,1.1,1000000):self.assertEqual(self.post(self.op(value))[0],400)
        self.assertEqual(self.item()['version'],0)
if __name__=='__main__':unittest.main()
