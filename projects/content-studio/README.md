# Editorial Clara · Gestor de contenidos

Demostración full stack de un sitio autogestionable: una revista de ejemplo con un editor y una página de lectura. Construida con asistencia de IA, con textos ficticios originales; no es un sistema de cliente.

![Captura real del editor con dos revisiones publicadas](capturas/pantalla.jpg)

## Funciones
- Alta de artículos con slug único, título, resumen y contenido de texto plano. El slug queda fijo para conservar la referencia.
- Edición de borrador y vista previa local sin modificar el sitio publicado.
- Publicación explícita: cada publicación copia el contenido guardado a una revisión persistente. La API no permite editar ni eliminar esas revisiones.
- El sitio de lectura muestra únicamente las revisiones seleccionadas como publicadas. Guardar cambios no sustituye la versión visible hasta republicar.
- Retirar publicación oculta el artículo sin borrar su historial; republicar genera otra revisión.
- Historial, estado de publicación y diseño adaptable a móvil.

## Arquitectura
React 19.3.1 + TypeScript 5.9.3 + Vite 8.4.6, API HTTP Node.js 24.24.0, SQLite nativo. Transacción para creación y publicación; restricción UNIQUE en slug y claves foráneas. El frontend utiliza texto escapado por React, no interpreta HTML. Los artículos y revisiones persisten en `data/editorial.sqlite`, con datos de demostración inicializados una vez. El servidor entrega frontend compilado y API en el mismo origen.

## Ejecutar
Desde esta carpeta, con Node.js 24 y npm:

```bash
npm ci
npm run build
npm start
```

Abre http://127.0.0.1:8080 (editor) o http://127.0.0.1:8080/publico (vista de lectura). Variables opcionales: PORT y DB_FILE. La API escucha en loopback. Para editar en desarrollo: servidor en puerto 8080 y `npm run dev` en otro terminal.

## API
| Método | Ruta | Función |
| --- | --- | --- |
| GET | /api/articles | Lista editorial |
| POST | /api/articles | Crea borrador |
| PUT | /api/articles/:id | Guarda título, resumen y texto |
| POST | /api/articles/:id/publish | Crea revisión y la publica |
| POST | /api/articles/:id/withdraw | Retira sin borrar |
| GET | /api/articles/:id/revisions | Historial de publicaciones |
| GET | /api/public | Solo contenido publicado |

Ejemplo: POST /api/articles con `{"slug":"nueva-nota","title":"Nueva nota","summary":"Resumen","body":"Contenido"}`. Los errores devuelven JSON con explicación en español. Slug duplicado devuelve 409; formato inválido, 400; artículo inexistente, 404.

## Pruebas
```bash
npm test
npm run build
npx --no-install tsc --noEmit
npm audit
CHROMIUM_PATH=/ruta/a/chromium python tests/browser_smoke.py
```
Tres pruebas HTTP con SQLite temporal verifican validaciones, slug único, copia de revisiones, aislamiento de borrador, retiro e historial tras reiniciar. La prueba Chromium real con Python 3.12 y Playwright verificó alta → guardar → vista previa → publicar → ver sitio → editar sin publicar → republicar → recargar vía /publico → retirar, tanto el editor como el sitio a 375 px sin desbordamiento y sin errores JavaScript inesperados. La captura corresponde al editor después de republicar. Compilación, TypeScript y auditoría npm superadas (0 vulnerabilidades al verificar).

## Límites
Solo demo local, no hay autenticación ni permisos de editor/lector reales; la vista pública es una vista funcional, no una frontera de seguridad. Sin HTML enriquecido, imágenes subidas, colaboración concurrente, moderación ni despliegue real. La navegación a otro artículo descarta cambios de campos no guardados; guarda antes de cambiar. Historial de versiones inmutable a través de la API; el administrador de SQLite puede editar la base. No hay rollback automático: para restaurar un contenido se debe editar y publicar otra revisión. El navegador se probó en Chromium; no se probó hardware móvil real ni navegadores distintos.
