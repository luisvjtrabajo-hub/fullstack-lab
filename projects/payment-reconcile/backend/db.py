"""Conciliación unívoca por referencia; todos los importes se guardan en enteros."""
import csv
import io
import re
import sqlite3
from contextlib import contextmanager
from datetime import date

class ReconcileError(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status

def connect(path):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys = ON')
    return db

def initialize(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS records (
      source TEXT NOT NULL CHECK(source IN ('transaction','settlement')),
      ref TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents>0),
      day TEXT NOT NULL, PRIMARY KEY(source,ref)
    );
    CREATE TABLE IF NOT EXISTS resolutions (
      id INTEGER PRIMARY KEY, ref TEXT NOT NULL,
      transaction_cents INTEGER, settlement_cents INTEGER,
      previous_status TEXT NOT NULL, reason TEXT NOT NULL,
      resolved_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    """)

def cents_from_string(raw):
    s = raw.strip()
    if not re.fullmatch(r"\d{1,10}(?:\.\d{1,2})?", s):
        raise ReconcileError('Monto inválido: usa decimal positivo, con punto y hasta dos decimales.')
    whole, _, frac = s.partition('.')
    cents = int(whole)*100+int(frac.ljust(2,'0') or '0')
    if cents <= 0:
        raise ReconcileError('Monto debe ser positivo.')
    return cents

def parse_csv(content):
    if not isinstance(content, str) or len(content)>250000:
        raise ReconcileError('CSV inválido o demasiado grande.')
    try:
        reader = csv.DictReader(io.StringIO(content.lstrip('\ufeff')), strict=True)
        if reader.fieldnames != ['reference','amount','date']:
            raise ReconcileError('Cabecera esperada: reference,amount,date')
        rows = {}
        for row in reader:
            if len(rows) >= 1000:
                raise ReconcileError('Máximo 1.000 referencias por importación.')
            if None in row or any(v is None for v in row.values()):
                raise ReconcileError('Fila CSV incompleta.')
            ref = row['reference'].strip().upper()
            if not re.fullmatch('[A-Z0-9][A-Z0-9_-]{0,49}',ref):
                raise ReconcileError('Referencia inválida: solo letras, números, _ o -.')
            if ref in rows:
                raise ReconcileError('Referencia duplicada dentro del CSV: '+ref,409)
            try:
                day = date.fromisoformat(row['date'].strip()).isoformat()
            except ValueError:
                raise ReconcileError('Fecha inválida: usa AAAA-MM-DD.')
            rows[ref]=(cents_from_string(row['amount']),day)
    except csv.Error:
        raise ReconcileError('Formato CSV inválido.')
    if not rows:
        raise ReconcileError('El CSV no contiene registros.')
    return rows

def import_csv(db,source,content):
    if source not in ('transaction','settlement'):
        raise ReconcileError('Selecciona origen válido.')
    rows = parse_csv(content)
    inserted = repeated = 0
    with db:
        # Reimportaciones idénticas son idempotentes. Un dato distinto para la
        # misma referencia de un origen exige revisión, no reemplazo silencioso.
        for ref,(cents,day) in rows.items():
            current=db.execute('SELECT cents, day FROM records WHERE source=? AND ref=?',(source,ref)).fetchone()
            if current:
                if (current['cents'],current['day']) != (cents,day):
                    raise ReconcileError('Referencia existente con datos distintos: '+ref,409)
                repeated+=1
            else:
                db.execute('INSERT INTO records(source,ref,cents,day) VALUES (?,?,?,?)',(source,ref,cents,day))
                inserted+=1
    return {'inserted':inserted,'repeated':repeated}

def list_pairs(db):
    rows=db.execute("""
      SELECT ref, MAX(CASE WHEN source='transaction' THEN cents END) AS transaction_cents,
      MAX(CASE WHEN source='settlement' THEN cents END) AS settlement_cents,
      MAX(CASE WHEN source='transaction' THEN day END) AS transaction_date,
      MAX(CASE WHEN source='settlement' THEN day END) AS settlement_date
      FROM records GROUP BY ref ORDER BY ref
    """).fetchall()
    latest={r['ref']:dict(r) for r in db.execute('SELECT * FROM resolutions ORDER BY id')}
    out=[]
    for row in rows:
        p=dict(row)
        a,b=p['transaction_cents'],p['settlement_cents']
        base='missing_transaction' if a is None else 'missing_settlement' if b is None else 'matched' if a==b else 'difference'
        p['difference_cents']=None if a is None or b is None else b-a
        res=latest.get(p['ref'])
        # Una resolución ampara exclusivamente la versión de los importes revisada.
        active=res if res and res['transaction_cents']==a and res['settlement_cents']==b and base!='matched' else None
        p.update(status='resolved' if active else base,base_status=base,resolution=active)
        out.append(p)
    return out

def resolve_pair(db,ref,reason):
    if not isinstance(ref,str) or not isinstance(reason,str) or not (10<=len(reason.strip())<=500):
        raise ReconcileError('Indica referencia y motivo de 10 a 500 caracteres.')
    with db:
        # Bloquea escritores mientras se comprueba la versión y se registra.
        db.execute('BEGIN IMMEDIATE')
        p=next((p for p in list_pairs(db) if p['ref']==ref),None)
        if p is None: raise ReconcileError('Referencia no encontrada.',404)
        if p['status'] in ('matched','resolved'):
            raise ReconcileError('El registro ya está conciliado o resuelto.',409)
        db.execute('INSERT INTO resolutions(ref,transaction_cents,settlement_cents,previous_status,reason) VALUES (?,?,?,?,?)',
            (ref,p['transaction_cents'],p['settlement_cents'],p['base_status'],reason.strip()))
    return next(p for p in list_pairs(db) if p['ref']==ref)

def audit(db):
    return [dict(r) for r in db.execute('SELECT * FROM resolutions ORDER BY id DESC LIMIT 200')]
