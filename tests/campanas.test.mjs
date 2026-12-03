// Vigencia de las campañas de la portada (assets/js/vigencia.js) y datos reales de _data/campanas.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const V = require("../assets/js/vigencia.js");
const datos = require("../_data/campanas.json");

test("Campañas: estado según meses, fecha de término y apagada", () => {
  assert.equal(V.estado({ meses: [] }, "2026-07-01"), "vigente");
  assert.equal(V.estado({}, "2026-07-01"), "vigente");
  assert.equal(V.estado({ meses: [12, 1, 2] }, "2027-01-15"), "vigente");
  assert.equal(V.estado({ meses: [12, 1, 2] }, "2027-03-01"), "fuera");
  // "hasta" es el último día en que se muestra
  assert.equal(V.estado({ hasta: "2027-02-28" }, "2027-02-28"), "vigente");
  assert.equal(V.estado({ hasta: "2027-02-28" }, "2027-03-01"), "vencida");
  // Vencida gana a fuera de temporada, y apagada gana a todo
  assert.equal(V.estado({ meses: [5], hasta: "2026-01-01" }, "2026-07-01"), "vencida");
  assert.equal(V.estado({ apagada: true, meses: [], hasta: "2099-01-01" }, "2026-07-01"), "apagada");
});

test("Campañas: por revisar = vencidas o que vencen en 30 días, la más urgente primero", () => {
  const lista = [
    { nombre: "lejos", hasta: "2027-06-30" },
    { nombre: "pronto", hasta: "2027-01-10" },
    { nombre: "vencida", hasta: "2026-12-01" },
    { nombre: "apagada", hasta: "2026-01-01", apagada: true },
    { nombre: "sin fecha" },
  ];
  // Cruza el cambio de año: 15 dic + 30 días = 14 ene
  const r = V.porRevisar(lista, "2026-12-15");
  assert.deepEqual(r.map((c) => c.nombre), ["vencida", "pronto"]);
  assert.deepEqual(r.map((c) => c.vencida), [true, false]);
  assert.deepEqual(V.porRevisar(lista, "2026-12-15", 0).map((c) => c.nombre), ["vencida"]);
});

test("Campañas: {año} se reemplaza por el año en curso", () => {
  assert.equal(V.conAnio("Campaña de Vacunación {año}", "2027-03-01"), "Campaña de Vacunación 2027");
  assert.equal(V.conAnio("Sin año", "2027-03-01"), "Sin año");
  assert.equal(V.conAnio(undefined, "2027-03-01"), "");
  assert.match(V.hoyChile(), /^\d{4}-\d{2}-\d{2}$/);
});

test("Campañas: los datos reales tienen meses y fechas válidas, y ningún año escrito a mano en los títulos", () => {
  const todas = [...datos.rotativo.map((l) => ({ ...l, nombre: l.titulo })), ...datos.campanas.map((c) => ({ ...c, nombre: c.titular }))];
  for (const c of todas) {
    for (const m of c.meses || []) assert.ok(Number.isInteger(m) && m >= 1 && m <= 12, `${c.nombre}: mes ${m}`);
    if (c.hasta) assert.match(c.hasta, /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, c.nombre);
    // El año va como {año}; uno escrito a mano queda viejo el 1 de enero
    assert.doesNotMatch(c.nombre, /\b20\d\d\b/, c.nombre);
  }
  const ids = datos.rotativo.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  // Las alertas que se encienden a mano (marea roja) parten apagadas
  assert.equal(datos.rotativo.find((l) => l.id === "marea-roja").apagada, true);
});

test("Campañas: lo encendido o apagado desde el portal manda sobre el calendario", () => {
  const marea = { meses: [3, 4], apagada: true };
  assert.equal(V.estado(marea, "2026-12-10"), "apagada");
  assert.equal(V.estado(marea, "2026-12-10", { estado: "encendida", hasta: "" }), "vigente", "encendida aunque esté apagada por defecto y fuera de temporada");
  assert.equal(V.estado(marea, "2026-12-10", { estado: "encendida", hasta: "2026-12-10" }), "vigente", "hasta es inclusivo");
  assert.equal(V.estado(marea, "2026-12-11", { estado: "encendida", hasta: "2026-12-10" }), "apagada", "vencida la fecha, vuelve a su calendario");
  assert.equal(V.estado({ meses: [] }, "2026-12-10", { estado: "apagada" }), "apagada");
  assert.equal(V.estado({ meses: [12] }, "2026-12-10", null), "vigente");
});
