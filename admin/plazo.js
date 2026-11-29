/* Panel privado de Gama & Talla · etapa 24: duración de la publicación de una zapatilla.
 *
 * Lo comparten el tablero, el editor y el importador. La regla vive en el servidor (migración
 * 20261126010000_plazo_publicacion): una zapatilla se ve en la tienda si está publicada y su fecha límite
 * (publicado_hasta) es nula o posterior a la hora del servidor. Aquí solo se valida lo que se escribe, se presenta
 * el estado en hora de Colombia y se mide el desfase con la hora del servidor (fn_hora_servidor) para no depender
 * del reloj de este dispositivo. Expone window.GamaTallaPlazo.
 *
 * Valor de una elección: { modo: "sin" | "dias" | "conservar", dias: "texto escrito" }.
 *
 * Días con decimales (migración 20261128010000_plazo_decimal): de 1 a 365 con hasta dos decimales, con coma o punto
 * («2,5» = «2.5» = 60 horas). Lo escrito se conserva tal cual en el formulario y en los borradores; lo que se envía es
 * un número inequívoco (centésimas exactas: 2.5, 2.25). Nada se trunca ni se redondea: un exceso de decimales es un
 * error. Un día son siempre 24 horas transcurridas. Si el servidor no confirma que admite decimales
 * (fn_plazo_capacidades), solo se aceptan días enteros y se explica.
 */
(() => {
  "use strict";

  const MAX_DIAS = 365;
  const MAX_DECIMALES = 2;
  const DIA_MS = 24 * 60 * 60 * 1000;
  const MIGRACION_DECIMALES = "20261128010000_plazo_decimal";
  const SOLO_ENTEROS = `Este servidor todavía solo admite días enteros: falta aplicar la migración ${MIGRACION_DECIMALES}. Escribe un número entero de días o elige «Sin vencimiento».`;
  let decimales = null; // ¿el servidor admite días con decimales? null = aún no se sabe
  const ZONA = "America/Bogota";
  let desfase = 0;     // hora del servidor − hora de este dispositivo (ms)
  let medido = false;

  const fecha = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: ZONA });
  const ahora = () => Date.now() + desfase;
  const instante = (v) => { if (typeof v !== "string" || !v) return null; const ms = Date.parse(v); return Number.isFinite(ms) ? ms : null; };
  const formatoFecha = (ms) => `${fecha.format(new Date(ms))} (hora de Colombia)`;

  /* Días escritos: de 1 a 365, con hasta dos decimales y coma o punto como separador. Se cuentan en centésimas
     enteras (sin aritmética de coma flotante): «2,5» → 250 → 2.5. soloEnteros: el servidor no admite decimales. */
  function validarDias(texto, { soloEnteros = false } = {}) {
    const t = String(texto ?? "").trim();
    if (!t) return { error: `Escribe cuántos días estará publicada (de 1 a ${MAX_DIAS}; admite hasta dos decimales, como 2,5).` };
    const m = /^([0-9]{1,3})(?:[.,]([0-9]+))?$/.exec(t);
    if (!m) return { error: `Escribe solo el número de días, de 1 a ${MAX_DIAS}, con coma o punto para los decimales (por ejemplo 2,5), sin signos ni otros caracteres.` };
    const fraccion = m[2] ?? "";
    if (fraccion.length > MAX_DECIMALES) return { error: `Admite como mucho dos decimales (por ejemplo 2,25): no se redondea.` };
    const centesimas = Number(m[1]) * 100 + Number(fraccion.padEnd(MAX_DECIMALES, "0") || 0);
    if (centesimas < 100 || centesimas > MAX_DIAS * 100) return { error: `La duración debe estar entre 1 y ${MAX_DIAS} días.` };
    if (soloEnteros && centesimas % 100) return { error: SOLO_ENTEROS };
    return { dias: centesimas / 100, centesimas };
  }
  // ¿Solo enteros? Mientras no se confirme que el servidor admite decimales, solo se aceptan enteros.
  const soloEnteros = () => decimales !== true;
  // Lo que se envía para una elección: undefined = no se envía (conservar), null = sin vencimiento, número = días.
  function valorDe(eleccion, { soloEnteros: enteros = false } = {}) {
    if (!eleccion || eleccion.modo === "conservar") return { valor: undefined };
    if (eleccion.modo === "sin") return { valor: null };
    const v = validarDias(eleccion.dias, { soloEnteros: enteros });
    return v.error ? { error: v.error } : { valor: v.dias };
  }
  // Una duración leída del servidor (número o texto numérico): el número exacto, o null si no es válida.
  function normalizar(dias) {
    const n = typeof dias === "string" && dias.trim() ? Number(dias) : dias;
    if (typeof n !== "number" || !Number.isFinite(n) || n < 1 || n > MAX_DIAS) return null;
    const centesimas = Math.round(n * 100);
    return Math.abs(n * 100 - centesimas) < 1e-6 ? centesimas / 100 : null;
  }
  // «2,5»: el número con coma decimal, como se escribe en Colombia.
  const textoDias = (dias) => String(dias).replace(".", ",");
  const desdeServidor = (dias) => { const n = normalizar(dias); return n === null ? { modo: "sin", dias: "" } : { modo: "dias", dias: textoDias(n) }; };
  const textoDuracion = (dias) => { const n = normalizar(dias); return n === null ? "sin vencimiento" : `${textoDias(n)} ${n === 1 ? "día" : "días"}`; };
  /* Equivalencia exacta en horas (un día = 24 horas transcurridas): «Equivale a 60 horas»; con minutos o segundos si
     los hay (1,01 días = 24 horas, 14 minutos y 24 segundos). Vacía para días enteros. */
  function equivalencia(dias) {
    const n = normalizar(dias);
    if (n === null || Number.isInteger(n)) return "";
    const segundos = Math.round(n * 100) * 864;
    const h = Math.floor(segundos / 3600);
    const min = Math.floor((segundos % 3600) / 60);
    const s = segundos % 60;
    const partes = [`${h} ${h === 1 ? "hora" : "horas"}`];
    if (min) partes.push(`${min} ${min === 1 ? "minuto" : "minutos"}`);
    if (s) partes.push(`${s} ${s === 1 ? "segundo" : "segundos"}`);
    return `Equivale a ${partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}` : partes[0]}.`;
  }
  /* ¿Admite el servidor días con decimales? Comprobación de solo lectura (fn_plazo_capacidades, migración
     20261128010000). La existencia de la columna no lo demuestra: con 20261126010000 existe y es entera. Sin la
     función (PGRST202 o 404), solo enteros; sin red, se vuelve a preguntar después (null). */
  async function comprobarDecimales(cliente) {
    if (decimales !== null) return decimales;
    try {
      const r = await cliente.rpc("fn_plazo_capacidades");
      if (!r?.error) decimales = Number(r?.data?.dias_decimales) >= MAX_DECIMALES;
      else if (String(r.error.code) === "PGRST202" || r.status === 404 || /fn_plazo_capacidades/.test(r.error.message || "")) decimales = false;
    } catch { /* sin red: se vuelve a preguntar */ }
    return decimales;
  }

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
    const dias = normalizar(p.dias_publicacion);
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
    entrada.inputMode = "decimal";
    entrada.id = `${id}-numero`;
    entrada.value = eleccion.dias || "";
    entrada.size = 6; // sin maxLength: recortar lo escrito podría convertir «2,555» en un «2,5» válido; lo decide validarDias
    entrada.autocomplete = "off";
    entrada.dataset.plazoDias = clave;
    entrada.setAttribute("aria-label", "Días de publicación");
    if (bloqueado) { entrada.disabled = true; entrada.dataset.bloqueado = "1"; }
    dias.append(entrada, nodo("span", "", "días"));
    lista.append(dias);
    f.append(lista);
    const ayudas = [];
    // La duración elegida, clara: «Equivale a 60 horas» para 2,5 (se actualiza al escribir).
    const eq = nodo("p", "campo-ayuda plazo-equivalencia", eleccion.modo === "dias" ? equivalencia(validarDias(eleccion.dias).dias) : "");
    eq.id = `${id}-equivalencia`;
    eq.setAttribute("aria-live", "polite");
    entrada.addEventListener("input", () => { eq.textContent = equivalencia(validarDias(entrada.value).dias); });
    f.append(eq);
    ayudas.push(eq.id);
    if (!bloqueado && decimales === false) {
      const p = nodo("p", "editor-nota plazo-solo-enteros", `Este servidor todavía solo admite días enteros (falta la migración ${MIGRACION_DECIMALES}).`);
      p.id = `${id}-enteros`;
      f.append(p);
      ayudas.push(p.id);
    }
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
    MAX_DIAS, MAX_DECIMALES, DIA_MS, MIGRACION_DECIMALES, SOLO_ENTEROS, ahora, instante, formatoFecha, validarDias, valorDe, normalizar, textoDias,
    desdeServidor, textoDuracion, equivalencia, restante, estado, presentar, proximo, medir, comprobarDecimales, soloEnteros, campo,
    medido: () => medido,
    decimales: () => decimales
  });

})();
