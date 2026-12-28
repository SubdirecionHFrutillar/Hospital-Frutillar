// Recuperación de contraseña por correo.
//   recuperar/<huella del código> → { rut, sv, vence }   (el código nunca se guarda, solo su SHA-256)
//   recuperar-ultimo/<rut>        → { cuando }           (un correo cada ESPERA_MIN por cuenta)
// El enlace sirve una sola vez y deja de valer si la contraseña cambió después de pedirlo (sv distinto).
import { randomBytes, createHash } from "node:crypto";
import * as U from "./usuarios.mjs";

export const DURA_MIN = 30;
export const ESPERA_MIN = 5;
const kC = (codigo) => `recuperar/${createHash("sha256").update(String(codigo)).digest("hex")}`;
const kR = (rut) => `recuperar-ultimo/${rut}`;

/** Código nuevo para la cuenta, o null si pidió otro hace menos de ESPERA_MIN. */
export async function crearCodigo(u, ahora = Date.now()) {
  const st = await U.almacen();
  const ultimo = await st.get(kR(u.rut), { type: "json" });
  if (ultimo && ahora - ultimo.cuando < ESPERA_MIN * 60_000) return null;
  const codigo = randomBytes(32).toString("base64url");
  await st.setJSON(kR(u.rut), { cuando: ahora });
  await st.setJSON(kC(codigo), { rut: u.rut, sv: u.sv, vence: ahora + DURA_MIN * 60_000 });
  return codigo;
}

/** Cuenta a la que corresponde un código vigente, o null. */
export async function cuentaDeCodigo(codigo, ahora = Date.now()) {
  if (typeof codigo !== "string" || !/^[\w-]{43}$/.test(codigo)) return null;
  const st = await U.almacen();
  const r = await st.get(kC(codigo), { type: "json" });
  if (!r) return null;
  const u = r.vence > ahora ? await U.obtener(r.rut) : null;
  if (!u || !u.activo || u.sv !== r.sv) { await st.delete(kC(codigo)); return null; }
  return u;
}
export const borrarCodigo = async (codigo) => (await U.almacen()).delete(kC(codigo));
