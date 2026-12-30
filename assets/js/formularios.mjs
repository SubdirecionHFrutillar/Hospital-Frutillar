// Formularios públicos (Netlify Forms): consultas y actualización de datos.
// Valida en el navegador (incluido el RUT), muestra secciones condicionales y envía sin recargar.
// Sin JavaScript, el formulario se envía igual y Netlify vuelve a la página con ?enviado=1.
import { normalizarRut, formatearRut } from "./rut.mjs";

// Un enlace a #id de un <details> (p. ej. /contacto.html#actualiza-tus-datos) lo abre.
const abrirDesdeEnlace = () => {
  const d = location.hash && document.querySelector(`details#${CSS.escape(location.hash.slice(1))}`);
  if (d) { d.open = true; d.scrollIntoView(); }
};
abrirDesdeEnlace();
addEventListener("hashchange", abrirDesdeEnlace);

// Qué falta o qué está mal en un campo, en palabras simples
const textoDe = (el) => {
  const v = el.validity;
  if (v.valueMissing) {
    if (el.type === "checkbox") return "Debe marcar esta casilla para enviar.";
    if (el.type === "radio" || el.tagName === "SELECT") return "Elija una opción.";
    return "Complete este campo.";
  }
  if (el.hasAttribute("data-rut")) return "El RUT no es válido. Ejemplo: 12.345.678-9.";
  if (el.type === "email") return "El correo no es válido. Ejemplo: correo@ejemplo.com.";
  if (el.type === "date") return "La fecha no es válida.";
  return "Revise este campo.";
};

// Mensaje de error junto al campo, asociado con aria-describedby. Sin texto, lo quita.
let numError = 0;
const errores = new WeakMap();
const mostrarError = (el, texto) => {
  let p = errores.get(el);
  if (!texto) {
    p?.remove();
    errores.delete(el);
    el.removeAttribute("aria-describedby");
    return;
  }
  if (!p) {
    p = document.createElement("p");
    p.id = `error-campo-${++numError}`;
    p.className = "text-sm font-semibold text-red-700 mt-1";
    const lugar = el.type === "radio" ? el.closest("label")?.parentElement : el.type === "checkbox" ? el.closest("label") || el.parentElement : el;
    (lugar || el).after(p);
    errores.set(el, p);
    el.setAttribute("aria-describedby", p.id);
  }
  p.textContent = texto;
};

for (const form of document.querySelectorAll("form[data-formulario]")) {
  const ok = form.querySelector("[data-ok]");
  const err = form.querySelector("[data-error]");
  const errTexto = form.querySelector("[data-error-texto]");
  const textoErrorBase = errTexto?.textContent;
  const boton = form.querySelector('button[type="submit"]');

  if (/[?&]enviado=1/.test(location.search) && form.action.includes(location.pathname)) ok?.classList.remove("hidden");

  // Secciones que aparecen según una respuesta: data-mostrar-si="campo=valor".
  // Sus campos se deshabilitan mientras están ocultas (no se validan ni se envían).
  const condicionales = [...form.querySelectorAll("[data-mostrar-si]")];
  const actualizar = () => {
    for (const s of condicionales) {
      const [campo, valor] = s.dataset.mostrarSi.split("=");
      const visible = new FormData(form).getAll(campo).includes(valor);
      s.hidden = !visible;
      s.querySelectorAll("input, select, textarea").forEach((el) => (el.disabled = !visible));
    }
  };
  form.addEventListener("change", actualizar);
  actualizar();

  // RUT: se da formato al salir del campo
  for (const el of form.querySelectorAll("[data-rut]")) {
    el.addEventListener("blur", () => {
      const n = normalizarRut(el.value);
      if (n) el.value = formatearRut(n);
    });
  }

  const marcar = (el, bien) => {
    el.classList.toggle("border-red-400", !bien);
    if (bien) el.removeAttribute("aria-invalid");
    else el.setAttribute("aria-invalid", "true");
    mostrarError(el, bien ? "" : textoDe(el));
  };

  // Al corregir un campo se borra su mensaje (en una lista de opciones, el de todo el grupo)
  const limpiar = (e) => {
    const grupo = e.target.type === "radio" ? form.querySelectorAll(`input[type="radio"][name="${CSS.escape(e.target.name)}"]`) : [e.target];
    for (const el of grupo) if (el.hasAttribute("aria-invalid")) marcar(el, true);
  };
  form.addEventListener("input", limpiar);
  form.addEventListener("change", limpiar);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    ok?.classList.add("hidden");
    err?.classList.add("hidden");

    let primero = null;
    let malos = 0;
    const grupos = new Set(); // de cada grupo de opciones se revisa una sola
    for (const el of form.querySelectorAll("input, select, textarea")) {
      if (el.disabled || el.type === "hidden" || el.name === "bot-field") continue;
      if (el.type === "radio") {
        if (grupos.has(el.name)) continue;
        grupos.add(el.name);
      }
      let bien = el.checkValidity();
      if (bien && el.hasAttribute("data-rut") && el.value.trim()) {
        const n = normalizarRut(el.value);
        bien = !!n;
        if (n) el.value = formatearRut(n);
      }
      marcar(el, bien);
      if (!bien) malos++;
      if (!bien && !primero) primero = el;
    }
    if (primero) {
      if (errTexto) errTexto.textContent = malos === 1 ? "Falta corregir 1 campo." : `Falta corregir ${malos} campos.`;
      err?.classList.remove("hidden");
      const plegado = primero.closest("details");
      if (plegado) plegado.open = true;
      primero.focus({ preventScroll: true });
      primero.scrollIntoView({ block: "center" });
      return;
    }

    boton.disabled = true;
    try {
      const r = await fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(new FormData(form)).toString(),
      });
      if (!r.ok) throw new Error(String(r.status));
      form.reset();
      actualizar();
      ok?.classList.remove("hidden");
      ok?.focus?.();
    } catch {
      if (errTexto) errTexto.textContent = textoErrorBase;
      err?.classList.remove("hidden");
    } finally {
      boton.disabled = false;
    }
  });
}
