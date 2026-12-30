import {test} from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {once} from 'node:events';import net from 'node:net';
async function fixture(fn){
 const dir=await mkdtemp(join(tmpdir(),'ruta-test-'));const db=join(dir,'test.sqlite');
 const listener=net.createServer();listener.listen(0,'127.0.0.1');await once(listener,'listening');const port=listener.address().port;await new Promise(r=>listener.close(r));let child;
 async function start(){child=spawn(process.execPath,['backend/server.js'],{env:{...process.env,DB_FILE:db,PORT:String(port)},stdio:['ignore','pipe','inherit']});await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Servidor detenido')})]);}
 async function stop(){if(child&&child.exitCode===null){child.kill();await once(child,'exit');}}
 async function get(){return (await fetch('http://127.0.0.1:'+port+'/api/state')).json();}
 async function post(path,body){const r=await fetch('http://127.0.0.1:'+port+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};}
 try{await start();await fn({get,post,restart:async()=>{await stop();await start();}});}finally{await stop();await rm(dir,{recursive:true,force:true});}
}
test('asignación, rechazo por capacidad, zona, duplicado y persistencia',async()=>fixture(async({get,post,restart})=>{
 assert.equal((await post('assign',{order:'P-2402',trip:'R-101'})).status,200);
 assert.equal((await post('assign',{order:'P-2406',trip:'R-101'})).status,409);
 assert.equal((await post('assign',{order:'P-2402',trip:'R-101'})).status,409);
 assert.equal((await post('assign',{order:'P-2407',trip:'R-101'})).status,409);
 assert.equal((await post('assign',{order:'P-2405',trip:'R-102'})).status,200);
 assert.equal((await post('assign',{order:'P-2408',trip:'R-102'})).status,409); // solo volumen excedido (1660 kg < 2000 kg)
 await restart();const s=await get();assert.equal(s.trips.find(t=>t.id==='R-101').used.kg,570);assert.equal(s.orders.find(o=>o.id==='P-2402').trip,'R-101');assert.equal(s.audit.filter(a=>a.event==='Pedido asignado').length,2);
}));
test('transición válida, retiro bloqueado y estado inválido',async()=>fixture(async({get,post})=>{
 assert.equal((await post('status',{trip:'R-101',status:'entregado'})).status,409);
 assert.equal((await post('status',{trip:'R-101',status:'despachado'})).status,200);
 assert.equal((await post('unassign',{order:'P-2401'})).status,409);
 assert.equal((await post('assign',{order:'P-2402',trip:'R-101'})).status,409);
 assert.equal((await post('status',{trip:'R-101',status:'entregado'})).status,200);
 assert.equal((await post('status',{trip:'R-101',status:'planificado'})).status,409);
 assert.equal((await get()).trips.find(t=>t.id==='R-101').status,'entregado');
}));
test('retiro libera capacidad; asignaciones concurrentes no duplican',async()=>fixture(async({get,post})=>{
 const both=await Promise.all([post('assign',{order:'P-2402',trip:'R-101'}),post('assign',{order:'P-2402',trip:'R-101'})]);assert.deepEqual(both.map(r=>r.status).sort(),[200,409]);
 assert.equal((await post('unassign',{order:'P-2402'})).status,200);
 const s=await get();assert.equal(s.trips.find(t=>t.id==='R-101').used.kg,350);assert.equal(s.orders.find(o=>o.id==='P-2402').trip,null);assert.equal((await post('assign',{order:'unknown',trip:'R-101'})).status,404);
}));
