import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore,receive,apply,state,demoV1,demoV2} from '../backend/store.js';
import {makeServer} from '../backend/server.js';
test('receive v2 separates from application, duplicate canonical, conflict immutable, one apply',()=>{
 const db=openStore();try{
 assert.equal(state(db).applied_version,1);
 assert.equal(receive(db,demoV2).outcome,'received');
 assert.deepEqual(state(db).comparison.map(i=>i.difference),[3,0,-2]);
 const reversed={...demoV2,items:[...demoV2.items].reverse()};assert.equal(receive(db,reversed).outcome,'duplicate');
 assert.equal(state(db).versions.length,2);
 const conflict={...demoV2,items:[{sku:'P-101',quantity:999}]};assert.equal(receive(db,conflict).status,409);
 assert.equal(state(db).comparison[0].expected,15);
 assert.equal(apply(db,2).outcome,'applied');assert.equal(apply(db,2).outcome,'apply_duplicate');
 assert.equal(state(db).audit.filter(a=>a.version===2&&a.action==='applied').length,1);
 assert.equal(state(db).comparison.filter(i=>i.difference!==0).length,0);
 assert.equal(receive(db,demoV1).outcome,'duplicate');assert.equal(apply(db,1).status,409);
 assert.equal(state(db).applied_version,2);
 }finally{db.close();}
});
test('late unseen version cannot revert or apply; persistent state',()=>{
 const dir=mkdtempSync(join(tmpdir(),'rr-')),path=join(dir,'demo.sqlite');
 try{let db=openStore(path);receive(db,{...demoV2,version:3});apply(db,3);
 assert.equal(receive(db,demoV2).outcome,'stale');assert.equal(apply(db,2).status,409);
 assert.equal(state(db).latest_version,3);
 assert.throws(()=>receive(db,{...demoV2,items:[{sku:'X',quantity:-1}]}),/cantidad/);
 assert.throws(()=>receive(db,{...demoV2,items:[{sku:'X',quantity:1},{sku:'X',quantity:1}]}),/SKU/);
 db.close();db=openStore(path);assert.equal(state(db).applied_version,3);assert.equal(state(db).versions.length,3);db.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('HTTP API and frontend assets',async()=>{
 const db=openStore(),server=makeServer(db);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const base='http://127.0.0.1:'+server.address().port,post=(path,data)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 assert.match(await(await fetch(base+'/')).text(),/Control de reenvíos/);assert.equal((await fetch(base+'/app.js')).status,200);assert.equal((await fetch(base+'/style.css')).status,200);
 assert.equal((await post('/api/receive',demoV2)).status,201);
 const d=await(await fetch(base+'/api/state')).json();assert.equal(d.applied_version,1);
 assert.equal((await post('/api/receive',demoV2)).status,200);
 assert.equal((await post('/api/apply',{version:2})).status,200);
 assert.equal((await post('/api/apply',{version:1})).status,409);
 }finally{await new Promise(r=>server.close(r));db.close();}
});
