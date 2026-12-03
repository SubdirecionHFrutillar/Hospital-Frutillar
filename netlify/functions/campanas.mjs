// Banner rotativo de la portada: encender o apagar láminas a mano (Comunicaciones o administrador).
//   GET /api/campanas      → { estados: { id: { estado, hasta, autor, editado } }, hoy }
//   PUT /api/campanas/:id  → { estado: "automatica" | "encendida" | "apagada", hasta? }
// Tras cada cambio se purga la caché del CDN: la portada lo muestra al instante, sin regenerar el sitio
// (el estado vigente sale por /api/sitio-vivo).
import * as C from "../lib/campanas.mjs";
import { PUEDEN_PUBLICAR_SITIO } from "../lib/usuarios.mjs";
import { manejador, sesionActual, leerJSON, json, error } from "../lib/http.mjs";
import { purgarSitioVivo } from "../lib/vivo.mjs";

export default manejador(["GET", "PUT"], async (req, ctx) => {
  const id = ctx?.params?.id;
  const u = await sesionActual(req);
  if (!u) return error("Sesión no válida.", 401);
  if (u.debeCambiarClave) return error("Debe cambiar su contraseña temporal antes de continuar.", 403);
  if (!PUEDEN_PUBLICAR_SITIO.includes(u.rol)) return error("Solo Comunicaciones o un administrador puede encender o apagar campañas.", 403);

  if (req.method === "GET") {
    if (id) return error("Ruta no válida.", 404);
    return json({ estados: await C.listar(), hoy: C.hoyChile() });
  }
  // PUT
  if (!id) return error("Falta la lámina.", 404);
  const v = C.validar(id, await leerJSON(req));
  if (v.error) return error(v.error);
  const estado = await C.fijar(id, v.datos, u);
  await purgarSitioVivo();
  return json({ estado });
});

export const config = { path: ["/api/campanas", "/api/campanas/:id"] };
