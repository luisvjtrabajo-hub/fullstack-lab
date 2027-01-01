import unittest, tempfile, subprocess, sys, os, json, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.db=str(Path(self.tmp.name)/'db.sqlite');self.start()
    def start(self):
        self.p=subprocess.Popen([sys.executable,'backend/server.py','--port','0'],cwd=ROOT,env={**os.environ,'DB_PATH':self.db},stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
        self.url='http://127.0.0.1:'+self.p.stdout.readline().strip()
    def stop(self):
        self.p.terminate();self.p.wait(timeout=5);self.p.stdout.close()
    def tearDown(self):
        self.stop();self.tmp.cleanup()
    def api(self,path,body=None):
        req=urllib.request.Request(self.url+path,data=None if body is None else json.dumps(body).encode(),headers={'Content-Type':'application/json'})
        try:
            with urllib.request.urlopen(req,timeout=5) as r:return r.status,json.load(r)
        except urllib.error.HTTPError as e:return e.code,json.load(e)
    def test_validation_and_category(self):
        self.assertEqual(self.api('/api/categorias',{'nombre':'Prueba','limite':True})[0],400)
        self.assertEqual(self.api('/api/categorias',{'nombre':'Prueba','limite':12345})[0],201)
        self.assertEqual(self.api('/api/categorias',{'nombre':'prueba','limite':12345})[0],409)
        self.assertEqual(self.api('/api/gastos',{'categoria_id':999,'concepto':'Prueba','monto':100})[0],404)
    def test_concurrent_and_reversal(self):
        _,c=self.api('/api/categorias',{'nombre':'Prueba','limite':10000})
        with ThreadPoolExecutor(2) as pool: results=list(pool.map(lambda _: self.api('/api/gastos',{'categoria_id':c['id'],'concepto':'Gasto ficticio','monto':7000}),range(2)))
        self.assertEqual(sorted(r[0] for r in results),[201,409])
        gid=next(x[1]['id'] for x in results if x[0]==201)
        self.assertEqual(self.api(f'/api/gastos/{gid}/anular',{'motivo':'Prueba de reversión'})[0],200)
        self.assertEqual(self.api(f'/api/gastos/{gid}/anular',{'motivo':'Prueba de reversión'})[0],409)
        _,s=self.api('/api/resumen');cat=next(x for x in s['categorias'] if x['id']==c['id']);self.assertEqual(cat['disponible'],10000);self.assertEqual(next(g for g in s['gastos'] if g['id']==gid)['anulado'],1)
    def test_persistence_and_seed(self):
        _,c=self.api('/api/categorias',{'nombre':'Persistencia','limite':1599})
        self.assertEqual(self.api('/api/gastos',{'categoria_id':c['id'],'concepto':'Gasto de prueba','monto':599})[0],201)
        self.stop();self.start()
        _,s=self.api('/api/resumen');self.assertEqual(len(s['categorias']),5);self.assertEqual(len(s['gastos']),6)
        self.assertEqual(next(x for x in s['categorias'] if x['id']==c['id'])['disponible'],1000)
if __name__=='__main__': unittest.main()
