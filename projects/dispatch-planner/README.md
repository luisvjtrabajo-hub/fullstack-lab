# Ruta Lista · Planificación de despachos

Demo de escritorio y móvil para consolidar pedidos ficticios por viaje, zona y capacidad. Permite asignar manualmente cargas, retirarlas antes de la salida y avanzar el estado del vehículo, con registros persistentes de cada cambio confirmado.

![Captura real del tablero ejecutado localmente con información ficticia](capturas/pantalla.jpg)

## Funciones
- Tres vehículos y ocho pedidos simulados; filtros por zona, búsqueda, pendientes o pedidos del viaje seleccionado.
- Indicadores de solicitudes pendientes, carga, asignaciones y viajes en marcha.
- Control independiente de peso (kg) y volumen (L); magnitudes enteras positivas en los datos del ejemplo.
- La asignación exige pedido sin viaje previo, coincidencia de zona, capacidad suficiente y estado planificado. La restricción se comprueba en una transacción SQLite con `BEGIN IMMEDIATE`, no solo en la interfaz.
- Flujo planificado → despachado → entregado; no se permite cambiar un viaje entregado, despachar sin carga ni retirar carga durante la marcha.
- Bitácora de asignaciones, retiros y estados exitosos. Las operaciones rechazadas no alteran la carga.

## Arquitectura
React 19 + TypeScript + Vite → API HTTP en Node.js 24 → SQLite nativo (`node:sqlite`). El servidor entrega el frontend compilado y la API desde el mismo origen. SQLite persiste en `data/ruta.sqlite`; las semillas se insertan solo una vez por base de datos. No se utilizan servicios externos.

## Ejecutar
Requiere Node.js 24.24.0 (verificado) y npm. Desde esta carpeta:

```bash
npm ci
npm run build
npm start
```

Visita http://127.0.0.1:8080. Las variables opcionales PORT y DB_FILE permiten elegir el puerto y el archivo de base de datos (por defecto, 8080 y ./data/ruta.sqlite).
Para desarrollo, puede iniciarse el servidor en un terminal y `npm run dev` en otro; el proxy Vite apunta al puerto 8080.

## API
Todas las respuestas de éxito devuelven el tablero completo con viajes, pedidos y bitácora. Los errores devuelven un objeto `error` con una explicación en español.

| Método | Ruta | JSON de ejemplo |
| --- | --- | --- |
| GET | /api/state | — |
| POST | /api/assign | {"order":"P-2402","trip":"R-101"} |
| POST | /api/unassign | {"order":"P-2402"} |
| POST | /api/status | {"trip":"R-101","status":"despachado"} |

La API usa errores 400 para datos inválidos, 404 para identificadores inexistentes y 409 para conflictos con las reglas de negocio.

## Pruebas
```bash
npm test
npm run build
npx --no-install tsc --noEmit
npm audit
```
Tres pruebas HTTP automatizadas con bases temporales independientes: asignación y persistencia al reiniciar, duplicidad y sobrecarga (peso y volumen por separado), zona incorrecta, transiciones válidas e inválidas, bloqueo de retiro tras despacho y asignaciones concurrentes.

Prueba browser reproducible con Python 3.12, Playwright y Chromium local:
```bash
CHROMIUM_PATH=/ruta/al/chromium python tests/browser_smoke.py
```
La prueba inicia una API temporal y verifica asignación, rechazo de exceso, despacho, recarga, filtro, ausencia de desbordamiento horizontal a 375 px y ausencia de errores JavaScript; actualiza la captura real de escritorio.

## Límites
Proyecto de laboratorio construido con asistencia de IA, no trabajo de clientes ni sistema productivo. Los nombres, zonas, vehículos y pedidos son ficticios. No realiza cálculo de rutas geográficas, seguimiento GPS, integración con transportistas, notificaciones ni optimización automática. No tiene autenticación, permisos reales, alta o edición de pedidos ni administración de flota; se utiliza un conjunto fijo de datos para probar las reglas. El servicio escucha únicamente en loopback y está pensado para ejecución local, no exposición pública. No sustituye la validación operacional o de seguridad de una carga real.
