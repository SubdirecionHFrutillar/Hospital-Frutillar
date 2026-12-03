// Archivos de los protocolos (PDF o Word), solo con sesión. Lógica en lib/biblioteca-http.mjs.
//   POST /api/protocolos-archivos · GET /api/protocolos-archivos/:id
import * as P from "../lib/protocolos.mjs";
import { manejadorArchivosBiblioteca } from "../lib/biblioteca-http.mjs";

export default manejadorArchivosBiblioteca(P, { nombre: "los protocolos" });

export const config = { path: ["/api/protocolos-archivos", "/api/protocolos-archivos/:id"] };
