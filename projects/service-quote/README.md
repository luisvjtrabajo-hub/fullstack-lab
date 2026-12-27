# Service Quote — Cotizador de servicios

Aplicación full stack original de demostración para crear cotizaciones, guardar propuestas y gestionar versiones emitidas sin modificar su contenido. Interfaz en español, datos simulados y proyecto construido con asistencia de IA. No representa servicios ni clientes reales, ni genera facturas, cobros o compromisos comerciales.

![Captura real de la aplicación](capturas/pantalla.jpg)

## Necesidades → reglas → criterios y pruebas

| Necesidad | Regla | Criterio de aceptación | Verificación |
|---|---|---|---|
| Cotizar servicios | Catálogo reutilizable; cada línea conserva nombre, cantidad y precio unitario elegido | Se puede añadir servicio y ajustar cantidad y precio al elaborar un borrador | UI y API |
| Obtener totales precisos | Precio en céntimos enteros, cantidad entera y descuento en puntos básicos (1 punto = 0,01 %); descuento redondeado al céntimo más cercano, mitad hacia arriba | 3 unidades de S/ 10,51, descuento 12,50 %: subtotal S/ 31,53, descuento S/ 3,94, total S/ 27,59 | Test cálculo y UI |
| Conservar trabajo | Borrador editable persistente | Tras reabrir SQLite, la propuesta conserva sus datos y líneas | Test SQLite |
| Congelar una propuesta emitida | La versión emitida no puede editarse; solo admite una decisión simulada | Un PUT sobre versión emitida o aprobada retorna HTTP 409 | API y test |
| Revisar o reutilizar | Una revisión crea un nuevo borrador con referencia a la versión origen; duplicar crea borrador independiente | La versión original conserva su importe, líneas y estado al editar la nueva | Persistencia y UI |
| Registrar resultado comercial | Solo una versión emitida puede pasar a aprobada o rechazada (simulación) | Una decisión no modifica importes ni permite una segunda decisión | Test backend |
| Imprimir localmente | Estilo de impresión omite acciones y catálogo | Botón habilitado para propuestas guardadas; usa diálogo del navegador | Implementado; diálogo del sistema no verificado |

## Stack e instalación

Node.js 24, HTTP REST y SQLite integrado (`node:sqlite`), HTML5/CSS3/JavaScript. No requiere dependencias npm ni compilación.

```sh
npm start
```

Abre http://127.0.0.1:3000. Se crea `data/quotes.sqlite` con cinco servicios y dos propuestas ficticias. Opciones POSIX: `PORT=3001 DB_PATH=/ruta/demo.sqlite npm start`. En PowerShell: `$env:PORT='3001'; npm start`. Para no crear un archivo persistente: `DB_PATH=:memory: npm start`.

## API REST

| Método | Ruta | Descripción |
|---|---|---|
| GET | /api/catalog | Catálogo |
| POST | /api/catalog | Añade servicio con name y unit_cents |
| POST | /api/preview | Calcula totales desde items y discount_bps |
| GET | /api/quotes | Listado |
| POST | /api/quotes | Crea borrador |
| GET | /api/quotes/:id | Detalle y líneas congeladas o editables |
| PUT | /api/quotes/:id | Actualiza solo borrador |
| POST | /api/quotes/:id/issue | Emite |
| POST | /api/quotes/:id/decision | status approved o rejected |
| POST | /api/quotes/:id/copy | mode duplicate o revision |

Ejemplo de cuerpo para guardar: { "title": "Portal", "customer": "Cliente Demo", "discount_bps": 1250, "items": [ {"catalog_id": "...", "quantity": 3, "unit_cents": 1051} ] }. El descuento es 12,50 %. El backend calcula y guarda subtotal, descuento y total (no acepta totales enviados por el cliente). El ejemplo requiere un identificador válido del catálogo.

## Modelo y arquitectura

`catalog` conserva servicios y sus precios de referencia; `quotes` guarda título, cliente ficticio, estado, versión, referencia al origen y totales; `quote_items` registra el nombre snapshot, cantidad y precio. Las operaciones de escritura y emisión son transaccionales, y los datos se validan antes de guardar. Una revisión parte de la versión seleccionada (pueden existir ramas independientes), mientras duplicar reinicia el número de versión. No se elimina ninguna propuesta.
- `backend/`: reglas, persistencia y REST.
- `frontend/`: formularios, catálogo, indicadores, versión y detalle.
- `test/`: pruebas Node. `qa/`: navegador y captura.

## Pruebas

```sh
npm test
```

Tres pruebas automáticas verifican cálculo exacto y redondeo, validaciones, persistencia, revisión/copia independiente, inmutabilidad de emitidas y API/recursos HTTP. QA adicional con Playwright Python y Chromium local:

```sh
CHROMIUM_PATH=/ruta/chromium python qa/browser_test.py
```

Se comprueba añadir catálogo, construir propuesta, ajustar cantidades y descuento, guardar, emitir, aprobar, revisar, recalcular y duplicar. Prueba de ancho 375px sin overflow horizontal ni errores JavaScript; genera captura real de escritorio. QA usa SQLite en memoria y requiere Playwright y Chromium instalados por separado.

## Límites

Demo para uso local con datos ficticios. No calcula impuestos, no envía propuestas, no usa firma digital o pago y no reemplaza un sistema de facturación. No autentica usuarios ni controla permisos por cliente. Para un despliegue operativo habría que implementar autenticación/autorización, protección de información, auditoría, numeración fiscal según jurisdicción, validación de importes aplicable al negocio, protección de concurrencia de edición de borradores, copias de seguridad y HTTPS. Las decisiones son simuladas, sin aceptación jurídica real.
