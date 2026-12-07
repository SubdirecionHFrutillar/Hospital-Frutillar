// Netlify ejecuta esta función con cada envío verificado (no spam) de Netlify Forms.
// Arma el correo con el diseño del hospital y adjunta la ficha en PDF.
// Usa la sintaxis clásica (handler) porque así se suscribe al evento por el nombre del archivo;
// Netlify firma el evento, así que no se puede invocar desde fuera.
//
// Variables de entorno (Netlify → Project configuration → Environment variables):
//   SMTP_HOST, SMTP_PORT (465), SMTP_USER, SMTP_PASS   servidor de correo (p. ej. Gmail con contraseña de aplicación)
//   CORREO_FORMULARIOS     destinatarios, separados por coma (por defecto pablo.merino@ssdr.gob.cl)
//   CORREO_CONTACTO / CORREO_ACTUALIZACION   destinatarios propios de cada formulario (opcional)
//   CORREO_REMITENTE       nombre y correo del remitente (por defecto "Hospital de Frutillar" <SMTP_USER>)
//   COPIA_AL_REMITENTE     "no" para no enviar la confirmación a quien completó el formulario (por defecto se envía)
//   CORREO_RESPONDER_A     a dónde llegan las respuestas a esa confirmación (por defecto, los mismos destinatarios)
//   COPIA_NO_RESPONDER     "si": la confirmación sale como correo automático que no recibe respuestas
//                          (sin Reply-To; usar como SMTP_USER un buzón "no responder")
//   CORREO_PARA_SEGUIMIENTO  correo que se indica en esa confirmación para agregar información (p. ej. el de la OIRS)
import nodemailer from "nodemailer";
import { connectLambda } from "@netlify/blobs";
import { prepararEnvio, asunto, asuntoCopia, correoHTML, correoTexto, fichaPDF } from "../lib/fichas.mjs";
import { asignarFolio, marcarEnviado } from "../lib/folios.mjs";

const DESTINO_POR_DEFECTO = "pablo.merino@ssdr.gob.cl";
const POR_FORMULARIO = { contacto: "CORREO_CONTACTO", "actualizacion-datos": "CORREO_ACTUALIZACION" };
const env = (k) => process.env[k] || "";
const correoValido = (c) => /^[^@\s<>,;"()\\]+@[^@\s<>,;"()\\]+\.[^@\s<>,;"()\\]+$/.test(c || "") && String(c).length <= 120;
// Un asunto nunca debe tener saltos de línea (los agregaría quien llena el formulario)
const unaLinea = (t) => String(t).replace(/[\r\n\t]+/g, " ").slice(0, 200);

export async function enviarFicha(payload, { transporte, sitio = env("URL") || "https://hospitalfrutillar.netlify.app", logo, fuentes, almacen } = {}) {
  const e = prepararEnvio(payload);
  if (!e) return { omitido: `formulario desconocido: ${payload?.form_name}` };

  // Folio correlativo por año (CON-2027-00001…). Si el almacén falla, queda el folio de respaldo de Netlify.
  let conAlmacen = false;
  try {
    const f = await asignarFolio({ id: payload.id, prefijo: e.prefijo, anio: e.fecha.anio, numeroNetlify: Number(payload.number) || 0 }, { almacen });
    if (f.enviado) return { omitido: "envío ya despachado (reintento de Netlify)", folio: f.folio };
    e.folio = f.folio;
    conAlmacen = true;
  } catch (err) {
    console.warn("[formularios] folio de respaldo:", err.message);
  }

  if (logo === undefined) {
    try {
      const r = await fetch(`${sitio}/img/logo-hospital.png`);
      logo = r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
    } catch {
      logo = null;
    }
  }
  // Tipografía institucional gobCL (la misma del sitio); si no se puede descargar, el PDF usa Helvetica.
  if (fuentes === undefined) {
    try {
      const bajar = async (n) => { const r = await fetch(`${sitio}/assets/fonts/pdf/${n}`); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; };
      const [regular, negrita] = await Promise.all([bajar("gobcl-400.ttf"), bajar("gobcl-700.ttf")]);
      fuentes = regular && negrita ? { regular, negrita } : null;
    } catch {
      fuentes = null;
    }
  }
  const pdf = await fichaPDF(e, { logo, fuentes });

  transporte ??= env("SMTP_HOST")
    ? nodemailer.createTransport({
        host: env("SMTP_HOST"),
        port: Number(env("SMTP_PORT") || 465),
        secure: Number(env("SMTP_PORT") || 465) === 465,
        auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") },
      })
    : null;
  if (!transporte) return { omitido: "SMTP no configurado (SMTP_HOST, SMTP_USER, SMTP_PASS)" };

  const para = env(POR_FORMULARIO[e.formulario]) || env("CORREO_FORMULARIOS") || DESTINO_POR_DEFECTO;
  const remitente = env("CORREO_REMITENTE") || `"Hospital de Frutillar" <${env("SMTP_USER")}>`;
  const info = await transporte.sendMail({
    from: remitente,
    to: para,
    replyTo: correoValido(e.correo) ? e.correo : undefined, // solo una dirección bien formada
    subject: unaLinea(asunto(e)),
    text: correoTexto(e),
    html: correoHTML(e, { sitio }),
    attachments: [{ filename: `${e.folio}.pdf`, content: Buffer.from(pdf), contentType: "application/pdf" }],
  });
  const resultado = { enviado: info.messageId, para, folio: e.folio };
  if (conAlmacen) await marcarEnviado(payload.id, e.folio, { almacen }).catch(() => {});

  // Confirmación a quien completó el formulario, con su comprobante (sin recuadro de uso interno)
  if (correoValido(e.correo) && env("COPIA_AL_REMITENTE").toLowerCase() !== "no") {
    try {
      const comprobante = await fichaPDF(e, { logo, fuentes, comprobante: true });
      const noResponder = /^(si|sí|true|1)$/i.test(env("COPIA_NO_RESPONDER"));
      const opciones = { copia: true, noResponder, contacto: env("CORREO_PARA_SEGUIMIENTO") };
      const copia = await transporte.sendMail({
        from: remitente,
        to: e.correo,
        replyTo: noResponder ? undefined : env("CORREO_RESPONDER_A") || para,
        subject: unaLinea(asuntoCopia(e)),
        text: correoTexto(e, opciones),
        html: correoHTML(e, { sitio, ...opciones }),
        attachments: [{ filename: `${e.folio}.pdf`, content: Buffer.from(comprobante), contentType: "application/pdf" }],
      });
      resultado.copia = copia.messageId;
    } catch (err) {
      resultado.copia = `error: ${err.message}`;
    }
  }
  return resultado;
}

export const handler = async (event) => {
  try {
    try { connectLambda(event); } catch { /* sin Blobs: se usa el folio de respaldo */ }
    const { payload } = JSON.parse(event.body || "{}");
    const r = await enviarFicha(payload);
    console.log("[formularios]", JSON.stringify(r));
  } catch (e) {
    // El envío ya quedó guardado en Netlify → Forms; aquí solo falló el correo.
    console.error("[formularios] No se pudo enviar el correo:", e);
  }
  return { statusCode: 200, body: "ok" };
};
