import hashlib,hmac,json,os,subprocess,tempfile,time,urllib.request,urllib.error,unittest,socket
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
DOTNET=os.environ.get('DOTNET','dotnet')
SECRET='test-'+'x'*40
class API:
 def __init__(self,path):
  with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
  self.url=f'http://127.0.0.1:{port}'
  self.proc=subprocess.Popen([DOTNET,'run','--no-build','--project',str(ROOT/'backend/Monitor.csproj'),'--urls',self.url],env={**os.environ,'MONITOR_DATA':str(path),'MONITOR_SECRET':SECRET},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  for _ in range(100):
   try:self.call('/api/events');break
   except OSError:time.sleep(.1)
  else:self.close();raise RuntimeError('API no disponible')
 def close(self):self.proc.terminate();self.proc.wait(timeout=15)
 def call(self,path,data=None,headers=None):
  req=urllib.request.Request(self.url+path,data=data,headers={'Content-Type':'application/json',**(headers or {})})
  try:
   with urllib.request.urlopen(req,timeout=3) as r:return r.status,json.load(r)
  except urllib.error.HTTPError as e:return e.code,json.load(e)
 def send(self,id,fail=False,offset=0,bad=False,source='Pedidos'):
  b=json.dumps({'eventId':id,'source':source,'fail':fail}).encode();ts=str(int(time.time())+offset)
  sig=hmac.new(SECRET.encode(),ts.encode()+b'.'+b,hashlib.sha256).hexdigest()
  return self.call('/api/webhook',b,{'X-Timestamp':ts,'X-Signature':'00'*32 if bad else sig})
class Tests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.path=Path(self.temp.name)/'data.json';self.a=API(self.path)
 def tearDown(self):self.a.close();self.temp.cleanup()
 def test_firmas(self):
  self.assertEqual(self.a.send('a',bad=True)[0],401);self.assertEqual(self.a.send('a',offset=-600)[0],401);self.assertEqual(self.a.call('/api/events')[1],[])
 def test_idempotencia(self):
  self.assertEqual(self.a.send('a')[0],201);self.assertTrue(self.a.send('a')[1]['duplicate']);self.assertEqual(self.a.send('a',source='Inventario')[0],409);self.assertEqual(len(self.a.call('/api/events')[1]),1)
 def test_reintento_persistente(self):
  self.assertEqual(self.a.send('b',fail=True)[1]['evt']['status'],'Fallido');self.assertEqual(self.a.call('/api/events/b/retry',b'{}')[1]['attempts'],2);self.assertEqual(self.a.call('/api/events/b/retry',b'{}')[0],409)
  self.a.close();self.a=API(self.path);e=self.a.call('/api/events')[1][0];self.assertEqual(e['status'],'Procesado');self.assertEqual(len(e['history']),5)
if __name__=='__main__':unittest.main(verbosity=2)
