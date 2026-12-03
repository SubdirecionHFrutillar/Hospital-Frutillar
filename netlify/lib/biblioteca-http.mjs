// Manejadores HTTP de una biblioteca (ver biblioteca.mjs). Los usan las funciones de Netlify.
import { PUEDEN_PUBLICAR } from "./usuarios.mjs";
import { manejador, sesionActual, leerJSON, json, error } from "./http.mjs";
import { respuestaArchivo, recibirArchivo } from "./archivos.mjs";

const ID = /^[a-z0-9-]{1,80}$/;

/** GET/POST/PUT/DELETE de la lista. nombre: texto de los mensajes ("los protocolos", "los documentos"). */
export function manejadorBiblioteca(B, { nombre }) {
  const etiquetaCap = B.etiqueta[0].toUpperCase() + B.etiqueta.slice(1);
  return manejador(["GET", "POST", "PUT", "DELETE"], async (req, ctx) => {
    const u = await sesionActual(req);
    if (!u) return error("Sesión no válida.", 401);
    if (u.debeCambiarClave) return error("Debe cambiar su contraseña temporal antes de continuar.", 403);
    const id = ctx?.params?.id;
    if (id && !ID.test(id)) return error(`${etiquetaCap} no encontrado.`, 404);
    const puedeEditar = PUEDEN_PUBLICAR.includes(u.rol);

    if (req.method === "GET") {
      if (id) return error("Ruta no válida.", 404);
      return json({ areas: B.AREAS, documentos: await B.listar(), puedeEditar, hoy: B.hoyChile() }, 200, { "cache-control": "private, no-store" });
    }
    if (!puedeEditar) return error(`Solo un editor o un administrador puede modificar ${nombre}.`, 403);

    if (req.method === "DELETE") {
      if (!id) return error("Ruta no válida.", 404);
      return (await B.eliminar(id)) ? json({ ok: true }) : error(`${etiquetaCap} no encontrado.`, 404);
    }
    const v = B.validar(await leerJSON(req));
    if (v.error) return error(v.error);
    if (req.method === "POST") {
      if (id) return error("Ruta no válida.", 404);
      const r = await B.crear(v.datos, u);
      return r.error ? error(r.error) : json(r, 201);
    }
    if (!id) return error("Ruta no válida.", 404);
    const r = await B.actualizar(id, v.datos, u);
    return r.error ? error(r.error, r.status || 400) : json(r);
  });
}

/** Archivos de la biblioteca (PDF o Word), solo con sesión. */
/** nombre: igual que en manejadorBiblioteca ("los protocolos"); de ahí sale el plural del mensaje de permisos. */
export function manejadorArchivosBiblioteca(B, { nombre }) {
  const plural = nombre.replace(/^(los|las)\s+/, "");
  return manejador(["GET", "POST"], async (req, ctx) => {
    const u = await sesionActual(req);
    if (!u) return error("Sesión no válida.", 401);
    if (u.debeCambiarClave) return error("Debe cambiar su contraseña temporal antes de continuar.", 403);
    const id = ctx?.params?.id;

    if (req.method === "GET") {
      // Solo archivos que pertenecen a un documento de la biblioteca (vigente o versión anterior)
      if (!id || !(await B.archivoRegistrado(id))) return error("Archivo no encontrado.", 404);
      const r = await B.archivos.leer(id);
      if (!r) return error("Archivo no encontrado.", 404);
      return respuestaArchivo(r, { "cache-control": "private, max-age=31536000, immutable" });
    }

    if (id) return error("Ruta no válida.", 404);
    if (!PUEDEN_PUBLICAR.includes(u.rol)) return error(`No tiene permisos para subir ${plural}.`, 403);
    const tipo = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!B.TIPOS_ARCHIVO[tipo]) return error(`El ${B.etiqueta} debe ser PDF o Word.`, 415);
    const r = await recibirArchivo(req, B.archivos, u.rut);
    return json(r.cuerpo, r.status);
  });
}
