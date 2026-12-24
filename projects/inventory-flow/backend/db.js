import { DatabaseSync } from 'node:sqlite';

export function openInventory(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY, sku TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      category TEXT NOT NULL, stock INTEGER NOT NULL DEFAULT 0 CHECK(stock>=0),
      minimum INTEGER NOT NULL CHECK(minimum>=0)
    );
    CREATE TABLE IF NOT EXISTS movements (
      id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id),
      type TEXT NOT NULL CHECK(type IN ('entry','exit')), quantity INTEGER NOT NULL CHECK(quantity>0),
      note TEXT NOT NULL DEFAULT '', occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );`);
  return db;
}
export class InventoryError extends Error {
  constructor(message,status=400) {super(message); this.status=status;}
}
const stripped = (value) => typeof value==='string'?value.trim():'';
const int = (value,min=0) => Number.isSafeInteger(value)&&value>=min&&value<=1000000;
export function createProduct(db, input) {
  if (!input || typeof input !== 'object') throw new InventoryError('Datos de producto inválidos.');
  const {sku,name,category}=Object.fromEntries(['sku','name','category'].map(k=>[k,stripped(input[k])]));
  const minimum=input.minimum;
  if(!sku||sku.length>40||!name||name.length>100||!category||category.length>60||!int(minimum))
    throw new InventoryError('Completa SKU, nombre, categoría y stock mínimo (entero no negativo).');
  if(db.prepare('SELECT id FROM products WHERE sku=?').get(sku.toUpperCase())) throw new InventoryError('El SKU ya está registrado.',409);
  const id=db.prepare('INSERT INTO products(sku,name,category,minimum) VALUES(?,?,?,?)').run(sku.toUpperCase(),name,category,minimum).lastInsertRowid;
  return db.prepare('SELECT * FROM products WHERE id=?').get(id);
}
export function registerMovement(db, input) {
  if (!input || typeof input !== 'object') throw new InventoryError('Datos de movimiento inválidos.');
  const {product_id,type,quantity}=input; const note=stripped(input.note);
  if(!int(product_id,1)||!['entry','exit'].includes(type)||!int(quantity,1)||note.length>200)
    throw new InventoryError('Selecciona producto, tipo y cantidad entera positiva; máximo 200 caracteres de nota.');
  db.exec('BEGIN IMMEDIATE');
  try {
    const p=db.prepare('SELECT * FROM products WHERE id=?').get(product_id);
    if(!p)throw new InventoryError('Producto no encontrado.',404);
    const after=p.stock+(type==='entry'?quantity:-quantity);
    if(after<0)throw new InventoryError('Stock insuficiente: no se permite saldo negativo.',409);
    if(after>Number.MAX_SAFE_INTEGER)throw new InventoryError('Stock máximo superado.');
    db.prepare('UPDATE products SET stock=? WHERE id=?').run(after,product_id);
    const id=db.prepare('INSERT INTO movements(product_id,type,quantity,note) VALUES(?,?,?,?)').run(product_id,type,quantity,note).lastInsertRowid;
    db.exec('COMMIT');
    return {id:Number(id),stock:after};
  }catch(e){db.exec('ROLLBACK');throw e;}
}
export function listProducts(db){return db.prepare('SELECT *,stock<=minimum AS low_stock FROM products ORDER BY name').all();}
export function listMovements(db) {
  return db.prepare('SELECT m.*, p.sku, p.name FROM movements m JOIN products p ON p.id=m.product_id ORDER BY m.id DESC LIMIT 100').all();
}
export function seed(db){
  if(db.prepare('SELECT COUNT(*) AS n FROM products').get().n)return;
  const data=[['ELE-001','Teclado inalámbrico','Electrónica',8,32],['ELE-002','Mouse ergonómico','Electrónica',10,6],['OFI-001','Agenda semanal','Oficina',8,18],['OFI-002','Cuaderno A5','Oficina',12,12],['HOG-001','Lámpara de escritorio','Hogar',5,14],['HOG-002','Organizador modular','Hogar',4,0]];
  for (const [sku,name,category,minimum,stock] of data){const p=createProduct(db,{sku,name,category,minimum});if(stock)registerMovement(db,{product_id:p.id,type:'entry',quantity:stock,note:'Saldo inicial ficticio'});}
}
