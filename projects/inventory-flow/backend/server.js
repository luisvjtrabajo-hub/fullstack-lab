import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { openInventory,seed,createProduct,listProducts,listMovements,registerMovement,InventoryError } from './db.js';
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/styles.css':['styles.css','text/css; charset=utf-8']};
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new InventoryError('Se requiere JSON.',415);
  let chunks=[],n=0;
  for await(const chunk of req){n+=chunk.length;if(n>16384)throw new InventoryError('Solicitud demasiado grande.',413);chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString());}catch{throw new InventoryError('JSON inválido.');}
}
export function createInventoryServer(db){
 return createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'");
  try{
    if(req.method==='GET'&&path==='/api/health')return json(res,200,{status:'ok'});
    if(req.method==='GET'&&path==='/api/products')return json(res,200,listProducts(db));
    if(req.method==='GET'&&path==='/api/movements')return json(res,200,listMovements(db));
    if(req.method==='POST'&&path==='/api/products')return json(res,201,createProduct(db,await body(req)));
    if(req.method==='POST'&&path==='/api/movements')return json(res,201,registerMovement(db,await body(req)));
    if(req.method==='GET'&&staticFiles[path]){const [name,type]=staticFiles[path];res.writeHead(200,{'Content-Type':type});return res.end(await readFile(new URL('../frontend/'+name,import.meta.url)));}
    return json(res,404,{error:'Ruta no encontrada.'});
  }catch(e){if(e instanceof InventoryError)return json(res,e.status,{error:e.message});console.error(e);return json(res,500,{error:'Error inesperado.'});}
 });
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const db=openInventory(process.env.INVENTORY_DB||'inventory.sqlite');
 seed(db);const port=Number(process.env.PORT||3000);
 const server=createInventoryServer(db);server.listen(port,'127.0.0.1',()=>console.log('Inventory Flow: http://127.0.0.1:'+port));
 const stop=()=>server.close(()=>{db.close();process.exit(0);});
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
