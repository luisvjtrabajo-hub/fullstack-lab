const $=id=>document.getElementById(id);
const statuses={bot:'Automática',pending:'Pendiente',assigned:'Asignada',closed:'Cerrada'};
const roles={customer:'Cliente ficticio',bot:'FAQ automática',agent:'Agente',system:'Sistema'};
let conversations=[],current=null,agents=[],faqId=null,version=0;
const node=(tag,content,cls)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;if(cls)n.className=cls;return n};
async function api(path,method='GET',data){const r=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(j.error||'Error de conexión.');return j}
const notice=(s,error=false)=>{$('notice').textContent=s;$('notice').className=error?'notice error':'notice'};
function badge(status){return node('span',statuses[status],'badge '+status)}
function list(){
 const filtered=conversations.filter(c=>$('filter').value==='all'||$('filter').value===c.status);
 $('count').textContent=filtered.length+' casos';
 $('list').replaceChildren(...filtered.map(c=>{const b=node('button',undefined,'item');b.type='button';b.setAttribute('aria-pressed',current?.conversation.id===c.id);b.append(node('strong',c.customer),node('small',c.last_message||'Sin mensajes'),badge(c.status));b.onclick=()=>select(c.id);return b}));
 $('metrics').replaceChildren(...[['Pendientes','pending'],['Asignadas','assigned'],['Automáticas','bot'],['Cerradas','closed']].map(([label,status])=>{const m=node('div',undefined,'metric');m.append(node('span',label),node('strong',String(conversations.filter(c=>c.status===status).length)));return m}));
}
function controls(){
 const c=current?.conversation,assigned=c?.status==='assigned',pending=c?.status==='pending',closed=!c||c.status==='closed';
 $('claim').disabled=!pending;$('close').disabled=!assigned||$('agent').value!==c?.agent;
 $('query').disabled=closed;$('incoming').querySelector('button').disabled=closed;
 $('response').disabled=!assigned||$('agent').value!==c?.agent;$('reply').querySelector('button').disabled=$('response').disabled;
 $('rules').textContent=closed?'Conversación cerrada; no admite nuevos mensajes.':pending?'Derivación pendiente: no habrá más respuestas automáticas.':assigned?'Solo el agente responsable puede responder o cerrar.':'Coincidencia FAQ exacta: si no coincide, se deriva una sola vez.';
}
function render(){
 const c=current?.conversation;$('customer').textContent=c?.customer||'Elige una conversación';$('owner').textContent=c?.agent?'Responsable: '+c.agent:'Sin agente asignado';
 $('status').textContent=c?statuses[c.status]:'';$('status').className='badge '+(c?.status||'');
 $('messages').replaceChildren(...(current?.messages||[]).map(m=>{const el=node('article',undefined,'message '+m.role);el.append(node('strong',roles[m.role]),node('p',m.body),node('small',new Intl.DateTimeFormat('es-PE',{hour:'2-digit',minute:'2-digit'}).format(new Date(m.created))));return el}));$('messages').scrollTop=$('messages').scrollHeight;
 controls();list();
}
async function refresh(){const data=await api('/api/conversations');conversations=data.conversations;if(!agents.length){agents=data.agents;$('agent').replaceChildren(...agents.map(a=>{const o=node('option',a);o.value=a;return o}))}list()}
async function select(id){const request=++version;try{const data=await api('/api/conversations/'+id);if(request!==version)return;current=data;if(data.conversation.agent)$('agent').value=data.conversation.agent;render()}catch(e){notice(e.message,true)}}
async function action(action,data,clear){
 if(!current)return;const id=current.conversation.id;try{const result=await api('/api/conversations/'+id+'/'+action,'POST',data);
 await refresh();if(current?.conversation.id===id){current=result;if(result.conversation.agent)$('agent').value=result.conversation.agent;if(clear)$(clear).value='';render()}notice('Cambio guardado.');
 }catch(e){notice(e.message,true)}
}
function editFAQ(faq){faqId=faq?.id||null;$('faq-question').value=faq?.question||'';$('faq-answer').value=faq?.answer||'';$('faq-error').textContent='';$('faq-dialog').showModal()}
async function loadFAQs(){const {faqs}=await api('/api/faqs');$('faqs').replaceChildren(...faqs.map(f=>{const item=node('div',undefined,'faq');const edit=node('button','Editar','secondary');edit.onclick=()=>editFAQ(f);item.append(node('strong',f.question),node('p',f.answer),edit);return item}))}
$('filter').onchange=list;$('agent').onchange=controls;
$('claim').onclick=()=>action('claim',{agent:$('agent').value});
$('close').onclick=()=>action('close',{agent:$('agent').value});
$('incoming').onsubmit=e=>{e.preventDefault();action('receive',{message:$('query').value},'query')};
$('reply').onsubmit=e=>{e.preventDefault();action('reply',{agent:$('agent').value,message:$('response').value},'response')};
$('new').onclick=()=>{$('new-form').reset();$('new-error').textContent='';$('new-dialog').showModal()};
document.querySelectorAll('.dismiss').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('new-form').onsubmit=async e=>{e.preventDefault();e.submitter.disabled=true;try{const result=await api('/api/conversations','POST',{customer:$('new-customer').value});$('new-dialog').close();$('filter').value='all';await refresh();await select(result.conversation.id)}catch(e){$('new-error').textContent=e.message}finally{e.submitter.disabled=false}};
$('add-faq').onclick=()=>editFAQ();
$('faq-form').onsubmit=async e=>{e.preventDefault();e.submitter.disabled=true;try{await api('/api/faqs'+(faqId?'/'+faqId:''),faqId?'PATCH':'POST',{question:$('faq-question').value,answer:$('faq-answer').value});$('faq-dialog').close();await loadFAQs();notice('FAQ actualizada.')}catch(e){$('faq-error').textContent=e.message}finally{e.submitter.disabled=false}};
(async()=>{try{await Promise.all([refresh(),loadFAQs()]);if(conversations.length)await select(conversations.find(c=>c.status==='pending')?.id||conversations[0].id);else render()}catch(e){notice(e.message,true)}})();
