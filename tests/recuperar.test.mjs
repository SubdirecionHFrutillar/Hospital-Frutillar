// Pruebas de "¿Olvidó su contraseña?".
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
process.env.FUNCIONARIOS_STORE = "memoria";
process.env.SESSION_SECRET = "s".repeat(40);
globalThis.Netlify = { env: { get: (k) => process.env[k] } };
const U = await import("../netlify/lib/usuarios.mjs");
const R = await import("../netlify/lib/recuperar.mjs");
const { default: recuperar, _usarTransporte } = await import("../netlify/functions/auth-recuperar.mjs");
const ingresar = (await import("../netlify/functions/auth-ingresar.mjs")).default;

const B = "https://hospital.test";
const post = (fn, ruta, datos, origen = B) => fn(new Request(B + ruta, { method: "POST", headers: { "content-type": "application/json", origin: origen }, body: JSON.stringify(datos) }));
const pedir = (rut) => post(recuperar, "/api/auth/recuperar", { rut });
const guardar = (codigo, nueva) => post(recuperar, "/api/auth/restablecer", { codigo, nueva });
const entrar = (rut, clave) => post(ingresar, "/api/auth/ingresar", { rut, clave });
let correos;
const codigoDe = (c) => c.text.match(/#([\w-]{43})/)[1];
const cuenta = async (rut, mas = {}) => U.guardar({ rut, nombre: "Ana <b>Soto</b>", rol: "funcionario", activo: true, hash: await U.hashClave("Antigua2026"), sv: 1, correo: "ana@hospital.test", ...mas });

beforeEach(() => { U._reiniciarAlmacenPrueba(); correos = []; _usarTransporte({ sendMail: async (m) => { correos.push(m); return {}; } }); });

test("Recuperar: envía el enlace, sirve una vez y cierra las sesiones", async () => {
  await cuenta("12345678-5");
  assert.equal((await pedir("12.345.678-5")).status, 200);
  assert.equal(correos.length, 1);
  assert.equal(correos[0].to, "ana@hospital.test");
  assert.ok(!correos[0].html.includes("<b>Soto"));
  const c = codigoDe(correos[0]);
  assert.equal((await guardar(c, "corta")).status, 400); // una clave mala no gasta el enlace
  assert.equal((await guardar(c, "Nueva2026x")).status, 200);
  assert.equal((await guardar(c, "Otra2026xx")).status, 410);
  assert.equal((await entrar("12345678-5", "Antigua2026")).status, 401);
  assert.equal((await entrar("12345678-5", "Nueva2026x")).status, 200);
  assert.equal((await U.obtener("12345678-5")).sv, 2);
});

test("Recuperar: la respuesta no revela si la cuenta existe, tiene correo o está activa", async () => {
  await cuenta("11111111-1", { correo: "" });
  await cuenta("10000013-K", { activo: false });
  await cuenta("12345678-5");
  const cuerpos = [];
  for (const rut of ["11111111-1", "10000013-K", "22222222-2", "12345678-5"]) { const r = await pedir(rut); cuerpos.push(r.status + (await r.text())); }
  assert.equal(new Set(cuerpos).size, 1);
  assert.equal(correos.length, 1);
});

test("Recuperar: un correo cada 5 minutos, vence a los 30 y se anula si la clave cambió", async () => {
  const u = await cuenta("12345678-5");
  await pedir("12345678-5"); await pedir("12345678-5");
  assert.equal(correos.length, 1);
  const c = codigoDe(correos[0]);
  assert.ok(await R.cuentaDeCodigo(c));
  u.sv = 2; await U.guardar(u);
  assert.equal((await guardar(c, "Nueva2026x")).status, 410);
  const c2 = await R.crearCodigo(u, Date.now() - 31 * 60_000 - 0) ?? await R.crearCodigo(u, Date.now() + 6 * 60_000);
  assert.ok(c2);
  assert.equal(await R.cuentaDeCodigo(c2, Date.now() + 60 * 60_000), null);
  assert.equal((await guardar("x".repeat(43), "Nueva2026x")).status, 410);
});

test("Recuperar: rechaza otros sitios", async () => {
  assert.equal((await post(recuperar, "/api/auth/recuperar", { rut: "12345678-5" }, "https://otro.test")).status, 403);
});
