from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sqlite3, json, os, argparse, re
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[1]
DB=Path(os.environ.get('DB_PATH', ROOT/'data/presupuesto.sqlite'))
class Problem(Exception):
    def __init__(self,status,message): self.status,self.message=status,message
def connect():
    c=sqlite3.connect(DB,timeout=5); c.row_factory=sqlite3.Row; c.execute('PRAGMA foreign_keys=ON'); return c
def init():
    DB.parent.mkdir(parents=True,exist_ok=True)
    with connect() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS categorias(id INTEGER PRIMARY KEY,nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,limite INTEGER NOT NULL CHECK(limite>0));
        CREATE TABLE IF NOT EXISTS gastos(id INTEGER PRIMARY KEY,categoria_id INTEGER NOT NULL REFERENCES categorias(id),concepto TEXT NOT NULL,monto INTEGER NOT NULL CHECK(monto>0),fecha TEXT DEFAULT CURRENT_TIMESTAMP,anulado INTEGER NOT NULL DEFAULT 0 CHECK(anulado IN(0,1)),motivo TEXT,fecha_anulacion TEXT);
        CREATE TABLE IF NOT EXISTS inicializado(id INTEGER PRIMARY KEY);
        """)
        c.execute('BEGIN IMMEDIATE')
        if not c.execute('SELECT id FROM inicializado WHERE id=1').fetchone():
            c.executemany('INSERT INTO categorias(nombre,limite) VALUES(?,?)',[('Operaciones',250000),('Tecnología',180000),('Marketing',120000),('Capacitación',80000)])
            c.executemany('INSERT INTO gastos(categoria_id,concepto,monto) VALUES(?,?,?)',[(1,'Materiales de operación',85000),(1,'Mantenimiento preventivo',38000),(2,'Licencias de demostración',120000),(3,'Piezas de campaña',45000),(4,'Taller de formación',18000)])
            c.execute('INSERT INTO inicializado VALUES(1)')
def fail(status,msg): raise Problem(status,msg)
def name(v,label,minimum,maximum):
    if not isinstance(v,str) or not minimum<=len(v.strip())<=maximum: fail(400,f'{label} no válido')
    return v.strip()
def cents(v):
    if type(v) is not int or not 1<=v<=100000000: fail(400,'Monto en céntimos entre 1 y 100000000')
    return v
def positive_id(v):
    if type(v) is not int or not 1<=v<=9007199254740991: fail(400,'Categoría inválida')
    return v
def totals(c):
    return [dict(r) for r in c.execute("""SELECT c.id,c.nombre,c.limite,COALESCE(SUM(CASE WHEN g.anulado=0 THEN g.monto ELSE 0 END),0) AS usado,c.limite-COALESCE(SUM(CASE WHEN g.anulado=0 THEN g.monto ELSE 0 END),0) AS disponible FROM categorias c LEFT JOIN gastos g ON c.id=g.categoria_id GROUP BY c.id ORDER BY c.id""")]
class Handler(BaseHTTPRequestHandler):
    def reply(self,status,data):
        raw=json.dumps(data,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(raw)
    def payload(self):
        if self.headers.get_content_type()!='application/json': fail(415,'Se requiere JSON')
        try: size=int(self.headers.get('Content-Length','0'))
        except ValueError: fail(400,'Longitud inválida')
        if not 0<size<=16384: fail(413,'Solicitud vacía o demasiado grande')
        try: v=json.loads(self.rfile.read(size))
        except (ValueError,UnicodeError): fail(400,'JSON inválido')
        if not isinstance(v,dict): fail(400,'Objeto esperado')
        return v
    def do_GET(self):
        self.dispatch('GET')
    def do_POST(self):
        self.dispatch('POST')
    def dispatch(self,method):
        try:
            p=urlsplit(self.path).path
            assets={'/':('index.html','text/html'),'/style.css':('style.css','text/css'),'/app.js':('app.js','text/javascript')}
            if method=='GET' and p in assets:
                f,m=assets[p];raw=(ROOT/'frontend'/f).read_bytes();self.send_response(200);self.send_header('Content-Type',m+'; charset=utf-8');self.send_header('Content-Length',str(len(raw))); self.end_headers();self.wfile.write(raw);return
            if method=='GET' and p=='/api/resumen':
                with connect() as c:
                    c.execute('BEGIN')
                    data={'categorias':totals(c),'gastos':[dict(r) for r in c.execute('SELECT g.*,c.nombre AS categoria FROM gastos g JOIN categorias c ON c.id=g.categoria_id ORDER BY g.id DESC')]}
                self.reply(200,data);return
            if method=='POST' and p=='/api/categorias':
                b=self.payload();n=name(b.get('nombre'),'Nombre',2,60);l=cents(b.get('limite'))
                with connect() as c:
                    try: i=c.execute('INSERT INTO categorias(nombre,limite) VALUES(?,?)',(n,l)).lastrowid
                    except sqlite3.IntegrityError: fail(409,'La categoría ya existe')
                self.reply(201,{'id':i});return
            if method=='POST' and p=='/api/gastos':
                b=self.payload();i=positive_id(b.get('categoria_id'));n=name(b.get('concepto'),'Concepto',3,120);m=cents(b.get('monto'))
                with connect() as c:
                    c.execute('BEGIN IMMEDIATE')
                    cat=c.execute('SELECT limite FROM categorias WHERE id=?',(i,)).fetchone()
                    if not cat: fail(404,'Categoría no encontrada')
                    used=c.execute('SELECT COALESCE(SUM(monto),0) FROM gastos WHERE categoria_id=? AND anulado=0',(i,)).fetchone()[0]
                    if used+m>cat[0]: fail(409,'El gasto supera el presupuesto disponible')
                    gid=c.execute('INSERT INTO gastos(categoria_id,concepto,monto) VALUES(?,?,?)',(i,n,m)).lastrowid
                self.reply(201,{'id':gid});return
            match=re.fullmatch(r'/api/gastos/(\d+)/anular',p)
            if method=='POST' and match:
                i=positive_id(int(match[1])); b=self.payload(); reason=name(b.get('motivo'),'Motivo',8,200)
                with connect() as c:
                    c.execute('BEGIN IMMEDIATE')
                    g=c.execute('SELECT anulado FROM gastos WHERE id=?',(i,)).fetchone()
                    if not g: fail(404,'Gasto no encontrado')
                    if g[0]: fail(409,'El gasto ya está anulado')
                    c.execute('UPDATE gastos SET anulado=1,motivo=?,fecha_anulacion=CURRENT_TIMESTAMP WHERE id=?',(reason,i))
                self.reply(200,{'id':i,'anulado':True});return
            fail(404,'Ruta no encontrada')
        except Problem as e: self.reply(e.status,{'error':e.message})
        except (sqlite3.Error,OSError,ValueError) as e:
            self.log_error('%s',e);self.reply(500,{'error':'Error interno'})
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=8080);args=parser.parse_args()
    init();srv=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
    print(srv.server_address[1],flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
    finally:srv.server_close()
