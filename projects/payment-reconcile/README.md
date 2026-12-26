# Payment Reconcile

Demo full stack de conciliación de pagos comerciales desarrollada con asistencia de IA. Los datos son enteramente ficticios. Permite importar transacciones y liquidaciones CSV, cruzarlas por referencia y monto, visualizar excepciones y registrar resoluciones manuales auditables.

## Ejecutar

Requiere Python 3.12 o posterior, sin dependencias externas.

```sh
python -m backend.server --port 8080
```

Abre http://127.0.0.1:8080 . Al iniciar una base vacía, carga los CSV de `examples/`. Usa `--empty` para empezar sin datos o `--db ruta.sqlite` para seleccionar una base. Los CSV se cargan directamente desde el navegador. Formato:

```csv
reference,amount,date
PAGO-2001,45.90,2026-12-21
```

El monto se transforma a un entero de centavos, sin cálculo monetario en punto flotante. Se usa una sola moneda simulada (PEN), referencias únicas por origen, y no se valida comisión ni tipo de cambio. El cruce no depende de la fecha: se muestra la fecha de cada origen. La diferencia es liquidación menos transacción. Reimportar una misma fila es idempotente; si el monto o fecha han cambiado, se rechaza el archivo completo.

## Arquitectura / API

- Frontend: HTML semántico, CSS adaptable y JavaScript con Fetch API.
- Backend: Python estándar, ThreadingHTTPServer y SQLite.
- Persistencia: tabla de registros y tabla append-only de resoluciones. Se registra el motivo, los montos revisados, estado y fecha. Si llega posteriormente un registro faltante, la resolución previa queda en historial pero no se aplica al nuevo par.
- Pruebas con unittest.

| Método | Ruta | Descripción |
|---|---|---|
| GET | /api/health | Salud |
| GET | /api/pairs | Cruce y estado |
| GET | /api/audit | Últimas 200 resoluciones |
| POST | /api/import | `{source: "transaction" o "settlement", csv: "..."}` |
| POST | /api/resolve | `{reference: "PAGO-1043", reason: "Justificación..."}` |

```sh
python -m unittest discover -v
node --check frontend/app.js
```

## Limitaciones de la demo

No es un sistema financiero en producción. Modelo de una referencia por origen; sin liquidaciones agrupadas, comisiones, monedas múltiples, autenticación/roles, reversión de resolución, gestión de versiones de registro, identidad del operador, exportación, paginación ni escalado distribuido. La resolución manual representa revisión documentada, no implica un movimiento de dinero ni una orden bancaria. Se ejecuta solo en loopback; antes de producción deben diseñarse controles de seguridad, trazabilidad, autorización, validaciones contables y copias de seguridad.


## Captura y prueba funcional

![Conciliación de pagos — captura de la ejecución local](capturas/pantalla.jpg)

Verificación en Chromium: Revisión de la diferencia de PAGO-1043 (S/ 4,00), resolución manual y persistencia del historial tras recargar. También se comprobó el ancho de página a 375 px sin desbordamiento horizontal del documento. No equivale a pruebas en un dispositivo físico. Captura con datos ficticios; demo construida con asistencia de IA.
