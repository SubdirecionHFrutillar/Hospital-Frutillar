// Láminas del banner rotativo encendidas o apagadas a mano desde el portal, en Netlify Blobs
// (almacén "campanas", clave "estados"). Las láminas mismas siguen en _data/campanas.json; aquí solo se
// guarda lo que se cambió a mano:
//   { [id]: { estado: "encendida" | "apagada", hasta: "AAAA-MM-DD" | "", autor, editado } }
// Una lámina que no está aquí sigue su calendario ("automática": meses, "hasta" y "apagada" del JSON).
// "encendida" se muestra aunque no sea su temporada (p. ej. marea roja cuando la Seremi declara alerta);
// con "hasta", vuelve sola a automática después de ese día. La regla está en assets/js/vigencia.js.
import { abrirAlmacen } from "./almacen.mjs";
import { texto } from "./archivos.mjs";

export const ESTADOS = ["automatica", "encendida", "apagada"];
const almacen = () => abrirAlmacen("campanas");
export const hoyChile = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
const esIdLamina = (id) => typeof id === "string" && /^[a-z0-9-]{1,40}$/.test(id);
/** ¿El cambio manual sigue en pie hoy? (un "encendida" con fecha vencida vuelve a automática) */
const enPie = (e, hoy) => e && (e.estado === "apagada" || !e.hasta || e.hasta >= hoy);

/** Todos los cambios manuales, con autor y fecha (para el portal). */
export async function listar() {
  return (await (await almacen()).get("estados", { type: "json" })) || {};
}

/** { id: { estado, hasta } } de los cambios que siguen en pie (para el sitio público). */
export async function vigentes(hoy = hoyChile()) {
  const todos = await listar();
  return Object.fromEntries(
    Object.entries(todos).filter(([, e]) => enPie(e, hoy)).map(([id, e]) => [id, { estado: e.estado, hasta: e.hasta || "" }]),
  );
}

/** Valida { estado, hasta }. Devuelve { error } o { datos }. */
export function validar(id, d) {
  if (!esIdLamina(id)) return { error: "Lámina no válida." };
  if (!d || typeof d !== "object") return { error: "Datos inválidos." };
  if (!ESTADOS.includes(d.estado)) return { error: "Estado no válido." };
  const hasta = d.estado === "encendida" ? texto(d.hasta, 10) : "";
  if (hasta && !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return { error: "Fecha inválida." };
  if (hasta && hasta < hoyChile()) return { error: "La fecha ya pasó." };
  return { datos: { estado: d.estado, hasta } };
}

/** Guarda el estado de una lámina ("automatica" borra el cambio manual). */
export async function fijar(id, { estado, hasta }, autor) {
  const st = await almacen();
  const todos = await listar();
  if (estado === "automatica") delete todos[id];
  else todos[id] = { estado, hasta, autor: autor.nombre, editado: new Date().toISOString() };
  await st.setJSON("estados", todos);
  return todos[id] || null;
}
