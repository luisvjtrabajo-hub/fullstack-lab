import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from .db import connect, initialize, import_csv, list_pairs, resolve_pair, audit, ReconcileError

ROOT=Path(__file__).resolve().parents[1]
STATIC={'/':('index.html','text/html; charset=utf-8'),'/style.css':('style.css','text/css; charset=utf-8'),'/app.js':('app.js','text/javascript; charset=utf-8')}
def make_handler(db_path):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, _format, *args): pass
        def send(self,status,data,content_type='application/json; charset=utf-8'):
            self.send_response(status)
            self.send_header('Content-Type',content_type)
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Length',str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        def json(self,status,data):
            self.send(status,json.dumps(data,ensure_ascii=False).encode())
        def request_body(self):
            if self.headers.get_content_type()!='application/json':
                raise ReconcileError('Se requiere application/json.',415)
            try: length=int(self.headers.get('Content-Length','0'))
            except ValueError: raise ReconcileError('Longitud inválida.')
            if not (0<length<=500000):raise ReconcileError('Solicitud demasiado grande o vacía.',413)
            try:
                data=json.loads(self.rfile.read(length))
            except (ValueError,UnicodeError):
                raise ReconcileError('JSON inválido.')
            if not isinstance(data,dict):raise ReconcileError('Objeto JSON requerido.')
            return data
        def do_GET(self):
            if self.path in STATIC:
                name,mime=STATIC[self.path]
                return self.send(200,(ROOT/'frontend'/name).read_bytes(),mime)
            if self.path=='/api/health':return self.json(200,{'status':'ok'})
            if self.path in ('/api/pairs','/api/audit'):
                db=connect(db_path)
                try:return self.json(200,list_pairs(db) if self.path=='/api/pairs' else audit(db))
                finally:db.close()
            self.json(404,{'error':'Ruta no encontrada.'})
        def do_POST(self):
            db=connect(db_path)
            try:
                data=self.request_body()
                if self.path=='/api/import':return self.json(200,import_csv(db,data.get('source'),data.get('csv')))
                if self.path=='/api/resolve':return self.json(200,resolve_pair(db,data.get('reference'),data.get('reason')))
                self.json(404,{'error':'Ruta no encontrada.'})
            except ReconcileError as e:self.json(e.status,{'error':str(e)})
            except Exception:self.json(500,{'error':'Error inesperado.'})
            finally:db.close()
    return Handler

def make_server(db_path,port=0):
    db=connect(db_path)
    try:initialize(db)
    finally:db.close()
    return ThreadingHTTPServer(('127.0.0.1',port),make_handler(db_path))
if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Payment Reconcile Demo')
    parser.add_argument('--port',type=int,default=8080)
    parser.add_argument('--db',default='payments.sqlite')
    parser.add_argument('--empty',action='store_true',help='Iniciar sin datos simulados')
    args=parser.parse_args()
    server=make_server(args.db,args.port)
    db=connect(args.db)
    try:
        if not args.empty and not db.execute('SELECT 1 FROM records LIMIT 1').fetchone():
            import_csv(db,'transaction',(ROOT/'examples'/'transactions.csv').read_text())
            import_csv(db,'settlement',(ROOT/'examples'/'settlements.csv').read_text())
    finally:db.close()
    print(f'Payment Reconcile: http://127.0.0.1:{server.server_port}',flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
