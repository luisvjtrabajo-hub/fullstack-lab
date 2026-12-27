const $=id=>document.getElementById(id);
const labels={draft:'Borrador',issued:'Emitida',approved:'Aprobada',rejected:'Rechazada'};
let catalog=[],quotes=[],current=null,items=[],dirty=false,sequence=0,selectedSequence=0;
const node=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e};
const money=v=>new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(v/100);
const decimal=v=>Math.floor(v/100)+'.'+String(v%100).padStart(2,'0');
function cents(v){if(!/^\d+(?:\.\d{1,2})?$/.test(v))throw Error('Usa un número con hasta dos decimales.');const [a,b='']=v.split('.');const n=Number(a)*100+Number(b.padEnd(2,'0'));if(!Number.isSafeInteger(n))throw Error('Importe fuera de rango.');return n}
async function api(p,m='GET',data){const r=await fetch(p,{method:m,headers:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(j.error||'Error de conexión.');return j}
function notice(t,error=false){$('notice').textContent=t;$('notice').className=error?'error':''}
const editable=()=>!current||current.quote.status==='draft';
function controls(){
 const can=editable(),saved=!!current;for(const id of ['title','customer','discount','catalog-select','add-item','save'])$(id).disabled=!can;
 $('discard').disabled=!dirty;$('issue').disabled=!saved||!can||dirty;$('duplicate').disabled=!saved||dirty;$('revise').disabled=!saved||can;$('approve').disabled=current?.quote.status!=='issued';$('reject').disabled=$('approve').disabled;$('print').disabled=!saved||dirty;
 $('status').textContent=dirty?'Cambios sin guardar':saved?labels[current.quote.status]:'Nuevo borrador';$('status').className='badge '+(dirty?'draft':current?.quote.status||'draft');
}
function mark(){dirty=true;controls();preview()}
function drawList(){
 const filtered=quotes.filter(q=>$('filter').value==='all'||q.status===$('filter').value);
 $('count').textContent=filtered.length+' propuestas';
 $('list').replaceChildren(...filtered.map(q=>{const b=node('button',undefined,'item');b.type='button';b.setAttribute('aria-pressed',current?.quote.id===q.id);b.append(node('strong',q.title),node('small',q.customer+' · v'+q.revision),node('b',money(q.total_cents)),node('span',labels[q.status],'badge '+q.status));b.onclick=()=>select(q.id);return b}));
 if(!filtered.length)$('list').append(node('p','Sin propuestas.','empty'));
 const rows=[['Borradores',quotes.filter(q=>q.status==='draft').length],['Emitidas',quotes.filter(q=>q.status==='issued').length],['Aprobadas',quotes.filter(q=>q.status==='approved').length],['Valor aprobado',money(quotes.filter(q=>q.status==='approved').reduce((s,q)=>s+q.total_cents,0))]];
 $('metrics').replaceChildren(...rows.map(([label,value])=>{const el=node('div',undefined,'metric');el.append(node('span',label),node('strong',String(value)));return el}));
}
function drawCatalog(){
 $('catalog-select').replaceChildren(...catalog.map(c=>{const o=node('option',c.name+' · '+money(c.unit_cents));o.value=c.id;return o}));
 $('catalog-list').replaceChildren(...catalog.map(c=>{const d=node('div',undefined,'service');d.append(node('strong',c.name),node('span',money(c.unit_cents)));return d}))
}
function drawItems(){
 $('items').replaceChildren(...items.map((item,index)=>{
  const d=node('div',undefined,'quote-line'),quantity=node('input'),price=node('input'),qtyLabel=node('label','Cantidad'),priceLabel=node('label','Precio unit.');
  quantity.type='number';quantity.min='1';quantity.max='100';quantity.step='1';quantity.value=item.quantity;quantity.required=true;quantity.disabled=!editable();quantity.setAttribute('aria-label','Cantidad '+item.name);
  price.type='number';price.min='0';price.max='1000000';price.step='0.01';price.value=item.price;price.required=true;price.disabled=!editable();price.setAttribute('aria-label','Precio '+item.name);
  quantity.oninput=()=>{item.quantity=quantity.value;mark()};price.oninput=()=>{item.price=price.value;mark()};
  const remove=node('button','×','remove');remove.type='button';remove.disabled=!editable();remove.setAttribute('aria-label','Quitar '+item.name);remove.onclick=()=>{items.splice(index,1);drawItems();mark()};
  qtyLabel.append(quantity);priceLabel.append(price);d.append(node('strong',item.name),qtyLabel,priceLabel,remove);return d
 }));if(!items.length)$('items').append(node('p','Selecciona un servicio para comenzar.','empty'));
}
function payload(){return {title:$('title').value,customer:$('customer').value,discount_bps:cents($('discount').value),items:items.map(i=>({catalog_id:i.catalog_id,quantity:Number(i.quantity),unit_cents:cents(i.price)}))}}
function showTotals(t){$('subtotal').textContent=t?money(t.subtotal_cents):'—';$('discount-total').textContent=t?money(t.discount_cents):'—';$('total').textContent=t?money(t.total_cents):'—'}
async function preview(){const version=++sequence;try{const p=payload();if(!p.items.length){showTotals(null);return}const {totals}=await api('/api/preview','POST',p);if(version===sequence)showTotals(totals)}catch(e){if(version===sequence)showTotals(null)}}
function show(d){++sequence;current=d;dirty=false;const q=d?.quote;
 $('title').value=q?.title||'';$('customer').value=q?.customer||'';$('discount').value=decimal(q?.discount_bps||0);
 $('editor-title').textContent=q?.title||'Nueva propuesta';$('revision').textContent=q?'VERSIÓN '+q.revision:'EDITOR DE PROPUESTAS';$('source').textContent=q?.parent_id?'Revisión de '+q.parent_id.slice(0,8)+' · versión '+q.revision:'';
 items=(d?.items||[]).map(i=>({...i,quantity:String(i.quantity),price:decimal(i.unit_cents)}));drawItems();showTotals(q||null);controls();drawList()
}
async function refresh(){quotes=(await api('/api/quotes')).quotes;drawList()}
async function select(id){if(dirty){notice('Guarda el borrador antes de cambiar de propuesta.',true);return}const r=++selectedSequence;try{const data=await api('/api/quotes/'+id);if(r===selectedSequence)show(data)}catch(e){notice(e.message,true)}}
function action(path,body,message){if(!current||dirty)return;const id=current.quote.id;api('/api/quotes/'+id+'/'+path,'POST',body).then(async data=>{await refresh();show(data);notice(message)}).catch(e=>notice(e.message,true))}
$('new').onclick=()=>{if(dirty){notice('Guarda el borrador antes de crear otro.',true);return}show(null)};
$('discard').onclick=()=>{show(current);notice('Cambios no guardados descartados.')};
$('filter').onchange=drawList;
$('title').oninput=$('customer').oninput=$('discount').oninput=mark;
$('add-item').onclick=()=>{const c=catalog.find(i=>i.id===$('catalog-select').value);if(!c)return;items.push({catalog_id:c.id,name:c.name,quantity:'1',price:decimal(c.unit_cents)});drawItems();mark()};
$('quote-form').onsubmit=async e=>{e.preventDefault();$('save').disabled=true;try{const d=await api('/api/quotes'+(current?'/'+current.quote.id:''),current?'PUT':'POST',payload());await refresh();show(d);notice('Borrador guardado.')}catch(e){notice(e.message,true)}finally{controls()}};
$('issue').onclick=()=>action('issue',undefined,'Versión emitida y congelada.');
$('duplicate').onclick=()=>action('copy',{mode:'duplicate'},'Copia creada como nuevo borrador.');
$('revise').onclick=()=>action('copy',{mode:'revision'},'Revisión creada como borrador; original intacto.');
$('approve').onclick=()=>action('decision',{status:'approved'},'Aprobación registrada (simulada).');
$('reject').onclick=()=>action('decision',{status:'rejected'},'Rechazo registrado (simulado).');
$('print').onclick=()=>window.print();
$('new-service').onclick=()=>{$('catalog-form').reset();$('catalog-error').textContent='';$('catalog-dialog').showModal()};
$('dismiss').onclick=()=>$('catalog-dialog').close();
$('catalog-form').onsubmit=async e=>{e.preventDefault();e.submitter.disabled=true;try{await api('/api/catalog','POST',{name:$('catalog-name').value,unit_cents:cents($('catalog-price').value)});catalog=(await api('/api/catalog')).catalog;drawCatalog();$('catalog-dialog').close();notice('Servicio añadido.')}catch(e){$('catalog-error').textContent=e.message}finally{e.submitter.disabled=false}};
(async()=>{try{catalog=(await api('/api/catalog')).catalog;drawCatalog();await refresh();const q=quotes.find(q=>q.status==='draft')||quotes[0];if(q)await select(q.id);else show(null)}catch(e){notice(e.message,true)}})();
