# InventoryFlow

Aplicación full stack de control de inventario para un almacén ficticio: catálogo, métricas, alertas y movimientos auditables. Demostración de portafolio desarrollada con asistencia de IA; todos los datos de ejemplo son simulados.

## Características

- Catálogo por SKU, categoría y mínimo de inventario; búsqueda y filtro de reposición.
- Entradas y salidas con validaciones de cantidades y rechazo de saldo negativo.
- Historial de movimientos y estado de reposición actualizado desde la API.
- Persistencia SQLite. Transacciones atómicas de movimiento y saldo.
- Interfaz responsiva en español, sin dependencias externas de frontend.

## Ejecución

Requisitos: Node.js 24 o superior. No se requiere una descarga npm de dependencias.

```sh
npm start
```

Abre http://127.0.0.1:3000 . La primera ejecución inicializa `inventory.sqlite` con datos ficticios. Opcionalmente configura las variables `PORT` e `INVENTORY_DB` antes de iniciar. La base no se versiona; elimina únicamente tu archivo de demostración si deseas volver a los datos iniciales.

```sh
npm test
```

## Arquitectura

- `frontend/`: interfaz HTML, CSS y JavaScript, consumiendo la API con Fetch. El DOM presenta datos con textContent sin interpolarlos como HTML.
- `backend/server.js`: servidor HTTP, rutas y recursos de interfaz (mismo origen).
- `backend/db.js`: modelo relacional, productos y movimientos en SQLite, usando consultas parametrizadas y una transacción BEGIN IMMEDIATE para proteger stock.
- `tests/`: pruebas del modelo, persistencia, API y recursos web con Node Test Runner.

## API JSON

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | /api/health | Estado del servicio |
| GET | /api/products | Catálogo y alerta de stock |
| POST | /api/products | Creación (sku, name, category, minimum) |
| GET | /api/movements | Últimos cien movimientos |
| POST | /api/movements | Entrada o salida (product_id, type, quantity, note) |

Los tipos de movimiento son `entry` y `exit`. Las cantidades son números enteros positivos. El estado crítico se activa cuando stock <= minimum. Los nuevos productos empiezan en stock cero. Errores de validación devuelven 400; conflicto de SKU o stock insuficiente, 409.

## Limitaciones

Demo de uso local, no lista para producción: no incluye autenticación, roles, concurrencia distribuida, edición de catálogo, auditoría de identidad, múltiples almacenes, copias de seguridad ni paginación del historial. No usa información de empresas ni de clientes reales. Antes de desplegarla públicamente, se deben implementar controles de acceso, seguridad operativa y pruebas de mayor escala.


## Captura y prueba funcional

![Control de inventario — captura de la ejecución local](capturas/pantalla.jpg)

Verificación en Chromium: Filtro de stock crítico, creación de un producto ficticio y registro de entrada de stock desde la interfaz. También se comprobó el ancho de página a 375 px sin desbordamiento horizontal del documento. No equivale a pruebas en un dispositivo físico. Captura con datos ficticios; demo construida con asistencia de IA.
