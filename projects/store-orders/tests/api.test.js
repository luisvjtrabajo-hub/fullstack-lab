import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../backend/server.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
async function withApp(fn,file=':memory:'){
 const {server,db}=createApp(file);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const request=async(path,data)=>{const r=await fetch(base+path,data===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});return [r.status,await r.json()]};
 try{await fn(request)}finally{await new Promise(r=>server.close(r));db.close()}
}
const stock=async(req,id)=> (await req('/api/catalog'))[1].flatMap(p=>p.variants).find(v=>v.id===id).stock;
test('precio en servidor y reserva; cancelación idempotente y bitácora',()=>withApp(async req=>{
 const before=await stock(req,1);
 const [status,o]=await req('/api/orders',{lines:[{variantId:1,qty:2,price:1},{variantId:3,qty:1}]});
 assert.equal(status,201);assert.equal(o.total,19970);assert.equal(await stock(req,1),before-2);
 assert.equal((await req('/api/orders/'+o.id+'/cancel',{}))[0],200);
 const [,c]=await req('/api/orders/'+o.id+'/cancel',{});
 assert.equal(c.status,'cancelado');assert.equal(c.audit.length,2);assert.equal(await stock(req,1),before);
}));
test('rollback si una línea falla, validación y reservas concurrentes',()=>withApp(async req=>{
 const before=await stock(req,1);
 assert.equal((await req('/api/orders',{lines:[{variantId:1,qty:1},{variantId:6,qty:1}]}))[0],409);
 assert.equal(await stock(req,1),before);assert.equal((await req('/api/orders'))[1].length,0);
 assert.equal((await req('/api/orders',{lines:[{variantId:1,qty:-1}]}))[0],400);
 assert.equal((await req('/api/orders',{lines:[{variantId:1,qty:1},{variantId:1,qty:1}]}))[0],400);
 const r=await Promise.all([req('/api/orders',{lines:[{variantId:2,qty:2}]}),req('/api/orders',{lines:[{variantId:2,qty:2}]})]);
 assert.deepEqual(r.map(x=>x[0]).sort(),[201,409]);assert.equal(await stock(req,2),1);
}));
test('persistencia al reiniciar',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'store-test-')),file=join(dir,'data.sqlite');
 try{await withApp(async req=>assert.equal((await req('/api/orders',{lines:[{variantId:1,qty:1}]}))[0],201),file);
 await withApp(async req=>{assert.equal(await stock(req,1),5);assert.equal((await req('/api/orders'))[1].length,1)},file)}finally{rmSync(dir,{recursive:true,force:true})}
});
