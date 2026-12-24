const $=id=>document.getElementById(id);
const state={services:[],selectedService:null,selectedTime:null,slots:[],bookings:[]};
const money=value=>new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(value);
const formatDate=value=>value?new Intl.DateTimeFormat('es-PE',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):'Por elegir';
function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el}
async function api(path,options={}){
  const response=await fetch(path,{...options,headers:{'Content-Type':'application/json',...options.headers}});
  const json=await response.json();if(!response.ok)throw new Error(json.error||'No se pudo completar la solicitud.');return json;
}
function notice(text,kind='success'){$('notice').textContent=text;$('notice').className=kind}
function renderServices(){
  $('services').replaceChildren(...state.services.map(s=>{
    const b=node('button',undefined,'service');b.type='button';b.setAttribute('aria-pressed',s.id===state.selectedService);
    const content=node('span');content.append(node('strong',s.name),node('small',s.description+' · '+s.duration+' min'));b.append(node('span',s.icon,'icon'),content,node('b',money(s.price)));
    b.addEventListener('click',()=>{state.selectedService=s.id;renderServices();renderSummary()});return b;
  }));
}
function renderSlots(){
  $('slots').replaceChildren(...state.slots.map(slot=>{
    const b=node('button',slot.time,'slot');b.type='button';b.disabled=!slot.available;b.setAttribute('aria-pressed',slot.time===state.selectedTime);
    b.addEventListener('click',()=>{state.selectedTime=slot.time;renderSlots();renderSummary()});return b
  }));$('availability').textContent=state.slots.filter(s=>s.available).length+' libres';
}
function renderSummary(){
  const svc=state.services.find(s=>s.id===state.selectedService);const dl=node('dl');
  for(const [title,detail] of [['Servicio',svc?.name||'Por elegir'],['Fecha',formatDate($('date').value)],['Hora',state.selectedTime||'Por elegir'],['Duración',svc?svc.duration+' minutos':'—']]) dl.append(node('dt',title),node('dd',detail));
  const total=node('div',undefined,'total');total.append(node('span','Valor referencial'),node('strong',svc?money(svc.price):'—'));$('summary').replaceChildren(dl,node('hr'),total);
}
function renderBookings(){
  const active=state.bookings.filter(b=>b.status==='active').length;$('count').textContent=active+' activas';
  $('bookings').replaceChildren(...state.bookings.map(b=>{
    const tr=node('tr');for(const t of [b.customer,b.service_name,formatDate(b.date)+' · '+b.time])tr.append(node('td',t));
    const status=node('td');status.append(node('span',b.status==='active'?'Activa':'Cancelada','badge '+b.status));tr.append(status);
    const action=node('td');if(b.status==='active'){const cancel=node('button','Cancelar','cancel');cancel.type='button';cancel.addEventListener('click',async()=>{
      if(!confirm('¿Cancelar la reserva de '+b.customer+'?'))return;
      cancel.disabled=true;try{await api('/api/bookings/'+b.id+'/cancel',{method:'POST'});notice('Reserva cancelada. El horario está disponible nuevamente.');await refreshBookings();await refreshSlots()}catch(e){notice(e.message,'error');cancel.disabled=false}
    });action.append(cancel)}else action.textContent='—';tr.append(action);return tr
  }));
  if(!state.bookings.length){const tr=node('tr');const cell=node('td','Todavía no hay reservas.');cell.colSpan=5;tr.append(cell);$('bookings').append(tr)}
}
let slotRequest=0;
async function refreshSlots(){
  const request=++slotRequest;const desired=$('date').value;state.selectedTime=null;state.slots=[];renderSlots();renderSummary();
  try{const data=await api('/api/availability?date='+encodeURIComponent(desired));if(request!==slotRequest)return;state.slots=data.slots;renderSlots();renderSummary()}catch(e){if(request===slotRequest)notice(e.message,'error')}
}
async function refreshBookings(){state.bookings=(await api('/api/bookings')).bookings;renderBookings()}
$('date').addEventListener('change',refreshSlots);
$('book-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!state.selectedService||!state.selectedTime){notice('Selecciona un servicio y un horario disponible.','error');return}
  const body={service:state.selectedService,date:$('date').value,time:state.selectedTime,customer:$('customer').value};
  $('submit').disabled=true;
  try{
    const {booking}=await api('/api/bookings',{method:'POST',body:JSON.stringify(body)});
    $('customer').value='';notice('¡Reserva confirmada! '+booking.service_name+' · '+formatDate(booking.date)+' a las '+booking.time+'.');
    await refreshBookings();await refreshSlots();
  }catch(err){notice(err.message,'error');await refreshSlots()}finally{$('submit').disabled=false}
});
(async()=>{try{
  const data=await api('/api/services');state.services=data.services;state.selectedService=state.services[0]?.id;
  const max=new Date(data.today+'T12:00:00Z');max.setUTCDate(max.getUTCDate()+13);$('date').min=data.today;$('date').max=max.toISOString().slice(0,10);
  const tomorrow=new Date(data.today+'T12:00:00Z');tomorrow.setUTCDate(tomorrow.getUTCDate()+1);$('date').value=tomorrow.toISOString().slice(0,10);
  renderServices();renderSummary();await Promise.all([refreshSlots(),refreshBookings()]);
}catch(e){notice(e.message,'error')}})();
