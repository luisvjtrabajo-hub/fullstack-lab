# Taller Ordenado · Órdenes de servicio

Demostración full stack desarrollada con asistencia de IA y datos ficticios. Permite registrar y seguir intervenciones técnicas, con un historial de cambios persistente.

![Captura real de escritorio](capturas/pantalla.jpg)

## Funcionalidades
- Registro de asunto, sitio y prioridad.
- Estados Pendiente → Asignada → En curso → Resuelta. La reapertura exige un motivo y conserva la solución anterior en la bitácora.
- Asignación de responsable, descripción de solución y validación de transiciones.
- Control optimista de versión para evitar que una acción desde una pantalla obsoleta sobrescriba otra.
- Filtro de estado, indicadores y detalle de órdenes, con diseño móvil.

## Arquitectura
Node.js 24 (módulos HTTP y SQLite nativos), HTML/CSS/JavaScript sin dependencias npm externas. La API y la interfaz se sirven desde el mismo origen. La base local SQLite conserva órdenes y bitácora; la actualización de estado e historial se ejecuta en una transacción.

## Ejecutar
Requiere Node.js 24; verificado con 24.24.0.
```sh
npm start
```
Abre http://127.0.0.1:8080. Los datos se inicializan una sola vez en `data/ordenes.sqlite`. Puedes seleccionar otra base con `DB_PATH` y otro puerto con `PORT`. El servicio escucha únicamente en localhost.

## API
| Método y ruta | Función |
| --- | --- |
| GET /api/ordenes | Lista de órdenes |
| POST /api/ordenes | Campos asunto, sitio, prioridad (Alta/Media/Baja) |
| GET /api/ordenes/:id/historial | Bitácora de estados |
| POST /api/ordenes/:id/transicion | accion, version; tecnico al asignar, solucion al resolver, motivo al reabrir |

Errores: 400 datos inválidos, 404 orden/ruta inexistente, 409 estado o versión incompatible, 413 carga demasiado grande, 415 contenido no JSON. Los mensajes son visibles en la interfaz.

## Pruebas
```sh
npm test
```
Tres pruebas HTTP: registro y validaciones, flujo completo con rechazo de versión obsoleta y transición inválida, persistencia tras reinicio sin duplicar semillas.
Prueba opcional de interfaz con Python 3 y Playwright instalado en un entorno de QA: `CHROMIUM_PATH=/ruta/chromium python tests/browser_smoke.py`. Verifica creación, asignación, inicio, resolución, recarga, reapertura, filtro y viewport de 375 px. La captura muestra una orden ficticia resuelta.

## Limitaciones
No hay autenticación, usuarios reales, integración con sistemas de mantenimiento, SLA, notificaciones ni despliegue público. El campo técnico es un nombre de demostración, no un usuario autenticado. No usar con datos reales sin incorporar controles de acceso, gestión de identidades y operación segura.
