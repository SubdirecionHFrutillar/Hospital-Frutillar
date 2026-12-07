// Folios de los formularios públicos: CON-2027-00001, ACT-2027-00001…
// El número vuelve a 1 cada año (el primer año sigue desde el número que ya llevaba Netlify) y cada envío de Netlify recibe siempre el mismo folio
// (si Netlify reintenta la función, no se gasta un número nuevo ni se reenvían los correos).
// Se guarda en Netlify Blobs, almacén "formularios":
//   contador/<PREFIJO>-<AÑO>   { n }                          último número usado ese año
//   envio/<id del envío>       { folio, enviado, fecha }       folio asignado a cada envío
import { abrirAlmacen } from "./almacen.mjs";

const INTENTOS = 8;

/** Devuelve { folio, enviado } para el envío `id`. Lanza error si no hay almacén (quien llama usa el folio de respaldo). */
export async function asignarFolio({ id, prefijo, anio, numeroNetlify }, { almacen } = {}) {
  const st = almacen || (await abrirAlmacen("formularios"));
  const kEnvio = id ? `envio/${id}` : null;
  if (kEnvio) {
    const previo = await st.get(kEnvio, { type: "json" });
    if (previo?.folio) return { folio: previo.folio, enviado: !!previo.enviado };
  }
  const kCont = `contador/${prefijo}-${anio}`;
  for (let i = 0; i < INTENTOS; i++) {
    const actual = await st.getWithMetadata(kCont, { type: "json" });
    let n = (actual?.data?.n || 0) + 1;
    // Primera vez que corre el contador (no hay registro de este año ni del anterior):
    // sigue desde la numeración que ya usaba Netlify, para no repetir folios ya entregados.
    if (!actual && numeroNetlify > 1 && !(await st.get(`contador/${prefijo}-${Number(anio) - 1}`))) n = Number(numeroNetlify);
    // escritura condicional: si dos envíos llegan a la vez, uno reintenta con el número siguiente
    const r = actual ? await st.setJSON(kCont, { n }, { onlyIfMatch: actual.etag }) : await st.setJSON(kCont, { n }, { onlyIfNew: true });
    if (r?.modified === false) continue;
    const folio = `${prefijo}-${anio}-${String(n).padStart(5, "0")}`;
    if (kEnvio) await st.setJSON(kEnvio, { folio, enviado: false, fecha: new Date().toISOString() });
    return { folio, enviado: false };
  }
  throw new Error("no se pudo reservar un folio");
}

/** Marca el envío como despachado, para no reenviar los correos si Netlify reintenta. */
export async function marcarEnviado(id, folio, { almacen } = {}) {
  if (!id) return;
  const st = almacen || (await abrirAlmacen("formularios"));
  await st.setJSON(`envio/${id}`, { folio, enviado: true, fecha: new Date().toISOString() });
}
