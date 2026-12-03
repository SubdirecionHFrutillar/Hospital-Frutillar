// Pruebas de la biblioteca reutilizable (Protocolos y Trámites y documentos).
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
const { abrirAlmacen } = await import("../netlify/lib/almacen.mjs");
const docs = (await import("../netlify/functions/documentos.mjs")).default;
const docsArch = (await import("../netlify/functions/documentos-archivos.mjs")).default;
const protos = (await import("../netlify/functions/protocolos.mjs")).default;
const protosArch = (await import("../netlify/functions/protocolos-archivos.mjs")).default;

beforeEach(() => _reiniciarAlmacenesPrueba());

const P = { params: {} };
const nuevo = { area: "tramites-rrhh", titulo: "Solicitud de feriado legal", url: "https://drive.google.com/x", instrucciones: "Con 5 días de anticipación." };

test("documentos: editor crea con instrucciones y funcionario lo lee", async () => {
  const { cEditor, cFunc } = await preparar();
  const r = await docs(req("/api/documentos", { metodo: "POST", cookie: cEditor, datos: nuevo }), P);
  assert.equal(r.status, 201);
  const g = await (await docs(req("/api/documentos", { cookie: cFunc }), P)).json();
  assert.equal(g.documentos[0].instrucciones, "Con 5 días de anticipación.");
  assert.equal(g.areas[0].id, "tramites-rrhh");
});

test("documentos: instrucciones se recortan a 500", async () => {
  const { cEditor } = await preparar();
  const r = await docs(req("/api/documentos", { metodo: "POST", cookie: cEditor, datos: { ...nuevo, instrucciones: "x".repeat(600) } }), P);
  assert.equal(r.status, 201);
  assert.equal((await r.json()).documento.instrucciones.length, 500);
});

test("documentos: lista inicial vacía", async () => {
  const { cFunc } = await preparar();
  const g = await (await docs(req("/api/documentos", { cookie: cFunc }), P)).json();
  assert.equal(g.documentos.length, 0);
});

test("documentos: funcionario no puede crear", async () => {
  const { cFunc } = await preparar();
  assert.equal((await docs(req("/api/documentos", { metodo: "POST", cookie: cFunc, datos: nuevo }), P)).status, 403);
});

test("protocolos conserva almacén y clave", async () => {
  const { cFunc } = await preparar();
  await (await abrirAlmacen("protocolos")).setJSON("documentos", [{ id: "x", area: "urgencia", titulo: "Prueba", url: "https://a.b", archivo: null, anteriores: [] }]);
  const g = await (await protos(req("/api/protocolos", { cookie: cFunc }), P)).json();
  assert.equal(g.documentos.length, 1);
  assert.equal(g.documentos[0].id, "x");
});

test("archivo de protocolo no se entrega por documentos", async () => {
  const { cEditor } = await preparar();
  let r = await protosArch(req("/api/protocolos-archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "application/pdf", "x-nombre": "p.pdf" }, cuerpo: new Uint8Array([37, 80, 68, 70, 45]) }), P);
  assert.equal(r.status, 201);
  const { id } = (await r.json()).archivo ?? {};
  assert.ok(id, "el id del archivo");
  r = await protos(req("/api/protocolos", { metodo: "POST", cookie: cEditor, datos: { area: "urgencia", titulo: "Protocolo con PDF", archivo: id } }), P);
  assert.equal(r.status, 201);
  assert.equal((await docsArch(req(`/api/documentos-archivos/${id}`, { cookie: cEditor }), { params: { id } })).status, 404);
  assert.equal((await protosArch(req(`/api/protocolos-archivos/${id}`, { cookie: cEditor }), { params: { id } })).status, 200);
});

test("archivo de documento no se entrega por protocolos", async () => {
  const { cEditor } = await preparar();
  let r = await docsArch(req("/api/documentos-archivos", { metodo: "POST", cookie: cEditor, headers: { "content-type": "application/pdf", "x-nombre": "d.pdf" }, cuerpo: new Uint8Array([37, 80, 68, 70, 45]) }), P);
  assert.equal(r.status, 201);
  const { id } = (await r.json()).archivo ?? {};
  assert.ok(id, "el id del archivo");
  r = await docs(req("/api/documentos", { metodo: "POST", cookie: cEditor, datos: { area: "tramites-rrhh", titulo: "Documento con PDF", archivo: id } }), P);
  assert.equal(r.status, 201);
  assert.equal((await protosArch(req(`/api/protocolos-archivos/${id}`, { cookie: cEditor }), { params: { id } })).status, 404);
  assert.equal((await docsArch(req(`/api/documentos-archivos/${id}`, { cookie: cEditor }), { params: { id } })).status, 200);
});

test("documentos: funcionario no puede subir archivos", async () => {
  const { cFunc } = await preparar();
  const r = await docsArch(req("/api/documentos-archivos", { metodo: "POST", cookie: cFunc, headers: { "content-type": "application/pdf", "x-nombre": "d.pdf" }, cuerpo: new Uint8Array([37, 80, 68, 70, 45]) }), P);
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, "No tiene permisos para subir documentos.");
});

test("protocolos: funcionario no puede subir archivos (mensaje intacto)", async () => {
  const { cFunc } = await preparar();
  const r = await protosArch(req("/api/protocolos-archivos", { metodo: "POST", cookie: cFunc, headers: { "content-type": "application/pdf", "x-nombre": "p.pdf" }, cuerpo: new Uint8Array([37, 80, 68, 70, 45]) }), P);
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, "No tiene permisos para subir protocolos.");
});
