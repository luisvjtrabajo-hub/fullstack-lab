import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
export const demoV1={reference:'REC-DEMO-001',version:1,items:[{sku:'P-101',quantity:12},{sku:'P-102',quantity:8},{sku:'P-103',quantity:20}]};
export const demoV2={reference:'REC-DEMO-001',version:2,items:[{sku:'P-101',quantity:15},{sku:'P-102',quantity:8},{sku:'P-103',quantity:18}]};
export class DomainError extends Error{constructor(message,status=400){super(message);this.status=status;}}
const stamp=()=>new Date().toISOString();
export function canonical(input){
 if(!input||input.reference!=='REC-DEMO-001'||!Number.isSafeInteger(input.version)||input.version<1||input.version>1000000||!Array.isArray(input.items)||input.items.length<1||input.items.length>100)
   throw new DomainError('Referencia demo, versión positiva y lista de 1 a 100 SKU requeridas.');
 const seen=new Set();
 const items=input.items.map(i=>{
   if(!i||typeof i.sku!=='string'||!/^[A-Z0-9_-]{1,40}$/.test(i.sku)||!Number.isSafeInteger(i.quantity)||i.quantity<0||i.quantity>1000000||seen.has(i.sku))throw new DomainError('SKU único y cantidad entera entre cero y 1.000.000 requeridos.');
   seen.add(i.sku);return {sku:i.sku,quantity:i.quantity};
 }).sort((a,b)=>a.sku<b.sku?-1:a.sku>b.sku?1:0);
 return {reference:input.reference,version:input.version,items};
}
export function digest(payload){return createHash('sha256').update(JSON.stringify(payload)).digest('hex');}
export function openStore(path=':memory:'){
 const db=new DatabaseSync(path);
 db.exec(`CREATE TABLE IF NOT EXISTS versions(version INTEGER PRIMARY KEY,payload TEXT NOT NULL,hash TEXT NOT NULL,received_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS projection(sku TEXT PRIMARY KEY,quantity INTEGER NOT NULL CHECK(quantity>=0));
 CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY CHECK(id=1),applied_version INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,version INTEGER NOT NULL,action TEXT NOT NULL,detail TEXT NOT NULL,occurred_at TEXT NOT NULL);`);
 if(!db.prepare('SELECT * FROM state').get()){
  db.exec('BEGIN IMMEDIATE');
  try{
   const p=canonical(demoV1);db.prepare('INSERT INTO versions VALUES(?,?,?,?)').run(1,JSON.stringify(p),digest(p),stamp());
   db.prepare('INSERT INTO state VALUES(1,1)').run();
   for(const i of p.items)db.prepare('INSERT INTO projection VALUES(?,?)').run(i.sku,i.quantity);
   log(db,1,'received','Versión inicial recibida.');log(db,1,'applied','Versión inicial aplicada a la proyección demo.');
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return db;
}
function log(db,v,action,detail){db.prepare('INSERT INTO audit(version,action,detail,occurred_at) VALUES(?,?,?,?)').run(v,action,detail,stamp());}
const current=db=>db.prepare('SELECT applied_version FROM state WHERE id=1').get().applied_version;
const latestVersion=db=>db.prepare('SELECT MAX(version) AS v FROM versions').get().v;
export function state(db){
 const applied=current(db),latest=latestVersion(db);
 const latestPayload=JSON.parse(db.prepare('SELECT payload FROM versions WHERE version=?').get(latest).payload);
 const projection=db.prepare('SELECT * FROM projection ORDER BY sku').all();
 const expected=new Map(latestPayload.items.map(i=>[i.sku,i.quantity])),actual=new Map(projection.map(i=>[i.sku,i.quantity]));
 const sku=[...new Set([...expected.keys(),...actual.keys()])].sort();
 return {reference:'REC-DEMO-001',applied_version:applied,latest_version:latest,pending:latest>applied,
  comparison:sku.map(s=>({sku:s,expected:expected.get(s)??null,applied:actual.get(s)??null,difference:(expected.get(s)??0)-(actual.get(s)??0)})),
  versions:db.prepare('SELECT version,hash,received_at FROM versions ORDER BY version DESC').all().map(v=>({...v,status:v.version===applied?'applied':v.version===latest&&v.version>applied?'pending':'historical'})),
  audit:db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 100').all()};
}
export function receive(db,input){
 const p=canonical(input);const hash=digest(p);let outcome,status,message;
 db.exec('BEGIN IMMEDIATE');
 try{
  const existing=db.prepare('SELECT hash FROM versions WHERE version=?').get(p.version);
  if(existing){if(existing.hash===hash){outcome='duplicate';status=200;message='Reenvío idéntico: contenido preservado sin duplicar.';}
   else{outcome='conflict';status=409;message='Conflicto: esa versión ya existe con otra carga.';}}
  else{
   db.prepare('INSERT INTO versions VALUES(?,?,?,?)').run(p.version,JSON.stringify(p),hash,stamp());
   const historical=p.version<latestVersion(db);
   outcome=historical?'stale':'received';status=201;message=historical?'Versión tardía archivada; no modifica el estado aplicado.':'Versión recibida; aplicación pendiente.';
  }
  log(db,p.version,outcome,message);db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
 return {outcome,status,message,state:state(db)};
}
export function apply(db,v){
 if(!Number.isSafeInteger(v)||v<1)throw new DomainError('Versión inválida.');
 let outcome,status,message;
 db.exec('BEGIN IMMEDIATE');
 try{
  const currentVersion=current(db),latest=latestVersion(db);
  if(v===currentVersion){outcome='apply_duplicate';status=200;message='La versión ya está aplicada. No se repite la operación.';}
  else if(v<currentVersion||v<latest){outcome='apply_stale';status=409;message='Versión antigua: se protege la aplicación más reciente.';}
  else if(v!==latest){outcome='apply_missing';status=404;message='La versión no existe.';}
  else{
   const p=JSON.parse(db.prepare('SELECT payload FROM versions WHERE version=?').get(v).payload);
   db.exec('DELETE FROM projection');
   for(const i of p.items)db.prepare('INSERT INTO projection VALUES(?,?)').run(i.sku,i.quantity);
   db.prepare('UPDATE state SET applied_version=? WHERE id=1').run(v);
   outcome='applied';status=200;message='Versión aplicada una sola vez, mediante reemplazo de proyección.';
  }
  log(db,v,outcome,message);db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
 return {outcome,status,message,state:state(db)};
}
