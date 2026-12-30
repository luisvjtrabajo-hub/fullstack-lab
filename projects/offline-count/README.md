# Conteo sin señal

Aplicación full stack de demostración para capturar conteos físicos de almacén desde un navegador móvil, incluso sin conexión, conservando la cola local y detectando cambios concurrentes. Desarrollada con asistencia de IA. Todos los productos, cantidades y ubicaciones son ficticios; no es una implementación de un cliente ni de un empleador.

![Captura del flujo real en Chromium: conteo cero sincronizado, otro pendiente y conflicto de versión](capturas/pantalla.jpg)

## Funcionalidades
- Catálogo local de seis SKU, búsqueda por nombre, código y ubicación.
- Conteo entero no negativo, incluido cero; una operación pendiente por SKU.
- PWA con Service Worker: después de descargar la interfaz y el catálogo por primera vez en línea, se puede navegar, contar y recargar sin conexión.
- Cola persistente en IndexedDB; sincronización al recuperar señal (con la aplicación abierta), al iniciar conectada o mediante el botón **Sincronizar ahora**.
- Una operación tiene UUID y versión base. SQLite aplica el conteo y registra su resultado en una transacción. Reenviar el mismo UUID y los mismos datos devuelve el resultado anterior, sin incrementar la versión nuevamente.
- En caso de conflicto de versión, conserva el conteo local para revisión y presenta el valor del servidor; no lo sobrescribe. Para corregir, descarta explícitamente el conteo pendiente y realiza un nuevo conteo sobre la versión actual.

## Arquitectura
- Frontend: HTML, CSS, JavaScript, IndexedDB, Service Worker y manifiesto PWA.
- Backend: Python 3.12, servidor HTTP estándar y SQLite. API HTTP JSON; la base contiene inventario y registro de resultados por operación. Sin dependencias de ejecución externas.

## Ejecutar
Desde esta carpeta:

```bash
python -m backend.server --port 8080 --db conteo.sqlite
```

Abre `http://127.0.0.1:8080` en Chromium/Chrome y espera a que aparezcan los seis artículos. Activa el modo offline en herramientas de desarrollador una vez que el catálogo se haya descargado. Cuenta artículos, recarga la página y reactiva la conexión. Los conteos en línea también quedan en cola hasta pulsar **Sincronizar ahora**, volver a abrir la aplicación o recuperar conexión.

### API
- `GET /api/items` devuelve los artículos con cantidad física (nula si no se ha contado), cantidad esperada y versión.
- `POST /api/counts`: JSON con `id` (UUID canónico), `sku`, `quantity` (entero entre 0 y 999999), `base_version` (entero no negativo). Devuelve 200 y `kind: applied` si se aplica; 409 y `kind: version_conflict` ante cambio concurrente; 409 `id_conflict` ante reutilización del UUID con otros datos. 400 por formato inválido y 404 por SKU inexistente. La repetición válida de una operación devuelve `replay: true`.
- Ejemplo de prueba de conflicto: enviar una operación sobre una versión antigua después de guardar un conteo desde otra sesión o cliente de la API.

## Pruebas
```bash
python -m unittest tests.api_test
# Opcional: instalar Playwright para Python y tener Chromium disponible.
CHROMIUM_PATH=/ruta/a/chromium python -m tests.browser_smoke
```

Verificado Python 3.12: tres pruebas HTTP con base temporal: cero + persistencia tras reinicio y reenvío; conflicto de versión y reutilización indebida de UUID; validación de cantidades. Flujo real en Chromium: ancho 375 px, red desconectada, conteo cero y 17, recarga offline, reenvío de la misma operación previamente aplicada, cambio concurrente desde API, reconexión, conflicto visible y persistente tras recarga; base SQLite verificada: solo una aplicación por UUID, versión del servidor conservada. Captura real de escritorio en modo offline con conteo sincronizado, uno pendiente y conflicto; sin errores JavaScript inesperados ni overflow horizontal en el ancho móvil probado.

## Límites
Demo local de un almacén y una pestaña por navegador. El primer acceso requiere conexión y un contexto seguro (localhost o HTTPS). No se probó instalación nativa ni hardware físico; los datos locales pueden perderse si se borra el almacenamiento del navegador. No sincroniza con la aplicación cerrada, no tiene autenticación, autorización multiusuario, lector de código físico, cifrado de almacenamiento ni integración WMS; no ajusta stock real. El backend escucha solo en loopback. Para producción habría que definir permisos, identidad del dispositivo, coordinación entre pestañas, recuperación, retención del registro y despliegue seguro.
