// Recuperar la contraseña con un enlace enviado al correo de contacto de la cuenta.
//   POST /api/auth/recuperar    { rut }            → siempre la misma respuesta (no revela si la cuenta existe)
//   POST /api/auth/restablecer  { codigo, nueva }  → guarda la contraseña nueva y cierra las sesiones abiertas
// Usa el mismo servidor de correo que los formularios (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, CORREO_REMITENTE).
import nodemailer from "nodemailer";
import { normalizarRut } from "../lib/rut.mjs";
import * as U from "../lib/usuarios.mjs";
import * as R from "../lib/recuperar.mjs";
import { manejador, leerJSON, json, error, env } from "../lib/http.mjs";

let transporte;
export const _usarTransporte = (t) => { transporte = t; }; // solo pruebas
function correo() {
  if (transporte) return transporte;
  if (!env("SMTP_HOST")) return null;
  const port = Number(env("SMTP_PORT") || 465);
  return (transporte = nodemailer.createTransport({
    host: env("SMTP_HOST"), port, secure: port === 465, auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") },
  }));
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function enviarEnlace(rut, sitio, t) {
  const u = await U.obtener(rut);
  if (!u || !u.activo || !U.correoValido(u.correo)) return;
  const codigo = await R.crearCodigo(u);
  if (!codigo) return;
  // El código va después de "#": el navegador no lo envía al servidor ni queda en los registros.
  const enlace = `${sitio}/funcionarios/recuperar-clave.html#${codigo}`;
  const parrafos = [
    `Hola, ${u.nombre}:`,
    "Recibimos una solicitud para cambiar su contraseña de la Intranet Funcionarios del Hospital de Frutillar.",
    `El enlace dura ${R.DURA_MIN} minutos y sirve una sola vez.`,
    "Si usted no lo pidió, ignore este correo: su contraseña sigue igual.",
  ];
  await t.sendMail({
    from: env("CORREO_REMITENTE") || `"Hospital de Frutillar" <${env("SMTP_USER")}>`,
    to: u.correo,
    subject: "Cambiar su contraseña de la Intranet Funcionarios",
    text: [parrafos[0], parrafos[1], enlace, parrafos[2], parrafos[3]].join("\n\n"),
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:520px">
<p>${esc(parrafos[0])}</p><p>${parrafos[1]}</p>
<p style="margin:24px 0"><a href="${esc(enlace)}" style="background:#0f69c4;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:4px;display:inline-block">Crear contraseña nueva</a></p>
<p>${parrafos[2]}</p><p>${parrafos[3]}</p></div>`,
  });
}

export default manejador(["POST"], async (req, ctx) => {
  const url = new URL(req.url);
  const ip = ctx?.ip || null;
  if (await U.ipBloqueada(ip)) return error("Demasiados intentos desde esta conexión. Intente nuevamente en unos minutos.", 429);
  const datos = await leerJSON(req);

  if (url.pathname.endsWith("/recuperar")) {
    const rut = normalizarRut(datos.rut);
    if (!rut) return error("Ingrese un RUT válido (ej.: 12.345.678-9).");
    const t = correo();
    if (!t) return error("El envío de correos no está disponible. Solicite una contraseña temporal a la Subdirección Médica.", 503);
    // En segundo plano, para que la respuesta tarde lo mismo exista o no la cuenta
    const envio = enviarEnlace(rut, (env("URL") || url.origin).replace(/\/$/, ""), t).catch((e) => console.error("[recuperar]", e));
    if (ctx?.waitUntil) ctx.waitUntil(envio); else await envio;
    return json({ ok: true });
  }

  const u = await R.cuentaDeCodigo(datos.codigo);
  if (!u) {
    await U.registrarFalloIp(ip);
    return error("El enlace venció o ya se usó. Pida uno nuevo.", 410);
  }
  const { nueva } = datos;
  const problema = U.problemaClave(nueva, u.rut);
  if (problema) return error(problema);
  const comun = env("FUNCIONARIOS_CLAVE_INICIAL");
  if (comun && nueva === comun) return error("No puede usar la clave inicial común como contraseña personal.");

  await R.borrarCodigo(datos.codigo);
  u.hash = await U.hashClave(nueva);
  u.sv += 1;
  u.debeCambiarClave = false;
  delete u.claveTemporalVence;
  await U.guardar(u);
  await U.limpiarFallos(u.rut);
  return json({ ok: true });
});

export const config = { path: ["/api/auth/recuperar", "/api/auth/restablecer"] };
