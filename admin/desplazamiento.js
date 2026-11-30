/* Panel privado de Gama & Talla · etapa 24: desplazamiento rápido en las ventanas largas (importador y editor).
 *
 * Una barra compacta junto a la zona que REALMENTE se desplaza (#importador-cuerpo, #editor-cuerpo; nunca la página
 * de fondo): «Subir» y «Bajar» por tramos (casi una pantalla) y «Más», que despliega «Ir al inicio» e «Ir al final».
 * Solo aparece cuando el contenido es largo, y siempre en un espacio reservado para ella, fuera de lo que se lee: en
 * vertical, en un margen derecho que la zona deja libre (también en celular, donde además no le quita altura al
 * contenido). Nunca tapa etiquetas, campos, fotos ni mensajes, tampoco mientras se desplaza. Los botones no
 * toman el foco al pulsarlos con el dedo o el ratón (lo escrito, la selección y el foco se quedan donde estaban);
 * con el teclado se alcanzan con Tab y se activan con Intro o Espacio. En un extremo, los botones de ese lado quedan
 * marcados como no disponibles (aria-disabled) sin perder el foco. Con «reducir movimiento», el salto es inmediato.
 * Funciona aunque el navegador del celular oculte su barra de desplazamiento: mueve el contenedor directamente.
 * Expone window.GamaTallaDesplazamiento (crear y actualizar).
 */
(() => {
  "use strict";

  const TRAMO = 0.85;      // fracción de la altura visible por cada «Subir» o «Bajar»
  const MARGEN = 8;        // separación con el borde de la zona y con el pie
  const LARGO = 1.4;       // la barra aparece cuando el contenido mide más que esto × la altura visible
  const instancias = [];

  const reducido = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  function nodo(etiqueta, clase, texto) {
    const n = document.createElement(etiqueta);
    if (clase) n.className = clase;
    if (texto !== undefined) n.textContent = texto;
    return n;
  }
  function boton(texto, etiqueta, clase, accion) {
    const b = nodo("button", `desplazar-boton ${clase}`, texto);
    b.type = "button";
    b.dataset.desplazar = accion;
    b.setAttribute("aria-label", etiqueta);
    b.title = etiqueta;
    return b;
  }

  /* contenedor: el elemento que se desplaza. marco: su padre posicionado (el formulario del diálogo), donde vive la
     barra (fuera del contenido, que los módulos repintan). nombre: para el nombre accesible del grupo. */
  function crear(contenedor, marco, nombre) {
    if (!contenedor || !marco || contenedor.dataset.desplazamiento) return null;
    contenedor.dataset.desplazamiento = "1";
    const grupo = nodo("div", "desplazar");
    grupo.setAttribute("role", "group");
    grupo.setAttribute("aria-label", `Desplazamiento rápido ${nombre}`);
    grupo.hidden = true;
    const mas = nodo("div", "desplazar-mas");
    mas.id = `desplazar-mas-${instancias.length}`;
    mas.hidden = true;
    const inicio = boton("Ir al inicio", "Ir al inicio", "desplazar-inicio", "inicio");
    const final = boton("Ir al final", "Ir al final", "desplazar-final", "final");
    mas.append(inicio, final);
    const subir = boton("↑", "Subir", "desplazar-subir", "subir");
    const bajar = boton("↓", "Bajar", "desplazar-bajar", "bajar");
    const alternar = boton("⋯", "Más opciones de desplazamiento", "desplazar-alternar", "alternar");
    alternar.setAttribute("aria-expanded", "false");
    alternar.setAttribute("aria-controls", mas.id);
    grupo.append(mas, subir, bajar, alternar);
    marco.append(grupo);

    const yo = { contenedor, marco, grupo, mas, subir, bajar, alternar, inicio, final, pendiente: 0 };
    instancias.push(yo);

    // Pulsar con el dedo o el ratón no mueve el foco (el campo que se estaba editando lo conserva).
    grupo.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
    grupo.addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
    grupo.addEventListener("click", (e) => {
      const b = e.target.closest("[data-desplazar]");
      if (!b || b.getAttribute("aria-disabled") === "true") return;
      ejecutar(yo, b.dataset.desplazar);
    });
    grupo.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !yo.mas.hidden) { e.preventDefault(); e.stopPropagation(); mostrarMas(yo, false); yo.alternar.focus(); }
    });
    contenedor.addEventListener("scroll", () => programar(yo), { passive: true });
    if (window.ResizeObserver) new ResizeObserver(() => programar(yo)).observe(contenedor);
    window.addEventListener("resize", () => programar(yo));
    // El contenido cambia de alto sin que cambie el contenedor (vistas, fichas, fotos): se revisa con poca frecuencia
    // y solo con la ventana abierta (leer el alto no escribe nada).
    setInterval(() => { if (contenedor.getClientRects().length) programar(yo); }, 700);
    programar(yo);
    return yo;
  }

  function mostrarMas(yo, si) {
    yo.mas.hidden = !si;
    yo.alternar.setAttribute("aria-expanded", String(si));
  }

  function ejecutar(yo, accion) {
    const c = yo.contenedor;
    const comportamiento = reducido() ? "auto" : "smooth";
    if (accion === "alternar") { mostrarMas(yo, yo.mas.hidden); return; }
    if (accion === "subir") c.scrollBy({ top: -Math.round(c.clientHeight * TRAMO), behavior: comportamiento });
    else if (accion === "bajar") c.scrollBy({ top: Math.round(c.clientHeight * TRAMO), behavior: comportamiento });
    else if (accion === "inicio") c.scrollTo({ top: 0, behavior: comportamiento });
    else if (accion === "final") c.scrollTo({ top: c.scrollHeight, behavior: comportamiento });
    if (accion === "inicio" || accion === "final") mostrarMas(yo, false);
    programar(yo);
  }

  function programar(yo) {
    if (yo.pendiente) return;
    yo.pendiente = requestAnimationFrame(() => { yo.pendiente = 0; actualizar(yo); });
  }
  function marcar(b, disponible) {
    if (disponible) b.removeAttribute("aria-disabled"); else b.setAttribute("aria-disabled", "true");
  }
  function actualizar(yo) {
    const c = yo.contenedor;
    const visible = c.getClientRects().length > 0 && c.clientHeight > 0;
    const largo = visible && c.scrollHeight > c.clientHeight * LARGO;
    if (yo.grupo.hidden === largo) yo.grupo.hidden = !largo;
    // Con la barra a la vista, la zona le deja su sitio (un margen derecho, por CSS).
    c.classList.toggle("con-desplazamiento", largo);
    if (!largo) { mostrarMas(yo, false); return; }
    const arriba = c.scrollTop <= 1;
    const abajo = c.scrollTop + c.clientHeight >= c.scrollHeight - 1;
    marcar(yo.subir, !arriba);
    marcar(yo.inicio, !arriba);
    marcar(yo.bajar, !abajo);
    marcar(yo.final, !abajo);
    const marco = yo.marco.getBoundingClientRect();
    const zona = c.getBoundingClientRect();
    const barra = Math.max(0, c.offsetWidth - c.clientWidth); // la barra de desplazamiento del navegador, si se ve
    // En la esquina inferior derecha, dentro del margen derecho que la zona deja libre.
    yo.grupo.style.right = `${Math.round(marco.right - zona.right + barra + MARGEN)}px`;
    yo.grupo.style.bottom = `${Math.round(marco.bottom - zona.bottom + MARGEN)}px`;
  }

  function enlazarConocidos() {
    crear(document.getElementById("importador-cuerpo"), document.getElementById("importador-formulario"), "del importador");
    crear(document.getElementById("editor-cuerpo"), document.getElementById("editor-formulario"), "del editor");
  }

  window.GamaTallaDesplazamiento = Object.freeze({
    crear,
    actualizar: () => instancias.forEach(programar)
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", enlazarConocidos); else enlazarConocidos();
})();
