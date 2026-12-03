// Directorio de anexos (intranet).
//   GET /api/directorio → { filas, puedeEditar }
//   POST, PUT /:id, DELETE /:id y POST /importar { texto, modo, confirmar } (editor, comunicaciones, administrador)
import { PUEDEN_PUBLICAR } from "../lib/usuarios.mjs";
import { manejador, sesionActual, leerJSON, json, error } from "../lib/http.mjs";
import * as D from "../lib/directorio.mjs";

const ID = /^[a-f0-9]{16}$/;

export default manejador(["GET", "POST", "PUT", "DELETE"], async (req, ctx) => {
  const u = await sesionActual(req);
  if (!u) return error("Sesión no válida.", 401);
  if (u.debeCambiarClave) return error("Debe cambiar su contraseña temporal antes de continuar.", 403);
  const puedeEditar = PUEDEN_PUBLICAR.includes(u.rol);
  const segmento = new URL(req.url).pathname.replace(/\/+$/, "").split("/")[3] || ctx?.params?.id;
  const importa = segmento === "importar";
  const id = importa ? undefined : segmento;

  if (req.method === "GET") {
    if (segmento) return error("Ruta no válida.", 404);
    return json({ filas: await D.listar(), puedeEditar }, 200, { "cache-control": "private, no-store" });
  }
  if (!puedeEditar) return error("Solo un editor o un administrador puede modificar el directorio.", 403);

  if (importa) {
    if (req.method !== "POST") return error("Método no permitido.", 405, { allow: "POST" });
    const c = await leerJSON(req);
    const texto = typeof c.texto === "string" ? c.texto : "";
    if (!texto.trim()) return error("Pegue o cargue la tabla del directorio.");
    if (texto.length > 500_000) return error("El texto es demasiado largo.", 413);
    const modo = c.modo === "agregar" ? "agregar" : c.modo === "reemplazar" ? "reemplazar" : null;
    if (!modo) return error("Elija si desea reemplazar o agregar.");
    const { filas, errores } = D.analizarTexto(texto);
    if (c.confirmar !== true) return json({ filas, errores });
    if (!filas.length) return error("No hay filas válidas para guardar.");
    const { guardadas } = await D.importar(filas, modo, u);
    return json({ guardadas, errores });
  }

  if (id && !ID.test(id)) return error("Fila no encontrada.", 404);
  if (req.method === "DELETE") {
    if (!id) return error("Ruta no válida.", 404);
    return (await D.eliminar(id)) ? json({ ok: true }) : error("Fila no encontrada.", 404);
  }
  if (req.method === "POST" && id) return error("Ruta no válida.", 404);
  if (req.method === "PUT" && !id) return error("Ruta no válida.", 404);
  const v = D.validarFila(await leerJSON(req));
  if (v.error) return error(v.error);
  if (req.method === "POST") return json(await D.crear(v.datos, u), 201);
  const r = await D.actualizar(id, v.datos, u);
  return r.error ? error(r.error, r.status || 400) : json(r);
});

export const config = { path: ["/api/directorio", "/api/directorio/importar", "/api/directorio/:id"] };
