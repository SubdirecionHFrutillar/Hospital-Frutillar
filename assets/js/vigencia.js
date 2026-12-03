// Vigencia de las campañas de la portada (banner rotativo y campañas del Minsal).
// Lo usan el build (.eleventy.js), la portada (site.js) y el Portal Funcionarios (aviso de campañas por revisar),
// así la regla es una sola. En el navegador queda como window.Vigencia; en Node, con require().
//
// Cada campaña puede tener:
//   meses   [1–12]        meses en que se muestra (vacío = todo el año)
//   hasta   "AAAA-MM-DD"  último día en que se muestra; después se apaga sola y el portal avisa
//   apagada true          no se muestra nunca (p. ej. una alerta que se enciende a mano)
// y en sus textos "{año}" se reemplaza por el año en curso.
// Las láminas del banner además se pueden encender o apagar a mano desde el portal (netlify/lib/campanas.mjs):
// ese estado manual, { estado: "encendida" | "apagada", hasta }, manda sobre el calendario.
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.Vigencia = fabrica();
})(this, function () {
  /** Fecha de hoy en Chile, "AAAA-MM-DD". */
  function hoyChile(d) {
    return (d || new Date()).toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
  }

  /** "vigente" | "fuera" (no es su temporada) | "vencida" (pasó su fecha) | "apagada".
   *  `manual` (opcional): lo fijado en el portal. "encendida" se muestra aunque no sea su temporada,
   *  hasta su propia fecha si tiene; "apagada" no se muestra. */
  function estado(c, hoy, manual) {
    hoy = hoy || hoyChile();
    if (manual && manual.estado === "apagada") return "apagada";
    if (c && manual && manual.estado === "encendida" && (!manual.hasta || hoy <= manual.hasta)) return "vigente";
    if (!c || c.apagada) return "apagada";
    if (c.hasta && hoy > c.hasta) return "vencida";
    var mes = Number(hoy.slice(5, 7));
    var meses = c.meses || [];
    if (meses.length && meses.indexOf(mes) < 0) return "fuera";
    return "vigente";
  }

  /** Campañas que vencieron o vencen dentro de `dias` días, de la más urgente a la menos. */
  function porRevisar(lista, hoy, dias) {
    hoy = hoy || hoyChile();
    var limite = new Date(hoy + "T12:00:00Z");
    limite.setUTCDate(limite.getUTCDate() + (dias == null ? 30 : dias));
    limite = limite.toISOString().slice(0, 10);
    return (lista || [])
      .filter(function (c) { return c && !c.apagada && c.hasta && c.hasta <= limite; })
      .map(function (c) { return { nombre: c.nombre, hasta: c.hasta, vencida: c.hasta < hoy }; })
      .sort(function (a, b) { return a.hasta < b.hasta ? -1 : a.hasta > b.hasta ? 1 : 0; });
  }

  /** Reemplaza "{año}" por el año de `hoy`. */
  function conAnio(texto, hoy) {
    return String(texto == null ? "" : texto).split("{año}").join((hoy || hoyChile()).slice(0, 4));
  }

  return { hoyChile: hoyChile, estado: estado, porRevisar: porRevisar, conAnio: conAnio };
});
