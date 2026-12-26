import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../backend/store.js';
import {createServer} from '../backend/server.js';
test('FAQ exacta normalizada, derivación una sola vez, ownership y cierre persistente',()=>{
 const dir=mkdtempSync(join(tmpdir(),'support-'));const path=join(dir,'test.sqlite');let s=openStore(path,{seed:false});
 try{
  const faq=s.addFAQ({question:'¿Horario?',answer:'9 a 18 h'});const id=s.create('Demo').conversation.id;
  let d=s.receive(id,' HORÁRIO!!! ');assert.equal(d.messages.at(-1).body,'9 a 18 h');assert.equal(d.conversation.status,'bot');
  s.addFAQ({question:'¿Horario?',answer:'8 a 17 h'},faq.id);assert.equal(s.receive(id,'horario').messages.at(-1).body,'8 a 17 h');
  d=s.receive(id,'Otro caso');assert.equal(d.conversation.status,'pending');
  d=s.receive(id,'Horario');assert.equal(d.messages.filter(x=>x.role==='system').length,1);assert.equal(d.messages.filter(x=>x.role==='bot').length,2);
  d=s.claim(id,'Agente Norte');assert.equal(d.conversation.status,'assigned');
  assert.throws(()=>s.claim(id,'Agente Sur'),{status:409});
  assert.throws(()=>s.agentAction(id,'Agente Sur','No'),{status:409});
  d=s.receive(id,'Horario');assert.equal(d.messages.filter(x=>x.role==='bot').length,2);
  s.agentAction(id,'Agente Norte','Respuesta de ejemplo');s.agentAction(id,'Agente Norte',null,true);
  assert.throws(()=>s.receive(id,'Hola'),{status:409});
  s.close();s=openStore(path,{seed:false});d=s.details(id);assert.equal(d.conversation.status,'closed');assert.equal(d.conversation.agent,'Agente Norte');assert.equal(d.messages.filter(x=>x.role==='agent').length,1);
 }finally{s.close();rmSync(dir,{recursive:true,force:true})}
});
test('validaciones y roles',()=>{
 const s=openStore(':memory:',{seed:false});try{
  assert.throws(()=>s.create(' '),{status:400});assert.throws(()=>s.addFAQ({question:'!!!',answer:'no'}),{status:400});
  s.addFAQ({question:'Hola',answer:'Uno'});assert.throws(()=>s.addFAQ({question:'¡HOLÁ!',answer:'Dos'}),{status:409});assert.throws(()=>s.addFAQ({question:'X',answer:'Y'},'bad'),{status:404});
  const id=s.create('Demo').conversation.id;assert.throws(()=>s.claim(id,'Agente Norte'),{status:409});assert.throws(()=>s.receive(id,''),{status:400});
  assert.throws(()=>s.details('missing'),{status:404});assert.throws(()=>s.agentAction(id,'fake','hola'),{status:400});
 }finally{s.close()}
});
test('HTTP real: interfaz, FAQ, concurrencia de toma y acciones',async()=>{
 const s=openStore(':memory:',{seed:false});const server=createServer(s);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const call=(p,m='GET',b)=>fetch(base+p,{method:m,headers:{'Content-Type':'application/json'},body:b===undefined?undefined:JSON.stringify(b)});
 try{
  const page=await call('/');assert.match(await page.text(),/Una bandeja/);for(const asset of ['/app.js','/styles.css'])assert.equal((await call(asset)).status,200);
  const faq=await (await call('/api/faqs','POST',{question:'Precio',answer:'Demo'})).json();assert.equal((await call('/api/faqs/'+faq.faq.id,'PATCH',{question:'Precio',answer:'Aprobado'})).status,200);
  const d=await (await call('/api/conversations','POST',{customer:'Demo'})).json();const url='/api/conversations/'+d.conversation.id;
  let r=await (await call(url+'/receive','POST',{message:'Precio'})).json();assert.equal(r.messages.at(-1).body,'Aprobado');
  r=await (await call(url+'/receive','POST',{message:'Extra'})).json();assert.equal(r.conversation.status,'pending');
  const results=await Promise.all([call(url+'/claim','POST',{agent:'Agente Norte'}),call(url+'/claim','POST',{agent:'Agente Sur'})]);assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
  r=await (await results.find(x=>x.status===200).json());const agent=r.conversation.agent;
  assert.equal((await call(url+'/reply','POST',{agent,message:'OK'})).status,200);assert.equal((await call(url+'/close','POST',{agent})).status,200);
  assert.equal((await call(url+'/receive','POST',{message:'Hola'})).status,409);assert.equal((await call('/api/conversations/none')).status,404);
 }finally{await new Promise(r=>server.close(r));s.close()}
});
