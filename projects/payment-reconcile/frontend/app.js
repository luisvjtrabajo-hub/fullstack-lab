const $=s=>document.querySelector(s),el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const labels={matched:'Conciliado',difference:'Diferencia',missing_settlement:'Sin liquidación',missing_transaction:'Sin transacción',resolved:'Resuelto'};
let pairs=[],audits=[],selected='';
const currency=cents=>cents===null?'—':new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(cents/100);
async function api(path,data){const response=await fetch('/api/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const value=await response.json();if(!response.ok)throw new Error(value.error||'Error inesperado');return value;}
function notice(text,isError=false){const n=$('#notice');n.textContent=text;n.className=text?'notice'+(isError?' error':''):'';}
function refreshMetrics(){
 $('#total').textContent=pairs.length;$('#matched').textContent=pairs.filter(p=>p.status==='matched').length;
 $('#pending').textContent=pairs.filter(p=>!['matched','resolved'].includes(p.status)).length;
 $('#amount').textContent=currency(pairs.reduce((sum,p)=>sum+(p.transaction_cents||0),0));
}
function pairRows(){
 const filter=$('#filter').value,rows=$('#pairs');rows.replaceChildren();const filtered=pairs.filter(p=>filter==='all'||(filter==='pending'?!['matched','resolved'].includes(p.status):p.status===filter));
 for(const p of filtered){const row=el('tr'),ref=el('td'),transaction=el('td',undefined,'money'),settlement=el('td',undefined,'money'),state=el('td'),action=el('td');
  ref.append(el('strong',p.ref));transaction.append(el('strong',currency(p.transaction_cents)));if(p.transaction_date)transaction.append(el('small',p.transaction_date));
  settlement.append(el('strong',currency(p.settlement_cents)));if(p.settlement_date)settlement.append(el('small',p.settlement_date));
  state.append(el('span',labels[p.status],'pill '+p.status));
  if(!['matched','resolved'].includes(p.status)){const button=el('button','Resolver','secondary');button.type='button';button.addEventListener('click',()=>openResolution(p.ref));action.append(button);}else if(p.resolution){action.append(el('small',p.resolution.reason));}else action.textContent='—';
  row.append(ref,transaction,settlement,el('td',currency(p.difference_cents),'money'),state,action);rows.append(row);}
 if(!filtered.length){const tr=el('tr'),td=el('td','No hay registros para este filtro.','empty');td.colSpan=6;tr.append(td);rows.append(tr);}$('#count').textContent='Mostrando '+filtered.length+' de '+pairs.length+' referencias';
}
function auditRows(){const list=$('#audit-list');list.replaceChildren();if(!audits.length)list.append(el('p','Todavía no hay resoluciones.','empty'));
 for(const a of audits){const div=el('div',undefined,'audit-row'),ref=el('div'),info=el('div');ref.append(el('strong',a.ref),el('time',new Date(a.resolved_at).toLocaleString('es-PE')));info.append(el('p',a.reason),el('small',labels[a.previous_status]+' · '+currency(a.transaction_cents)+' / '+currency(a.settlement_cents),'muted'));div.append(ref,info);list.append(div);}
}
async function refresh(){[pairs,audits]=await Promise.all([api('pairs'),api('audit')]);refreshMetrics();pairRows();auditRows();}
const dialog=$('#resolve-dialog');
function openResolution(ref){selected=ref;$('#selected-ref').textContent=ref;$('#resolve-form').reset();$('#dialog-error').textContent='';dialog.showModal();}
$('#close').addEventListener('click',()=>dialog.close());$('#filter').addEventListener('change',pairRows);
$('#import-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button'),data=new FormData(form);
 button.disabled=true;try{const f=data.get('file');if(!f?.size||f.size>250000)throw new Error('Selecciona un CSV de hasta 250 KB.');const summary=await api('import',{source:data.get('source'),csv:await f.text()});form.querySelector('input').value='';notice('Importación completa: '+summary.inserted+' nuevos, '+summary.repeated+' ya registrados.');try{await refresh();}catch{notice('Importado; no se pudo actualizar la vista. Recarga la página.',true);}}catch(err){notice(err.message,true);}finally{button.disabled=false;}});
$('#resolve-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector('.primary');b.disabled=true;
 try{await api('resolve',{reference:selected,reason:new FormData(form).get('reason')});dialog.close();notice('Resolución registrada y auditada.');try{await refresh();}catch{notice('Resolución registrada; recarga para actualizar la vista.',true);}}catch(err){$('#dialog-error').textContent=err.message;}finally{b.disabled=false;}});
refresh().catch(err=>notice(err.message,true));
