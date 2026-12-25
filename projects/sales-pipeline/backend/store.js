import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

export const STAGES = [
  {id:'new',name:'Nuevo'},
  {id:'contact',name:'Contactado'},
  {id:'proposal',name:'Propuesta'},
  {id:'won',name:'Ganado'},
  {id:'lost',name:'Perdido'}
];
export class HttpError extends Error {
  constructor(status,message){super(message);this.status=status}
}
const clean=(value,name,max,required=true)=>{
  if(typeof value!=='string')throw new HttpError(400,'Campo inválido: '+name+'.');
  value=value.trim();
  if((required&&!value)||value.length>max)throw new HttpError(400,'Revisa '+name+' (máximo '+max+' caracteres).');
  return value;
};
const getStage=id=>{
  const stage=STAGES.find(s=>s.id===id);
  if(!stage)throw new HttpError(400,'Etapa inválida.');
  return stage;
};
const getAmount=n=>{
  if(!Number.isSafeInteger(n)||n<0||n>1000000000)throw new HttpError(400,'Importe inválido (centavos, de 0 a 1.000.000.000).');
  return n;
};

export function openStore(path,{seed=true,clock=()=>new Date().toISOString()}={}){
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS leads (
    id TEXT PRIMARY KEY,name TEXT NOT NULL,company TEXT NOT NULL,service TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount>=0),stage TEXT NOT NULL CHECK(stage IN ('new','contact','proposal','won','lost')),
    created_at TEXT NOT NULL,updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS activities (
    id TEXT PRIMARY KEY,lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('created','stage','note','call','meeting','email')),
    note TEXT NOT NULL,created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS activity_lead ON activities(lead_id,created_at);
  CREATE INDEX IF NOT EXISTS lead_stage ON leads(stage);`);
  const get=db.prepare('SELECT * FROM leads WHERE id=?');
  const insert=db.prepare('INSERT INTO leads VALUES(?,?,?,?,?,?,?,?)');
  const addActivity=db.prepare('INSERT INTO activities VALUES(?,?,?,?,?)');
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE');
    try {const result=fn();db.exec('COMMIT');return result} catch(e){db.exec('ROLLBACK');throw e}
  }
  function exists(id){const lead=get.get(id);if(!lead)throw new HttpError(404,'Prospecto no encontrado.');return lead}
  function activity(id,kind,note,at=clock()){addActivity.run(randomUUID(),id,kind,note,at)}
  function create(input){
    if(!input||typeof input!=='object')throw new HttpError(400,'Datos inválidos.');
    const name=clean(input.name,'nombre',100), company=clean(input.company,'empresa',100);
    const service=clean(input.service,'servicio',100), amount=getAmount(input.amount);
    return transaction(()=>{
      const id=randomUUID(), at=clock();
      insert.run(id,name,company,service,amount,'new',at,at);
      activity(id,'created','Prospecto creado.',at);
      return get.get(id);
    });
  }
  function move(id,stage){
    const target=getStage(stage);
    return transaction(()=>{
      const lead=exists(id);
      if(lead.stage===target.id)return lead;
      const at=clock();
      db.prepare('UPDATE leads SET stage=?,updated_at=? WHERE id=?').run(target.id,at,id);
      activity(id,'stage',getStage(lead.stage).name+' → '+target.name,at);
      return get.get(id);
    });
  }
  if(seed&&!db.prepare('SELECT 1 FROM leads LIMIT 1').get()){
    const examples=[
      ['Persona Demo A','Proyecto Faro','Sitio corporativo',280000,'new'],
      ['Persona Demo B','Proyecto Brisa','Catálogo digital',160000,'contact'],
      ['Persona Demo C','Proyecto Olivo','Reserva online',450000,'proposal'],
      ['Persona Demo D','Proyecto Prisma','Integración API',590000,'won'],
      ['Persona Demo E','Proyecto Luna','Portal de clientes',340000,'lost'],
      ['Persona Demo F','Proyecto Nube','Panel de control',380000,'proposal']
    ];
    for(const [name,company,service,amount,stage] of examples){const lead=create({name,company,service,amount});move(lead.id,stage)}
  }
  return {
    close(){db.close()},
    list({q='',stage='all'}={}){
      if(stage!=='all')getStage(stage);
      q=clean(q,'búsqueda',120,false).toLowerCase();
      // Substring matching treats %, _ and other characters literally (no SQL LIKE interpolation).
      return db.prepare(`SELECT l.*,(SELECT COUNT(*) FROM activities a WHERE a.lead_id=l.id) AS activity_count
        FROM leads l WHERE (?='all' OR l.stage=?) ORDER BY l.updated_at DESC,l.id`).all(stage,stage)
        .filter(l=>!q||[l.name,l.company,l.service].some(v=>v.toLowerCase().includes(q)));
    },
    create, move,
    details(id){
      return {lead:exists(id),activities:db.prepare('SELECT * FROM activities WHERE lead_id=? ORDER BY created_at DESC,rowid DESC').all(id)};
    },
    record(id,input){
      if(!input||typeof input!=='object'||!['note','call','meeting','email'].includes(input.kind))throw new HttpError(400,'Tipo de actividad inválido.');
      const note=clean(input.note,'detalle',500);
      return transaction(()=>{
        exists(id);const at=clock();activity(id,input.kind,note,at);db.prepare('UPDATE leads SET updated_at=? WHERE id=?').run(at,id);
        return this.details(id);
      });
    }
  }
}
