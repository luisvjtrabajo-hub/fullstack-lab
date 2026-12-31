import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname,extname} from 'node:path';
const file=process.env.DB_FILE||'./data/editorial.sqlite';
mkdirSync(dirname(file),{recursive:true});const db=new DatabaseSync(file);
db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS articles(id INTEGER PRIMARY KEY,slug TEXT UNIQUE NOT NULL,title TEXT NOT NULL,summary TEXT NOT NULL,body TEXT NOT NULL,published INTEGER REFERENCES revisions(id),updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS revisions(id INTEGER PRIMARY KEY,article INTEGER NOT NULL REFERENCES articles(id),title TEXT NOT NULL,summary TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS seed(id INTEGER PRIMARY KEY);
`);
const stamp=()=>new Date().toISOString();
const all=()=>db.prepare('SELECT a.*, (SELECT COUNT(*) FROM revisions r WHERE r.article=a.id) AS versions FROM articles a ORDER BY a.id').all();
const get=id=>db.prepare('SELECT * FROM articles WHERE id=?').get(id);
const revisions=id=>db.prepare('SELECT * FROM revisions WHERE article=? ORDER BY id DESC').all(id);
const publicList=()=>db.prepare('SELECT a.slug,r.title,r.summary,r.body,r.created FROM articles a JOIN revisions r ON r.id=a.published ORDER BY r.id DESC').all();
const error=(status,message)=>Object.assign(new Error(message),{status});
function tx(fn){db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value}catch(e){db.exec('ROLLBACK');throw e}}
function publish(id){const a=get(id);if(!a)throw error(404,'Artículo no encontrado');const rev=db.prepare('INSERT INTO revisions(article,title,summary,body,created) VALUES(?,?,?,?,?)').run(id,a.title,a.summary,a.body,stamp());db.prepare('UPDATE articles SET published=? WHERE id=?').run(rev.lastInsertRowid,id)}
tx(()=>{if(db.prepare('SELECT 1 FROM seed').get())return;const ins=db.prepare('INSERT INTO articles(slug,title,summary,body,updated) VALUES(?,?,?,?,?)');
ins.run('huertos-de-barrio','Pequeños huertos, grandes historias','Una mirada a los espacios verdes que crecen en nuestras ciudades.','Cultivar un huerto de barrio transforma el espacio compartido.\n\nLa comunidad encuentra formas sencillas de sembrar, aprender y compartir. Este artículo de ejemplo invita a comenzar con una maceta y dedicar tiempo a cuidar lo que crece.',stamp());publish(1);
ins.run('objetos-con-memoria','Objetos con memoria','Ideas para dar una segunda vida a objetos cotidianos.','Cada objeto guarda una historia. Reutilizar un material puede abrir un nuevo camino creativo.',stamp());publish(2);
ins.run('un-paseo-sin-prisa','Un paseo sin prisa','Una nota sobre descubrir lugares cercanos.','Un recorrido breve por calles poco conocidas permite mirar con otros ojos.',stamp());db.prepare('INSERT INTO seed VALUES(1)').run()});
function validate(v,create){if(!v||typeof v!=='object'||Array.isArray(v))throw error(400,'Datos inválidos');for(const [k,max] of [['title',100],['summary',240],['body',12000]])if(typeof v[k]!=='string'||!v[k].trim()||v[k].length>max)throw error(400,'Completa título, resumen y contenido con las longitudes permitidas');if(create&&(typeof v.slug!=='string'||v.slug.length>80||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.slug)))throw error(400,'Slug inválido: usa solo letras minúsculas, números y guiones');return v;}
async function body(req){let buf='';for await(const chunk of req){buf+=chunk;if(Buffer.byteLength(buf)>65000)throw error(413,'Solicitud demasiado grande')}try{return JSON.parse(buf)}catch{throw error(400,'JSON inválido')}}
const send=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};
const root=resolve('dist');const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
http.createServer(async(req,res)=>{try{
const path=new URL(req.url,'http://localhost').pathname;const m=path.match(/^\/api\/articles\/(\d+)(?:\/(publish|withdraw|revisions))?$/);
if(path==='/api/public'&&req.method==='GET')return send(res,200,publicList());
if(path==='/api/articles'&&req.method==='GET')return send(res,200,all());
if(path==='/api/articles'&&req.method==='POST'){const v=validate(await body(req),true);const result=tx(()=>{if(db.prepare('SELECT 1 FROM articles WHERE slug=?').get(v.slug))throw error(409,'Ese slug ya existe');return db.prepare('INSERT INTO articles(slug,title,summary,body,updated) VALUES(?,?,?,?,?)').run(v.slug,v.title.trim(),v.summary.trim(),v.body.trim(),stamp()).lastInsertRowid});return send(res,201,get(result))}
if(m){const id=Number(m[1]),action=m[2];if(!get(id))throw error(404,'Artículo no encontrado');
if(req.method==='GET'&&action==='revisions')return send(res,200,revisions(id));
if(req.method==='PUT'&&!action){const v=validate(await body(req),false);db.prepare('UPDATE articles SET title=?,summary=?,body=?,updated=? WHERE id=?').run(v.title.trim(),v.summary.trim(),v.body.trim(),stamp(),id);return send(res,200,get(id))}
if(req.method==='POST'&&action==='publish'){tx(()=>publish(id));return send(res,200,get(id))}
if(req.method==='POST'&&action==='withdraw'){db.prepare('UPDATE articles SET published=NULL WHERE id=?').run(id);return send(res,200,get(id))}
}
if(path.startsWith('/api/'))throw error(404,'Ruta no encontrada');
if(req.method!=='GET')throw error(405,'Método no permitido');
const f=resolve(root,'.'+(path==='/'||path==='/publico'?'/index.html':path));if(!f.startsWith(root+'/')||!existsSync(f)||!statSync(f).isFile())throw error(404,'Recurso no encontrado');
res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(readFileSync(f))
}catch(e){send(res,e.status||500,{error:e.status?e.message:'Error interno'})}}).listen(Number(process.env.PORT||8080),'127.0.0.1',()=>console.log('Editorial Clara lista'));
