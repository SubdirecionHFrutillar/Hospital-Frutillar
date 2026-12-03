// Pruebas del directorio de anexos (datos, importación desde Excel y API), con almacén en memoria.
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
const directorio = (await import("../netlify/functions/directorio.mjs")).default;
const { analizarTexto, leerTabla, validarFila } = await import("../netlify/lib/directorio.mjs");

const BASE = "https://hospital.test";
function req(ruta, { metodo = "GET", datos, cookie, headers = {} } = {}) {
  const h = { origin: BASE, ...headers };
  if (datos) h["content-type"] = "application/json";
  if (cookie) h.cookie = cookie;
  return new Request(BASE + ruta, { method: metodo, headers: h, body: datos ? JSON.stringify(datos) : undefined });
}
const cookieDe = (r) => r.headers.get("set-cookie").split(";")[0];
const login = (rut, clave) => ingresar(req("/api/auth/ingresar", { metodo: "POST", datos: { rut, clave } }));
// Como Netlify: el id de la ruta llega en params
const llamar = (ruta, opc) => {
  const m = ruta.match(/^\/api\/directorio\/([^/?]+)/);
  return directorio(req(ruta, opc), { params: m ? { id: m[1] } : {} });
};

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

test("analizarTexto: tab con encabezado y tildes", () => {
  const t = "Unidad\tCargo\tNombre\tAnexo\tTeléfono\tCorreo\nFarmacia\tJefatura\t\t6912\t\t\n\nUrgencia\tEstación de enfermería\t\t6900\t\t";
  const r = analizarTexto(t);
  assert.equal(r.filas.length, 2);
  assert.equal(r.filas[0].unidad, "Farmacia");
  assert.equal(r.filas[0].anexo, "6912");
  assert.equal(r.errores.length, 0);
});

test("analizarTexto: punto y coma sin encabezado", () => {
  assert.equal(analizarTexto("Bodega;Encargado;;6930;;").filas.length, 1);
});

test("analizarTexto: fila sin contacto", () => {
  const r = analizarTexto("Farmacia;Jefatura;;;;");
  assert.equal(r.filas.length, 0);
  assert.equal(r.errores[0].linea, 1);
});

test("analizarTexto: anexo inválido y número de línea sobre el texto original", () => {
  const r = analizarTexto("Unidad;Cargo;Nombre;Anexo;Teléfono;Correo\n\nFarmacia;Jefatura;;69a;;\nBodega;;;6930;;");
  assert.equal(r.filas.length, 1);
  assert.equal(r.errores.length, 1);
  assert.equal(r.errores[0].linea, 3);
});

test("leerTabla: comillas, BOM y separador más frecuente", () => {
  assert.deepEqual(leerTabla('\uFEFFa,"b,c",d\r\n\r\ne,f,g'), [["a", "b,c", "d"], ["e", "f", "g"]]);
});

test("validarFila: límites", () => {
  assert.ok(validarFila({ unidad: "Farmacia", correo: "a@b.cl" }).datos);
  assert.ok(validarFila({ unidad: "F", anexo: "6912" }).error);
  assert.ok(validarFila({ unidad: "Farmacia", telefono: "abc" }).error);
  assert.ok(validarFila({ unidad: "Farmacia", correo: "malo" }).error);
});

test("importar: vista previa no guarda", async () => {
  const { cEditor } = await preparar();
  const r = await llamar("/api/directorio/importar", { metodo: "POST", cookie: cEditor, datos: { texto: "Bodega;Encargado;;6930;;\nFarmacia;;;;;", modo: "reemplazar", confirmar: false } });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.filas.length, 1);
  assert.equal(j.errores.length, 1);
  const g = await (await llamar("/api/directorio", { cookie: cEditor })).json();
  assert.equal(g.filas.length, 0);
});

const dos = "Bodega;Encargado;;6930;;\nUrgencia;Estación;;6900;;";
async function previa(c) {
  const r = await llamar("/api/directorio", { metodo: "POST", cookie: c, datos: { unidad: "Farmacia", anexo: "6912" } });
  assert.equal(r.status, 201);
}

test("importar: reemplazar guarda solo válidas", async () => {
  const { cEditor } = await preparar();
  await previa(cEditor);
  const r = await llamar("/api/directorio/importar", { metodo: "POST", cookie: cEditor, datos: { texto: dos + "\nFarmacia;;;;;", modo: "reemplazar", confirmar: true } });
  const j = await r.json();
  assert.equal(j.guardadas, 2);
  assert.equal(j.errores.length, 1);
  const g = await (await llamar("/api/directorio", { cookie: cEditor })).json();
  assert.equal(g.filas.length, 2);
});

test("importar: agregar suma", async () => {
  const { cEditor } = await preparar();
  await previa(cEditor);
  await llamar("/api/directorio/importar", { metodo: "POST", cookie: cEditor, datos: { texto: dos, modo: "agregar", confirmar: true } });
  const g = await (await llamar("/api/directorio", { cookie: cEditor })).json();
  assert.equal(g.filas.length, 3);
  assert.equal(g.puedeEditar, true);
});

test("editor: crear, actualizar y eliminar", async () => {
  const { cEditor } = await preparar();
  const c = await (await llamar("/api/directorio", { metodo: "POST", cookie: cEditor, datos: { unidad: "Farmacia", anexo: "6912" } })).json();
  const id = c.fila.id;
  let r = await llamar(`/api/directorio/${id}`, { metodo: "PUT", cookie: cEditor, datos: { unidad: "Farmacia", anexo: "6913" } });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).fila.anexo, "6913");
  assert.equal((await llamar("/api/directorio/zzz", { metodo: "PUT", cookie: cEditor, datos: { unidad: "Farmacia", anexo: "6913" } })).status, 404);
  r = await llamar(`/api/directorio/${id}`, { metodo: "DELETE", cookie: cEditor });
  assert.equal(r.status, 200);
  assert.equal((await llamar(`/api/directorio/${id}`, { metodo: "DELETE", cookie: cEditor })).status, 404);
});

test("funcionario no puede editar ni importar", async () => {
  const { cFunc } = await preparar();
  const d = { unidad: "Farmacia", anexo: "6912" };
  assert.equal((await llamar("/api/directorio", { metodo: "POST", cookie: cFunc, datos: d })).status, 403);
  assert.equal((await llamar("/api/directorio/abc", { metodo: "PUT", cookie: cFunc, datos: d })).status, 403);
  assert.equal((await llamar("/api/directorio/abc", { metodo: "DELETE", cookie: cFunc })).status, 403);
  assert.equal((await llamar("/api/directorio/importar", { metodo: "POST", cookie: cFunc, datos: { texto: dos, modo: "agregar", confirmar: true } })).status, 403);
  const r = await llamar("/api/directorio", { cookie: cFunc });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).puedeEditar, false);
});

test("sin sesión", async () => {
  assert.equal((await llamar("/api/directorio")).status, 401);
});

test("importar: editor con PUT o DELETE recibe 405", async () => {
  const { cEditor } = await preparar();
  for (const metodo of ["PUT", "DELETE"]) {
    const r = await llamar("/api/directorio/importar", { metodo, cookie: cEditor, datos: { texto: dos, modo: "agregar", confirmar: true } });
    assert.equal(r.status, 405);
  }
});
