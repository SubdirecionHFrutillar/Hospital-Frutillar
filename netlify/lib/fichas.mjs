// Fichas de los formularios públicos (consultas y actualización de datos):
// correo con el diseño del hospital (HTML + texto) y ficha en PDF para imprimir o archivar.
// La usa la función submission-created, que Netlify ejecuta con cada envío verificado (no spam).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

// ---------- Definición de cada formulario ----------

const SI = (v) => (v ? "Sí" : "");

const porOtra = (d) => /otra persona/i.test(d.consulta_sobre || "");

export const FORMULARIOS = {
  contacto: {
    // Sigue el "Formulario de registro de requerimiento" oficial de la OIRS
    prefijo: "CON",
    titulo: "Requerimiento OIRS desde el sitio web",
    unidad: "OIRS",
    tipos: ["Reclamo", "Consulta", "Sugerencia", "Solicitud", "Felicitación"],
    derivar: (d) => {
      const otra = porOtra(d);
      d._establecimiento = "Hospital de Frutillar";
      d.req_nombre = otra ? d.paciente_nombre : d.nombre;
      d.req_rut = otra ? d.paciente_rut : d.rut;
      d.req_telefono = otra ? "" : d.telefono;
      d.req_correo = otra ? "" : d.email;
      if (d.pueblo_originario) d.pueblo_originario = d.pueblo_originario.replace(/ \(incluye Huilliche\)/, "-Huilliche");
    },
    nombre: (d) => d.nombre,
    correo: (d) => d.email,
    etiqueta: (d) => d.asunto || "Consulta",
    linea: (d) => (porOtra(d) ? ["En nombre de", `${d.paciente_nombre || "otra persona"}${d.paciente_relacion ? ` · quien escribe es: ${d.paciente_relacion.toLowerCase()}` : ""}`] : null),
    lineaEnFicha: false, // en el PDF lo muestran las secciones requirente / solicitante
    secciones: [
      {
        titulo: "Institución que recibe el requerimiento y respuesta",
        campos: [["_establecimiento", "Establecimiento"], ["unidad", "Unidad o servicio"], ["autoriza_correo", "Respuesta por correo"], ["email", "Correo para responder"]],
      },
      {
        titulo: "Identificación de la persona requirente (afectado/a)",
        campos: [
          ["req_nombre", "Nombre"], ["nombre_social", "Nombre social"], ["req_rut", "RUT"], ["fecha_nacimiento", "Fecha de nacimiento", fechaNacimiento],
          ["sexo", "Sexo"], ["genero", "Género"], ["nacionalidad", "Nacionalidad"], ["pueblo_originario", "Pueblo originario"],
          ["prais", "Usuario(a) PRAIS", SI], ["req_telefono", "Teléfono"], ["req_correo", "Correo electrónico"],
          ["domicilio", "Domicilio", null, 3], ["comuna", "Comuna"],
        ],
      },
      {
        titulo: "Identificación de la persona solicitante",
        soloSi: porOtra,
        campos: [["nombre", "Nombre"], ["rut", "RUT"], ["paciente_relacion", "Relación"], ["telefono", "Teléfono"]], // su correo va en "Correo para responder"
      },
    ],
    textos: [
      { campo: "mensaje", titulo: "Descripción de la situación que origina el requerimiento" },
      { campo: "peticiones", titulo: "Peticiones concretas" },
    ],
    textoAlFinal: true, // primero las personas, luego el relato
    nota: (d) =>
      /reclamo/i.test(d.asunto || "")
        ? "Plazo legal de respuesta a reclamos: 15 días hábiles desde su recepción (Ley N° 20.584). Si no recibe respuesta en ese plazo o no le satisface, puede presentar su reclamo ante la Superintendencia de Salud (www.supersalud.gob.cl)."
        : "Plazo de respuesta para consultas, sugerencias, solicitudes y felicitaciones: 20 días hábiles desde su recepción (Ley N° 20.584).",
    usoInterno: ["N° de registro OIRS", "Derivado a", "Fecha de respuesta"],
    copia: {
      titulo: "Recibimos su requerimiento",
      intro: (e) =>
        `Gracias por escribirnos. Recibimos su mensaje (${e.etiqueta.toLowerCase()}), que quedó registrado con el folio ${e.folio}. ` +
        "La Oficina de Informaciones, Reclamos y Sugerencias (OIRS) del Hospital de Frutillar lo revisará y le responderá a este correo o por teléfono.",
    },
    columnas: 4,
  },
  "actualizacion-datos": {
    prefijo: "ACT",
    titulo: "Actualización de datos del paciente",
    unidad: "Admisión (SOME)",
    nombre: (d) => [d.nombres, d.primer_apellido, d.segundo_apellido].filter(Boolean).join(" "),
    correo: (d) => d.correo,
    etiqueta: (d) => (d.tramite_para && /familiar/i.test(d.tramite_para) ? "Trámite por un familiar" : "Trámite personal"),
    secciones: [
      {
        titulo: "Quién realiza el trámite",
        soloSi: (d) => /familiar/i.test(d.tramite_para || ""),
        campos: [["solicitante_nombre", "Nombre"], ["solicitante_rut", "RUT"], ["solicitante_parentesco", "Parentesco"], ["solicitante_telefono", "Teléfono"]],
      },
      {
        titulo: "Identificación y previsión del paciente",
        campos: [
          ["rut", "RUT"], ["nombres", "Nombres"], ["primer_apellido", "Primer apellido"], ["segundo_apellido", "Segundo apellido"],
          ["nombre_social", "Nombre social"], ["fecha_nacimiento", "Fecha de nacimiento", fechaNacimiento], ["sexo", "Sexo registral"], ["nacionalidad", "Nacionalidad"],
          ["pueblo_originario", "Pueblo originario", null, 2], ["prevision", "Previsión"], ["prais", "PRAIS", SI],
        ],
      },
      {
        titulo: "Domicilio",
        campos: [
          ["direccion", "Calle y número", null, 2], ["depto_block", "Depto., block o casa"], ["comuna", "Comuna"],
          ["sector", "Villa, población o sector"], ["zona", "Zona"], ["referencia_domicilio", "Referencia", null, 2],
        ],
      },
      { titulo: "Contacto", campos: [["telefono_celular", "Teléfono celular"], ["telefono_alternativo", "Otro teléfono"], ["correo", "Correo electrónico", null, 2]] },
      { titulo: "Contacto de emergencia", campos: [["emergencia_nombre", "Nombre"], ["emergencia_parentesco", "Parentesco"], ["emergencia_telefono", "Teléfono"]] },
    ],
    textos: [{ campo: "observaciones", titulo: "Observaciones" }],
    linea: (d) => (lista(d.datos_que_cambian).length ? ["Datos que cambiaron", lista(d.datos_que_cambian).join(" · ")] : null),
    nota: () => "",
    usoInterno: ["Actualizado en sistema por", "Fecha", "Firma"],
    mostrarVacios: true, // la ficha muestra todos los campos, aunque vengan vacíos, para revisar el registro completo
    declaracion: (d) => (d.declaracion ? "La persona declaró que los datos son verdaderos y autorizó su uso para actualizar el registro del paciente (Ley N° 19.628 y Ley N° 20.584)." : ""),
    copia: {
      titulo: "Recibimos su actualización de datos",
      intro: (e) =>
        `Gracias. Su solicitud quedó registrada con el folio ${e.folio}. Admisión (SOME) revisará los datos y actualizará la ficha del paciente; si falta algo, le llamaremos.`,
      nota: "Si el paciente cambió de comuna, recuerde inscribirlo también en el CESFAM o CECOSF de su nuevo domicilio.",
    },
    columnas: 4,
  },
};

// ---------- Utilidades ----------

const lista = (v) => (Array.isArray(v) ? v : String(v ?? "").split(/\s*,\s*/)).map((x) => String(x).trim()).filter(Boolean);

function fechaNacimiento(v) {
  const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return v;
  const [a, me, d] = m.slice(1).map(Number);
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }).split("-").map(Number);
  const edad = hoy[0] - a - (hoy[1] < me || (hoy[1] === me && hoy[2] < d) ? 1 : 0);
  return `${m[3]}-${m[2]}-${m[1]} (${edad} años)`;
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function fechaRecepcion(iso) {
  const f = new Date(iso || Date.now());
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(f)
      .map((x) => [x.type, x.value])
  );
  return { larga: `${Number(p.day)} de ${MESES[Number(p.month) - 1]} de ${p.year}, ${p.hour}:${p.minute} hrs`, corta: `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}`, anio: p.year };
}

/** Toma el payload de Netlify (submission-created) y lo deja listo para el correo y el PDF. */
export function prepararEnvio(payload) {
  const def = FORMULARIOS[payload?.form_name];
  if (!def) return null;
  const crudo = payload.data || {};
  // Netlify puede entregar "datos_que_cambian[]" o "datos_que_cambian", como texto o lista
  const d = {};
  for (const [k, v] of Object.entries(crudo)) d[k.replace(/\[\]$/, "")] = Array.isArray(v) ? v : typeof v === "string" ? v.trim() : v;
  if (def.derivar) def.derivar(d);
  const fecha = fechaRecepcion(payload.created_at);
  const numero = payload.number ? String(payload.number).padStart(5, "0") : String(payload.id || "").slice(-6).toUpperCase() || "—";
  const secciones = def.secciones
    .filter((s) => !s.soloSi || s.soloSi(d))
    .map((s) => ({
      titulo: s.titulo,
      campos: s.campos
        // ancho: true = fila completa; un número = cuántas columnas ocupa
        .map(([k, etiqueta, fmt, ancho]) => ({ etiqueta, valor: String((fmt ? fmt(d[k]) : Array.isArray(d[k]) ? d[k].join(", ") : d[k]) ?? "").trim(), ancho: ancho ?? 1 }))
        .filter((c) => c.valor || def.mostrarVacios),
    }))
    .filter((s) => s.campos.some((c) => c.valor));
  return {
    formulario: payload.form_name,
    titulo: def.titulo,
    unidad: def.unidad,
    prefijo: def.prefijo,
    // folio de respaldo (contador de Netlify); submission-created lo reemplaza por el correlativo anual
    folio: `${def.prefijo}-${fecha.anio}-${numero}`,
    fecha,
    nombre: def.nombre(d) || "Sin nombre",
    correo: def.correo(d) || "",
    etiqueta: def.etiqueta(d),
    linea: def.linea ? def.linea(d) : null,
    lineaEnFicha: def.lineaEnFicha !== false,
    secciones,
    textos: def.textos.filter((t) => String(d[t.campo] ?? "").trim()).map((t) => ({ titulo: t.titulo, valor: String(d[t.campo]) })),
    tipos: def.tipos || null,
    declaracion: def.declaracion ? def.declaracion(d) : "",
    nota: def.nota(d),
    usoInterno: def.usoInterno,
    copia: def.copia,
    columnas: def.columnas || 3,
    textoAlFinal: !!def.textoAlFinal,
  };
}

/** Cómo agregar información a una solicitud ya enviada (texto de la confirmación). */
export function comoSeguir({ noResponder = false, contacto = "" } = {}) {
  if (!noResponder) return "Si necesita agregar información, responda este correo indicando su folio.";
  return contacto
    ? `Este correo es automático y no recibe respuestas. Si necesita agregar información, escriba a ${contacto} indicando su folio.`
    : "Este correo es automático y no recibe respuestas. Si necesita agregar información, acérquese a la OIRS del hospital indicando su folio.";
}

export const asunto = (e) => `${e.titulo}: ${e.etiqueta} — ${e.nombre} [${e.folio}]`;
export const asuntoCopia = (e) => `${e.copia.titulo} — Hospital de Frutillar [${e.folio}]`;

// ---------- Correo HTML ----------

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const parrafos = (t) => esc(t).replace(/\r?\n/g, "<br>");

/** Correo interno (copia=false) o confirmación para quien envió el formulario (copia=true). Diseño sobrio, tipo memo. */
export function correoHTML(e, { sitio = "https://hospitalfrutillar.netlify.app", copia = false, noResponder = false, contacto = "" } = {}) {
  const F = "font-family:Helvetica,Arial,sans-serif;";
  const p = (html, extra = "") => `<p style="${F}margin:0 0 12px;font-size:15px;line-height:1.55;color:#1a1a1a;${extra}">${html}</p>`;
  const h2 = (t) => `<p style="${F}margin:26px 0 8px;font-size:13px;font-weight:bold;color:#1a1a1a;">${esc(t)}</p>`;
  const tabla = (campos) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" width="100%">${campos
      .filter((c) => c.valor)
      .map(
        (c) => `<tr>
        <td style="${F}padding:3px 16px 3px 0;width:32%;vertical-align:top;font-size:14px;color:#6b6b6b;">${esc(c.etiqueta)}</td>
        <td style="${F}padding:3px 0;vertical-align:top;font-size:14px;color:#1a1a1a;">${parrafos(c.valor)}</td>
      </tr>`
      )
      .join("")}</table>`;
  const nota = copia ? e.copia.nota || e.nota : e.nota;
  const datos = [["Folio", e.folio], ["Recibido", e.fecha.larga], ...(e.linea ? [e.linea] : [])];

  const cuerpo = [
    copia ? p(esc(e.copia.intro(e))) : p(`${esc(e.etiqueta)}, de <strong>${esc(e.nombre)}</strong>.`),
    tabla(datos.map(([etiqueta, valor]) => ({ etiqueta, valor }))),
    ...e.textos.map((t) => h2(t.titulo) + p(parrafos(t.valor))),
    ...e.secciones.map((s) => h2(s.titulo) + tabla(s.campos)),
    nota ? `<p style="${F}margin:24px 0 0;font-size:14px;line-height:1.5;color:#4a4a4a;">${esc(nota)}</p>` : "",
    copia
      ? `<p style="${F}margin:24px 0 0;font-size:14px;line-height:1.5;color:#4a4a4a;">${esc(comoSeguir({ noResponder, contacto }))} Ante una emergencia vital llame al 131 o acuda a la Urgencia del hospital (24 horas). Se adjunta su comprobante en PDF.</p>`
      : `<p style="${F}margin:24px 0 0;font-size:14px;line-height:1.5;color:#4a4a4a;">${
          e.correo ? `Para responder, conteste este correo: le llega a ${esc(e.correo)}.` : "No dejó correo electrónico: responder por teléfono."
        } Se adjunta la ficha en PDF.</p>`,
  ].join("\n");

  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(copia ? asuntoCopia(e) : asunto(e))}</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 16px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">
  <tr><td>
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="vertical-align:middle;padding-right:12px;"><img src="${esc(sitio)}/img/logo-hospital.png" width="40" height="40" alt="" style="display:block;border:0;"></td>
      <td style="${F}vertical-align:middle;font-size:15px;line-height:1.3;color:#1a1a1a;"><strong>Hospital de Frutillar</strong><br><span style="font-size:13px;color:#6b6b6b;">Servicio de Salud del Reloncaví</span></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:20px 0 24px;"><div style="border-top:1px solid #e3e3e3;font-size:0;line-height:0;">&nbsp;</div></td></tr>
  <tr><td>
    <h1 style="${F}margin:0 0 16px;font-size:20px;font-weight:bold;color:#1a1a1a;">${esc(copia ? e.copia.titulo : e.titulo)}</h1>
    ${cuerpo}
  </td></tr>
  <tr><td style="padding:28px 0 0;"><div style="border-top:1px solid #e3e3e3;font-size:0;line-height:0;">&nbsp;</div></td></tr>
  <tr><td style="${F}padding-top:12px;font-size:12px;line-height:1.5;color:#8a8a8a;">
    Hospital de Frutillar · Av. Las Piedras S/N, Frutillar · (65) 232 6900<br>
    ${copia ? "Mensaje automático enviado porque se ingresó este correo en un formulario del sitio web. Si usted no lo hizo, puede ignorarlo." : "Recibido mediante el formulario del sitio web. Contiene datos personales (Ley N° 19.628)."}
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

export function correoTexto(e, { copia = false, noResponder = false, contacto = "" } = {}) {
  const out = copia
    ? [e.copia.titulo.toUpperCase(), "", e.copia.intro(e), "", `Folio: ${e.folio}`, `Recibido: ${e.fecha.larga}`, "", "COPIA DE LO QUE NOS ENVIÓ"]
    : [`${e.titulo.toUpperCase()} — ${e.etiqueta}`, `Folio: ${e.folio}`, `Recibido: ${e.fecha.larga}`];
  if (e.linea) out.push(`${e.linea[0]}: ${e.linea[1]}`);
  out.push("");
  for (const t of e.textos) out.push(`${t.titulo}:`, t.valor, "");
  for (const s of e.secciones) {
    out.push(s.titulo.toUpperCase());
    for (const c of s.campos) if (c.valor) out.push(`  ${c.etiqueta}: ${c.valor}`);
    out.push("");
  }
  const nota = copia ? e.copia.nota || e.nota : e.nota;
  if (nota) out.push(nota, "");
  out.push(copia ? `Se adjunta su comprobante en PDF. ${comoSeguir({ noResponder, contacto })}` : "Se adjunta la ficha en PDF.");
  return out.join("\n");
}

// ---------- Ficha PDF ----------

const NEGRO = rgb(0.13, 0.13, 0.13);
const GRIS = rgb(0.42, 0.42, 0.42);
const LINEA = rgb(0.86, 0.86, 0.86);
const BLANCO = rgb(1, 1, 1);
const BORDE = rgb(0.6, 0.6, 0.6); // borde de las celdas y del recuadro del mensaje
const AVISO_FONDO = rgb(1, 0.96, 0.88);

/** Ficha en PDF (A4), sobria. comprobante=true: versión para quien envió el formulario (sin uso interno). */
export async function fichaPDF(e, { logo, fuentes, comprobante = false } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${comprobante ? "Comprobante — " : ""}${e.titulo} — ${e.folio}`);
  doc.setAuthor("Hospital de Frutillar");
  doc.setSubject(`${e.etiqueta} · ${e.nombre}`);
  doc.setCreator("Sitio web Hospital de Frutillar");
  // gobCL (tipografía de Gobierno de Chile) si viene; si no, Helvetica
  let reg, neg;
  try {
    if (!fuentes?.regular || !fuentes?.negrita) throw 0;
    doc.registerFontkit(fontkit);
    reg = await doc.embedFont(fuentes.regular, { subset: true });
    neg = await doc.embedFont(fuentes.negrita, { subset: true });
  } catch {
    reg = await doc.embedFont(StandardFonts.Helvetica);
    neg = await doc.embedFont(StandardFonts.HelveticaBold);
  }
  let img = null;
  try { if (logo) img = await doc.embedPng(logo); } catch { img = null; }

  // Solo caracteres que la fuente puede dibujar (WinAnsi); el resto se reemplaza.
  const juego = new Set(reg.getCharacterSet());
  const seguro = (t) =>
    [...String(t ?? "").normalize("NFC").replace(/\t/g, "  ")]
      .map((ch) => (ch === "\n" || juego.has(ch.codePointAt(0)) ? ch : "?"))
      .join("");

  const A4 = [595.28, 841.89];
  const M = 56;
  const ANCHO = A4[0] - 2 * M;
  const FONDO = M + 18; // el contenido no baja de aquí (el pie va debajo)
  let pag, y;

  const texto = (t, x, yy, { f = reg, t: tam = 10, c = NEGRO } = {}) => pag.drawText(seguro(t), { x, y: yy, size: tam, font: f, color: c });
  const ancho = (t, f, tam) => f.widthOfTextAtSize(seguro(t), tam);
  const regla = (yy) => pag.drawLine({ start: { x: M, y: yy }, end: { x: M + ANCHO, y: yy }, thickness: 0.5, color: LINEA });
  const envolver = (t, f, tam, max) => {
    const lineas = [];
    for (const parrafo of seguro(t).split(/\r?\n/)) {
      let linea = "";
      for (const palabra of parrafo.split(/ +/)) {
        const prueba = linea ? linea + " " + palabra : palabra;
        if (f.widthOfTextAtSize(prueba, tam) <= max) linea = prueba;
        else {
          if (linea) lineas.push(linea);
          let resto = palabra;
          while (f.widthOfTextAtSize(resto, tam) > max) {
            let n = resto.length;
            while (n > 1 && f.widthOfTextAtSize(resto.slice(0, n), tam) > max) n--;
            lineas.push(resto.slice(0, n));
            resto = resto.slice(n);
          }
          linea = resto;
        }
      }
      lineas.push(linea);
    }
    return lineas;
  };

  const nuevaPagina = (primera) => {
    pag = doc.addPage(A4);
    const top = A4[1] - M;
    if (primera) {
      if (img) pag.drawImage(img, { x: M, y: top - 36, width: 36, height: 36 });
      const tx = M + (img ? 46 : 0);
      texto("Hospital de Frutillar", tx, top - 15, { f: neg, t: 12 });
      texto("Servicio de Salud del Reloncaví", tx, top - 29, { t: 9, c: GRIS });
      const der = [`Folio ${e.folio}`, e.fecha.corta];
      der.forEach((l, i) => texto(l, M + ANCHO - ancho(l, reg, 9), top - 15 - i * 14, { t: 9, c: i ? GRIS : NEGRO }));
      y = top - 50;
    } else {
      texto(`${e.titulo} · Folio ${e.folio} (continuación)`, M, top - 10, { t: 9, c: GRIS });
      y = top - 20;
    }
    regla(y);
    y -= 28;
  };
  const asegurar = (alto) => { if (y - alto < FONDO) nuevaPagina(false); };

  nuevaPagina(true);

  // Título y datos de recepción
  for (const l of envolver(comprobante ? `Comprobante: ${e.titulo.toLowerCase()}` : e.titulo, neg, 15, ANCHO)) { texto(l, M, y, { f: neg, t: 15 }); y -= 20; }
  y -= 6;
  const meta = [["Recibido", `${e.fecha.larga}, sitio web`], ...(e.tipos ? [] : [["Tipo", e.etiqueta]]), ["Para", e.unidad], ...(e.linea && e.lineaEnFicha ? [e.linea] : [])];
  // Tipo de requerimiento como en el formulario oficial: casillas, con la elegida marcada
  if (e.tipos) {
    texto("Tipo", M, y, { t: 10, c: GRIS });
    const elegido = e.tipos.find((t) => new RegExp(`^${t.slice(0, 5)}`, "i").test(e.etiqueta));
    let x = M + 110;
    for (const t of e.tipos) {
      const marcado = t === elegido;
      pag.drawRectangle({ x, y: y - 1.5, width: 9, height: 9, borderColor: marcado ? NEGRO : BORDE, borderWidth: 0.8 });
      if (marcado) {
        pag.drawLine({ start: { x: x + 1.8, y: y + 0.3 }, end: { x: x + 7.2, y: y + 5.7 }, thickness: 1.1, color: NEGRO });
        pag.drawLine({ start: { x: x + 1.8, y: y + 5.7 }, end: { x: x + 7.2, y: y + 0.3 }, thickness: 1.1, color: NEGRO });
      }
      texto(t, x + 13, y, { t: 10, f: marcado ? neg : reg, c: marcado ? NEGRO : GRIS });
      x += 13 + ancho(t, marcado ? neg : reg, 10) + 16;
    }
    y -= 16;
  }
  for (const [k, v] of meta) {
    const lineas = envolver(v, reg, 10, ANCHO - 110);
    texto(k, M, y, { t: 10, c: GRIS });
    lineas.forEach((l, i) => texto(l, M + 110, y - i * 14, { t: 10 }));
    y -= 14 * lineas.length + 2;
  }
  y -= 10;

  // Aviso (p. ej. plazo legal de reclamos): recuadro destacado bajo los datos de recepción
  const nota = comprobante ? e.copia?.nota || e.nota : e.nota;
  if (nota) {
    const lineas = envolver(nota, reg, 9.5, ANCHO - 24);
    const alto = lineas.length * 13 + 14;
    pag.drawRectangle({ x: M, y: y - alto + 10, width: ANCHO, height: alto, color: AVISO_FONDO });
    lineas.forEach((l, i) => texto(l, M + 12, y - 3 - i * 13, { t: 9.5 }));
    y -= alto + 14;
  } else y -= 4;

  const titulo = (t) => {
    asegurar(40);
    texto(t, M, y, { f: neg, t: 10.5 });
    y -= 6;
    regla(y);
    y -= 9;
  };

  // Mensaje u observaciones: dentro de un recuadro gris con franja azul, para que no quede como texto suelto.
  // Si no cabe en la página, el recuadro se corta y sigue en la siguiente.
  const mensaje = () => e.textos.forEach(bloqueTexto);
  function bloqueTexto(tx) {
    titulo(tx.titulo);
    y += 4;
    const PAD = 10, LH = 15;
    let pendientes = envolver(tx.valor, reg, 10.5, ANCHO - 2 * PAD);
    while (pendientes.length) {
      if (y - (PAD * 2 + LH) < FONDO) nuevaPagina(false);
      const caben = Math.max(1, Math.floor((y - FONDO - 2 * PAD) / LH));
      const trozo = pendientes.slice(0, caben);
      pendientes = pendientes.slice(caben);
      const alto = trozo.length * LH + 2 * PAD - 4;
      pag.drawRectangle({ x: M, y: y - alto, width: ANCHO, height: alto, color: BLANCO, borderColor: BORDE, borderWidth: 0.75 });
      trozo.forEach((l, i) => texto(l, M + PAD, y - PAD - 7 - i * LH, { t: 10.5 }));
      y -= alto;
      if (pendientes.length) nuevaPagina(false);
    }
    y -= 16;
  }
  if (!e.textoAlFinal) mensaje();

  // Secciones: etiqueta arriba, valor abajo, en columnas
  const N = e.columnas, GAP = 18;
  const COL = (ANCHO - GAP * (N - 1)) / N;
  for (const s of e.secciones) {
    titulo(s.titulo);
    const campos = [...s.campos];
    while (campos.length) {
      // arma la fila según cuántas columnas ocupa cada dato
      const span = (c) => (c.ancho === true ? N : Math.min(N, Number(c.ancho) || 1));
      const fila = [];
      let usadas = 0;
      while (campos.length && usadas + span(campos[0]) <= N) { usadas += span(campos[0]); fila.push(campos.shift()); }
      if (!fila.length) fila.push(campos.shift());
      const anchoDe = (c) => span(c) * COL + (span(c) - 1) * GAP;
      const xs = [];
      fila.reduce((col, c) => (xs.push(M + col * (COL + GAP)), col + span(c)), 0);
      const P = 7, LH = 12, T = 9.5; // relleno lateral, interlineado y tamaño del dato
      const bloques = fila.map((c) => envolver(c.valor, reg, T, anchoDe(c) - 2 * P));
      const nl = Math.max(...bloques.map((b) => b.length));
      const caja = nl * LH + 10;
      const alto = 5 + caja; // la etiqueta va sobre el borde superior (estilo campo de formulario)
      asegurar(alto);
      fila.forEach((c, i) => {
        const x = xs[i], w = anchoDe(c);
        const techo = y - 5;
        pag.drawRectangle({ x, y: techo - caja, width: w, height: caja, color: BLANCO, borderColor: BORDE, borderWidth: 0.75 });
        // etiqueta "cortando" el borde: un fondo blanco detrás del texto
        const et = ancho(c.etiqueta, reg, 8);
        pag.drawRectangle({ x: x + 7, y: techo - 2, width: et + 6, height: 4, color: BLANCO });
        texto(c.etiqueta, x + 10, techo - 2.5, { t: 8, c: GRIS });
        // dato centrado en lo vertical, alineado a la izquierda
        const cap = T * 0.7;
        const yIni = techo - caja / 2 + ((bloques[i].length - 1) * LH) / 2 - cap / 2 - 1;
        bloques[i].forEach((l, j) => texto(l, x + P, yIni - j * LH, { t: T }));
      });
      y -= alto + 7;
    }
    y -= 11;
  }

  if (e.textoAlFinal) mensaje();

  if (e.declaracion) {
    const lineas = envolver(e.declaracion, reg, 8.5, ANCHO);
    asegurar(lineas.length * 11 + 6);
    lineas.forEach((l) => { texto(l, M, y, { t: 8.5, c: GRIS }); y -= 11; });
    y -= 8;
  }

  // Uso interno: líneas para completar a mano (el comprobante no lo lleva)
  if (!comprobante) {
    asegurar(38);
    texto(`Uso interno ${e.unidad}`, M, y, { f: neg, t: 9, c: GRIS });
    y -= 24;
    const colI = (ANCHO - GAP * (e.usoInterno.length - 1)) / e.usoInterno.length;
    e.usoInterno.forEach((c, i) => {
      const x = M + i * (colI + GAP);
      pag.drawLine({ start: { x, y }, end: { x: x + colI, y }, thickness: 0.5, color: GRIS });
      texto(c, x, y - 11, { t: 8, c: GRIS });
    });
  }

  // Pie
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    pag = p;
    texto("Hospital de Frutillar · Av. Las Piedras S/N, Frutillar · (65) 232 6900", M, M, { t: 7.5, c: GRIS });
    const der = `Página ${i + 1} de ${paginas.length}`;
    texto(der, M + ANCHO - ancho(der, reg, 7.5), M, { t: 7.5, c: GRIS });
  });

  return doc.save();
}
