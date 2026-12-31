import csv,io,json,tempfile,threading,unittest
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from backend.server import make_server,SAMPLE
class TestAPI(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.db=Path(self.tmp.name)/'test.sqlite'; self.start()
    def start(self):
        self.s=make_server(self.db,0);self.t=threading.Thread(target=self.s.serve_forever,daemon=True);self.t.start();self.url=f'http://127.0.0.1:{self.s.server_port}'
    def stop(self):self.s.shutdown();self.s.server_close();self.t.join()
    def tearDown(self):self.stop();self.tmp.cleanup()
    def req(self,path,data=None):
        req=Request(self.url+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
        try:
            with urlopen(req) as r:return r.status,json.loads(r.read())
        except HTTPError as e:return e.code,json.loads(e.read())
    def test_valid_and_restart(self):
        csvtext='codigo,empresa,tipo,identificador,importe\nAA-101,Empresa Nube,cliente,EMP-000001,22.00'
        code,b=self.req('/api/lotes',{'nombre':'Correcto','csv':csvtext})
        self.assertEqual((code,b['total'],b['validos']),(201,1,1)); self.stop();self.start()
        self.assertEqual(self.req('/api/lotes/1')[1],b)
        self.assertEqual(self.req('/api/lotes')[1][0]['validos'],1)
    def test_sample_duplicate_and_export(self):
        status,b=self.req('/api/lotes',{'nombre':'Ejemplo','csv':SAMPLE})
        self.assertEqual((status,b['total'],b['validos']),(201,8,4))
        self.assertIn('duplicado',' '.join(b['filas'][2]['errores']))
        self.assertFalse(b['filas'][3]['valido']);self.assertFalse(b['filas'][4]['valido'])
        with urlopen(self.url+'/api/lotes/1/reporte') as r: rows=list(csv.reader(io.StringIO(r.read().decode())))
        self.assertEqual(len(rows),9);self.assertEqual(rows[7][2],"'=SUM(1)")
        self.assertEqual(rows[5][5],"'-50")
    def test_invalid_structure(self):
        for data in ['incorrecto\n1','codigo,empresa,tipo,identificador,importe\n','codigo,empresa,tipo,identificador,importe\n"error', 'a'*250001]:
            self.assertEqual(self.req('/api/lotes',{'nombre':'Malo','csv':data})[0],400)
        self.assertEqual(self.req('/api/lotes')[1],[])
if __name__=='__main__':unittest.main()
