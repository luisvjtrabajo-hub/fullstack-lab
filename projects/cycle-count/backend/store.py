import sqlite3
from datetime import datetime
from zoneinfo import ZoneInfo

class DomainError(ValueError):
    def __init__(self,message,status=400):
        super().__init__(message);self.status=status

PRODUCTS=[
 ('ALM-101','Caja embalaje mediana','A-01',12),
 ('ALM-102','Cinta adhesiva 48 mm','A-02',24),
 ('ALM-103','Bolsa protectora burbuja','A-03',16),
 ('ALM-104','Etiqueta térmica 100×150','B-01',30),
 ('ALM-105','Separador de cartón','B-02',18),
 ('ALM-106','Funda documental','B-03',10),
]
def now():
    return datetime.now(ZoneInfo('America/Lima')).isoformat(timespec='seconds')

def connect(path):
    db=sqlite3.connect(path);db.row_factory=sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    return db

def initialize(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS cycle (
      id INTEGER PRIMARY KEY CHECK(id=1), state TEXT NOT NULL CHECK(state IN ('open','review','closed')),
      started_at TEXT NOT NULL, reviewed_at TEXT, closed_at TEXT, review_note TEXT
    );
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY, sku TEXT UNIQUE NOT NULL, name TEXT NOT NULL, location TEXT NOT NULL,
      expected INTEGER NOT NULL CHECK(expected>=0), counted INTEGER CHECK(counted>=0), counted_at TEXT
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, action TEXT NOT NULL, sku TEXT, prior INTEGER, current INTEGER,
      detail TEXT, occurred_at TEXT NOT NULL
    );
    """)
    with db:
        ins=db.execute('INSERT OR IGNORE INTO cycle(id,state,started_at) VALUES(1,?,?)',('open',now()))
        if ins.rowcount:
            db.executemany('INSERT INTO items(sku,name,location,expected) VALUES(?,?,?,?)',PRODUCTS)
            add_event(db,'created',detail='Conteo cíclico ficticio iniciado.')

def add_event(db,action,sku=None,prior=None,current=None,detail=None):
    db.execute('INSERT INTO events(action,sku,prior,current,detail,occurred_at) VALUES (?,?,?,?,?,?)',(action,sku,prior,current,detail,now()))

def snapshot(db):
    cycle=dict(db.execute('SELECT * FROM cycle WHERE id=1').fetchone())
    items=[dict(r) for r in db.execute('SELECT * FROM items ORDER BY location')]
    for i in items:
        i['difference']=None if i['counted'] is None else i['counted']-i['expected']
    cycle['items']=items
    cycle['summary']={'total':len(items),'counted':sum(i['counted'] is not None for i in items),'differences':sum(i['difference'] not in (0,None) for i in items),'net_difference':sum(i['difference'] or 0 for i in items),'absolute_difference':sum(abs(i['difference'] or 0) for i in items)}
    cycle['events']=[dict(r) for r in db.execute('SELECT * FROM events ORDER BY id DESC LIMIT 100')]
    return cycle

def update_count(db,item_id,counted):
    if type(item_id) is not int or item_id<1 or type(counted) is not int or not 0<=counted<=1000000:
        raise DomainError('Selecciona un producto; el conteo debe ser un entero entre 0 y 1.000.000.')
    with db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT state FROM cycle').fetchone()['state']!='open':
            raise DomainError('El conteo ya está en revisión o cerrado.',409)
        item=db.execute('SELECT * FROM items WHERE id=?',(item_id,)).fetchone()
        if not item:raise DomainError('Producto no encontrado.',404)
        db.execute('UPDATE items SET counted=?,counted_at=? WHERE id=?',(counted,now(),item_id))
        add_event(db,'counted',item['sku'],item['counted'],counted,'Conteo registrado.')
    return snapshot(db)

def submit_review(db,note):
    if not isinstance(note,str) or len(note.strip())>400:
        raise DomainError('Observación inválida (máximo 400 caracteres).')
    with db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT state FROM cycle').fetchone()['state']!='open':
            raise DomainError('El conteo no está abierto.',409)
        if db.execute('SELECT COUNT(*) FROM items WHERE counted IS NULL').fetchone()[0]:
            raise DomainError('Registra todos los conteos antes de revisar.',409)
        differences=db.execute('SELECT COUNT(*) FROM items WHERE counted != expected').fetchone()[0]
        if differences and len(note.strip())<10:
            raise DomainError('Describe las diferencias en una observación de al menos 10 caracteres.')
        db.execute("UPDATE cycle SET state='review',reviewed_at=?,review_note=? WHERE id=1",(now(),note.strip()))
        add_event(db,'reviewed',detail=note.strip() or 'Sin diferencias.')
    return snapshot(db)

def reopen(db):
    with db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT state FROM cycle').fetchone()['state']!='review':
            raise DomainError('Solo puede reabrir un conteo en revisión.',409)
        db.execute("UPDATE cycle SET state='open',reviewed_at=NULL,review_note=NULL WHERE id=1")
        add_event(db,'reopened',detail='Devuelto a registro para corregir conteos.')
    return snapshot(db)

def close_cycle(db):
    with db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT state FROM cycle').fetchone()['state']!='review':
            raise DomainError('Primero realiza la revisión del conteo.',409)
        db.execute("UPDATE cycle SET state='closed',closed_at=? WHERE id=1",(now(),))
        add_event(db,'closed',detail='Conteo cerrado. No se modificó el inventario operativo.')
    return snapshot(db)
