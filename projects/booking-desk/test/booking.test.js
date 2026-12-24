import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStore} from '../backend/store.js';
import {createServer} from '../backend/server.js';

const now=()=>new Date('2026-12-24T13:00:00Z');
const payload={service:'consult',date:'2026-12-25',time:'09:00',customer:'Cliente Demo'};
test('conflicto global, cancelación libera el horario y persistencia en SQLite',()=>{
  const dir=mkdtempSync(join(tmpdir(),'booking-desk-'));const path=join(dir,'test.sqlite');
  let store=createStore(path,{now,seed:false});
  try{
    const reservation=store.book(payload);
    assert.equal(store.slots(payload.date)[0].available,false);
    assert.throws(()=>store.book({...payload,service:'follow'}),{status:409});
    store.close();store=createStore(path,{now,seed:false});
    assert.equal(store.bookings()[0].id,reservation.id);
    assert.equal(store.cancel(reservation.id).status,'cancelled');
    assert.equal(store.slots(payload.date)[0].available,true);
    assert.equal(store.book(payload).status,'active');
  }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});
test('valida servicio, nombre, hora y fecha de calendario',()=>{
  const s=createStore(':memory:',{now,seed:false});
  try {
    for(const invalid of [{service:'bad'},{customer:' '},{time:'23:00'},{date:'2026-12-20'},{date:'2027-01-20'},{date:'2026-02-30'}])assert.throws(()=>s.book({...payload,...invalid}),{status:400});
    assert.throws(()=>s.cancel('missing'),{status:404});
  }finally{s.close()}
});
test('HTTP: frontend real, API, doble reserva concurrente, cancelación',async()=>{
  const s=createStore(':memory:',{now,seed:false});const server=createServer(s);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const post=(path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  try{
    const page=await fetch(base);assert.equal(page.status,200);assert.match(await page.text(),/Agenda tu sesión/);
    for(const asset of ['/styles.css','/app.js'])assert.equal((await fetch(base+asset)).status,200);
    const services=await (await fetch(base+'/api/services')).json();assert.equal(services.services.length,3);
    const a=await Promise.all([post('/api/bookings',payload),post('/api/bookings',payload)]);
    assert.deepEqual(a.map(r=>r.status).sort(),[201,409]);
    const {booking}=await a.find(r=>r.status===201).json();
    assert.equal((await (await fetch(base+'/api/availability?date='+payload.date)).json()).slots[0].available,false);
    assert.equal((await post('/api/bookings/'+booking.id+'/cancel')).status,200);
    assert.equal((await (await fetch(base+'/api/availability?date='+payload.date)).json()).slots[0].available,true);
    assert.equal((await post('/api/bookings',{...payload,customer:''})).status,400);
  }finally{await new Promise(resolve=>server.close(resolve));s.close()}
});
