# Presupuesto Claro · Control presupuestario

Demostración full stack preparada con asistencia de IA y datos ficticios. Registra gastos contra límites por categoría, evita exceder el saldo disponible y permite anular sin eliminar el registro original.

![Captura real de escritorio](capturas/pantalla.jpg)

## Funcionalidades
- Creación de categorías con un límite en soles (PEN).
- Indicadores de presupuesto total, ejecutado y disponible.
- Registro de gastos con concepto, categoría y monto; rechazo de gastos que excedan la disponibilidad.
- Anulación única con motivo, registro temporal y restitución del saldo.
- Historial filtrable de movimientos activos y anulados, panel adaptable a móvil.

## Arquitectura
Python 3.12, servidor HTTP y SQLite de biblioteca estándar; interfaz HTML/CSS/JavaScript servida desde la misma aplicación. Los importes se almacenan como céntimos enteros, sin aritmética binaria de decimales en el cálculo financiero. Las operaciones de registro y anulación usan transacciones SQLite con bloqueo de escritura para impedir sobrepasar el saldo ante solicitudes simultáneas. El resumen lee categorías y gastos en una misma transacción.

## Ejecutar
Requiere Python 3.12 (verificado con 3.12.16), sin dependencias de ejecución externas.
```sh
python backend/server.py --port 8080
```
Abre http://127.0.0.1:8080. La base se crea en `data/presupuesto.sqlite` con una semilla idempotente; `DB_PATH` permite elegir otra ruta. Escucha solo en localhost.

## API
| Método y ruta | Campos |
| --- | --- |
| GET /api/resumen | Categorías, límites, montos usados, saldo e historial |
| POST /api/categorias | nombre, limite (céntimos enteros) |
| POST /api/gastos | categoria_id, concepto, monto (céntimos enteros) |
| POST /api/gastos/:id/anular | motivo |

Montos positivos hasta 100 000 000 céntimos por registro; errores 400 de validación, 404 si el registro no existe, 409 duplicado de categoría, saldo insuficiente o gasto ya anulado; 413/415 para cargas inválidas.

## Pruebas
```sh
python -m unittest discover -s tests
```
Tres pruebas HTTP: validación y unicidad de categorías, dos gastos concurrentes (uno rechazado por saldo insuficiente) y anulación única, persistencia al reiniciar.
Prueba de navegador opcional con Playwright instalado: `CHROMIUM_PATH=/ruta/chromium python tests/browser_smoke.py`. Registra categoría y gasto, comprueba rechazo de exceso, persistencia, anulación, filtros y viewport 375 px; genera captura real.

## Limitaciones
Es un presupuesto interno de demostración, no un sistema contable, bancario ni de pagos. No hay autenticación, multiempresa, periodos contables, conversión de divisas, impuestos, integración bancaria ni aprobaciones. No se realiza ninguna transacción financiera real. El servidor no está diseñado para exposición pública.
