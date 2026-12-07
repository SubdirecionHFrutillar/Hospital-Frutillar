// Pruebas del acceso de funcionarios (sin Netlify: almacén en memoria).
// Ejecutar: npm test
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.FUNCIONARIOS_STORE = "memoria";
process.env.SESSION_SECRET = "s".repeat(40);
process.env.FUNCIONARIOS_SETUP_KEY = "llave-de-prueba";
globalThis.Netlify = { env: { get: (k) => process.env[k] } };

const { normalizarRut, formatearRut } = await import("../netlify/lib/rut.mjs");
const U = await import("../netlify/lib/usuarios.mjs");
const ingresar = (await import("../netlify/functions/auth-ingresar.mjs")).default;
const yo = (await import("../netlify/functions/auth-yo.mjs")).default;
const cambiar = (await import("../netlify/functions/auth-cambiar-clave.mjs")).default;
const admin = (await import("../netlify/functions/admin-usuarios.mjs")).default;
const foto = (await import("../netlify/functions/perfil-foto.mjs")).default;
const config = (await import("../netlify/functions/configuracion-inicial.mjs")).default;
const borde = (await import("../netlify/edge-functions/proteger-portal.js")).default;

const BASE = "https://hospital.test";
const ADMIN = { rut: "11.111.111-1", clave: "Frutillar2026" };

function req(ruta, { metodo = "GET", datos, cookie, origen = BASE } = {}) {
  const headers = { "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  if (origen) headers.origin = origen;
  return new Request(BASE + ruta, { method: metodo, headers, body: datos ? JSON.stringify(datos) : undefined });
}
const cookieDe = (res) => res.headers.get("set-cookie").split(";")[0];

async function crearAdmin() {
  const r = await config(req("/api/configuracion-inicial", { metodo: "POST", datos: { claveConfiguracion: "llave-de-prueba", rut: ADMIN.rut, nombre: "Admin Prueba", clave: ADMIN.clave } }));
  assert.equal(r.status, 201);
}
async function login(rut, clave) {
  return ingresar(req("/api/auth/ingresar", { metodo: "POST", datos: { rut, clave } }));
}

beforeEach(() => U._reiniciarAlmacenPrueba());

test("RUT: valida dígito verificador y normaliza", () => {
  assert.equal(normalizarRut("11.111.111-1"), "11111111-1");
  assert.equal(normalizarRut("12345678-5"), "12345678-5");
  assert.equal(normalizarRut("12.345.678-K"), null);
  assert.equal(normalizarRut("6.000.017-k"), null);
  assert.equal(normalizarRut("10.000.013-k"), "10000013-K");
  assert.equal(normalizarRut("abc"), null);
  assert.equal(formatearRut("12345678-5"), "12.345.678-5");
});

test("Contraseña: reglas mínimas", () => {
  assert.ok(U.problemaClave("corta1", "12345678-5"));
  assert.ok(U.problemaClave("sololetras", "12345678-5"));
  assert.ok(U.problemaClave("x12345678", "12345678-5"));
  assert.equal(U.problemaClave("Frutillar2026", "12345678-5"), null);
});

test("Configuración inicial: una sola vez y con la llave correcta", async () => {
  let r = await config(req("/api/configuracion-inicial", { metodo: "POST", datos: { claveConfiguracion: "otra", rut: ADMIN.rut, nombre: "X Y Z", clave: ADMIN.clave } }));
  assert.equal(r.status, 403);
  await crearAdmin();
  r = await config(req("/api/configuracion-inicial"));
  assert.deepEqual(await r.json(), { disponible: false });
  r = await config(req("/api/configuracion-inicial", { metodo: "POST", datos: { claveConfiguracion: "llave-de-prueba", rut: "12345678-5", nombre: "Otro", clave: "Otra2026clave" } }));
  assert.equal(r.status, 403);
});

test("Ingreso: credenciales correctas e incorrectas, sesión y salida del borde", async () => {
  await crearAdmin();
  assert.equal((await login(ADMIN.rut, "mala")).status, 401);
  assert.equal((await login("12345678-5", "mala")).status, 401); // RUT inexistente: mismo mensaje
  const r = await login("11111111-1", ADMIN.clave);
  assert.equal(r.status, 200);
  const sc = r.headers.get("set-cookie");
  assert.match(sc, /HttpOnly/);
  assert.match(sc, /SameSite=Strict/);
  assert.match(sc, /Secure/);
  const cookie = cookieDe(r);

  const me = await (await yo(req("/api/auth/yo", { cookie }))).json();
  assert.equal(me.usuario.rut, "11111111-1");
  assert.equal(me.usuario.hash, undefined, "nunca exponer el hash");

  // Borde: sin cookie → redirige al ingreso; con cookie → deja pasar
  const ctx = { next: async () => new Response("portal") };
  let b = await borde(new Request(BASE + "/funcionarios/"), ctx);
  assert.equal(b.status, 302);
  assert.match(b.headers.get("location"), /\/funcionarios\/ingresar\.html\?volver=%2Ffuncionarios%2F/);
  b = await borde(new Request(BASE + "/funcionarios/", { headers: { cookie } }), ctx);
  assert.equal(await b.text(), "portal");
  assert.equal(b.headers.get("cache-control"), "private, no-store");
  // Token alterado → rechazado
  b = await borde(new Request(BASE + "/funcionarios/", { headers: { cookie: cookie.slice(0, -3) + "abc" } }), ctx);
  assert.equal(b.status, 302);
});

test("Bloqueo tras 5 intentos fallidos", async () => {
  await crearAdmin();
  for (let i = 0; i < 4; i++) assert.equal((await login(ADMIN.rut, "mala")).status, 401);
  assert.equal((await login(ADMIN.rut, "mala")).status, 429);
  assert.equal((await login(ADMIN.rut, ADMIN.clave)).status, 429, "bloqueado aunque la clave sea correcta");
});

test("Bloqueo por IP: muchos RUT distintos desde la misma conexión", async () => {
  await crearAdmin();
  const ctx = { ip: "203.0.113.7" };
  const intento = (rut, clave = "mala") => ingresar(req("/api/auth/ingresar", { metodo: "POST", datos: { rut, clave } }), ctx);
  // Un RUT válido distinto por intento (dígito verificador calculado), como haría quien prueba una clave en muchas cuentas
  const dv = (n) => { let s = 0, m = 2; for (const d of String(n).split("").reverse()) { s += d * m; m = m === 7 ? 2 : m + 1; } const r = 11 - (s % 11); return r === 11 ? "0" : r === 10 ? "K" : String(r); };
  for (let i = 0; i < U.MAX_FALLOS_IP; i++) {
    const n = 15000000 + i;
    assert.equal((await intento(`${n}-${dv(n)}`)).status, 401);
  }
  assert.equal((await intento(ADMIN.rut, ADMIN.clave)).status, 429, "la IP queda bloqueada aunque la clave sea correcta");
  // Desde otra conexión, la cuenta sigue funcionando
  assert.equal((await ingresar(req("/api/auth/ingresar", { metodo: "POST", datos: { rut: ADMIN.rut, clave: ADMIN.clave } }), { ip: "198.51.100.2" })).status, 200);
});

test("CSRF: rechaza POST desde otro origen", async () => {
  await crearAdmin();
  const r = await ingresar(req("/api/auth/ingresar", { metodo: "POST", datos: { rut: ADMIN.rut, clave: ADMIN.clave }, origen: "https://malicioso.test" }));
  assert.equal(r.status, 403);
});

test("Administración: crear cuenta, clave temporal, cambio obligatorio y permisos", async () => {
  await crearAdmin();
  const cAdmin = cookieDe(await login(ADMIN.rut, ADMIN.clave));

  // Crear funcionario
  let r = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "12.345.678-5", nombre: "Ana Pérez", cargo: "TENS", rol: "funcionario" } }));
  assert.equal(r.status, 201);
  const { claveTemporal, claveDeRut, usuario } = await r.json();
  // Por defecto, la clave inicial son los 4 primeros dígitos del RUT
  assert.equal(claveTemporal, "1234");
  assert.equal(claveDeRut, true);
  assert.equal(usuario.debeCambiarClave, true);

  // Vigencia pedida (carga masiva): 7 días; fuera de rango, la normal
  r = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "9.876.543-3", nombre: "Juan Soto", vigenciaHoras: 168 } }));
  const dias = (Date.parse((await r.json()).usuario.claveTemporalVence) - Date.now()) / 86400000;
  assert.ok(dias > 6.9 && dias <= 7, `vence en ${dias} días`);
  r = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "15.432.870-K", nombre: "Eva Ruiz", vigenciaHoras: 99999 } }));
  const horas = (Date.parse((await r.json()).usuario.claveTemporalVence) - Date.now()) / 3600000;
  assert.ok(horas > 71.9 && horas <= 72);
  await admin(req("/api/admin/usuarios", { metodo: "DELETE", cookie: cAdmin, datos: { rut: "9876543-3" } }));
  await admin(req("/api/admin/usuarios", { metodo: "DELETE", cookie: cAdmin, datos: { rut: "15432870-K" } }));

  // Duplicado
  r = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "12345678-5", nombre: "Ana Pérez" } }));
  assert.equal(r.status, 409);

  // El funcionario ingresa con la temporal y debe cambiarla
  r = await login("12345678-5", claveTemporal);
  assert.equal((await r.json()).debeCambiarClave, true);
  const cAna = cookieDe(r);

  // Un funcionario no puede administrar
  assert.equal((await admin(req("/api/admin/usuarios", { cookie: cAna }))).status, 403);
  // Ni entrar a la página de administración (borde)
  const b = await borde(new Request(BASE + "/funcionarios/administrar.html", { headers: { cookie: cAna } }), { next: async () => new Response("x") });
  assert.equal(b.status, 302);
  assert.match(b.headers.get("location"), /\/funcionarios\/$/);

  // Cambio de clave: invalida la sesión anterior
  r = await cambiar(req("/api/auth/cambiar-clave", { metodo: "POST", cookie: cAna, datos: { actual: claveTemporal, nueva: "Lago2026sur" } }));
  assert.equal(r.status, 200);
  const cAna2 = cookieDe(r);
  assert.equal((await yo(req("/api/auth/yo", { cookie: cAna }))).status, 401, "sesión vieja invalidada");
  assert.equal((await yo(req("/api/auth/yo", { cookie: cAna2 }))).status, 200);

  // Desactivar → ya no puede ingresar ni usar su sesión
  r = await admin(req("/api/admin/usuarios", { metodo: "PATCH", cookie: cAdmin, datos: { rut: "12345678-5", accion: "desactivar" } }));
  assert.equal(r.status, 200);
  assert.equal((await yo(req("/api/auth/yo", { cookie: cAna2 }))).status, 401);
  assert.equal((await login("12345678-5", "Lago2026sur")).status, 401);

  // Reactivar y restablecer
  await admin(req("/api/admin/usuarios", { metodo: "PATCH", cookie: cAdmin, datos: { rut: "12345678-5", accion: "activar" } }));
  r = await admin(req("/api/admin/usuarios", { metodo: "PATCH", cookie: cAdmin, datos: { rut: "12345678-5", accion: "restablecer" } }));
  const nueva = (await r.json()).claveTemporal;
  assert.equal((await login("12345678-5", nueva)).status, 200);

  // El admin no puede desactivarse ni quitarse el rol a sí mismo
  r = await admin(req("/api/admin/usuarios", { metodo: "PATCH", cookie: cAdmin, datos: { rut: ADMIN.rut, accion: "desactivar" } }));
  assert.equal(r.status, 400);
  r = await admin(req("/api/admin/usuarios", { metodo: "PATCH", cookie: cAdmin, datos: { rut: ADMIN.rut, accion: "editar", rol: "funcionario" } }));
  assert.equal(r.status, 400);

  // Listado sin hashes
  const lista = (await (await admin(req("/api/admin/usuarios", { cookie: cAdmin }))).json()).usuarios;
  assert.equal(lista.length, 2);
  assert.ok(lista.every((u) => !("hash" in u)));
});

test("Clave inicial común: se usa al crear, no se devuelve, vence a las 72 h y no sirve como clave personal", async () => {
  process.env.FUNCIONARIOS_CLAVE_INICIAL = "Hospital2026inicio";
  try {
    await crearAdmin();
    const cAdmin = cookieDe(await login(ADMIN.rut, ADMIN.clave));

    let r = await admin(req("/api/admin/usuarios", { cookie: cAdmin }));
    assert.equal((await r.json()).claveComunConfigurada, true);

    r = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "12345678-5", nombre: "Ana Pérez" } }));
    const creada = await r.json();
    assert.equal(r.status, 201);
    assert.equal(creada.claveComun, true);
    assert.equal(creada.claveTemporal, undefined, "la clave común no viaja en la respuesta");
    assert.ok(creada.usuario.claveTemporalVence);

    // Ingresa con la clave común → debe cambiarla
    r = await login("12345678-5", "Hospital2026inicio");
    assert.equal(r.status, 200);
    assert.equal((await r.json()).debeCambiarClave, true);
    const cAna = cookieDe(r);

    // No puede elegir la clave común como personal
    r = await cambiar(req("/api/auth/cambiar-clave", { metodo: "POST", cookie: cAna, datos: { actual: "Hospital2026inicio", nueva: "Hospital2026inicio" } }));
    assert.equal(r.status, 400);

    // Segunda cuenta: se simula que pasaron más de 72 h
    await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "10000013-K", nombre: "Luis Soto" } }));
    const u = await U.obtener("10000013-K");
    u.claveTemporalVence = new Date(Date.now() - 1000).toISOString();
    await U.guardar(u);
    r = await login("10000013-K", "Hospital2026inicio");
    assert.equal(r.status, 403);
    assert.match((await r.json()).error, /venció/);

    // El administrador restablece → vuelve a la clave común, con 72 h nuevas (no se devuelve ninguna clave)
    r = await admin(req("/api/admin/usuarios", { metodo: "PATCH", cookie: cAdmin, datos: { rut: "10000013-K", accion: "restablecer" } }));
    const j = await r.json();
    assert.equal(j.claveComun, true);
    assert.equal(j.claveTemporal, undefined);
    r = await login("10000013-K", "Hospital2026inicio");
    assert.equal(r.status, 200);
    assert.equal((await r.json()).debeCambiarClave, true);

    // Tras cambiar la clave, el vencimiento desaparece
    r = await cambiar(req("/api/auth/cambiar-clave", { metodo: "POST", cookie: cAna, datos: { actual: "Hospital2026inicio", nueva: "Lago2026sur" } }));
    assert.equal(r.status, 200);
    const ana = await U.obtener("12345678-5");
    assert.equal(ana.debeCambiarClave, false);
    assert.equal(ana.claveTemporalVence, undefined);
  } finally {
    delete process.env.FUNCIONARIOS_CLAVE_INICIAL;
  }
});

test("Administrar: correo de contacto, editar y eliminar cuentas", async () => {
  await crearAdmin();
  const cAdmin = cookieDe(await login(ADMIN.rut, ADMIN.clave));
  let r = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "12345678-5", nombre: "Ana Pérez", correo: "no-es-correo" } }));
  assert.equal(r.status, 400);
  r = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "12345678-5", nombre: "Ana Pérez", correo: "Ana.Perez@Redsalud.gob.cl" } }));
  assert.equal(r.status, 201);
  assert.equal((await r.json()).usuario.correo, "ana.perez@redsalud.gob.cl");

  r = await admin(req("/api/admin/usuarios", { metodo: "PATCH", cookie: cAdmin, datos: { rut: "12345678-5", accion: "editar", nombre: "Ana Pérez Soto", cargo: "Calidad", correo: "", rol: "editor" } }));
  assert.equal(r.status, 200);
  const ana = (await r.json()).usuario;
  assert.deepEqual([ana.nombre, ana.cargo, ana.correo, ana.rol], ["Ana Pérez Soto", "Calidad", "", "editor"]);

  // No se puede eliminar la propia cuenta ni al único administrador
  assert.equal((await admin(req("/api/admin/usuarios", { metodo: "DELETE", cookie: cAdmin, datos: { rut: ADMIN.rut } }))).status, 400);
  r = await admin(req("/api/admin/usuarios", { metodo: "DELETE", cookie: cAdmin, datos: { rut: "12345678-5" } }));
  assert.equal(r.status, 200);
  assert.equal(await U.obtener("12345678-5"), null);
  assert.equal((await admin(req("/api/admin/usuarios", { metodo: "DELETE", cookie: cAdmin, datos: { rut: "12345678-5" } }))).status, 404);
});

test("Clave inicial aleatoria si se pide con FUNCIONARIOS_CLAVE_ALEATORIA", async () => {
  process.env.FUNCIONARIOS_CLAVE_ALEATORIA = "si";
  try {
    await crearAdmin();
    const cAdmin = cookieDe(await login(ADMIN.rut, ADMIN.clave));
    const r = await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "12.345.678-5", nombre: "Ana Pérez" } }));
    const j = await r.json();
    assert.match(j.claveTemporal, /^[a-z]{4}-\d{4}-[a-z]{4}$/);
    assert.equal(j.claveDeRut, undefined);
  } finally {
    delete process.env.FUNCIONARIOS_CLAVE_ALEATORIA;
  }
});

test("Foto de perfil: propia, de otros solo el administrador, y se borra con la cuenta", async () => {
  await crearAdmin();
  const cAdmin = cookieDe(await login(ADMIN.rut, ADMIN.clave));
  await admin(req("/api/admin/usuarios", { metodo: "POST", cookie: cAdmin, datos: { rut: "12.345.678-5", nombre: "Ana Pérez" } }));
  const imagen = (cookie, ruta = "/api/perfil/foto", tipo = "image/webp", cuerpo = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80])) =>
    new Request(BASE + ruta, { method: "PUT", headers: { cookie, origin: BASE, "content-type": tipo }, body: cuerpo });
  const rutaAna = "/api/perfil/foto/12345678-5";
  const params = { params: { rut: "12345678-5" } };

  // Con la clave inicial aún no puede cambiar su foto
  let cAna = cookieDe(await login("12345678-5", "1234"));
  assert.equal((await foto(imagen(cAna), {})).status, 403);
  cAna = cookieDe(await cambiar(req("/api/auth/cambiar-clave", { metodo: "POST", cookie: cAna, datos: { actual: "1234", nueva: "Lago2026sur" } })));

  // Sube su foto; la cuenta queda con la versión
  let r = await foto(imagen(cAna), {});
  assert.equal(r.status, 200);
  const v = (await r.json()).usuario.foto;
  assert.ok(v);
  assert.equal((await U.obtener("12345678-5")).foto, v);
  // Tipo y tamaño
  assert.equal((await foto(imagen(cAna, "/api/perfil/foto", "image/svg+xml"), {})).status, 415);
  assert.equal((await foto(imagen(cAna, "/api/perfil/foto", "image/png", new Uint8Array(301 * 1024)), {})).status, 413);

  // Cualquiera con sesión la ve; sin sesión, no
  r = await foto(new Request(BASE + rutaAna, { headers: { cookie: cAdmin } }), params);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/webp");
  assert.equal((await foto(new Request(BASE + rutaAna), params)).status, 401);

  // Un funcionario no cambia la foto de otro; el administrador sí
  assert.equal((await foto(imagen(cAna, "/api/perfil/foto/11111111-1"), { params: { rut: "11111111-1" } })).status, 403);
  r = await foto(new Request(BASE + rutaAna, { method: "DELETE", headers: { cookie: cAdmin, origin: BASE } }), params);
  assert.equal(r.status, 200);
  assert.equal((await U.obtener("12345678-5")).foto, undefined);
  assert.equal((await foto(new Request(BASE + rutaAna, { headers: { cookie: cAdmin } }), params)).status, 404);

  // Al eliminar la cuenta se borra la foto
  await foto(imagen(cAdmin, rutaAna), params);
  await admin(req("/api/admin/usuarios", { metodo: "DELETE", cookie: cAdmin, datos: { rut: "12345678-5" } }));
  assert.equal(await U.leerFoto("12345678-5"), null);
});
