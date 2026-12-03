// Directorio de anexos del hospital, editable en vivo desde el portal.
// Almacén "directorio": clave "filas" (lista).
//   fila: { id, unidad, cargo, nombre, anexo, telefono, correo, actualizado, autor }
import { abrirAlmacen } from "./almacen.mjs";
import { nuevoId } from "./archivos.mjs";

const almacen = () => abrirAlmacen("directorio");
const CLAVE = "filas";

export async function listar() {
  return (await (await almacen()).get(CLAVE, { type: "json" })) || [];
}
const guardarLista = async (lista) => (await almacen()).setJSON(CLAVE, lista);

const ANEXO = /^\d{3,6}$/;
const TELEFONO = /^[+\d ()-]{6,20}$/;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Valida una fila. Los textos que exceden el límite se rechazan (no se recortan). */
export function validarFila(f) {
  if (!f || typeof f !== "object") return { error: "Datos inválidos." };
  const t = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
  const unidad = t(f.unidad), cargo = t(f.cargo), nombre = t(f.nombre);
  const anexo = typeof f.anexo === "string" ? f.anexo.trim() : "";
  const telefono = typeof f.telefono === "string" ? f.telefono.trim() : "";
  const correo = typeof f.correo === "string" ? f.correo.trim() : "";
  if (unidad.length < 2 || unidad.length > 80) return { error: "La unidad debe tener entre 2 y 80 caracteres." };
  if (cargo.length > 80) return { error: "El cargo no puede superar los 80 caracteres." };
  if (nombre.length > 100) return { error: "El nombre no puede superar los 100 caracteres." };
  if (anexo && !ANEXO.test(anexo)) return { error: "El anexo debe tener entre 3 y 6 dígitos." };
  if (telefono && !TELEFONO.test(telefono)) return { error: "Teléfono inválido." };
  if (correo && (correo.length > 120 || !CORREO.test(correo))) return { error: "Correo inválido." };
  if (!anexo && !telefono && !correo) return { error: "Indique al menos un anexo, teléfono o correo." };
  return { datos: { unidad, cargo, nombre, anexo, telefono, correo } };
}

/** Tabla con el número de línea (desde 1, sobre el texto original) de cada fila. */
function tablaConLineas(texto) {
  const lineas = String(texto || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const con = lineas.map((l, i) => ({ l, linea: i + 1 })).filter((x) => x.l.trim());
  if (!con.length) return [];
  const cuenta = (c) => con[0].l.split(c).length;
  const sep = ["\t", ";", ","].sort((a, b) => cuenta(b) - cuenta(a))[0];
  const celdas = (l) => {
    const out = [];
    let actual = "", comillas = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (comillas) {
        if (c === '"' && l[i + 1] === '"') { actual += '"'; i++; }
        else if (c === '"') comillas = false;
        else actual += c;
      } else if (c === '"') comillas = true;
      else if (c === sep) { out.push(actual.trim()); actual = ""; }
      else actual += c;
    }
    out.push(actual.trim());
    return out;
  };
  return con.map((x) => ({ linea: x.linea, celdas: celdas(x.l) }));
}

/** CSV o texto pegado desde Excel (tabulaciones). Admite comillas y ; , o tab como separador. */
export const leerTabla = (texto) => tablaConLineas(texto).map((x) => x.celdas);

const sinTilde = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/** Columnas: unidad; cargo; nombre; anexo; telefono; correo. La primera línea puede ser el encabezado. */
export function analizarTexto(texto) {
  let tabla = tablaConLineas(texto);
  if (tabla.length && sinTilde(tabla[0].celdas[0]) === "unidad") tabla = tabla.slice(1);
  const filas = [], errores = [];
  for (const { linea, celdas: c } of tabla) {
    const v = validarFila({ unidad: c[0], cargo: c[1], nombre: c[2], anexo: c[3], telefono: c[4], correo: c[5] });
    if (v.error) errores.push({ linea, error: v.error });
    else filas.push(v.datos);
  }
  return { filas, errores };
}

export async function crear(datos, autor) {
  const lista = await listar();
  const fila = { id: nuevoId(), ...datos, actualizado: new Date().toISOString(), autor: autor.nombre };
  lista.push(fila);
  await guardarLista(lista);
  return { fila };
}

export async function actualizar(id, datos, autor) {
  const lista = await listar();
  const fila = lista.find((f) => f.id === id);
  if (!fila) return { error: "Fila no encontrada.", status: 404 };
  Object.assign(fila, datos, { actualizado: new Date().toISOString(), autor: autor.nombre });
  await guardarLista(lista);
  return { fila };
}

export async function eliminar(id) {
  const lista = await listar();
  if (!lista.some((f) => f.id === id)) return false;
  await guardarLista(lista.filter((f) => f.id !== id));
  return true;
}

/** Guarda filas ya validadas: "reemplazar" borra las anteriores, "agregar" las conserva. */
export async function importar(filas, modo, autor) {
  const ahora = new Date().toISOString();
  const nuevas = filas.map((d) => ({ id: nuevoId(), ...d, actualizado: ahora, autor: autor.nombre }));
  const lista = modo === "agregar" ? [...(await listar()), ...nuevas] : nuevas;
  await guardarLista(lista);
  return { guardadas: nuevas.length };
}
