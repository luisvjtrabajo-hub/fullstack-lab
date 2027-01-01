import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dbpath=process.env.DB_PATH||resolve(root,'data/ordenes.sqlite');
if(dbpath!==':memory:')mkdirSync(dirname(dbpath),{recursive:true});
const db=new DatabaseSync(dbpath);
db.exec(`PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS orden(id INTEGER PRIMARY KEY, asunto TEXT NOT NULL, sitio TEXT NOT NULL, prioridad TEXT NOT NULL CHECK(prioridad IN('Alta','Media','Baja')), tecnico TEXT, estado TEXT NOT NULL CHECK(estado IN('Pendiente','Asignada','En curso','Resuelta')), solucion TEXT, version INTEGER NOT NULL DEFAULT 1); CREATE TABLE IF NOT EXISTS historial(id INTEGER PRIMARY KEY, orden_id INTEGER NOT NULL REFERENCES orden(id), evento TEXT NOT NULL, detalle TEXT NOT NULL, fecha TEXT NOT NULL DEFAULT (datetime('now'))); CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY);`);
function transaction(fn){db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}
const log=(id,evento,detalle)=>db.prepare('INSERT INTO historial(orden_id,evento,detalle) VALUES(?,?,?)').run(id,evento,detalle);
transaction(()=>{if(db.prepare('SELECT id FROM config WHERE id=1').get())return;for(const [asunto,sitio,prioridad,tecnico,estado,solucion] of [['Revisión de lector de códigos','Centro logístico Norte','Alta','Técnico A','En curso',null],['Ajuste de puerta de acceso','Edificio Central','Media',null,'Pendiente',null],['Inspección de impresora térmica','Sucursal Este','Media','Técnico B','Asignada',null],['Calibración de balanza','Sucursal Sur','Baja','Técnico A','Resuelta','Calibración y prueba de control completadas.']]){const id=Number(db.prepare('INSERT INTO orden(asunto,sitio,prioridad,tecnico,estado,solucion) VALUES(?,?,?,?,?,?)').run(asunto,sitio,prioridad,tecnico,estado,solucion).lastInsertRowid);log(id,'Registro inicial','Orden de demostración');}db.prepare('INSERT INTO config VALUES(1)').run()});
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const str=(v,n,min,max)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)fail(400,n+' no válido');return v.trim()};
async function body(req){if(!String(req.headers['content-type']).startsWith('application/json'))fail(415,'Se requiere JSON');let parts=[],length=0;for await(const c of req){length+=c.length;if(length>16384)fail(413,'Solicitud demasiado grande');parts.push(c)}let value;try{value=JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{fail(400,'JSON inválido')}if(!value||Array.isArray(value)||typeof value!=='object')fail(400,'Objeto esperado');return value}
const get=id=>db.prepare('SELECT * FROM orden WHERE id=?').get(id);
function transition(id,b){return transaction(()=>{const o=get(id);if(!o)fail(404,'Orden no encontrada');if(!Number.isInteger(b.version)||b.version!==o.version)fail(409,'La orden cambió; actualiza la lista');let estado,tecnico=o.tecnico,solucion=o.solucion,detalle;
if(b.accion==='asignar'&&o.estado==='Pendiente'){tecnico=str(b.tecnico,'Técnico',2,50);estado='Asignada';detalle='Responsable: '+tecnico}
else if(b.accion==='iniciar'&&o.estado==='Asignada'){estado='En curso';detalle='Trabajo iniciado'}
else if(b.accion==='resolver'&&o.estado==='En curso'){solucion=str(b.solucion,'Solución',8,240);estado='Resuelta';detalle=solucion}
else if(b.accion==='reabrir'&&o.estado==='Resuelta'){detalle=str(b.motivo,'Motivo',8,240);estado='En curso';solucion=null}
else fail(409,'Transición no permitida');db.prepare('UPDATE orden SET estado=?,tecnico=?,solucion=?,version=version+1 WHERE id=?').run(estado,tecnico,solucion,id);log(id,estado,detalle);return get(id)})}
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
const assets={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
const server=createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),p=url.pathname,m=req.method;
if(m==='GET'&&assets[p]){const f=assets[p];res.writeHead(200,{'Content-Type':f.endsWith('html')?'text/html; charset=utf-8':f.endsWith('css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});return res.end(readFileSync(resolve(root,'frontend',f)))}
if(m==='GET'&&p==='/api/ordenes')return json(res,200,db.prepare('SELECT * FROM orden ORDER BY id DESC').all());
if(m==='POST'&&p==='/api/ordenes'){const b=await body(req),asunto=str(b.asunto,'Asunto',4,100),sitio=str(b.sitio,'Sitio',2,80);if(!['Alta','Media','Baja'].includes(b.prioridad))fail(400,'Prioridad inválida');const o=transaction(()=>{const id=Number(db.prepare("INSERT INTO orden(asunto,sitio,prioridad,estado) VALUES(?,?,?,'Pendiente')").run(asunto,sitio,b.prioridad).lastInsertRowid);log(id,'Pendiente','Orden registrada');return get(id)});return json(res,201,o)}
const match=p.match(/^\/api\/ordenes\/(\d+)\/(historial|transicion)$/);if(match){const id=Number(match[1]);if(!Number.isSafeInteger(id))fail(404,'Orden no encontrada');if(m==='GET'&&match[2]==='historial'){if(!get(id))fail(404,'Orden no encontrada');return json(res,200,db.prepare('SELECT * FROM historial WHERE orden_id=? ORDER BY id').all(id))}if(m==='POST'&&match[2]==='transicion')return json(res,200,transition(id,await body(req)))}fail(404,'Ruta no encontrada');
}catch(e){if(!e.status)console.error(e);if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Error interno'});else res.end()}});
server.listen(Number(process.env.PORT||8080),'127.0.0.1',()=>console.log('Ordenes en '+server.address().port));for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>{db.close();process.exit(0)}));
