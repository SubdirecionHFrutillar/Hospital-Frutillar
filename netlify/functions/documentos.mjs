// Trámites y documentos (intranet). Misma API que protocolos, con campo opcional "instrucciones".
//   GET /api/documentos → { areas, documentos, puedeEditar, hoy }; POST, PUT /:id, DELETE /:id
import * as D from "../lib/documentos.mjs";
import { manejadorBiblioteca } from "../lib/biblioteca-http.mjs";

export default manejadorBiblioteca(D, { nombre: "los documentos" });

export const config = { path: ["/api/documentos", "/api/documentos/:id"] };
