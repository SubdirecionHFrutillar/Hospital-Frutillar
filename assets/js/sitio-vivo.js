// Noticias y avisos "en vivo": se publican desde el Portal Funcionarios y se ven al instante,
// sin regenerar el sitio. La página trae una copia del último build (sirve sin JavaScript y para
// buscadores); este script la reemplaza con lo vigente de /api/sitio-vivo (en caché del CDN).
// Las noticias antiguas en Markdown vienen en <script id="noticias-estaticas"> y se mezclan con las del portal.
(function () {
  var avisos = document.querySelector("[data-avisos]");
  var portada = document.querySelector("[data-noticias-portada]");
  var lista = document.querySelector("[data-noticias-lista]");
  var campos = document.querySelectorAll("[data-c], [data-c-foto]");
  var rotativo = document.querySelector("[data-rotativo]");
  // El banner de campañas (site.js) espera este evento para saber qué láminas se encendieron o apagaron
  // desde el portal; detail = respuesta de /api/sitio-vivo, o null si no llegó.
  function avisarRotativo(d) { if (rotativo) document.dispatchEvent(new CustomEvent("sitio-vivo", { detail: d })); }
  if (!avisos && !portada && !lista && !campos.length && !rotativo) return;

  var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var TZ = { timeZone: "America/Santiago" };
  var hoy = new Date().toLocaleDateString("en-CA", TZ);

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // AAAA-MM-DD (Markdown) se toma tal cual; una fecha con hora se pasa a la hora de Chile.
  function diaISO(f) {
    var s = String(f || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var d = new Date(s);
    return isNaN(d) ? "" : d.toLocaleDateString("en-CA", TZ);
  }
  function fechaES(f) {
    var p = diaISO(f).split("-").map(Number);
    return p.length === 3 ? p[2] + " de " + MESES[p[1] - 1] + " de " + p[0] : "";
  }
  function cdn(url, ancho) {
    return url && url.charAt(0) === "/" ? "/.netlify/images?url=" + encodeURIComponent(url) + "&w=" + ancho + "&q=75" : url;
  }
  function imagen(n, ancho, clases, extra) {
    return '<img src="' + esc(cdn(n.imagen, ancho)) + '" onerror="this.onerror=null;this.src=\'' + esc(n.imagen) + '\'" alt="" ' + (extra || "") + ' class="' + clases + '">';
  }
  function fecha(n, clases) {
    return '<time datetime="' + esc(diaISO(n.fecha)) + '"' + (clases ? ' class="' + clases + '"' : "") + ">" + esc(fechaES(n.fecha)) + "</time>";
  }
  var SIN_FOTO = function (tam) {
    return '<div class="absolute inset-0 flex items-center justify-center" aria-hidden="true"><span class="material-symbols-outlined text-white/10 text-[' + tam + 'px] leading-none">article</span></div>';
  };

  // ---------- Avisos ----------
  function pintarAvisos(lista) {
    var vigentes = (lista || []).filter(function (a) { return a && a.texto && (!a.hasta || a.hasta >= hoy); });
    avisos.innerHTML = vigentes
      .map(function (a) {
        var imp = a.tipo === "importante";
        var enlace = a.url
          ? '<a href="' + esc(a.url) + '"' + (/^https?:/.test(a.url) ? ' target="_blank" rel="noopener"' : "") + ' class="font-bold underline underline-offset-2 whitespace-nowrap">Ver más</a>'
          : "";
        return (
          '<div class="aviso aviso--' + (imp ? "importante" : "info") + '"><div class="container mx-auto px-4 py-2.5 flex items-center gap-3 text-sm">' +
          '<span aria-hidden="true" class="material-symbols-outlined text-xl flex-shrink-0">' + (imp ? "campaign" : "info") + "</span>" +
          '<p class="flex-1 leading-snug"><strong class="font-bold">' + (imp ? "Importante" : "Aviso") + ":</strong> " + esc(a.texto) + "</p>" + enlace +
          "</div></div>"
        );
      })
      .join("");
    avisos.hidden = !vigentes.length;
  }

  // ---------- Contenido editado desde la intranet ("Contenido del sitio") ----------
  // El build ya trae lo editado hasta ese momento; aquí se aplican los cambios posteriores.
  // Si un campo vuelve a su texto original, el build dejó ese original en data-c-base.
  function valorDe(el, ruta, mapa) {
    if (Object.prototype.hasOwnProperty.call(mapa, ruta)) return mapa[ruta];
    return el.hasAttribute("data-c-base") ? el.getAttribute("data-c-base") : null;
  }
  // Markdown simple de los textos editados (sin HTML): párrafos, saltos de línea, listas "- " o "1. ",
  // **negrita**, *cursiva* y [enlaces](https://…). Todo se arma con nodos de texto.
  function enLinea(padre, texto) {
    var re = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+)/g;
    var i = 0, m;
    while ((m = re.exec(texto))) {
      if (m.index > i) padre.appendChild(document.createTextNode(texto.slice(i, m.index)));
      var n;
      if (m[1]) { n = document.createElement("strong"); n.textContent = m[1]; }
      else if (m[2]) { n = document.createElement("em"); n.textContent = m[2]; }
      else {
        var url = m[4] || m[5];
        if (/^(https?:|mailto:|tel:|\/|#)/i.test(url)) {
          n = document.createElement("a");
          n.href = url;
          n.textContent = m[3] || url;
          if (/^https?:/i.test(url)) { n.target = "_blank"; n.rel = "noopener"; }
        } else n = document.createTextNode(m[0]);
      }
      padre.appendChild(n);
      i = re.lastIndex;
    }
    if (i < texto.length) padre.appendChild(document.createTextNode(texto.slice(i)));
  }
  function markdown(texto) {
    var frag = document.createDocumentFragment();
    String(texto).split(/\n\s*\n/).forEach(function (bloque) {
      var lineas = bloque.split("\n").filter(function (l) { return l.trim(); });
      if (!lineas.length) return;
      var vineta = lineas.every(function (l) { return /^\s*[-*•]\s+/.test(l); });
      var numero = lineas.every(function (l) { return /^\s*\d+[.)]\s+/.test(l); });
      if (vineta || numero) {
        var lista = document.createElement(vineta ? "ul" : "ol");
        lineas.forEach(function (l) {
          var li = document.createElement("li");
          enLinea(li, l.replace(vineta ? /^\s*[-*•]\s+/ : /^\s*\d+[.)]\s+/, ""));
          lista.appendChild(li);
        });
        frag.appendChild(lista);
      } else {
        var p = document.createElement("p");
        lineas.forEach(function (l, k) {
          if (k) p.appendChild(document.createElement("br"));
          enLinea(p, l);
        });
        frag.appendChild(p);
      }
    });
    return frag;
  }

  function pintarContenido(mapa) {
    [].forEach.call(document.querySelectorAll("[data-c]"), function (el) {
      var v = valorDe(el, el.getAttribute("data-c"), mapa);
      if (v === null) return;
      if (el.hasAttribute("data-c-md")) {
        if (el.getAttribute("data-c-md") !== v) {
          el.replaceChildren(markdown(v));
          el.setAttribute("data-c-md", v);
        }
      } else if (el.textContent !== v) el.textContent = v;
      var caja = el.closest("[data-c-ocultar-vacio]");
      if (caja) caja.hidden = !v.trim();
    });
    // Un grupo se oculta si todos sus datos opcionales quedaron vacíos
    [].forEach.call(document.querySelectorAll("[data-c-grupo-vacio]"), function (g) {
      g.hidden = ![].some.call(g.querySelectorAll("[data-c-ocultar-vacio]"), function (x) { return !x.hidden; });
    });
    [].forEach.call(document.querySelectorAll("[data-c-foto]"), function (el) {
      var v = valorDe(el, el.getAttribute("data-c-foto"), mapa);
      if (v === null) return;
      var actual = el.querySelector("img");
      if (actual && actual.getAttribute("data-original") === v) return;
      var plantilla = el.querySelector("template");
      var ocultarSinFoto = el.hasAttribute("data-c-foto-ocultar");
      if (ocultarSinFoto) el.hidden = !v;
      if (!v && ocultarSinFoto) { el.replaceChildren(); return; }
      var nuevo;
      if (v) {
        nuevo = document.createElement("img");
        nuevo.src = cdn(v, Number(el.getAttribute("data-c-ancho")) || 400);
        nuevo.setAttribute("data-original", v);
        nuevo.onerror = function () { this.onerror = null; this.src = v; };
        nuevo.alt = el.getAttribute("data-c-alt") || "";
        nuevo.className = el.getAttribute("data-c-img") || "";
        if (!el.hasAttribute("data-c-ancho") || el.hasAttribute("data-c-lazy")) nuevo.loading = "lazy"; // la foto de portada se carga de inmediato
      } else if (plantilla) {
        nuevo = plantilla.content.cloneNode(true);
      }
      if (!nuevo) return;
      el.replaceChildren(nuevo);
      if (plantilla) el.appendChild(plantilla);
    });
  }

  // ---------- Noticias ----------
  function estaticas() {
    var s = document.getElementById("noticias-estaticas");
    try { return s ? JSON.parse(s.textContent) : []; } catch (e) { return []; }
  }
  function mezclar(delPortal) {
    var usadas = {};
    delPortal.forEach(function (n) { usadas[n.url] = true; });
    return delPortal
      .concat(estaticas().filter(function (n) { return !usadas[n.url]; }))
      .sort(function (a, b) { return diaYHora(b) - diaYHora(a); });
  }
  function diaYHora(n) {
    var s = String(n.fecha || "");
    return new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + "T12:00:00-03:00" : s).getTime() || 0;
  }

  function tarjeta(n) {
    return (
      '<article class="news-card bg-white rounded-custom shadow-sm overflow-hidden flex flex-col"><div class="bg-noticia relative h-36 overflow-hidden">' +
      (n.imagen ? imagen(n, 640, "w-full h-full object-cover", 'loading="lazy" decoding="async"') + '<div class="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent"></div>' : SIN_FOTO(80)) +
      '<span class="absolute top-2 left-2 px-2 py-0.5 bg-primary text-white text-[9px] font-bold uppercase tracking-wider rounded">' + esc(n.categoria) + "</span></div>" +
      '<div class="p-4 flex flex-col flex-1"><p class="text-xs text-gray-500 mb-1">' + fecha(n) + "</p>" +
      '<h3 class="font-bold text-gray-800 text-sm leading-snug mb-2 flex-1">' + esc(n.titulo) + "</h3>" +
      '<p class="text-xs text-gray-500 leading-relaxed mb-3 line-clamp-3">' + esc(n.resumen) + "</p>" +
      '<a href="' + esc(n.url) + '" class="inline-flex items-center gap-1.5 text-primary text-xs font-bold hover:underline mt-auto">Leer más<span class="sr-only">: ' + esc(n.titulo) +
      '</span><span aria-hidden="true" class="material-symbols-outlined text-sm">arrow_forward</span></a></div></article>'
    );
  }

  function principal(n) {
    // Sin foto no se dibuja un recuadro vacío: categoría y fecha van sobre el título
    var cab = n.imagen
      ? '<div class="bg-noticia relative h-52 md:h-60 overflow-hidden">' + imagen(n, 1000, "w-full h-full object-cover", 'decoding="async"') +
        '<div class="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent"></div>' +
        '<span class="absolute top-3 left-3 px-2.5 py-1 bg-primary text-white text-[10px] font-bold uppercase tracking-wider rounded shadow-md">' + esc(n.categoria) + "</span>" +
        '<div class="absolute bottom-3 left-4 text-white/85 text-xs">' + fecha(n) + "</div></div>"
      : "";
    var meta = n.imagen ? "" :
      '<div class="flex items-center gap-3 mb-2"><span class="px-2 py-0.5 bg-primary-bg text-primary text-[10px] font-bold uppercase tracking-wide rounded">' + esc(n.categoria) + "</span>" + fecha(n, "text-xs text-gray-500") + "</div>";
    return (
      '<article class="news-card bg-white rounded-custom shadow-md overflow-hidden' + (n.imagen ? "" : " border-l-4 border-primary") + '">' + cab +
      '<div class="p-5">' + meta + '<h3 class="text-xl md:text-2xl font-bold text-gray-900 leading-snug mb-2">' + esc(n.titulo) + "</h3>" +
      '<p class="text-sm text-gray-500 leading-relaxed mb-4">' + esc(n.resumen) + "</p>" +
      '<a href="' + esc(n.url) + '" class="inline-flex items-center gap-2 bg-primary hover:bg-primary-dark text-white text-sm font-bold px-4 py-2 rounded-custom transition-colors">Leer noticia <span aria-hidden="true" class="material-symbols-outlined text-base">arrow_forward</span></a></div></article>'
    );
  }

  function secundaria(n) {
    // Con foto, una miniatura; sin foto, solo texto (sin ícono de relleno)
    return (
      '<article class="news-card bg-white rounded-custom shadow-sm p-4 flex gap-4">' +
      (n.imagen ? '<div class="w-16 h-16 rounded-custom overflow-hidden flex-shrink-0 bg-gray-100">' + imagen(n, 160, "w-full h-full object-cover", 'loading="lazy" decoding="async"') + "</div>" : "") +
      '<div class="flex flex-col justify-center gap-1">' +
      '<span class="px-2 py-0.5 bg-primary-bg text-primary text-[10px] font-bold uppercase tracking-wide rounded w-fit">' + esc(n.categoria) + "</span>" +
      '<h3 class="font-bold text-gray-800 text-sm leading-snug">' + esc(n.titulo) + "</h3>" +
      '<div class="flex items-center gap-3">' + fecha(n, "text-xs text-gray-500") +
      '<a href="' + esc(n.url) + '" class="text-xs font-bold text-primary hover:underline">Leer más<span class="sr-only">: ' + esc(n.titulo) + "</span> →</a></div></div></article>"
    );
  }


  // Una noticia "destacada" va primero solo durante 30 días; después se ordena por fecha como las demás.
  var DESTACADA_MS = 30 * 86400000;
  function destacadaVigente(n) { return n.destacada === true && Date.now() - diaYHora(n) < DESTACADA_MS; }

  function pintarPortada(todas) {
    // Destacadas vigentes primero, luego por fecha; máximo 5 (igual que la colección noticiasPortada)
    var lista5 = todas
      .slice()
      .sort(function (a, b) { return destacadaVigente(b) - destacadaVigente(a) || diaYHora(b) - diaYHora(a); })
      .slice(0, 5);
    portada.innerHTML = lista5.length
      ? lista5.map(function (n, i) { return i === 0 ? principal(n) : secundaria(n); }).join("")
      : '<p class="text-gray-500 text-center py-10">No hay noticias publicadas aún.</p>';
  }

  function pintarLista(todas) {
    lista.innerHTML = todas.length
      ? '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">' + todas.map(tarjeta).join("") + "</div>"
      : '<p class="text-gray-500 text-center py-16">No hay noticias publicadas aún.</p>';
  }

  // Sin respuesta, se queda la copia del build (solo se ocultan los avisos vencidos).
  if (avisos) pintarAvisosVencidos();
  function pintarAvisosVencidos() {
    [].forEach.call(avisos.querySelectorAll(".aviso[data-hasta]"), function (a) {
      if (a.getAttribute("data-hasta") < hoy) a.remove();
    });
    avisos.hidden = !avisos.querySelector(".aviso");
  }

  fetch("/api/sitio-vivo", { headers: { accept: "application/json" } })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      avisarRotativo(d);
      if (avisos) pintarAvisos(d.avisos);
      if (campos.length) pintarContenido(d.contenido || {});
      if (portada || lista) {
        var todas = mezclar(d.noticias || []);
        if (portada) pintarPortada(todas);
        if (lista) pintarLista(todas);
      }
    })
    .catch(function () { avisarRotativo(null); });
})();
