import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const string=(v,max,label)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw new HttpError(400,label+' debe tener de 1 a '+max+' caracteres.');return v.trim()};
const integer=(v,min,max,label)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw new HttpError(400,label+' inválido.');return v};
export function calculate(items,bps){
 if(!Array.isArray(items)||items.length<1||items.length>50)throw new HttpError(400,'Añade entre 1 y 50 ítems.');
 integer(bps,0,10000,'Descuento');
 let subtotal=0;
 for(const item of items){subtotal+=integer(item.quantity,1,100,'Cantidad')*integer(item.unit_cents,0,100000000,'Precio')}
 const discount=Number((BigInt(subtotal)*BigInt(bps)+5000n)/10000n);
 return {subtotal_cents:subtotal,discount_cents:discount,total_cents:subtotal-discount,discount_bps:bps}
}
export function openStore(path,{seed=true,clock=()=>new Date().toISOString()}={}){
 const db=new DatabaseSync(path);
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS catalog(id TEXT PRIMARY KEY,name TEXT NOT NULL,unit_cents INTEGER NOT NULL CHECK(unit_cents>=0));
 CREATE TABLE IF NOT EXISTS quotes(id TEXT PRIMARY KEY,title TEXT NOT NULL,customer TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('draft','issued','approved','rejected')),parent_id TEXT REFERENCES quotes(id),revision INTEGER NOT NULL,
 subtotal_cents INTEGER NOT NULL,discount_bps INTEGER NOT NULL,discount_cents INTEGER NOT NULL,total_cents INTEGER NOT NULL,created TEXT NOT NULL,issued TEXT);
 CREATE TABLE IF NOT EXISTS quote_items(id INTEGER PRIMARY KEY,quote_id TEXT NOT NULL REFERENCES quotes(id),catalog_id TEXT NOT NULL REFERENCES catalog(id),name TEXT NOT NULL,quantity INTEGER NOT NULL,unit_cents INTEGER NOT NULL);
 `);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
 const get=db.prepare('SELECT * FROM quotes WHERE id=?');
 const cat=db.prepare('SELECT * FROM catalog WHERE id=?');
 function detail(id){const quote=get.get(id);if(!quote)throw new HttpError(404,'Propuesta no encontrada.');return {quote,items:db.prepare('SELECT catalog_id,name,quantity,unit_cents FROM quote_items WHERE quote_id=? ORDER BY id').all(id)}}
 function addCatalog(input){const name=string(input?.name,100,'Servicio'),unit_cents=integer(input?.unit_cents,0,100000000,'Precio'),id=randomUUID();db.prepare('INSERT INTO catalog VALUES(?,?,?)').run(id,name,unit_cents);return cat.get(id)}
 function snapshot(input){const title=string(input?.title,100,'Título'),customer=string(input?.customer,100,'Cliente ficticio');
  const totals=calculate(input?.items,input?.discount_bps);
  const items=input.items.map(i=>{const c=typeof i.catalog_id==='string'&&cat.get(i.catalog_id);if(!c)throw new HttpError(400,'Servicio no reconocido.');return {catalog_id:c.id,name:c.name,quantity:i.quantity,unit_cents:i.unit_cents}});
  return {title,customer,items,totals}
 }
 function insertItems(id,items){const stmt=db.prepare('INSERT INTO quote_items(quote_id,catalog_id,name,quantity,unit_cents) VALUES(?,?,?,?,?)');for(const i of items)stmt.run(id,i.catalog_id,i.name,i.quantity,i.unit_cents)}
 function createSnapshot(s,parent_id=null,revision=1){const id=randomUUID(),t=s.totals;
  db.prepare(`INSERT INTO quotes(id,title,customer,status,parent_id,revision,subtotal_cents,discount_bps,discount_cents,total_cents,created,issued) VALUES(?,?,?,'draft',?,?,?,?,?,?,?,NULL)`).run(id,s.title,s.customer,parent_id,revision,t.subtotal_cents,t.discount_bps,t.discount_cents,t.total_cents,clock());
  insertItems(id,s.items);return detail(id)
 }
 function create(input){const s=snapshot(input);return tx(()=>createSnapshot(s))}
 function update(id,input){const s=snapshot(input);return tx(()=>{const {quote}=detail(id);if(quote.status!=='draft')throw new HttpError(409,'La propuesta emitida está congelada; crea una revisión.');
 const t=s.totals;db.prepare('UPDATE quotes SET title=?,customer=?,subtotal_cents=?,discount_bps=?,discount_cents=?,total_cents=? WHERE id=?').run(s.title,s.customer,t.subtotal_cents,t.discount_bps,t.discount_cents,t.total_cents,id);
 db.prepare('DELETE FROM quote_items WHERE quote_id=?').run(id);insertItems(id,s.items);return detail(id)})}
 function issue(id){return tx(()=>{const {quote}=detail(id);if(quote.status!=='draft')throw new HttpError(409,'Solo se emiten borradores.');
  db.prepare("UPDATE quotes SET status='issued',issued=? WHERE id=?").run(clock(),id);return detail(id)})}
 function decide(id,status){if(!['approved','rejected'].includes(status))throw new HttpError(400,'Decisión inválida.');return tx(()=>{if(detail(id).quote.status!=='issued')throw new HttpError(409,'Solo se decide una versión emitida.');db.prepare('UPDATE quotes SET status=? WHERE id=?').run(status,id);return detail(id)})}
 function copy(id,mode){if(!['duplicate','revision'].includes(mode))throw new HttpError(400,'Modo inválido.');return tx(()=>{const d=detail(id);if(mode==='revision'&&d.quote.status==='draft')throw new HttpError(409,'Emite la propuesta antes de revisarla.');
  const q=d.quote;return createSnapshot({title:mode==='duplicate'?q.title.slice(0,92)+' (copia)':q.title,customer:q.customer,items:d.items,totals:calculate(d.items,q.discount_bps)},mode==='revision'?id:null,mode==='revision'?q.revision+1:1)})}
 if(seed&&!db.prepare('SELECT 1 FROM catalog LIMIT 1').get()){
  for(const [name,unit_cents] of [['Diseño de interfaz',65000],['Desarrollo web',160000],['Integración API',85000],['Soporte técnico (hora)',10000],['Documentación y QA',45000]])addCatalog({name,unit_cents});
 }
 if(seed&&!db.prepare('SELECT 1 FROM quotes LIMIT 1').get()){
  const c=db.prepare('SELECT * FROM catalog ORDER BY rowid').all();
  const q=create({title:'Portal digital',customer:'Proyecto Demo Nube',discount_bps:750,items:[{catalog_id:c[0].id,quantity:1,unit_cents:c[0].unit_cents},{catalog_id:c[1].id,quantity:1,unit_cents:c[1].unit_cents},{catalog_id:c[4].id,quantity:1,unit_cents:c[4].unit_cents}]});
  const r=create({title:'Integración comercial',customer:'Proyecto Demo Aurora',discount_bps:500,items:[{catalog_id:c[2].id,quantity:2,unit_cents:c[2].unit_cents}]});issue(r.quote.id);
 }
 return {close(){db.close()},catalog(){return db.prepare('SELECT * FROM catalog ORDER BY rowid').all()},addCatalog,detail,create,update,issue,decide,copy,list(){return db.prepare('SELECT * FROM quotes ORDER BY rowid DESC').all()}}
}
