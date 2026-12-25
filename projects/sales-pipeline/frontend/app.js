const $=id=>document.getElementById(id);
const state={stages:[],all:[],visible:[],current:null};
const money=c=>new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(c/100);
const date=v=>new Intl.DateTimeFormat('es-PE',{dateStyle:'short',timeStyle:'short'}).format(new Date(v));
const kinds={created:'Creación',stage:'Cambio de etapa',note:'Nota',call:'Llamada',meeting:'Reunión',email:'Correo'};
function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el}
async function api(path,options={}){
 const response=await fetch(path,{...options,headers:{'Content-Type':'application/json',...options.headers}});
 const json=await response.json();if(!response.ok)throw new Error(json.error||'Error de conexión.');return json
}
function notice(message,kind='ok'){$('notice').textContent=message;$('notice').className=kind}
function setOptions(target,all=false){const options=state.stages.map(s=>{const opt=node('option',s.name);opt.value=s.id;return opt});
 if(all){const opt=node('option','Todas');opt.value='all';options.unshift(opt)}target.replaceChildren(...options)}
function metrics(){
 const open=state.all.filter(l=>!['won','lost'].includes(l.stage)),won=state.all.filter(l=>l.stage==='won');
 const rows=[['Prospectos',String(state.all.length)],['Oportunidades abiertas',String(open.length)],['Valor abierto',money(open.reduce((sum,l)=>sum+l.amount,0))],['Valor ganado',money(won.reduce((sum,l)=>sum+l.amount,0))]];
 $('metrics').replaceChildren(...rows.map(([label,val],i)=>{const item=node('div',undefined,'metric '+(i===3?'accent':''));item.append(node('span',label),node('strong',val));return item}))
}
function board(){
 $('board').replaceChildren(...state.stages.filter(s=>$('filter').value==='all'||$('filter').value===s.id).map(s=>{
  const leads=state.visible.filter(l=>l.stage===s.id);
  const col=node('section',undefined,'column '+s.id);const head=node('div',undefined,'column-head');
  head.append(node('span','','dot'),node('strong',s.name),node('b',String(leads.length)));col.append(head,node('p',money(leads.reduce((sum,l)=>sum+l.amount,0)),'value'));
  for(const l of leads){
   const card=node('button',undefined,'lead');card.type='button';
   card.append(node('strong',l.company),node('small',l.name+' · '+l.service),node('span',money(l.amount)),node('em',l.activity_count+' registros de actividad'));
   card.addEventListener('click',()=>openDetail(l.id));col.append(card);
  }
  if(!leads.length)col.append(node('p','Sin prospectos','empty'));return col
 }))
}
let req=0;
async function load(){
 const version=++req,query=$('query').value,stage=$('filter').value;
 try{
  const all=await api('/api/leads');
  const selected=query||stage!=='all'?await api('/api/leads?'+new URLSearchParams({q:query,stage})):all;
  if(version!==req)return;state.all=all.leads;state.visible=selected.leads;metrics();board()
 }catch(e){if(version===req)notice(e.message,'error')}
}
function showDetails(data){
 state.current=data.lead.id;$('detail-name').textContent=data.lead.name;$('detail-company').textContent=data.lead.company;
 $('detail-summary').replaceChildren(node('div',money(data.lead.amount),'detail-amount'),node('p',data.lead.service));
 $('detail-stage').value=data.lead.stage;
 $('activity-list').replaceChildren(...data.activities.map(a=>{const row=node('li');row.append(node('strong',kinds[a.kind]),node('small',date(a.created_at)),node('p',a.note));return row}))
}
async function openDetail(id){
 if($('detail-dialog').open)return;
 try{const data=await api('/api/leads/'+id);if($('detail-dialog').open)return;$('detail-error').textContent='';$('activity-form').reset();showDetails(data);$('detail-dialog').showModal()}catch(e){notice(e.message,'error')}
}
document.querySelectorAll('.dismiss').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
$('show-new').addEventListener('click',()=>{$('new-form').reset();$('form-error').textContent='';$('new-dialog').showModal()});
$('query').addEventListener('input',load);$('filter').addEventListener('change',load);
$('new-form').addEventListener('submit',async e=>{
 e.preventDefault();const button=e.submitter;button.disabled=true;$('form-error').textContent='';
 try{
  const payload={name:$('name').value,company:$('company').value,service:$('service').value,amount:Math.round(Number($('amount').value)*100)};
  await api('/api/leads',{method:'POST',body:JSON.stringify(payload)});
  $('new-dialog').close();$('query').value='';$('filter').value='all';notice('Prospecto registrado.');await load()
 }catch(err){$('form-error').textContent=err.message}finally{button.disabled=false}
});
$('stage-form').addEventListener('submit',async e=>{
 e.preventDefault();const id=state.current;const button=e.submitter;button.disabled=true;$('detail-error').textContent='';
 try{await api('/api/leads/'+id+'/stage',{method:'PATCH',body:JSON.stringify({stage:$('detail-stage').value})});
 const data=await api('/api/leads/'+id);if(state.current===id&&$('detail-dialog').open)showDetails(data);
 notice('Etapa actualizada.');await load()}catch(err){$('detail-error').textContent=err.message}finally{button.disabled=false}
});
$('activity-form').addEventListener('submit',async e=>{
 e.preventDefault();const id=state.current;const button=e.submitter;button.disabled=true;$('detail-error').textContent='';
 try{const data=await api('/api/leads/'+id+'/activities',{method:'POST',body:JSON.stringify({kind:$('activity-kind').value,note:$('activity-note').value})});
 if(state.current===id&&$('detail-dialog').open){showDetails(data);$('activity-form').reset()}notice('Actividad registrada.');await load()}catch(err){$('detail-error').textContent=err.message}finally{button.disabled=false}
});
(async()=>{try{state.stages=(await api('/api/stages')).stages;setOptions($('filter'),true);setOptions($('detail-stage'));await load()}catch(e){notice(e.message,'error')}})();
