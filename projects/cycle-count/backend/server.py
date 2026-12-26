import argparse,json
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from .store import connect,initialize,snapshot,update_count,submit_review,reopen,close_cycle,DomainError
ROOT=Path(__file__).resolve().parents[1]
STATIC={'/':('index.html','text/html; charset=utf-8'),'/style.css':('style.css','text/css; charset=utf-8'),'/app.js':('app.js','text/javascript; charset=utf-8')}
def handler(path):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def send(self,status,data,content_type='application/json; charset=utf-8'):
            self.send_response(status);self.send_header('Content-Type',content_type)
            self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
            self.end_headers();self.wfile.write(data)
        def json(self,status,obj):self.send(status,json.dumps(obj,ensure_ascii=False).encode())
        def body(self):
            if self.headers.get_content_type()!='application/json':raise DomainError('Se requiere JSON.',415)
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 0<n<=10000:raise DomainError('Solicitud vacía o demasiado grande.',413)
                data=json.loads(self.rfile.read(n))
            except (ValueError,UnicodeError) as e:
                if isinstance(e,DomainError):raise
                raise DomainError('JSON inválido.')
            if not isinstance(data,dict):raise DomainError('Se requiere un objeto JSON.')
            return data
        def do_GET(self):
            if self.path in STATIC:
                filename,mime=STATIC[self.path];self.send(200,(ROOT/'frontend'/filename).read_bytes(),mime);return
            if self.path=='/api/health':return self.json(200,{'status':'ok'})
            if self.path=='/api/cycle':
                db=connect(path)
                try:return self.json(200,snapshot(db))
                finally:db.close()
            self.json(404,{'error':'Ruta no encontrada.'})
        def do_POST(self):
            db=connect(path)
            try:
                d=self.body()
                routes={'/api/count':lambda:update_count(db,d.get('item_id'),d.get('counted')),
                        '/api/review':lambda:submit_review(db,d.get('note','')),
                        '/api/reopen':lambda:reopen(db),'/api/close':lambda:close_cycle(db)}
                if self.path not in routes:return self.json(404,{'error':'Ruta no encontrada.'})
                return self.json(200,routes[self.path]())
            except DomainError as e:self.json(e.status,{'error':str(e)})
            except Exception:self.json(500,{'error':'No se pudo procesar la solicitud.'})
            finally:db.close()
    return Handler
def make_server(path,port=0):
    db=connect(path)
    try:initialize(db)
    finally:db.close()
    return ThreadingHTTPServer(('127.0.0.1',port),handler(path))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--db',default='cycle.sqlite');p.add_argument('--port',type=int,default=8080);a=p.parse_args()
    server=make_server(a.db,a.port)
    print(f'Ciclo Stock: http://127.0.0.1:{server.server_port}',flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
