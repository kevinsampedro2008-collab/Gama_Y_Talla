/* Panel privado de Gama & Talla · etapa 24: duración de la publicación de una zapatilla.
 *
 * Lo comparten el tablero, el editor y el importador. La regla vive en el servidor (migración
 * 20261126010000_plazo_publicacion): una zapatilla se ve en la tienda si está publicada y su fecha límite
 * (publicado_hasta) es nula o posterior a la hora del servidor. Aquí solo se valida lo que se escribe, se presenta
 * el estado en hora de Colombia y se mide el desfase con la hora del servidor (fn_hora_servidor) para no depender
 * del reloj de este dispositivo. Expone window.GamaTallaPlazo.
 *
 * Valor de una elección: { modo: "sin" | "dias" | "conservar", dias: "texto escrito" }.
 */
(() => {
  "use strict";

  const MAX_DIAS = 365;
  const DIA_MS = 24 * 60 * 60 * 1000;
  const ZONA = "America/Bogota";
  let desfase = 0;     // hora del servidor − hora de este dispositivo (ms)
  let medido = false;

  const fecha = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: ZONA });
  const ahora = () => Date.now() + desfase;
  const instante = (v) => { if (typeof v !== "string" || !v) return null; const ms = Date.parse(v); return Number.isFinite(ms) ? ms : null; };
  const formatoFecha = (ms) => `${fecha.format(new Date(ms))} (hora de Colombia)`;

  // Días escritos: entero de 1 a 365, sin fracciones, signos ni separadores.
  function validarDias(texto) {
    const t = String(texto ?? "").trim();
    if (!t) return { error: "Escribe cuántos días estará publicada (de 1 a " + MAX_DIAS + ")." };
    if (!/^[0-9]{1,3}$/.test(t)) return { error: `Escribe un número entero de días, de 1 a ${MAX_DIAS} (sin decimales ni signos).` };
    const n = Number(t);
    if (n < 1 || n > MAX_DIAS) return { error: `La duración debe estar entre 1 y ${MAX_DIAS} días.` };
    return { dias: n };
  }
  // Lo que se envía para una elección: undefined = no se envía (conservar), null = sin vencimiento, número = días.
  function valorDe(eleccion) {
    if (!eleccion || eleccion.modo === "conservar") return { valor: undefined };
    if (eleccion.modo === "sin") return { valor: null };
    const v = validarDias(eleccion.dias);
    return v.error ? { error: v.error } : { valor: v.dias };
  }
  const desdeServidor = (dias) => (Number.isInteger(dias) && dias >= 1 && dias <= MAX_DIAS ? { modo: "dias", dias: String(dias) } : { modo: "sin", dias: "" });
  const textoDuracion = (dias) => (Number.isInteger(dias) ? `${dias} ${dias === 1 ? "día" : "días"}` : "sin vencimiento");

  function restante(ms) {
    const total = Math.max(0, ms - ahora());
    const d = Math.floor(total / DIA_MS);
    const h = Math.floor((total % DIA_MS) / 3600000);
    const m = Math.max(1, Math.ceil((total % 3600000) / 60000));
    if (d) return `${d} ${d === 1 ? "día" : "días"}${h ? ` y ${h} h` : ""}`;
    if (h) return `${h} h${m && m < 60 ? ` ${m} min` : ""}`;
    return `${m} min`;
  }

  /* Estado efectivo de una zapatilla (con los campos del panel: activo, retirado_en, publicado_hasta,
     dias_publicacion). «vencida»: sigue publicada en los datos, pero la tienda ya no la muestra. */
  function estado(p) {
    const hasta = instante(p.publicado_hasta);
    const dias = Number.isInteger(p.dias_publicacion) ? p.dias_publicacion : null;
    if (p.retirado_en || p.retirado) return { clave: "retirada", hasta, dias };
    if (!p.activo) return { clave: "oculta", hasta: null, dias };
    if (hasta === null) return { clave: "sin-vencimiento", hasta, dias };
    return hasta <= ahora() ? { clave: "vencida", hasta, dias } : { clave: "vigente", hasta, dias };
  }
  /* Cómo se presenta: «estado» conserva los textos de siempre («Publicado en la tienda», «Oculto en la tienda»…) y
     «detalle» añade el plazo. masculino: la tarjeta habla del modelo; femenino, el editor de la zapatilla. */
  function presentar(p, { femenino = false } = {}) {
    const e = estado(p);
    const o = femenino ? "a" : "o";
    const r = { clave: e.clave, hasta: e.hasta, dias: e.dias, estado: "", detalle: "" };
    if (e.clave === "retirada") r.estado = femenino ? "Retirada del catálogo (oculta; se conserva todo)" : "Retirado del catálogo";
    else if (e.clave === "oculta") { r.estado = `Ocult${o} en la tienda`; if (e.dias) r.detalle = `Al publicarl${o}: ${textoDuracion(e.dias)} desde la confirmación del servidor.`; }
    else if (e.clave === "sin-vencimiento") { r.estado = `Publicad${o} en la tienda`; r.detalle = "Sin vencimiento."; }
    else if (e.clave === "vencida") { r.estado = `Ocult${o} por vencimiento`; r.detalle = `Su publicación terminó el ${formatoFecha(e.hasta)}. Para volver a mostrarl${o}, inicia un nuevo plazo o elige «Sin vencimiento».`; }
    else { r.estado = `Publicad${o} en la tienda`; r.detalle = `Hasta el ${formatoFecha(e.hasta)} · quedan ${restante(e.hasta)}.`; }
    return r;
  }
  // Próxima fecha límite futura de una lista (para volver a pintar cuando llegue), o null.
  function proximo(lista) {
    const t = ahora();
    const futuras = lista.map((p) => (p.activo && !p.retirado_en ? instante(p.publicado_hasta) : null)).filter((ms) => ms !== null && ms > t);
    return futuras.length ? Math.min(...futuras) : null;
  }

  // Mide el desfase con la hora del servidor. Sin la función (base sin la migración), se usa este reloj.
  async function medir(cliente) {
    try {
      const inicio = Date.now();
      const r = await cliente.rpc("fn_hora_servidor");
      const servidor = instante(r?.data);
      if (r?.error || servidor === null) return false;
      desfase = servidor - Math.round((inicio + Date.now()) / 2);
      medido = true;
      return true;
    } catch { return false; }
  }

  /* Campo de elección: «Duración de publicación» con «Sin vencimiento» y «Ocultar después de [N] días» (y «Sin
     cambiar» si se pide). Los datos de cada entrada los atiende quien lo usa: data-plazo-modo y data-plazo-dias
     con la clave del destino. */
  function campo({ nodo, id, clave, eleccion, conservar = false, error = "", ayuda = "", leyenda = "Duración de publicación", bloqueado = "" }) {
    const f = nodo("fieldset", "editor-opciones plazo-campo");
    f.id = id;
    f.append(nodo("legend", "", leyenda));
    const lista = nodo("div", "editor-opciones-lista plazo-opciones");
    const opcion = (valor, etiqueta) => {
      const l = nodo("label", "casilla");
      const i = nodo("input");
      i.type = "radio";
      i.name = `${id}-modo`;
      i.id = `${id}-${valor}`;
      i.value = valor;
      i.checked = eleccion.modo === valor;
      i.dataset.plazoModo = clave;
      if (bloqueado) { i.disabled = true; i.dataset.bloqueado = "1"; }
      l.append(i, nodo("span", "", etiqueta));
      return l;
    };
    if (conservar) lista.append(opcion("conservar", "Sin cambiar"));
    lista.append(opcion("sin", "Sin vencimiento"));
    const dias = opcion("dias", "Ocultar después de");
    const entrada = nodo("input", "plazo-dias");
    entrada.type = "text";
    entrada.inputMode = "numeric";
    entrada.id = `${id}-numero`;
    entrada.value = eleccion.dias || "";
    entrada.size = 4; // sin maxLength: recortar lo escrito podría convertir «2.5» en un «2» válido; lo decide validarDias
    entrada.autocomplete = "off";
    entrada.dataset.plazoDias = clave;
    entrada.setAttribute("aria-label", "Días de publicación");
    if (bloqueado) { entrada.disabled = true; entrada.dataset.bloqueado = "1"; }
    dias.append(entrada, nodo("span", "", "días"));
    lista.append(dias);
    f.append(lista);
    const ayudas = [];
    if (ayuda) { const p = nodo("p", "campo-ayuda", ayuda); p.id = `${id}-ayuda`; f.append(p); ayudas.push(p.id); }
    if (bloqueado) { const p = nodo("p", "editor-nota", bloqueado); p.id = `${id}-bloqueado`; f.append(p); ayudas.push(p.id); }
    if (error) {
      const p = nodo("p", "campo-error", error);
      p.id = `${id}-error`;
      f.append(p);
      ayudas.push(p.id);
      entrada.setAttribute("aria-invalid", "true");
    }
    if (ayudas.length) entrada.setAttribute("aria-describedby", ayudas.join(" "));
    return f;
  }

  window.GamaTallaPlazo = Object.freeze({
    MAX_DIAS, DIA_MS, ahora, instante, formatoFecha, validarDias, valorDe, desdeServidor, textoDuracion, restante, estado, presentar, proximo, medir, campo,
    medido: () => medido
  });
})();
