# Compra Clara · Solicitudes de compra y aprobación

Demo funcional de portafolio, creada con asistencia de IA y datos completamente ficticios. No es un sistema de un cliente.

![Captura real del flujo de compras](capturas/pantalla.jpg)

## Arquitectura
- ASP.NET Core 10: API REST mínima y servidores de archivos estáticos; sin paquetes NuGet externos.
- HTML, CSS y JavaScript nativo: interfaz adaptable y servida por ASP.NET Core.
- Persistencia: documento JSON en disco, reemplazo atómico tras escritura y vaciado, exclusión mutua dentro de un proceso. Un solo proceso debe ser propietario del archivo. No se utiliza SQLite en esta versión para mantener cero dependencias externas.
- Totales calculados por el servidor en céntimos PEN, con cantidad entera y límites validados.

## Ejecutar
Requisitos: SDK .NET 10 (probado con 10.0.405). Desde la carpeta del proyecto:

```bash
dotnet run --project backend/Compras.csproj --urls http://localhost:8080
```

Abre http://localhost:8080. La primera ejecución crea solicitudes de ejemplo en `backend/data/solicitudes.json`. Para usar otro archivo, establece `COMPRAS_DATA` (ruta absoluta).

## Funcionalidades y reglas
| Acción | Regla |
|---|---|
| Crear | Área, motivo y 1–20 líneas válidas; estado borrador |
| Enviar | Sólo solicitante, desde borrador |
| Aprobar | Sólo aprobador, desde pendiente |
| Rechazar | Sólo aprobador, pendiente, motivo obligatorio |
| Historial | Creación y cada transición con fecha, rol y comentario |
| Consultar | Búsqueda por área, código o motivo y filtro por estado |

Una solicitud aprobada o rechazada queda cerrada. No se generan órdenes de compra.

## API
- GET /api/solicitudes — listado y detalle de líneas e historial.
- POST /api/solicitudes — crea borrador con `area`, `motivo`, `lineas` (concepto, cantidad, precioCentimos).
- POST /api/solicitudes/{id}/accion — `accion` (enviar/aprobar/rechazar), `rol` (Solicitante/Aprobador), `comentario`. Devuelve 400, 403, 404 o 409 según validación.

## Pruebas
```bash
dotnet build backend/Compras.csproj
python3 tests/check.py
```
Tres pruebas HTTP de integración, con archivos temporales: reglas de estado/rol, validación/rechazo, persistencia y auditoría tras reiniciar. Prueba de navegador opcional: instala Playwright para Python y Chromium; ejecuta `CHROMIUM_PATH=/ruta/chromium python3 tests/browser_smoke.py`. Verifica registro, aprobación, recarga, filtro y ancho 375 px; genera la captura de escritorio.

## Limitaciones
Roles simulados enviados por el cliente: no son autenticación o autorización segura; no publicar como servicio accesible sin incorporar identidad, control real de permisos y protección HTTP. Almacenamiento local para una instancia, no diseñado para múltiples procesos, disponibilidad alta, backup o recuperación ante fallos de disco. No integra proveedores, ERP ni presupuesto real.
