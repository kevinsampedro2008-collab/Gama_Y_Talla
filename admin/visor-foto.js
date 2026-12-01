/* Panel privado de Gama & Talla · etapa 24: visor de una foto (ampliar, acercar y mover).
 * Expone window.GamaTallaVisorFoto = { abrir(opciones), cerrar(opciones), abierto(), ajustes }.
 *
 * Qué hace y qué no
 *  - Solo muestra. No elige, no escribe, no aplica, no recuerda ni guarda nada: quien lo abre decide qué foto enseñar.
 *  - Un único <dialog> para todo el panel, creado la primera vez que se usa y reutilizado después (no uno por foto).
 *    Es modal sobre el importador: mientras está abierto, el teclado, la rueda y los gestos actúan sobre él. Al cerrarlo,
 *    el importador sigue abierto y el fondo de la página sigue bloqueado (este visor no toca el bloqueo del fondo).
 *  - Muestra la foto completa al abrir (sin recortes ni deformaciones) y no la amplía por encima de su tamaño real.
 *    Se acerca y se aleja con los botones, el teclado (+, −, 0), la rueda, doble clic o doble toque y pellizco; se mueve
 *    arrastrando o con las flechas. No aplica filtros ni cambia colores. No toca el zoom general del navegador (ni la
 *    etiqueta viewport): Ctrl/⌘ con + o − y Ctrl con la rueda siguen siendo del navegador.
 *  - La foto grande se carga al pedirla. Si llega tarde la de una apertura anterior, se descarta: nunca sustituye a la que
 *    se está viendo. Solo se liberan los recursos que crea el visor (su propia URL blob:); las URL de las miniaturas y las
 *    fotos del borrador no se tocan.
 *  - Si la foto no se puede cargar, lo dice dentro del visor; cerrarlo no afecta a nada más.
 *
 * abrir({ blob, url, titulo, detalle, alt, volver }):
 *   blob   — los bytes de la foto (se prefieren: mejor resolución y no dependen de la URL de la miniatura);
 *   url    — dirección de la misma foto si no hay bytes;
 *   volver — función que devuelve el elemento al que vuelve el foco al cerrar (se busca en ese momento, por si se repintó).
 */
(() => {
  "use strict";

  // Carga de una imagen (las pruebas pueden sustituirla para simular una respuesta tardía o un fallo).
  function cargarImagen(url) {
    return new Promise((resolver, rechazar) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolver(img);
      img.onerror = () => rechazar(new Error("No se pudo cargar la foto."));
      img.src = url;
    });
  }
  const ajustes = { cargar: cargarImagen };

  const PASO = 1.5;           // un toque de «Acercar» o «Alejar»
  const DOBLE = 2.5;          // doble clic o doble toque
  const TEXTO = {
    cargando: "Cargando la foto…",
    error: "No pudimos abrir esta foto. Cierra el visor y vuelve a intentarlo: nada del asistente cambió.",
    sinFoto: "Esta foto no está disponible."
  };

  let d = null;               // elementos del visor (se crean una vez)
  let turno = 0;              // cada apertura tiene su turno: una carga de otro turno se descarta
  let vista = null;           // { lista, nw, nh, base, k, x, y, max }
  let propia = "";            // URL blob: creada por el visor (la única que libera)
  let volver = null;
  let devolverFoco = true;

  const limitarA = (v, min, max) => Math.min(max, Math.max(min, v));

  function nodo(etiqueta, clase, texto) {
    const n = document.createElement(etiqueta);
    if (clase) n.className = clase;
    if (texto !== undefined) n.textContent = texto;
    return n;
  }
  function botonVisor(accion, texto, etiqueta, clase) {
    const b = nodo("button", `visor-foto-boton ${clase || ""}`.trim(), texto);
    b.type = "button";
    b.dataset.visor = accion;
    if (etiqueta) b.setAttribute("aria-label", etiqueta);
    return b;
  }

  function construir() {
    if (d) return d;
    const dialogo = nodo("dialog", "visor-foto");
    dialogo.id = "visor-foto";
    dialogo.setAttribute("aria-labelledby", "visor-foto-titulo");
    dialogo.setAttribute("aria-describedby", "visor-foto-ayuda");

    const barra = nodo("div", "visor-foto-barra");
    const textos = nodo("div", "visor-foto-textos");
    const titulo = nodo("h2", "visor-foto-titulo");
    titulo.id = "visor-foto-titulo";
    const detalle = nodo("p", "visor-foto-detalle");
    textos.append(titulo, detalle);
    const cerrarB = botonVisor("cerrar", "Cerrar", "Cerrar la foto", "visor-foto-cerrar");
    barra.append(textos, cerrarB);

    const escenario = nodo("div", "visor-foto-escenario");
    escenario.tabIndex = 0;
    escenario.setAttribute("role", "group");
    escenario.setAttribute("aria-label", "Foto ampliada");
    const img = nodo("img", "visor-foto-imagen");
    img.alt = "";
    const estado = nodo("p", "visor-foto-estado");
    estado.setAttribute("role", "status");
    escenario.append(img, estado);

    const controles = nodo("div", "visor-foto-controles");
    controles.setAttribute("role", "group");
    controles.setAttribute("aria-label", "Zoom de la foto");
    const alejar = botonVisor("alejar", "−", "Alejar", "visor-foto-zoom");
    const nivel = nodo("output", "visor-foto-nivel", "100 %");
    nivel.setAttribute("aria-label", "Nivel de zoom");
    const acercar = botonVisor("acercar", "+", "Acercar", "visor-foto-zoom");
    const ajustar = botonVisor("ajustar", "Ajustar imagen", "", "visor-foto-ajustar");
    controles.append(alejar, nivel, acercar, ajustar);

    const ayuda = nodo("p", "solo-lectores", "Pellizca, haz doble toque o usa + y − para acercar o alejar; arrastra o usa las flechas para mover la foto; 0 la ajusta y Escape cierra el visor.");
    ayuda.id = "visor-foto-ayuda";

    dialogo.append(barra, escenario, controles, ayuda);
    document.body.append(dialogo);
    d = { dialogo, titulo, detalle, cerrarB, escenario, img, estado, alejar, nivel, acercar, ajustar };

    dialogo.addEventListener("click", alPulsar);
    dialogo.addEventListener("keydown", alTeclear);
    dialogo.addEventListener("close", alCerrar);
    // Safari: el pellizco de la página no debe empezar sobre el visor (el del visor se hace con eventos de puntero).
    dialogo.addEventListener("gesturestart", (e) => e.preventDefault());
    escenario.addEventListener("wheel", alRueda, { passive: false });
    escenario.addEventListener("pointerdown", alBajar);
    escenario.addEventListener("pointermove", alMover);
    for (const tipo of ["pointerup", "pointercancel", "lostpointercapture"]) escenario.addEventListener(tipo, alSoltar);
    escenario.addEventListener("dblclick", alDobleClic);
    // Girar el celular o cambiar el tamaño de la ventana: se recalcula el ajuste y se conserva lo que se miraba.
    if ("ResizeObserver" in window) new ResizeObserver(() => { if (dialogo.open) reajustar(); }).observe(escenario);
    else window.addEventListener("resize", () => { if (dialogo.open) reajustar(); });
    return d;
  }

  // ---------------------------------------------------------------- abrir, cargar y cerrar
  function soltarPropia() {
    if (propia) URL.revokeObjectURL(propia);
    propia = "";
  }
  function abrir({ blob = null, url = "", titulo = "", detalle = "", alt = "", volver: destino = null } = {}) {
    construir();
    const mio = ++turno;
    soltarPropia();
    vista = null;
    volver = typeof destino === "function" ? destino : null;
    devolverFoco = true;
    punteros.clear();
    gesto = null;
    d.titulo.textContent = titulo || "Foto";
    d.detalle.textContent = detalle;
    d.detalle.hidden = !detalle;
    vaciarImagen(alt);
    mostrarEstado("cargando");
    pintar();
    if (!d.dialogo.open) d.dialogo.showModal();
    d.cerrarB.focus({ preventScroll: true });

    let direccion = "";
    if (blob instanceof Blob) { propia = URL.createObjectURL(blob); direccion = propia; }
    else direccion = String(url || "");
    if (!direccion) { mostrarEstado("sinFoto"); return; }
    Promise.resolve()
      .then(() => ajustes.cargar(direccion))
      .then((imagen) => {
        if (mio !== turno || !d.dialogo.open) return; // tardía: otra foto o el visor ya cerrado
        if (!imagen?.naturalWidth || !imagen.naturalHeight) throw new Error("Foto vacía");
        imagen.className = "visor-foto-imagen";
        imagen.alt = alt || "Foto ampliada";
        imagen.draggable = false;
        d.img.replaceWith(imagen);
        d.img = imagen;
        vista = { lista: true, nw: imagen.naturalWidth, nh: imagen.naturalHeight, base: 1, k: 1, x: 0, y: 0, max: 4 };
        mostrarEstado("");
        reajustar({ ajustar: true });
      })
      .catch(() => { if (mio === turno && d.dialogo.open) mostrarEstado("error"); });
  }
  function vaciarImagen(alt) {
    const vacia = nodo("img", "visor-foto-imagen");
    vacia.alt = alt || "";
    vacia.hidden = true;
    d.img.replaceWith(vacia);
    d.img = vacia;
  }
  function mostrarEstado(clave) {
    d.estado.textContent = clave ? TEXTO[clave] : "";
    d.estado.hidden = !clave;
    d.dialogo.classList.toggle("es-error", clave === "error" || clave === "sinFoto");
    d.img.hidden = Boolean(clave);
  }
  /* Cierra el visor. Desde el importador (cerrar o perder la sesión) se pide sin devolver el foco. */
  function cerrar({ devolverFoco: devolver = true } = {}) {
    if (!d?.dialogo.open) return;
    devolverFoco = devolver;
    d.dialogo.close();
  }
  // Toda forma de cerrar (botón, Escape, fuera del recuadro, el importador) pasa por aquí.
  function alCerrar() {
    turno += 1;
    vista = null;
    punteros.clear();
    gesto = null;
    vaciarImagen("");
    soltarPropia();
    const destino = devolverFoco && volver ? volver() : null;
    volver = null;
    if (destino?.isConnected) destino.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- geometría
  function medidas() { return { W: d.escenario.clientWidth, H: d.escenario.clientHeight }; }
  // Recalcula el ajuste (foto completa, sin pasar de su tamaño real). Conserva el punto que estaba en el centro.
  function reajustar({ ajustar = false } = {}) {
    if (!vista?.lista) { pintar(); return; }
    const { W, H } = medidas();
    if (!W || !H) return;
    const anterior = { w: vista.nw * vista.base * vista.k, h: vista.nh * vista.base * vista.k };
    const cx = anterior.w ? (W / 2 - vista.x) / anterior.w : 0.5;
    const cy = anterior.h ? (H / 2 - vista.y) / anterior.h : 0.5;
    vista.base = Math.min(W / vista.nw, H / vista.nh, 1);
    vista.max = limitarA(4 / vista.base, 3, 12);
    if (ajustar) vista.k = 1;
    vista.k = limitarA(vista.k, 1, vista.max);
    const w = vista.nw * vista.base * vista.k, h = vista.nh * vista.base * vista.k;
    vista.x = ajustar ? (W - w) / 2 : W / 2 - cx * w;
    vista.y = ajustar ? (H - h) / 2 : H / 2 - cy * h;
    limitar();
    pintar();
  }
  // Una foto más pequeña que el escenario queda centrada; una más grande no deja huecos al moverla.
  function limitar() {
    const { W, H } = medidas();
    const w = vista.nw * vista.base * vista.k, h = vista.nh * vista.base * vista.k;
    vista.x = w <= W ? (W - w) / 2 : limitarA(vista.x, W - w, 0);
    vista.y = h <= H ? (H - h) / 2 : limitarA(vista.y, H - h, 0);
  }
  // Cambia el zoom manteniendo quieto el punto (px, py) del escenario.
  function zoomEn(k, px, py) {
    if (!vista?.lista) return;
    const nuevo = limitarA(k, 1, vista.max);
    const r = nuevo / vista.k;
    vista.x = px - (px - vista.x) * r;
    vista.y = py - (py - vista.y) * r;
    vista.k = nuevo;
    limitar();
    pintar();
  }
  const centro = () => { const { W, H } = medidas(); return [W / 2, H / 2]; };
  /* El tamaño se pone en width/height (no con scale): el navegador dibuja la foto a su resolución real en cada zoom,
     sin ampliar un mapa de bits ya reducido. */
  function pintar() {
    const lista = Boolean(vista?.lista);
    if (lista) {
      const w = vista.nw * vista.base * vista.k, h = vista.nh * vista.base * vista.k;
      d.img.style.width = `${w}px`;
      d.img.style.height = `${h}px`;
      d.img.style.transform = `translate(${vista.x}px, ${vista.y}px)`;
    }
    const k = lista ? vista.k : 1;
    d.nivel.textContent = `${Math.round(k * 100)} %`;
    d.escenario.classList.toggle("es-ampliada", lista && k > 1.001);
    d.escenario.classList.toggle("es-lista", lista);
    // aria-disabled (no disabled): el foco no se pierde cuando un botón llega a su límite.
    const marcar = (b, si) => b.setAttribute("aria-disabled", si ? "true" : "false");
    marcar(d.alejar, !lista || k <= 1.001);
    marcar(d.acercar, !lista || k >= vista.max - 0.001);
    marcar(d.ajustar, !lista || k <= 1.001);
  }

  // ---------------------------------------------------------------- eventos
  function alPulsar(e) {
    // Un clic en el fondo oscuro, fuera del recuadro (computador), cierra el visor.
    if (e.target === d.dialogo) {
      const r = d.dialogo.getBoundingClientRect();
      const fuera = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      if (fuera) cerrar();
      return;
    }
    const b = e.target.closest?.("[data-visor]");
    if (!b || b.getAttribute("aria-disabled") === "true") return;
    const accion = b.dataset.visor;
    if (accion === "cerrar") cerrar();
    else if (accion === "acercar") zoomEn((vista?.k || 1) * PASO, ...centro());
    else if (accion === "alejar") zoomEn((vista?.k || 1) / PASO, ...centro());
    else if (accion === "ajustar") reajustar({ ajustar: true });
  }
  function alTeclear(e) {
    // Los atajos del navegador (zoom general, etc.) no se tocan.
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const enBoton = e.target.closest?.("button");
    if (enBoton && (e.key === "Enter" || e.key === " ")) return;
    const paso = () => Math.max(40, Math.min(medidas().W, medidas().H) * 0.15);
    let hecho = true;
    switch (e.key) {
      case "+": case "=": zoomEn((vista?.k || 1) * PASO, ...centro()); break;
      case "-": case "_": zoomEn((vista?.k || 1) / PASO, ...centro()); break;
      case "0": reajustar({ ajustar: true }); break;
      case "ArrowLeft": mover(paso(), 0); break;
      case "ArrowRight": mover(-paso(), 0); break;
      case "ArrowUp": mover(0, paso()); break;
      case "ArrowDown": mover(0, -paso()); break;
      default: hecho = false;
    }
    if (hecho) e.preventDefault();
  }
  // Las flechas mueven la vista hacia ese lado de la foto.
  function mover(dx, dy) {
    if (!vista?.lista) return;
    vista.x += dx;
    vista.y += dy;
    limitar();
    pintar();
  }
  function alRueda(e) {
    if (e.ctrlKey || e.metaKey) return; // zoom general del navegador (o pellizco del panel táctil): del navegador
    e.preventDefault();
    if (!vista?.lista) return;
    const unidad = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? medidas().H : 1;
    const p = punto(e);
    zoomEn(vista.k * Math.exp(-e.deltaY * unidad * 0.0015), p.x, p.y);
  }

  // Arrastrar (con la foto ampliada), pellizcar y doble toque. Eventos de puntero: ratón, lápiz y dedos por igual.
  const punteros = new Map();
  let gesto = null;
  let toque = null;           // último toque corto (para el doble toque)
  let ultimoTipo = "mouse";
  function punto(e) {
    const r = d.escenario.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function iniciarGesto() {
    const ps = [...punteros.values()];
    if (!vista?.lista || !ps.length) { gesto = null; return; }
    if (ps.length >= 2) {
      const [a, b] = ps;
      gesto = { tipo: "pellizco", dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, k: vista.k, x: vista.x, y: vista.y };
    } else gesto = { tipo: "mover", px: ps[0].x, py: ps[0].y, x: vista.x, y: vista.y, recorrido: 0, varios: gesto?.tipo === "pellizco" };
  }
  function alBajar(e) {
    ultimoTipo = e.pointerType || "mouse";
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!vista?.lista) return;
    try { d.escenario.setPointerCapture(e.pointerId); } catch { /* sin captura: igual funciona dentro del escenario */ }
    punteros.set(e.pointerId, punto(e));
    iniciarGesto();
    if (e.pointerType !== "mouse") e.preventDefault();
  }
  function alMover(e) {
    if (!punteros.has(e.pointerId) || !gesto) return;
    punteros.set(e.pointerId, punto(e));
    const ps = [...punteros.values()];
    if (gesto.tipo === "pellizco" && ps.length >= 2) {
      const [a, b] = ps;
      const k = limitarA(gesto.k * (Math.hypot(a.x - b.x, a.y - b.y) / gesto.dist), 1, vista.max);
      const r = k / gesto.k;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      vista.x = mx - (gesto.mx - gesto.x) * r;
      vista.y = my - (gesto.my - gesto.y) * r;
      vista.k = k;
      limitar();
      pintar();
    } else if (gesto.tipo === "mover") {
      const p = ps[0];
      const dx = p.x - gesto.px, dy = p.y - gesto.py;
      gesto.recorrido = Math.max(gesto.recorrido, Math.hypot(dx, dy));
      if (vista.k > 1.001) { vista.x = gesto.x + dx; vista.y = gesto.y + dy; limitar(); pintar(); }
    }
  }
  function alSoltar(e) {
    if (!punteros.has(e.pointerId)) return;
    const p = punteros.get(e.pointerId);
    const corto = gesto?.tipo === "mover" && !gesto.varios && punteros.size === 1 && gesto.recorrido < 10;
    punteros.delete(e.pointerId);
    if (corto && e.type === "pointerup" && e.pointerType !== "mouse") {
      if (toque && e.timeStamp - toque.t < 320 && Math.hypot(p.x - toque.x, p.y - toque.y) < 30) { toque = null; alternarZoom(p); }
      else toque = { t: e.timeStamp, x: p.x, y: p.y };
    }
    iniciarGesto();
  }
  function alDobleClic(e) {
    if (ultimoTipo !== "mouse") return; // en pantallas táctiles lo resuelve el doble toque
    alternarZoom(punto(e));
  }
  function alternarZoom(p) {
    if (!vista?.lista) return;
    if (vista.k > 1.001) reajustar({ ajustar: true });
    else zoomEn(Math.min(DOBLE, vista.max), p.x, p.y);
  }

  window.GamaTallaVisorFoto = Object.freeze({ abrir, cerrar, abierto: () => Boolean(d?.dialogo.open), ajustes });
})();
