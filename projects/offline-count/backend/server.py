import argparse
import json
import sqlite3
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from urllib.parse import urlsplit
import uuid

FRONT = Path(__file__).resolve().parents[1] / "frontend"
SEEDS = [
    ("CAF-250","Café de altura","Alimentos","A-01",24),
    ("TAZ-001","Taza de cerámica","Hogar","A-02",18),
    ("LIM-500","Limpiador neutro","Limpieza","B-01",12),
    ("BOL-010","Bolsa reutilizable","Empaque","B-02",40),
    ("BOT-750","Botella térmica","Hogar","C-01",8),
    ("PAN-100","Paño de algodón","Limpieza","C-02",30)
]

class Store:
    def __init__(self, file):
        self.file = file
        with self.connect() as c:
            c.executescript("""
            CREATE TABLE IF NOT EXISTS items(sku TEXT PRIMARY KEY,name TEXT,category TEXT,zone TEXT,expected INTEGER,quantity INTEGER,version INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS history(id TEXT PRIMARY KEY,sku TEXT,quantity INTEGER,base_version INTEGER,result TEXT);
            """)
            c.executemany("INSERT OR IGNORE INTO items(sku,name,category,zone,expected) VALUES(?,?,?,?,?)", SEEDS)
    def connect(self):
        c = sqlite3.connect(self.file, timeout=10)
        c.row_factory = sqlite3.Row
        return c
    def list(self):
        with self.connect() as c:
            return [dict(x) for x in c.execute("SELECT * FROM items ORDER BY zone")]
    def count(self, d):
        if not isinstance(d,dict) or set(d) != {"id","sku","quantity","base_version"}: return 400, {"error":"Formato inválido"}
        try:
            if not isinstance(d["id"],str) or str(uuid.UUID(d["id"])) != d["id"]: raise ValueError()
        except (ValueError,AttributeError,TypeError):
            return 400, {"error":"Identificador inválido"}
        if not isinstance(d["sku"],str) or type(d["quantity"]) is not int or not 0 <= d["quantity"] <= 999999 or type(d["base_version"]) is not int or d["base_version"] < 0:
            return 400, {"error":"Cantidad o versión inválida"}
        with self.connect() as c:
            c.execute("BEGIN IMMEDIATE")
            previous = c.execute("SELECT * FROM history WHERE id=?", (d["id"],)).fetchone()
            if previous:
                if any(previous[k] != d[k] for k in ("sku","quantity","base_version")):
                    return 409, {"error":"Identificador ya usado con otros datos","kind":"id_conflict"}
                result = json.loads(previous["result"])
                return (200 if result["kind"] == "applied" else 409), {**result,"replay":True}
            row = c.execute("SELECT * FROM items WHERE sku=?", (d["sku"],)).fetchone()
            if not row: return 404, {"error":"SKU inexistente"}
            if row["version"] != d["base_version"]:
                result = {"kind":"version_conflict","item":dict(row)}
                code = 409
            else:
                c.execute("UPDATE items SET quantity=?,version=version+1 WHERE sku=?", (d["quantity"],d["sku"]))
                result = {"kind":"applied","item":dict(c.execute("SELECT * FROM items WHERE sku=?", (d["sku"],)).fetchone())}
                code = 200
            c.execute("INSERT INTO history VALUES(?,?,?,?,?)",(d["id"],d["sku"],d["quantity"],d["base_version"],json.dumps(result)))
            return code,result

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,store,**kw):
        self.store=store
        super().__init__(*args,directory=str(FRONT),**kw)
    def json(self,status,data):
        body=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status); self.send_header("Content-Type","application/json; charset=utf-8"); self.send_header("Cache-Control","no-store"); self.send_header("Content-Length",str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if urlsplit(self.path).path == "/api/items":
            return self.json(200,{"items":self.store.list()})
        if self.path.startswith("/api/"): return self.json(404,{"error":"Ruta inexistente"})
        super().do_GET()
    def do_POST(self):
        if self.path != "/api/counts": return self.json(404,{"error":"Ruta inexistente"})
        try:
            size=int(self.headers.get("Content-Length",0))
            if not 0 < size <= 10000: raise ValueError()
            d=json.loads(self.rfile.read(size))
        except (ValueError,UnicodeError):
            return self.json(400,{"error":"JSON inválido"})
        code,result=self.store.count(d)
        self.json(code,result)
def make_server(db,port=8080):
    return ThreadingHTTPServer(("127.0.0.1",port),partial(Handler,store=Store(db)))
if __name__=="__main__":
    p=argparse.ArgumentParser(); p.add_argument("--port",type=int,default=8080); p.add_argument("--db",default="conteo.sqlite"); a=p.parse_args()
    s=make_server(a.db,a.port); print("Conteo sin señal · http://127.0.0.1:"+str(s.server_port),flush=True); s.serve_forever()
