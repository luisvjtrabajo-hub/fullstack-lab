import argparse, csv, io, json, re, sqlite3
from datetime import datetime, timezone
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from urllib.parse import urlsplit
from decimal import Decimal, InvalidOperation

FRONT=Path(__file__).resolve().parents[1]/'frontend'
HEAD=['codigo','empresa','tipo','identificador','importe']
MAX=250_000
SAMPLE='codigo,empresa,tipo,identificador,importe\nPR-100,Comercial Nube,proveedor,EMP-000101,1500.00\nCL-101,Taller Aurora,cliente,EMP-000102,230.50\nPR-100,Distribuidora Sierra,proveedor,EMP-000103,88.30\nCL-103,,cliente,EMP-000104,99.00\nPR-104,Suministros Mar,otro,EMP-INVALID,-50\nCL-105,Estudio Lino,cliente,EMP-000106,540.25\nCL-106,=SUM(1),cliente,EMP-000107,100.00\nCL-107,Bazar Sur,cliente,EMP-000108,12.345\n'

def validate(value):
    if not isinstance(value,str) or not value.strip(): raise ValueError('El CSV está vacío.')
    if len(value.encode('utf-8'))>MAX: raise ValueError('Archivo superior a 250 KB.')
    if '\x00' in value or '\ufffd' in value: raise ValueError('El archivo debe estar codificado en UTF-8 válido.')
    reader=csv.reader(io.StringIO(value.lstrip('\ufeff'),newline=''),strict=True)
    try:
        if next(reader,None)!=HEAD: raise ValueError('Encabezado incorrecto: '+','.join(HEAD))
        items=[]; seen=set()
        while True:
            line=reader.line_num+1
            row=next(reader,None)
            if row is None: break
            if not row or all(not v.strip() for v in row): continue
            if len(items)>=1000: raise ValueError('Máximo 1000 registros por lote.')
            errors=[]
            if len(row)!=5: errors.append('Se requieren cinco columnas.')
            values=[v.strip() for v in (row+['']*5)[:5]]
            code,company,kind,ident,amount=values
            key=code.upper()
            if not re.fullmatch(r'[A-Z]{2}-\d{3,8}',code): errors.append('Código inválido (AA-000).')
            if key in seen and key: errors.append('Código duplicado en el lote.')
            if key: seen.add(key)
            if not company or len(company)>120: errors.append('Empresa requerida (máx. 120).')
            if kind not in ('cliente','proveedor'): errors.append('Tipo no permitido.')
            if not re.fullmatch(r'EMP-\d{6}',ident): errors.append('Identificador ficticio inválido (EMP-000000).')
            if not re.fullmatch(r'\d{1,8}(?:\.\d{1,2})?',amount): errors.append('Importe no negativo, máximo 8 enteros y 2 decimales.')
            items.append({'linea':line,'campos':values,'errores':errors,'valido':not errors})
        if not items: raise ValueError('No hay registros para validar.')
        return items
    except csv.Error as e: raise ValueError('CSV mal formado.') from e

def safe(v):
    s=str(v)
    return "'"+s if s.lstrip().startswith(('=','+','-','@')) or s.startswith(('\t','\r','\n')) else s
class Store:
    def __init__(self,db):
        self.db=db
        with self.connect() as c:
            c.execute('CREATE TABLE IF NOT EXISTS batches(id INTEGER PRIMARY KEY,name TEXT,created TEXT,result TEXT)')
    def connect(self):
        c=sqlite3.connect(self.db); c.row_factory=sqlite3.Row; return c
    def create(self,name,data):
        if not isinstance(name,str) or not name.strip() or len(name)>120: raise ValueError('Nombre inválido.')
        rows=validate(data)
        with self.connect() as c:
            id=c.execute('INSERT INTO batches(name,created,result) VALUES(?,?,?)',(name.strip(),datetime.now(timezone.utc).isoformat(),json.dumps(rows,ensure_ascii=False))).lastrowid
        return self.get(id)
    def pack(self,r,detail=False):
        rows=json.loads(r['result']); result={'id':r['id'],'nombre':r['name'],'fecha':r['created'],'total':len(rows),'validos':sum(x['valido'] for x in rows)}
        if detail: result['filas']=rows
        return result
    def list(self):
        with self.connect() as c: return [self.pack(r) for r in c.execute('SELECT * FROM batches ORDER BY id DESC')]
    def get(self,id):
        with self.connect() as c:
            r=c.execute('SELECT * FROM batches WHERE id=?',(id,)).fetchone()
            return self.pack(r,True) if r else None

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,store,**kw):
        self.store=store; super().__init__(*a,directory=str(FRONT),**kw)
    def output(self,code,body,ctype='application/json; charset=utf-8',extra=None):
        if not isinstance(body,bytes): body=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type',ctype); self.send_header('Content-Length',str(len(body))); self.send_header('Cache-Control','no-store')
        for k,v in (extra or {}).items(): self.send_header(k,v)
        self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/api/lotes': return self.output(200,self.store.list())
        if path=='/api/ejemplo': return self.output(200,{'csv':SAMPLE})
        m=re.fullmatch(r'/api/lotes/(\d+)(/reporte)?',path)
        if m:
            b=self.store.get(int(m[1]))
            if not b: return self.output(404,{'error':'Lote no encontrado.'})
            if not m[2]: return self.output(200,b)
            out=io.StringIO(newline=''); w=csv.writer(out)
            w.writerow(['linea']+HEAD+['estado','errores'])
            for r in b['filas']: w.writerow([r['linea']]+[safe(v) for v in r['campos']]+['válido' if r['valido'] else 'error',safe('; '.join(r['errores']))])
            return self.output(200,out.getvalue().encode(),'text/csv; charset=utf-8',{'Content-Disposition':f'attachment; filename="reporte-lote-{b["id"]}.csv"'})
        if path.startswith('/api/'): return self.output(404,{'error':'Ruta inexistente.'})
        super().do_GET()
    def do_POST(self):
        if self.path!='/api/lotes': return self.output(404,{'error':'Ruta inexistente.'})
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=MAX*7: return self.output(413,{'error':'Solicitud demasiado grande o vacía.'})
            d=json.loads(self.rfile.read(n).decode('utf-8',errors='strict'))
            if not isinstance(d,dict): raise ValueError('Formato incorrecto.')
            return self.output(201,self.store.create(d.get('nombre'),d.get('csv')))
        except (ValueError,UnicodeError) as e: return self.output(400,{'error':str(e)})
def make_server(db,port=8080):
    return ThreadingHTTPServer(('127.0.0.1',port),partial(Handler,store=Store(db)))
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--port',type=int,default=8080);p.add_argument('--db',default='lotes.sqlite');a=p.parse_args()
    make_server(a.db,a.port).serve_forever()
