import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openStore,HttpError,calculate} from './store.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../frontend');
const assets={'/':['index.html','text/html'],'/styles.css':['styles.css','text/css'],'/app.js':['app.js','text/javascript']};
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
async function body(req){let buf='';for await(const c of req){buf+=c;if(Buffer.byteLength(buf)>16384)throw new HttpError(413,'Solicitud demasiado grande.')}try{return JSON.parse(buf)}catch{throw new HttpError(400,'JSON inválido.')}}
export function createServer(s){return http.createServer(async(req,res)=>{
 try{const p=new URL(req.url,'http://localhost').pathname,m=req.method;res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
 if(m==='GET'&&Object.hasOwn(assets,p)){const [name,mime]=assets[p];res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});return res.end(readFileSync(resolve(root,name)))}
 if(p==='/api/catalog'){if(m==='GET')return json(res,200,{catalog:s.catalog()});if(m==='POST')return json(res,201,{item:s.addCatalog(await body(req))})}
 if(p==='/api/preview'&&m==='POST'){const b=await body(req);return json(res,200,{totals:calculate(b?.items,b?.discount_bps)})}
 if(p==='/api/quotes'){if(m==='GET')return json(res,200,{quotes:s.list()});if(m==='POST')return json(res,201,s.create(await body(req)))}
 const match=p.match(/^\/api\/quotes\/([\w-]+)(?:\/(issue|decision|copy))?$/);
 if(match){const [,id,action]=match;if(!action&&m==='GET')return json(res,200,s.detail(id));if(!action&&m==='PUT')return json(res,200,s.update(id,await body(req)));if(m==='POST'){if(action==='issue')return json(res,200,s.issue(id));const b=await body(req);if(action==='decision')return json(res,200,s.decide(id,b?.status));if(action==='copy')return json(res,201,s.copy(id,b?.mode))}}
 json(res,404,{error:'Ruta no encontrada.'});
 }catch(e){if(e instanceof HttpError)return json(res,e.status,{error:e.message});console.error(e);json(res,500,{error:'Error interno.'})}
})}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const path=process.env.DB_PATH??resolve('data/quotes.sqlite');if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});const s=openStore(path),server=createServer(s);server.listen(Number(process.env.PORT??3000),'127.0.0.1',()=>console.log('Cotizador: http://127.0.0.1:'+server.address().port));process.on('SIGINT',()=>server.close(()=>{s.close();process.exit(0)}));
}
