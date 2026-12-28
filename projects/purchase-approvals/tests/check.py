"""Pruebas HTTP sobre almacenamiento temporal independiente."""
import json, os, pathlib, socket, subprocess, tempfile, time, unittest
from urllib.request import Request, urlopen
from urllib.error import HTTPError

ROOT=pathlib.Path(__file__).resolve().parents[1]
DOTNET=os.getenv("DOTNET","dotnet")
class Server:
    def __init__(self, path):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0)); port=sock.getsockname()[1]
        self.url=f"http://127.0.0.1:{port}"
        self.process=subprocess.Popen([DOTNET,"bin/Debug/net10.0/Compras.dll","--urls",self.url],cwd=ROOT/"backend",env={**os.environ,"COMPRAS_DATA":str(path)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                self.call("/api/solicitudes");break
            except OSError: time.sleep(.1)
        else:
            self.close();raise RuntimeError("No inició la API")
    def call(self, path, value=None):
        req=Request(self.url+path,data=None if value is None else json.dumps(value).encode(),headers={"Content-Type":"application/json"})
        try:
            with urlopen(req,timeout=4) as res: return res.status,json.loads(res.read())
        except HTTPError as e: return e.code,json.loads(e.read())
    def close(self):
        self.process.terminate();self.process.wait(timeout=8)

class Tests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.path=pathlib.Path(self.temp.name)/"db.json";self.server=Server(self.path)
    def tearDown(self):
        self.server.close();self.temp.cleanup()
    def create(self):
        code,r=self.server.call("/api/solicitudes",{"area":"Pruebas","motivo":"Solicitud ficticia","lineas":[{"concepto":"Cable","cantidad":3,"precioCentimos":1051}]})
        self.assertEqual(code,201);self.assertEqual(r["totalCentimos"],3153);return r["id"]
    def act(self,id,accion,rol,comentario=""):
        return self.server.call(f"/api/solicitudes/{id}/accion",{"accion":accion,"rol":rol,"comentario":comentario})
    def test_flujo_y_permisos(self):
        id=self.create()
        self.assertEqual(self.act(id,"aprobar","Aprobador")[0],409)
        self.assertEqual(self.act(id,"enviar","Aprobador")[0],403)
        self.assertEqual(self.act(id,"enviar","Solicitante")[1]["estado"],"Pendiente")
        self.assertEqual(self.act(id,"aprobar","Solicitante")[0],403)
        self.assertEqual(self.act(id,"aprobar","Aprobador")[1]["estado"],"Aprobada")
        self.assertEqual(self.act(id,"rechazar","Aprobador","No")[0],409)
    def test_validacion_y_rechazo(self):
        self.assertEqual(self.server.call("/api/solicitudes",{"area":"X","motivo":"Y","lineas":[{"concepto":"Z","cantidad":0,"precioCentimos":100}]})[0],400)
        id=self.create();self.act(id,"enviar","Solicitante")
        self.assertEqual(self.act(id,"rechazar","Aprobador")[0],400)
        self.assertEqual(self.act(id,"rechazar","Aprobador","Sin presupuesto")[1]["estado"],"Rechazada")
    def test_persistencia_y_auditoria(self):
        id=self.create();self.act(id,"enviar","Solicitante");self.act(id,"aprobar","Aprobador","Validado")
        self.server.close();self.server=Server(self.path)
        r=next(x for x in self.server.call("/api/solicitudes")[1] if x["id"]==id)
        self.assertEqual(r["estado"],"Aprobada");self.assertEqual(len(r["historial"]),3);self.assertEqual(r["historial"][-1]["comentario"],"Validado")
if __name__=="__main__": unittest.main(verbosity=2)
