import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

export class BookingError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const TZ = 'America/Lima';
const TIME_FORMAT = new Intl.DateTimeFormat('en-CA', {timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'});
const HOURS = ['09:00','09:30','10:00','10:30','11:00','11:30','14:00','14:30','15:00','15:30','16:00','16:30'];
const services = [
  ['consult','Consulta inicial','Orientación y diagnóstico de necesidades',30,45,'C'],
  ['follow','Sesión de seguimiento','Revisión de avances y próximos pasos',30,35,'S'],
  ['advice','Asesoría personalizada','Una sesión enfocada en tus objetivos',30,65,'A']
];
export const day = (now = new Date()) => TIME_FORMAT.format(now);
export function addDays(date, n) {
  const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10);
}
function validDate(date, now) {
  const today = day(now);
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > addDays(today,13) ||
      Number.isNaN(Date.parse(date)) || new Date(date+'T12:00:00Z').toISOString().slice(0,10) !== date) {
    throw new BookingError(400,'Elige una fecha dentro de los próximos 14 días.');
  }
}
function future(date,time,now) { return new Date(date+'T'+time+':00-05:00') > now; }
export function createStore(path, {now=()=>new Date(), seed=true}={}) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS services (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, duration INTEGER NOT NULL, price INTEGER NOT NULL, icon TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, service TEXT NOT NULL REFERENCES services(id), date TEXT NOT NULL, time TEXT NOT NULL, customer TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','cancelled')), created_at TEXT NOT NULL);
  CREATE UNIQUE INDEX IF NOT EXISTS unique_slot ON bookings(date,time) WHERE status='active';`);
  const insertService=db.prepare('INSERT OR IGNORE INTO services VALUES(?,?,?,?,?,?)');
  for(const s of services) insertService.run(...s);
  if(seed && !db.prepare('SELECT 1 FROM bookings LIMIT 1').get()) {
    const insert=db.prepare('INSERT INTO bookings VALUES(?,?,?,?,?,?,?)');
    insert.run(randomUUID(),'consult',addDays(day(now()),1),'09:30','Cliente de ejemplo 01','active',now().toISOString());
    insert.run(randomUUID(),'follow',addDays(day(now()),1),'14:00','Cliente de ejemplo 02','active',now().toISOString());
  }
  const getBooking=db.prepare(`SELECT b.*,s.name AS service_name,s.price FROM bookings b JOIN services s ON b.service=s.id WHERE b.id=?`);
  const getService=db.prepare('SELECT * FROM services WHERE id=?');
  return {
    close(){db.close()},
    services(){return db.prepare('SELECT * FROM services ORDER BY price').all()},
    today(){return day(now())},
    slots(date){
      validDate(date,now()); 
      const busy=new Set(db.prepare("SELECT time FROM bookings WHERE date=? AND status='active'").all(date).map(x=>x.time));
      return HOURS.map(time=>({time,available:future(date,time,now())&&!busy.has(time)}));
    },
    bookings(){return db.prepare(`SELECT b.*,s.name AS service_name,s.price FROM bookings b JOIN services s ON b.service=s.id ORDER BY date,time,created_at`).all()},
    book(input) {
      if(!input || typeof input !== 'object') throw new BookingError(400,'Datos inválidos.');
      const {service,date,time}=input; const customer=typeof input.customer==='string'?input.customer.trim():'';
      if(typeof service!=='string'||!getService.get(service)) throw new BookingError(400,'Selecciona un servicio válido.');
      validDate(date,now());
      if(!HOURS.includes(time)||!future(date,time,now())) throw new BookingError(400,'Horario inválido o ya transcurrido.');
      if(customer.length<2||customer.length>80) throw new BookingError(400,'Escribe un nombre de ejemplo de 2 a 80 caracteres.');
      const id=randomUUID();
      try {
        db.prepare('INSERT INTO bookings VALUES(?,?,?,?,?,?,?)').run(id,service,date,time,customer,'active',now().toISOString());
      } catch(e) {
        if(e.message.includes('UNIQUE constraint failed')) throw new BookingError(409,'Este horario acaba de ocuparse. Elige otro.');
        throw e;
      }
      return getBooking.get(id);
    },
    cancel(id){
      const b=getBooking.get(id); if(!b) throw new BookingError(404,'Reserva no encontrada.');
      db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(id);
      return getBooking.get(id);
    }
  };
}
