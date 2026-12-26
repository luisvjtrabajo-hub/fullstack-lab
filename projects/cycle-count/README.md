# CicloStock

Aplicación full stack de conteo cíclico de almacén. Demo original de portafolio desarrollada con asistencia de IA; datos y referencias ficticios. Permite contrastar existencias esperadas contra cantidades físicas, registrar diferencias, revisar y cerrar el ciclo **sin ajustar stock operativo**.

![Captura real del panel](capturas/pantalla.jpg)

## Ejecutar

Python 3.12 o superior, sin dependencias externas de aplicación. El sistema necesita datos de zonas horarias IANA para `America/Lima` (disponibles en Linux; si Windows no los incluye, instalar `tzdata`).

```sh
python -m backend.server --port 8080
```

Abre http://127.0.0.1:8080. SQLite crea `cycle.sqlite` con seis productos de ejemplo. Puedes indicar `--db archivo.sqlite` para otro ciclo aislado. Usa una nueva base para reiniciar la demo. Los archivos SQLite no se versionan.

## Necesidad → regla → aceptación → prueba

| Necesidad | Regla de negocio | Criterio de aceptación | Prueba |
| --- | --- | --- | --- |
| Comparar conteo físico contra esperado | Diferencia = contado − esperado | 12 esperado y 9 contado producen −3 | `test_expected_difference_and_validation` |
| Evitar conteos inválidos | Entero de 0 a 1.000.000; cero válido | Negativos, fracciones y texto rechazados | `test_expected_difference_and_validation` |
| Trazabilidad local | Guardar fecha/hora real Lima con offset −05:00 | Cada conteo persiste SKU, valor anterior y nuevo, fecha/hora | `test_expected_difference_and_validation`, `test_review_reopen_close_and_audit` |
| Revisar discrepancias | Todos los SKU deben estar contados; justificar diferencias | Revisión parcial o comentario corto es rechazado | `test_review_reopen_close_and_audit` |
| Cerrar sin impacto en stock | Solo revisión → cierre; registro bloqueado hasta reapertura; cierre irreversible en demo | Se preservan esperados; no se crea movimiento de inventario | `test_review_reopen_close_and_audit`, `test_http_flow` |

## API y arquitectura

- Frontend: HTML, CSS adaptable y JavaScript Fetch.
- Backend: Python HTTP y SQLite; reglas de dominio y persistencia separadas.
- SQLite: ciclo, productos y bitácora con transacciones para cambios de estado.

| Método y ruta | JSON / comportamiento |
| --- | --- |
| GET /api/health | Estado del servicio |
| GET /api/cycle | Estado completo, productos, métricas e historial |
| POST /api/count | `{"item_id":1,"counted":9}` |
| POST /api/review | `{"note":"Diferencias revisadas."}` |
| POST /api/reopen | `{}` |
| POST /api/close | `{}` |

```sh
python -m unittest discover -v
node --check frontend/app.js
```

## Límites

Demo local de un único ciclo y seis SKU; sin integraciones WMS, ajustes operativos, múltiples operadores, autenticación, roles, inventario real, paginación, ni reapertura de ciclo cerrado. La bitácora ilustra trazabilidad, no identidad de usuario ni auditoría certificada. Revisión y cierre no contabilizan stock. No se debe desplegar en producción sin controles adecuados.

## Verificación visual opcional

La prueba adicional `tests/browser_smoke.py` utiliza Playwright Python y Chromium instalados en el entorno de pruebas (no son dependencias del producto). Ejecuta el flujo real de seis conteos, revisión, reapertura, corrección, cierre y recarga; verifica el ancho móvil de 375 px y captura el panel.

```sh
python -m tests.browser_smoke
```

Para un Chromium específico usa la variable `CHROMIUM_PATH`. La captura incluida fue obtenida en Chromium real, con datos de prueba en una base temporal.
