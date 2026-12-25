import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openStore,STAGES,HttpError} from './store.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../frontend');
const assets={'/':['index.html','text/html'],'/styles.css':['styles.css','text/css'],'/app.js':['app.js','text/javascript']};
function json(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
async function body(req){
 let text='';for await(const c of req){text+=c;if(Buffer.byteLength(text)>8192)throw new HttpError(413,'Solicitud demasiado grande.')}
 try{return JSON.parse(text)}catch{throw new HttpError(400,'JSON inválido.')}
}
export function createServer(store){
 return http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost'),p=url.pathname,m=req.method;
   res.setHeader('X-Content-Type-Options','nosniff');
   res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
   if(m==='GET'&&Object.hasOwn(assets,p)){const [file,mime]=assets[p];res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});res.end(readFileSync(resolve(root,file)));return}
   if(m==='GET'&&p==='/api/stages')return json(res,200,{stages:STAGES});
   if(m==='GET'&&p==='/api/leads')return json(res,200,{leads:store.list({q:url.searchParams.get('q')??'',stage:url.searchParams.get('stage')??'all'})});
   if(m==='POST'&&p==='/api/leads')return json(res,201,{lead:store.create(await body(req))});
   const match=p.match(/^\/api\/leads\/([\w-]+)(?:\/(stage|activities))?$/);
   if(match){
    const [,id,action]=match;
    if(m==='GET'&&!action)return json(res,200,store.details(id));
    if(m==='PATCH'&&action==='stage'){const input=await body(req);return json(res,200,{lead:store.move(id,input?.stage)})}
    if(m==='POST'&&action==='activities')return json(res,201,store.record(id,await body(req)));
   }
   json(res,404,{error:'Ruta no encontrada.'});
  }catch(e){if(e instanceof HttpError)return json(res,e.status,{error:e.message});console.error(e);json(res,500,{error:'Error interno.'})}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const path=process.env.DB_PATH??resolve('data/sales.sqlite');
 if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});
 const store=openStore(path);const server=createServer(store);
 server.listen(Number(process.env.PORT??3000),'127.0.0.1',()=>console.log('Sales Pipeline: http://127.0.0.1:'+server.address().port));
 process.on('SIGINT',()=>server.close(()=>{store.close();process.exit(0)}));
}
