// Archivos de Trámites y documentos (PDF o Word), solo con sesión.
//   POST /api/documentos-archivos · GET /api/documentos-archivos/:id
import * as D from "../lib/documentos.mjs";
import { manejadorArchivosBiblioteca } from "../lib/biblioteca-http.mjs";

export default manejadorArchivosBiblioteca(D, { nombre: "los documentos" });

export const config = { path: ["/api/documentos-archivos", "/api/documentos-archivos/:id"] };
