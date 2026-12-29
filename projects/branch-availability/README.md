# Stock Cerca · Consulta de disponibilidad por sucursal

Demo full stack de portafolio, desarrollada con asistencia de IA y datos ficticios. No corresponde a una tienda real.

![Captura de la consulta real en Chromium](capturas/pantalla.jpg)

## Funcionalidades y reglas
- Catálogo de cinco variantes, tres sucursales, búsqueda exacta por SKU, alias o nombre normalizado (sin distinguir mayúsculas y tildes).
- Una consulta combina variante y sucursal. El stock nunca se modifica al consultar.
- Un registro de hasta 60 minutos es vigente: cero unidades significa sin stock, una cantidad positiva indica disponibilidad informativa. Un registro ausente, vencido o con alias ambiguo deriva a revisión humana; no se muestra cantidad no vigente.
- Bitácora persistente con fecha, motivo y resultado original, incluidos los casos desconocidos y ambiguos. Se muestran las últimas 100 consultas. La interfaz permite filtros.
- No confirma retiros, envíos o pedidos; no reserva stock ni envía mensajes. Las fuentes de datos son locales y simuladas.

## Arquitectura y ejecución
React, TypeScript y Vite para frontend; Node.js 24 con HTTP y SQLite nativos para backend. Las versiones exactas de dependencias están en package-lock.json. Una base local se crea con registros ficticios y fechas relativas a su primera ejecución; la antigüedad aumenta realmente con el tiempo.

```sh
npm ci
npm run build
npm start
```

Abre http://127.0.0.1:8080. Variables opcionales: PORT, DB_PATH (ruta al archivo de inventario), por defecto data/stock.sqlite. Para reiniciar los datos de demostración, utiliza otra ruta DB_PATH.

## API
- GET /api/catalog: variantes, sucursales, lecturas originales, reloj y vigencia máxima.
- POST /api/lookup: recibe {"term":"BT-500","branch":"centro"}; devuelve 201 con resultado registrado. Petición inválida: 400. Consulta sin información no es un error HTTP; devuelve estado y motivo.
- GET /api/history: últimas 100 consultas ordenadas por ID descendente.

## Pruebas
```sh
npm test
npm run build
npm audit --audit-level=high
```
Tres pruebas automatizadas HTTP: separación de stock y ausencia de cambios, estados ambiguos y desconocidos, validaciones, bitácora tras reinicio y caducidad.

QA opcional: Python con Playwright y Chromium instalados.
```sh
CHROMIUM_PATH=/ruta/chromium python tests/browser_smoke.py
```

## Límites
No integra Shopify, Meta, WhatsApp, IA, autenticación real, actualizaciones externas ni sincronización de inventario. La derivación es una sugerencia local, no una cola ni un mensaje real. Requiere autenticación, permisos, gestión de fuentes, auditoría de producción y privacidad antes de operación real. No se probó un dispositivo físico.
