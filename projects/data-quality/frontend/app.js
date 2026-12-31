const $=id=>document.getElementById(id);
let current=null;
async function api(url,opts){const res=await fetch(url,opts);const d=await res.json();if(!res.ok)throw Error(d.error||'Error al consultar');return d;}
function el(tag,text,cls){const x=document.createElement(tag); if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;}
async function history(){const batches=await api('/api/lotes');$('history').replaceChildren();for(const b of batches){const btn=el('button',b.nombre+' · '+b.total+' filas',current?.id===b.id?'active':'');btn.onclick=()=>load(b.id).catch(report);$('history').append(btn);}return batches;}
function paint(){if(!current)return;const b=current;$('name').textContent=b.nombre;$('date').textContent='Lote #'+b.id+' · '+new Date(b.fecha).toLocaleString('es-PE');$('total').textContent=b.total;$('valid').textContent=b.validos;$('invalid').textContent=b.total-b.validos;$('bar').style.width=(100*b.validos/b.total)+'%';$('export').hidden=false;$('export').href='/api/lotes/'+b.id+'/reporte';$('rows').replaceChildren();for(const r of b.filas.filter(r=>$('filter').value==='all'||($('filter').value==='valid')===r.valido)){const [code,company,kind,id,amount]=r.campos;const row=el('div',undefined,'row');const line=el('span','#'+r.linea);const desc=el('div');desc.append(el('strong',company||'Sin empresa'),el('small',code||'Sin código'));const details=el('div');details.append(el('strong',kind+' · '+amount),el('small',id));const state=el('div');state.append(el('span',r.valido?'Válido':'Error','status'+(r.valido?'':' error')));for(const error of r.errores)state.append(el('span',error,'issues'));row.append(line,desc,details,state);$('rows').append(row);}}
async function load(id){current=await api('/api/lotes/'+id);paint();await history();}
function report(e){$('message').textContent=e.message;}
async function submit(nombre,csv){$('message').textContent='Validando…';try{const b=await api('/api/lotes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nombre,csv})});$('message').textContent='Lote validado.';current=b;$('filter').value='all';paint();await history();}catch(e){report(e);}}
$('sample').onclick=async()=>{try{const s=await api('/api/ejemplo');await submit('Empresas · ejemplo de control',s.csv);}catch(e){report(e);}};
$('import').onclick=async()=>{try{const f=$('file').files[0];if(!f)throw Error('Selecciona un archivo.');if(f.size>250000)throw Error('Archivo superior a 250 KB.');const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());await submit(f.name,text);}catch(e){report(e);}};
$('filter').onchange=paint;
(async()=>{try{const b=await history();if(b.length)await load(b[0].id);}catch(e){report(e);}})();
$('filename').textContent='Ningún archivo seleccionado';
$('file').onchange=()=>{$('filename').textContent=$('file').files[0]?.name||'Ningún archivo seleccionado';};
