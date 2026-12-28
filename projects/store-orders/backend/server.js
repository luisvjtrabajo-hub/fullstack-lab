import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync} from 'node:fs';
import {dirname,resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export function createApp(dbfile=resolve(root,'data/store.sqlite')){
  if(dbfile!==':memory:')mkdirSync(dirname(dbfile),{recursive:true});
  const db=new DatabaseSync(dbfile);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,icon TEXT NOT NULL,color TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS variants(id INTEGER PRIMARY KEY,product_id INT NOT NULL REFERENCES products(id),label TEXT NOT NULL,price INT NOT NULL CHECK(price>0),stock INT NOT NULL CHECK(stock>=0));
    CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,created TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('reservado','cancelado')),total INT NOT NULL);
    CREATE TABLE IF NOT EXISTS lines(order_id INT REFERENCES orders(id),variant_id INT REFERENCES variants(id),name TEXT,label TEXT,qty INT CHECK(qty>0),price INT,PRIMARY KEY(order_id,variant_id));
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,order_id INT REFERENCES orders(id),event TEXT NOT NULL,created TEXT NOT NULL);`);
  if(!db.prepare('SELECT 1 FROM products LIMIT 1').get()){
    db.exec('BEGIN IMMEDIATE');
    try{
    const products=[[1,'Mochila urbana','Accesorios','🎒','#dce8db'],[2,'Botella térmica','Hogar','🧴','#f7e3c6'],[3,'Libreta artesanal','Papelería','📒','#eaddf1'],[4,'Taza cerámica','Hogar','☕','#f2dcce'],[5,'Bolso de lona','Accesorios','👜','#dce8f1'],[6,'Estuche minimalista','Papelería','✏️','#e5e6cf']];
    const variants=[[1,1,'Verde oliva',7990,6],[2,1,'Arena',7990,3],[3,2,'500 ml',3990,12],[4,2,'750 ml',4990,4],[5,3,'A5 terracota',2390,8],[6,3,'A5 lavanda',2390,0],[7,4,'Blanco crema',2990,5],[8,4,'Azul marino',2990,3],[9,5,'Natural',4590,8],[10,5,'Negro',4590,4],[11,6,'Mostaza',1890,7],[12,6,'Grafito',1890,2]];
    for(const p of products)db.prepare('INSERT INTO products VALUES(?,?,?,?,?)').run(...p);
    for(const v of variants)db.prepare('INSERT INTO variants VALUES(?,?,?,?,?)').run(...v);
    db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e}
  }
  const now=()=>new Date().toISOString();
  const err=(message,status=400)=>Object.assign(new Error(message),{status});
  const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const x=fn();db.exec('COMMIT');return x}catch(e){db.exec('ROLLBACK');throw e}};
  const orders=()=>db.prepare('SELECT * FROM orders ORDER BY id DESC').all().map(o=>({...o,lines:db.prepare('SELECT * FROM lines WHERE order_id=?').all(o.id),audit:db.prepare('SELECT * FROM audit WHERE order_id=? ORDER BY id').all(o.id)}));
  const json=(res,status,obj)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(obj))};
  async function body(req){let s='';for await(const chunk of req){s+=chunk;if(s.length>20000)throw err('Solicitud demasiado grande',413)}try{return JSON.parse(s)}catch{throw err('JSON no válido')}}
  const server=createServer(async(req,res)=>{
    try{
      const path=new URL(req.url,'http://localhost').pathname;
      if(req.method==='GET'&&path==='/api/catalog')return json(res,200,db.prepare('SELECT * FROM products ORDER BY id').all().map(p=>({...p,variants:db.prepare('SELECT * FROM variants WHERE product_id=? ORDER BY id').all(p.id)})));
      if(req.method==='GET'&&path==='/api/orders')return json(res,200,orders());
      if(req.method==='POST'&&path==='/api/orders'){
        const data=await body(req);if(!Array.isArray(data?.lines)||data.lines.length<1||data.lines.length>50)throw err('Agrega entre 1 y 50 variantes al pedido');
        const id=tx(()=>{let total=0;const seen=new Set(),lines=[];for(const item of data.lines){
          if(!Number.isSafeInteger(item?.variantId)||!Number.isSafeInteger(item?.qty)||item.qty<1||item.qty>99||seen.has(item.variantId))throw err('Cantidad o variante no válida; no repitas variantes');
          seen.add(item.variantId);const v=db.prepare('SELECT v.*,p.name FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=?').get(item.variantId);
          if(!v)throw err('Variante inexistente',404);
          if(!db.prepare('UPDATE variants SET stock=stock-? WHERE id=? AND stock>=?').run(item.qty,v.id,item.qty).changes)throw err('Stock insuficiente: '+v.name+' / '+v.label,409);
          total+=v.price*item.qty;lines.push({...v,qty:item.qty});
        }
        const id=Number(db.prepare("INSERT INTO orders(created,status,total) VALUES(?,'reservado',?)").run(now(),total).lastInsertRowid);
        for(const l of lines)db.prepare('INSERT INTO lines VALUES(?,?,?,?,?,?)').run(id,l.id,l.name,l.label,l.qty,l.price);
        db.prepare('INSERT INTO audit(order_id,event,created) VALUES(?,?,?)').run(id,'Pedido creado; stock reservado',now());return id});
        return json(res,201,orders().find(x=>x.id===id));
      }
      const match=path.match(/^\/api\/orders\/(\d+)\/cancel$/);
      if(req.method==='POST'&&match){const id=Number(match[1]);tx(()=>{const o=db.prepare('SELECT * FROM orders WHERE id=?').get(id);if(!o)throw err('Pedido no encontrado',404);if(o.status==='cancelado')return;
        db.prepare("UPDATE orders SET status='cancelado' WHERE id=?").run(id);for(const l of db.prepare('SELECT * FROM lines WHERE order_id=?').all(id))db.prepare('UPDATE variants SET stock=stock+? WHERE id=?').run(l.qty,l.variant_id);
        db.prepare('INSERT INTO audit(order_id,event,created) VALUES(?,?,?)').run(id,'Cancelación; stock liberado',now())});return json(res,200,orders().find(x=>x.id===id));}
      if(path.startsWith('/api/'))return json(res,404,{error:'Ruta no encontrada'});
      if(req.method!=='GET')return json(res,405,{error:'Método no permitido'});
      const relative=path==='/'?'index.html':decodeURIComponent(path.slice(1));const file=resolve(root,'dist',relative);
      if(!file.startsWith(resolve(root,'dist')+'/'))throw err('Ruta no válida',404);
      const content=readFileSync(file);res.writeHead(200,{'content-type':({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'}[extname(file)]||'application/octet-stream')});res.end(content);
    }catch(e){if(!e.status&&e.code!=='ENOENT')console.error(e);json(res,e.status||(e.code==='ENOENT'?404:500),{error:e.status?e.message:e.code==='ENOENT'?'Archivo no encontrado. Ejecuta npm run build.':'Error interno'})}
  });return {server,db};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const {server}=createApp(process.env.DB_PATH||undefined);server.listen(Number(process.env.PORT||8080),'127.0.0.1',()=>console.log('Mercado Nativo listo'))}
