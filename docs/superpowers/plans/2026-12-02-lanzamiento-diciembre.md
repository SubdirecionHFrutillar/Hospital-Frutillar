# Lanzamiento de diciembre, Trámites y documentos y Directorio — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar el sitio público listo para lanzar y agregar al portal "Trámites y documentos" (formularios de RR.HH. que RR.HH. mantiene) y un Directorio de anexos.

**Architecture:** Sitio Eleventy + Tailwind; API en Netlify Functions con datos en Netlify Blobs. El módulo de Protocolos se generaliza en una "biblioteca" reutilizable (lib + manejadores HTTP + plantilla + JS de página) y se instancia dos veces: `protocolos` (sin cambios para el usuario) y `documentos`. El Directorio es un módulo nuevo con el mismo estilo; el análisis del texto pegado desde Excel ocurre en el servidor para poder probarlo.

**Tech Stack:** Eleventy 2, Tailwind 3, Netlify Functions/Edge Functions, `@netlify/blobs`, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-02-lanzamiento-diciembre-design.md`

## Global Constraints

- Node ≥ 20. Pruebas: `npm test` (`node --test tests/*.test.mjs`), con almacén en memoria (`FUNCIONARIOS_STORE=memoria`).
- Íconos: solo nombres canónicos presentes en `scripts/material-symbols-nombres.txt` (el build falla si no).
- Nada de datos personales en el repositorio (el directorio vive solo en Blobs).
- El almacén `protocolos` y su clave `documentos` no cambian de nombre ni de forma: los protocolos ya cargados en producción deben seguir apareciendo.
- Verificación local solamente (`npm test`, `npm run build`, `npx netlify dev`). **No** hacer push ni publicar en Netlify: lo decide el usuario.
- Gestionan bibliotecas y directorio los roles de `PUEDEN_PUBLICAR` (`editor`, `comunicaciones`, `admin`); leen todos los funcionarios con sesión.
- Commits: este equipo no tiene identidad de git configurada; antes del primer commit, el usuario debe definir `git config user.name` / `user.email` en el repo (o indicar cuáles usar).

## Review Focus

1. **Protocolos ya cargados en producción**: tras generalizar, `listar()` de protocolos debe leer exactamente `protocolos`/`documentos` en Blobs → test en Task 4 (`protocolos conserva almacén y clave`).
2. **Archivo de una colección pedido por la otra API** (`/api/documentos-archivos/<id de protocolo>`) → 404, nunca el archivo → test en Task 4.
3. **Planilla pegada desde Excel con encabezado, filas vacías, tildes y separador tab o `;`** → se importa bien y el encabezado no queda como fila → tests en Task 6.
4. **Importar "reemplazar" con texto que tiene errores en algunas filas** → no se guarda nada hasta confirmar; al confirmar se guardan solo las filas válidas y se informa cuáles fallaron → test en Task 6.
5. **Funcionario sin rol de edición** intenta crear/editar/importar en documentos o directorio → 403 → tests en Tasks 4 y 6.

---

## Parte 1 — Lanzamiento

### Task 1: Build que funcione en Windows

**Files:**
- Create: `.gitattributes`
- Modify: `_data/iconos.js:31`

- [ ] **Step 1: Reproducir el fallo.** En un clon con `core.autocrlf=true` (este equipo), `npm run build` termina con "Íconos que no existen en Material Symbols… location_on, call, …". Confirmar que falla.
- [ ] **Step 2: Corregir.** En `_data/iconos.js:31` partir con `.split(/\r?\n/)` en vez de `.split("\n")`. Crear `.gitattributes` con la línea `scripts/*.txt text eol=lf`.
- [ ] **Step 3: Verificar.** `npm run build` termina sin "Problem writing Eleventy templates" y `npm test` pasa.
- [ ] **Step 4: Commit** `Build: lista de íconos tolera fin de línea CRLF (Windows)`.

### Task 2: Portada — campañas y celular

**Files:**
- Modify: `index.njk` (~líneas 120 y 135), `_includes/hero-portada.njk`

- [ ] **Step 1: Campañas.** En `index.njk`, el contenedor `#mas-campanas` pasa de `hidden flex-col gap-2` a `hidden lg:flex flex-col gap-2`; el botón `[data-ver-mas="mas-campanas"]` agrega `lg:hidden`. No tocar `assets/js/site.js`.
- [ ] **Step 2: Hero en celular.** En `_includes/hero-portada.njk`: contenedor `py-8 md:py-20` (antes `py-14 md:py-20`); párrafo de bajada `mb-6 md:mb-8`; las cifras `<dl>` pasan a `hidden md:grid` (siguen en tablet y escritorio). Escritorio no cambia.
- [ ] **Step 3: Verificar en el navegador** (`npm run build` y servir `_site`, p. ej. `npx http-server _site -p 8137` o `python -m http.server`):
  - 1280×800: se ven las 7 campañas, no hay botón "Ver … campañas más".
  - 375×812: 3 campañas + botón que despliega las otras 4; el título "Atención de Usuarios" queda dentro de la primera pantalla o a menos de media pantalla de desplazamiento.
- [ ] **Step 4: Commit** `Portada: todas las campañas en escritorio; hero más corto en celular`.

### Task 3: Contenido del sitio público

**Files:**
- Modify: `_data/transparencia.json`, `_data/nav.json:48`, `_data/ley_ricarte_soto.json`, `_data/trabaja.json`, `trabaja-con-nosotros.njk:22-28`
- Delete: `content/noticias/2026-05-15-farmacia-turno.md`

- [ ] **Step 1:** Quitar el objeto `"id": "cuentas-publicas"` de `transparencia.secciones` y la entrada `"Cuentas Públicas"` de `nav.json`.
- [ ] **Step 2:** Comprobar que un valor guardado en Blobs para `transparencia:secciones#cuentas-publicas.descripcion` no rompe nada: leer cómo `assets/js/sitio-vivo.js` aplica campos y cómo `netlify/lib/contenido-campos.mjs` lista campos; si un campo sin elemento en la página lanzaría error, protegerlo para que se ignore. Anotar en el commit qué se verificó.
- [ ] **Step 3:** En `ley_ricarte_soto.json`, reemplazar la última oración del `body` ("La información local sobre la aplicación de esta ley en el Hospital de Frutillar se encuentra en proceso de actualización.") por exactamente: `Para orientación sobre esta ley, consulte a su médico tratante, que es quien certifica el diagnóstico, o en la OIRS del hospital ([formulario de contacto](/contacto.html)).`
- [ ] **Step 4:** En `trabaja.json`, `como_postular` pasa a exactamente: `Los concursos y convocatorias vigentes del Hospital de Frutillar se publican en el portal [Empleos Públicos](https://www.empleospublicos.cl).` En `trabaja-con-nosotros.njk` envolver el recuadro "Unidad de Recursos Humanos" en `{% if trabaja.contacto_rrhh %}…{% endif %}`.
- [ ] **Step 5:** Eliminar la noticia de Farmacia.
- [ ] **Step 6: Verificar.** `npm run build`; en `_site`: `transparencia.html` sin "Cuentas Públicas", menú sin esa entrada, `trabaja-con-nosotros.html` sin el recuadro de RR.HH. y con enlace a empleospublicos.cl, `ley-ricarte-soto.html` con el texto nuevo, `noticias.html` sin la noticia de Farmacia. `grep -ri "cuentas públicas\|en proceso de actualización" _site/*.html` → sin resultados.
- [ ] **Step 7: Commit** `Contenido: sin Cuentas Públicas, Ricarte Soto y Trabaja sin textos pendientes, noticia de Farmacia vencida`.

## Parte 2 — Trámites y documentos

### Task 4: Generalizar Protocolos en una biblioteca + crear "Trámites y documentos" (API)

**Files:**
- Create: `netlify/lib/biblioteca.mjs`, `netlify/lib/biblioteca-http.mjs`, `netlify/lib/documentos-base.mjs`, `netlify/lib/documentos.mjs`, `netlify/functions/documentos.mjs`, `netlify/functions/documentos-archivos.mjs`, `tests/biblioteca.test.mjs`
- Modify: `netlify/lib/protocolos.mjs` (queda como instancia), `netlify/functions/protocolos.mjs`, `netlify/functions/protocolos-archivos.mjs` (quedan de una línea + `config`)

**Interfaces:**
- Produces:
  - `crearBiblioteca({ almacen: string, base: { titulo, descripcion, areas: [{ id, nombre, icono, descripcion, documentos: [] }] }, etiqueta: string })` → objeto con `archivos, TIPOS_ARCHIVO, MAX_ANTERIORES, AREAS, hoyChile, listar(), validar(d), crear(datos, autor), actualizar(id, datos, autor), eliminar(id), archivoRegistrado(id)` — misma semántica que el `protocolos.mjs` actual. `etiqueta` ("protocolo" / "documento") reemplaza la palabra en los mensajes de error.
  - `validar` acepta además `instrucciones` (texto, recortado a 500, opcional) y lo devuelve en `datos.instrucciones`.
  - `manejadorBiblioteca(B, { nombre })` y `manejadorArchivosBiblioteca(B)` en `biblioteca-http.mjs`: devuelven el `manejador(...)` que hoy está en `functions/protocolos.mjs` y `functions/protocolos-archivos.mjs`.
  - `netlify/lib/protocolos.mjs` sigue exportando los mismos nombres (`export const { archivos, AREAS, listar, … } = crearBiblioteca({ almacen: "protocolos", base: BASE, etiqueta: "protocolo" })`).
  - `netlify/lib/documentos.mjs`: `crearBiblioteca({ almacen: "documentos", base: DOCUMENTOS_BASE, etiqueta: "documento" })`.
  - Rutas: `/api/documentos`, `/api/documentos/:id`, `/api/documentos-archivos`, `/api/documentos-archivos/:id`.
- `documentos-base.mjs` (copia exacta):
  ```js
  export default {
    titulo: "Trámites y documentos",
    descripcion: "Formularios vigentes y documentos institucionales del Hospital de Frutillar.",
    areas: [{
      id: "tramites-rrhh", nombre: "Trámites RR.HH.", icono: "badge",
      descripcion: "Descargue el formulario, imprímalo y fírmelo. Entréguelo en la oficina de RR.HH., que lo hace llegar a Dirección.",
      documentos: [],
    }],
  };
  ```

- [ ] **Step 1: Tests que fallan** en `tests/biblioteca.test.mjs` (mismo arranque que `tests/intranet.test.mjs`: almacén en memoria, `preparar()` con admin, editor y funcionario):
  - `documentos: editor crea con instrucciones y funcionario lo lee` — POST `/api/documentos` `{ area: "tramites-rrhh", titulo: "Solicitud de feriado legal", url: "https://drive.google.com/x", instrucciones: "Con 5 días de anticipación." }` → 201; GET con cookie de funcionario → `documentos[0].instrucciones === "Con 5 días de anticipación."`, `areas[0].id === "tramites-rrhh"`.
  - `documentos: instrucciones se recortan a 500` — instrucciones de 600 caracteres → guardado con longitud 500.
  - `documentos: lista inicial vacía` — GET sin cambios previos → `documentos.length === 0`.
  - `documentos: funcionario no puede crear` — POST con cookie de funcionario → 403.
  - `protocolos conserva almacén y clave` — escribir directamente con `abrirAlmacen("protocolos")` `.setJSON("documentos", [{ id: "x", area: "urgencia", titulo: "Prueba", url: "https://a.b", archivo: null, anteriores: [] }])`; GET `/api/protocolos` devuelve ese único documento.
  - `archivo de protocolo no se entrega por documentos` — editor sube un PDF por `/api/protocolos-archivos` y lo asocia a un protocolo; GET `/api/documentos-archivos/<ese id>` → 404; GET `/api/protocolos-archivos/<ese id>` → 200.
- [ ] **Step 2: Correr** `node --test tests/biblioteca.test.mjs` → FAIL (módulos inexistentes).
- [ ] **Step 3: Implementar** `biblioteca.mjs` moviendo el cuerpo de `protocolos.mjs` dentro de la fábrica; `biblioteca-http.mjs` moviendo los cuerpos de las dos funciones; reescribir `protocolos*.mjs` como instancias; crear `documentos*.mjs`.
- [ ] **Step 4: Correr** `npm test` → todo PASS (incluidas las pruebas existentes).
- [ ] **Step 5: Commit** `Biblioteca reutilizable: Protocolos y nueva colección Trámites y documentos (API)`.

### Task 5: Página de biblioteca reutilizable y "Trámites y documentos"

**Files:**
- Create: `_includes/biblioteca.njk`, `funcionarios/documentos.njk`, `_data/documentos.js`
- Modify: `funcionarios/protocolos.njk` (usa el include), `assets/js/funcionarios.mjs:967-1170` (`protocolos()` → `biblioteca(cfg)`), `funcionarios/index.njk` (tarjeta nueva tras la de Protocolos)

**Interfaces:**
- Consumes: rutas de Task 4; `datos.areas`, `datos.documentos[].instrucciones`.
- Produces: `paginas.protocolos = () => biblioteca({ api: "/api/protocolos", apiArchivos: "/api/protocolos-archivos", nombre: "protocolo" })` y `paginas.documentos = () => biblioteca({ api: "/api/documentos", apiArchivos: "/api/documentos-archivos", nombre: "documento" })`.
- `_includes/biblioteca.njk`: macro `biblioteca(cfg)` con el marcado actual de `protocolos.njk`, parametrizando antetítulo, ícono, título, descripción, placeholder del buscador, texto del botón ("Subir protocolo" / "Subir formulario"), texto vacío y nota al pie. Los `id` del marcado pasan a neutros (`buscar-doc`, `areas-docs`, `docs-cuenta`, `docs-msg`, `sin-docs`, `nuevo-doc`, `dlg-doc`, `form-doc`) y el JS usa esos.
- El diálogo agrega un `<textarea name="instrucciones" maxlength="500" rows="3">` rotulado "Instrucciones (opcional): cuándo usarlo, anticipación, quién firma, dónde se entrega". La lista muestra `instrucciones` bajo el título del documento (texto pequeño, gris) cuando existe.
- Área sin documentos en "Trámites y documentos": texto exacto `Aún no hay formularios publicados. Consulte en la oficina de RR.HH.`
- Tarjeta en `funcionarios/index.njk` (mismo estilo que la de Protocolos): antetítulo "Recursos Humanos", título "Trámites y documentos", texto "Formularios de RR.HH. vigentes y cómo presentarlos.", enlace "Ver trámites →", ícono `badge`.

- [ ] **Step 1:** Extraer el include y reescribir `protocolos.njk` con él; refactorizar el JS a `biblioteca(cfg)`.
- [ ] **Step 2: Verificar que Protocolos no cambió** con `npx netlify dev` (sesión de admin creada con `/funcionarios/configuracion-inicial.html` y `FUNCIONARIOS_SETUP_KEY` local): lista, buscador, subir PDF, reemplazar versión, eliminar.
- [ ] **Step 3:** Crear `documentos.njk` (`permalink: funcionarios/documentos.html`, `data-pagina="documentos"`), `_data/documentos.js` (igual que `_data/protocolos.js`, importando `documentos-base.mjs`), instrucciones en diálogo y lista, tarjeta en el portal.
- [ ] **Step 4: Verificar** con `netlify dev`: como editor, subir un PDF con instrucciones → se ve con sus instrucciones y se abre; como funcionario, se ve y no aparece "Subir formulario"; sin documentos se ve el texto exacto de área vacía. `npm run build` sin errores de íconos.
- [ ] **Step 5: Commit** `Portal: página Trámites y documentos (biblioteca compartida con Protocolos)`.

## Parte 3 — Directorio de anexos

### Task 6: Directorio — datos y API

**Files:**
- Create: `netlify/lib/directorio.mjs`, `netlify/functions/directorio.mjs`, `tests/directorio.test.mjs`

**Interfaces:**
- Fila: `{ id, unidad, cargo, nombre, anexo, telefono, correo, actualizado, autor }`. Límites: `unidad` 2–80 (obligatoria), `cargo` ≤80, `nombre` ≤100, `anexo` `/^\d{3,6}$/`, `telefono` `/^[+\d ()-]{6,20}$/`, `correo` `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` ≤120. Obligatorio al menos uno de `anexo`, `telefono`, `correo`.
- `validarFila(f) → { datos } | { error: string }`
- `leerTabla(texto: string) → string[][]` — misma regla que la carga masiva de cuentas (`assets/js/funcionarios.mjs:1604`): quita BOM, normaliza `\r\n`, ignora líneas vacías, separador = el más frecuente de tab/`;`/`,` en la primera línea, respeta comillas.
- `analizarTexto(texto) → { filas: datos[], errores: [{ linea: number, error: string }] }` — columnas en orden `unidad; cargo; nombre; anexo; telefono; correo`; si la primera celda de la primera línea, sin tildes y en minúsculas, es `unidad`, esa línea es encabezado. `linea` cuenta desde 1 sobre el texto original.
- Almacén `directorio`, clave `filas`. `listar()`, `crear(datos, autor)`, `actualizar(id, datos, autor)`, `eliminar(id)`, `importar(filas, modo: "reemplazar" | "agregar", autor) → { guardadas: number }`.
- HTTP (`/api/directorio`, `/api/directorio/:id`, `/api/directorio/importar`), con sesión y `debeCambiarClave` → 403 como en Protocolos:
  - `GET /api/directorio` → `{ filas, puedeEditar }` (`cache-control: private, no-store`).
  - `POST` / `PUT /:id` / `DELETE /:id` → solo `PUEDEN_PUBLICAR`.
  - `POST /api/directorio/importar` `{ texto, modo, confirmar }` → solo `PUEDEN_PUBLICAR`; `confirmar: false` devuelve `{ filas, errores }` sin guardar; `confirmar: true` guarda las válidas y devuelve `{ guardadas, errores }`.

- [ ] **Step 1: Tests que fallan** en `tests/directorio.test.mjs`:
  - `analizarTexto: tab con encabezado y tildes` — `"Unidad\tCargo\tNombre\tAnexo\tTeléfono\tCorreo\nFarmacia\tJefatura\t\t6912\t\t\n\nUrgencia\tEstación de enfermería\t\t6900\t\t"` → 2 filas, `filas[0].unidad === "Farmacia"`, `filas[0].anexo === "6912"`, `errores.length === 0`.
  - `analizarTexto: punto y coma sin encabezado` — `"Bodega;Encargado;;6930;;"` → 1 fila.
  - `analizarTexto: fila sin contacto` — `"Farmacia;Jefatura;;;;"` → 0 filas, `errores[0].linea === 1`.
  - `analizarTexto: anexo inválido` — anexo `"69a"` → error en esa línea.
  - `importar: vista previa no guarda` — `confirmar: false` y luego GET → `filas.length === 0`.
  - `importar: reemplazar guarda solo válidas` — con 1 fila previa y texto de 2 válidas + 1 inválida, `modo: "reemplazar", confirmar: true` → `guardadas === 2`, `errores.length === 1`, GET → 2 filas.
  - `importar: agregar suma` — 1 previa + 2 → 3.
  - `funcionario no puede editar ni importar` — POST, PUT, DELETE e importar con cookie de funcionario → 403; GET → 200 con `puedeEditar === false`.
  - `sin sesión` — GET sin cookie → 401.
- [ ] **Step 2: Correr** `node --test tests/directorio.test.mjs` → FAIL.
- [ ] **Step 3: Implementar** `directorio.mjs` y la función.
- [ ] **Step 4: Correr** `npm test` → PASS.
- [ ] **Step 5: Commit** `Directorio de anexos: datos, importación desde Excel y API`.

### Task 7: Directorio — página del portal

**Files:**
- Create: `funcionarios/directorio.njk`
- Modify: `assets/js/funcionarios.mjs` (nueva `paginas.directorio`), `funcionarios/index.njk` (tarjeta)

**Interfaces:**
- Consumes: API de Task 6.

- [ ] **Step 1:** Página `permalink: funcionarios/directorio.html`, `data-pagina="directorio"`, mismo encabezado que Protocolos (ícono `call`, título "Directorio", bajada "Anexos, teléfonos y correos de las unidades del hospital."). Buscador que filtra al escribir sin distinguir tildes ni mayúsculas por unidad, cargo, nombre y anexo, con contador "N de M". Filas agrupadas por `unidad` (orden `localeCompare(…, "es")`); teléfono como `tel:` y correo como `mailto:`.
- [ ] **Step 2:** Para quien puede editar: botón "Agregar" y edición/eliminación por fila en un `<dialog>`; botón "Cargar desde Excel" con un `<textarea>` y un `<input type="file" accept=".csv,.txt">` (releer como Latin-1 si no es UTF-8, como en la carga masiva), selector reemplazar/agregar, "Vista previa" (llama con `confirmar: false` y muestra tabla de filas y lista de errores por línea) y "Guardar" (`confirmar: true`). Al reemplazar, pedir confirmación con el número de filas actuales que se borrarán.
- [ ] **Step 3:** Directorio vacío: a quien edita, `El directorio aún no está cargado. Use "Cargar desde Excel" y pegue la planilla de anexos (columnas: unidad, cargo, nombre, anexo, teléfono, correo).`; al resto, `El directorio aún no está cargado.`
- [ ] **Step 4:** Tarjeta en `funcionarios/index.njk` tras "Trámites y documentos": antetítulo "Contactos internos", título "Directorio", texto "Anexos y correos por unidad, con buscador.", enlace "Buscar anexo →", ícono `call`.
- [ ] **Step 5: Verificar** con `netlify dev`: pegar 5 filas ficticias desde una planilla (tab), vista previa, guardar, buscar "farm" y "6912", editar y eliminar una fila; como funcionario no aparecen botones de edición; a 375×812 el teléfono abre `tel:`. `npm run build` y `npm test` sin errores.
- [ ] **Step 6: Commit** `Portal: página Directorio de anexos`.

## Pasos del usuario (no son código; casilla en la revisión final)

- [ ] Configurar identidad de git en este repo y revisar la rama `lanzamiento-diciembre`; decidir cuándo hacer push y PR.
- [ ] Revisar en *Portal → Noticias del sitio* y *Contenido del sitio* que no haya noticias de prueba ni horarios distintos a la página Horarios (incluida la noticia "Acta Equipo Gestor").
- [ ] Dar rol **Editor** a las cuentas de RR.HH. que subirán formularios (*Administrar cuentas*) y explicarles "Subir formulario".
- [ ] Conseguir la planilla de anexos vigente y cargarla en *Directorio → Cargar desde Excel*.
- [ ] Agregar el correo de RR.HH. en `_data/trabaja.json` → `contacto_rrhh` cuando lo tenga.
- [ ] Lanzar: borrar `netlify/edge-functions/sitio-con-clave.js` y publicar.
