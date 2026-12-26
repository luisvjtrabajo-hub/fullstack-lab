import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openStore,HttpError} from './store.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../frontend');
const assets={'/':['index.html','text/html'],'/styles.css':['styles.css','text/css'],'/app.js':['app.js','text/javascript']};
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
async function body(req){let buf='';for await(const c of req){buf+=c;if(Buffer.byteLength(buf)>8192)throw new HttpError(413,'Solicitud demasiado grande.')}try{return JSON.parse(buf)}catch{throw new HttpError(400,'JSON inválido.')}}
export function createServer(s){return http.createServer(async(req,res)=>{
 try{
  const p=new URL(req.url,'http://localhost').pathname,m=req.method;res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  if(m==='GET'&&Object.hasOwn(assets,p)){const [filename,mime]=assets[p];res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});return res.end(readFileSync(resolve(root,filename)))}
  if(m==='GET'&&p==='/api/conversations')return json(res,200,{conversations:s.list(),agents:s.agents});
  if(m==='POST'&&p==='/api/conversations')return json(res,201,s.create((await body(req))?.customer));
  if(m==='GET'&&p==='/api/faqs')return json(res,200,{faqs:s.faqs()});
  if(m==='POST'&&p==='/api/faqs')return json(res,201,{faq:s.addFAQ(await body(req))});
  const faq=p.match(/^\/api\/faqs\/([\w-]+)$/);if(faq&&m==='PATCH')return json(res,200,{faq:s.addFAQ(await body(req),faq[1])});
  const c=p.match(/^\/api\/conversations\/([\w-]+)(?:\/(receive|claim|reply|close))?$/);
  if(c){const [,id,action]=c;if(m==='GET'&&!action)return json(res,200,s.details(id));if(m==='POST'&&action){const input=await body(req);switch(action){case 'receive':return json(res,200,s.receive(id,input?.message));case 'claim':return json(res,200,s.claim(id,input?.agent));case 'reply':return json(res,200,s.agentAction(id,input?.agent,input?.message));case 'close':return json(res,200,s.agentAction(id,input?.agent,null,true))}}}
  json(res,404,{error:'Ruta no encontrada.'});
 }catch(e){if(e instanceof HttpError)return json(res,e.status,{error:e.message});console.error(e);json(res,500,{error:'Error interno.'})}
})}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const path=process.env.DB_PATH??resolve('data/support.sqlite');if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});const store=openStore(path),server=createServer(store);server.listen(Number(process.env.PORT??3000),'127.0.0.1',()=>console.log('Support Inbox: http://127.0.0.1:'+server.address().port));process.on('SIGINT',()=>server.close(()=>{store.close();process.exit(0)}));
}
