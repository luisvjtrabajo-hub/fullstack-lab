import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const text=(v,max,label)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw new HttpError(400,label+' debe tener entre 1 y '+max+' caracteres.');return v.trim()};
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const agents=['Agente Norte','Agente Sur'];
export function openStore(path,{seed=true,clock=()=>new Date().toISOString()}={}){
 const db=new DatabaseSync(path);
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS faqs(id TEXT PRIMARY KEY,question TEXT NOT NULL,normalized TEXT NOT NULL UNIQUE,answer TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS conversations(id TEXT PRIMARY KEY,customer TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('bot','pending','assigned','closed')),agent TEXT,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,conversation_id TEXT NOT NULL REFERENCES conversations(id),role TEXT NOT NULL CHECK(role IN ('customer','bot','agent','system')),body TEXT NOT NULL,created TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS conversation_messages ON messages(conversation_id);
 `);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}}
 const get=db.prepare('SELECT * FROM conversations WHERE id=?');
 const exists=id=>{const c=get.get(id);if(!c)throw new HttpError(404,'Conversación no encontrada.');return c};
 function push(id,role,body){const at=clock();db.prepare('INSERT INTO messages VALUES(?,?,?,?,?)').run(randomUUID(),id,role,body,at);db.prepare('UPDATE conversations SET updated=? WHERE id=?').run(at,id)}
 function details(id){return {conversation:exists(id),messages:db.prepare('SELECT * FROM messages WHERE conversation_id=? ORDER BY rowid').all(id)}}
 function addFAQ(input,id){
  const question=text(input?.question,160,'Pregunta'),answer=text(input?.answer,500,'Respuesta aprobada'),normalized=norm(question);
  if(!normalized)throw new HttpError(400,'Pregunta sin palabras reconocibles.');
  try{
   if(id){if(!db.prepare('SELECT 1 FROM faqs WHERE id=?').get(id))throw new HttpError(404,'FAQ no encontrada.');db.prepare('UPDATE faqs SET question=?,normalized=?,answer=? WHERE id=?').run(question,normalized,answer,id)}
   else{id=randomUUID();db.prepare('INSERT INTO faqs VALUES(?,?,?,?)').run(id,question,normalized,answer)}
  }catch(e){if(e.message.includes('UNIQUE constraint failed'))throw new HttpError(409,'Ya existe esta pregunta.');throw e}
  return db.prepare('SELECT id,question,answer FROM faqs WHERE id=?').get(id);
 }
 function create(customer){const name=text(customer,80,'Nombre ficticio'),id=randomUUID(),at=clock();db.prepare('INSERT INTO conversations VALUES(?,?,?,NULL,?,?)').run(id,name,'bot',at,at);return details(id)}
 function receive(id,input){const msg=text(input,500,'Consulta');return tx(()=>{
  const c=exists(id);if(c.status==='closed')throw new HttpError(409,'La conversación está cerrada.');
  push(id,'customer',msg);
  if(c.status==='bot'){
   const faq=db.prepare('SELECT answer FROM faqs WHERE normalized=?').get(norm(msg));
   if(faq)push(id,'bot',faq.answer);
   else {db.prepare("UPDATE conversations SET status='pending' WHERE id=?").run(id);push(id,'system','Consulta no reconocida. Derivada una sola vez a atención humana.')}
  }
  return details(id)
 })}
 function claim(id,agent){if(!agents.includes(agent))throw new HttpError(400,'Agente ficticio inválido.');return tx(()=>{
  const c=exists(id);if(c.status!=='pending')throw new HttpError(409,'Solo se puede tomar una conversación pendiente.');
  db.prepare("UPDATE conversations SET status='assigned',agent=? WHERE id=?").run(agent,id);push(id,'system',agent+' tomó la conversación. Respuestas automáticas desactivadas.');return details(id)
 })}
 function agentAction(id,agent,message,close=false){if(!agents.includes(agent))throw new HttpError(400,'Agente ficticio inválido.');const msg=close?'Conversación cerrada por '+agent+'.':text(message,500,'Respuesta');
  return tx(()=>{const c=exists(id);if(c.status!=='assigned'||c.agent!==agent)throw new HttpError(409,'La conversación debe estar asignada a este agente.');
   if(close)db.prepare("UPDATE conversations SET status='closed' WHERE id=?").run(id);
   push(id,close?'system':'agent',msg);return details(id)
  })
 }
 if(seed&&!db.prepare('SELECT 1 FROM faqs LIMIT 1').get()){
  addFAQ({question:'¿Cuál es el horario?',answer:'Atendemos de lunes a viernes, de 09:00 a 18:00.'});
  addFAQ({question:'¿Cómo reservar?',answer:'Puedes solicitar una cita e indicar el servicio y el día que prefieres.'});
  addFAQ({question:'¿Aceptan tarjeta?',answer:'Esta demo no realiza pagos. En un servicio real se informaría el método habilitado.'});
 }
 if(seed&&!db.prepare('SELECT 1 FROM conversations LIMIT 1').get()){
  let id=create('Cliente Demo Alba').conversation.id;receive(id,'Necesito modificar un pedido especial.');
  id=create('Cliente Demo Bruno').conversation.id;receive(id,'¿Cuál es el horario?');
  id=create('Cliente Demo Cora').conversation.id;receive(id,'¿Pueden revisar mi caso?');claim(id,'Agente Sur');agentAction(id,'Agente Sur','Hola, revisaré tu solicitud de ejemplo.');
 }
 return {close(){db.close()}, agents, details,create,receive,claim,agentAction,addFAQ,faqs(){return db.prepare('SELECT id,question,answer FROM faqs ORDER BY rowid').all()},list(){return db.prepare('SELECT c.*,(SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY rowid DESC LIMIT 1) AS last_message FROM conversations c ORDER BY updated DESC,rowid DESC').all()}}
}
