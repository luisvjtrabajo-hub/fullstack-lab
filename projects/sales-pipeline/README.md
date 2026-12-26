# Sales Pipeline

CRM comercial ligero de demostración: organiza prospectos, visualiza el pipeline y registra actividades. Es una aplicación full stack original creada con asistencia de IA. La información precargada es totalmente ficticia y no representa empresas ni clientes reales.

## Funcionalidades

- Tablero por etapas: Nuevo, Contactado, Propuesta, Ganado y Perdido.
- Registro de prospectos con nombre, proyecto, servicio y valor estimado en PEN.
- Búsqueda textual por nombre, empresa o servicio, y filtro por etapa.
- Detalle de oportunidad con movimiento entre etapas y un historial automático de cambios.
- Registro manual de notas, llamadas, reuniones o correos (solamente registros locales, no envíos ni comunicaciones).
- Indicadores de cantidad, oportunidades abiertas, valor abierto y valor ganado. Los indicadores globales no cambian al filtrar la vista.
- Interfaz responsive en español, diálogos y navegación con teclado. Persistencia SQLite y validaciones del backend.

## Stack

Node.js 24 (HTTP, test runner y módulo integrado `node:sqlite`), SQLite y frontend HTML5/CSS3/JavaScript con módulos ES. Sin paquetes externos ni build. Node.js 24 es necesario para ejecutar este proyecto con la API SQLite integrada.

## Ejecutar

Desde esta carpeta con Node.js 24:

```sh
npm start
```

Abre http://127.0.0.1:3000. La primera ejecución crea `data/sales.sqlite` y seis prospectos ficticios con historial inicial. Para escoger puerto y base de datos en POSIX: `PORT=3001 DB_PATH=/ruta/a/demo.sqlite npm start`. En PowerShell: `$env:PORT='3001'; npm start`.

Para hacer una demo sin persistir archivos, usa `DB_PATH=:memory: npm start` en POSIX. No registres datos personales o sensibles reales.

## Arquitectura

- `frontend/index.html`, `styles.css`, `app.js`: UI estática con consumo de API a través de fetch.
- `backend/server.js`: servidor REST, recursos estáticos y respuestas de error.
- `backend/store.js`: reglas de negocio, persistencia y transacciones SQLite.
- `test/pipeline.test.js`: pruebas de persistencia, validación e integración HTTP.

### Endpoints

| Método | Ruta | Uso |
|---|---|---|
| GET | /api/stages | Catálogo de etapas |
| GET | /api/leads?q=texto&stage=all | Listado y filtros |
| POST | /api/leads | Crear prospecto: name, company, service, amount |
| GET | /api/leads/:id | Detalle e historial |
| PATCH | /api/leads/:id/stage | Cambiar etapa: stage |
| POST | /api/leads/:id/activities | Registrar actividad: kind, note |

El importe `amount` se almacena como entero en centavos de sol; por ejemplo, S/ 120,50 equivale a 12050. Tipos de actividad permitidos: note, call, meeting, email. Etapas REST: new, contact, proposal, won, lost.

### Modelo de datos

- `leads`: UUID, nombre, empresa/proyecto, servicio, importe, etapa, fechas de creación y actualización.
- `activities`: UUID, referencia al prospecto, tipo, descripción y fecha.
- El backend crea historial de alta, registra el cambio de etapa en la misma transacción que actualiza el prospecto y guarda interacciones manuales. No duplica historial cuando se solicita repetir la etapa actual.

## Pruebas

```sh
npm test
```

Pruebas automáticas de creación, movimiento, actividades, filtros literales, persistencia al reabrir SQLite, validación de importes y campos, id inválido, recursos del frontend y flujo de API completo. También cubren código de error de solicitud demasiado grande. La prueba HTTP sirve la interfaz real y verifica las rutas del backend; no equivale a una ejecución visual del navegador.

## Limitaciones

Prototipo local de una sola cuenta. No tiene autenticación, autorización, gestión de usuarios, edición de prospectos ni eliminación, envíos de correo, integraciones, pagos o diagramas avanzados. No está preparado para producción: antes de publicar requiere controles de acceso, protección de datos, CSRF y límites de abuso acordes al despliegue, HTTPS, copias de seguridad, observabilidad y pruebas adicionales. No se conecta con clientes ni servicios externos.


## Captura y prueba funcional

![Gestión comercial (CRM) — captura de la ejecución local](capturas/pantalla.jpg)

Verificación en Chromium: Registro de prospecto ficticio, cambio de etapa, actividad y filtro de búsqueda. También se comprobó el ancho de página a 375 px sin desbordamiento horizontal del documento. No equivale a pruebas en un dispositivo físico. Captura con datos ficticios; demo construida con asistencia de IA.
