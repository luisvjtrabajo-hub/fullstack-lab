import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore,calculate} from '../backend/store.js';
import {createServer} from '../backend/server.js';
test('céntimos enteros y redondeo de descuento al céntimo más cercano',()=>{
 assert.deepEqual(calculate([{quantity:3,unit_cents:1051}],1250),{subtotal_cents:3153,discount_cents:394,total_cents:2759,discount_bps:1250});
 assert.equal(calculate([{quantity:1,unit_cents:5}],1000).discount_cents,1);
 assert.equal(calculate([{quantity:1,unit_cents:7}],10000).total_cents,0);
 for(const [items,bps] of [[[],0],[[{quantity:1.2,unit_cents:100}],0],[[{quantity:1,unit_cents:-5}],0],[[{quantity:1,unit_cents:100}],10001]])assert.throws(()=>calculate(items,bps),{status:400})
});
test('SQLite persiste snapshot de emitida, decisión y revisión independiente',()=>{
 const dir=mkdtempSync(join(tmpdir(),'quote-'));const path=join(dir,'test.sqlite');let s=openStore(path,{seed:false});
 try{
  const c=s.addCatalog({name:'Demo',unit_cents:1051});const input={title:'Portal',customer:'Cliente demo',discount_bps:1250,items:[{catalog_id:c.id,quantity:3,unit_cents:1051}]};
  let d=s.create(input);const id=d.quote.id;s.update(id,{...input,title:'Portal actualizado'});s.issue(id);
  assert.throws(()=>s.update(id,{...input,discount_bps:0}),{status:409});
  s.decide(id,'approved');assert.throws(()=>s.decide(id,'rejected'),{status:409});
  const rev=s.copy(id,'revision');assert.equal(rev.quote.revision,2);assert.equal(rev.quote.parent_id,id);s.update(rev.quote.id,{...input,discount_bps:0});
  const dupe=s.copy(id,'duplicate');assert.equal(dupe.quote.parent_id,null);assert.equal(dupe.quote.status,'draft');
  s.close();s=openStore(path,{seed:false});d=s.detail(id);assert.equal(d.quote.status,'approved');assert.equal(d.quote.total_cents,2759);assert.equal(d.items[0].name,'Demo');assert.equal(s.detail(rev.quote.id).quote.total_cents,3153);
 }finally{s.close();rmSync(dir,{recursive:true,force:true})}
});
test('HTTP real: frontend, catálogo, cálculo, borrador, emisión, conflicto, copia y rechazo',async()=>{
 const s=openStore(':memory:',{seed:false}),server=createServer(s);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const call=(p,m='GET',b)=>fetch(base+p,{method:m,headers:{'Content-Type':'application/json'},body:b===undefined?undefined:JSON.stringify(b)});
 try{
  const page=await call('/');assert.match(await page.text(),/Presupuesta/);for(const asset of ['/app.js','/styles.css'])assert.equal((await call(asset)).status,200);
  const {item}=await (await call('/api/catalog','POST',{name:'Prueba',unit_cents:153})).json();
  const input={title:'Demo',customer:'Persona Demo',discount_bps:1000,items:[{catalog_id:item.id,quantity:3,unit_cents:153}]};
  const calc=await (await call('/api/preview','POST',input)).json();assert.equal(calc.totals.total_cents,413);
  const created=await call('/api/quotes','POST',input);assert.equal(created.status,201);const {quote}=await created.json(),url='/api/quotes/'+quote.id;
  assert.equal((await call(url+'/issue','POST')).status,200);assert.equal((await call(url,'PUT',input)).status,409);
  assert.equal((await call(url+'/decision','POST',{status:'rejected'})).status,200);assert.equal((await call(url+'/copy','POST',{mode:'revision'})).status,201);
  assert.equal((await call('/api/quotes','POST',{...input,customer:''})).status,400);assert.equal((await call('/api/quotes/missing')).status,404);
 }finally{await new Promise(r=>server.close(r));s.close()}
});
