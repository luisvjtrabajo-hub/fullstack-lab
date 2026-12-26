# Support Inbox — Bandeja de atención y derivación

Demostración full stack original de un flujo de atención al cliente. Simula una bandeja de conversación, respuestas automáticas aprobadas y derivación a agentes. Datos ficticios y proyecto creado con asistencia de IA. No es WhatsApp, no utiliza ningún modelo de IA, no conecta cuentas y no envía comunicaciones reales.

![Captura real de la interfaz](capturas/pantalla.jpg)

## Necesidades, reglas y criterios de aceptación

| Necesidad | Regla de negocio | Criterio verificable |
|---|---|---|
| Responder consultas repetidas | Comparar FAQ por texto exacto normalizado: minúsculas, sin tildes ni puntuación, espacios agrupados | Una consulta equivalente devuelve únicamente la respuesta aprobada |
| Actualizar información | Permitir editar y agregar FAQ; impedir preguntas duplicadas equivalentes | La próxima coincidencia devuelve el texto nuevo y el duplicado recibe HTTP 409 |
| Resolver una consulta desconocida | Cuando está en modo automático, la primera consulta desconocida pasa a pendiente y genera un único evento de derivación | Consultas posteriores no generan otra derivación ni respuestas automáticas |
| Asignar atención humana | Solo una persona puede tomar la conversación pendiente, usando una transacción SQLite | Dos tomas concurrentes producen una sola asignación y un HTTP 409 |
| Registrar respuestas | Solo el agente responsable de una conversación asignada puede responder o cerrar | Otro agente recibe HTTP 409; el responsable puede registrar un mensaje |
| Cerrar casos | El estado cerrado no recibe nuevos mensajes | El backend rechaza consultas posteriores con HTTP 409 |
| Conservar contexto | Mensajes y cambios de estado quedan en SQLite | Reabrir la base conserva historial y responsable |

Los estados son **Automática → Pendiente → Asignada → Cerrada**. La coincidencia es deliberadamente simple, no intenta comprender el lenguaje ni inferir intenciones.

## Stack e instalación

Node.js 24, API HTTP REST y SQLite integrado (`node:sqlite`); frontend con HTML5, CSS3 y JavaScript. No requiere dependencias npm ni compilación.

```sh
npm start
```

Abre http://127.0.0.1:3000. La primera ejecución genera `data/support.sqlite`, tres FAQ y tres conversaciones de ejemplo. Para cambiar el puerto y la base en POSIX: `PORT=3001 DB_PATH=/ruta/demo.sqlite npm start`. En PowerShell: `$env:PORT='3001'; npm start`. Para ejecutar en memoria, `DB_PATH=:memory: npm start`.

## API y modelo

| Método | Ruta | Datos |
|---|---|---|
| GET | /api/conversations | Bandeja y agentes ficticios |
| POST | /api/conversations | customer |
| GET | /api/conversations/:id | Historial completo |
| POST | /api/conversations/:id/receive | message (cliente) |
| POST | /api/conversations/:id/claim | agent |
| POST | /api/conversations/:id/reply | agent, message |
| POST | /api/conversations/:id/close | agent |
| GET | /api/faqs | Preguntas y respuestas |
| POST | /api/faqs | question, answer |
| PATCH | /api/faqs/:id | question, answer |

Tablas SQLite `faqs`, `conversations` y `messages`. Las FAQ tienen índice único para su pregunta normalizada. Las conversaciones registran estado, posible agente y fechas. Los mensajes tienen rol y referencia a la conversación; los cambios críticos se aplican dentro de una transacción. Entradas validadas y consultas SQL parametrizadas.

## Pruebas

```sh
npm test
```

Tres pruebas Node automatizadas cubren coincidencia, edición FAQ, derivación única, ownership, rechazo de cambios inválidos, persistencia, HTTP y recursos frontend. En integración HTTP se prueban dos tomas concurrentes (una gana, la otra retorna 409).

QA adicional del flujo principal con Playwright Python y Chromium local:

```sh
CHROMIUM_PATH=/ruta/chromium python qa/browser_test.py
```

Requiere Playwright y navegador instalados por separado. La prueba usa una base temporal en memoria, edita FAQ, crea conversación, envía consulta conocida y consultas desconocidas, toma la conversación, registra respuesta manual, cierra y verifica ancho de 375 px sin overflow ni errores JavaScript. Genera la captura JPEG real mostrada arriba.

## Límites

El agente se selecciona en un menú de simulación y la API comprueba las reglas de ownership, **no autentica identidades reales**. Es una demo individual/local; no se debe publicar como servicio operativo sin autenticación/autorización robusta, control de sesión, protección de datos, HTTPS, límites de abuso, auditoría y pruebas adicionales. No hay conexiones a WhatsApp, correo, clientes, pagos ni IA. No ingreses datos personales verdaderos.
