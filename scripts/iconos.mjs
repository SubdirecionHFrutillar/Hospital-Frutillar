// npm run iconos → descarga de Google Fonts la fuente de Material Symbols con solo los íconos que usa el sitio
// y la deja en assets/fonts/iconos.woff2, junto a la lista de los que incluye (iconos.json).
import fs from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const FUENTE = new URL("../assets/fonts/iconos.woff2", import.meta.url);
const LISTA = new URL("../assets/fonts/iconos.json", import.meta.url);
if (!fs.existsSync(LISTA)) fs.writeFileSync(LISTA, '{"version":"","iconos":[]}');

const { lista, parametro } = createRequire(import.meta.url)("../_data/iconos.js")();
const pedir = async (url) => {
  // Con un navegador moderno en el User-Agent, Google entrega woff2
  const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36" } });
  if (!r.ok) throw new Error(`${r.status} al pedir ${url.slice(0, 80)}…`);
  return r;
};
const css = await (await pedir(`https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,1,0&icon_names=${parametro}`)).text();
const url = css.match(/url\((https:[^)]+)\) format\('woff2'\)/)?.[1];
if (!url) throw new Error("Google Fonts no devolvió una fuente woff2.");
const datos = Buffer.from(await (await pedir(url)).arrayBuffer());
if (datos.subarray(0, 4).toString() !== "wOF2") throw new Error("El archivo descargado no es woff2.");
fs.writeFileSync(FUENTE, datos);
fs.writeFileSync(LISTA, JSON.stringify({ version: createHash("sha256").update(datos).digest("hex").slice(0, 8), iconos: lista }, null, 1) + "\n");
console.log(`${lista.length} íconos, ${(datos.length / 1024).toFixed(1)} KB`);
