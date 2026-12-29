import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync} from 'node:fs';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const MAX_AGE=60*60*1000;
const normalize=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toLowerCase().replace(/\s+/g,' ');
export function createApp(dbfile=resolve(root,'data/stock.sqlite'), clock=()=>Date.now()){
 if(dbfile!==':memory:')mkdirSync(dirname(dbfile),{recursive:true});
 const db=new DatabaseSync(dbfile);
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS branches(id TEXT PRIMARY KEY,name TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS variants(sku TEXT PRIMARY KEY, name TEXT NOT NULL, label TEXT NOT NULL, alias TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS stock(sku TEXT REFERENCES variants(sku),branch TEXT REFERENCES branches(id),quantity INTEGER CHECK(quantity>=0),updated INTEGER NOT NULL,PRIMARY KEY(sku,branch));
 CREATE TABLE IF NOT EXISTS queries(id INTEGER PRIMARY KEY,created INTEGER NOT NULL,term TEXT NOT NULL,branch TEXT NOT NULL,status TEXT NOT NULL,reason TEXT NOT NULL,result TEXT NOT NULL);`);
 if(!db.prepare('SELECT 1 FROM branches LIMIT 1').get()){
  db.exec('BEGIN');
  try{
   for(const row of [['centro','Centro'],['norte','Norte'],['sur','Sur']])db.prepare('INSERT INTO branches VALUES (?,?)').run(...row);
   for(const row of [['BT-500','Botella térmica','500 ml','botella'],['BT-750','Botella térmica','750 ml','botella'],['MC-OL','Mochila urbana','Oliva','mochila'],['MC-AR','Mochila urbana','Arena','mochila'],['TA-CR','Taza cerámica','Crema','taza']])db.prepare('INSERT INTO variants VALUES (?,?,?,?)').run(...row);
   const rows=[['BT-500','centro',12,5],['BT-500','norte',0,15],['BT-500','sur',7,120],['BT-750','centro',3,8],['BT-750','norte',9,4],['MC-OL','centro',5,10],['MC-OL','norte',2,7],['MC-OL','sur',0,10],['MC-AR','centro',0,10],['MC-AR','sur',11,25],['TA-CR','centro',4,10],['TA-CR','norte',6,3],['TA-CR','sur',2,15]];
   for(const [sku,b,q,minutes] of rows)db.prepare('INSERT INTO stock VALUES (?,?,?,?)').run(sku,b,q,clock()-minutes*60000);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 const branches=()=>db.prepare('SELECT * FROM branches ORDER BY id').all();
 const variants=()=>db.prepare('SELECT * FROM variants ORDER BY sku').all();
 const history=()=>db.prepare('SELECT * FROM queries ORDER BY id DESC LIMIT 100').all().map(q=>({...q,result:JSON.parse(q.result)}));
 function lookup(term,branch){
  const norm=normalize(term), list=variants(), sku=list.find(v=>normalize(v.sku)===norm);
  const matches=sku?[sku]:list.filter(v=>[v.alias,v.name,v.name+' '+v.label].some(x=>normalize(x)===norm));
  const created=clock(), selected=branches().find(b=>b.id===branch);
  let status,reason,result;
  if(matches.length!==1){status=matches.length?'ambiguo':'desconocido';reason=matches.length?'El alias identifica varias variantes; confirma el SKU.':'No encontramos una variante con ese SKU o alias.';result={matches};}
  else {
   const v=matches[0], s=db.prepare('SELECT * FROM stock WHERE sku=? AND branch=?').get(v.sku,branch);
   if(!s){status='desconocido';reason='No hay un registro de stock para esta variante en esta sucursal.';}
   else if(created-s.updated>MAX_AGE||created<s.updated){status='desactualizado';reason='El registro no es vigente; se necesita validación humana.';}
   else if(s.quantity===0){status='sin_stock';reason='El último registro vigente indica cero unidades.';}
   else {status='disponible';reason='El último registro vigente indica unidades disponibles; no confirma retiro.';}
   result={variant:v,branch:selected,quantity:status==='disponible'||status==='sin_stock'?s.quantity:null,updated:s?.updated??null};
  }
  const id=Number(db.prepare('INSERT INTO queries(created,term,branch,status,reason,result) VALUES (?,?,?,?,?,?)').run(created,term,branch,status,reason,JSON.stringify(result)).lastInsertRowid);
  return {id,created,term,branch,status,reason,result};
 }
 const json=(res,code,data)=>{res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data))};
 const error=(status,message)=>Object.assign(new Error(message),{status});
 async function body(req){let b='';for await(const c of req){b+=c;if(Buffer.byteLength(b)>4096)throw error(413,'Solicitud demasiado grande.')}try{return JSON.parse(b)}catch{throw error(400,'JSON inválido.')}}
 const server=createServer(async(req,res)=>{try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(req.method==='GET'&&path==='/api/catalog')return json(res,200,{branches:branches(),variants:variants(),stock:db.prepare('SELECT * FROM stock ORDER BY sku,branch').all(),maxAge:MAX_AGE,now:clock()});
  if(req.method==='GET'&&path==='/api/history')return json(res,200,history());
  if(req.method==='POST'&&path==='/api/lookup'){
   const d=await body(req);
   if(typeof d?.term!=='string'||!d.term.trim()||d.term.length>100||!branches().some(b=>b.id===d.branch))throw error(400,'Indica un SKU o alias y una sucursal válida.');
   return json(res,201,lookup(d.term.trim(),d.branch))
  }
  if(path.startsWith('/api/'))throw error(404,'Ruta no encontrada.');
  if(req.method!=='GET')throw error(405,'Método no permitido.');
  const file=resolve(root,'dist',path==='/'?'index.html':decodeURIComponent(path.slice(1)));
  if(!file.startsWith(resolve(root,'dist')+'/'))throw error(404,'Ruta no válida.');
  const bytes=readFileSync(file);res.writeHead(200,{'content-type':{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'}[extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch(e){if(!res.headersSent)json(res,e.status||(e.code==='ENOENT'?404:500),{error:e.status?e.message:'No se pudo completar la solicitud.'});else res.end();}});
 return {server,db};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const {server}=createApp(process.env.DB_PATH||undefined);server.listen(Number(process.env.PORT||8080),'127.0.0.1',()=>console.log('Stock Cerca listo'));}
