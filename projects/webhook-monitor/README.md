# Pulso · Monitor de integraciones y webhooks

Demo original de portafolio construida con asistencia de IA. Datos sintéticos; no conecta servicios externos, Shopify ni Meta.

![Captura real del monitor](capturas/pantalla.jpg)

## Arquitectura

- ASP.NET Core 10, API REST y frontend adaptable HTML/CSS/JS.
- Persistencia JSON en archivo local, escritura atómica y bloqueo de un único proceso. Sin paquetes externos NuGet.
- Firma HMAC-SHA256 sobre los bytes exactos de la solicitud, precedidos por el timestamp Unix y un punto. Comparación en tiempo constante y ventana de ±300 segundos.
- Identificador de evento y SHA-256 del cuerpo: una repetición idéntica devuelve el registro existente sin procesar de nuevo; mismo identificador con cuerpo diferente devuelve 409.
- Fallos de destino simulados; el reintento manual solo está permitido en estado Fallido y conserva la bitácora. No envía eventos a destinos reales.
- Un evento inválido no se registra como entrega aceptada. La interfaz reporta la firma inválida durante la simulación.

## Ejecución local

Requiere SDK .NET 10 (probado 10.0.405). Desde el directorio del proyecto:

```bash
dotnet run --project backend/Monitor.csproj --urls http://127.0.0.1:8080
```

Abre http://127.0.0.1:8080. Usa el simulador para generar entregas correctas, fallidas o firmas alteradas. El panel comienza vacío. Los eventos y las transiciones persisten en `backend/data/events.json` por defecto. La captura se obtuvo ejecutando el flujo de prueba con eventos ficticios, no con datos de producción.

Variables opcionales:
- `MONITOR_DATA`: ruta de persistencia (preferir absoluta).
- `MONITOR_SECRET`: secreto de al menos 32 caracteres; si no se configura, se genera uno aleatorio por proceso. No se devuelve al cliente. Usa variables de entorno del sistema, no almacenes claves reales en este repositorio.

## API local

| Método | Ruta | Resultado |
|---|---|---|
| GET | /api/events | Eventos aceptados e historial |
| POST | /api/simulate | Escenario local con origen (Pedidos, Inventario, Facturación) y modo (correcto, fallo, firma) |
| POST | /api/webhook | Evento firmado: JSON con eventId, source, fail; encabezados X-Timestamp, X-Signature (hexadecimal) |
| POST | /api/events/{id}/retry | Reintenta un evento fallido |

Cuerpo máximo de webhook: 16 KiB. Estado 401 para firma o timestamp inválidos, 400 para carga inválida, 409 para conflicto o transición no permitida. Un duplicado idéntico devuelve 200; evento nuevo devuelve 201.

## QA

```bash
dotnet build backend/Monitor.csproj
python3 tests/check.py
CHROMIUM_PATH=/ruta/chromium python3 tests/browser_smoke.py
```

Prueba HTTP real: tres casos automatizados (firmas/timestamps inválidos, idempotencia y conflicto, reintento y persistencia). La prueba opcional de navegador requiere Python Playwright y Chromium compatible, usa datos temporales y genera la captura. Flujo comprobado en Chromium: creación, fallo, reintento, recarga, rechazo de firma alterada y viewport 375 px sin overflow ni errores JavaScript.

## Límites

Laboratorio local, sin autenticación de operador, cola asíncrona, garantías de procesamiento distribuido ni TLS propio. El endpoint de simulación es únicamente para demostrar casos en loopback; no exponer públicamente. No realiza entregas externas: la bitácora representa procesamiento simulado. La idempotencia está limitada al almacenamiento local de una instancia; para producción se necesitan base transaccional, autorización, gestión de secretos, retención, observabilidad y límites de tráfico.
