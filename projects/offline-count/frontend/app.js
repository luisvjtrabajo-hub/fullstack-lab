let db,items=[],queue=[],busy=false;
const $=id=>document.getElementById(id);
const open=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('conteo-local',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
function read(){return new Promise((resolve,reject)=>{const t=db.transaction('state'),r=t.objectStore('state').get('data');r.onsuccess=()=>resolve(r.result||{items:[],queue:[]});r.onerror=()=>reject(r.error)})}
function persist(){return new Promise((resolve,reject)=>{const t=db.transaction('state','readwrite');t.objectStore('state').put({items,queue},'data');t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
function connection(){ $('connection').textContent=navigator.onLine?'● En línea':'● Sin conexión';$('connection').classList.toggle('off',!navigator.onLine) }
function setNotice(msg){$('notice').textContent=msg}
function render(){
 connection();$('total').textContent=items.length;$('done').textContent=items.filter(x=>x.quantity!==null).length;$('pending').textContent=queue.filter(x=>!x.conflict).length;$('conflicts').textContent=queue.filter(x=>x.conflict).length;$('sync').disabled=busy||!navigator.onLine;
 const q=$('search').value.toLowerCase();
 $('items').replaceChildren();
 for(const x of items.filter(x=>[x.sku,x.name,x.zone,x.category].join(' ').toLowerCase().includes(q))){
 const op=queue.find(o=>o.sku===x.sku);
 const el=document.createElement('article');el.className='card';el.dataset.sku=x.sku;
 const tag=op?(op.conflict?'conflict':'wait'):(x.quantity!==null?'ok':'');
 el.innerHTML='<div class="cardtop"><div class="sku"></div><span class="tag '+tag+'"></span></div><h3></h3><div class="category"></div><div class="data"><div><small>ESPERADO</small><strong class="expected"></strong></div><div><small>ÚLTIMO CONTEO</small><strong class="current"></strong></div><div><small>VERSIÓN</small><strong class="version"></strong></div></div><form class="inputrow"><input type="number" min="0" max="999999" step="1" required aria-label="Cantidad contada" placeholder="0"><button>Guardar conteo</button></form>';
 el.querySelector('.sku').textContent=x.sku+' · '+x.zone;el.querySelector('h3').textContent=x.name;el.querySelector('.category').textContent=x.category;el.querySelector('.tag').textContent=op?(op.conflict?'Revisar conflicto':'En cola'):(x.quantity!==null?'Sincronizado':'Por contar');
 el.querySelector('.expected').textContent=x.expected;el.querySelector('.current').textContent=x.quantity??'—';el.querySelector('.version').textContent='v'+x.version;
 const form=el.querySelector('form'),input=form.querySelector('input');input.value=op?op.quantity:'';
 form.querySelector('button').disabled=!!op||busy;input.disabled=!!op||busy;
 if(op?.conflict){const p=document.createElement('p');p.className='conflicttext';p.textContent='Cantidad local '+op.quantity+'; servidor '+(x.quantity??'sin conteo')+' (v'+x.version+'). Revisa antes de volver a contar.';el.append(p);const btn=document.createElement('button');btn.className='dismiss';btn.textContent='Descartar conteo local';btn.disabled=busy;btn.onclick=()=>discard(op);el.append(btn)}
 form.onsubmit=e=>{e.preventDefault();capture(x,input.value)};$('items').append(el)
 }
}
async function capture(x,value){if(busy||queue.some(q=>q.sku===x.sku)||value===''||!Number.isInteger(Number(value))||Number(value)<0||Number(value)>999999)return;
 busy=true;const op={id:crypto.randomUUID(),sku:x.sku,quantity:Number(value),base_version:x.version};queue.push(op);
 try{await persist();setNotice('Conteo guardado en este dispositivo.')}catch(e){queue=queue.filter(q=>q.id!==op.id);setNotice('No se pudo guardar: revisa el almacenamiento.')}finally{busy=false;render()} }
async function discard(op){if(busy)return;busy=true;const old=queue;queue=queue.filter(q=>q.id!==op.id);try{await persist();setNotice('Conteo local descartado. Puedes registrar una nueva cantidad.')}catch(e){queue=old;setNotice('No se pudo guardar el cambio.')}finally{busy=false;render()}}
async function refresh(){const r=await fetch('/api/items',{cache:'no-store'});if(!r.ok)throw Error('catálogo');items=(await r.json()).items;await persist()}
async function sync(){if(busy||!navigator.onLine)return;busy=true;render();try{
 for(const op of [...queue].filter(o=>!o.conflict)){
 const {id,sku,quantity,base_version}=op;
 const r=await fetch('/api/counts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,sku,quantity,base_version})});
 const result=await r.json();
 if(r.ok&&result.kind==='applied'){queue=queue.filter(o=>o.id!==id);items=items.map(x=>x.sku===sku?result.item:x)}
 else if(r.status===409&&result.kind==='version_conflict'){op.conflict=true;items=items.map(x=>x.sku===sku?result.item:x)}
 else throw Error('respuesta');
 await persist();
 }
 await refresh();setNotice(queue.some(o=>o.conflict)?'Hay conflictos pendientes de revisión.':'Catálogo actualizado. Cola sincronizada.');
 }catch(e){setNotice('No se completó la sincronización. Reintenta; las operaciones son idempotentes.');try{const state=await read();items=state.items;queue=state.queue}catch{}}
 finally{busy=false;render()}}
window.addEventListener('online',()=>{connection();setNotice('Conexión recuperada: sincronizando.');sync()});window.addEventListener('offline',()=>{connection();setNotice('Modo sin conexión: puedes seguir contando.');render()});
$('sync').onclick=sync;$('search').oninput=render;
(async()=>{try{db=await open();({items,queue}=await read());render();if('serviceWorker'in navigator){await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready}if(navigator.onLine)await sync();else setNotice(items.length?'Modo sin conexión: catálogo local disponible.':'Conéctate una vez para descargar el catálogo.')}catch(e){setNotice('No se pudo iniciar el almacenamiento local.');console.error(e)}})();
