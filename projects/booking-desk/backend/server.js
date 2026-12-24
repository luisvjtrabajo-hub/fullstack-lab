import http from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, BookingError } from './store.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../frontend');
const assets = {'/':'index.html','/styles.css':'styles.css','/app.js':'app.js'};
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
async function body(req){
  let raw='';
  for await(const chunk of req) { raw+=chunk; if(raw.length>8192) throw new BookingError(413,'Solicitud demasiado grande.'); }
  try{return JSON.parse(raw)}catch{throw new BookingError(400,'JSON inválido.')}
}
export function createServer(store){
  return http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost');const p=url.pathname;const m=req.method;
      res.setHeader('X-Content-Type-Options','nosniff');
      res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
      if(m==='GET'&&Object.hasOwn(assets,p)){
        const file=assets[p];res.writeHead(200,{'Content-Type':types[file.slice(file.lastIndexOf('.'))]});res.end(readFileSync(resolve(ROOT,file)));return;
      }
      if(m==='GET'&&p==='/api/services') return json(res,200,{services:store.services(),today:store.today()});
      if(m==='GET'&&p==='/api/availability') return json(res,200,{slots:store.slots(url.searchParams.get('date'))});
      if(m==='GET'&&p==='/api/bookings') return json(res,200,{bookings:store.bookings()});
      if(m==='POST'&&p==='/api/bookings') return json(res,201,{booking:store.book(await body(req))});
      const match=p.match(/^\/api\/bookings\/([\w-]+)\/cancel$/);
      if(m==='POST'&&match) return json(res,200,{booking:store.cancel(match[1])});
      json(res,404,{error:'Ruta no encontrada.'});
    } catch(e){
      if(e instanceof BookingError) return json(res,e.status,{error:e.message});
      console.error(e);json(res,500,{error:'Error interno. Intenta nuevamente.'});
    }
  });
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const path=process.env.DB_PATH||resolve('data/booking.sqlite');
  if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});
  const store=createStore(path);
  const server=createServer(store);
  server.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('Booking Desk: http://127.0.0.1:'+server.address().port));
  process.on('SIGINT',()=>{server.close(()=>{store.close();process.exit(0)})});
}
