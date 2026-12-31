# Sitio web Hospital de Frutillar

Sitio estático hecho con [Eleventy](https://www.11ty.dev/) y Tailwind CSS, publicado en Netlify.
Las noticias, avisos e intranet se publican desde el **Portal Funcionarios** y se ven al instante, sin regenerar el sitio.
Las páginas fijas (horarios, servicios, autoridades) se editan desde el panel `/admin` (Decap CMS).

## Desarrollo local

```bash
npm install
npm run dev     # sitio en http://localhost:8080 (recompila HTML y CSS al guardar)
npm run build   # genera _site/
npm test        # pruebas del acceso de funcionarios
```

## Estructura

| Carpeta / archivo | Contenido |
|---|---|
| `_includes/base.njk` | Plantilla única: encabezado, menú, links de interés, pie |
| `_includes/componentes.njk` | Piezas reutilizables (banner, tarjetas, menús laterales) |
| `_includes/pagina-info.njk` | Plantilla común de Aranceles, Copago Cero y Ley Ricarte Soto |
| `_data/site.json` | Datos del hospital (dirección, teléfonos, enlaces) |
| `_data/nav.json` | Menú principal (escritorio y móvil salen de aquí) |
| `_data/links.json` | Links de interés |
| `_data/portal.json` | Accesos que aparecen en el Portal Funcionarios |
| `_data/*.json` (resto) | Contenido editable desde el CMS |
| `content/noticias/` | Noticias (Markdown) |
| `assets/css/site.css` | Estilos propios; Tailwind se compila en el build |
| `funcionarios/` | Páginas del Portal Funcionarios |
| `netlify/functions/` | API de ingreso y administración de cuentas |
| `netlify/edge-functions/` | Protección de las páginas `/funcionarios/*` |

## Portal Funcionarios (RUT / contraseña)

Las cuentas se guardan en **Netlify Blobs** (almacenamiento incluido en Netlify), sin base de datos externa.
Las contraseñas se guardan cifradas con *scrypt*; la sesión es una cookie firmada (`HttpOnly`, `Secure`,
`SameSite=Strict`) que dura 8 horas. Tras 5 intentos fallidos el RUT queda bloqueado 15 minutos.

### Puesta en marcha (una sola vez)

1. En Netlify → *Site configuration → Environment variables*, crear:
   - `SESSION_SECRET`: texto aleatorio de 32 caracteres o más (por ejemplo, el resultado de `openssl rand -base64 48`). Si se cambia, se cierran todas las sesiones.
   - `FUNCIONARIOS_SETUP_KEY`: una clave temporal para crear el primer administrador.
2. Volver a publicar el sitio.
3. Abrir `/funcionarios/configuracion-inicial.html`, ingresar la clave de configuración y los datos del administrador.
4. Borrar la variable `FUNCIONARIOS_SETUP_KEY` (la página deja de funcionar apenas existe un administrador, pero así queda cerrada del todo).

### Clave inicial

**Por defecto**, cada cuenta nueva (o restablecida) parte con los **4 primeros dígitos del RUT** como clave
(12.345.678-5 → `1234`). Vence a las 72 horas y el funcionario debe cambiarla en su primer ingreso; hasta
entonces no puede hacer nada más en el portal. Como el RUT no es secreto, conviene que la persona ingrese y la
cambie el mismo día en que se crea la cuenta.

Con `FUNCIONARIOS_CLAVE_ALEATORIA=si` se vuelve a la clave temporal aleatoria (se muestra una sola vez).

### Clave inicial común (opcional)

Si se define la variable `FUNCIONARIOS_CLAVE_INICIAL` (secreta, alcance *Functions*), todas las cuentas
nuevas (y las restablecidas) parten con esa clave en vez de una individual. Hay que volver a publicar después de crearla o cambiarla.

- El funcionario debe cambiarla en su primer ingreso y no puede volver a usarla como clave personal.
- **Vence a las 72 horas** de creada o restablecida la cuenta. Si no ingresó a tiempo, el administrador usa
  *Restablecer clave*, que vuelve a la clave común con 72 horas nuevas.
- Conviene comunicarla por un canal interno y cambiarla de vez en cuando.

Esta variable tiene prioridad sobre las otras dos opciones.

### Uso diario

- **Crear cuentas:** Portal → *Administrar cuentas*. La cuenta parte con la clave inicial (ver arriba) y el funcionario debe cambiarla en su primer ingreso. La **foto de perfil** es opcional: la puede subir el administrador (al crear o editar la cuenta) o el propio funcionario en *Mi cuenta* (clic en su nombre, arriba a la derecha). Se guarda recortada a 256 × 256 en Netlify Blobs y solo se ve dentro del portal.
- **Carga masiva:** *Administrar cuentas → Carga masiva de cuentas*. Se sube un CSV (o se pegan filas desde
  Excel) con `rut; nombre; cargo; correo; rol`; muestra una vista previa, omite las cuentas que ya existen y
  permite elegir cuánto dura la clave inicial (hasta 30 días). Los datos personales **no** se guardan en el
  repositorio: el CSV se procesa en el navegador y solo viajan las cuentas a la API.
- **Olvidó su contraseña:** en el ingreso, *¿Olvidó su contraseña?* envía un enlace (30 minutos, un solo uso) al correo de contacto de la cuenta. Usa las mismas variables `SMTP_*` de los formularios. Sin correo registrado, el administrador usa *Restablecer clave*.
- **Dejar sin acceso:** *Desactivar* (cierra sus sesiones abiertas).
- **Agregar accesos al portal:** editar `_data/portal.json`.

### Intranet

La portada del portal (`/funcionarios/`) es el muro de publicaciones de la intranet:

- **Leer:** cualquier cuenta activa. Se filtra por categoría y cada publicación muestra sus adjuntos.
- **Publicar:** cuentas con rol **Editor** o **Administrador** (botón *Publicar*). Se pueden adjuntar PDF, imágenes y archivos de Office de hasta 30 MB cada uno.
- **Editar o eliminar:** el autor de la publicación o un administrador.
- Los textos y archivos se guardan en Netlify Blobs (almacén `intranet`), no en GitHub, y solo se entregan a quien tiene sesión.
- Las categorías están en `netlify/lib/intranet.mjs` y los accesos de la barra lateral en `_data/portal.json`.

### Noticias del sitio público

Las noticias del sitio se publican desde el portal (ya no desde el CMS `/admin`):

- **Quién:** cuentas con rol **Comunicaciones** o **Administrador**. En *Publicar* eligen "Sitio web público"; en *Noticias del sitio* las editan o eliminan.
- **Cómo aparecen:** se guardan en Netlify Blobs (almacén `noticias`) y se ven **al instante**, sin regenerar el sitio
  (cada regeneración cuesta 15 créditos de Netlify). La primera imagen adjunta es la foto principal.
  - La página de cada noticia (`/noticias/<dirección>/`) la arma la función `noticia-pagina` con la plantilla
    `noticias/plantilla.html` (encabezado, menú y pie del sitio), con título e imagen para compartir en WhatsApp/Facebook.
  - Portada y *Noticias* traen una copia del último build y `assets/js/sitio-vivo.js` la reemplaza con lo vigente de `/api/sitio-vivo`.
  - Todo queda en la caché del CDN de Netlify (etiqueta `sitio-vivo`) y se purga al publicar, editar o eliminar.
    Si la purga fallara, lo nuevo se ve igual a los 5 minutos.
- **Build hook:** ya no se usa. Si existe la variable `NETLIFY_BUILD_HOOK` o un *build hook* en Netlify, bórrelos.
- Las noticias antiguas en `content/noticias/*.md` siguen funcionando; si existe una noticia del portal con la misma dirección, se muestra la del portal.

### Avisos (sitio público e intranet)

Comunicaciones o un administrador publica avisos breves desde **Portal → Avisos** (cambios de horario,
cortes de servicio, feriados) y elige dónde se muestran: **sitio público**, **solo intranet** o **ambos**.
Aparecen en una franja bajo el menú (del sitio o del portal); máximo 5 a la vez en cada lugar. Los de
"solo intranet" se piden con sesión a `/api/avisos/intranet` y nunca salen por las API públicas ni en el HTML. Con fecha de término, el aviso se oculta solo ese día. Igual que las noticias,
se ven al instante (vía `/api/sitio-vivo`), sin regenerar el sitio.

### Roles

| Rol | Intranet | Sitio público | Cuentas |
|---|---|---|---|
| Funcionario | Lee | — | — |
| Editor | Lee y publica | — | — |
| Comunicaciones | Lee y publica | Publica noticias | — |
| Administrador | Todo | Todo | Administra |

### Más adelante

Si el hospital adopta una base de datos o un directorio institucional, solo hay que reemplazar
`netlify/lib/usuarios.mjs`; las páginas y la API no cambian.

## Formularios (consultas y actualización de datos)

Usan **Netlify Forms** (gratis e ilimitado en los planes por créditos):

| Formulario | Dónde | Nombre en Netlify |
|---|---|---|
| Consultas | `/contacto.html` | `contacto` |
| Actualiza tus datos | `/actualiza-tus-datos.html` y desplegable en `/contacto.html` | `actualizacion-datos` |

El formulario de datos está en `_includes/form-actualiza-datos.njk` y ambos los maneja `assets/js/formularios.mjs`
(validación, RUT, secciones condicionales). Cada envío trae un asunto propio (campo oculto `subject`).

**Requisito:** Netlify → *Forms* → **Enable form detection** y volver a publicar. Sin esto Netlify rechaza los envíos
(el formulario muestra "No pudimos enviar su consulta").

### Correo con diseño y ficha en PDF

Cada envío verificado (no spam) ejecuta la función `submission-created`, que manda un correo con el diseño del hospital
y adjunta la ficha en PDF (`netlify/lib/fichas.mjs`): folio (`CON-2026-00012`, `ACT-2026-00003`), resumen, mensaje,
datos por sección, plazo legal si es un reclamo y un recuadro de **uso interno** (OIRS / SOME) para completar a mano.
"Responder" en el correo le contesta directo a quien escribió.

Quien completó el formulario recibe además una **confirmación** con su folio, copia de lo que envió y un comprobante
en PDF (sin el recuadro de uso interno), si dejó un correo válido. Si responde a esa confirmación, la respuesta llega
al hospital. Si falla solo la confirmación (p. ej. un correo mal escrito), el correo interno igual se envía.

Configuración (Netlify → *Project configuration → Environment variables*, alcance *Functions*):

| Variable | Valor |
|---|---|
| `SMTP_HOST` | Servidor de salida. Con una cuenta Gmail del hospital: `smtp.gmail.com` |
| `SMTP_PORT` | `465` (por defecto) |
| `SMTP_USER` | La cuenta que envía (p. ej. `xxxx@gmail.com`) |
| `SMTP_PASS` | Con Gmail: una **contraseña de aplicación** (Cuenta de Google → Seguridad → Verificación en 2 pasos → Contraseñas de aplicaciones), no la clave normal |
| `CORREO_FORMULARIOS` | Destinatarios, separados por coma. Por defecto `pablo.merino@ssdr.gob.cl` |
| `CORREO_CONTACTO` / `CORREO_ACTUALIZACION` | Opcional: destinatarios propios de cada formulario (p. ej. OIRS y SOME) |
| `CORREO_REMITENTE` | Opcional: `"Hospital de Frutillar" <cuenta@gmail.com>` |
| `COPIA_AL_REMITENTE` | `no` para desactivar la confirmación a quien envió el formulario (por defecto se envía) |
| `CORREO_RESPONDER_A` | Opcional: a dónde llegan las respuestas a esa confirmación (por defecto, los mismos destinatarios) |
| `COPIA_NO_RESPONDER` | `si`: la confirmación sale como correo automático que no recibe respuestas (usar como `SMTP_USER` un buzón "no responder") |
| `CORREO_PARA_SEGUIMIENTO` | Con lo anterior: correo que se indica para agregar información (p. ej. el de la OIRS) |

Después de crear o cambiar las variables hay que volver a publicar. Si el correo falla, el envío igual queda en
Netlify → *Forms* y el error aparece en *Logs → Functions → submission-created*.
No es necesario activar además la notificación por correo de Netlify (llegaría duplicado y sin formato).

Los envíos también quedan en Netlify → *Forms*. Contienen datos personales: limitar quién tiene acceso al equipo de Netlify.

## Campañas de la portada (banner rotativo y campañas del Minsal)

Están en `_data/campanas.json`: `rotativo` (láminas del banner) y `campanas` (columna "Campañas del
Ministerio de Salud"). También se editan en `/admin` → Campañas de salud. Se mantienen solas con tres campos:

- `meses` (1–12; vacío = todo el año): todas van en el HTML y el navegador muestra solo las del mes en curso,
  así no hace falta regenerar el sitio cuando cambia el mes.
- `hasta` (AAAA-MM-DD): último día en que se muestra. Después se apaga sola (también sin regenerar).
  Desde 30 días antes, el Portal Funcionarios muestra a Comunicaciones y Administración el recuadro
  **"Campañas de la portada por revisar"**: hay que actualizar el enlace (las páginas del Minsal cambian de
  dirección cada año) y mover la fecha.
- `apagada: true`: no se muestra nunca. Es para alertas que no siguen un calendario.

En los textos, `{año}` se reemplaza por el año en curso (p. ej. "Campaña de Vacunación {año}").
La regla está en un solo lugar, `assets/js/vigencia.js` (la usan el build, la portada y el portal).

**Encender o apagar láminas del banner (sin publicar el sitio):** Portal → *Campañas*
(`/funcionarios/campanas.html`, Comunicaciones o Administración). Cada lámina puede estar:

- **Automática** (por defecto): sigue su calendario de arriba.
- **Encendida**: se muestra aunque no sea su temporada o esté apagada por defecto. Con fecha opcional; después
  de ese día vuelve sola a automática.
- **Apagada**: no se muestra.

Se guarda en Netlify Blobs (almacén `campanas`, `netlify/lib/campanas.mjs`), sale por `/api/sitio-vivo` y la
portada lo aplica al instante. Todas las láminas van en el HTML (las que no corresponden, ocultas) para poder
encenderlas sin regenerar. El texto, el enlace y los meses se siguen cambiando en `/admin`.

**Marea roja:** la lámina parte apagada, porque las alertas las declara la Seremi y no siguen los meses.
Cuando haya una alerta en la zona, enciéndala en Portal → *Campañas* (idealmente con fecha de término).

Colores (`estilo`): amarillo, naranjo, azul, institucional, rojo, verde, lago, gris, cafe.
Dibujos (`arte`): ver `_includes/campana-arte.njk`.

## Protocolos clínicos (intranet)

`/funcionarios/protocolos.html` se carga en vivo desde `/api/protocolos`. Editores, Comunicaciones y
administradores **suben protocolos en PDF o Word** (hasta 30 MB, por partes), los editan, los reemplazan por una
versión nueva (la anterior queda guardada; se conservan las últimas 5) o los eliminan, sin regenerar el sitio.
Opcionalmente llevan código, versión y fecha de vigencia ("Vence pronto" a 90 días, "Vencido" después).
Los archivos solo se entregan con sesión y si pertenecen a un protocolo. Las áreas y la lista inicial (enlaces de
Drive) están en `netlify/lib/protocolos-base.mjs`; esa lista se usa hasta el primer cambio desde el portal.

## Trámites y documentos (intranet)

`/funcionarios/documentos.html` se carga en vivo desde `/api/documentos` (archivos en `/api/documentos-archivos`).
Usa la misma biblioteca que los protocolos (`netlify/lib/biblioteca.mjs`), con su propio almacén `documentos`.
Editores, Comunicaciones y administradores agregan, editan y eliminan documentos (enlace o PDF/Word subido); el resto
solo los lee. Cada documento puede llevar `instrucciones` (hasta 500 caracteres) con los pasos del trámite.
Para agregar un área nueva, editar `netlify/lib/documentos-base.mjs`; si se crea un archivo base nuevo, sumarlo a
`SUELTOS` en `_data/iconos.js` para que sus íconos se incluyan en la fuente.

## Directorio de anexos (intranet)

`/funcionarios/directorio.html` se carga en vivo desde `/api/directorio`. La API incluye `/api/directorio/importar`,
que recibe la planilla pegada (o un CSV) y, con `confirmar: false`, devuelve solo la vista previa; con
`confirmar: true` guarda (modo `reemplazar` o `agregar`). Columnas: `unidad; cargo; nombre; anexo; telefono; correo`.
Editores, Comunicaciones y administradores agregan, editan, eliminan y cargan desde Excel; el resto solo consulta.
Los datos viven solo en el almacén `directorio` de Netlify Blobs: no hay archivo en el repositorio.

## Buscador

`/buscar.html` (ícono **Buscar** en el menú) usa [Pagefind](https://pagefind.app): el índice se genera al final del
build (`npm run build:buscador`) con el contenido de `<main data-pagefind-body>` de las páginas públicas; el portal y
las páginas `noindex` no se indexan. No necesita servidor ni gasta funciones. Lo editado en vivo desde la intranet
(noticias del portal, Contenido del sitio) entra al índice en el siguiente build.

## Íconos

Las fuentes de texto (Public Sans y Barlow Condensed) están en `assets/fonts/` (copiadas de @fontsource 5.1, subconjunto latino), sin depender de Google Fonts. La letra gob CL se sirve **sin instrucciones de ajuste a píxeles** (*hinting*): con ellas, Windows aplanaba las tildes en
tamaños chicos ("Reloncavī"). Si se reemplazan esos archivos, repetirlo (`pyftsubset … --no-hinting`) y subir el `?v=`. Por lo mismo,
las etiquetas chicas van en minúscula normal, no en mayúsculas.

Los íconos son de Material Symbols (licencia Apache 2.0) y también se sirven desde el sitio:
`assets/fonts/iconos.woff2` trae **solo los que se usan** (lista calculada en `_data/iconos.js`). Al agregar un ícono nuevo,
ejecutar `npm run iconos` y guardar los dos archivos que cambia; mientras no se haga, el sitio vuelve solo a Google Fonts. Usar siempre el nombre canónico (p. ej.
`keyboard_arrow_down`, no `expand_more`): si una página usa un nombre que no está en
`scripts/material-symbols-nombres.txt`, **el build falla** para no publicar íconos rotos.

## Contenido del sitio editable desde la intranet

**Portal → Contenido del sitio** (roles Comunicaciones y Administrador): textos y fotos de **Servicios**,
**Horarios**, **Autoridades**, **Preguntas frecuentes**, **Visitas**, **Transparencia** y las **cifras de la
portada** (funcionarios, población). Los cambios se ven al instante y **no regeneran el sitio** (no gastan los
15 créditos por publicación).

- Se guardan en Netlify Blobs (almacén `contenido`): solo lo que difiere del repositorio, con autor, fecha e
  historial. "Volver al original" deja el texto de `_data/*.json`.
- Las páginas marcan cada campo con `{% campo ruta, base, "p", "clases" %}` (y `data-c-foto` para las fotos);
  `assets/js/sitio-vivo.js` aplica lo editado desde `/api/sitio-vivo`. En cada build, lo editado también queda
  en el HTML.
- Las rutas usan identificadores estables (`servicios:servicios#farmacia.horario`); los campos permitidos
  están en `netlify/lib/contenido-campos.mjs`.
- Los textos con formato (respuestas de FAQ, descripciones de Transparencia, información clínica de Visitas)
  usan `{% campoMd ruta, base, "clases" %}`: Markdown simple (**negrita**, listas con "- ", enlaces), sin HTML.
- Los datos opcionales (p. ej. "Visitas por paciente") van siempre en el HTML con `data-c-ocultar-vacio`, para
  poder completarlos o vaciarlos desde la intranet.
- Estas secciones ya no están en el CMS `/admin`. Agregar o quitar un servicio, una fila de horario, una
  autoridad, una pregunta o una sección de Transparencia sigue siendo un cambio de código (con su `id`).
