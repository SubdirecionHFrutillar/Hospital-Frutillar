(function () {
  // Años de servicio: se recalculan en el navegador (hora de Chile), así el número cambia el día del
  // aniversario aunque no se regenere el sitio.
  document.querySelectorAll("[data-anios-desde]").forEach(function (el) {
    var p = el.getAttribute("data-anios-desde").split("-").map(Number);
    var hoy;
    try { hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }).split("-").map(Number); }
    catch (e) { var d = new Date(); hoy = [d.getFullYear(), d.getMonth() + 1, d.getDate()]; }
    var anios = hoy[0] - p[0] - (hoy[1] < p[1] || (hoy[1] === p[1] && hoy[2] < p[2]) ? 1 : 0);
    if (anios > 0) el.textContent = String(anios);
  });

  // Un enlace a /faq.html#pregunta abre esa pregunta
  function abrirDetalle() {
    var id = decodeURIComponent(location.hash.slice(1));
    var d = id && document.getElementById(id);
    if (d && d.tagName === "DETAILS") { d.open = true; d.scrollIntoView({ block: "start" }); }
  }
  abrirDetalle();
  window.addEventListener("hashchange", abrirDetalle);

  // Menú móvil
  var boton = document.getElementById("menu-toggle");
  var menu = document.getElementById("mobile-menu");
  var icono = document.getElementById("menu-icon");
  if (boton && menu) {
    boton.addEventListener("click", function () {
      var abierto = menu.classList.toggle("hidden") === false;
      boton.setAttribute("aria-expanded", String(abierto));
      icono.textContent = abierto ? "close" : "menu";
    });
  }

  // Escape cierra el menú: en celular vuelve al botón; en computador, al enlace del que cuelga el submenú
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (boton && menu && !menu.classList.contains("hidden") && boton.offsetParent) {
      boton.click();
      boton.focus();
      return;
    }
    document.querySelectorAll("[data-submenu]").forEach(function (li) {
      if (!li.matches(":hover, :focus-within")) return;
      if (li.contains(document.activeElement)) li.querySelector("a").focus();
      li.classList.add("submenu-cerrado");
    });
  });
  document.querySelectorAll("[data-submenu]").forEach(function (li) {
    // Al salir del ítem, el submenú vuelve a funcionar como siempre
    li.addEventListener("mouseleave", function () { if (!li.contains(document.activeElement)) li.classList.remove("submenu-cerrado"); });
    li.addEventListener("focusout", function (e) { if (!li.contains(e.relatedTarget)) li.classList.remove("submenu-cerrado"); });
    li.addEventListener("mouseenter", function () { li.classList.remove("submenu-cerrado"); });
  });

  // Submenús del menú móvil
  document.querySelectorAll(".mobile-submenu-btn").forEach(function (b) {
    b.addEventListener("click", function () {
      var sub = document.getElementById(b.getAttribute("aria-controls"));
      var abierto = sub.classList.toggle("hidden") === false;
      b.setAttribute("aria-expanded", String(abierto));
      b.querySelector(".expand-icon").textContent = abierto ? "keyboard_arrow_up" : "keyboard_arrow_down";
    });
  });

  // Campañas de la portada: "{año}" al año en curso y fuera las que no están vigentes hoy (assets/js/vigencia.js).
  // Va antes de "Ver más" para que el botón cuente solo las campañas que quedan.
  var V = window.Vigencia;
  var hoyCampanas = V ? V.hoyChile() : "";
  function campanaDe(el) {
    return {
      meses: (el.getAttribute("data-meses") || "").split(",").filter(Boolean).map(Number),
      hasta: el.getAttribute("data-hasta") || "",
      apagada: el.hasAttribute("data-apagada"),
    };
  }
  // manuales: láminas encendidas o apagadas desde el portal ({ id: { estado, hasta } }, de /api/sitio-vivo)
  function campanaVigente(el, manuales) {
    var manual = manuales && manuales[el.getAttribute("data-id")];
    return !V || V.estado(campanaDe(el), hoyCampanas, manual) === "vigente";
  }
  if (V) document.querySelectorAll("[data-con-anio]").forEach(function (el) { el.textContent = V.conAnio(el.getAttribute("data-con-anio"), hoyCampanas); });
  document.querySelectorAll("[data-campanas-minsal]").forEach(function (caja) {
    var VISIBLES = 3;
    var quedan = [].slice.call(caja.querySelectorAll(".campana")).filter(function (el) {
      if (campanaVigente(el)) return true;
      el.remove();
      return false;
    });
    var mas = caja.querySelector("#mas-campanas");
    var boton = caja.querySelector("[data-ver-mas]");
    if (mas) {
      // Las 3 primeras que quedan, siempre a la vista; el resto, en "Ver más"
      quedan.forEach(function (el, i) { if (i < VISIBLES) caja.insertBefore(el, mas); else mas.appendChild(el); });
      var extra = quedan.length - VISIBLES;
      if (extra <= 0) { mas.remove(); if (boton) boton.remove(); }
      else if (boton) boton.querySelector("[data-ver-mas-texto]").textContent = "Ver " + extra + (extra === 1 ? " campaña más" : " campañas más");
    }
    if (!quedan.length) caja.remove();
  });

  // "Ver más" (p. ej. las campañas del Minsal en celular): muestra u oculta el bloque indicado
  document.querySelectorAll("[data-ver-mas]").forEach(function (b) {
    var bloque = document.getElementById(b.getAttribute("data-ver-mas"));
    var texto = b.querySelector("[data-ver-mas-texto]");
    var original = texto ? texto.textContent : "";
    b.addEventListener("click", function () {
      var abrir = bloque.classList.contains("hidden");
      bloque.classList.toggle("hidden", !abrir);
      bloque.classList.toggle("flex", abrir);
      b.setAttribute("aria-expanded", String(abrir));
      b.querySelector(".material-symbols-outlined").textContent = abrir ? "keyboard_arrow_up" : "keyboard_arrow_down";
      if (texto) texto.textContent = abrir ? "Ver menos" : original;
    });
  });

  // Banner rotativo de campañas: deja las vigentes hoy, rota cada 8 s, pausa al pasar el mouse o al enfocar.
  // Espera lo encendido o apagado desde el portal (sitio-vivo.js avisa con el evento "sitio-vivo"); si no llega
  // en 3 s, sigue solo con el calendario. Mientras, se ve la primera lámina del HTML.
  var rotativos = document.querySelectorAll("[data-rotativo]");
  var rotativoListo = false;
  function arrancarRotativos(manuales) {
    if (rotativoListo) return;
    rotativoListo = true;
    rotativos.forEach(function (rot) { iniciarRotativo(rot, manuales || {}); });
  }
  if (rotativos.length) {
    document.addEventListener("sitio-vivo", function (e) { arrancarRotativos(e.detail && e.detail.campanas); });
    setTimeout(function () { arrancarRotativos(null); }, 3000);
  }
  function iniciarRotativo(rot, manuales) {
    var laminas = [].slice.call(rot.querySelectorAll(".lamina"));
    var puntos = [].slice.call(rot.querySelectorAll("[data-ir]"));
    laminas.forEach(function (l, i) {
      if (campanaVigente(l, manuales)) l.hidden = false;
      else { l.remove(); if (puntos[i]) puntos[i].remove(); l.fuera = true; }
    });
    laminas = laminas.filter(function (l) { return !l.fuera; });
    puntos = puntos.filter(function (p) { return p.isConnected; });
    if (!laminas.length) { rot.remove(); return; }
    var controles = rot.querySelector(".rotativo__controles");
    if (laminas.length < 2 && controles) controles.remove();
    var actual = 0, timer = null, pausado = false, sobre = false;
    var reducir = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var pausa = rot.querySelector("[data-pausa]");
    function mostrar(i) {
      actual = (i + laminas.length) % laminas.length;
      laminas.forEach(function (l, j) {
        var activa = j === actual;
        l.classList.toggle("activa", activa);
        if (activa) { l.removeAttribute("aria-hidden"); l.removeAttribute("inert"); }
        else { l.setAttribute("aria-hidden", "true"); l.setAttribute("inert", ""); }
      });
      puntos.forEach(function (p, j) { p.setAttribute("aria-current", String(j === actual)); });
      rot.style.setProperty("--rot-tinta", getComputedStyle(laminas[actual]).color);
    }
    function programar() {
      clearInterval(timer);
      if (!pausado && !sobre && !reducir && laminas.length > 1) timer = setInterval(function () { mostrar(actual + 1); }, 8000);
    }
    mostrar(0);
    if (laminas.length < 2) return;
    rot.querySelector("[data-anterior]").addEventListener("click", function () { mostrar(actual - 1); programar(); });
    rot.querySelector("[data-siguiente]").addEventListener("click", function () { mostrar(actual + 1); programar(); });
    puntos.forEach(function (p, j) { p.addEventListener("click", function () { mostrar(j); programar(); }); });
    pausa.addEventListener("click", function () {
      pausado = !pausado;
      pausa.setAttribute("aria-label", pausado ? "Reanudar rotación" : "Pausar rotación");
      pausa.querySelector("span").textContent = pausado ? "play_arrow" : "pause";
      programar();
    });
    if (reducir) { pausado = true; pausa.querySelector("span").textContent = "play_arrow"; pausa.setAttribute("aria-label", "Reanudar rotación"); }
    rot.addEventListener("mouseenter", function () { sobre = true; programar(); });
    rot.addEventListener("mouseleave", function () { sobre = false; programar(); });
    rot.addEventListener("focusin", function () { sobre = true; programar(); });
    rot.addEventListener("focusout", function () { sobre = false; programar(); });
    programar();
  }

  // Destacados de Servicios: rotan cada 8 s. Al elegir uno se detienen; con el mouse o el foco encima, esperan.
  document.querySelectorAll("[data-destacados]").forEach(function (caja) {
    var tabs = [].slice.call(caja.querySelectorAll('[role="tab"]'));
    var paneles = tabs.map(function (t) { return document.getElementById(t.getAttribute("aria-controls")); });
    var pausa = caja.querySelector("[data-pausa]");
    if (tabs.length < 2) return;
    var actual = 0, timer = null, sobre = false, foco = false;
    var pausado = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    function mostrar(i) {
      actual = (i + tabs.length) % tabs.length;
      tabs.forEach(function (t, j) {
        t.setAttribute("aria-selected", String(j === actual));
        t.tabIndex = j === actual ? 0 : -1;
        paneles[j].classList.toggle("activo", j === actual);
        paneles[j].toggleAttribute("inert", j !== actual);
      });
    }
    function programar() {
      clearInterval(timer);
      if (!pausado && !sobre && !foco) timer = setInterval(function () { mostrar(actual + 1); }, 8000);
    }
    function pausar(si) {
      pausado = si;
      pausa.setAttribute("aria-label", si ? "Reanudar rotación" : "Pausar rotación");
      pausa.querySelector("span").textContent = si ? "play_arrow" : "pause";
      programar();
    }
    tabs.forEach(function (t, j) {
      t.addEventListener("click", function () { mostrar(j); pausar(true); });
      t.addEventListener("keydown", function (e) {
        var ir = { ArrowRight: actual + 1, ArrowLeft: actual - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (ir === undefined) return;
        e.preventDefault();
        mostrar(ir);
        pausar(true);
        tabs[actual].focus();
      });
    });
    pausa.addEventListener("click", function () { pausar(!pausado); });
    caja.addEventListener("mouseenter", function () { sobre = true; programar(); });
    caja.addEventListener("mouseleave", function () { sobre = false; programar(); });
    caja.addEventListener("focusin", function () { foco = true; programar(); });
    caja.addEventListener("focusout", function (e) { if (!caja.contains(e.relatedTarget)) { foco = false; programar(); } });
    // Un enlace a /servicios.html#urgencia muestra ese destacado
    function desdeEnlace() {
      var i = paneles.findIndex(function (p) { return "#" + p.id === location.hash; });
      if (i >= 0) { mostrar(i); pausar(true); }
    }
    pausa.hidden = false;
    pausar(pausado);
    desdeEnlace();
    addEventListener("hashchange", desdeEnlace);
  });

  // Video de fondo de la portada: solo en pantallas anchas, sin ahorro de datos ni "reducir movimiento".
  // La foto queda debajo; el video aparece con un fundido cuando ya está reproduciéndose.
  var video = document.querySelector(".hero-video");
  if (video) {
    var conexion = navigator.connection || {};
    var apto = matchMedia("(min-width: 1024px)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches && !conexion.saveData;
    if (apto) {
      var boton = document.querySelector(".hero-pausa");
      var arrancar = function () {
        video.disablePictureInPicture = true; // sin botón de "imagen en imagen" del navegador
        video.src = video.getAttribute("data-src");
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
      };
      video.addEventListener("playing", function () {
        video.classList.remove("opacity-0");
        if (boton) boton.hidden = false;
      });
      var icono = function (nombre, etiqueta) {
        boton.querySelector("span").textContent = nombre;
        boton.setAttribute("aria-label", etiqueta);
      };
      // Se reproduce una vez y queda detenido en el letrero; el botón permite verlo de nuevo
      video.addEventListener("ended", function () { if (boton) icono("replay", "Ver de nuevo el video de fondo"); });
      if (boton) boton.addEventListener("click", function () {
        if (video.ended) { video.currentTime = 0; video.play(); icono("pause", "Pausar el video de fondo"); return; }
        var pausar = !video.paused;
        if (pausar) video.pause(); else video.play();
        icono(pausar ? "play_arrow" : "pause", pausar ? "Reproducir el video de fondo" : "Pausar el video de fondo");
      });
      // Después de la carga, para no competir con la foto y el resto de la página
      if (document.readyState === "complete") arrancar(); else addEventListener("load", arrancar);
    }
  }

  // Enlaces de invitación/recuperación de Netlify Identity (usuarios del CMS):
  // el widget solo se carga cuando la URL trae uno de esos tokens.
  if (/(invite|recovery|confirmation|email_change)_token=/.test(location.hash)) {
    var s = document.createElement("script");
    s.src = "https://identity.netlify.com/v1/netlify-identity-widget.js";
    s.onload = function () {
      window.netlifyIdentity.on("login", function () { location.href = "/admin/"; });
    };
    document.head.appendChild(s);
  }
})();
