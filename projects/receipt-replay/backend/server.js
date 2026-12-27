import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {openStore,state,receive,apply,DomainError} from './store.js';
const files={'/':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8']};
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new DomainError('Se requiere JSON.',415);
 let parts=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>30000)throw new DomainError('Solicitud demasiado grande.',413);parts.push(chunk);}
 try{const b=JSON.parse(Buffer.concat(parts));if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b;}catch{throw new DomainError('Objeto JSON inválido.');}
}
export function makeServer(db){
 return createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
 try {
  const {pathname:path}=new URL(req.url,'http://localhost');
  if(req.method==='GET'&&path==='/api/health')return json(res,200,{status:'ok'});
  if(req.method==='GET'&&path==='/api/state')return json(res,200,state(db));
  if(req.method==='POST'&&(path==='/api/receive'||path==='/api/apply')){
    const input=await body(req);const result=path==='/api/receive'?receive(db,input):apply(db,input.version);
    return json(res,result.status,result);
  }
  if(req.method==='GET'&&files[path]){const [name,mime]=files[path];const bytes=await readFile(new URL('../frontend/'+name,import.meta.url));res.writeHead(200,{'Content-Type':mime});return res.end(bytes);}
  return json(res,404,{error:'Ruta no encontrada.'});
 }catch(e){if(e instanceof DomainError)return json(res,e.status,{error:e.message});console.error(e);return json(res,500,{error:'Error inesperado.'});}
 });
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const db=openStore(process.env.RECEIPT_DB||'receipt.sqlite');const server=makeServer(db);
 server.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('Receipt Relay: http://127.0.0.1:'+server.address().port));
 const stop=()=>server.close(()=>{db.close();process.exit(0);});process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
