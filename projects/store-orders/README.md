# Mercado Nativo · Catálogo y pedidos

Demostración full stack preparada con asistencia de IA. Todos los productos, precios, existencias y pedidos son ficticios. No es una tienda en producción.

![Catálogo con carrito, captura real de Chromium](capturas/pantalla.jpg)

## Funcionalidades
- Catálogo de seis productos con doce variantes, filtros por categoría y búsqueda.
- Carrito con cantidades por variante y cálculo de importe en céntimos. El servidor recalcula los precios desde SQLite; no confía en los importes enviados por el navegador.
- Reserva de stock al confirmar un pedido mediante actualización condicional y transacción SQLite (`BEGIN IMMEDIATE`). Si una línea falla, se revierte todo el pedido.
- Historial persistente con detalle, estado y bitácora. La cancelación libera el stock una única vez, incluso si se repite la llamada.
- Diseño adaptable y mensajes de error en español.

## Arquitectura
React 19.3.1 + TypeScript 5.9.3 + Vite 8.4.6 compilados a archivos estáticos; backend Node.js 24 con HTTP y SQLite nativos. El backend sirve la interfaz compilada y la API en el mismo origen. La base de datos se inicializa con ejemplos cuando no existe.

## Instalación local
Requiere Node.js 24 (probado con 24.24.0), npm y conexión para descargar dependencias. Desde esta carpeta:

```sh
npm ci
npm run build
npm start
```

Abre http://127.0.0.1:8080. El servidor escucha solamente en localhost. Opcionalmente, establece `PORT` y `DB_PATH` para cambiar el puerto y la ruta de persistencia (por defecto `data/store.sqlite`). El carrito no reserva inventario hasta confirmar; se guarda en memoria del navegador y se pierde al recargar. Los pedidos, stock y eventos sí persisten.

## API REST
| Método y ruta | Comportamiento |
| --- | --- |
| GET /api/catalog | Productos, variantes, precios en céntimos y stock |
| GET /api/orders | Pedidos con líneas y bitácora |
| POST /api/orders | Crea reserva, devuelve 201. Cuerpo: `{"lines":[{"variantId":1,"qty":2}]}` |
| POST /api/orders/{id}/cancel | Cancela y devuelve la reserva; repetir es seguro |

Los datos inválidos devuelven 400, una variante inexistente 404, y el stock insuficiente 409. El servidor no acepta variantes duplicadas ni cantidades mayores que 99 por línea.

## Pruebas y criterios
```sh
npm test
npm run build
npm audit --audit-level=high
```

Verificado: tres pruebas automatizadas de API HTTP real, incluyendo cálculo independiente del precio, reserva y cancelación idempotente, bitácora, rollback de múltiples líneas, validación, competencia entre dos pedidos y persistencia al reiniciar. Compilación y verificación de TypeScript correctas; npm audit no registró vulnerabilidades al momento de la prueba.

QA opcional en navegador con Python y Playwright instalado fuera del repositorio, y Chromium compatible:
```sh
CHROMIUM_PATH=/ruta/a/chromium python tests/browser_smoke.py
```
Ejecutado en navegador Chromium real: filtro, selección de variante, carrito, reserva, recarga, cancelación, restitución de stock, bitácora; verificación de ancho de 375 px sin desbordamiento horizontal ni errores JavaScript. El archivo JPEG corresponde a una captura real antes de confirmar el pedido. No se comprobó un teléfono físico.

## Limitaciones
No hay autenticación ni roles reales, pagos, facturación, envíos, catálogo administrable, control antifraude, vencimiento automático de reservas ni integración comercial externa. La moneda se muestra en soles simulados. No incluye despliegue público; antes de producción requeriría seguridad, autenticación, idempotencia de creación de pedidos, observabilidad y evaluación de concurrencia a escala.
