// Íconos de Material Symbols que usa el sitio, para servir una fuente propia con solo esos.
// La fuente completa pesa varios cientos de KB; con solo los íconos usados queda en una fracción.
// Se calcula en cada build: busca nombres entre comillas o como texto de una etiqueta en plantillas,
// datos y JavaScript, y se queda con los que existen en Material Symbols
// (scripts/material-symbols-nombres.txt, del paquete npm material-symbols 0.27).
// Un ícono nuevo en una plantilla queda incluido solo; si se usa un nombre que no existe, no se pide.
const fs = require("node:fs");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const CARPETAS = [".", "_includes", "_data", "funcionarios", "assets/js", "noticias"];
const EXT = /\.(njk|html|md|json|js|mjs)$/;

// Archivos sueltos con íconos fuera de esas carpetas (p. ej. las áreas de protocolos y documentos)
const SUELTOS = ["netlify/lib/protocolos-base.mjs", "netlify/lib/documentos-base.mjs"];

function archivos() {
  const out = SUELTOS.map((f) => path.join(RAIZ, f));
  for (const c of CARPETAS) {
    const dir = path.join(RAIZ, c);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const ruta = path.join(dir, f);
      if (/^package(-lock)?\.json$/.test(f)) continue; // ahí hay nombres de dependencias, no íconos
      if (EXT.test(f) && fs.statSync(ruta).isFile()) out.push(ruta);
    }
  }
  return out;
}

module.exports = function () {
  const validos = new Set(fs.readFileSync(path.join(RAIZ, "scripts/material-symbols-nombres.txt"), "utf8").split(/\r?\n/).filter(Boolean));
  const usados = new Set();
  const candidato = /["'`>]\s*([a-z0-9][a-z0-9_]{1,40})\s*["'`<]/g;
  for (const f of archivos()) {
    const texto = fs.readFileSync(f, "utf8");
    for (const m of texto.matchAll(candidato)) if (validos.has(m[1])) usados.add(m[1]);
  }
  // Google exige la lista en orden alfabético
  const lista = [...usados].sort();
  // Fuente propia (npm run iconos). Si falta algún ícono usado, local = false y base.njk vuelve a Google Fonts.
  const { iconos, version } = JSON.parse(fs.readFileSync(path.join(RAIZ, "assets/fonts/iconos.json"), "utf8"));
  const incluidos = new Set(iconos);
  const faltan = lista.filter((i) => !incluidos.has(i));
  if (faltan.length) console.warn(`[iconos] No están en la fuente propia: ${faltan.join(", ")}. Se usa Google Fonts; ejecute "npm run iconos".`);
  return { lista, parametro: lista.join(","), local: !faltan.length, fuente: `/assets/fonts/iconos.woff2?v=${version}` };
};
