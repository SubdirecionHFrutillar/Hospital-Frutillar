// Protocolos clínicos de la intranet, editables en vivo desde el portal.
// Almacén "protocolos": clave "documentos" (lista) y archivos/<id>. Ver biblioteca.mjs.
import { crearBiblioteca } from "./biblioteca.mjs";
import BASE from "./protocolos-base.mjs";

export const { etiqueta, archivos, TIPOS_ARCHIVO, MAX_ANTERIORES, AREAS, hoyChile, listar, validar, crear, actualizar, eliminar, archivoRegistrado } =
  crearBiblioteca({ almacen: "protocolos", base: BASE, etiqueta: "protocolo" });
