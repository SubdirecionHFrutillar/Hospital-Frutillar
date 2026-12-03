// Protocolos clínicos (intranet). Lógica en lib/biblioteca-http.mjs.
//   GET /api/protocolos → { areas, documentos, puedeEditar, hoy }; POST, PUT /:id, DELETE /:id (editor, comunicaciones, administrador)
import * as P from "../lib/protocolos.mjs";
import { manejadorBiblioteca } from "../lib/biblioteca-http.mjs";

export default manejadorBiblioteca(P, { nombre: "los protocolos" });

export const config = { path: ["/api/protocolos", "/api/protocolos/:id"] };
