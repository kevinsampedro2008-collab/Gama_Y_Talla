/* Panel privado de Gama & Talla · etapa 24: «Sugerir colores» en el lote del importador.
 * Expone window.GamaTallaSugerirColores ({ crear(ctx) } y las utilidades puras del análisis, para las pruebas).
 *
 * De dónde sale cada sugerencia (y se dice siempre cuál es)
 *  1. «Del mensaje»: el color escrito en la publicación del proveedor (el lector de siempre, texto-proveedor.js).
 *  2. «Confirmado antes»: un nombre que ya confirmaste para EXACTAMENTE la misma fotografía (su huella SHA-256)
 *     con el mismo proveedor estable. Si hay dos nombres distintos para la misma foto, no se elige ninguno.
 *  3. «Análisis de la foto»: solo para fotos sin color en el texto ni en la memoria. Se hace EN ESTE NAVEGADOR
 *     (un lienzo, sin dependencias, sin coste y sin enviar la foto a nadie). Es aproximado: compara el centro de la
 *     foto con sus bordes (no el color predominante de toda la imagen) y, si la zapatilla no se distingue del
 *     fondo o no hay un color claro, no propone nada: queda «Por revisar».
 *  El texto y la memoria NO son reconocimiento visual y nunca se presentan como tal.
 *
 * Qué cambia y qué no
 *  - Nada cambia hasta «Aplicar elegidas», y solo en el borrador del lote (el inventario no se toca).
 *  - Aplicar cambia SOLO el nombre de los colores elegidos. Un nombre corregido a mano (o ya confirmado) no se
 *    sustituye nunca. El tono del círculo (muestra) y «Círculo / Foto» no se tocan nunca desde aquí: se eligen en la
 *    ficha o en «Ajustes del lote». Un recuerdo antiguo que traiga un tono sigue siendo válido (se lee, se exporta y se
 *    importa igual), pero ese tono no se aplica. Dos colores con el mismo nombre siguen siendo dos colores.
 *  - La miniatura de cada fila abre la foto en el visor común (visor-foto.js). Solo muestra: no elige, no aplica, no
 *    recuerda ni guarda, y funciona también mientras se guarda el lote.
 *
 *  - Solo se aplica en las fichas del alcance actual («Solo la ficha actual» o «Las fichas que elijas»): lo que se ve,
 *    lo que se cuenta, lo que se elige y lo que se aplica coinciden. Lo de otras fichas se conserva sin aplicarse.
 *  - Cada propuesta lleva el contexto con que se obtuvo (lote, ámbito, proveedor, lectura de la memoria y nombres que
 *    se vieron para cada foto). Si cambia el proveedor o la sesión, deja de poder aplicarse hasta volver a buscar.
 *
 * Memoria de nombres confirmados (almacén «colores» de borradores.js)
 *  - Solo lo que se aplica (una decisión confirmada), por proyecto, usuario y proveedor estable (nunca con el
 *    Perfil general), con la huella exacta de cada foto del color. Va en «Exportar memoria» / «Importar memoria».
 *  - Si no se puede leer, no se trata como vacía: se dice, lo que dependa de ella queda «Por revisar» y aplicar cambia
 *    el borrador pero NO recuerda (no se sustituye lo que no se pudo comprobar).
 *  - Aplicar y recordar son resultados distintos. Recordar sustituye los nombres de una foto solo si siguen siendo los
 *    revisados (comprobación y escritura en una transacción, borradores.confirmarColores); si no, es un conflicto que
 *    se resuelve eligiendo expresamente.
 */
(() => {
  "use strict";

  // ------------------------------------------------------------------ nombres
  const sinTildes = (t) => String(t ?? "").normalize("NFD").replace(/\p{M}/gu, "");
  // Clave para comparar nombres («Blanco/azul» = «BLANCO / AZUL»).
  const claveNombre = (t) => sinTildes(t).toUpperCase().replace(/\s*\/\s*/g, " / ").replace(/\s+/g, " ").trim();

  // ------------------------------------------------------------------ análisis local de una foto
  const LADO = 192; // lado mayor del lienzo de trabajo (suficiente para el color; rápido también en celular)
  const NOMBRES = ["NEGRO", "BLANCO", "GRIS", "BEIGE", "CAFÉ", "ROJO", "ROSADO", "NARANJA", "AMARILLO", "VERDE", "AZUL", "MORADO"];

  function aHsl(r, g, b) {
    const R = r / 255, G = g / 255, B = b / 255;
    const max = Math.max(R, G, B), min = Math.min(R, G, B);
    const l = (max + min) / 2;
    const d = max - min;
    if (d < 1e-6) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    let h;
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
    return [h, Math.min(1, s), l];
  }
  /* Clase de color de un píxel. «PIEL» (manos, pies) no nombra nunca un color: se descarta. */
  function claseDe(r, g, b) {
    const [h, s, l] = aHsl(r, g, b);
    if (l < 0.15) return "NEGRO";
    // Neutros por su croma (max − min), no por la saturación HSL: un blanco a la sombra (191, 206, 221) tiene una
    // saturación HSL alta y no es azul.
    const croma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    if (croma < 0.14 || (l < 0.3 && croma < 0.2)) return l > 0.78 ? "BLANCO" : l < 0.24 ? "NEGRO" : "GRIS";
    if (l > 0.92) return "BLANCO";
    if (h >= 20 && h <= 60 && s < 0.42 && l >= 0.66) return "BEIGE";
    if (h >= 5 && h <= 45 && l < 0.3) return "CAFÉ";
    if (h >= 5 && h <= 40 && s >= 0.2 && s <= 0.78 && l >= 0.3 && l <= 0.8) return "PIEL";
    if (h < 12 || h >= 345) return l > 0.72 ? "ROSADO" : "ROJO";
    if (h < 42) return "NARANJA";
    if (h < 68) return "AMARILLO";
    if (h < 170) return "VERDE";
    if (h < 255) return "AZUL";
    if (h < 285) return "MORADO";
    return l > 0.55 ? "ROSADO" : "MORADO";
  }
  const distancia = (d, i, j) => Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
  /* Zona útil de la foto: sin las franjas lisas de una captura de pantalla (barras negras o blancas, la barra de
     estado del celular). Es el tramo más largo de filas (y después de columnas) que no son lisas. */
  function zonaUtil(data, w, h) {
    const lisa = (indices) => {
      const lista = indices.map((i) => [data[i], data[i + 1], data[i + 2]]).sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
      const m = lista[lista.length >> 1];
      let cerca = 0;
      for (const p of lista) if (Math.abs(p[0] - m[0]) + Math.abs(p[1] - m[1]) + Math.abs(p[2] - m[2]) < 40) cerca += 1;
      return cerca / lista.length >= 0.88;
    };
    const tramo = (n, esLisa) => {
      const hueco = Math.max(1, Math.round(n * 0.02));
      let mejor = [0, n - 1], largo = 0, inicio = -1, fin = -1, lisas = 0;
      for (let k = 0; k <= n; k += 1) {
        const l = k === n || esLisa(k);
        if (!l) { if (inicio < 0) inicio = k; fin = k; lisas = 0; continue; }
        lisas += 1;
        if (inicio >= 0 && (lisas > hueco || k === n)) {
          if (fin - inicio + 1 > largo) { largo = fin - inicio + 1; mejor = [inicio, fin]; }
          inicio = -1;
        }
      }
      return largo ? mejor : [0, n - 1];
    };
    const [y0, y1] = tramo(h, (y) => lisa(Array.from({ length: w }, (_, x) => (y * w + x) * 4)));
    const [x0, x1] = tramo(w, (x) => lisa(Array.from({ length: y1 - y0 + 1 }, (_, k) => ((y0 + k) * w + x) * 4)));
    // Una «zona» diminuta es un error de lectura: entonces se usa la foto entera.
    if ((x1 - x0 + 1) * (y1 - y0 + 1) < w * h * 0.2) return { x0: 0, y0: 0, x1: w - 1, y1: h - 1 };
    return { x0, y0, x1, y1 };
  }
  const hex2 = (n) => Math.round(n).toString(16).padStart(2, "0").toUpperCase();
  /* Analiza los píxeles (RGBA) de una foto. Devuelve { estado: "propuesta", nombre, partes, tono } o
     { estado: "dudoso", motivo, partes }. Compara el CENTRO de la zona útil con su BORDE: un color que abunda en el
     centro y no en el borde es de la zapatilla; uno que está en ambos es del fondo. */
  function analizarPixeles(data, w, h) {
    const z = zonaUtil(data, w, h);
    const cw = z.x1 - z.x0 + 1, ch = z.y1 - z.y0 + 1;
    const centro = new Map(), borde = new Map(), suma = new Map();
    let nCentro = 0, nBorde = 0;
    for (let y = z.y0; y <= z.y1; y += 1) {
      const v = (y - z.y0 + 0.5) / ch;
      for (let x = z.x0; x <= z.x1; x += 1) {
        const u = (x - z.x0 + 0.5) / cw;
        const enCentro = ((u - 0.5) / 0.3) ** 2 + ((v - 0.52) / 0.3) ** 2 <= 1;
        const enBorde = Math.min(u, 1 - u, v, 1 - v) < 0.12;
        if (!enCentro && !enBorde) continue;
        const i = (y * w + x) * 4;
        if (data[i + 3] < 128) continue; // transparente: no es la zapatilla
        const k = claseDe(data[i], data[i + 1], data[i + 2]);
        if (enCentro) {
          nCentro += 1;
          centro.set(k, (centro.get(k) || 0) + 1);
          const s = suma.get(k) || [0, 0, 0, 0];
          s[0] += data[i]; s[1] += data[i + 1]; s[2] += data[i + 2]; s[3] += 1;
          suma.set(k, s);
        } else {
          nBorde += 1;
          borde.set(k, (borde.get(k) || 0) + 1);
        }
      }
    }
    if (!nCentro || !nBorde) return { estado: "dudoso", motivo: "La foto es demasiado pequeña para analizarla.", partes: [] };
    const objeto = NOMBRES.map((k) => [k, Math.max(0, (centro.get(k) || 0) / nCentro - (borde.get(k) || 0) / nBorde)]).filter(([, p]) => p > 0.02);
    const masa = objeto.reduce((t, [, p]) => t + p, 0);
    const partes = objeto.map(([k, p]) => ({ nombre: k, peso: masa ? p / masa : 0 })).sort((a, b) => b.peso - a.peso);
    if (masa < 0.22) return { estado: "dudoso", motivo: "La zapatilla no se distingue bien del fondo.", partes };
    const [a, b] = partes;
    /* El color más abundante del centro también está en el fondo (una zapatilla blanca sobre un suelo claro): lo que
       queda al restar el fondo puede ser una mano, una prenda o un detalle. No se propone nada. */
    const cuota = (k) => (centro.get(k) || 0) / nCentro;
    const [masComun] = NOMBRES.map((k) => [k, cuota(k)]).sort((x, y) => y[1] - x[1])[0];
    if (masComun !== a.nombre && cuota(masComun) >= 0.35) return { estado: "dudoso", motivo: "El color principal del centro también está en el fondo: puede ser la zapatilla o el fondo.", partes };
    if (cuota(a.nombre) < 0.15) return { estado: "dudoso", motivo: "El color que destaca ocupa poco de la foto.", partes };
    const tono = (() => {
      const s = suma.get(a.nombre);
      return s && s[3] ? `#${hex2(s[0] / s[3])}${hex2(s[1] / s[3])}${hex2(s[2] / s[3])}` : "";
    })();
    if (a.peso >= 0.62) return { estado: "propuesta", nombre: a.nombre, partes, tono };
    if (b && b.peso >= 0.2 && a.peso + b.peso >= 0.8) return { estado: "propuesta", nombre: `${a.nombre} / ${b.nombre}`, partes, tono };
    return { estado: "dudoso", motivo: "Tiene varios colores y ninguno se distingue con claridad.", partes };
  }
  /* Píxeles de una foto en un lienzo pequeño. Un Blob: createImageBitmap y, si no está, una <img>. Una dirección (la vista
     previa de una foto sin sus bytes en memoria): una <img>, porque la CSP del panel no deja leer blob: con fetch. */
  const cargarImagen = (url, cruzado) => new Promise((resolver, rechazar) => {
    const img = new Image();
    if (cruzado) img.crossOrigin = "anonymous";
    img.onload = () => resolver(img);
    img.onerror = () => rechazar(new Error("imagen"));
    img.src = url;
  });
  async function pixelesDe(origen) {
    let fuente = null, cerrar = () => {};
    if (typeof origen === "string") fuente = await cargarImagen(origen, /^https?:/i.test(origen));
    else try {
      fuente = await createImageBitmap(origen);
      cerrar = () => fuente.close?.();
    } catch {
      const url = URL.createObjectURL(origen);
      try { fuente = await cargarImagen(url, false); } catch (error) { URL.revokeObjectURL(url); throw error; }
      cerrar = () => URL.revokeObjectURL(url);
    }
    try {
      const ancho = fuente.naturalWidth || fuente.width, alto = fuente.naturalHeight || fuente.height;
      if (!ancho || !alto) throw new Error("imagen vacía");
      const f = Math.min(1, LADO / Math.max(ancho, alto));
      const w = Math.max(1, Math.round(ancho * f)), h = Math.max(1, Math.round(alto * f));
      const lienzo = document.createElement("canvas");
      lienzo.width = w;
      lienzo.height = h;
      const c = lienzo.getContext("2d", { willReadFrequently: true });
      c.drawImage(fuente, 0, 0, w, h);
      return { data: c.getImageData(0, 0, w, h).data, w, h };
    } finally { cerrar(); }
  }
  async function analizarFoto(origen) {
    const { data, w, h } = await pixelesDe(origen);
    return analizarPixeles(data, w, h);
  }

  // ------------------------------------------------------------------ memoria: un nombre confirmado para una foto
  const ID_PROVEEDOR = /^(?:perfil:[a-z0-9][a-z0-9-]{0,63}|prov:[0-9a-f-]{36})$/i; // el mismo que inventario.js
  const HUELLA = /^[0-9a-f]{64}$/i;
  const TONO = /^#[0-9a-f]{6}$/i;
  const NOMBRE_MAX = 60; // el del editor (LIM.color)
  /* Registro limpio (o null): proveedor estable, huella exacta de la foto (SHA-256), nombre y tono opcional. La id
     incluye el nombre: dos nombres distintos para la misma foto son dos registros (un conflicto que se ve). */
  function recuerdoLimpio(x) {
    if (!x || !ID_PROVEEDOR.test(String(x.proveedor)) || !HUELLA.test(String(x.exacta))) return null;
    const nombre = String(x.nombre ?? "").replace(/\s+/g, " ").trim().slice(0, NOMBRE_MAX);
    if (!claveNombre(nombre)) return null;
    const exacta = String(x.exacta).toLowerCase();
    const cuando = typeof x.cuando === "string" && x.cuando.length <= 40 && !Number.isNaN(Date.parse(x.cuando)) ? x.cuando : new Date().toISOString();
    return { id: `${x.proveedor}|${exacta}|${claveNombre(nombre)}`, proveedor: x.proveedor, exacta, nombre, tono: TONO.test(String(x.tono || "")) ? String(x.tono).toUpperCase() : "", cuando };
  }

  // Ajustes que las pruebas pueden sustituir (el analizador); nada más se expone para cambiar.
  const ajustes = { analizar: analizarFoto, concurrencia: 2 };

  // ------------------------------------------------------------------ asistente del lote
  /* ctx (de importador.js): $, nodo, boton, mayus, lote(), fichaActiva(), numero(f), etiquetaFicha(f), editable(f),
     colorDe(clave), colorDelMensaje(f, c), proveedor(), nombreProveedor(id), almacen(), almacenOk(), ambito(),
     repintarFicha(f), programarGuardado(), irAFicha(clave), pestana. */
  function crear(ctx) {
    const { nodo, boton } = ctx;
    /* Desactivar un control del asistente. Con data-bloqueado: importador.js reactiva al actualizar el pie todo lo que no
       lo lleve, y una casilla o «Aplicar elegidas» desactivados volverían a funcionar (según el orden de repintado). */
    const desactivar = (n, si) => {
      n.disabled = Boolean(si);
      if (si) n.dataset.bloqueado = "1"; else delete n.dataset.bloqueado;
    };
    const fotoLista = (x) => ["lista", "subida"].includes(x.estado);
    const principal = (c) => c.fotos.find(fotoLista) || null;
    const huellasDe = (c) => [...new Set(c.fotos.map((x) => x.identidad?.exacta).filter((h) => HUELLA.test(String(h || ""))).map((h) => h.toLowerCase()))];
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
    let contador = 0;
    let st = nuevo(null);
    function nuevo(l) {
      return { lote: l, abierto: false, alcance: "actual", elegidas: new Set(), filas: new Map(), trabajo: null, aviso: null, memoria: { ok: null, lista: [], ambito: null } };
    }
    // Cada lote tiene su propio asistente: al cambiar de lote (o cerrar sesión) se detiene lo que hubiera en curso.
    function estado() {
      const l = ctx.lote();
      if (st.lote !== l) { if (st.trabajo) st.trabajo.cancelado = true; st = nuevo(l); }
      return st;
    }
    function fichasDelAlcance() {
      const s = estado();
      if (!s.lote) return [];
      if (s.alcance === "actual") return [ctx.fichaActiva()].filter(Boolean);
      return s.lote.fichas.filter((f) => s.elegidas.has(f.clave));
    }
    const enCurso = () => Boolean(st.trabajo && !st.trabajo.terminado);

    // ---------------------------------------------------------------- contexto de cada propuesta
    /* Cada fila guarda el contexto con el que se obtuvo (origen): ámbito (proyecto y usuario), proveedor, si la memoria se
       pudo leer y qué nombres recordados había entonces para cada foto (vistos). Si el ámbito o el proveedor cambian, la
       fila deja de valer: no se aplica ni se recuerda hasta volver a buscar. El lote lo separa estado(). */
    const contextoActual = () => ({ ambito: ctx.ambito() || "", proveedor: ctx.proveedor() || "" });
    const mismo = (a, b) => Boolean(a && b) && a.ambito === b.ambito && a.proveedor === b.proveedor;
    const vigente = (fila) => mismo(fila.origen, contextoActual());
    const quien = (p) => (p ? ctx.nombreProveedor(p) : "el Perfil general");
    // Lo que se puede elegir y aplicar: una propuesta con nombre, aún vigente y DENTRO del alcance actual.
    const elegible = (x) => ["sugerencia", "revisar"].includes(x.estado) && Boolean(String(x.propuesta).trim()) && vigente(x);
    const claves = (lista) => new Set(lista.map((f) => f.clave));
    function filasDelAlcance(s) {
      const dentro = claves(fichasDelAlcance());
      return [...s.filas.values()].filter((x) => dentro.has(x.ficha));
    }
    const elegidasDelAlcance = (s) => filasDelAlcance(s).filter((x) => x.elegida && elegible(x));

    // ---------------------------------------------------------------- memoria
    async function leerMemoria(ambito) {
      const s = st;
      let m;
      if (!ambito || !ctx.almacenOk() || !ctx.almacen().leerColores) m = { ok: false, lista: [], ambito };
      else {
        try { m = { ok: true, lista: (await ctx.almacen().leerColores(ambito)).map(recuerdoLimpio).filter(Boolean), ambito }; }
        catch { m = { ok: false, lista: [], ambito }; }
      }
      if (s === st) s.memoria = m;
      return m;
    }
    // Los nombres recordados (uno por nombre) de unas fotos con un proveedor, según una lectura correcta.
    function recordados(m, proveedor, huellas) {
      if (!proveedor || !m.ok) return [];
      return [...new Map(m.lista.filter((r) => r.proveedor === proveedor && huellas.includes(r.exacta)).map((r) => [claveNombre(r.nombre), r])).values()];
    }
    const citar = (lista) => lista.map((r) => `«${r.nombre}»`).join(" y ");

    // ---------------------------------------------------------------- filas (una por color)
    /* Prepara la fila de un color con lo que se sabe sin mirar la foto: el mensaje y la memoria. «pendiente» = hay
       que analizar su foto. Una corrección escrita en el asistente para la misma foto se conserva al volver a buscar
       (y se vuelve a comprobar con el proveedor de ahora). */
    function prepararFila(f, c, contexto, m, previa) {
      const foto = principal(c);
      const huellas = huellasDe(c);
      const memoria = contexto.proveedor ? m.ok : null; // null: Perfil general (no se consulta ni se recuerda)
      const vistos = {};
      if (memoria) for (const h of huellas) vistos[h] = m.lista.filter((r) => r.proveedor === contexto.proveedor && r.exacta === h).map((r) => r.id);
      const origen = { ...contexto, memoria, vistos };
      const base = { ficha: f.clave, color: c.clave, foto: foto?.clave || "", nombreAntes: c.color.trim(), fuente: "", propuesta: "",
        estado: "revisar", nota: "", elegida: false, editado: false, opciones: [], aplicada: false, origen };
      const nombres = recordados(m, contexto.proveedor, huellas);
      const ilegible = Boolean(contexto.proveedor && huellas.length && m.ok === false);
      const sinLeer = ilegible ? " No pudimos leer los nombres confirmados: si lo aplicas, cambia el borrador pero no se recuerda." : "";
      if (previa && previa.editado && !previa.aplicada && previa.foto === base.foto && previa.nombreAntes === base.nombreAntes) {
        const otros = nombres.filter((r) => claveNombre(r.nombre) !== claveNombre(previa.propuesta));
        if (otros.length && !nombres.some((r) => claveNombre(r.nombre) === claveNombre(previa.propuesta))) {
          return { ...previa, origen, estado: "revisar", elegida: false, opciones: otros.map((r) => ({ nombre: r.nombre })),
            nota: `Escribiste «${previa.propuesta}». Con ${quien(contexto.proveedor)} confirmaste antes ${citar(otros)} para esta misma foto: elige cuál usar.` };
        }
        const cambio = !mismo(previa.origen, contexto) ? ` Tu nombre se conserva y ahora se comprueba con ${quien(contexto.proveedor)}.` : "";
        return { ...previa, origen, nota: `${previa.nota && !previa.nota.startsWith("Se buscó con") ? previa.nota : ""}${cambio}${sinLeer}`.trim() };
      }
      if (c.editados.has("color") && c.color.trim()) {
        // Un nombre ya confirmado en la ficha no se sustituye. Si la memoria de este proveedor dice otro para la misma
        // foto (p. ej., se aplicó sin poder leerla), se muestra el conflicto para resolverlo expresamente.
        const otros = nombres.filter((r) => claveNombre(r.nombre) !== claveNombre(c.color));
        if (otros.length) {
          return { ...base, fuente: "memoria", estado: "revisar", opciones: [{ nombre: c.color.trim() }, ...otros.map((r) => ({ nombre: r.nombre }))],
            nota: `En la ficha está «${c.color.trim()}» y con ${quien(contexto.proveedor)} confirmaste antes ${citar(otros)} para esta misma foto. Elige cuál recordar: «${c.color.trim()}» deja la ficha como está.` };
        }
        return { ...base, estado: "confirmado", propuesta: c.color.trim(), nota: "Nombre escrito o confirmado a mano: se conserva." };
      }
      const igual = (t) => claveNombre(t) === claveNombre(c.color);
      const delMensaje = ctx.colorDelMensaje(f, c);
      if (delMensaje) {
        const propuesta = ctx.mayus(delMensaje).slice(0, NOMBRE_MAX);
        const otros = nombres.filter((r) => claveNombre(r.nombre) !== claveNombre(propuesta));
        return { ...base, fuente: "mensaje", propuesta, estado: "sugerencia", elegida: !igual(propuesta),
          nota: [igual(propuesta) ? "Ya está en la ficha: aplicarlo lo confirma." : "", otros.length ? `Con ${quien(contexto.proveedor)} confirmaste antes ${citar(otros)} para esta misma foto.` : "", sinLeer.trim()].filter(Boolean).join(" ") };
      }
      if (nombres.length === 1) {
        const r = nombres[0];
        // Solo el nombre: el tono que pudiera traer un recuerdo antiguo no se propone ni se aplica.
        return { ...base, fuente: "memoria", propuesta: r.nombre, estado: "sugerencia", elegida: !igual(r.nombre),
          nota: igual(r.nombre) ? "Ya está en la ficha: aplicarlo lo confirma." : "" };
      }
      if (nombres.length > 1) {
        return { ...base, fuente: "memoria", estado: "revisar", opciones: nombres.map((r) => ({ nombre: r.nombre })),
          nota: "Para esta misma foto confirmaste nombres distintos: elige uno o escríbelo." };
      }
      if (!foto) return { ...base, nota: "Sin foto y sin color en el mensaje: escribe el nombre." };
      return { ...base, estado: "pendiente", ilegible };
    }
    // Resultado del análisis de una foto. Una respuesta tardía (otro trabajo, detenido, otro proveedor o sesión, foto
    // cambiada, nombre corregido) no cambia nada: solo actualiza la fila de ESE color si todo sigue igual.
    function alAnalizar(trabajo, clave, fotoClave, r) {
      if (trabajo !== st.trabajo || trabajo.cancelado) return;
      const fila = st.filas.get(clave);
      const ref = ctx.colorDe(clave);
      if (!fila || fila.foto !== fotoClave) return;
      if (!mismo(fila.origen, trabajo.contexto) || !mismo(trabajo.contexto, contextoActual())) { Object.assign(fila, { estado: "revisar", nota: "El proveedor o la sesión cambiaron mientras se analizaba: vuelve a buscar." }); return; }
      if (!ref || (principal(ref.color)?.clave || "") !== fotoClave) { Object.assign(fila, { estado: "revisar", nota: "La foto cambió mientras se analizaba: vuelve a buscar." }); return; }
      if (ref.color.editados.has("color") && ref.color.color.trim()) { Object.assign(fila, { estado: "confirmado", propuesta: ref.color.color.trim(), nota: "Se escribió a mano mientras se analizaba: se conserva." }); return; }
      if (fila.editado) return; // lo que la persona escribió en el asistente manda
      const aviso = fila.ilegible ? " No pudimos consultar los nombres confirmados de este navegador: compruébalo." : "";
      if (r?.estado === "propuesta") {
        Object.assign(fila, { fuente: "imagen", propuesta: r.nombre, estado: fila.ilegible ? "revisar" : "sugerencia", elegida: false,
          nota: `Estimación aproximada a partir de la foto: revísala antes de aplicarla.${aviso}` });
      } else {
        Object.assign(fila, { fuente: "imagen", propuesta: "", estado: "revisar", elegida: false, nota: `${r?.motivo || "No se pudo analizar la foto."} Escribe el nombre si lo sabes.${aviso}` });
      }
    }

    // ---------------------------------------------------------------- buscar, analizar, detener
    function cancelarPorContexto(trabajo, s) {
      trabajo.cancelado = true;
      trabajo.cola.length = 0;
      for (const fila of s.filas.values()) if (["pendiente", "analizando"].includes(fila.estado)) Object.assign(fila, { estado: "revisar", nota: "El proveedor o la sesión cambiaron: vuelve a buscar." });
      s.aviso = { tipo: "aviso", texto: `El proveedor o la sesión cambiaron durante la búsqueda: se detuvo sin aplicar nada. Vuelve a buscar con ${quien(ctx.proveedor())}.` };
    }
    async function buscar() {
      const s = estado();
      if (enCurso()) return; // un solo trabajo a la vez: pulsar dos veces no duplica nada
      const fichas = fichasDelAlcance();
      const editables = fichas.filter(ctx.editable);
      if (!editables.length) {
        s.aviso = { tipo: "aviso", texto: s.alcance === "elegidas" && !fichas.length ? "Elige al menos una ficha." : "Las fichas elegidas ya están guardadas: sus colores no se cambian aquí." };
        repintar({ foco: "#imp-sugerir-aviso" });
        return;
      }
      const contexto = contextoActual();
      const trabajo = { id: ++contador, cancelado: false, terminado: false, total: 0, hechos: 0, cola: [], contexto };
      s.trabajo = trabajo;
      s.aviso = null;
      repintar({ foco: "#imp-sugerir-detener" });
      const m = await leerMemoria(contexto.ambito);
      if (s !== st || trabajo.cancelado) { trabajo.terminado = true; return; }
      // La lectura tardó: si mientras tanto cambió el proveedor o la sesión, no se prepara nada con el contexto viejo.
      if (!mismo(contexto, contextoActual())) { cancelarPorContexto(trabajo, s); trabajo.terminado = true; repintar(); return; }
      for (const f of editables) {
        for (const c of f.colores) {
          const fila = prepararFila(f, c, contexto, m, s.filas.get(c.clave));
          s.filas.set(c.clave, fila);
          if (fila.estado === "pendiente" && !trabajo.cola.includes(c.clave)) trabajo.cola.push(c.clave);
        }
      }
      trabajo.total = trabajo.cola.length;
      repintar();
      const hilo = async () => {
        while (!trabajo.cancelado && trabajo.cola.length) {
          // Otro lote, o el importador se cerró (o la sesión): se detiene sin tocar nada.
          if (ctx.lote() !== s.lote) { trabajo.cancelado = true; break; }
          if (!mismo(contexto, contextoActual())) { cancelarPorContexto(trabajo, s); break; }
          const clave = trabajo.cola.shift();
          const fila = s.filas.get(clave);
          const ref = ctx.colorDe(clave);
          const foto = ref && principal(ref.color);
          if (!fila || !foto || foto.clave !== fila.foto) { trabajo.hechos += 1; if (fila) Object.assign(fila, { estado: "revisar", nota: "La foto cambió: vuelve a buscar." }); continue; }
          fila.estado = "analizando";
          repintarLuego();
          let r;
          try {
            r = await ajustes.analizar(foto.blob instanceof Blob ? foto.blob : foto.vistaPrevia);
          } catch { r = { estado: "dudoso", motivo: "No se pudo analizar la foto." }; }
          trabajo.hechos += 1;
          alAnalizar(trabajo, clave, foto.clave, r);
          repintarLuego();
          await new Promise((resolver) => setTimeout(resolver, 0)); // cede el turno: la ventana sigue respondiendo
        }
      };
      await Promise.all(Array.from({ length: Math.max(1, ajustes.concurrencia) }, hilo));
      // El último análisis pudo responder después de un cambio de proveedor o de sesión: tampoco se da por terminada.
      if (trabajo === st.trabajo && !trabajo.cancelado && !mismo(contexto, contextoActual())) cancelarPorContexto(trabajo, s);
      trabajo.terminado = true;
      if (trabajo !== st.trabajo) return;
      if (!trabajo.cancelado) {
        const filas = [...s.filas.values()].filter((x) => editables.some((f) => f.clave === x.ficha));
        const n = (e) => filas.filter((x) => x.estado === e).length;
        const memoria = m.ok === false && contexto.proveedor ? " No pudimos leer los nombres confirmados de este navegador: no se usaron (no es lo mismo que no tener ninguno)." : "";
        s.aviso = { tipo: memoria ? "aviso" : "ok", texto: `Búsqueda terminada: ${plural(n("sugerencia"), "sugerencia", "sugerencias")}, ${plural(n("revisar"), "color por revisar", "colores por revisar")} y ${plural(n("confirmado"), "confirmado", "confirmados")}. Nada cambia hasta «Aplicar elegidas».${memoria}` };
      }
      repintar();
    }
    function detener() {
      const t = st.trabajo;
      if (!t || t.terminado || t.cancelado) return;
      t.cancelado = true;
      t.cola.length = 0;
      for (const fila of st.filas.values()) if (["pendiente", "analizando"].includes(fila.estado)) Object.assign(fila, { estado: "revisar", nota: "Detenido antes de analizar esta foto." });
      st.aviso = { tipo: "aviso", texto: `Análisis detenido: ${t.hechos} de ${t.total} fotos analizadas. Lo ya sugerido se conserva; puedes volver a buscar.` };
      repintar({ foco: "#imp-sugerir-buscar" });
    }

    // ---------------------------------------------------------------- aplicar (borrador) y recordar (memoria)
    /* Dos resultados distintos, y se dice cada uno:
        1. Aplicar: cambia el nombre en el borrador del lote (solo las filas elegidas, vigentes y del alcance actual).
        2. Recordar: solo con un proveedor y si la memoria se leyó bien al buscar. Sustituye los nombres de esa foto
           únicamente si siguen siendo los que se vieron al revisar (confirmarColores lo comprueba y escribe en una sola
           transacción). Si cambiaron, no se toca nada y la fila muestra el conflicto para resolverlo expresamente. */
    async function aplicar() {
      const s = estado();
      const dentro = claves(fichasDelAlcance());
      const marcadas = [...s.filas.values()].filter((x) => x.elegida && dentro.has(x.ficha));
      const caducas = marcadas.filter((x) => !vigente(x));
      const elegidas = marcadas.filter(elegible);
      if (!elegidas.length && !caducas.length) return;
      const contexto = contextoActual();
      const aplicadas = [], omitidas = [], cambios = [], sinLeer = [];
      const fichas = new Set();
      if (caducas.length) omitidas.push(`${caducas.length === 1 ? "1 color se buscó" : `${caducas.length} colores se buscaron`} con otro proveedor o sesión (vuelve a buscar)`);
      for (const fila of elegidas) {
        fila.elegida = false;
        const ref = ctx.colorDe(fila.color);
        const nombre = ctx.mayus(String(fila.propuesta || "").replace(/\s+/g, " ").trim()).slice(0, NOMBRE_MAX);
        if (!ref || !ctx.editable(ref.ficha)) { omitidas.push("un color ya no está en el lote o su ficha se guardó"); continue; }
        const c = ref.color;
        if ((principal(c)?.clave || "") !== fila.foto) { Object.assign(fila, { estado: "revisar", nota: "La foto principal cambió: vuelve a buscar." }); omitidas.push(`la foto de ${c.color.trim() || "un color"} cambió`); continue; }
        if (c.editados.has("color") && c.color.trim() && claveNombre(c.color) !== claveNombre(fila.nombreAntes)) {
          Object.assign(fila, { estado: "confirmado", propuesta: c.color.trim(), nota: "Se corrigió a mano después de la sugerencia: se conserva." });
          omitidas.push(`«${c.color.trim()}» se corrigió a mano`);
          continue;
        }
        if (!nombre) { omitidas.push("un color no tiene nombre propuesto"); continue; }
        c.color = nombre;
        c.editados.add("color");
        c.revisar.delete("color");
        // Solo el nombre: el tono del círculo (muestra) y «Círculo / Foto» quedan como los dejó la persona.
        Object.assign(fila, { estado: "confirmado", aplicada: true, editado: false, nombreAntes: nombre, propuesta: nombre, opciones: [], nota: "Aplicado al borrador del lote." });
        aplicadas.push(c);
        fichas.add(ref.ficha);
        const o = fila.origen;
        if (!o.proveedor) continue; // Perfil general: no se recuerda
        if (o.memoria !== true) {
          sinLeer.push(nombre);
          fila.nota = "Aplicado al borrador. No se recordó: no pudimos leer los nombres confirmados de esta foto, así que no se sustituyó ninguno. Vuelve a buscar cuando se puedan leer.";
          continue;
        }
        for (const h of huellasDe(c)) {
          const r = recuerdoLimpio({ proveedor: o.proveedor, exacta: h, nombre, tono: String(c.muestra).trim(), cuando: new Date().toISOString() });
          if (r) cambios.push({ grupo: fila.color, poner: r, esperado: o.vistos[h] || [] });
        }
      }
      for (const f of fichas) ctx.repintarFicha(f);
      if (aplicadas.length) ctx.programarGuardado();
      const memoria = [];
      if (cambios.length) {
        try {
          const r = await ctx.almacen().confirmarColores(contexto.ambito, { cambios });
          ctx.almacen().avisar({ tipo: "colores", ambito: contexto.ambito, de: ctx.pestana });
          const guardados = new Set(r.guardados);
          const puestos = cambios.filter((x) => guardados.has(x.grupo));
          // Lo que esta pestaña sabe de la memoria (y de cada fila) se actualiza solo si sigue en el mismo lote y ámbito.
          if (s === st && s.memoria.ok && s.memoria.ambito === contexto.ambito) {
            const quitar = new Set(puestos.map((x) => `${x.poner.proveedor}|${x.poner.exacta}|`));
            s.memoria.lista = [...s.memoria.lista.filter((x) => !quitar.has(`${x.proveedor}|${x.exacta}|`)), ...puestos.map((x) => x.poner)];
          }
          for (const x of puestos) { const fila = s.filas.get(x.grupo); if (fila) fila.origen.vistos[x.poner.exacta] = [x.poner.id]; }
          const enConflicto = new Map();
          for (const k of r.conflictos) {
            if (!enConflicto.has(k.grupo)) enConflicto.set(k.grupo, []);
            enConflicto.get(k.grupo).push(k);
          }
          for (const [grupo, lista] of enConflicto) {
            const fila = s.filas.get(grupo);
            if (!fila) continue;
            const actuales = [...new Map(lista.flatMap((k) => k.actuales).map(recuerdoLimpio).filter(Boolean).map((x) => [claveNombre(x.nombre), x])).values()];
            for (const k of lista) fila.origen.vistos[k.exacta] = k.actuales.map((x) => x.id); // lo vigente: elegir ahora es una decisión sobre ESTO
            const otros = actuales.filter((x) => claveNombre(x.nombre) !== claveNombre(fila.propuesta));
            Object.assign(fila, { estado: "revisar", fuente: "memoria", elegida: false,
              opciones: [{ nombre: fila.propuesta }, ...otros.map((x) => ({ nombre: x.nombre }))],
              nota: `Aplicado al borrador como «${fila.propuesta}», pero no se recordó: desde tu revisión, lo confirmado para esta misma foto con ${quien(contexto.proveedor)} cambió${otros.length ? ` (ahora: ${citar(otros)})` : ""}. Elige cuál recordar.` });
          }
          if (guardados.size) memoria.push(`Se recuerdan para estas fotos con ${ctx.nombreProveedor(contexto.proveedor)}.`);
          if (enConflicto.size) memoria.push(`${enConflicto.size === 1 ? "1 color no se recordó" : `${enConflicto.size} colores no se recordaron`}: lo confirmado para su foto cambió desde tu revisión (en otra pestaña o al importar una memoria). Elige qué nombre recordar en su fila «Por revisar».`);
          if (guardados.size) ctx.alRecordar?.(); // «Exportar memoria» ya tiene algo que exportar
        } catch { memoria.push("No se pudieron recordar en este navegador (el borrador sí cambió)."); }
      }
      if (sinLeer.length) memoria.push(`${sinLeer.length === 1 ? "1 nombre no se recordó" : `${sinLeer.length} nombres no se recordaron`}: no pudimos leer los nombres confirmados, así que no se sustituyó ninguno. Vuelve a buscar cuando se puedan leer.`);
      if (aplicadas.length && !contexto.proveedor) memoria.push("Con el Perfil general no se recuerdan, para no mezclar proveedores.");
      if (s !== st) return;
      const partes = [];
      if (aplicadas.length) partes.push(`${aplicadas.length === 1 ? "Nombre aplicado a 1 color" : `Nombres aplicados a ${aplicadas.length} colores`} del borrador. El inventario no cambia hasta guardar el lote.${memoria.length ? ` ${memoria.join(" ")}` : ""}`);
      if (omitidas.length) partes.push(`Sin aplicar: ${omitidas.join("; ")}.`);
      const conAviso = omitidas.length || sinLeer.length || memoria.some((t) => /no se record|No se pudieron/.test(t));
      s.aviso = { tipo: conAviso ? "aviso" : "ok", texto: partes.join(" ") };
      repintar({ foco: "#imp-sugerir-aviso" });
    }

    // ---------------------------------------------------------------- pintar
    const ETIQUETA = { sugerencia: "Sugerencia", confirmado: "Confirmado", revisar: "Por revisar", pendiente: "En espera", analizando: "Analizando…" };
    const FUENTE = {
      mensaje: "Escrito en el mensaje del proveedor",
      memoria: (p) => `Confirmado antes con ${quien(p)} para esta misma foto`,
      imagen: "Análisis de la foto en este navegador (aproximado)"
    };
    function pintarAlcance(s) {
      const caja = nodo("fieldset", "importador-sugerir-alcance");
      caja.append(nodo("legend", "", "¿Dónde buscar?"));
      const activa = ctx.fichaActiva();
      const opcion = (valor, texto) => {
        const l = nodo("label", "casilla");
        const r = nodo("input");
        r.type = "radio";
        r.name = "imp-sugerir-alcance";
        r.id = `imp-sugerir-alcance-${valor}`;
        r.value = valor;
        r.checked = s.alcance === valor;
        r.dataset.sug = "alcance";
        desactivar(r, enCurso());
        l.append(r, nodo("span", "", texto));
        return l;
      };
      caja.append(opcion("actual", activa ? `Solo la ficha actual (Ficha ${ctx.numero(activa)} · ${ctx.etiquetaFicha(activa)} · ${plural(activa.colores.length, "color", "colores")})` : "Solo la ficha actual"),
        opcion("elegidas", "Las fichas que elijas"));
      if (s.alcance === "elegidas") {
        const lista = nodo("ul", "importador-sugerir-fichas");
        lista.id = "imp-sugerir-fichas";
        lista.setAttribute("aria-label", "Fichas en las que buscar");
        for (const f of s.lote.fichas) {
          const li = nodo("li");
          const l = nodo("label", "casilla");
          const k = nodo("input");
          k.type = "checkbox";
          k.id = `imp-sugerir-ficha-${f.clave}`;
          k.checked = s.elegidas.has(f.clave);
          desactivar(k, enCurso() || !ctx.editable(f));
          k.dataset.sug = "ficha";
          k.dataset.ficha = f.clave;
          l.append(k, nodo("span", "", `Ficha ${ctx.numero(f)} · ${ctx.etiquetaFicha(f)} · ${plural(f.colores.length, "color", "colores")}${ctx.editable(f) ? "" : " · guardada"}`));
          li.append(l);
          lista.append(li);
        }
        const botones = nodo("div", "importador-sugerir-botones");
        botones.append(boton("Elegir todas", "sug-todas-fichas", "boton boton-texto boton-mini"), boton("Ninguna", "sug-ninguna-ficha", "boton boton-texto boton-mini"));
        const n = fichasDelAlcance().length;
        caja.append(lista, botones, nodo("p", "campo-ayuda", `${plural(n, "ficha elegida", "fichas elegidas")}. Solo se busca en ellas; las demás no se tocan.`));
      }
      return caja;
    }
    function textoMemoria(s) {
      const p = ctx.proveedor();
      if (!p) return "Con el Perfil general no se usan ni se guardan nombres confirmados (para no mezclar proveedores). Elige un perfil de proveedor para recordarlos.";
      if (s.memoria.ok === false) return "No pudimos leer los nombres confirmados de este navegador: no se usan en esta búsqueda (no es lo mismo que no tener ninguno).";
      if (s.memoria.ok === null) return `Se consultan los nombres que ya confirmaste con ${ctx.nombreProveedor(p)} para las mismas fotos.`;
      const n = s.memoria.lista.filter((r) => r.proveedor === p).length;
      return `${n ? `${plural(n, "foto", "fotos")} con nombre confirmado` : "Todavía no hay fotos con nombre confirmado"} para ${ctx.nombreProveedor(p)} en este navegador.`;
    }
    /* La miniatura de la fila. Con foto es UN botón (imagen completa + «Ampliar foto» debajo, fuera de la imagen) que la abre en el
       visor (solo muestra; también mientras se guarda: importador.js trata «sug-ampliar» como presentación). Nada se superpone a la foto.
       Sin foto, solo lo dice: no ofrece una ampliación que falle. */
    function pintarMiniatura(f, c, i) {
      const foto = principal(c);
      if (!foto?.vistaPrevia) {
        const vacia = nodo("span", "importador-sugerir-miniatura");
        const marco = nodo("span", "importador-sugerir-marco");
        marco.append(nodo("span", "importador-color-sinfoto", "Sin foto"));
        vacia.append(marco);
        return vacia;
      }
      const nombre = c.color.trim();
      const b = boton("", "sug-ampliar", "importador-sugerir-miniatura importador-sugerir-ampliar", { color: c.clave });
      b.id = `imp-sugerir-${c.clave}-ampliar`;
      b.setAttribute("aria-label", `Ampliar la foto del color ${i + 1}${nombre ? ` («${nombre}»)` : ""} de la ficha ${ctx.numero(f)}`);
      b.setAttribute("aria-haspopup", "dialog");
      const marco = nodo("span", "importador-sugerir-marco");
      const img = nodo("img");
      img.src = foto.vistaPrevia;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      marco.append(img);
      b.append(marco, nodo("span", "importador-sugerir-leyenda", "Ampliar foto"));
      return b;
    }
    /* Abre en el visor la MISMA foto de la miniatura, con su mejor resolución disponible: los bytes optimizados de la foto
       (los que se subirán) o, si ya se subió, su dirección. No cambia nada del asistente ni del lote. */
    function ampliar(clave) {
      const ref = ctx.colorDe(clave);
      const foto = ref ? principal(ref.color) : null;
      const visor = window.GamaTallaVisorFoto;
      if (!foto?.vistaPrevia || !visor) return;
      const { ficha: f, color: c } = ref;
      const i = f.colores.indexOf(c);
      const nombre = c.color.trim();
      const volver = `imp-sugerir-${clave}-ampliar`;
      visor.abrir({
        blob: foto.blob instanceof Blob ? foto.blob : null,
        url: foto.vistaPrevia,
        titulo: `Ficha ${ctx.numero(f)} · Color ${i + 1}${nombre ? ` · ${nombre}` : ""}`,
        detalle: ctx.etiquetaFicha(f),
        alt: `Foto del color ${i + 1}${nombre ? ` («${nombre}»)` : ""} de la ficha ${ctx.numero(f)}`,
        // Al cerrar, el foco vuelve a la miniatura (o a la que la sustituyó si el asistente se repintó).
        volver: () => document.getElementById(volver) || document.querySelector("#imp-sugerir > summary")
      });
    }
    function pintarFila(fila) {
      const ref = ctx.colorDe(fila.color);
      if (!ref) return null;
      const { ficha: f, color: c } = ref;
      const i = f.colores.indexOf(c);
      // Una propuesta obtenida con otro proveedor o sesión se ve, pero no se elige ni se aplica hasta volver a buscar.
      const caduca = fila.estado !== "confirmado" && !vigente(fila);
      const estadoVisto = caduca ? "revisar" : fila.estado;
      const li = nodo("li", `importador-sugerir-fila es-${estadoVisto}${caduca ? " es-caduca" : ""}`);
      li.id = `imp-sugerir-${c.clave}`;
      const mini = pintarMiniatura(f, c, i);
      const datos = nodo("div", "importador-sugerir-datos");
      const cabeza = nodo("p", "importador-sugerir-cabeza");
      cabeza.append(nodo("span", "importador-sugerir-color", `Color ${i + 1} · ${c.color.trim() ? `ahora «${c.color.trim()}»` : "sin nombre"}`), nodo("span", `importador-chip es-${estadoVisto}`, ETIQUETA[estadoVisto] || ""));
      datos.append(cabeza);
      const abajo = nodo("div", "importador-sugerir-abajo");
      if (fila.fuente && fila.estado !== "confirmado") { const fu = FUENTE[fila.fuente]; datos.append(nodo("p", "importador-sugerir-fuente", typeof fu === "function" ? fu(fila.origen?.proveedor) : fu)); }
      const editableFila = ["sugerencia", "revisar"].includes(fila.estado) && ctx.editable(f);
      if (editableFila) {
        const fila1 = nodo("div", "importador-sugerir-editar");
        const elegir = nodo("label", "casilla importador-sugerir-elegir");
        const k = nodo("input");
        k.type = "checkbox";
        k.id = `imp-sugerir-${c.clave}-elegir`;
        k.checked = fila.elegida && !caduca;
        desactivar(k, caduca || !String(fila.propuesta).trim());
        k.dataset.sug = "elegir";
        k.dataset.color = c.clave;
        elegir.append(k, nodo("span", "", "Elegir"));
        const caja = nodo("div", "campo importador-sugerir-nombre");
        const label = nodo("label", "", "Nombre propuesto");
        label.htmlFor = `imp-sugerir-${c.clave}-nombre`;
        const entrada = nodo("input", "campo-mayus");
        entrada.type = "text";
        entrada.id = label.htmlFor;
        entrada.value = fila.propuesta;
        entrada.maxLength = NOMBRE_MAX;
        entrada.autocomplete = "off";
        entrada.placeholder = "Ej.: BLANCO / AZUL";
        entrada.dataset.sug = "nombre";
        entrada.dataset.color = c.clave;
        caja.append(label, entrada);
        fila1.append(elegir, caja);
        abajo.append(fila1);
        if (fila.opciones.length && !caduca) {
          const opciones = nodo("div", "importador-sugerir-botones");
          for (const o of fila.opciones) opciones.append(boton(`Usar «${o.nombre}»`, "sug-opcion", "boton boton-secundario boton-mini", { color: c.clave, nombre: o.nombre }));
          abajo.append(opciones);
        }
      } else if (fila.estado === "confirmado") datos.append(nodo("p", "importador-sugerir-fuente", `«${fila.propuesta}»`));
      if (caduca) {
        const a = contextoActual();
        const sesion = fila.origen?.ambito !== a.ambito ? " en otra sesión" : "";
        abajo.append(nodo("p", "campo-ayuda importador-sugerir-caduca", `Se buscó con ${quien(fila.origen?.proveedor)}${sesion}; ahora es ${quien(a.proveedor)}. No se aplica ni se recuerda hasta volver a buscar (lo que escribiste se conserva).`));
      } else if (fila.nota) abajo.append(nodo("p", "campo-ayuda", fila.nota));
      li.append(mini, datos);
      if (abajo.childElementCount) li.append(abajo);
      return li;
    }
    /* Resultados del ALCANCE ACTUAL: solo sus fichas se ven, se cuentan, se eligen y se aplican. Las propuestas de otras
       fichas (de una búsqueda anterior) se conservan, pero no se muestran ni se aplican hasta volver a incluirlas. */
    function pintarResultados(s) {
      const caja = nodo("div", "importador-sugerir-resultados");
      caja.id = "imp-sugerir-resultados";
      const dentro = claves(fichasDelAlcance());
      const porFicha = new Map();
      let fuera = new Set();
      for (const fila of s.filas.values()) {
        const f = s.lote.fichas.find((x) => x.clave === fila.ficha);
        if (!f || !f.colores.some((c) => c.clave === fila.color)) continue;
        if (!dentro.has(f.clave)) { if (fila.estado !== "confirmado") fuera.add(f.clave); continue; }
        if (!porFicha.has(f)) porFicha.set(f, []);
        porFicha.get(f).push(fila);
      }
      fuera = fuera.size;
      if (fuera) caja.append(nodo("p", "campo-ayuda importador-sugerir-fuera", `Hay propuestas de ${plural(fuera, "ficha", "fichas")} fuera del alcance actual: se conservan, pero no se muestran ni se aplican. Para verlas, cambia «¿Dónde buscar?».`));
      if (!porFicha.size) return caja;
      const caducas = [...porFicha.values()].flat().filter((x) => x.estado !== "confirmado" && !vigente(x)).length;
      if (caducas) {
        const a = nodo("p", "importador-sugerir-aviso es-aviso", `${caducas === 1 ? "1 propuesta se obtuvo" : `${caducas} propuestas se obtuvieron`} con otro proveedor o sesión: no se pueden aplicar. Vuelve a buscar con ${quien(ctx.proveedor())}.`);
        a.id = "imp-sugerir-caducas";
        caja.append(a);
      }
      for (const f of s.lote.fichas) {
        const filas = porFicha.get(f);
        if (!filas) continue;
        const grupo = nodo("section", "importador-sugerir-grupo");
        const cab = nodo("div", "importador-sugerir-grupo-cabecera");
        const h = nodo("h4", "", `Ficha ${ctx.numero(f)} · ${ctx.etiquetaFicha(f)}`);
        h.id = `imp-sugerir-grupo-${f.clave}`;
        grupo.setAttribute("aria-labelledby", h.id);
        cab.append(h);
        if (ctx.fichaActiva() !== f) {
          const ir = boton("Ir a la ficha", "ficha-activa", "boton boton-texto boton-mini", { ficha: f.clave });
          ir.setAttribute("aria-label", `Ir a la ficha ${ctx.numero(f)}`);
          cab.append(ir);
        }
        const ul = nodo("ul", "importador-sugerir-filas");
        const orden = (x) => f.colores.findIndex((c) => c.clave === x.color);
        for (const fila of filas.sort((a, b) => orden(a) - orden(b))) { const li = pintarFila(fila); if (li) ul.append(li); }
        grupo.append(cab, ul);
        caja.append(grupo);
      }
      const elegibles = filasDelAlcance(s).filter(elegible);
      const elegidas = elegibles.filter((x) => x.elegida).length;
      const acciones = nodo("div", "importador-sugerir-acciones");
      const todas = boton("Elegir todas las sugerencias", "sug-elegir-todas", "boton boton-secundario boton-compacto");
      desactivar(todas, !elegibles.some((x) => x.estado === "sugerencia" && !x.elegida));
      const ninguna = boton("Quitar la elección", "sug-elegir-ninguna", "boton boton-texto boton-compacto");
      desactivar(ninguna, !elegidas);
      const aplicarB = boton(`Aplicar elegidas (${elegidas})`, "sug-aplicar", "boton boton-principal boton-compacto");
      aplicarB.id = "imp-sugerir-aplicar";
      desactivar(aplicarB, !elegidas);
      acciones.append(todas, ninguna, aplicarB);
      caja.append(acciones, nodo("p", "campo-ayuda", "Aplicar solo cambia el nombre en el borrador del lote, y solo en las fichas del alcance actual (el tono del círculo y «Círculo / Foto» no cambian). Los nombres corregidos a mano no se sustituyen. Con un proveedor, además se recuerda para la misma foto, salvo si su memoria no se pudo leer o cambió desde tu revisión (entonces se avisa)."));
      return caja;
    }
    function pintar() {
      const s = estado();
      const sec = nodo("details", "editor-seccion importador-sugerir");
      sec.id = "imp-sugerir";
      sec.open = s.abierto;
      const resumen = nodo("summary", "importador-ajustes-resumen");
      resumen.append(nodo("span", "importador-ajustes-titulo", "Sugerir colores"),
        nodo("span", "importador-ajustes-pista", "Nombres de color para la ficha actual o las fichas que elijas. Nada cambia hasta que lo apliques."));
      sec.append(resumen);
      if (!s.abierto) return sec;
      sec.append(nodo("p", "campo-ayuda", "Para cada color se busca, en este orden: el color escrito en el mensaje del proveedor; un nombre que ya confirmaste para exactamente la misma foto con este proveedor; y, solo para fotos sin color en el texto, un análisis aproximado de la foto hecho en este navegador (no se envía a nadie). Si no hay un nombre claro, queda «Por revisar»."),
        pintarAlcance(s), nodo("p", "campo-ayuda importador-sugerir-memoria", textoMemoria(s)));
      const barra = nodo("div", "importador-sugerir-barra");
      const t = s.trabajo;
      if (enCurso()) {
        const progreso = nodo("progress");
        progreso.max = Math.max(1, t.total);
        progreso.value = t.hechos;
        progreso.setAttribute("aria-label", "Progreso del análisis");
        const detenerB = boton("Detener", "sug-detener", "boton boton-secundario boton-compacto");
        detenerB.id = "imp-sugerir-detener";
        barra.append(progreso, detenerB);
      } else {
        const n = fichasDelAlcance().filter(ctx.editable).reduce((k, f) => k + f.colores.length, 0);
        const buscarB = boton(n ? `Buscar sugerencias (${plural(n, "color", "colores")})` : "Buscar sugerencias", "sug-buscar", "boton boton-secundario boton-compacto");
        buscarB.id = "imp-sugerir-buscar";
        barra.append(buscarB);
      }
      const vivo = nodo("p", "importador-sugerir-estado");
      vivo.id = "imp-sugerir-estado";
      vivo.setAttribute("role", "status");
      vivo.textContent = enCurso() ? (t.total ? `Analizando fotos: ${t.hechos} de ${t.total}.` : "Buscando en los mensajes y en la memoria…") : "";
      barra.append(vivo);
      sec.append(barra);
      if (s.aviso) {
        const a = nodo("p", `importador-sugerir-aviso es-${s.aviso.tipo}`, s.aviso.texto);
        a.id = "imp-sugerir-aviso";
        a.tabIndex = -1;
        sec.append(a);
      }
      sec.append(pintarResultados(s));
      return sec;
    }
    // Repinta el asistente sin perder el foco ni lo que se está escribiendo.
    function repintar({ foco = "" } = {}) {
      pendiente = false;
      const actual = document.getElementById("imp-sugerir");
      if (!actual) return;
      const activo = document.activeElement;
      const id = activo && actual.contains(activo) ? activo.id : "";
      const seleccion = id && typeof activo.selectionStart === "number" ? [activo.selectionStart, activo.selectionEnd] : null;
      actual.replaceWith(pintar());
      const destino = (foco && document.querySelector(foco)) || (id && document.getElementById(id)) || null;
      if (destino) {
        destino.focus({ preventScroll: true });
        if (seleccion && destino.id === id) { try { destino.setSelectionRange(...seleccion); } catch { /* no es un campo de texto */ } }
      } else if (id) document.getElementById("imp-sugerir")?.querySelector("summary")?.focus({ preventScroll: true });
    }
    let pendiente = false;
    function repintarLuego() {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => { if (pendiente) repintar(); });
    }

    // ---------------------------------------------------------------- eventos (los reparte importador.js)
    function alClic(accion, b) {
      const s = estado();
      if (accion === "sug-ampliar") { ampliar(b.dataset.color); return true; } // solo muestra
      if (accion === "sug-buscar") { buscar(); return true; }
      if (accion === "sug-detener") { detener(); return true; }
      if (accion === "sug-aplicar") { aplicar(); return true; }
      if (accion === "sug-todas-fichas") { for (const f of s.lote.fichas) if (ctx.editable(f)) s.elegidas.add(f.clave); repintar(); return true; }
      if (accion === "sug-ninguna-ficha") { s.elegidas.clear(); repintar(); return true; }
      // Elegir y quitar, como aplicar: solo en las fichas del alcance actual (y solo propuestas vigentes).
      if (accion === "sug-elegir-todas") { for (const x of filasDelAlcance(s)) if (x.estado === "sugerencia" && elegible(x)) x.elegida = true; repintar(); return true; }
      if (accion === "sug-elegir-ninguna") { for (const x of filasDelAlcance(s)) x.elegida = false; repintar(); return true; }
      if (accion === "sug-opcion") {
        const fila = s.filas.get(b.dataset.color);
        if (fila && vigente(fila)) Object.assign(fila, { propuesta: b.dataset.nombre, editado: true, elegida: true });
        repintar({ foco: `#imp-sugerir-${b.dataset.color}-nombre` });
        return true;
      }
      return false;
    }
    // Escribir o marcar dentro del asistente. true si era suyo.
    function alEscribir(n) {
      const tipo = n.dataset?.sug;
      if (!tipo) return false;
      const s = estado();
      if (tipo === "alcance") { if (!enCurso()) s.alcance = n.value === "elegidas" ? "elegidas" : "actual"; repintar(); return true; }
      if (tipo === "ficha") { if (n.checked) s.elegidas.add(n.dataset.ficha); else s.elegidas.delete(n.dataset.ficha); repintar(); return true; }
      const fila = s.filas.get(n.dataset.color);
      if (!fila) return true;
      if (tipo === "elegir") { fila.elegida = n.checked; repintar(); return true; }
      if (tipo === "nombre") {
        fila.propuesta = n.value.slice(0, NOMBRE_MAX);
        fila.editado = true;
        fila.elegida = Boolean(fila.propuesta.trim());
        // Solo se actualizan la casilla y el botón (repintar mientras se escribe movería el cursor).
        const k = document.getElementById(`imp-sugerir-${fila.color}-elegir`);
        if (k) { k.checked = fila.elegida; desactivar(k, !fila.propuesta.trim()); }
        const n2 = elegidasDelAlcance(s).length;
        const ap = document.getElementById("imp-sugerir-aplicar");
        if (ap) { ap.textContent = `Aplicar elegidas (${n2})`; desactivar(ap, !n2); }
        return true;
      }
      return true;
    }
    function alAlternar(el) {
      if (el.id !== "imp-sugerir") return;
      const s = estado();
      if (s.abierto === el.open) return;
      s.abierto = el.open;
      if (el.open) repintar({ foco: "#imp-sugerir summary" });
    }
    // La ficha activa cambió: el alcance «actual» y los botones «Ir a la ficha» dependen de ella.
    function alCambiarFicha() { if (document.getElementById("imp-sugerir")?.open) repintar(); }
    // La memoria se vuelve a leer en cada búsqueda: lo que confirme otra pestaña se usa en la siguiente.
    return { pintar, repintar, alClic, alEscribir, alAlternar, alCambiarFicha };
  }

  window.GamaTallaSugerirColores = Object.freeze({ crear, claveNombre, claseDe, zonaUtil, analizarPixeles, analizarFoto, recuerdoLimpio, ajustes, NOMBRES });
})();
