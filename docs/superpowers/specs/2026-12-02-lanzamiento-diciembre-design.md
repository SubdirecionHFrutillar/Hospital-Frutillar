# Lanzamiento de diciembre, Trámites y documentos (RR.HH.) y Directorio de anexos

Fecha: 2026-12-02 · Rama: `lanzamiento-diciembre`

## Intención

Dejar el sitio del Hospital de Frutillar listo para abrirlo al público durante diciembre de 2026 (hoy solo se ve
con la clave de revisión, vía `netlify/edge-functions/sitio-con-clave.js`) y, en el mismo esfuerzo, hacer el
Portal Funcionarios más útil en lo **administrativo** (no en lo clínico ni en el turno).

El trámite administrativo que más tiempo quita hoy son los de **RR.HH.** El circuito actual es en papel y no
cambia con este trabajo: el funcionario consigue el formulario, lo imprime, lo firma, lo deja en la oficina de
RR.HH. y RR.HH. lo lleva a Dirección. La intranet aporta que el funcionario encuentre **el formulario vigente**
y sepa **qué hacer con él** sin preguntar de oficina en oficina.

## Metas

1. Portada y contenido público sin errores ni textos de relleno al momento de lanzar.
2. Una sección del portal con guía y formularios de Trámites RR.HH., que **RR.HH. mantiene por sí misma**
   (sube, reemplaza y retira formularios desde el portal, sin tocar código ni regenerar el sitio).
3. Que esa sección sea la base de una biblioteca de documentos institucionales (resoluciones, circulares,
   reglamento interno) que se puedan sumar más adelante agregando un área.

## No metas

- Solicitudes en línea, flujos de aprobación o firma electrónica: el circuito sigue en papel.
- Solicitudes internas (mantención, informática, vehículos): ya van por **Siconges**, que el portal enlaza.
- Migrar las carpetas de Drive existentes (Actas, Bodega, Calidad) a la biblioteca.
- Permisos por área (que solo RR.HH. edite su área). Ver "Decisiones".
- Calendario y bienestar: ideas para después de diciembre (el directorio de anexos sí entra: Parte 3).

## Anti-metas (fallaría aunque funcione)

- Que la guía quede con formularios desactualizados porque actualizarla depende de un cambio de código.
- Romper el módulo de Protocolos clínicos existente o perder los protocolos ya cargados en Netlify Blobs
  (almacén `protocolos`).
- Publicar en el repositorio datos personales o formularios ya llenados.
- Gastar créditos de Netlify en cada cambio de un formulario (cada build cuesta 15).

## Restricciones

- Sitio estático Eleventy 2 + Tailwind 3 en Netlify; API en Netlify Functions; archivos y datos vivos en
  Netlify Blobs. Node ≥ 20. Pruebas con `node --test` (`npm test`).
- Las páginas `/funcionarios/*` las protege `netlify/edge-functions/proteger-portal.js` (requieren sesión).
- Íconos: solo nombres canónicos de Material Symbols listados en `scripts/material-symbols-nombres.txt`
  (el build falla si no).
- No publicar ni hacer push sin que el usuario lo pida.

## Enfoques considerados (Documentos / Trámites RR.HH.)

| Enfoque | Qué es | A favor | En contra |
|---|---|---|---|
| A. Página fija | `funcionarios/tramites.njk` con texto y archivos en el repo | Rápido | Cada cambio de formulario = cambio de código y 15 créditos; depende de quien sepa editar el repo |
| **B. Generalizar Protocolos (elegido)** | Segunda colección "Documentos" sobre el mismo código del módulo de Protocolos | RR.HH. sube y reemplaza en vivo, con versiones; sirve después para resoluciones y circulares | Más trabajo que A |
| C. Carpeta de Drive | Un acceso más en `_data/portal.json` | Casi gratis | Sin guía: archivos sueltos, el funcionario vuelve a preguntar |

El usuario eligió **B**. Si diciembre se aprieta, A sirve de paso intermedio sin rehacer la página.

## Parte 1 — Lanzamiento (sitio público)

1. **Campañas del Minsal en la portada** (`index.njk`, ~líneas 116–140). Es un error, no una decisión: el
   comentario dice "en escritorio, todas", pero el bloque `#mas-campanas` es `hidden flex-col` sin variante de
   escritorio y el botón "Ver N campañas más" se ve siempre. Resultado esperado: desde `lg` se ven las 7
   campañas y no hay botón; bajo `lg`, 3 visibles y el resto desplegable con el botón (como hoy).
2. **Portada en celular.** Hoy el hero (título, botones) más las 4 cifras ocupan más de una pantalla antes de
   "Atención de Usuarios". Resultado esperado: en un celular de 375×812, el título de "Atención de Usuarios" y
   al menos la primera fila de accesos se ven sin desplazarse o con un desplazamiento corto. Cómo lograrlo
   queda al constructor (achicar el hero en móvil, ocultar las cifras en móvil o moverlas más abajo); en
   escritorio la portada no cambia.
3. **Quitar Cuentas Públicas** (decisión del usuario): sacar la sección `cuentas-publicas` de
   `_data/transparencia.json` y su entrada del menú en `_data/nav.json`. Verificar que el editor de
   "Contenido del sitio" (`netlify/lib/contenido-campos.mjs`, que recorre `transparencia.secciones`) y lo que
   haya guardado en Blobs para esa sección no rompan nada (un campo guardado sin sección debe ignorarse).
4. **Limpieza de contenido:**
   - **Farmacia:** el horario correcto es el de `_data/horarios.json` (confirmado por el usuario). La noticia
     `content/noticias/2026-05-15-farmacia-turno.md` ("…vigentes para junio 2026") está vencida y contradice
     ese horario: **se elimina** (decisión de Claude; corregir una noticia de junio no tiene sentido en diciembre).
   - **Las demás noticias del repositorio se mantienen** salvo que el usuario indique otra cosa al revisar este
     documento (dudosa: "Acta Equipo Gestor 19.05.2026", fechada el 12-05).
   - **Ley Ricarte Soto** (`_data/ley_ricarte_soto.json`): reemplazar la frase "La información local … en
     proceso de actualización." por una orientación concreta: consultar al médico tratante (que es quien
     certifica el diagnóstico) o en la OIRS del hospital, con enlace a `/contacto.html`. Sin inventar datos
     locales nuevos.
   - **Trabaja con Nosotros** (`_data/trabaja.json`): el correo de RR.HH. lo agregará el usuario después. Mientras
     `contacto_rrhh` esté vacío, el recuadro "Unidad de Recursos Humanos" (`trabaja-con-nosotros.njk`, ~línea 22)
     **no se muestra**. Cambiar también "serán publicados en esta sección" por remitir a empleospublicos.cl con
     enlace, ya que esta sección no publica concursos.
   - **Contenido vivo (paso del usuario, no de código):** noticias y textos editados desde el portal viven en
     Netlify Blobs y no se ven en el repositorio. Antes de lanzar, el usuario revisa en *Portal → Noticias del
     sitio* y *Contenido del sitio* que no haya noticias de prueba ni horarios distintos a los de la página
     Horarios. El plan lo incluye como una casilla de verificación.
5. **Build en Windows.** Con `core.autocrlf=true`, `scripts/material-symbols-nombres.txt` queda con CRLF y el
   build falla diciendo que ningún ícono existe. Arreglarlo de forma que no dependa de la configuración de git
   de cada quien (p. ej. `.gitattributes` con `eol=lf` para ese archivo y/o leer el archivo ignorando `\r`).

El lanzamiento en sí (borrar `sitio-con-clave.js` y publicar) **no** es parte de este trabajo: lo decide y
fecha el usuario cuando todo lo anterior esté listo.

## Parte 2 — Biblioteca "Documentos" con el área Trámites RR.HH.

### Comportamiento

- Nueva página del portal **Trámites y documentos** (`/funcionarios/documentos.html`; el nombre evita
  confundirla con "Documentos por ámbito de acreditación" de Calidad, que no se toca ni se absorbe), con el mismo aspecto, buscador y
  manejo de archivos que `/funcionarios/protocolos.html`. Acceso destacado en la portada del portal
  (`funcionarios/index.njk`, junto a la tarjeta de Protocolos) y en la barra lateral si corresponde.
- Áreas fijas en código. En diciembre hay una sola: **Trámites RR.HH.** Su descripción explica el circuito
  general: "Descargue el formulario, imprímalo y fírmelo. Entréguelo en la oficina de RR.HH., que lo hace
  llegar a Dirección." Agregar un área después (p. ej. "Resoluciones y circulares") es una línea de código.
- Cada documento tiene lo mismo que un protocolo (título, código, versión, vigencia opcional, archivo PDF o
  Word, o enlace https) **más un campo nuevo opcional `instrucciones`**: texto breve (≤ 500 caracteres) que
  dice cuándo usarlo, con cuánta anticipación se pide, quién firma y dónde se entrega. Se muestra junto al
  documento en la lista. Así la guía de cada trámite la mantiene RR.HH., no el código.
- Leer y descargar: cualquier funcionario con sesión. Subir, editar, reemplazar (la versión anterior queda
  guardada, últimas 5) y eliminar: los roles que hoy gestionan Protocolos (`PUEDEN_PUBLICAR`: editor,
  comunicaciones, administrador).
- La lista inicial del área está **vacía**: RR.HH. sube sus formularios. Mientras esté vacía, la página
  muestra un mensaje claro ("Aún no hay formularios publicados. Consulte en la oficina de RR.HH.").

### Cómo (decidido)

- Reutilizar el módulo de Protocolos generalizándolo, no copiándolo: `netlify/lib/protocolos.mjs`,
  `netlify/functions/protocolos*.mjs` y `funcionarios/protocolos.njk` pasan a servir dos colecciones
  ("protocolos" y "documentos") con almacenes de Blobs separados. El almacén `protocolos` y su clave
  `documentos` no se tocan: los protocolos ya cargados deben seguir igual.
- API de la colección nueva con las mismas operaciones que `/api/protocolos` (GET/POST/PUT/DELETE y descarga
  de archivos solo con sesión y solo si el archivo pertenece a un documento).
- Pruebas: agregar pruebas para la validación de `instrucciones` y para que una colección no lea ni entregue
  archivos de la otra.

### Queda al constructor

- Nombres de archivos, rutas de API y cómo parametrizar el módulo (fábrica, configuración, etc.).
- Si `instrucciones` también se habilita en Protocolos (inofensivo) o solo en Documentos.
- Ícono de la página y de la tarjeta (nombre canónico de Material Symbols).
- Diseño fino de la portada en celular (Parte 1, punto 2).

## Parte 3 — Directorio de anexos (decidido por el usuario el 2026-12-02)

### Comportamiento

- Nueva página del portal **Directorio** (`/funcionarios/directorio.html`), solo con sesión (los anexos y
  correos internos no van al sitio público). Acceso en la portada del portal y en la barra lateral.
- Cada fila: **unidad** (obligatoria), **cargo o función** (p. ej. "Jefatura", "Estación de enfermería"),
  **nombre** (opcional), **anexo**, **teléfono directo** (opcional) y **correo** (opcional). Al menos anexo,
  teléfono o correo.
- Lista agrupada por unidad, en orden alfabético, con **un buscador** que filtra al escribir (por unidad,
  cargo, nombre o anexo). En celular, el teléfono directo es un enlace `tel:` y el correo un `mailto:`.
- Editan los mismos roles que Protocolos y Trámites (`PUEDEN_PUBLICAR`): agregar, editar y eliminar filas, con
  autor y fecha de la última modificación. Los cambios se ven al instante, sin regenerar el sitio.
- **Carga inicial pegando desde Excel** (o subiendo un CSV), con vista previa antes de guardar, igual que la
  carga masiva de cuentas: el directorio de anexos suele existir ya como planilla. Columnas:
  `unidad; cargo; nombre; anexo; telefono; correo`. Puede reemplazar todo el directorio o agregar filas.

### Cómo (decidido)

- Datos en Netlify Blobs (almacén `directorio`), nunca en el repositorio (contienen nombres de funcionarios).
- La lista inicial está **vacía**; mientras lo esté, la página muestra cómo cargarla (a quien puede editar) o
  "El directorio aún no está cargado" (al resto).
- API con sesión, mismo estilo que `/api/protocolos`. Pruebas para la validación de filas y el análisis del
  texto pegado (separador `;` o tabulador, encabezado opcional, filas vacías ignoradas).

### Queda al constructor

- Si el buscador corre en el navegador sobre la lista completa (lo esperable: pocos cientos de filas).
- Reutilizar o no el analizador de la carga masiva de cuentas.

### Paso del usuario

- Conseguir la planilla de anexos vigente y cargarla (o pedírselo a quien la tenga) antes del lanzamiento.

## Decisiones tomadas por Claude (el usuario puede corregirlas)

- **Permisos:** quien suba formularios de RR.HH. necesita rol Editor, con lo que también puede publicar en el
  muro y editar Protocolos. Se acepta para diciembre; permisos por área quedan fuera.
- **Lista inicial vacía** en vez de inventar títulos de formularios: así no aparecen trámites sin archivo.
- La Parte 1 va antes que la Parte 2 en el plan: es lo que bloquea el lanzamiento. Sin punto de control con
  el enfoque A: se construye B directamente.
- **Verificación sin gastar créditos:** todo se prueba localmente (`npm test`, `npm run build`, `netlify dev`
  para funciones, Edge Functions y Blobs). Se publica una sola vez, al final y solo cuando el usuario lo pida.
- **Ricarte Soto y Trabaja con Nosotros:** textos de reemplazo descritos arriba; el usuario los revisa en el
  sitio local antes de publicar.

## Respuestas del usuario (2026-12-02)

- Horario correcto de Farmacia: el de la página Horarios.
- Ricarte Soto: arreglarlo (sin texto "en proceso").
- Correo de RR.HH.: lo agrega el usuario después.
- Las personas de RR.HH. que subirán formularios **ya tienen cuenta** en el portal. Si no tienen rol Editor,
  un administrador se los cambia en *Administrar cuentas* (paso del usuario, incluido en el plan como
  casilla, junto con una instrucción breve para subir y reemplazar formularios).
