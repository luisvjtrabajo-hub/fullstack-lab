# Full Stack Lab

Laboratorio de aplicaciones full stack: ejemplos independientes de frontend, backend, bases de datos y APIs, con pruebas y documentación. Cada aplicación está enfocada en un caso de negocio y puede ejecutarse por separado.

## Catálogo de proyectos

Las aplicaciones se incorporarán al directorio `projects/`. Cada una tendrá su propio README con requisitos, instalación, API, persistencia, pruebas y limitaciones.

| Proyecto | Caso de negocio | Stack | Estado |
| --- | --- | --- | --- |
| [Control de inventario](projects/inventory-flow/) | Control de stock, movimientos auditables y alertas | Node.js 24 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Agenda de reservas](projects/booking-desk/) | Agenda de reservas con prevención de conflictos | Node.js 24 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Conciliación de pagos](projects/payment-reconcile/) | Conciliación de transacciones CSV y revisión auditable de diferencias | Python 3.12 · SQLite · HTML/CSS/JS | Demo funcional, 4 pruebas |
| [Gestión comercial (CRM)](projects/sales-pipeline/) | CRM de prospectos, etapas e historial comercial | Node.js 24 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Conteo cíclico de almacén](projects/cycle-count/) | Conteo físico, diferencias auditables, revisión y cierre | Python 3.12 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Bandeja de atención y derivación](projects/support-inbox/) | FAQ aprobada, asignación y atención manual simulada | Node.js 24 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Control de reenvíos de recepción](projects/receipt-replay/) | Recepción y aplicación de versiones, idempotencia y bitácora | Node.js 24 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Cotizador de servicios](projects/service-quote/) | Cálculo en céntimos, emisión, revisiones y copias de propuestas | Node.js 24 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Compra Clara · Solicitudes de compra](projects/purchase-approvals/) | Solicitudes, aprobaciones por rol simulado y bitácora | ASP.NET Core 10 · JSON persistente · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Mercado Nativo · Catálogo y pedidos](projects/store-orders/) | Catálogo con variantes, carrito, reserva y cancelación de pedidos | React · TypeScript · Vite · Node.js 24 · SQLite | Demo funcional, 3 pruebas |
| [Stock Cerca · Disponibilidad por sucursal](projects/branch-availability/) | Consulta por variante y sucursal, vigencia y bitácora | React · TypeScript · Vite · Node.js 24 · SQLite | Demo funcional, 3 pruebas |
| [Pulso · Monitor de webhooks](projects/webhook-monitor/) | Validación HMAC, idempotencia, errores y reintentos simulados | ASP.NET Core 10 · JSON persistente · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Conteo sin señal](projects/offline-count/) | Captura offline, cola local, sincronización idempotente y conflictos de versión | Python 3.12 · SQLite · PWA/IndexedDB | Demo funcional, 3 pruebas |
| [Ruta Lista · Planificación de despachos](projects/dispatch-planner/) | Asignación de pedidos, capacidades y estados de viaje | React · TypeScript · Vite · Node.js 24 · SQLite | Demo funcional, 3 pruebas |
| [Editorial Clara · Gestor de contenidos](projects/content-studio/) | Borradores, publicación explícita, revisiones y vista de lectura | React · TypeScript · Vite · Node.js 24 · SQLite | Demo funcional, 3 pruebas |
| [Datos Limpios · Validador CSV](projects/data-quality/) | Validación por línea, duplicados, historial y exportación de reporte | Python 3.12 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Taller Ordenado · Órdenes de servicio](projects/service-orders/) | Registro, asignación, resolución, reapertura y bitácora | Node.js 24 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |
| [Presupuesto Claro · Control presupuestario](projects/budget-control/) | Límites por categoría, gastos y anulación auditable | Python 3.12 · SQLite · HTML/CSS/JS | Demo funcional, 3 pruebas |

## Capturas de las aplicaciones

Capturas reales de la ejecución local con datos ficticios. Las dieciocho interfaces se probaron en Chromium, con sus flujos principales conectados al backend y una comprobación de ancho de 375 px. No se trata de sistemas desplegados ni de proyectos de clientes.

- [Control de inventario — ver captura](projects/inventory-flow/capturas/pantalla.jpg)
- [Agenda de reservas — ver captura](projects/booking-desk/capturas/pantalla.jpg)
- [Conciliación de pagos — ver captura](projects/payment-reconcile/capturas/pantalla.jpg)
- [Gestión comercial (CRM) — ver captura](projects/sales-pipeline/capturas/pantalla.jpg)
- [Conteo cíclico de almacén — ver captura](projects/cycle-count/capturas/pantalla.jpg)
- [Bandeja de atención y derivación — ver captura](projects/support-inbox/capturas/pantalla.jpg)
- [Control de reenvíos de recepción — ver captura](projects/receipt-replay/capturas/pantalla.jpg)
- [Cotizador de servicios — ver captura](projects/service-quote/capturas/pantalla.jpg)
- [Compra Clara — ver captura](projects/purchase-approvals/capturas/pantalla.jpg)
- [Mercado Nativo — ver captura](projects/store-orders/capturas/pantalla.jpg)
- [Stock Cerca — ver captura](projects/branch-availability/capturas/pantalla.jpg)
- [Pulso — ver captura](projects/webhook-monitor/capturas/pantalla.jpg)
- [Conteo sin señal — ver captura](projects/offline-count/capturas/pantalla.jpg)
- [Ruta Lista — ver captura](projects/dispatch-planner/capturas/pantalla.jpg)
- [Editorial Clara — ver captura](projects/content-studio/capturas/pantalla.jpg)
- [Datos Limpios — ver captura](projects/data-quality/capturas/pantalla.jpg)
- [Taller Ordenado — ver captura](projects/service-orders/capturas/pantalla.jpg)
- [Presupuesto Claro — ver captura](projects/budget-control/capturas/pantalla.jpg)

## Alcance

Este repositorio es un laboratorio de portafolio: los proyectos son prototipos de demostración preparados con asistencia de IA, no soluciones de clientes ni sistemas de producción. Todos los datos son ficticios. Nunca se incluyen claves, credenciales ni datos personales reales.

## Cómo explorar

Abre la carpeta del proyecto que te interese y sigue sus instrucciones. Cada proyecto incluye su código fuente de interfaz y API, instrucciones de ejecución y las pruebas disponibles.
