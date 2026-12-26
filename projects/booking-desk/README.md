# Booking Desk

Demostración full stack de una agenda de citas de servicios profesionales, con interfaz en español, API HTTP y persistencia real en SQLite. Construida con asistencia de IA para un laboratorio de portafolio técnico. Los datos son simulados y no representan clientes, empresas ni servicios reales.

## Funcionalidades

- Tres servicios de ejemplo y precios referenciales en soles.
- Selección de día y hora dentro de una ventana de 14 días (horario de Lima).
- Registro y cancelación de citas; la disponibilidad se recalcula.
- Protección contra doble reserva incluso ante solicitudes simultáneas, mediante índice único parcial de SQLite para reservas activas.
- Panel de reservas con estado y conteo de citas activas.
- Interfaz adaptable, navegación por teclado, validación de entradas y avisos de errores/confirmaciones.

## Stack

Node.js 24 (HTTP y módulo integrado `node:sqlite`), SQLite y frontend HTML5/CSS3/JavaScript (ES Modules). No necesita paquetes externos, compilación, tokens ni credenciales.

## Ejecutar

Desde esta carpeta, con Node.js 24 instalado:

```sh
npm start
```

Abre http://127.0.0.1:3000. La carpeta `data/` y la base SQLite se crean en la primera ejecución, con dos citas ficticias para mañana. Se puede usar `PORT=3001` y `DB_PATH=/ruta/a/demo.sqlite` en entornos POSIX para personalizar el puerto y archivo. En Windows, PowerShell: `$env:PORT='3001'; npm start`.

Para reiniciar la demo, detén el servidor y elimina únicamente el archivo de base de datos generado de la demo; no borres bases de datos que tengan información que quieras conservar.

## Arquitectura

- `frontend/`: interfaz web que consume la API vía fetch.
- `backend/server.js`: servidor HTTP, rutas REST y archivos estáticos.
- `backend/store.js`: reglas de negocio, validación y persistencia.
- `test/booking.test.js`: pruebas de base de datos y rutas HTTP.

### API

| Método | Endpoint | Función |
| --- | --- | --- |
| GET | /api/services | Servicios y fecha local |
| GET | /api/availability?date=AAAA-MM-DD | Horarios y disponibilidad |
| GET | /api/bookings | Registro de reservas |
| POST | /api/bookings | Crea reserva (service, date, time, customer) |
| POST | /api/bookings/:id/cancel | Cancela una reserva |

Los errores de validación devuelven HTTP 400; una colisión de agenda devuelve HTTP 409; un identificador desconocido devuelve HTTP 404.

### Datos

Servicios: identificador, nombre, descripción, duración, tarifa y símbolo. Reservas: UUID, referencia al servicio, día, hora, cliente ficticio, estado y fecha de creación. Un índice único parcial en (date,time) para status='active' impide dos citas activas en un mismo horario.

## Pruebas

```sh
npm test
```

Pruebas automatizadas: exclusión de doble reserva incluso entre servicios, disponibilidad tras cancelar, persistencia al reabrir la base, validaciones de datos, servicio de la interfaz y los recursos web, flujo API con dos solicitudes concurrentes y códigos HTTP esperados.

## Limitaciones

Demo de un solo recurso (una agenda para todos los servicios, duración fija de 30 minutos). Horarios ficticios, zona de Lima UTC-5, sin festivos, feriados ni reglas de disponibilidad avanzada. El panel no requiere autenticación: no la despliegues como aplicación de producción sin roles, autorización, autenticación, protección de datos, auditoría, HTTPS y controles de abuso apropiados. No hay pagos, comunicaciones ni integraciones externas. Evita registrar información personal; usa nombres inventados.


## Captura y prueba funcional

![Agenda de reservas — captura de la ejecución local](capturas/pantalla.jpg)

Verificación en Chromium: Selección de servicio y horario, reserva ficticia y cancelación confirmada; se comprobó el estado cancelado. También se comprobó el ancho de página a 375 px sin desbordamiento horizontal del documento. No equivale a pruebas en un dispositivo físico. Captura con datos ficticios; demo construida con asistencia de IA.
