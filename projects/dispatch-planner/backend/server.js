import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, mkdirSync, existsSync} from 'node:fs';
import {dirname, join, resolve, extname} from 'node:path';
const dbFile=process.env.DB_FILE || './data/ruta.sqlite';
if(dbFile!==':memory:') mkdirSync(dirname(dbFile),{recursive:true});
const db=new DatabaseSync(dbFile); db.exec(`
PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS trips(id TEXT PRIMARY KEY,vehicle TEXT NOT NULL,zone TEXT NOT NULL,kg INTEGER NOT NULL CHECK(kg>0),liters INTEGER NOT NULL CHECK(liters>0),status TEXT NOT NULL CHECK(status IN ('planificado','despachado','entregado')));
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,customer TEXT NOT NULL,zone TEXT NOT NULL,kg INTEGER NOT NULL CHECK(kg>0),liters INTEGER NOT NULL CHECK(liters>0),trip TEXT REFERENCES trips(id));
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,at TEXT NOT NULL,event TEXT NOT NULL,detail TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS seed(version INTEGER PRIMARY KEY);
`);
const insertTrip=db.prepare('INSERT INTO trips VALUES(?,?,?,?,?,?)');
const insertOrder=db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?)');
const log=(event, detail)=>db.prepare('INSERT INTO audit(at,event,detail) VALUES(?,?,?)').run(new Date().toISOString(),event,detail);
function transaction(fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(err){db.exec('ROLLBACK');throw err;}}
transaction(()=>{if(!db.prepare('SELECT version FROM seed').get()){
  insertTrip.run('R-101','Furgón Azul','Centro',1200,4000,'planificado');
  insertTrip.run('R-102','Camión Verde','Norte',2000,6000,'planificado');
  insertTrip.run('R-103','Furgón Cobre','Sur',900,3000,'despachado');
  const seeds=[
    ['P-2401','Casa Roble','Centro',350,1000,'R-101'],
    ['P-2402','Estudio Lino','Centro',220,650,null],
    ['P-2403','Bazar Sol','Norte',480,1600,'R-102'],
    ['P-2404','Tienda Olivo','Sur',300,900,'R-103'],
    ['P-2405','Papel y Flor','Norte',680,1800,null],
    ['P-2406','Mercado Luna','Centro',950,2600,null],
    ['P-2407','Taller Nube','Sur',140,400,null],
    ['P-2408','Almacén Brisa','Norte',500,3500,null]
  ];for(const row of seeds)insertOrder.run(...row);
  log('Inicio de jornada','Datos ficticios de demostración');db.prepare('INSERT INTO seed VALUES(1)').run();
}});
const error=(code,message)=>Object.assign(new Error(message),{code});
const tripById=id=>db.prepare('SELECT * FROM trips WHERE id=?').get(id);
const orderById=id=>db.prepare('SELECT * FROM orders WHERE id=?').get(id);
const used=id=>db.prepare('SELECT COALESCE(SUM(kg),0) kg, COALESCE(SUM(liters),0) liters FROM orders WHERE trip=?').get(id);
const state=()=>({trips:db.prepare('SELECT * FROM trips ORDER BY id').all().map(t=>({...t,used:used(t.id)})),orders:db.prepare('SELECT * FROM orders ORDER BY id').all(),audit:db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 30').all()});
function assign(id,tripId){return transaction(()=>{
  const order=orderById(id);if(!order)throw error(404,'Pedido no encontrado.');
  const trip=tripById(tripId);if(!trip)throw error(404,'Viaje no encontrado.');
  if(order.trip)throw error(409,'El pedido ya tiene un viaje asignado.');
  if(trip.status!=='planificado')throw error(409,'Solo se puede cargar en viajes planificados.');
  if(order.zone!==trip.zone)throw error(409,'La zona del pedido no coincide con el viaje.');
  const load=used(tripId);if(load.kg+order.kg>trip.kg||load.liters+order.liters>trip.liters)throw error(409,'Capacidad excedida: el pedido no cabe en peso o volumen.');
  db.prepare('UPDATE orders SET trip=? WHERE id=?').run(tripId,id);log('Pedido asignado',id+' → '+tripId);return state();
});}
function unassign(id){return transaction(()=>{
  const order=orderById(id);if(!order)throw error(404,'Pedido no encontrado.');
  if(!order.trip)throw error(409,'El pedido no está asignado.');
  if(tripById(order.trip).status!=='planificado')throw error(409,'No se puede retirar de un viaje en marcha o entregado.');
  db.prepare('UPDATE orders SET trip=NULL WHERE id=?').run(id);log('Pedido retirado',id+' ← '+order.trip);return state();
});}
function changeStatus(id,next){return transaction(()=>{
  const trip=tripById(id);if(!trip)throw error(404,'Viaje no encontrado.');
  if(!((trip.status==='planificado'&&next==='despachado')||(trip.status==='despachado'&&next==='entregado')))throw error(409,'Transición de estado no permitida.');
  if(used(id).kg===0)throw error(409,'No se puede despachar un viaje vacío.');
  db.prepare('UPDATE trips SET status=? WHERE id=?').run(next,id);log('Estado de viaje',id+' · '+next);return state();
});}
async function json(req){let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)throw error(413,'Solicitud demasiado grande.');}try{const v=JSON.parse(body);if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v;}catch{throw error(400,'JSON inválido.');}}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const root=resolve('dist');
http.createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/api/state'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify(state()));}
    if(path.startsWith('/api/')){
      if(req.method!=='POST')throw error(405,'Método no permitido.');
      const body=await json(req);let result;
      if(path==='/api/assign'&&typeof body.order==='string'&&typeof body.trip==='string')result=assign(body.order,body.trip);
      else if(path==='/api/unassign'&&typeof body.order==='string')result=unassign(body.order);
      else if(path==='/api/status'&&typeof body.trip==='string'&&typeof body.status==='string')result=changeStatus(body.trip,body.status);
      else throw error(400,'Operación o datos inválidos.');
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }
    if(req.method!=='GET')throw error(405,'Método no permitido.');
    const file=resolve(root,'.'+(path==='/'?'/index.html':path));
    if(!file.startsWith(root+'/')||!existsSync(file))throw error(404,'Recurso no encontrado. Ejecuta npm run build.');
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(readFileSync(file));
  }catch(err){const code=Number.isInteger(err.code)?err.code:500;res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify({error:code===500?'Error interno.':err.message}));}
}).listen(Number(process.env.PORT||8080),'127.0.0.1',()=>console.log('Ruta Lista en escucha'));
