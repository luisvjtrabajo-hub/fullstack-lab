import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../backend/store.js';
import {createServer} from '../backend/server.js';
const payload={name:'Persona Demo',company:'Proyecto Atlas',service:'Aplicación web',amount:123456};
test('crear, mover, registrar actividad y reabrir SQLite conserva historial',()=>{
 const dir=mkdtempSync(join(tmpdir(),'sales-pipeline-'));const path=join(dir,'test.sqlite');
 let s=openStore(path,{seed:false});
 try{
  const l=s.create(payload);
  assert.equal(l.stage,'new');
  s.move(l.id,'contact');s.record(l.id,{kind:'call',note:'Revisar alcance.'});s.move(l.id,'proposal');
  s.close();s=openStore(path,{seed:false});
  const detail=s.details(l.id);assert.equal(detail.lead.stage,'proposal');assert.equal(detail.lead.amount,123456);
  assert.equal(detail.activities.length,4);
  assert.ok(detail.activities.some(a=>a.note==='Revisar alcance.'));
  assert.equal(s.list({q:'atlas',stage:'proposal'}).length,1);
  assert.equal(s.list({q:'%',stage:'all'}).length,0);
  assert.equal(s.list({q:"' OR 1=1 --"}).length,0);
  assert.equal(s.list({stage:'new'}).length,0);
  s.move(l.id,'proposal');assert.equal(s.details(l.id).activities.length,4);
 }finally{s.close();rmSync(dir,{recursive:true,force:true})}
});
test('valida entradas y rechaza id inexistente',()=>{
 const s=openStore(':memory:',{seed:false});
 try{
  for(const x of [{name:' '},{company:123},{service:null},{amount:-1},{amount:2.5},{amount:1e10}])assert.throws(()=>s.create({...payload,...x}),{status:400});
  const l=s.create(payload);assert.throws(()=>s.move(l.id,'invalid'),{status:400});
  assert.throws(()=>s.list({stage:'invalid'}),{status:400});
  assert.throws(()=>s.record(l.id,{kind:'stage',note:'No'}),{status:400});
  assert.throws(()=>s.record(l.id,{kind:'note',note:' '}),{status:400});
  assert.throws(()=>s.details('missing'),{status:404});
  assert.equal(s.details(l.id).activities.length,1);
 }finally{s.close()}
});
test('HTTP completo: frontend real, crear oportunidad, filtros, avance y actividad',async()=>{
 const store=openStore(':memory:',{seed:false}),server=createServer(store);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const call=(path,method='GET',body)=>fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 try{
  const page=await call('/');assert.equal(page.status,200);assert.match(await page.text(),/Pipeline comercial/);
  for(const asset of ['/styles.css','/app.js'])assert.equal((await call(asset)).status,200);
  assert.equal((await (await call('/api/stages')).json()).stages.length,5);
  const response=await call('/api/leads','POST',payload);assert.equal(response.status,201);
  const {lead}=await response.json();const url='/api/leads/'+lead.id;
  assert.equal((await call(url+'/stage','PATCH',{stage:'proposal'})).status,200);
  assert.equal((await call(url+'/activities','POST',{kind:'meeting',note:'Reunión demo'})).status,201);
  const filtered=await (await call('/api/leads?q=atlas&stage=proposal')).json();assert.equal(filtered.leads.length,1);
  const detail=await (await call(url)).json();assert.equal(detail.lead.stage,'proposal');assert.equal(detail.activities.length,3);
  assert.equal((await call(url+'/stage','PATCH',{stage:'bad'})).status,400);
  assert.equal((await call('/api/leads/not-found')).status,404);
  assert.equal((await call('/api/leads','POST',{...payload,name:''})).status,400);
  assert.equal((await call('/api/leads','POST',undefined)).status,400);
  assert.equal((await call('/api/leads','POST',{...payload,name:'x'.repeat(9000)})).status,413);
 }finally{await new Promise(r=>server.close(r));store.close()}
});
