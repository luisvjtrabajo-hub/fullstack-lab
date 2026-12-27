# ReceiptRelay

Demo original de control de reenvíos de recepción, desarrollada con asistencia de IA. Todos los registros y referencias son ficticios; no se conecta a almacenes, WMS, integraciones o sistemas empresariales reales.

![Captura real de la demo](capturas/pantalla.jpg)

## Ejecutar

Node.js 24 o superior. Sin dependencias npm externas.

```sh
npm start
```

Abre http://127.0.0.1:3000. La primera ejecución inicia `receipt.sqlite` con REC-DEMO-001 versión 1 recibida y aplicada. El botón **Cargar ejemplo v2** muestra una carga modificada, y **Recibir mensaje** la registra sin aplicarla. **Aplicar última versión** actualiza la proyección local. Configuración opcional: `PORT` y `RECEIPT_DB`; puedes iniciar con otra ruta para restablecer el ejemplo.

## Necesidad → regla → aceptación

| Necesidad | Regla | Criterio comprobado |
| --- | --- | --- |
| Recibir sin alterar estado aplicado | Recepción persiste carga y versión solamente | v2 recibida deja v1 aplicada; la comparación muestra diferencias +3, 0, −2. |
| Evitar duplicados | Carga normalizada por SKU, hash SHA-256, versión única | Reenvío idéntico (inclusive orden distinto) crea solo evidencia de reintento. |
| Detectar conflictos | Una versión no puede cambiar de carga | Misma versión distinta carga devuelve HTTP 409 y conserva la original. |
| Prevenir regresiones | Aplicación monotónica; solo última versión nueva | Recepción antigua queda histórica o duplicada; intento de aplicar antigua se rechaza. |
| Aplicar una sola vez | Reemplazo de proyección y actualización de versión dentro de una transacción | Aplicar v2 repetidamente conserva el mismo stock y genera solo un evento `applied`. |
| Trazabilidad | Eventos persistentes de recepción, aplicación y rechazos de estado | Bitácora con fecha, versión y resultado. |

## API

| Método y ruta | Descripción |
| --- | --- |
| GET /api/health | Salud |
| GET /api/state | Versión recibida y aplicada, proyección, diferencias y bitácora |
| POST /api/receive | `{"reference":"REC-DEMO-001","version":2,"items":[{"sku":"P-101","quantity":15}]}` |
| POST /api/apply | `{"version":2}` |

La carga se considera una instantánea completa, no incrementos. Un SKU que desaparece de la nueva carga se elimina de la proyección cuando se aplica; la comparación trata ausencia como 0 solo para calcular diferencia. Las cantidades son enteros de 0 a 1.000.000. La versión es un entero positivo. Los eventos rechazados por conflicto o regresión permanecen auditados; los errores sintácticos de validación no generan eventos.

## Pruebas

```sh
npm test
node --check frontend/app.js
```

Las pruebas cubren transacciones, idempotencia, conflicto, versión tardía, aplicación única, persistencia, HTTP y assets web.

Prueba opcional con Playwright Python y Chromium instalados por separado:

```sh
CHROMIUM_PATH=/ruta/chromium python tests/browser_smoke.py
```

Verifica recepción sin aplicación, reintento, conflicto, recarga, aplicación y versión tardía sin regresión. Comprueba el ancho móvil de 375 px y genera la captura real.

## Arquitectura y límites

Frontend HTML/CSS/JS adaptable. Backend HTTP Node.js con SQLite nativo. Una sola recepción ficticia y proyección local; no contabiliza movimientos reales. Sin autenticación, roles, autorización de actualización, sincronización distribuida, firma de mensajes ni gestión de secretos. La bitácora no es un registro certificado ni tiene identidad de operador. No desplegar sin controles adecuados.
