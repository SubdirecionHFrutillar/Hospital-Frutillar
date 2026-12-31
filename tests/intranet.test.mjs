// Pruebas de la intranet (publicaciones y archivos), con almacén en memoria.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.FUNCIONARIOS_STORE = "memoria";
process.env.SESSION_SECRET = "s".repeat(40);
process.env.FUNCIONARIOS_SETUP_KEY = "llave-de-prueba";
globalThis.Netlify = { env: { get: (k) => process.env[k] } };

const { _reiniciarAlmacenesPrueba } = await import("../netlify/lib/almacen.mjs");
const ingresar = (await import("../netlify/functions/auth-ingresar.mjs")).default;
const cambiar = (await import("../netlify/functions/auth-cambiar-clave.mjs")).default;
const admin = (await import("../netlify/functions/admin-usuarios.mjs")).default;
const config = (await import("../netlify/functions/configuracion-inicial.mjs")).default;
const pubs = (await import("../netlify/functions/intranet-publicaciones.mjs")).default;
const archivos = (await import("../netlify/functions/intranet-archivos.mjs")).default;

const BASE = "https://hospital.test";
function req(ruta, { metodo = "GET", datos, cookie, headers = {}, cuerpo } = {}) {
  const h = { origin: BASE, ...headers };
  if (datos) h["content-type"] = "application/json";
  if (cookie) h.cookie = cookie;
  return new Request(BASE + ruta, { method: metodo, headers: h, body: cuerpo ?? (datos ? JSON.stringify(datos) : undefined) });
}
const cookieDe = (r) => r.headers.get("set-cookie").split(";")[0];
const login = (rut, clave) => ingresar(req("/api/auth/ingresar", { metodo: "POST", datos: { rut, clave } }));

/** Crea admin + una cuenta con el rol pedido (ya con clave personal) y devuelve sus cookies. */
async function preparar() {
  await config(req("/api/configuracion-inicial", { metodo: "POST", datos: { claveConfiguracion: "llave-de-prueba", rut: "11111111-1", nombre: "Admin", clave: "Frutillar2026" } }));
  const cAdmin = cookieDe(await login("11111111-1", "Frutillar2026"));
  const cuenta = async (rut, nombre, rol) => {
    const r = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut, nombre, rol } }));
    const temp = (await r.json()).claveTemporal;
    const c = cookieDe(await login(rut, temp));
    const r2 = await cambiar(req("/api/auth/cambiar-clave", { metodo: "POST", cookie: c, datos: { actual: temp, nueva: "Lago2026sur" } }));
    return cookieDe(r2);
  };
  return { cAdmin, cEditor: await cuenta("12345678-5", "Editora Bienestar", "editor"), cFunc: await cuenta("10000013-K", "Luis Soto", "funcionario") };
}

beforeEach(() => _reiniciarAlmacenesPrueba());

test("Intranet: publicar con adjunto, listar, ver, descargar y permisos", async () => {
  const { cAdmin, cEditor, cFunc } = await preparar();

  // Sin sesión
  assert.equal((await pubs(req("/api/intranet/publicaciones"), { params: {} })).status, 401);

  // Funcionario no puede subir ni publicar
  let r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cFunc, headers: { "content-type": "application/pdf", "x-nombre": "a.pdf" }, cuerpo: new Uint8Array([37, 80, 68, 70]) }), { params: {} });
  assert.equal(r.status, 403);

  // Tipo no permitido
  r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "text/html", "x-nombre": "x.html" }, cuerpo: "<script>" }), { params: {} });
  assert.equal(r.status, 415);

  // Un PDF con algunos bytes antes de la firma (permitido por la norma) se acepta
  r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "application/pdf", "x-nombre": "escaneado.pdf" }, cuerpo: new Uint8Array([0xef, 0xbb, 0xbf, 37, 80, 68, 70, 45]) }), { params: {} });
  assert.equal(r.status, 201);

  // Contenido disfrazado: HTML declarado como PDF o como imagen se rechaza
  for (const tipo of ["application/pdf", "image/png", "image/jpeg"]) {
    r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": tipo, "x-nombre": "x" }, cuerpo: "<html><script>alert(1)</script>" }), { params: {} });
    assert.equal(r.status, 415, `HTML disfrazado de ${tipo}`);
  }

  // Editor sube PDF y publica
  r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "application/pdf", "x-nombre": encodeURIComponent("Menú octubre.pdf") }, cuerpo: new Uint8Array([37, 80, 68, 70, 45]) }), { params: {} });
  assert.equal(r.status, 201);
  const archivo = (await r.json()).archivo;
  assert.equal(archivo.nombre, "Menú octubre.pdf");

  r = await pubs(req("/api/intranet/publicaciones", { metodo: "POST", cookie: cEditor, datos: { titulo: "Menú casino octubre", categoria: "Casino", area: "Casino", cuerpo: "Revise el **menú**.", adjuntos: [archivo.id] } }), { params: {} });
  assert.equal(r.status, 201);
  const pub = (await r.json()).publicacion;
  assert.equal(pub.adjuntos[0].nombre, "Menú octubre.pdf");

  // Publicación con fecha antigua (migración) queda después en el listado
  await pubs(req("/api/intranet/publicaciones", { metodo: "POST", cookie: cAdmin, datos: { titulo: "Acta 22.09", categoria: "Actas", fecha: "2026-09-22T12:00:00Z", autorNombre: "Pablo Vásquez S." } }), { params: {} });

  // Funcionario ve el listado ordenado por fecha y puede filtrar
  r = await pubs(req("/api/intranet/publicaciones", { cookie: cFunc }), { params: {} });
  let lista = await r.json();
  assert.equal(lista.total, 2);
  assert.equal(lista.publicaciones[0].titulo, "Menú casino octubre");
  assert.equal(lista.publicaciones[1].autor, "Pablo Vásquez S.");
  assert.equal(lista.puedePublicar, false);
  r = await pubs(req("/api/intranet/publicaciones?categoria=Actas", { cookie: cFunc }), { params: {} });
  assert.equal((await r.json()).total, 1);

  // Detalle y descarga
  r = await pubs(req(`/api/intranet/publicaciones/${pub.id}`, { cookie: cFunc }), { params: { id: pub.id } });
  const det = await r.json();
  assert.equal(det.puedeEditar, false);
  r = await archivos(req(`/api/intranet/archivos/${archivo.id}`, { cookie: cFunc }), { params: { id: archivo.id } });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "application/pdf");
  assert.equal(new Uint8Array(await r.arrayBuffer()).length, 5);
  assert.equal((await archivos(req(`/api/intranet/archivos/${archivo.id}`), { params: { id: archivo.id } })).status, 401, "sin sesión no se descarga");

  // Funcionario no puede editar ni borrar
  r = await pubs(req(`/api/intranet/publicaciones/${pub.id}`, { metodo: "DELETE", cookie: cFunc }), { params: { id: pub.id } });
  assert.equal(r.status, 403);

  // Autor edita y quita el adjunto → el archivo se elimina
  r = await pubs(req(`/api/intranet/publicaciones/${pub.id}`, { metodo: "PATCH", cookie: cEditor, datos: { titulo: "Menú casino octubre (actualizado)", categoria: "Casino", cuerpo: "Nuevo menú", adjuntos: [] } }), { params: { id: pub.id } });
  assert.equal(r.status, 200);
  assert.equal((await archivos(req(`/api/intranet/archivos/${archivo.id}`, { cookie: cFunc }), { params: { id: archivo.id } })).status, 404);

  // El editor no puede borrar lo que publicó el admin; el admin sí puede borrar lo del editor
  const otra = (await (await pubs(req("/api/intranet/publicaciones", { cookie: cFunc }), { params: {} })).json()).publicaciones.find((p) => p.categoria === "Actas");
  assert.equal((await pubs(req(`/api/intranet/publicaciones/${otra.id}`, { metodo: "DELETE", cookie: cEditor }), { params: { id: otra.id } })).status, 403);
  assert.equal((await pubs(req(`/api/intranet/publicaciones/${pub.id}`, { metodo: "DELETE", cookie: cAdmin }), { params: { id: pub.id } })).status, 200);
  lista = await (await pubs(req("/api/intranet/publicaciones", { cookie: cFunc }), { params: {} })).json();
  assert.equal(lista.total, 1);
});

test("Intranet: validaciones", async () => {
  const { cEditor } = await preparar();
  let r = await pubs(req("/api/intranet/publicaciones", { metodo: "POST", cookie: cEditor, datos: { titulo: "" } }), { params: {} });
  assert.equal(r.status, 400);
  r = await pubs(req("/api/intranet/publicaciones", { metodo: "POST", cookie: cEditor, datos: { titulo: "Futuro", fecha: "2099-01-01" } }), { params: {} });
  assert.equal(r.status, 400);
  r = await pubs(req("/api/intranet/publicaciones", { metodo: "POST", cookie: cEditor, datos: { titulo: "Categoría rara", categoria: "<script>" } }), { params: {} });
  assert.equal((await r.json()).publicacion.categoria, "General");
  r = await pubs(req("/api/intranet/publicaciones/../../x", { cookie: cEditor }), { params: { id: "../../x" } });
  assert.equal(r.status, 404);
});

test("Noticias del sitio: solo Comunicaciones/Admin publican; API pública y archivos públicos", async () => {
  const { cAdmin, cEditor, cFunc } = await preparar();
  const noticias = (await import("../netlify/functions/noticias.mjs")).default;
  const narch = (await import("../netlify/functions/noticias-archivos.mjs")).default;

  // Cuenta de Comunicaciones
  const r0 = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "15555555-6", nombre: "Comunicaciones", rol: "comunicaciones" } }));
  assert.equal(r0.status, 201, await r0.clone().text());
  const temp = (await r0.json()).claveTemporal;
  let c = cookieDe(await login("15555555-6", temp));
  c = cookieDe(await cambiar(req("/api/auth/cambiar-clave", { metodo: "POST", cookie: c, datos: { actual: temp, nueva: "Prensa2026sur" } })));

  // Editor y funcionario no pueden
  for (const ck of [cEditor, cFunc]) {
    assert.equal((await noticias(req("/api/noticias", { metodo: "POST", cookie: ck, datos: { titulo: "x", resumen: "y" } }), { params: {} })).status, 403);
  }
  // Comunicaciones sube imagen y publica
  let r = await narch(req("/api/noticias-archivos", { metodo: "POST", cookie: c, headers: { "content-type": "image/png", "x-nombre": "foto.png" }, cuerpo: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) }), { params: {} });
  assert.equal(r.status, 201);
  const foto = (await r.json()).archivo;
  r = await noticias(req("/api/noticias", { metodo: "POST", cookie: c, datos: { titulo: "Llega nueva ambulancia a la base SAMU", resumen: "La base SAMU Frutillar recibe una ambulancia de alta tecnología.", categoria: "Institucional", cuerpo: "Texto", destacada: true, adjuntos: [foto.id] } }), { params: {} });
  assert.equal(r.status, 201);
  const n = (await r.json()).noticia;
  assert.equal(n.slug, "llega-nueva-ambulancia-a-la-base-samu");
  assert.equal(n.imagen, foto.id);

  // Mismo título → dirección única
  r = await noticias(req("/api/noticias", { metodo: "POST", cookie: c, datos: { titulo: "Llega nueva ambulancia a la base SAMU", resumen: "Duplicada para probar la dirección única." } }), { params: {} });
  assert.equal((await r.json()).noticia.slug, "llega-nueva-ambulancia-a-la-base-samu-2");

  // Falta resumen
  r = await noticias(req("/api/noticias", { metodo: "POST", cookie: c, datos: { titulo: "Sin resumen" } }), { params: {} });
  assert.equal(r.status, 400);

  // Admin puede fijar la dirección (migración); comunicaciones no
  r = await noticias(req("/api/noticias", { metodo: "POST", cookie: cAdmin, datos: { titulo: "Operativo rural", resumen: "Operativo de salud comunitaria en sector rural.", slug: "operativo-rural", fecha: "2026-05-19T12:00:00Z" } }), { params: {} });
  assert.equal((await r.json()).noticia.slug, "operativo-rural");

  // API pública sin sesión
  r = await noticias(req("/api/noticias/publicas"), { params: { id: "publicas" } });
  const pub = (await r.json()).noticias;
  assert.equal(pub.length, 3);
  // Archivo público sin sesión, con caché larga
  r = await narch(req(`/api/noticias-archivos/${foto.id}`), { params: { id: foto.id } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("cache-control"), /immutable/);

  // Gestión requiere sesión
  assert.equal((await noticias(req("/api/noticias"), { params: {} })).status, 401);

  // Editar y eliminar
  r = await noticias(req(`/api/noticias/${n.id}`, { metodo: "PATCH", cookie: c, datos: { titulo: "Llega nueva ambulancia", resumen: "Resumen corregido de la noticia.", adjuntos: [] } }), { params: { id: n.id } });
  const ed = (await r.json()).noticia;
  assert.equal(ed.slug, "llega-nueva-ambulancia-a-la-base-samu", "la dirección no cambia al editar el título");
  assert.equal(ed.imagen, null);
  assert.equal((await narch(req(`/api/noticias-archivos/${foto.id}`), { params: { id: foto.id } })).status, 404, "la foto quitada se borra");
  assert.equal((await noticias(req(`/api/noticias/${n.id}`, { metodo: "DELETE", cookie: c }), { params: { id: n.id } })).status, 200);
});

test("Archivos grandes: subida por partes y descarga completa", async () => {
  const { cEditor, cFunc } = await preparar();
  const total = 3, tam = 4 * 1024 * 1024;
  const subida = "0123456789abcdef";
  let r;
  for (let i = 0; i < total; i++) {
    const parte = new Uint8Array(i === total - 1 ? 1000 : tam).fill(65 + i);
    if (i === 0) parte.set([37, 80, 68, 70, 45]); // el archivo empieza con la firma de un PDF ("%PDF-")
    r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "application/pdf", "x-nombre": "Boletin.pdf", "x-subida": subida, "x-parte": String(i), "x-partes": String(total) }, cuerpo: parte }), { params: {} });
    assert.equal(r.status, i < total - 1 ? 202 : 201);
  }
  const a = (await r.json()).archivo;
  assert.equal(a.tamano, 2 * tam + 1000);
  r = await archivos(req(`/api/intranet/archivos/${a.id}`, { cookie: cFunc }), { params: { id: a.id } });
  const bytes = new Uint8Array(await r.arrayBuffer());
  assert.equal(bytes.length, 2 * tam + 1000);
  assert.equal(bytes[0], 37);
  assert.equal(bytes[10], 65);
  assert.equal(bytes[tam], 66);
  assert.equal(bytes.at(-1), 67);
  // Parte inválida
  r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "application/pdf", "x-subida": subida, "x-parte": "5", "x-partes": "3" }, cuerpo: new Uint8Array(10) }), { params: {} });
  assert.equal(r.status, 400);
  // Un envío simple > 5 MB se rechaza
  r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "application/pdf" }, cuerpo: new Uint8Array(6 * 1024 * 1024) }), { params: {} });
  assert.equal(r.status, 413);
});

test("Miniaturas de imágenes: solo editores las suben; el listado las usa y cae al original si faltan", async () => {
  const { cEditor, cFunc } = await preparar();
  const foto = new Uint8Array(2000).fill(7);
  foto.set([255, 216, 255]); // firma JPEG
  let r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "image/jpeg", "x-nombre": "foto.jpg" }, cuerpo: foto }), { params: {} });
  const { archivo } = await r.json();
  const p = { id: archivo.id };

  // Sin miniatura: ?tam=min entrega el original con caché corta
  r = await archivos(req(`/api/intranet/archivos/${archivo.id}?tam=min`, { cookie: cFunc }), { params: p });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy") || "", /sandbox/, "las imágenes se entregan sin poder ejecutar nada");
  assert.equal((await r.arrayBuffer()).byteLength, 2000);
  assert.match(r.headers.get("cache-control"), /max-age=3600/);

  // Funcionario no puede subir miniaturas; tipo y tamaño se validan
  const mini = (cookie, tipo, cuerpo) => archivos(req(`/api/intranet/archivos/${archivo.id}/miniatura`, { metodo: "POST", cookie, headers: { "content-type": tipo }, cuerpo }), { params: { ...p, accion: "miniatura" } });
  assert.equal((await mini(cFunc, "image/webp", new Uint8Array(10))).status, 403);
  assert.equal((await mini(cEditor, "image/png", new Uint8Array(10))).status, 415);
  assert.equal((await mini(cEditor, "image/webp", new Uint8Array(400 * 1024))).status, 413);
  assert.equal((await mini(cEditor, "image/webp", new Uint8Array(300))).status, 404, "contenido que no es WebP");
  assert.equal((await mini(cEditor, "image/webp", Object.assign(new Uint8Array(300), { 0: 82, 1: 73, 2: 70, 3: 70, 8: 87, 9: 69, 10: 66, 11: 80 }))).status, 201);

  r = await archivos(req(`/api/intranet/archivos/${archivo.id}?tam=min`, { cookie: cFunc }), { params: p });
  assert.equal((await r.arrayBuffer()).byteLength, 300);
  assert.equal(r.headers.get("content-type"), "image/webp");
  assert.match(r.headers.get("cache-control"), /immutable/);

  // Un PDF no admite miniatura
  r = await archivos(req("/api/intranet/archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "application/pdf", "x-nombre": "a.pdf" }, cuerpo: new Uint8Array([37, 80, 68, 70]) }), { params: {} });
  const pdf = (await r.json()).archivo;
  // Un PDF sí acepta miniatura (su primera página, para la vista previa del muro)
  r = await archivos(req(`/api/intranet/archivos/${pdf.id}/miniatura`, { metodo: "POST", cookie: cEditor, headers: { "content-type": "image/webp" }, cuerpo: Object.assign(new Uint8Array(16), { 0: 82, 1: 73, 2: 70, 3: 70, 8: 87, 9: 69, 10: 66, 11: 80 }) }), { params: { id: pdf.id, accion: "miniatura" } });
  assert.equal(r.status, 201);
  r = await archivos(req(`/api/intranet/archivos/${pdf.id}?tam=min`, { cookie: cEditor }), { params: { id: pdf.id } });
  assert.equal(r.headers.get("content-type"), "image/webp");
});

test("Avisos del sitio: solo Comunicaciones/Admin; validación, máximo y API pública de vigentes", async () => {
  const avisos = (await import("../netlify/functions/avisos.mjs")).default;
  const { cAdmin, cEditor } = await preparar();
  const crear = (cookie, datos) => avisos(req("/api/avisos", { metodo: "POST", cookie, datos }), { params: {} });

  assert.equal((await crear(cEditor, { texto: "Aviso de prueba" })).status, 403, "editor de intranet no publica en el sitio");
  assert.equal((await crear(cAdmin, { texto: "Hola" })).status, 400, "texto muy corto");
  assert.equal((await crear(cAdmin, { texto: "Aviso con enlace raro", url: "javascript:alert(1)" })).status, 400);
  assert.equal((await crear(cAdmin, { texto: "Aviso que ya venció", hasta: "2000-01-01" })).status, 400);

  let r = await crear(cAdmin, { texto: "Farmacia cerrada el feriado", tipo: "importante", url: "/horarios.html", hasta: "2999-12-31" });
  assert.equal(r.status, 201);
  const { aviso } = await r.json();
  assert.equal(aviso.tipo, "importante");
  for (let i = 0; i < 4; i++) assert.equal((await crear(cAdmin, { texto: `Aviso número ${i}` })).status, 201);
  assert.equal((await crear(cAdmin, { texto: "Uno de más" })).status, 409, "máximo 5 avisos");

  r = await avisos(req("/api/avisos/vigentes"), { params: { id: "vigentes" } });
  assert.equal((await r.json()).avisos.length, 5, "la lista pública no requiere sesión");
  assert.equal((await avisos(req("/api/avisos"), { params: {} })).status, 401);

  r = await avisos(req(`/api/avisos/${aviso.id}`, { metodo: "DELETE", cookie: cAdmin }), { params: { id: aviso.id } });
  assert.equal(r.status, 200);
  r = await avisos(req("/api/avisos/vigentes"), { params: { id: "vigentes" } });
  assert.equal((await r.json()).avisos.length, 4);
});

test("Noticias en vivo: página armada al momento, API pública con caché y sin HTML del autor", async () => {
  const { cAdmin } = await preparar();
  const noticias = (await import("../netlify/functions/noticias.mjs")).default;
  const pagina = (await import("../netlify/functions/noticia-pagina.mjs")).default;
  const vivo = (await import("../netlify/functions/sitio-vivo.mjs")).default;
  const avisos = (await import("../netlify/functions/avisos.mjs")).default;

  // La función descarga la plantilla y el 404 del propio sitio
  const PLANTILLA = '<html><head><title>__NOTICIA_TITULO__ - Hospital</title><meta name="description" content="__NOTICIA_RESUMEN__">'
    + '<link rel="canonical" href="https://hospital.test/noticias/plantilla.html"><meta property="og:image" content="https://hospital.test/__NOTICIA_IMAGEN__">'
    + "</head><body><main><!--__NOTICIA_CUERPO__--></main></body></html>";
  const fetchOriginal = globalThis.fetch;
  const pedidas = [];
  globalThis.fetch = async (url) => {
    pedidas.push(String(url));
    if (String(url).endsWith("/noticias/plantilla.html")) return new Response(PLANTILLA);
    if (String(url).endsWith("/404.html")) return new Response("<h1>No encontrada</h1>");
    return fetchOriginal(url);
  };
  try {
    let r = await noticias(req("/api/noticias", { metodo: "POST", cookie: cAdmin, datos: {
      titulo: 'Vacunación "influenza" <2026>', resumen: "Campaña de vacunación en el hospital & CESFAM.", categoria: "Salud",
      cuerpo: "**Horario:** 08:00 a 17:00\n\n<script>alert(1)</script>",
    } }), { params: {} });
    assert.equal(r.status, 201);
    const n = (await r.json()).noticia;

    // Página: datos escapados en <head>, Markdown interpretado y HTML crudo neutralizado
    r = await pagina(req(`/noticias/${n.slug}/`), { params: { slug: n.slug } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("netlify-cdn-cache-control"), /s-maxage/);
    assert.equal(r.headers.get("netlify-cache-tag"), "sitio-vivo");
    const html = await r.text();
    assert.match(html, /<title>Vacunación &quot;influenza&quot; &lt;2026&gt; - Hospital<\/title>/);
    assert.match(html, /content="Campaña de vacunación en el hospital &amp; CESFAM\."/);
    assert.match(html, new RegExp(`href="https://hospital.test/noticias/${n.slug}/"`));
    assert.match(html, /og:image" content="https:\/\/hospital.test\/img\/hero-hospital.jpg"/, "sin foto usa la imagen del hospital");
    assert.match(html, /<strong>Horario:<\/strong>/);
    assert.doesNotMatch(html, /<script>alert/);
    assert.doesNotMatch(html, /__NOTICIA_/);

    // Sin barra final → redirige a la dirección canónica
    r = await pagina(req(`/noticias/${n.slug}`), { params: { slug: n.slug } });
    assert.equal(r.status, 301);
    assert.equal(r.headers.get("location"), `/noticias/${n.slug}/`);

    // Inexistente → 404 del sitio
    r = await pagina(req("/noticias/no-existe/"), { params: { slug: "no-existe" } });
    assert.equal(r.status, 404);
    assert.match(await r.text(), /No encontrada/);

    // API pública: resumen de noticias + avisos vigentes, sin sesión y en caché del CDN
    await avisos(req("/api/avisos", { metodo: "POST", cookie: cAdmin, datos: { texto: "Corte de agua programado el lunes", tipo: "importante" } }), { params: {} });
    r = await vivo(req("/api/sitio-vivo"));
    assert.equal(r.status, 200);
    assert.match(r.headers.get("netlify-cdn-cache-control"), /durable/);
    const d = await r.json();
    assert.equal(d.noticias.length, 1);
    assert.equal(d.noticias[0].url, `/noticias/${n.slug}/`);
    assert.equal(d.noticias[0].cuerpo, undefined, "el listado no trae el cuerpo");
    assert.equal(d.avisos.length, 1);

    // Editar se refleja de inmediato; eliminar deja la dirección en 404
    await noticias(req(`/api/noticias/${n.id}`, { metodo: "PATCH", cookie: cAdmin, datos: { titulo: "Vacunación influenza 2026", resumen: "Resumen corregido de la campaña.", adjuntos: [] } }), { params: { id: n.id } });
    r = await pagina(req(`/noticias/${n.slug}/`), { params: { slug: n.slug } });
    assert.match(await r.text(), /<title>Vacunación influenza 2026 - Hospital<\/title>/);
    await noticias(req(`/api/noticias/${n.id}`, { metodo: "DELETE", cookie: cAdmin }), { params: { id: n.id } });
    assert.equal((await pagina(req(`/noticias/${n.slug}/`), { params: { slug: n.slug } })).status, 404);
    assert.equal(pedidas.filter((u) => u.endsWith("plantilla.html")).length, 1, "la plantilla se descarga una sola vez");
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

test("Contenido del sitio: permisos, validación, historial, volver al original y datos en vivo", async () => {
  const { cAdmin, cEditor } = await preparar();
  const contenido = (await import("../netlify/functions/contenido.mjs")).default;
  const carch = (await import("../netlify/functions/contenido-archivos.mjs")).default;
  const vivo = (await import("../netlify/functions/sitio-vivo.mjs")).default;
  const put = (cookie, cambios) => contenido(req("/api/contenido", { metodo: "PUT", cookie, datos: { cambios } }));

  // Sin sesión / sin rol
  assert.equal((await contenido(req("/api/contenido"))).status, 401);
  assert.equal((await put(cEditor, { "servicios:servicios#farmacia.descripcion": "x" })).status, 403);

  // Validaciones
  assert.equal((await put(cAdmin, { "site:telefono": "123" })).status, 400, "ruta no editable");
  assert.equal((await put(cAdmin, { "autoridades:lista#director.foto": "https://otro.sitio/x.jpg" })).status, 400, "foto externa");
  assert.equal((await put(cAdmin, { "horarios:servicios#some.horarios.0.horario": "08:00\n17:00" })).status, 400, "una línea");
  assert.equal((await put(cAdmin, { "servicios:servicios#farmacia.horario": "x".repeat(201) })).status, 400, "largo");

  // Guardar
  let r = await put(cAdmin, { "servicios:servicios#farmacia.horario": "Lunes a viernes 08:30–17:00", "horarios:intro": "Nueva nota." });
  assert.equal(r.status, 200, await r.clone().text());
  let e = await r.json();
  assert.equal(e.cambios["servicios:servicios#farmacia.horario"].valor, "Lunes a viernes 08:30–17:00");
  assert.equal(e.cambios["horarios:intro"].autor, "Admin");
  assert.equal(e.historial.length, 2);

  // Foto: solo imágenes, servida en público
  r = await carch(req("/api/contenido-archivos", { metodo: "POST", cookie: cAdmin, headers: { "content-type": "application/pdf", "x-nombre": "a.pdf" }, cuerpo: new Uint8Array([37, 80, 68, 70]) }), { params: {} });
  assert.equal(r.status, 415);
  r = await carch(req("/api/contenido-archivos", { metodo: "POST", cookie: cAdmin, headers: { "content-type": "image/jpeg", "x-nombre": "equipo.jpg" }, cuerpo: new Uint8Array([255, 216, 255, 224]) }), { params: {} });
  assert.equal(r.status, 201);
  const foto = (await r.json()).archivo;
  r = await put(cAdmin, { "servicios:servicios#farmacia.foto_equipo": `/api/contenido-archivos/${foto.id}` });
  assert.equal(r.status, 200);
  assert.equal((await carch(req(`/api/contenido-archivos/${foto.id}`), { params: { id: foto.id } })).status, 200);

  // En vivo
  let d = await (await vivo(req("/api/sitio-vivo"))).json();
  assert.equal(d.contenido["horarios:intro"], "Nueva nota.");
  assert.equal(d.contenido["servicios:servicios#farmacia.foto_equipo"], `/api/contenido-archivos/${foto.id}`);

  // Volver al original
  r = await put(cAdmin, { "horarios:intro": null });
  e = await r.json();
  assert.equal(e.cambios["horarios:intro"], undefined);
  assert.equal(e.historial[0].despues, null);
  d = await (await vivo(req("/api/sitio-vivo"))).json();
  assert.equal(d.contenido["horarios:intro"], undefined);
});

test("Contenido del sitio: las rutas de los campos existen en los datos reales", async () => {
  const fs = await import("node:fs");
  const { listarCampos, leer, campo } = await import("../netlify/lib/contenido-campos.mjs");
  const datos = Object.fromEntries(["servicios", "horarios", "autoridades", "faq", "visitas", "transparencia", "inicio"].map((n) => [n, JSON.parse(fs.readFileSync(new URL(`../_data/${n}.json`, import.meta.url)))]));
  const campos = listarCampos(datos);
  assert.ok(campos.length > 40);
  for (const c of campos) assert.ok(campo(c.ruta), c.ruta);
  assert.equal(leer(datos, "servicios:servicios#urgencia.descripcion"), datos.servicios.servicios.find((s) => s.id === "urgencia").descripcion);
  assert.equal(leer(datos, "autoridades:lista#director.nombre"), "Dr. Gerardo Salinas Rossel");
  assert.equal(leer(datos, "servicios:servicios#no-existe.descripcion"), undefined);
  // Los identificadores no se repiten
  assert.equal(leer(datos, "visitas:recomendaciones.0"), datos.visitas.recomendaciones[0]);
  assert.equal(leer(datos, "faq:categorias#pagos-fonasa.preguntas#ley-ricarte-soto.pregunta"), "¿Qué es la Ley Ricarte Soto?");
  assert.equal(leer(datos, "inicio:cifras#funcionarios.valor"), datos.inicio.cifras[0].valor);
  // "Última revisión" de Horarios y Visitas: editable desde el portal, una línea
  for (const r of ["horarios:revisado", "visitas:revisado"]) assert.ok(campos.some((c) => c.ruta === r && c.tipo === "texto"), r);
  for (const s of ["Preguntas frecuentes", "Visitas", "Transparencia", "Portada"]) assert.ok(campos.some((c) => c.seccion === s), s);
  // Foto de la portada: editable, de tipo foto (solo archivos subidos al portal)
  assert.ok(campos.some((c) => c.ruta === "inicio:foto" && c.tipo === "foto"), "inicio:foto");
  for (const lista of [datos.servicios.servicios, datos.horarios.servicios, datos.autoridades.lista, datos.faq.categorias, ...datos.faq.categorias.map((c) => c.preguntas), datos.transparencia.secciones]) {
    const ids = lista.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test("Contenido del sitio: los textos con formato aceptan varias líneas; los cortos no", async () => {
  const { validar } = await import("../netlify/lib/contenido.mjs");
  const md = "Párrafo con **negrita**.\n\n- uno\n- dos";
  assert.equal(validar({ "visitas:acompanamiento": md }).datos["visitas:acompanamiento"], md);
  assert.equal(validar({ "faq:categorias#hospital.preguntas#ley-x.respuesta": md }).error, undefined);
  assert.match(validar({ "visitas:notaHorario": "a\nb" }).error, /una sola línea/);
  assert.match(validar({ "transparencia:secciones#activa.enlace": "https://x" }).error, /no se puede editar/);
  assert.match(validar({ "visitas:informacionClinica": "x".repeat(2001) }).error, /2000/);
});

test("Avisos: destino público, solo intranet o ambos; los de intranet nunca salen por las API públicas", async () => {
  const avisos = (await import("../netlify/functions/avisos.mjs")).default;
  const vivo = (await import("../netlify/functions/sitio-vivo.mjs")).default;
  const { cAdmin, cEditor } = await preparar();
  const crear = (datos) => avisos(req("/api/avisos", { metodo: "POST", cookie: cAdmin, datos }), { params: {} });
  const textos = async (r) => (await r.json()).avisos.map((a) => a.texto).sort();

  assert.equal((await crear({ texto: "Aviso para el público", destino: "publico" })).status, 201);
  assert.equal((await crear({ texto: "Reunión de jefaturas el jueves", destino: "intranet" })).status, 201);
  assert.equal((await crear({ texto: "Corte de luz programado", destino: "ambos" })).status, 201);
  const sinDestino = await (await crear({ texto: "Aviso sin destino indicado" })).json();
  assert.equal(sinDestino.aviso.destino, "publico");

  const publicos = ["Aviso para el público", "Aviso sin destino indicado", "Corte de luz programado"];
  assert.deepEqual(await textos(await avisos(req("/api/avisos/vigentes"), { params: { id: "vigentes" } })), publicos);
  assert.deepEqual(await textos(await vivo(req("/api/sitio-vivo"))), publicos);

  // Intranet: cualquier funcionario con sesión; sin sesión, nada
  assert.deepEqual(await textos(await avisos(req("/api/avisos/intranet", { cookie: cEditor }), { params: { id: "intranet" } })), ["Corte de luz programado", "Reunión de jefaturas el jueves"]);
  assert.equal((await avisos(req("/api/avisos/intranet"), { params: { id: "intranet" } })).status, 401);

  // El máximo se cuenta por lugar: con 5 en la intranet, todavía se puede publicar en el sitio público
  for (let i = 0; i < 3; i++) assert.equal((await crear({ texto: `Interno número ${i}`, destino: "intranet" })).status, 201);
  assert.equal((await crear({ texto: "Uno interno de más", destino: "intranet" })).status, 409);
  assert.equal((await crear({ texto: "Otro de ambos lados", destino: "ambos" })).status, 409);
  assert.equal((await crear({ texto: "Otro para el público", destino: "publico" })).status, 201);
});

test("Íconos: los que arma el JavaScript existen en Material Symbols y quedan en la fuente reducida", async () => {
  const fs = await import("node:fs");
  const { createRequire } = await import("node:module");
  const { lista } = createRequire(import.meta.url)("../_data/iconos.js")();
  const pedidos = new Set(lista);
  const validos = new Set(fs.readFileSync(new URL("../scripts/material-symbols-nombres.txt", import.meta.url), "utf8").split(/\r?\n/));
  const usados = new Set();
  for (const f of ["funcionarios.mjs", "sitio-vivo.js", "site.js"]) {
    const js = fs.readFileSync(new URL(`../assets/js/${f}`, import.meta.url), "utf8");
    // icono("nombre", …) y textContent = cond ? "a" : "b" sobre un ícono
    for (const m of js.matchAll(/icono\(\s*(?:[^,()]*\?\s*)?"([a-z0-9_]+)"(?:\s*:\s*"([a-z0-9_]+)")?/g)) [m[1], m[2]].filter(Boolean).forEach((x) => usados.add(x));
    // Plantillas de texto en sitio-vivo.js: '…material-symbols-outlined…">' + (cond ? "a" : "b") + o "nombre"
    for (const m of js.matchAll(/material-symbols-outlined[^>]*>['"]\s*\+\s*\(?\s*[\w.]+(?:\s*===?\s*"[^"]*")?\s*\?\s*"([a-z0-9_]+)"\s*:\s*"([a-z0-9_]+)"/g)) [m[1], m[2]].forEach((x) => usados.add(x));
    for (const m of js.matchAll(/\.textContent\s*=\s*\w+\s*\?\s*"([a-z0-9_]+)"\s*:\s*"([a-z0-9_]+)"/g)) [m[1], m[2]].forEach((x) => usados.add(x));
  }
  assert.ok(usados.size > 12, `se detectaron ${usados.size} íconos`);
  const malos = [...usados].filter((x) => !validos.has(x));
  assert.deepEqual(malos, [], "íconos con nombre inválido (¿alias antiguo?)");
  assert.deepEqual([...usados].filter((x) => !pedidos.has(x)), [], "íconos que no quedarían en la fuente reducida");
});

test("Protocolos: lista inicial, subir PDF, reemplazar con versión anterior, permisos y eliminar", async () => {
  const proto = (await import("../netlify/functions/protocolos.mjs")).default;
  const parchivos = (await import("../netlify/functions/protocolos-archivos.mjs")).default;
  const { cEditor, cFunc } = await preparar();
  const subir = async (cookie, nombre, tipo = "application/pdf") =>
    parchivos(req("/api/protocolos-archivos", { metodo: "POST", cookie, headers: { "content-type": tipo, "x-nombre": encodeURIComponent(nombre) }, cuerpo: new Uint8Array([37, 80, 68, 70, 45, 49]) }), { params: {} });

  // Sin sesión, nada; un funcionario ve la lista inicial (36 documentos de Drive) pero no edita
  assert.equal((await proto(req("/api/protocolos"), { params: {} })).status, 401);
  let r = await proto(req("/api/protocolos", { cookie: cFunc }), { params: {} });
  let j = await r.json();
  assert.equal(j.documentos.length, 36);
  assert.equal(j.areas.length, 7);
  assert.equal(j.puedeEditar, false);
  assert.equal((await subir(cFunc, "x.pdf")).status, 403);
  assert.equal((await proto(req("/api/protocolos", { metodo: "POST", cookie: cFunc, datos: { titulo: "X", area: "urgencia", url: "https://x.cl" } }), { params: {} })).status, 403);

  // Solo PDF o Word
  assert.equal((await subir(cEditor, "foto.png", "image/png")).status, 415);

  // El editor sube un PDF y crea el protocolo
  const a1 = (await (await subir(cEditor, "Hemorragia postparto v1.pdf")).json()).archivo;
  r = await proto(req("/api/protocolos", { metodo: "POST", cookie: cEditor, datos: { titulo: "Hemorragia postparto", area: "hospitalizacion", codigo: "GCL 1.2", version: "1", vigencia: "2030-01-31", archivo: a1.id } }), { params: {} });
  assert.equal(r.status, 201);
  const doc = (await r.json()).documento;
  assert.equal(doc.archivo.nombre, "Hemorragia postparto v1.pdf");

  // Cualquier funcionario lo ve y abre el PDF en el navegador
  j = await (await proto(req("/api/protocolos", { cookie: cFunc }), { params: {} })).json();
  assert.equal(j.documentos.length, 37);
  r = await parchivos(req(`/api/protocolos-archivos/${a1.id}`, { cookie: cFunc }), { params: { id: a1.id } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-disposition"), /^inline/);
  // Un archivo subido que no es de ningún protocolo no se entrega
  const suelto = (await (await subir(cEditor, "suelto.pdf")).json()).archivo;
  assert.equal((await parchivos(req(`/api/protocolos-archivos/${suelto.id}`, { cookie: cEditor }), { params: { id: suelto.id } })).status, 404);

  // Versión nueva: la anterior queda en "anteriores" y se sigue pudiendo abrir
  const a2 = (await (await subir(cEditor, "Hemorragia postparto v2.pdf")).json()).archivo;
  r = await proto(req(`/api/protocolos/${doc.id}`, { metodo: "PUT", cookie: cEditor, datos: { titulo: "Hemorragia postparto", area: "hospitalizacion", version: "2", archivo: a2.id } }), { params: { id: doc.id } });
  const d2 = (await r.json()).documento;
  assert.equal(d2.archivo.id, a2.id);
  assert.equal(d2.anteriores.length, 1);
  assert.equal(d2.anteriores[0].version, "1");
  assert.equal((await parchivos(req(`/api/protocolos-archivos/${a1.id}`, { cookie: cFunc }), { params: { id: a1.id } })).status, 200);

  // Validaciones: sin archivo ni enlace, área inexistente, enlace no https
  const malo = async (datos) => (await proto(req("/api/protocolos", { metodo: "POST", cookie: cEditor, datos }), { params: {} })).status;
  assert.equal(await malo({ titulo: "Sin documento", area: "urgencia" }), 400);
  assert.equal(await malo({ titulo: "Área mala", area: "no-existe", url: "https://x.cl" }), 400);
  assert.equal(await malo({ titulo: "Enlace malo", area: "urgencia", url: "javascript:alert(1)" }), 400);

  // Editar un documento de la lista inicial (enlace de Drive → PDF)
  const a3 = (await (await subir(cEditor, "Clave azul.pdf")).json()).archivo;
  r = await proto(req("/api/protocolos/clave-azul", { metodo: "PUT", cookie: cEditor, datos: { titulo: "Clave azul", area: "urgencia", codigo: "AOC", archivo: a3.id } }), { params: { id: "clave-azul" } });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).documento.archivo.id, a3.id);

  // Eliminar borra también sus archivos
  r = await proto(req(`/api/protocolos/${doc.id}`, { metodo: "DELETE", cookie: cEditor }), { params: { id: doc.id } });
  assert.equal(r.status, 200);
  assert.equal((await parchivos(req(`/api/protocolos-archivos/${a2.id}`, { cookie: cFunc }), { params: { id: a2.id } })).status, 404);
  j = await (await proto(req("/api/protocolos", { cookie: cFunc }), { params: {} })).json();
  assert.equal(j.documentos.length, 36);
});

test("Banner de campañas: encender y apagar láminas desde el portal; sale por /api/sitio-vivo", async () => {
  const campanas = (await import("../netlify/functions/campanas.mjs")).default;
  const vivo = (await import("../netlify/functions/sitio-vivo.mjs")).default;
  const C = await import("../netlify/lib/campanas.mjs");
  const { cAdmin, cEditor } = await preparar();
  const fijar = (cookie, id, datos) => campanas(req(`/api/campanas/${id}`, { metodo: "PUT", cookie, datos }), { params: { id } });
  const enVivo = async () => (await (await vivo(req("/api/sitio-vivo"))).json()).campanas;

  assert.equal((await campanas(req("/api/campanas"), { params: {} })).status, 401);
  assert.equal((await fijar(cEditor, "marea-roja", { estado: "encendida" })).status, 403, "editor de intranet no maneja el banner");
  assert.equal((await fijar(cAdmin, "marea-roja", { estado: "prendida" })).status, 400, "estado inválido");
  assert.equal((await fijar(cAdmin, "Marea Roja!", { estado: "encendida" })).status, 400, "id inválido");
  assert.equal((await fijar(cAdmin, "marea-roja", { estado: "encendida", hasta: "2000-01-01" })).status, 400, "fecha pasada");

  assert.equal((await fijar(cAdmin, "marea-roja", { estado: "encendida", hasta: "2999-12-31" })).status, 200);
  assert.equal((await fijar(cAdmin, "hanta", { estado: "apagada", hasta: "2999-12-31" })).status, 200);
  assert.deepEqual(await enVivo(), { "marea-roja": { estado: "encendida", hasta: "2999-12-31" }, hanta: { estado: "apagada", hasta: "" } }, "apagada no lleva fecha");
  const { estados } = await (await campanas(req("/api/campanas", { cookie: cAdmin }), { params: {} })).json();
  assert.equal(estados["marea-roja"].autor, "Admin");

  // Volver a automática borra el cambio manual
  assert.equal((await fijar(cAdmin, "hanta", { estado: "automatica" })).status, 200);
  assert.deepEqual(Object.keys(await enVivo()), ["marea-roja"]);
  // Pasada su fecha, una lámina encendida vuelve sola a automática
  assert.deepEqual(await C.vigentes("3000-01-01"), {});
});

test("Íconos: la fuente propia incluye todos los que usa el sitio (si falla, ejecutar npm run iconos)", async () => {
  const fs = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const { createRequire } = await import("node:module");
  const { lista, local, fuente } = createRequire(import.meta.url)("../_data/iconos.js")();
  const leer = (f) => fs.readFileSync(new URL(`../assets/fonts/${f}`, import.meta.url));
  const incluidos = new Set(JSON.parse(leer("iconos.json")).iconos);
  assert.deepEqual(lista.filter((i) => !incluidos.has(i)), []);
  assert.equal(local, true);
  assert.ok(fuente.endsWith(createHash("sha256").update(leer("iconos.woff2")).digest("hex").slice(0, 8)), "iconos.json y iconos.woff2 van juntos");
});
