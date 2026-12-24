const $=s=>document.querySelector(s);
let products=[], movements=[];
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
const fmt=n=>Number(n).toLocaleString('es');
async function api(path,options={}){
  const r=await fetch('/api/'+path,{...options,headers:{'Content-Type':'application/json',...options.headers}});
  const data=await r.json();if(!r.ok)throw new Error(data.error||'No se pudo completar la solicitud.');return data;
}
function status(message='',error=false,target=$('#status')){
  target.textContent=message;target.className=message?'status'+(error?' error':''):'';
}
function render(){
  $('#products-count').textContent=fmt(products.length);
  $('#units-count').textContent=fmt(products.reduce((n,p)=>n+p.stock,0));
  $('#low-count').textContent=fmt(products.filter(p=>p.low_stock).length);
  $('#moves-count').textContent=fmt(movements.length);
  const select=$('#movement-form select[name=product_id]'),selected=select.value;
  select.replaceChildren(new Option('Seleccionar producto',''));
  products.forEach(p=>select.add(new Option(p.sku+' · '+p.name+' ('+p.stock+' uds.)',p.id)));
  select.value=selected;
  renderProducts();renderMoves();
}
function renderProducts(){
  const q=$('#search').value.trim().toLocaleLowerCase('es'),low=$('#low-only').checked;
  const filtered=products.filter(p=>(!low||p.low_stock)&&[p.sku,p.name,p.category].some(s=>s.toLocaleLowerCase('es').includes(q)));
  const rows=$('#product-rows');rows.replaceChildren();
  for(const p of filtered){
    const tr=el('tr'),title=el('td'),statusCell=el('td');
    title.append(el('strong',p.name),el('small',p.sku));
    const tag=p.stock===0?'zero':p.low_stock?'low':'ok';
    statusCell.append(el('span',tag==='zero'?'Sin stock':tag==='low'?'Reposición':'Disponible','pill '+tag));
    tr.append(title,el('td',p.category),el('td',fmt(p.stock),'qty'),el('td',fmt(p.minimum)),statusCell);rows.append(tr);
  }
  if(!filtered.length){const tr=el('tr'),td=el('td','No hay productos que coincidan.','empty');td.colSpan=5;tr.append(td);rows.append(tr);}
  $('#result-count').textContent='Mostrando '+filtered.length+' de '+products.length+' productos';
}
function renderMoves(){
  const list=$('#movement-list');list.replaceChildren();
  if(!movements.length)list.append(el('p','No hay movimientos registrados.','empty'));
  for(const m of movements){
    const out=m.type==='exit',suffix=out?' exit':'',row=el('div',undefined,'movement-row'),info=el('div',undefined,'info');
    const date=new Date(m.occurred_at).toLocaleString('es',{dateStyle:'short',timeStyle:'short'});
    info.append(el('strong',m.name),el('small',(out?'Salida':'Entrada')+' · '+date+(m.note?' · '+m.note:'')));
    row.append(el('span',out?'↗':'↘','movement-icon'+suffix),info,el('span',(out?'−':'+')+fmt(m.quantity),'amount'+suffix));list.append(row);
  }
}
async function refresh(){[products,movements]=await Promise.all([api('products'),api('movements')]);render();}
async function submit(form,path,transform,onSuccess,errorTarget){
  const btn=form.querySelector('button[type=submit]');btn.disabled=true;
  try{
    const data=transform(Object.fromEntries(new FormData(form)));await api(path,{method:'POST',body:JSON.stringify(data)});form.reset();
    onSuccess();try{await refresh();}catch{status('Registro guardado, pero no se pudo actualizar la vista. Recarga la página.',true);}
  }catch(e){status(e.message,true,errorTarget);}finally{btn.disabled=false;}
}
$('#search').addEventListener('input',renderProducts);$('#low-only').addEventListener('change',renderProducts);
const dialog=$('#product-dialog');
$('#add').addEventListener('click',()=>{status('',false,$('#dialog-status'));dialog.showModal();});
$('#close').addEventListener('click',()=>dialog.close());
$('#product-form').addEventListener('submit',e=>{e.preventDefault();submit(e.currentTarget,'products',d=>({...d,minimum:Number(d.minimum)}),()=>{dialog.close();status('Producto creado correctamente.');},$('#dialog-status'));});
$('#movement-form').addEventListener('submit',e=>{e.preventDefault();submit(e.currentTarget,'movements',d=>({...d,product_id:Number(d.product_id),quantity:Number(d.quantity)}),()=>status('Movimiento registrado. El stock ha sido actualizado.'),$('#status'));});
refresh().catch(e=>status(e.message,true));
