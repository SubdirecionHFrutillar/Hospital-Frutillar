// Trámites y documentos institucionales (formularios vigentes), editables desde el portal.
// Almacén "documentos": clave "documentos" (lista) y archivos/<id>. Ver biblioteca.mjs.
import { crearBiblioteca } from "./biblioteca.mjs";
import DOCUMENTOS_BASE from "./documentos-base.mjs";

export const { etiqueta, archivos, TIPOS_ARCHIVO, MAX_ANTERIORES, AREAS, hoyChile, listar, validar, crear, actualizar, eliminar, archivoRegistrado } =
  crearBiblioteca({ almacen: "documentos", base: DOCUMENTOS_BASE, etiqueta: "documento" });
