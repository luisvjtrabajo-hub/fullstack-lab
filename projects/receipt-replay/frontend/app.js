const $=s=>document.querySelector(s),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const v2=[{sku:'P-101',quantity:15},{sku:'P-102',quantity:8},{sku:'P-103',quantity:18}];
const actions={received:'Recibida',duplicate:'Reenvío idéntico',conflict:'Conflicto',stale:'Recepción tardía',applied:'Aplicada',apply_duplicate:'Aplicación repetida',apply_stale:'Aplicación antigua rechazada',apply_missing:'Versión no encontrada'};
const labels={applied:'Aplicada',pending:'Pendiente',historical:'Histórica'};
let snapshot=null;
function loadDemo(){$('#version').value=2;$('#payload').value=JSON.stringify(v2,null,2);}
function flash(msg='',error=false){const n=$('#flash');n.textContent=msg;n.className=msg?'flash'+(error?' error':''):'';}
async function api(path,data){const r=await fetch('/api/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const value=await r.json();
 if(value.state){snapshot=value.state;render();flash(value.message,!r.ok);return;}
 if(!r.ok)throw new Error(value.error||'No se pudo completar.');
 return value;}
function date(t){return new Date(t).toLocaleString('es-PE',{dateStyle:'short',timeStyle:'short'});}
function render(){const s=snapshot;$('#latest').textContent='v'+s.latest_version;$('#applied').textContent='v'+s.applied_version;
 $('#diffs').textContent=s.comparison.filter(i=>i.expected!==i.applied).length;$('#status-text').textContent=s.pending?'Pendiente':'Al día';
 $('#compare-status').textContent='Última recibida v'+s.latest_version+' · aplicada v'+s.applied_version+'. Diferencia: esperado menos aplicado.';
 $('#apply').disabled=!s.pending;
 const rows=$('#compare-rows');rows.replaceChildren();for(const i of s.comparison){const tr=el('tr'),cell=el('td');cell.append(el('span',i.expected===i.applied?'Igual':'Diferencia','pill '+(i.expected===i.applied?'ok':'diff')));tr.append(el('td',i.sku),el('td',i.expected??'—'),el('td',i.applied??'—'),el('td',i.difference>0?'+'+i.difference:i.difference),cell);rows.append(tr);}
 const versions=$('#versions');versions.replaceChildren();for(const v of s.versions){const row=el('div',undefined,'event'),info=el('div',undefined,'info');info.append(el('strong','Versión '+v.version),el('small',date(v.received_at)),el('small','SHA-256: '+v.hash.slice(0,16)+'…'));row.append(el('span','v'+v.version,'event-icon'),info,el('span',labels[v.status],'pill '+(v.status==='applied'?'ok':v.status)));versions.append(row);}
 const audit=$('#audit-list');audit.replaceChildren();for(const a of s.audit){const row=el('div',undefined,'event'),info=el('div',undefined,'info');info.append(el('strong',actions[a.action]+' · v'+a.version),el('small',a.detail),el('small',date(a.occurred_at)));row.append(el('span',a.action==='conflict'?'!':'✓','event-icon'),info);audit.append(row);}
}
$('#demo').addEventListener('click',loadDemo);
$('#receipt-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;try{let items;try{items=JSON.parse($('#payload').value);}catch{throw new Error('JSON inválido: revisa los ítems.');}await api('receive',{reference:'REC-DEMO-001',version:Number($('#version').value),items});}catch(e){flash(e.message,true);}finally{b.disabled=false;}});
$('#apply').addEventListener('click',async()=>{if(!snapshot)return;const b=$('#apply');b.disabled=true;try{await api('apply',{version:snapshot.latest_version});}catch(e){flash(e.message,true);b.disabled=!snapshot.pending;}});
loadDemo();api('state').then(s=>{snapshot=s;render();}).catch(e=>flash(e.message,true));
