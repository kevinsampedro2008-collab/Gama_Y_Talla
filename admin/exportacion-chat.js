/* Panel privado de Gama & Talla · etapa 24: leer una exportación de WhatsApp (el TXT y sus archivos).
 *
 * Solo lógica: sin pantalla, sin red y sin escrituras. La pantalla es importar-chat.js; el ZIP, leer-zip.js.
 * Expone window.GamaTallaExportacion.
 *
 * Mensajes
 *  - Encabezados «[23/11/26, 5:26:35 p. m.] Nombre: …» (iPhone), «23/11/26, 5:26 p. m. - Nombre: …» (Android) y
 *    «[5:26 p. m., 23/11/2026] Nombre: …» (copiado), con marcas Unicode de dirección y espacios especiales. Manda
 *    UN formato (el más repetido del archivo): una línea con otro, citada dentro de un mensaje, es texto.
 *  - Cada mensaje conserva su fecha y hora originales, su remitente, su texto con saltos y sus líneas tal cual.
 *  - El orden día/mes se demuestra (un número mayor que 12, o la fecha del nombre de los adjuntos); si no se
 *    puede, queda «ambiguo» y hay que confirmarlo. Nunca se usa la fecha del archivo ni la de importación.
 *
 * Archivos
 *  - Cada referencia se busca por su NOMBRE EXACTO (se admiten carpetas y otra normalización Unicode). Varios
 *    candidatos = ambiguo; ninguno = falta. El orden, la cercanía o el número de miniatura no prueban nada.
 *  - «Imagen omitida» es un hueco sin archivo: conserva su lugar y nunca recibe otra foto.
 *
 * Grupos: lo exacto (un mensaje con texto y foto) y lo propuesto (fotos seguidas sin texto y después una descripción).
 *  - PROXIMIDAD acota la propuesta: mismo remitente, mensajes SEGUIDOS (sin ninguno en medio, ni avisos), como mucho
 *    120 s entre una foto y la siguiente, 180 s de la última foto a la descripción, 10 min en total y 20 fotos.
 *  - Es una pista, no una confirmación: hasta decidir no se usa. Una foto con su propia descripción no se junta sola.
 *
 * Identidad de un mensaje (reimportaciones): SHA-256 del instante, el remitente, el texto y su turno entre los
 * iguales de ese instante. No cuentan el nombre ni el prefijo del archivo, la posición ni el nombre del ZIP, y es la
 * misma con la foto que con «imagen omitida». Es procedencia: no identifica productos ni colores.
 */
(() => {
  "use strict";

  const LIMITES = Object.freeze({
    bytesTxt: 12 * 1024 * 1024,        // el TXT de la exportación
    mensajes: 50000,
    archivos: 4000,                    // archivos que se conservan en la revisión
    bytesPdf: 40 * 1024 * 1024         // el mismo límite del lector de PDF
  });
  const PROXIMIDAD = Object.freeze({ entreFotos: 120, hastaTexto: 180, total: 600, fotos: 20 });
  const ZONAS = Object.freeze([
    ["America/Bogota", "Colombia (UTC−5)"], ["America/Caracas", "Venezuela (UTC−4)"], ["America/Guayaquil", "Ecuador, Perú o Panamá (UTC−5)"],
    ["America/Mexico_City", "México (centro)"], ["America/New_York", "Estados Unidos (este)"], ["Europe/Madrid", "España"]
  ]);

  // ------------------------------------------------------------------ texto
  const INV = String.raw`[​‎‏‪-‮⁦-⁩﻿]`;
  const RE_INV = new RegExp(INV, "gu");
  const sinInvisibles = (t) => String(t ?? "").replace(RE_INV, "");
  // Espacios especiales (duro, fino…) → espacio normal. No toca los saltos.
  const espacios = (t) => t.replace(/[   -   　]/g, " ");
  const normalTexto = (t) => espacios(sinInvisibles(t)).normalize("NFC").replace(/\s+/g, " ").trim();

  /* Bytes del TXT → { texto, codificacion, aviso }. */
  function decodificar(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b[0] === 0xff && b[1] === 0xfe) return { texto: new TextDecoder("utf-16le").decode(b), codificacion: "UTF-16", aviso: "" };
    if (b[0] === 0xfe && b[1] === 0xff) return { texto: new TextDecoder("utf-16be").decode(b), codificacion: "UTF-16", aviso: "" };
    try { return { texto: new TextDecoder("utf-8", { fatal: true }).decode(b), codificacion: "UTF-8", aviso: "" }; } catch { /* no es UTF-8 */ }
    return { texto: new TextDecoder("windows-1252").decode(b), codificacion: "Windows-1252", aviso: "El texto no está en UTF-8: revisa que las tildes y los nombres se lean bien." };
  }

  // ------------------------------------------------------------------ encabezados
  const FECHA = String.raw`(\d{1,4})([/.\-])(\d{1,2})\2(\d{1,4})`;
  const HORA = String.raw`(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap])\s*\.?\s*m\s*\.?)?`;
  const FORMATOS = [
    ["corchetes", new RegExp(String.raw`^\[\s*${FECHA}\s*,?\s+${HORA}\s*\]\s*`, "iu"), (m) => [m.slice(1, 5), m.slice(5, 9)]],
    ["copia", new RegExp(String.raw`^\[\s*${HORA}\s*,?\s+(\d{1,4})([/.\-])(\d{1,2})\6(\d{1,4})\s*\]\s*`, "iu"), (m) => [m.slice(5, 9), m.slice(1, 5)]],
    ["guion", new RegExp(String.raw`^${FECHA}\s*,?\s+${HORA}\s+[-–]\s+`, "iu"), (m) => [m.slice(1, 5), m.slice(5, 9)]]
  ];
  // Encabezado de una línea: { formato, firma, campos, hora, resto } o null. «resto» conserva sus marcas invisibles.
  function encabezado(linea) {
    const inicio = linea.replace(new RegExp(`^${INV}+`, "u"), "");
    for (const [formato, re, partes] of FORMATOS) {
      const m = re.exec(inicio);
      if (!m) continue;
      const [f, h] = partes(m);
      let horas = Number(h[0]);
      const [minutos, segundos] = [Number(h[1]), h[2] === undefined ? null : Number(h[2])];
      const ampm = h[3] ? h[3].toLowerCase() : "";
      if (minutos > 59 || (segundos ?? 0) > 59 || horas > 23 || (ampm && (horas < 1 || horas > 12))) continue;
      if (ampm) horas = (horas % 12) + (ampm === "p" ? 12 : 0);
      const dos = (n) => String(n).padStart(2, "0");
      return { formato, firma: `${formato}${segundos === null ? "" : "+s"}`, campos: [f[0], f[2], f[3]], hora: `${dos(horas)}:${dos(minutos)}:${dos(segundos ?? 0)}`, conSegundos: segundos !== null, resto: inicio.slice(m[0].length) };
    }
    return null;
  }
  const bisiesto = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
  function fechaIso(dia, mes, ano) {
    if (mes < 1 || mes > 12 || dia < 1 || dia > [31, bisiesto(ano) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1]) return null;
    return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  // Campos de fecha → AAAA-MM-DD según el orden («dma», «mda», «amd»), o null.
  function interpretar([a, b, c], orden) {
    const ano = (t) => (t.length <= 2 ? 2000 + Number(t) : Number(t));
    if (orden === "amd") return a.length === 4 ? fechaIso(Number(c), Number(b), Number(a)) : null;
    if (a.length > 2 || c.length === 3) return null;
    return orden === "mda" ? fechaIso(Number(b), Number(a), ano(c)) : fechaIso(Number(a), Number(b), ano(c));
  }

  // ------------------------------------------------------------------ adjuntos, omisiones y avisos
  const RE_ADJUNTO = new RegExp(String.raw`${INV}*<\s*(?:adjunto|archivo adjunto|attached)\s*:\s*([^<>\n]+?)\s*>`, "giu");
  const RE_ADJUNTO_ANDROID = new RegExp(String.raw`^${INV}*([^<>\n/\\]{1,200}\.[a-z0-9]{2,5})\s*\((?:archivo adjunto|file attached)\)\s*$`, "iu");
  const QUE_OMITIDO = [["imagen", "imagen|foto|image|photo"], ["video", "v[ií]deo|video"], ["gif", "gif"], ["sticker", "sticker"], ["audio", "audio"],
    ["documento", "documento|document"], ["contacto", "tarjeta de contacto|contact card"], ["multimedia", "multimedia|archivo multimedia|media"]];
  const RE_OMITIDO = new RegExp(String.raw`(^|\s|${INV})${INV}*<?\s*(${QUE_OMITIDO.map(([, p]) => `(?:${p})`).join("|")})\s+(?:omitid[oa]|omitted)\s*\.?\s*>?\s*$`, "iu");
  const claseOmitida = (t) => QUE_OMITIDO.find(([, p]) => new RegExp(`^(?:${p})$`, "iu").test(t))?.[0] || "multimedia";
  const RE_EDITADO = new RegExp(String.raw`\s*${INV}*<\s*(?:se edit[oó] este mensaje|este mensaje fue editado|this message was edited)\s*\.?\s*>`, "giu");
  const RE_ELIMINADO = /^(?:se elimin[oó] este mensaje|eliminaste este mensaje|este mensaje fue eliminado|this message was deleted|you deleted this message)\b/iu;
  const RE_SISTEMA = new RegExp([
    "cifrad[oa]s? de extremo a extremo", "end-to-end encrypted", "cre[oó] (?:el|este) grupo", "cre[oó] (?:la|esta) comunidad", "created (?:this )?group", "te añadi[oó]", "te agreg[oó]", "a[ñn]adi[oó] a\\b", "agreg[oó] a\\b", "\\badded\\b",
    "se uni[oó]", "joined using", "sali[oó] del grupo", "^.{1,60} sali[oó]\\.?$", "\\bleft$", "elimin[oó] a\\b", "cambi[oó] (?:el|la|su|de|los) (?:asunto|[ií]cono|imagen|foto|descripci[oó]n|n[uú]mero|ajustes|configuraci[oó]n|nombre)", "cambi[oó] a un n[uú]mero", "changed (?:the|this|their)",
    "fij[oó] un mensaje", "pinned a message", "c[oó]digo de seguridad", "security code", "mensajes temporales", "disappearing messages", "ahora es admin", "es administrador", "now an admin", "llamada perdida", "videollamada perdida", "missed (?:voice|video) call",
    "esperando (?:el|este) mensaje", "waiting for this message", "cuenta de empresa", "business account", "est[aá] en tus contactos", "bloqueaste a", "desbloqueaste a", "solo los (?:admins|administradores)", "solicit[oó] unirse"
  ].join("|"), "iu");

  // iPhone antepone una marca invisible a sus avisos; este se reconoce también sin ella.
  const RE_CIFRADO = /cifrad[oa]s? de extremo a extremo|end-to-end encrypted/iu;

  const CLASES = [["imagen", ["jpg", "jpeg", "png", "webp"]], ["imagen-no-admitida", ["heic", "heif", "gif", "bmp", "tif", "tiff", "avif"]], ["video", ["mp4", "mov", "3gp", "m4v", "avi", "mkv", "webm"]],
    ["audio", ["opus", "ogg", "m4a", "mp3", "aac", "wav", "amr"]], ["pdf", ["pdf"]], ["texto", ["txt"]]];
  const extension = (nombre) => (/\.([a-z0-9]{1,5})$/i.exec(String(nombre || "")) || ["", ""])[1].toLowerCase();
  const claseDe = (nombre) => { const e = extension(nombre); return CLASES.find(([, lista]) => lista.includes(e))?.[0] || "otro"; };
  // Fecha y hora que lleva el nombre de un adjunto («00003005-PHOTO-2026-11-23-17-26-35.jpg», «IMG-20261123-WA0001.jpg»).
  const fechaDelNombre = (nombre) => {
    const m = /-(\d{4})-(\d{2})-(\d{2})-\d{2}-\d{2}-\d{2}/.exec(nombre) || /^(?:IMG|VID|PTT|DOC|AUD)-(\d{4})(\d{2})(\d{2})-WA/i.exec(nombre);
    return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  };

  // Cuerpo de un mensaje → { texto, adjuntos, omitidos, editado, lrm }. Los huecos conservan su orden.
  function leerCuerpo(lineas) {
    const huecos = []; // { tipo: "adjunto" | "omitido", nombre, clase }
    const salida = [];
    let editado = false;
    lineas.forEach((cruda, i) => {
      let t = cruda;
      if (RE_EDITADO.test(t)) { editado = true; RE_EDITADO.lastIndex = 0; t = t.replace(RE_EDITADO, ""); }
      RE_EDITADO.lastIndex = 0;
      const android = RE_ADJUNTO_ANDROID.exec(t);
      if (android) { const nombre = espacios(sinInvisibles(android[1])).trim(); huecos.push({ tipo: "adjunto", nombre, clase: claseDe(nombre) }); return; }
      let hubo = false;
      t = t.replace(RE_ADJUNTO, (_, n) => { const nombre = sinInvisibles(n).trim(); huecos.push({ tipo: "adjunto", nombre, clase: claseDe(nombre) }); hubo = true; return ""; });
      const o = RE_OMITIDO.exec(t);
      // Al final de una línea: sola en ella, tras una marca de WhatsApp, o en la última línea del mensaje.
      if (o && (o.index === 0 || new RegExp(INV, "u").test(t.slice(o.index, o.index + 2)) || i === lineas.length - 1)) {
        huecos.push({ tipo: "omitido", nombre: "", clase: claseOmitida(sinInvisibles(o[2])) });
        t = t.slice(0, o.index);
        hubo = true;
      }
      const limpia = espacios(sinInvisibles(t)).replace(/\s+$/u, "");
      if (hubo && !limpia.trim()) return;
      salida.push(limpia);
    });
    while (salida.length && !salida[0].trim()) salida.shift();
    while (salida.length && !salida[salida.length - 1].trim()) salida.pop();
    return { texto: salida.join("\n").trimStart(), huecos, editado };
  }

  /* Lee el TXT. orden: "" (se deduce) o el confirmado. Devuelve
     { mensajes, formato, orden, ambiguo, prueba, conSegundos, avisos, perdidas, dias, remitentes }.
     mensaje: { id, n, linea, fecha, hora, remitente, tipo, texto, huecos, original }.
     tipo: "mensaje" | "sistema" | "eliminado". huecos: { tipo, nombre, clase, i }. */
  function analizar(texto, { orden = "" } = {}) {
    const lineas = String(texto ?? "").replace(/\r\n?/g, "\n").split("\n");
    const cuenta = new Map();
    const leidas = lineas.map((l) => encabezado(l));
    leidas.forEach((e, i) => { if (e) { const c = cuenta.get(e.firma) || { n: 0, primera: i }; c.n += 1; cuenta.set(e.firma, c); } });
    const vacio = { mensajes: [], formato: "", orden: "", ambiguo: false, prueba: "", conSegundos: false, avisos: [], perdidas: 0, dias: [], remitentes: [] };
    if (!cuenta.size) return { ...vacio, avisos: ["No se reconoce el formato: ninguna línea empieza por la fecha, la hora y el nombre de un mensaje de WhatsApp."] };
    const [firma] = [...cuenta].sort((a, b) => b[1].n - a[1].n || a[1].primera - b[1].primera)[0];
    const cabezas = leidas.map((e) => (e && e.firma === firma ? e : null));
    const campos = cabezas.filter(Boolean).map((e) => e.campos);
    // ¿Qué orden admiten TODAS las fechas?
    const sirve = (o) => campos.every((c) => interpretar(c, o));
    const posibles = ["amd", "dma", "mda"].filter(sirve);
    const avisos = [];
    if (!posibles.length) return { ...vacio, formato: firma, avisos: ["Las fechas del archivo no siguen un mismo orden (día/mes/año): no se puede leer con seguridad. Vuelve a exportar el chat."] };
    // Los nombres de los adjuntos traen la fecha completa: es una prueba independiente.
    let prueba = posibles.length === 1 ? "Solo ese orden es posible en todo el archivo." : "";
    let deducido = posibles[0];
    let ambiguo = posibles.length > 1;
    if (ambiguo) {
      const votos = { dma: 0, mda: 0 };
      cabezas.forEach((e, i) => {
        if (!e) return;
        const m = /<\s*(?:adjunto|archivo adjunto|attached)\s*:\s*([^<>\n]+?)\s*>|([^\s<>]+\.[a-z0-9]{2,5})\s*\((?:archivo adjunto|file attached)\)/iu.exec(lineas[i]);
        const f = m && fechaDelNombre(m[1] || m[2]);
        if (!f) return;
        const [d, x] = [interpretar(e.campos, "dma"), interpretar(e.campos, "mda")];
        if (d === x) return;
        if (f === d) votos.dma += 1; else if (f === x) votos.mda += 1;
      });
      if (votos.dma && !votos.mda) { deducido = "dma"; ambiguo = false; prueba = `Comprobado con la fecha del nombre de ${votos.dma === 1 ? "1 adjunto" : `${votos.dma} adjuntos`}.`; }
      else if (votos.mda && !votos.dma) { deducido = "mda"; ambiguo = false; prueba = `Comprobado con la fecha del nombre de ${votos.mda === 1 ? "1 adjunto" : `${votos.mda} adjuntos`}.`; }
      else { deducido = "dma"; prueba = "Todas las fechas valen como día/mes y como mes/día: confirma el orden."; }
    }
    const usado = orden && posibles.includes(orden) ? orden : deducido;

    const mensajes = [];
    let actual = null;
    let perdidas = 0;
    const cerrar = () => {
      if (!actual) return;
      const { e, lineaInicio, crudas } = actual;
      // «Nombre: texto». Sin dos puntos, o con un aviso conocido delante, es un mensaje del sistema.
      const primera = crudas[0];
      const m = /^([^:\n]{1,120}?):(?:\s|$)([\s\S]*)$/u.exec(e.resto);
      const nombre = m ? espacios(sinInvisibles(m[1])).replace(/^~\s*/, "").trim() : "";
      const sinNombre = !m || (nombre.length > 25 && RE_SISTEMA.test(nombre));
      const cuerpo = sinNombre ? [e.resto, ...crudas.slice(1)] : [m[2], ...crudas.slice(1)];
      const empiezaConMarca = !sinNombre && new RegExp(`^${INV}`, "u").test(m[2]);
      const { texto: limpio, huecos, editado } = leerCuerpo(cuerpo);
      let tipo = "mensaje";
      const corto = limpio.length <= 300 && limpio.split("\n").length <= 3;
      const conPrecio = /\$\s*\d/.test(limpio);
      if (sinNombre) tipo = "sistema";
      else if (!huecos.length && RE_ELIMINADO.test(limpio)) tipo = "eliminado";
      else if (!huecos.length && corto && !conPrecio && ((empiezaConMarca && !editado) || RE_CIFRADO.test(limpio))) tipo = "sistema";
      mensajes.push({ id: `m${mensajes.length + 1}`, n: mensajes.length, linea: lineaInicio + 1, fecha: interpretar(e.campos, usado), hora: e.hora,
        remitente: sinNombre ? "" : nombre, tipo, texto: limpio, huecos: huecos.map((h, i) => ({ ...h, i })), original: [primera, ...crudas.slice(1)].join("\n").replace(/\s+$/u, "") });
      actual = null;
    };
    for (const [i, l] of lineas.entries()) {
      if (cabezas[i]) {
        cerrar();
        if (mensajes.length >= LIMITES.mensajes) { avisos.push(`El chat tiene más de ${LIMITES.mensajes.toLocaleString("es-CO")} mensajes: solo se leyeron los primeros.`); break; }
        actual = { e: cabezas[i], lineaInicio: i, crudas: [l] };
      } else if (actual) actual.crudas.push(l);
      else if (l.trim()) perdidas += 1;
    }
    cerrar();
    if (perdidas) avisos.push(`${perdidas === 1 ? "1 línea está" : `${perdidas} líneas están`} antes del primer mensaje: no ${perdidas === 1 ? "pertenece" : "pertenecen"} a ninguno.`);
    // Fechas que retroceden: se conservan como están; se avisa.
    let retrocesos = 0;
    for (let i = 1; i < mensajes.length; i += 1) if (mensajes[i].fecha < mensajes[i - 1].fecha) retrocesos += 1;
    if (retrocesos) avisos.push(`${retrocesos === 1 ? "1 mensaje tiene" : `${retrocesos} mensajes tienen`} una fecha anterior a la del mensaje previo: revisa que el orden día/mes sea el correcto.`);
    const dias = new Map();
    const remitentes = new Map();
    for (const x of mensajes) {
      const d = dias.get(x.fecha) || { fecha: x.fecha, mensajes: 0, fotos: 0, omitidas: 0, pdf: 0 };
      if (x.tipo === "mensaje") d.mensajes += 1;
      for (const h of x.huecos) {
        if (h.tipo === "adjunto" && h.clase === "imagen") d.fotos += 1;
        else if (h.tipo === "omitido" && ["imagen", "multimedia"].includes(h.clase)) d.omitidas += 1;
        else if (h.tipo === "adjunto" && h.clase === "pdf") d.pdf += 1;
      }
      dias.set(x.fecha, d);
      if (x.remitente && x.tipo === "mensaje") remitentes.set(x.remitente, (remitentes.get(x.remitente) || 0) + 1);
    }
    return { mensajes, formato: firma, orden: usado, posibles, ambiguo: ambiguo && !(orden && posibles.includes(orden)), prueba, conSegundos: firma.endsWith("+s"), avisos, perdidas,
      dias: [...dias.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)), remitentes: [...remitentes].map(([nombre, n]) => ({ nombre, n })).sort((a, b) => b.n - a.n) };
  }

  // ------------------------------------------------------------------ instante (zona horaria confirmada)
  const formatos = new Map();
  function desfase(zona, ms) {
    if (!formatos.has(zona)) formatos.set(zona, new Intl.DateTimeFormat("en-CA", { timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    const p = Object.fromEntries(formatos.get(zona).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms;
  }
  // Fecha y hora del chat en su zona → instante ISO (UTC).
  function instante(fecha, hora, zona) {
    const [a, m, d] = fecha.split("-").map(Number);
    const [h, mi, s] = hora.split(":").map(Number);
    const local = Date.UTC(a, m - 1, d, h, mi, s);
    let ms = local - desfase(zona, local);
    ms = local - desfase(zona, ms);
    return new Date(ms).toISOString().slice(0, 19);
  }
  const zonaValida = (z) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return typeof z === "string" && z.length <= 60; } catch { return false; } };

  /* Identidad de procedencia de cada mensaje: { clave, laxa, iguales, instante }. sha256(texto) → hex (asíncrona).
     «laxa» (minuto y texto, sin remitente ni segundos) solo señala posibles repeticiones; nunca descarta. */
  async function identificar(mensajes, zona, sha256) {
    const codificar = new TextEncoder();
    const base = mensajes.map((m) => ({ m, instante: instante(m.fecha, m.hora, zona), texto: normalTexto(m.texto) }));
    const turnos = new Map();
    for (const x of base) {
      const k = `${x.instante}|${normalTexto(x.m.remitente).toLocaleLowerCase("es")}|${x.texto}`;
      const lista = turnos.get(k) || [];
      x.grupo = lista;
      x.turno = lista.length;
      x.k = k;
      lista.push(x);
      turnos.set(k, lista);
    }
    const salida = new Map();
    for (let i = 0; i < base.length; i += 200) {
      await Promise.all(base.slice(i, i + 200).map(async (x) => {
        const clave = await sha256(codificar.encode(`mensaje|${x.k}|${x.turno}`));
        const laxa = x.texto.length >= 8 ? await sha256(codificar.encode(`laxa|${x.instante.slice(0, 16)}|${x.texto.toLocaleLowerCase("es")}`)) : "";
        salida.set(x.m.id, { clave, laxa, iguales: x.grupo.length, turno: x.turno, instante: x.instante });
      }));
    }
    return salida;
  }

  // ------------------------------------------------------------------ archivos
  const base = (ruta) => String(ruta || "").split("/").pop();
  const ignorado = (ruta) => /(^|\/)__MACOSX\//.test(ruta) || /^(?:\.DS_Store|Thumbs\.db|desktop\.ini|\._.*)$/i.test(base(ruta));
  const limpiarNombre = (n) => sinInvisibles(n).trim();
  // Índice por nombre normalizado (NFC).
  function indexar(archivos) {
    const porNombre = new Map();
    const porMinusculas = new Map();
    for (const a of archivos) {
      const k = limpiarNombre(a.nombre).normalize("NFC");
      if (!porNombre.has(k)) porNombre.set(k, []);
      porNombre.get(k).push(a);
      const j = k.toLocaleLowerCase("es");
      if (!porMinusculas.has(j)) porMinusculas.set(j, []);
      porMinusculas.get(j).push(a);
    }
    return { porNombre, porMinusculas };
  }
  /* Archivo que corresponde a un nombre del TXT: { estado: "encontrado" | "ambiguo" | "falta", archivo, candidatos, via }.
     Encontrado solo con UN candidato. Un nombre igual salvo mayúsculas no basta: se ofrece como parecido. */
  function buscar(nombre, indice) {
    const k = limpiarNombre(nombre);
    const lista = indice.porNombre.get(k.normalize("NFC")) || [];
    if (lista.length === 1) return { estado: "encontrado", archivo: lista[0], candidatos: lista, via: lista[0].nombre === k ? "exacto" : "normalizado" };
    if (lista.length > 1) return { estado: "ambiguo", archivo: null, candidatos: lista, via: "" };
    return { estado: "falta", archivo: null, candidatos: indice.porMinusculas.get(k.normalize("NFC").toLocaleLowerCase("es")) || [], via: "" };
  }

  // ------------------------------------------------------------------ piezas (huecos de imagen) y grupos
  const esHueco = (h) => (h.tipo === "adjunto" ? ["imagen", "imagen-no-admitida"].includes(h.clase) : ["imagen", "multimedia"].includes(h.clase));
  const idPieza = (m, h) => `${m.id}-${h.i}`;
  const piezasDe = (m) => (m.tipo === "mensaje" ? m.huecos.filter(esHueco).map((h) => ({ id: idPieza(m, h), m, h })) : []);
  const segundos = (m) => Date.parse(`${m.fecha}T${m.hora}Z`) / 1000;

  /* Propone los grupos: [{ id, piezas: [idPieza], desc, propuesta: { desc, grupo, motivo } | null, origen }].
     descriptivo(m): ¿su texto describe un artículo? Lo que no es un grupo (avisos, saludos) no se pierde: queda en
     los mensajes, para consultarlo. */
  function agrupar(mensajes, descriptivo, { proximidad = PROXIMIDAD } = {}) {
    const grupos = [];
    const nuevo = (datos) => { const g = { id: `g${grupos.length + 1}`, piezas: [], desc: "", propuesta: null, origen: "exacta", ...datos }; grupos.push(g); return g; };
    let racha = null; // { mensajes, piezas } fotos seguidas sin texto
    const cerrarRacha = () => { const r = racha; racha = null; return r ? nuevo({ piezas: r.piezas.map((p) => p.id), origen: "suelta" }) : null; };
    const sigue = (m, hasta) => {
      if (!racha) return false;
      const ultimo = racha.mensajes[racha.mensajes.length - 1];
      const [t, t0, tu] = [segundos(m), segundos(racha.mensajes[0]), segundos(ultimo)];
      return m.n === ultimo.n + 1 && m.remitente === ultimo.remitente && t - tu >= 0 && t - tu <= hasta && t - t0 <= proximidad.total;
    };
    for (const m of mensajes) {
      const piezas = piezasDe(m);
      const conTexto = m.tipo === "mensaje" && Boolean(m.texto.trim());
      if (m.tipo === "mensaje" && piezas.length && !conTexto) {
        if (!(sigue(m, proximidad.entreFotos) && racha.piezas.length + piezas.length <= proximidad.fotos)) cerrarRacha();
        if (!racha) racha = { mensajes: [], piezas: [] };
        racha.mensajes.push(m);
        racha.piezas.push(...piezas);
        continue;
      }
      const describe = conTexto && (piezas.length > 0 || descriptivo(m));
      // Otros adjuntos (vídeo, PDF) y los mensajes que no describen nada cortan la racha.
      const propone = describe && !m.huecos.some((h) => !esHueco(h)) && sigue(m, proximidad.hastaTexto) && (piezas.length === 0 || descriptivo(m));
      const n = propone ? racha.piezas.length : 0;
      const rachaCerrada = cerrarRacha();
      if (!describe) continue;
      const cuantas = n === 1 ? "1 foto sin texto" : `${n} fotos sin texto`;
      if (piezas.length) {
        const g = nuevo({ piezas: piezas.map((p) => p.id), desc: m.id });
        if (propone) rachaCerrada.propuesta = { desc: m.id, grupo: g.id, motivo: `${cuantas} del mismo remitente justo antes de una foto con descripción.` };
      } else if (propone) rachaCerrada.propuesta = { desc: m.id, grupo: "", motivo: `${cuantas} del mismo remitente justo antes de esta descripción.` };
      else nuevo({ desc: m.id, origen: "texto" });
    }
    cerrarRacha();
    return grupos;
  }

  // ------------------------------------------------------------------ clasificación
  /* Etapa 24: bolsos y otros artículos de los chats reales («TOTE DIOR», «TULA LV»…). Solo aquí: el clasificador del
     PDF no cambia. La marca no decide nada (Dior, Nike o Hugo Boss también anuncian otros artículos). */
  const RE_OTROS_CHAT = /\b(LOCION(?:ES)?|SPLASH|CREMAS?|JOGGERS?|BERMUDAS?|BOXERS?|PIJAMAS?|TERMOS?|BLUSAS?|BIKERS?|BUSOS?|ACCESORIOS?|COLLAR(?:ES)?|PULSERAS?|LLAVEROS?|MOCHILAS?|CARTERAS?|TOALLAS?|JERSEYS?|ENTERIZOS?|CACHUCHAS?|TOTES?|TULAS?|BOLSAS?|BANANOS?|RINONERAS?|CANGUROS?|MALETINES?|NECESER(?:ES)?|MONEDEROS?|PASAPORTERAS?|CARTUCHERAS?|ESTUCHES?|PORTAFOLIOS?|LONCHERAS?|CLUTCH(?:ES)?|BAGS?|BACKPACKS?|WALLETS?|SOMBREROS?|BUFANDAS?|PANOLETAS?|GUANTES|CHALECOS?|ROMPEVIENTOS|FRAGANCIAS?|COLONIAS?|EAU\s+DE\s+(?:PARFUM|TOILETTE))\b/;
  /* El clasificador del PDF (clasificar) con lo propio de un chat: unas tallas numeradas SIN EU/Euro ni palabra de
     calzado también pueden ser de ropa (pantalones 28 a 38): con alguna menor de 34 quedan «por revisar». */
  function clasificar(texto, P) {
    const lineas = String(texto || "").split("\n").map((l) => l.trim()).filter(Boolean);
    const r = P.clasificar(lineas);
    const n = P.normal(lineas.join(" \n "));
    const otro = RE_OTROS_CHAT.exec(n);
    if (otro) {
      if (r.tipo === "calzado") return { tipo: "revisar", senales: [...r.senales, `«${otro[0].toLowerCase()}»`], motivo: `Señales contradictorias: ${r.senales.join(", ")} y «${otro[0].toLowerCase()}».` };
      if (r.tipo === "revisar" && !r.senales.length) return { tipo: "otro", senales: [`«${otro[0].toLowerCase()}»`], motivo: `Otro artículo: «${otro[0].toLowerCase()}».` };
    }
    if (r.tipo === "calzado" && r.senales.length === 1 && r.senales[0] === "tallas numeradas") {
      const nums = [...n.matchAll(/\bTALLAS?\b[\s:(]*((?:\d{2}(?:[.,]5)?[\s,;/-]*(?:AL|A|Y|HASTA)?[\s,;/-]*)+)/g)].flatMap((m) => m[1].match(/\d{2}/g) || []).map(Number);
      if (nums.some((x) => x < 34)) return { tipo: "revisar", senales: r.senales, motivo: "Tallas numeradas que también pueden ser de una prenda: revísala." };
    }
    return r;
  }

  window.GamaTallaExportacion = Object.freeze({
    LIMITES, PROXIMIDAD, ZONAS, decodificar, analizar, instante, zonaValida, identificar, indexar, buscar, ignorado, claseDe, extension, fechaDelNombre,
    piezasDe, idPieza, esHueco, agrupar, clasificar, sinInvisibles, normalTexto, base
  });
})();
