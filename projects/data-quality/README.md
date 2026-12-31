# Datos Limpios · Validador de archivos CSV

Aplicación full stack de laboratorio para revisar archivos de empresas **ficticias** antes de importarlos a un sistema. Demo original construida con asistencia de IA; no corresponde a ningún cliente ni empleador.

![Captura real de la interfaz tras validar el ejemplo](capturas/pantalla.jpg)

## Funciones
- Carga de CSV UTF-8 desde el navegador o ejemplo incorporado.
- Validación del encabezado exacto, cantidad de columnas, campos obligatorios, identificador sintético, importe y códigos repetidos dentro del lote.
- Cada registro muestra su línea inicial, estado y errores; filtros por estado.
- El primer código registrado conserva su resultado y las apariciones posteriores quedan marcadas como duplicadas (comparación sin mayúsculas/minúsculas).
- Historial de lotes con resultados persistidos en SQLite. Los errores de estructura global impiden crear el lote.
- Exportación CSV de resultados con campos potencialmente interpretables como fórmulas prefijados con apóstrofo (no se ejecutan fórmulas).
- Interfaz adaptada a escritorio y móvil.

## Reglas
Encabezado obligatorio: `codigo,empresa,tipo,identificador,importe`. Código de dos letras mayúsculas, guion y 3–8 dígitos; empresa no vacía de hasta 120 caracteres; tipo cliente o proveedor; identificador de demostración EMP- seguido de seis dígitos; importe no negativo en formato decimal con hasta ocho enteros y dos decimales; no se calcula ni transfiere dinero. Se omiten líneas vacías. El analizador admite campos CSV entrecomillados y BOM UTF-8. Límite 250 000 bytes y mil registros.

## Arquitectura
HTML/CSS/JavaScript → API HTTP JSON Python 3.12 (biblioteca estándar) → SQLite. El navegador lee y decodifica el archivo y envía el texto; el backend vuelve a validar las reglas y guarda el resultado normalizado (no el archivo original). Sin dependencias de ejecución externas.

## Ejecutar
```bash
python -m backend.server --port 8080 --db lotes.sqlite
```
Abre http://127.0.0.1:8080, pulsa «Probar datos de ejemplo» o selecciona un archivo CSV ficticio y valida.

| Método | Ruta | Función |
| --- | --- | --- |
| GET | /api/ejemplo | Ejemplo sintético |
| GET | /api/lotes | Historial resumido |
| POST | /api/lotes | Valida JSON con nombre y csv, persiste y devuelve detalle (201) |
| GET | /api/lotes/{id} | Detalle |
| GET | /api/lotes/{id}/reporte | Descarga CSV |

Errores de formato devuelven 400, tamaño de solicitud 413 y lotes inexistentes 404.

## Pruebas
```bash
python -m unittest tests.api_test
# Con Playwright Python y Chromium instalado:
CHROMIUM_PATH=/ruta/a/chromium python -m tests.browser_smoke
```

Tres pruebas HTTP con persistencia tras reinicio, detección de duplicados y campos inválidos, rechazo de estructura y tamaño, seguridad básica del reporte ante fórmulas. Flujo real Chromium: ejemplo de ocho registros, filtro de cuatro errores, recarga, descarga, importación de archivo ficticio, historial, ancho móvil 375 px sin desbordamiento y sin errores JS. Captura generada desde la app real.

## Límites
Servidor local en loopback, sin autenticación ni roles. No conectar a sistemas externos ni cargar información real; el resultado normalizado se almacena localmente y no hay borrado automático. No realiza homologación fiscal, validación de números de documento reales, importación definitiva, deduplicación entre lotes ni detección de todas las posibles interpretaciones de fórmulas de todos los programas de hojas de cálculo. Exportación textual destinada a revisión. No se probó móvil físico ni aplicaciones de hojas de cálculo. Para producción requiere controles de acceso, retención, auditoría y pruebas de integración.
