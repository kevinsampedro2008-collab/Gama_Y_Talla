/* Panel privado de Gama & Talla · etapa 24: «Importar chat exportado».
 *
 * Se elige una exportación de WhatsApp (ZIP, carpeta o TXT con sus archivos), se elige el periodo, se revisa qué
 * foto va con qué descripción y «Añadir al lote» incorpora SOLO lo marcado al importador de siempre. Aquí no se
 * escribe en Supabase: crear es «Guardar lote como oculto» y actualizar, «Novedades y diferencias».
 * La lectura es de exportacion-chat.js y leer-zip.js; nada sale de este navegador. Expone window.GamaTallaImportarChat.
 *
 * Datos y reglas
 *  - lote.chat (en el borrador): el TXT (una sola vez, clase «chat»), la lista de archivos (nombre, tamaño, CRC,
 *    huella), los grupos y las decisiones. NO guarda el ZIP ni sus imágenes: tras recargar se vuelven a elegir y se
 *    comprueba que sean los mismos (tamaño y, al leerlos, su huella). Las fotos añadidas al lote sí quedan en él.
 *  - Nada viene marcado. Una propuesta no confirmada, varias fotos sin decidir, un archivo ambiguo o un grupo que se
 *    sale del periodo no se pueden añadir hasta resolverlos.
 *  - Cada color añadido lleva c.chat: los mensajes de los que sale y las fotos que le faltan. Con eso se evita
 *    duplicar, se continúa una incorporación interrumpida y se completa una publicación cuando aparece su foto.
 *  - «mensajes» (IndexedDB): procedencia de cada publicación (recibida, preparada, confirmada). Preparada solo se
 *    dice mientras exista su lote, y confirmada solo con un resultado comprobado del servidor.
 */
(() => {
  "use strict";

  const RE_GRUPO = /^g\d{1,6}$/;
  const RE_PIEZA = /^m\d{1,6}-\d{1,3}$/;
  const RE_MENSAJE = /^m\d{1,6}$/;
  const RE_ARCHIVO = /^a\d{1,6}$/;
  const HEX64 = /^[0-9a-f]{64}$/;
  const RE_CLAVE_PIEZA = /^[0-9a-f]{64}#\d{1,3}$/;
  const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
  /* Este flujo es SOLO para zapatillas: lo identificado como otro artículo no está en ninguna vista ni se puede añadir;
     queda en «Excluidos», donde se puede revisar y restaurar. «Todas» = todas las que no están excluidas. */
  const VISTAS = [["calzado", "Calzado"], ["revisar", "Por revisar"], ["pendientes", "Archivos o asociaciones pendientes"], ["todas", "Todas"]];
  const ROLES = [["foto", "Otra foto del mismo color"], ["color", "Otro color de la misma zapatilla"], ["zapatilla", "Otra zapatilla"], ["fuera", "No corresponde"]];
  const PAGINA = 30;          // publicaciones que se pintan de una vez
  const MINIATURAS = 160;     // miniaturas que se conservan en memoria
  const A_LA_VEZ = 2;         // miniaturas que se preparan a la vez
  const MAX_FICHAS = 400;

  function crear(ctx) {
    const { $, nodo, boton, campo, mensaje } = ctx;
    const X = () => window.GamaTallaExportacion;
    const Z = () => window.GamaTallaZip;
    const lote = () => ctx.lote();
    const c = () => lote()?.chat || null;
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

    // ------------------------------------------------------------------ estado de esta pestaña (no se guarda)
    const transitorio = (l) => ({ lote: l, listo: false, preparando: false, error: "", lectura: null, mensajes: [], porId: new Map(), piezas: new Map(), descriptivos: new Set(), claves: new Map(),
      fuentes: new Map(), version: 0, indice: null, indiceV: -1, leyendo: null, comprobando: null, anadiendo: null, fotos: new Set(), grupos: new Set(), pregunta: null,
      // Publicación junto a la que se trabajaba (para conservar su lugar al repintar), aviso de la barra y último resultado.
      ancla: "", aviso: "", avisoClasificacion: "", resultado: null });
    let T = transitorio(null);
    /* archivo → { url, fuente }: la miniatura vale solo para la fuente con la que se leyó. Los identificadores (a1, a2…)
       se reutilizan al abrir otra exportación; la fuente (la función que abre ESE archivo) es lo que los distingue. */
    const urls = new Map();
    const haciendo = new Map(); // archivo → fuente de la miniatura que se está haciendo (no se repite el mismo trabajo)
    const visibles = new Set(); // archivos con una miniatura a la vista
    let cola = [];
    let enCurso = 0;
    let observador = null;
    // Libera todas las miniaturas y los trabajos pendientes (los que ya están leyendo se descartan al terminar).
    function soltarMiniaturas() {
      for (const e of urls.values()) URL.revokeObjectURL(e.url);
      urls.clear();
      visibles.clear();
      haciendo.clear();
      cola = [];
      observador?.disconnect();
      observador = null;
    }
    function soltar() {
      T.leyendo?.control.abort();
      T.comprobando?.control.abort();
      T.anadiendo?.control.abort();
      soltarMiniaturas();
      T = transitorio(null);
    }
    function asegurarT() {
      if (T.lote === lote()) return T;
      soltar();
      T = transitorio(lote());
      return T;
    }
    const tocar = () => { T.version += 1; };
    const ocupado = () => Boolean(T.lote && T.lote === lote() && T.anadiendo);

    function vacio() {
      return { ref: "", blob: null, nombre: "", fuente: "", huella: "", aviso: "", orden: "", confirmado: false, zona: "America/Bogota", archivos: [], siguienteArchivo: 1, rechazados: [], elegidos: {},
        rango: { desde: "", hasta: "" }, remitentes: null, grupos: [], siguiente: 1, vista: "calzado", mostrar: PAGINA, cerrar: false,
        // Publicaciones eliminadas de ESTA revisión (no se borra nada más) y las últimas eliminaciones, para deshacerlas.
        eliminados: [], deshacer: [],
        // Etapa 24: decisiones de la agrupación por modelo en ESTA revisión (ver «agrupación por modelo»).
        agrupacion: agrupacionVacia() };
    }
    const agrupacionVacia = () => ({ separadas: [], uniones: [], distintos: [], otroColor: [] });
    function estado() {
      if (!lote().chat) lote().chat = vacio();
      return lote().chat;
    }
    const abierto = () => Boolean(c());

    // ------------------------------------------------------------------ procedencia (memoria local de mensajes)
    let registro = { ambito: null, mapa: new Map(), laxas: new Map(), fotos: new Map() };
    function indexarRegistro(lista, ambito) {
      registro = { ambito, mapa: new Map(), laxas: new Map(), fotos: new Map() };
      for (const r of lista) anotarEnMapa(r);
    }
    function anotarEnMapa(r) {
      registro.mapa.set(r.id, r);
      if (r.laxa) { if (!registro.laxas.has(r.laxa)) registro.laxas.set(r.laxa, new Set()); registro.laxas.get(r.laxa).add(r.id); }
      for (const f of r.fotos || []) { if (!registro.fotos.has(f)) registro.fotos.set(f, new Set()); registro.fotos.get(f).add(r.id); }
    }
    const corto = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
    function registroLimpio(r) {
      if (!r || !HEX64.test(String(r.id))) return null;
      const lista = (v, n) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(-n) : []);
      return { id: r.id, laxa: HEX64.test(String(r.laxa)) ? r.laxa : "", instante: corto(r.instante, 20), iguales: Number.isInteger(r.iguales) && r.iguales > 0 ? r.iguales : 0, dudosa: r.dudosa === true, fotos: (Array.isArray(r.fotos) ? r.fotos : []).filter((x) => HEX64.test(String(x))).slice(0, 40),
        exportaciones: lista(r.exportaciones, 6).map((x) => ({ huella: corto(x.huella, 64), cuando: corto(x.cuando, 30) })),
        preparada: lista(r.preparada, 6).map((x) => ({ lote: corto(x.lote, 36), color: corto(x.color, 36), proveedor: corto(x.proveedor, 60), cuando: corto(x.cuando, 30) })),
        confirmada: lista(r.confirmada, 6).map((x) => ({ producto: corto(x.producto, 36), variante: corto(x.variante, 36), operacion: corto(x.operacion, 36), proveedor: corto(x.proveedor, 60), codigo: corto(x.codigo, 40), cuando: corto(x.cuando, 30) })) };
    }
    function fusionar(previo, nuevo) {
      const p = registroLimpio(previo);
      const n = registroLimpio(nuevo);
      if (!p) return n;
      const unir = (a, b, k) => [...new Map([...a, ...b].map((x) => [k(x), x])).values()].slice(-6);
      // «iguales» 0 = no se sabe (anotaciones que no vienen de leer una exportación).
      return { ...n, dudosa: p.dudosa || n.dudosa || Boolean(p.iguales && n.iguales && p.iguales !== n.iguales), iguales: n.iguales || p.iguales, instante: n.instante || p.instante, laxa: n.laxa || p.laxa, fotos: [...new Set([...p.fotos, ...n.fotos])].slice(-40), exportaciones: unir(p.exportaciones, n.exportaciones, (x) => x.huella),
        preparada: unir(p.preparada, n.preparada, (x) => `${x.lote}|${x.color}`), confirmada: unir(p.confirmada, n.confirmada, (x) => `${x.producto}|${x.variante}|${x.operacion}`) };
    }
    async function cargarRegistro() {
      const ambito = ctx.ambito();
      if (!ambito || !ctx.almacenOk()) { indexarRegistro([], ambito); return; }
      try { indexarRegistro((await ctx.almacen().leerMensajes(ambito)).map(registroLimpio).filter(Boolean), ambito); } catch { indexarRegistro([], ambito); }
    }
    // Escribe en la memoria local. false si no se pudo (nunca afecta a la revisión ni al catálogo).
    async function anotar(lista) {
      const ambito = lote()?.ambito || ctx.ambito();
      if (!lista.length) return true;
      if (!ambito || !ctx.almacenOk()) return false;
      try { await ctx.almacen().guardarMensajes(ambito, lista, { fusionar }); } catch { return false; }
      if (registro.ambito === ambito) for (const m of lista) { const r = fusionar(registro.mapa.get(m.id), m); if (r) anotarEnMapa(r); }
      return true;
    }
    const baseRegistro = (clave, k) => ({ id: clave, laxa: k?.laxa || "", instante: k?.instante || "", iguales: k?.iguales || 0,
      fotos: [], exportaciones: [], preparada: [], confirmada: [] });
    /* Resultado CONFIRMADO de una ficha (creada, o aplicada a una zapatilla existente): se anota una vez. Si la
       memoria falla, la ficha lo conserva sin anotar y se reintenta al volver a abrir el borrador. */
    async function alResultado(f, operacion = "", variante = "") {
      if (!f || f.estado !== "guardada") return;
      const cuando = new Date().toISOString();
      for (const color of f.colores) {
        const k = color.chat;
        if (!k || k.anotado) continue;
        k.resultado = k.resultado || { producto: f.aplicadaA?.producto || f.id, variante: f.aplicadaA ? variante || "" : color.id, operacion: operacion || f.ultimaOperacion || "", proveedor: k.proveedor || "", codigo: f.codigo || "", cuando };
        if (await anotar(k.mensajes.map((clave) => ({ ...baseRegistro(clave), confirmada: [k.resultado] })))) k.anotado = true;
      }
    }
    async function sincronizar() {
      for (const f of lote()?.fichas || []) if (f.estado === "guardada" && f.colores.some((x) => x.chat && !x.chat.anotado)) await alResultado(f);
    }

    // ------------------------------------------------------------------ leer la exportación
    const numeroEntero = (n) => n.toLocaleString("es-CO");
    function pintarAvance(caja = document.getElementById("imp-chat-avance")) {
      const a = T.leyendo || T.anadiendo || T.comprobando;
      if (!caja || !a) return;
      caja.querySelector("p").textContent = a.texto + (a.total ? ` ${a.hechas} de ${a.total}.` : "");
      const barra = caja.querySelector("progress");
      if (a.total) { barra.max = a.total; barra.value = a.hechas; } else barra.removeAttribute("value");
    }
    const ceder = () => new Promise((r) => setTimeout(r, 0));
    /* Etapa 24: marcas de rendimiento de «Añadir al lote» (inicio → datos → pintado → fotos), para medir con las
       herramientas del navegador. Solo quedan en esta pestaña; no se envían a ningún sitio. */
    const marca = (nombre) => { try { performance.mark(`gama-talla-anadir-${nombre}`); } catch { /* sin API de rendimiento */ } };
    const cancelado = () => Object.assign(new Error("cancelado"), { name: "AbortError" });

    // Archivos elegidos → elementos { ruta, nombre, bytes, crc, abrir } y lo que se rechaza. No descomprime nada.
    async function elementosDe(archivos, control) {
      const elementos = [];
      const rechazados = [];
      const zips = [];
      for (const archivo of archivos) {
        if (control.signal.aborted) throw cancelado();
        const ruta = String(archivo.webkitRelativePath || archivo.name || "archivo");
        if (X().ignorado(ruta)) continue;
        if (/\.zip$/i.test(archivo.name || "") || (X().claseDe(archivo.name) === "otro" && await Z().esZip(archivo))) {
          zips.push(archivo.name);
          const r = await Z().indice(archivo, { senal: control.signal });
          for (const e of r.entradas) {
            if (e.carpeta || X().ignorado(e.ruta)) continue;
            if (e.problema) { rechazados.push({ ruta: e.ruta.slice(0, 200), motivo: e.problema }); continue; }
            elementos.push({ ruta: e.ruta, nombre: X().base(e.ruta), bytes: e.bytes, crc: e.crc, abrir: (opciones) => Z().abrir(archivo, e, opciones) });
          }
        } else elementos.push({ ruta, nombre: X().base(ruta), bytes: archivo.size, crc: null, abrir: async () => archivo });
      }
      return { elementos, rechazados, zips };
    }
    async function cargar(archivos) {
      asegurarT();
      if (!X() || !Z()) { mensaje("El lector de exportaciones no se cargó. Recarga la página.", "aviso"); return; }
      if (T.leyendo || T.anadiendo || T.comprobando || ctx.ocupado()) { mensaje("Espera a que termine el proceso en curso.", "aviso"); return; }
      const lista = [...archivos].filter((a) => a instanceof Blob);
      if (!lista.length) return;
      const st = estado();
      const mio = T;
      const control = new AbortController();
      T.pregunta = null;
      T.leyendo = { control, texto: "Leyendo los archivos elegidos…", hechas: 0, total: 0 };
      st.aviso = "";
      repintar();
      let siguiente = null;
      try {
        const r = await elementosDe(lista, control);
        const txt = r.elementos.filter((e) => X().claseDe(e.nombre) === "texto");
        const candidatos = [];
        for (const e of txt) {
          if (e.bytes > X().LIMITES.bytesTxt) { r.rechazados.push({ ruta: e.ruta, motivo: `TXT de más de ${ctx.tamano(X().LIMITES.bytesTxt)}` }); continue; }
          const bytes = await (await e.abrir({ maximo: X().LIMITES.bytesTxt, senal: control.signal })).arrayBuffer();
          const d = X().decodificar(bytes);
          const leido = X().analizar(d.texto);
          candidatos.push({ e, huella: await ctx.pdf().sha256(bytes), texto: d.texto.replace(/\u0000/g, ""), aviso: d.aviso, mensajes: leido.mensajes.length, motivo: leido.avisos[0] || "", dias: leido.dias });
          await ceder();
          if (control.signal.aborted) throw cancelado();
        }
        const validos = candidatos.filter((x) => x.mensajes > 0);
        const fuente = r.zips.length ? r.zips.join(", ") : lista[0].webkitRelativePath ? `carpeta «${lista[0].webkitRelativePath.split("/")[0]}»` : plural(lista.length, "archivo elegido", "archivos elegidos");
        const datos = { ...r, fuente };
        if (validos.length === 1) siguiente = () => elegirTxt(validos[0], datos);
        else if (validos.length > 1) siguiente = () => { T.pregunta = { tipo: "txt", candidatos: validos, datos }; };
        else if (st.ref) siguiente = () => conectar(datos, "");
        else st.aviso = candidatos.length ? `No se reconoce el chat en ${candidatos.map((x) => `«${x.e.nombre}»`).join(", ")}: ${candidatos[0].motivo || "no tiene mensajes de WhatsApp"}`
          : "No hay ningún TXT con el chat entre lo elegido. Elige el ZIP exportado, la carpeta completa, o el TXT junto con sus archivos.";
      } catch (e) {
        st.aviso = e?.name === "AbortError" ? "Lectura cancelada: no se añadió nada." : e instanceof Z().ErrorZip ? e.message : `No se pudo leer lo elegido (${e?.name === "NotReadableError" || e?.name === "NotFoundError" ? "el archivo cambió o ya no está disponible" : "error inesperado"}). Vuelve a elegirlo.`;
      } finally {
        mio.leyendo = null;
      }
      if (lote()?.chat !== st || T !== mio) return;
      if (siguiente) await siguiente();
      if (lote()?.chat !== st || T !== mio) return;
      repintar();
      if (T.pregunta || st.aviso) document.getElementById(T.pregunta ? "imp-chat-pregunta" : "imp-chat-aviso")?.focus({ preventScroll: true });
    }
    // Se sabe qué TXT es el chat: se abre, se reconecta con la revisión en curso o se pregunta.
    async function elegirTxt(cand, datos) {
      const st = estado();
      T.pregunta = null;
      if (st.ref && st.huella === cand.huella) return conectar(datos, "Es la misma exportación que estabas revisando: sus archivos vuelven a estar disponibles y las decisiones se conservan.");
      if (st.ref) { T.pregunta = { tipo: "otro", cand, datos }; return; }
      return abrirChat(cand, datos);
    }
    async function abrirChat(cand, datos) {
      const st = Object.assign(estado(), vacio());
      const mio = T;
      tocar();
      // Otra exportación: sus archivos reutilizan los identificadores. Nada de la anterior (miniaturas, trabajos
      // pendientes ni la comprobación en curso) puede llegar a esta revisión.
      T.comprobando?.control.abort();
      T.comprobando = null;
      soltarMiniaturas();
      T.fuentes.clear();
      T.listo = false;
      Object.assign(st, { ref: ctx.uuid(), blob: new Blob([cand.texto], { type: "text/plain" }), nombre: cand.e.nombre.slice(0, 200), fuente: datos.fuente.slice(0, 200), huella: cand.huella, aviso: cand.aviso });
      st.rechazados = datos.rechazados.slice(0, 200);
      sumarArchivos(datos.elementos);
      await preparar();
      if (T !== mio || lote()?.chat !== st || !T.listo) return;
      ctx.guardarBorrador();
      mensaje(`Chat leído: ${plural(T.mensajes.length, "mensaje", "mensajes")}. Elige el periodo y revisa las publicaciones; nada se añadió al lote ni se guardó en Supabase.`, "ok");
      queueMicrotask(() => document.getElementById("imp-chat-resumen")?.focus({ preventScroll: true }));
      recibir();
      comprobarFotos();
    }
    /* Añade archivos a la revisión. Uno ya conocido (mismo nombre y tamaño, y CRC si los dos lo tienen) recupera su
       contenido; uno con el mismo nombre y otro tamaño es OTRO archivo: queda a la vista como ambiguo. */
    function sumarArchivos(elementos) {
      const st = estado();
      const r = { conectados: 0, nuevos: 0, distintos: [] };
      const nfc = (t) => X().sinInvisibles(t).normalize("NFC");
      const porNombre = new Map(); // con miles de archivos no se compara cada uno con todos
      const anotarNombre = (a) => { const k = nfc(a.nombre); if (!porNombre.has(k)) porNombre.set(k, []); porNombre.get(k).push(a); };
      st.archivos.forEach(anotarNombre);
      for (const e of elementos) {
        if (X().claseDe(e.nombre) === "texto") continue;
        const mismos = porNombre.get(nfc(e.nombre)) || [];
        const iguales = mismos.filter((a) => a.bytes === e.bytes && (a.crc === null || e.crc === null || a.crc === e.crc));
        const a = iguales.find((x) => x.ruta === e.ruta && !T.fuentes.has(x.id)) || iguales.find((x) => x.ruta === e.ruta) || iguales.find((x) => !T.fuentes.has(x.id));
        if (a) { if (!T.fuentes.has(a.id)) r.conectados += 1; T.fuentes.set(a.id, e.abrir); if (a.error) a.error = ""; continue; }
        // El mismo archivo suelto y dentro del ZIP: se conserva como candidato aparte (no se decide aquí).
        if (mismos.some((x) => x.bytes !== e.bytes)) r.distintos.push(e.nombre);
        if (st.archivos.length >= X().LIMITES.archivos) { if (!st.aviso) st.aviso = `La exportación trae más de ${numeroEntero(X().LIMITES.archivos)} archivos: los demás no se usan.`; break; }
        const nuevo = { id: `a${st.siguienteArchivo++}`, ruta: e.ruta.slice(0, 500), nombre: e.nombre.slice(0, 300), bytes: e.bytes, crc: e.crc, exacta: "", error: "" };
        st.archivos.push(nuevo);
        anotarNombre(nuevo);
        T.fuentes.set(nuevo.id, e.abrir);
        r.nuevos += 1;
      }
      tocar();
      return r;
    }
    function conectar(datos, texto) {
      const st = estado();
      const r = sumarArchivos(datos.elementos);
      for (const x of datos.rechazados) if (st.rechazados.length < 200 && !st.rechazados.some((y) => y.ruta === x.ruta)) st.rechazados.push(x);
      const partes = [texto, r.conectados ? `${plural(r.conectados, "archivo reconocido", "archivos reconocidos")}.` : "", r.nuevos ? `${plural(r.nuevos, "archivo nuevo", "archivos nuevos")}.` : "",
        r.distintos.length ? `Con el mismo nombre y otro contenido que el revisado (no se usan sin elegirlos): ${r.distintos.slice(0, 5).join(", ")}${r.distintos.length > 5 ? "…" : ""}.` : ""].filter(Boolean);
      mensaje(partes.join(" ") || "No había nada nuevo entre los archivos elegidos.", r.distintos.length ? "aviso" : "ok");
      ctx.guardarBorrador();
      comprobarFotos().finally(() => {
        if (c() === st && (r.conectados || r.nuevos)) {
          ctx.programar("reintentos-fotos-chat", () => ctx.actualizarReintentosChat(st.huella), 0);
        }
      });
    }

    // ------------------------------------------------------------------ preparar mensajes y grupos
    const lecturas = new Map();
    let claveLecturas = "";
    function leerTexto(t) {
      const k = `${lote()?.perfilLote}|${ctx.marcasConocidas().length}`;
      if (k !== claveLecturas) { lecturas.clear(); claveLecturas = k; }
      if (!lecturas.has(t)) {
        const r = ctx.texto().analizar(t, { marcas: ctx.marcasConocidas(), perfil: ctx.perfilLote() });
        lecturas.set(t, { ...r, clasificacion: X().clasificar(t, ctx.pdf()) });
      }
      return lecturas.get(t);
    }
    function descriptivo(m) {
      const r = leerTexto(m.texto);
      return Boolean(r.precio || r.precios.length || r.tallas.length || r.reglaTallas || r.marca || r.clasificacion.tipo !== "revisar");
    }
    async function preparar() {
      const st = c();
      const mio = T;
      if (!st?.blob || T.preparando) return;
      T.preparando = true;
      try {
        const texto = await st.blob.text();
        const lectura = X().analizar(texto, { orden: st.orden });
        if (!lectura.mensajes.length) throw new Error(lectura.avisos[0] || "El chat no tiene mensajes.");
        const claves = await X().identificar(lectura.mensajes, st.zona, (b) => ctx.pdf().sha256(b));
        await cargarRegistro();
        if (T !== mio || c() !== st) return;
        Object.assign(T, { lectura, mensajes: lectura.mensajes, porId: new Map(lectura.mensajes.map((m) => [m.id, m])), piezas: new Map(), descriptivos: new Set(), claves, error: "" });
        for (const m of lectura.mensajes) {
          for (const p of X().piezasDe(m)) T.piezas.set(p.id, p);
          if (m.tipo === "mensaje" && m.texto.trim() && !X().piezasDe(m).length && descriptivo(m)) T.descriptivos.add(m.id);
        }
        // Los grupos se proponen una vez: después mandan las marcas y correcciones de la persona (también al recuperar).
        if (!st.grupos.length) {
          st.grupos = X().agrupar(lectura.mensajes, descriptivo).map((g) => grupoNuevo(g));
          st.siguiente = st.grupos.length + 1;
        }
        normalizarGrupos();
        T.listo = true;
        nuevoPase();
        await sincronizar();
      } catch (e) {
        if (T === mio) T.error = `No se pudo recuperar el chat: ${e?.message || "error desconocido"}`;
      } finally {
        mio.preparando = false;
      }
      if (T === mio && c() === st) repintar();
    }
    const grupoNuevo = (g = {}) => ({ id: g.id || `g${estado().siguiente++}`, piezas: (g.piezas || []).map((p) => (typeof p === "string" ? { id: p, rol: "" } : p)), desc: g.desc || "", otras: g.otras || [], propuesta: g.propuesta || null,
      origen: g.origen || "manual", tipo: g.tipo || "", incluir: false, repetir: false, fuera: "", relacion: { modo: "ficha", destino: "" } });
    const grupo = (id) => c()?.grupos.find((g) => g.id === id) || null;
    const numeroG = (g) => Number(g.id.slice(1));
    const esPropia = (mid) => { const m = T.porId.get(mid); return Boolean(m && X().piezasDe(m).length && m.texto.trim()); };
    /* Ningún mensaje descriptivo ni archivo se pierde al corregir: cada imagen está en un grupo y cada descripción
       sin foto, en el grupo que la usa o en el suyo. */
    function normalizarGrupos() {
      const st = estado();
      const vistas = new Set();
      for (const g of st.grupos) {
        g.piezas = g.piezas.filter((p) => T.piezas.has(p.id) && !vistas.has(p.id) && vistas.add(p.id));
        if (g.desc && !T.porId.has(g.desc)) g.desc = "";
        g.otras = [...new Set(g.otras)].filter((m) => T.porId.has(m) && m !== g.desc);
        if (g.propuesta && (!T.porId.has(g.propuesta.desc) || !g.piezas.length)) g.propuesta = null;
        if (g.propuesta?.grupo && !st.grupos.some((x) => x.id === g.propuesta.grupo)) g.propuesta.grupo = "";
      }
      for (const id of T.piezas.keys()) if (!vistas.has(id)) st.grupos.push(grupoNuevo({ piezas: [id], desc: esPropia(id.split("-")[0]) ? id.split("-")[0] : "", origen: "suelta" }));
      st.grupos = st.grupos.filter((g) => g.piezas.length || (g.desc && !esPropia(g.desc)));
      const usadas = new Set();
      for (const g of st.grupos) if (g.piezas.length) for (const m of [g.desc, ...g.otras, g.propuesta?.desc]) if (m) usadas.add(m);
      const solas = new Set();
      st.grupos = st.grupos.filter((g) => {
        if (g.piezas.length) return true;
        if (usadas.has(g.desc) || solas.has(g.desc)) return false;
        solas.add(g.desc);
        return true;
      });
      for (const m of T.descriptivos) if (!usadas.has(m) && !solas.has(m)) st.grupos.push(grupoNuevo({ desc: m, origen: "texto" }));
      const primero = (g) => Math.min(...[...g.piezas.map((p) => T.piezas.get(p.id).m.n), ...(g.desc ? [T.porId.get(g.desc).n] : [])]);
      st.grupos.sort((a, b) => primero(a) - primero(b) || numeroG(a) - numeroG(b));
      const vivos = new Set(st.grupos.map((g) => g.id));
      for (const id of [...T.grupos]) if (!vivos.has(id)) T.grupos.delete(id);
      for (const id of [...T.fotos]) if (!T.piezas.has(id)) T.fotos.delete(id);
    }
    // Queda anotado que estas publicaciones se RECIBIERON (nada más: ni revisadas, ni preparadas, ni guardadas).
    async function recibir() {
      const st = c();
      const cuando = new Date().toISOString();
      const ids = new Set(st.grupos.flatMap((g) => [...mensajesDe(g)]).map((m) => m.id));
      const lista = [...ids].map((id) => ({ ...baseRegistro(T.claves.get(id).clave, T.claves.get(id)), exportaciones: [{ huella: st.huella, cuando }] }));
      if (!(await anotar(lista)) && ctx.almacenOk() && c() === st) { st.aviso = `${st.aviso ? `${st.aviso} ` : ""}No se pudo anotar la procedencia en este navegador: la revisión sigue, pero las repeticiones podrían no reconocerse.`; repintar(); }
    }

    // ------------------------------------------------------------------ archivos
    function indice() {
      if (T.indiceV !== T.version || !T.indice) { T.indice = X().indexar(c().archivos); T.indiceV = T.version; }
      return T.indice;
    }
    const archivo = (id) => c().archivos.find((a) => a.id === id) || null;
    /* Estado de una imagen del chat: omitida · falta · ambigua · no-admitida · error · sin-fuente (hay que volver a
       elegir la exportación) · por-comprobar · lista. */
    function estadoPieza(p) {
      const h = p.h;
      if (h.tipo === "omitido") return { estado: "omitida", texto: h.clase === "multimedia" ? "Archivo multimedia omitido: no está en la exportación" : "Imagen omitida: no está en la exportación", archivo: null, candidatos: [] };
      if (h.clase === "imagen-no-admitida") return { estado: "no-admitida", texto: `Formato no admitido (${X().extension(h.nombre).toUpperCase()}): usa JPEG, PNG o WebP`, archivo: null, candidatos: [] };
      const r = X().buscar(h.nombre, indice());
      const elegida = c().elegidos[p.id] && r.candidatos.find((a) => a.id === c().elegidos[p.id]);
      const a = r.estado === "encontrado" ? r.archivo : elegida || null;
      if (!a && r.estado === "ambiguo") return { estado: "ambigua", texto: `${r.candidatos.length} archivos con este nombre: elige cuál`, archivo: null, candidatos: r.candidatos };
      if (!a) return { estado: "falta", texto: "Referenciada, pero el archivo no está", archivo: null, candidatos: [], parecidos: r.candidatos };
      if (a.error) return { estado: "error", texto: a.error, archivo: a, candidatos: r.candidatos };
      if (!T.fuentes.has(a.id)) return { estado: "sin-fuente", texto: "Vuelve a elegir la exportación para verla", archivo: a, candidatos: r.candidatos };
      return { estado: a.exacta ? "lista" : "por-comprobar", texto: a.exacta ? "Archivo encontrado" : "Archivo encontrado (sin comprobar todavía)", archivo: a, candidatos: r.candidatos };
    }
    const disponible = (p) => ["lista", "por-comprobar"].includes(estadoPieza(p).estado);
    // Contenido de un archivo, comprobado: tamaño y, si ya se conocía, la misma huella que se revisó.
    async function contenido(a, { maximo, senal = null, imagen = true } = {}) {
      const abrir = T.fuentes.get(a.id);
      if (!abrir) throw new Error("Vuelve a elegir la exportación.");
      const blob = await abrir({ maximo, senal, tipo: "" });
      if (blob.size !== a.bytes) throw new Error("El archivo cambió desde que se revisó: vuelve a elegirlo.");
      if (blob.size > maximo) throw new Error(`Pesa ${ctx.tamano(blob.size)}; el máximo es ${ctx.tamano(maximo)}.`);
      const exacta = await ctx.pdf().sha256(await blob.arrayBuffer());
      if (a.exacta && a.exacta !== exacta) throw new Error("No es el mismo archivo que revisaste (cambió su contenido): no se usa.");
      if (imagen) {
        const firma = await ctx.fotos().firma(blob);
        if (!firma) throw new Error("No es una foto JPEG, PNG o WebP (se comprueba su contenido).");
        a.exacta = exacta;
        return new Blob([blob], { type: `image/${firma}` });
      }
      a.exacta = exacta;
      return blob;
    }
    const maximoFoto = () => ctx.fotos().LIMITES.bytesEntradaMax;
    // Comprueba de una en una las fotos que nombra el chat (contenido real y huella). Se puede cancelar.
    async function comprobarFotos() {
      const st = c();
      const mio = T;
      if (!T.listo || T.comprobando || T.leyendo || T.anadiendo) return;
      const porHacer = new Set();
      for (const p of T.piezas.values()) {
        const e = estadoPieza(p);
        if (e.estado === "por-comprobar") porHacer.add(e.archivo);
        if (e.estado === "ambigua") for (const a of e.candidatos) if (!a.exacta && !a.error && T.fuentes.has(a.id)) porHacer.add(a);
      }
      if (!porHacer.size) return;
      const control = new AbortController();
      const propio = { control, texto: "Comprobando las fotos del chat:", hechas: 0, total: porHacer.size };
      T.comprobando = propio;
      repintar();
      for (const a of porHacer) {
        if (control.signal.aborted || T !== mio || c() !== st || mio.comprobando !== propio) break;
        try { await contenido(a, { maximo: maximoFoto(), senal: control.signal }); } catch (e) {
          if (e?.name === "AbortError") break;
          a.error = String(e?.message || "No se pudo leer el archivo.").slice(0, 200);
        }
        propio.hechas += 1;
        if (T === mio && mio.comprobando === propio) pintarAvance();
        await ceder();
      }
      if (mio.comprobando !== propio) return; // se abrió otra exportación: esta comprobación ya no cuenta
      mio.comprobando = null;
      if (T !== mio || c() !== st) return;
      ctx.programar("chat", repintar, 0);
      // Huella de cada foto en la procedencia de su mensaje (para señalar fotos que se repiten en otra fecha).
      const lista = [];
      for (const m of T.mensajes) {
        const fotos = X().piezasDe(m).map((p) => estadoPieza(p).archivo?.exacta).filter(Boolean);
        if (fotos.length) lista.push({ ...baseRegistro(T.claves.get(m.id).clave, T.claves.get(m.id)), fotos });
      }
      anotar(lista);
    }

    // ------------------------------------------------------------------ miniaturas (bajo demanda)
    function pintarMini(id, alt) {
      const marco = nodo("span", "importador-chat-mini");
      if (!id || !T.fuentes.has(id)) { marco.classList.add("es-vacia"); return marco; }
      marco.dataset.mini = id;
      marco.dataset.alt = alt;
      if (urlMini(id)) ponerImagen(marco, id);
      return marco;
    }
    // La miniatura de un archivo, solo si se hizo con la fuente que tiene ahora; una de otra exportación se libera.
    function urlMini(id) {
      const e = urls.get(id);
      if (!e) return "";
      if (e.fuente === T.fuentes.get(id)) return e.url;
      URL.revokeObjectURL(e.url);
      urls.delete(id);
      return "";
    }
    function ponerImagen(marco, id) {
      if (marco.querySelector("img")) return;
      const url = urlMini(id);
      if (!url) return;
      const img = nodo("img");
      img.src = url;
      img.alt = marco.dataset.alt || "";
      img.decoding = "async";
      marco.replaceChildren(img);
    }
    function observar() {
      const marcos = document.querySelectorAll("#imp-chat [data-mini]");
      observador?.disconnect();
      visibles.clear();
      if (typeof IntersectionObserver !== "function") { marcos.forEach((m) => pedirMini(m.dataset.mini)); return; }
      observador = new IntersectionObserver((lista) => {
        for (const x of lista) {
          const id = x.target.dataset.mini;
          if (x.isIntersecting) { visibles.add(id); pedirMini(id); } else { visibles.delete(id); cola = cola.filter((y) => y !== id); }
        }
      // Se observa el área que se desplaza (la del diálogo), con margen: se preparan un poco antes de verse.
      }, { root: document.getElementById("importador-cuerpo"), rootMargin: "400px 0px" });
      marcos.forEach((m) => observador.observe(m));
    }
    function pedirMini(id) {
      if (urlMini(id)) { document.querySelectorAll(`#imp-chat [data-mini="${id}"]`).forEach((m) => ponerImagen(m, id)); return; }
      if (!cola.includes(id)) cola.push(id);
      bombear();
    }
    function bombear() {
      while (enCurso < A_LA_VEZ && cola.length) { enCurso += 1; prepararMini(cola.shift()).finally(() => { enCurso -= 1; bombear(); }); }
    }
    async function prepararMini(id) {
      const mio = T;
      const a = c() && archivo(id);
      const fuente = T.fuentes.get(id);
      if (!a || !fuente || urlMini(id) || haciendo.get(id) === fuente) return;
      haciendo.set(id, fuente);
      const vigente = () => T === mio && T.fuentes.get(id) === fuente;
      let mapa = null;
      try {
        const blob = await fuente({ maximo: maximoFoto(), tipo: "" });
        if (blob.size > maximoFoto() || !(await ctx.fotos().firma(blob))) throw new Error("no es una foto");
        mapa = await createImageBitmap(blob);
        const f = Math.min(1, 320 / Math.max(mapa.width, mapa.height));
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.max(1, Math.round(mapa.width * f));
        lienzo.height = Math.max(1, Math.round(mapa.height * f));
        lienzo.getContext("2d").drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
        const mini = await new Promise((r) => lienzo.toBlob(r, "image/jpeg", 0.78));
        lienzo.width = 0;
        // Terminó tarde: si mientras tanto se abrió otra exportación (o el archivo ya no viene de esta fuente), se descarta.
        if (!mini || !vigente() || urlMini(id)) return;
        urls.set(id, { url: URL.createObjectURL(mini), fuente });
      } catch {
        if (!vigente()) return;
        document.querySelectorAll(`#imp-chat [data-mini="${id}"]`).forEach((m) => { m.classList.add("es-error"); m.textContent = "No se pudo abrir"; });
        return;
      } finally { mapa?.close?.(); if (haciendo.get(id) === fuente) haciendo.delete(id); }
      document.querySelectorAll(`#imp-chat [data-mini="${id}"]`).forEach((m) => ponerImagen(m, id));
      // Se liberan las más antiguas que no están a la vista.
      for (const [k, e] of urls) {
        if (urls.size <= MINIATURAS) break;
        if (visibles.has(k) || k === id) continue;
        URL.revokeObjectURL(e.url);
        urls.delete(k);
        document.querySelectorAll(`#imp-chat [data-mini="${k}"]`).forEach((m) => m.replaceChildren());
      }
    }

    // ------------------------------------------------------------------ periodo, remitentes y análisis de un grupo
    const enRango = (m) => { const r = c().rango; return (!r.desde || m.fecha >= r.desde) && (!r.hasta || m.fecha <= r.hasta); };
    const deRemitente = (m) => { const r = c().remitentes; return r === null || r.includes(m.remitente); };
    const dentro = (m) => enRango(m) && deRemitente(m);
    // Mensajes de un grupo (fotos, descripción, otras y la propuesta).
    function mensajesDe(g, { propuesta = true } = {}) {
      const ids = new Set([...g.piezas.map((p) => T.piezas.get(p.id).m.id), g.desc, ...g.otras, ...(propuesta && g.propuesta ? [g.propuesta.desc] : [])].filter(Boolean));
      return [...ids].map((id) => T.porId.get(id)).sort((a, b) => a.n - b.n);
    }
    const visible = (g) => mensajesDe(g).some(dentro);
    const textoPropio = (p) => (p.m.texto.trim() ? p.m : null);
    // Texto con el que se clasifica y se titula (también el de una propuesta, solo para mostrarla).
    function mensajePrincipal(g) {
      const propia = g.piezas.map((p) => T.piezas.get(p.id)).map(textoPropio).find(Boolean);
      return T.porId.get(g.desc) || propia || (g.propuesta ? T.porId.get(g.propuesta.desc) : null);
    }
    function tipoDe(g) {
      if (g.tipo) return { tipo: g.tipo, manual: true, motivo: g.tipo === "otro" ? "Excluida a mano: no es una zapatilla." : "Corregida a mano." };
      const m = mensajePrincipal(g);
      if (!m) return { tipo: "revisar", motivo: "Sin descripción: revísala." };
      const r = leerTexto(m.texto).clasificacion;
      // Fotos sin descripción propia: orienta el texto propuesto, pero la propuesta NO queda confirmada por esto.
      if (g.propuesta && m.id === g.propuesta.desc && !g.desc) return { ...r, propuesta: true, motivo: `${r.motivo} Según la descripción propuesta, todavía sin confirmar.` };
      return r;
    }
    const excluida = (r) => r.tipo.tipo === "otro";
    const eliminada = (g) => c().eliminados.includes(g.id);
    // Colores del lote que salieron de cada mensaje y de cada foto del chat.
    function enElLote() {
      const mensajes = new Map();
      const fotos = new Map();
      const huecos = new Map();
      for (const f of lote().fichas) for (const color of f.colores) {
        if (!color.chat) { for (const x of color.fotos) if (x.chat) fotos.set(x.chat, { ficha: f, color }); continue; }
        for (const k of color.chat.mensajes) if (!mensajes.has(k)) mensajes.set(k, { ficha: f, color });
        if (color.chat.desc && !color.chat.piezas.length) mensajes.set(`desc|${color.chat.desc}`, { ficha: f, color });
        for (const x of color.fotos) if (x.chat) fotos.set(x.chat, { ficha: f, color });
        for (const k of [...color.chat.faltan, ...color.chat.omitidas]) huecos.set(k, { ficha: f, color });
      }
      return { mensajes, fotos, huecos };
    }
    const clavePieza = (p) => `${T.claves.get(p.m.id).clave}#${p.h.i}`;
    const clave = (mid) => T.claves.get(mid)?.clave || "";
    /* Qué crea un grupo: [{ colores: [{ piezas, propia, desc }] }] y lo que falta por decidir. La primera foto abre la
       zapatilla; las demás son lo que se haya decidido para cada una. */
    function estructura(g) {
      const excluir = g.fuera === "excluir";
      const usables = g.piezas.filter((x) => x.rol !== "fuera").map((x) => ({ x, p: T.piezas.get(x.id) })).filter(({ p }) => !excluir || enRango(p.m));
      const desc = g.desc && (!excluir || enRango(T.porId.get(g.desc))) ? T.porId.get(g.desc) : null;
      const fichas = [];
      const sinDecidir = [];
      let color = null;
      usables.forEach(({ x, p }, i) => {
        const rol = i === 0 ? "zapatilla" : g.relacion.modo === "foto" ? "foto" : x.rol;
        if (!rol) { sinDecidir.push(p); return; }
        if (rol === "zapatilla") fichas.push({ colores: [] });
        if (rol !== "foto") { color = { piezas: [], propia: textoPropio(p) }; fichas[fichas.length - 1].colores.push(color); }
        color.piezas.push(p);
      });
      if (!usables.length && desc) fichas.push({ colores: [{ piezas: [], propia: null }] });
      return { fichas, sinDecidir, desc, usables: usables.map((y) => y.p) };
    }
    // Color del lote que ya corresponde a un color de la revisión (o null).
    function existente(color, desc, primero, L) {
      for (const p of color.piezas) { const k = clavePieza(p); const r = L.fotos.get(k) || L.huecos.get(k); if (r) return r; }
      if (primero && desc) { const r = L.mensajes.get(`desc|${clave(desc.id)}`); if (r) return r; }
      return null;
    }
    /* Todo lo que hay que saber de un grupo para pintarlo y añadirlo. «bloqueos»: por qué no se puede añadir. */
    /* «conjunto»: ids de las publicaciones que se van a añadir juntas (p. ej. la selección). Una relación con otra
       publicación vale si esa está en el lote o en el conjunto; sin conjunto, si está marcada «Incluir en el lote». */
    /* «propio»: como ficha propia, sin su agrupación por modelo (para decidir quién abre la ficha del modelo). */
    function analisis(g, L = enElLote(), conjunto = null, { propio = false } = {}) {
      const e = estructura(g);
      const R = propio ? g.relacion : rel(g, conjunto, L);
      const cl = propio ? null : modelos().porGrupo.get(g.id) || null;
      const r = { g, e, L, R, modelo: cl && cl.miembros.length > 1 ? cl : null, tipo: tipoDe(g), fuera: mensajesDe(g).filter((m) => !enRango(m)), avisos: [], bloqueos: [], procedencia: [], repetida: false, nuevosColores: 0, nuevasFichas: 0, fotos: 0, hecho: false, guardada: false, completar: 0, faltantes: 0, ambiguas: 0, sinFuente: 0, incompleto: false };
      if (g.propuesta) r.bloqueos.push("Decide si la descripción propuesta corresponde a estas fotos.");
      if (r.fuera.length && !g.fuera) r.bloqueos.push("Decide qué hacer con lo que está fuera del periodo elegido.");
      if (e.sinDecidir.length) r.bloqueos.push(`Decide qué ${e.sinDecidir.length === 1 ? "es la foto" : "son las fotos"} sin clasificar (${e.sinDecidir.length}): otra vista, otro color u otra zapatilla.`);
      for (const p of e.usables) {
        const s = estadoPieza(p).estado;
        const k = clavePieza(p);
        const ya = L.fotos.has(k);
        if (ya) continue;
        if (s === "ambigua") r.ambiguas += 1;
        else if (s === "sin-fuente") r.sinFuente += 1;
        else if (["omitida", "falta", "no-admitida", "error"].includes(s)) r.faltantes += 1;
      }
      if (r.ambiguas) r.bloqueos.push(`${plural(r.ambiguas, "foto tiene varios archivos posibles", "fotos tienen varios archivos posibles")}: elige cuál o quítala.`);
      if (r.sinFuente) r.bloqueos.push("Vuelve a elegir la exportación: este navegador no guarda sus fotos.");
      let pendiente = false;
      let hechos = 0;
      let total = 0;
      for (const f of e.fichas) {
        let nuevos = 0;
        f.colores.forEach((color, i) => {
          total += 1;
          const ya = existente(color, e.desc, i === 0 && f === e.fichas[0], L);
          const nuevas = color.piezas.filter((p) => disponible(p) && !L.fotos.has(clavePieza(p)));
          if (ya && !(g.repetir && !ctx.editable(ya.ficha))) {
            hechos += 1;
            const lleno = ya.color.fotos.length >= ctx.fotos().LIMITES.fotosPorColor;
            if (nuevas.length && !ctx.editable(ya.ficha)) r.guardada = true;
            else if (nuevas.length && lleno) r.avisos.push(`Su color ya tiene el máximo de ${ctx.fotos().LIMITES.fotosPorColor} fotos: ${plural(nuevas.length, "foto queda", "fotos quedan")} sin añadir.`);
            else if (nuevas.length) { r.completar += nuevas.length; r.fotos += nuevas.length; pendiente = true; }
            return;
          }
          nuevos += 1;
          r.fotos += g.repetir ? color.piezas.filter(disponible).length : nuevas.length;
          pendiente = true;
        });
        r.nuevosColores += nuevos;
        if (nuevos && nuevos === f.colores.length) r.nuevasFichas += 1;
      }
      if (R.modo === "foto") { r.nuevasFichas = 0; r.nuevosColores = 0; } else if (R.modo === "color" && r.nuevasFichas) r.nuevasFichas -= 1;
      r.enLote = hechos > 0;
      r.hecho = total > 0 && hechos === total && !pendiente && !r.guardada;
      r.incompleto = r.faltantes > 0;
      if (!total) r.bloqueos.push("No hay ni descripción ni fotos que añadir.");
      else if (!e.desc && !e.usables.some((p) => disponible(p) || p.m.texto.trim())) r.bloqueos.push("Sin descripción y sin fotos disponibles.");
      // Relación con otra publicación de la revisión.
      if (R.modo !== "ficha") {
        const d = destinoDe(g, conjunto, R, L);
        if (d.error) r.bloqueos.push(d.error);
      }
      // Etapa 24: lo que su agrupación por modelo deja por decidir (la misma foto que otra, el máximo de colores).
      if (r.modelo?.dudas.has(g.id)) r.bloqueos.push(r.modelo.dudas.get(g.id));
      procedenciaDe(r);
      if (r.repetida && !g.repetir && !r.enLote) r.bloqueos.push("Ya se preparó o podría estar repetida: confirma «Añadirla de todas formas» si la necesitas otra vez.");
      if (T.lectura.ambiguo) r.bloqueos.push("Confirma primero el orden de las fechas.");
      // Solo zapatillas: lo excluido no se añade; lo dudoso espera a que se confirme como calzado.
      if (r.tipo.tipo === "otro") r.bloqueos.push("No es una zapatilla: está en «Excluidos». Si es un error, restáurala allí.");
      else if (r.tipo.tipo === "revisar") r.bloqueos.push("Confirma que es una zapatilla («Clasificación: Calzado») para añadirla.");
      r.listo = !r.bloqueos.length && pendiente;
      return r;
    }
    /* R: la relación con la que se añade (la decidida a mano o la de su modelo). Con «solo» (añadir una publicación),
       las relaciones decididas a mano se comprueban como siempre (con las marcas «Incluir»). */
    function destinoDe(g, conjunto = null, R = null, L = null) {
      const relacion = R || rel(g, conjunto, L);
      const sel = conjunto && !conjunto.solo ? conjunto : null;
      const n = Number(relacion.destino);
      const d = c().grupos.find((x) => numeroG(x) === n);
      if (!d) return { error: "Escribe el número de la publicación con la que va." };
      if (d === g) return { error: "Elige otra publicación: no puede ser ella misma." };
      if (eliminada(d)) return { error: `La publicación ${n} se eliminó de esta revisión: elige otra o deshaz la eliminación.` };
      const vistos = new Set([g.id]);
      let x = d;
      for (let rx = rel(x, conjunto, L); x && rx.modo !== "ficha"; rx = x ? rel(x, conjunto, L) : rx) {
        if (vistos.has(x.id)) return { error: "Las relaciones forman un círculo: revisa los números." };
        vistos.add(x.id);
        x = c().grupos.find((y) => numeroG(y) === Number(rx.destino));
      }
      if (!L) L = enElLote();
      const ya = primerColorEnLote(d, L);
      if (!ya && sel && !sel.has(d.id)) return { error: `Va con la publicación ${n}, que no está seleccionada ni en el lote: selecciónala también o elige otra.` };
      if (!ya && !sel && !d.incluir && !(conjunto?.solo && relacion.modelo)) return { error: `La publicación ${n} no está marcada para añadir: márcala o elige otra.` };
      if (ya && !ctx.editable(ya.ficha)) return { error: `La publicación ${n} ya está guardada: relaciona esta en «Novedades y diferencias» después de añadirla.` };
      return { destino: d };
    }
    function primerColorEnLote(g, L) {
      const e = estructura(g);
      const color = e.fichas[0]?.colores[0];
      return color ? existente(color, e.desc, true, L) : null;
    }

    // ------------------------------------------------------------------ agrupación por modelo (etapa 24)
    /* Antes de crear fichas, las publicaciones del mismo modelo se proponen como COLORES de una ficha. Nada se fusiona:
       cada publicación sigue siendo un color con su mensaje, su procedencia, sus fotos (en su orden), sus tallas, su precio
       del proveedor con su condición, su venta y lo corregido a mano.
       - A (automática): mismo modelo, marca y público, sin importar mayúsculas, espacios, signos ni formato.
       - B (automática): nombres que confirmaste como el mismo modelo para el PROVEEDOR de la entrega (equivalencias).
       - C (solo propuesta): parecidos sin confirmar; nunca se unen solos. Confirmar une estas publicaciones y, con
         proveedor, lo recuerda como equivalencia para las próximas revisiones.
       Lo que distingue modelos nunca se ignora (números, HIGH/MID/LOW, versiones, público): ver texto-proveedor.js.
       Quedan fuera, cada una en su ficha como antes: una relación decidida a mano, una «separada» de su modelo, una
       cuya foto ya está relacionada con el inventario (se resuelve en «Novedades y diferencias») y lo no clasificado
       como calzado. Por revisar (no se añaden hasta decidirlo): la MISMA foto que otra publicación del modelo (puede ser
       una actualización y no otro color) y lo que superaría el máximo de colores por zapatilla.
       La ficha la abre la primera publicación del modelo que ya esté en el lote; si no hay, la primera de la selección
       (o de las marcadas «Incluir»). Seleccionar 3 de 8 añade esas 3: las otras 5 no se tocan. */
    const agrupacion = () => { const st = c(); if (!st.agrupacion) st.agrupacion = agrupacionVacia(); return st.agrupacion; };
    let pase = 0;            // cambia con cada acción y cada pintado: lo calculado en el mismo pase se reutiliza
    let memo = { pase: -1 };
    const nuevoPase = () => { pase += 1; };
    function enPase(clave, calcular) {
      if (memo.pase !== pase || memo.lote !== lote() || memo.version !== T.version) memo = { pase, lote: lote(), version: T.version, porL: new WeakMap() };
      if (!(clave in memo)) memo[clave] = calcular();
      return memo[clave];
    }
    // Lo calculado con un estado concreto del lote (L): cambia en cuanto se añade algo.
    function enL(L, clave, calcular) {
      enPase("", () => null);
      if (!memo.porL.has(L)) memo.porL.set(L, new Map());
      const m = memo.porL.get(L);
      if (!m.has(clave)) m.set(clave, calcular());
      return m.get(clave);
    }
    const nombreModelo = (n) => `${[n.marca, n.modelo].filter(Boolean).map(ctx.mayus).join(" · ") || "Sin nombre"}${n.publico ? ` · ${ctx.textoPublico(n.publico)}` : ""}`;
    const nombreDe = (L) => ({ marca: L.marca || "", modelo: L.modelo || "", publico: L.publico || "" });
    // Huellas exactas de las fotos de una publicación (las que tienen su archivo comprobado).
    const exactasDe = (g) => g.piezas.filter((x) => x.rol !== "fuera").map((x) => estadoPieza(T.piezas.get(x.id)).archivo?.exacta).filter(Boolean);

    // Equivalencias de nombres guardadas en este navegador (IndexedDB «modelos»): por proyecto y usuario, y por proveedor.
    let equiv = { ambito: undefined, lista: [], error: "", leida: false, oyendo: false };
    function asegurarEquivalencias() {
      const ambito = ctx.ambito() || null;
      if (equiv.ambito === ambito) return;
      const oyendo = equiv.oyendo;
      equiv = { ambito, lista: [], error: "", leida: false, oyendo };
      if (!ambito || !ctx.almacenOk() || !ctx.almacen().leerModelos) { equiv.leida = true; return; }
      if (!oyendo) {
        equiv.oyendo = true;
        // Otra pestaña cambió las equivalencias de este proyecto y usuario: se vuelven a leer.
        ctx.almacen().escuchar((d) => { if (d?.tipo === "modelos" && d.ambito === equiv.ambito) { equiv.ambito = undefined; asegurarEquivalencias(); } });
      }
      const mio = equiv;
      ctx.almacen().leerModelos(ambito).then((l) => {
        if (equiv !== mio) return;
        mio.lista = l.map(ctx.texto().equivalenciaLimpia).filter(Boolean);
        mio.leida = true;
        nuevoPase();
        if (c() && T.listo && T.lote === lote()) repintar();
      }, () => { if (equiv === mio) { mio.error = "No pudimos leer las equivalencias de modelos de este navegador: confirma las propuestas en esta revisión."; mio.leida = true; } });
    }
    const proveedor = () => ctx.novedades().proveedorActual();
    const equivalenciasDe = (p) => (p ? equiv.lista.filter((e) => e.proveedor === p) : []);
    async function escribirEquivalencias({ poner = [], quitar = [] }) {
      if (!equiv.ambito || !ctx.almacenOk() || !ctx.almacen().guardarModelos) throw new Error("sin-almacen");
      await ctx.almacen().guardarModelos(equiv.ambito, { poner, quitar });
      const fuera = new Set([...quitar, ...poner.map((e) => e.id)]);
      equiv.lista = [...equiv.lista.filter((e) => !fuera.has(e.id)), ...poner];
      ctx.almacen().avisar({ tipo: "modelos", ambito: equiv.ambito });
      ctx.novedades().recargarModelos?.(); // la exportación de la memoria las lleva
      nuevoPase();
    }

    function modelos() { return enPase("modelos", calcularModelos); }
    /* { porGrupo: Map(id → grupo de modelo), grupos: [...], propuestas: [...], fuera: Map(id → motivo) }.
       Un grupo de modelo: { id, miembros: [{ g, nombre, ident, canon, eq }], nivel, motivo, principal, dudas: Map(id → motivo) }. */
    function calcularModelos() {
      const st = c();
      const ag = agrupacion();
      const tp = ctx.texto();
      const eqs = equivalenciasDe(proveedor());
      const separadas = new Set(ag.separadas);
      const items = [];
      const fuera = new Map();
      for (const g of st.grupos) {
        if (eliminada(g) || !visible(g) || tipoDe(g).tipo !== "calzado") continue;
        const m = mensajePrincipal(g);
        if (!m || (g.propuesta && !g.desc)) continue;
        const nombre = nombreDe(leerTexto(m.texto));
        const ident = tp.identidadModelo(nombre);
        if (!ident.marca && !ident.modelo) continue;
        if (g.relacion.modo !== "ficha") { fuera.set(g.id, "relacion"); continue; }
        if (separadas.has(g.id)) { fuera.set(g.id, "separada"); continue; }
        const rec = exactasDe(g).map((x) => ctx.novedades().reconocerFoto(x)).find(Boolean);
        if (rec) { fuera.set(g.id, "inventario"); continue; }
        const s = tp.segunEquivalencias(ident, eqs);
        items.push({ g, nombre, ident, canon: s ? s.identidad : ident, eq: s ? s.equivalencia : null });
      }
      // Uniones: por la misma identidad (A, o B a través de la equivalencia) y por lo confirmado en esta revisión.
      /* Cada grupo lleva los públicos CONOCIDOS de todos sus miembros (y del nombre principal confirmado). Dos grupos solo
         se unen si juntos nombran como mucho un público: Hombre, Dama y Unisex son productos distintos, también cuando el
         paso intermedio es una publicación sin público. */
      const padre = new Map(items.map((x) => [x.g.id, x.g.id]));
      const publicos = new Map(items.map((x) => [x.g.id, new Set(x.canon.publico ? [x.canon.publico] : [])]));
      const raiz = (id) => { let r = id; while (padre.get(r) !== r) r = padre.get(r); padre.set(id, r); return r; };
      const unir = (a, b) => {
        const x = raiz(a);
        const y = raiz(b);
        if (x === y) return true;
        const juntos = new Set([...publicos.get(x), ...publicos.get(y)]);
        if (juntos.size > 1) return false;
        padre.set(y, x);
        publicos.set(x, juntos);
        return true;
      };
      const porClave = new Map();
      for (const it of items) {
        const k = it.canon.clave;
        if (!k || it.canon.incompleta || !it.canon.publico) continue;
        if (porClave.has(k)) unir(porClave.get(k), it.g.id); else porClave.set(k, it.g.id);
      }
      const porId = new Map(items.map((x) => [x.g.id, x]));
      const confirmada = new Map(); // raíz → la unión confirmada más reciente que la toca
      /* Uniones confirmadas (también las de un borrador o respaldo anterior): una que juntaría públicos distintos NO se
         aplica y queda señalada para revisar; sus publicaciones siguen en sus grupos. */
      const contradicciones = [];
      const aplicadas = [];
      ag.uniones.forEach((u, indice) => {
        const ids = u.ids.filter((id) => porId.has(id));
        if (ids.length < 2) return;
        const juntos = new Set([...ids.flatMap((id) => [...publicos.get(raiz(id))]), ...(u.principal?.publico ? [u.principal.publico] : [])]);
        if (juntos.size > 1) { contradicciones.push({ indice, union: u, ids, publicos: [...juntos] }); return; }
        for (const id of ids.slice(1)) unir(ids[0], id);
        if (u.principal?.publico) publicos.get(raiz(ids[0])).add(u.principal.publico);
        aplicadas.push(u);
      });
      for (const u of aplicadas) { const id = u.ids.find((x) => porId.has(x)); if (id) confirmada.set(raiz(id), u); }
      const juntos = new Map();
      for (const it of items) { const r = raiz(it.g.id); if (!juntos.has(r)) juntos.set(r, []); juntos.get(r).push(it); }
      const maxColores = ctx.comun().LIM.colores;
      const otroColor = new Set(ag.otroColor);
      const grupos = [];
      const porGrupo = new Map();
      for (const [r, miembros] of juntos) {
        miembros.sort((a, b) => numeroG(a.g) - numeroG(b.g));
        const u = confirmada.get(raiz(r)) || null;
        const eq = miembros.find((x) => x.eq)?.eq || null;
        const distintos = new Set(miembros.map((x) => x.ident.clave)).size > 1;
        const nivel = u ? "confirmada" : eq && distintos ? "B" : "A";
        const principal = u?.principal || eq?.principal || miembros[0].nombre;
        const motivo = nivel === "confirmada" ? `Unión confirmada por ti en esta revisión${u.motivo ? ` (${u.motivo})` : ""}.`
          : nivel === "B" ? `Equivalencia confirmada para este proveedor: ${[...new Set(miembros.map((x) => nombreModelo(x.nombre)))].map((t) => `«${t}»`).join(" = ")}.`
            : "Mismo modelo, marca y público (sin importar mayúsculas, espacios ni signos).";
        // Público del grupo: el único conocido entre sus miembros y su nombre principal ("" si ninguno lo dice).
        const conocidos = [...publicos.get(raiz(r))];
        const cl = { id: miembros[0].g.id, miembros, nivel, motivo, principal, publico: conocidos.length === 1 ? conocidos[0] : "", dudas: new Map() };
        if (miembros.length > 1) {
          // La misma foto que otra publicación del modelo: no se convierte sola en otro color.
          const vistas = new Map();
          for (const x of miembros) {
            const propias = exactasDe(x.g);
            const antes = propias.map((h) => vistas.get(h)).find(Boolean);
            if (antes && !otroColor.has(x.g.id)) cl.dudas.set(x.g.id, `Trae la misma foto que la publicación ${numeroG(antes)} del mismo modelo: puede ser una actualización (otro precio o entrega) y no otro color. Decide si es otro color, sepárala o elimina de la revisión la que no corresponda.`);
            for (const h of propias) if (!vistas.has(h)) vistas.set(h, x.g);
          }
          // Máximo de colores por zapatilla (el mismo del catálogo): lo que no cabe se dice, no se trunca.
          const activos = miembros.filter((x) => !cl.dudas.has(x.g.id));
          for (const x of activos.slice(maxColores)) cl.dudas.set(x.g.id, `Este modelo tiene ${activos.length} publicaciones y una zapatilla admite hasta ${maxColores} colores: separa esta en otra ficha o quita publicaciones del modelo.`);
        }
        for (const x of miembros) porGrupo.set(x.g.id, cl);
        grupos.push(cl);
      }
      grupos.sort((a, b) => numeroG(a.miembros[0].g) - numeroG(b.miembros[0].g));
      // Propuestas (C): un representante por grupo; nunca se unen sin confirmarlo.
      const distintos = new Set(ag.distintos);
      const propuestas = [];
      // El representante se compara con el público del GRUPO (no solo el de su primera publicación).
      const reps = grupos.map((cl) => ({ cl, ident: tp.conPublico(cl.miembros[0].canon, cl.publico) }));
      for (let i = 0; i < reps.length; i += 1) {
        for (let j = i + 1; j < reps.length; j += 1) {
          const a = reps[i];
          const b = reps[j];
          if (!compatibles(a.cl, b.cl)) continue;
          if (a.ident.marca !== b.ident.marca && !a.ident.palabras.includes(b.ident.marca) && !b.ident.palabras.includes(a.ident.marca)) continue;
          const k = parDe(a.cl, b.cl);
          if (distintos.has(k)) continue;
          const r = tp.compararModelos(a.ident, b.ident);
          if (r.nivel) propuestas.push({ id: `${a.cl.id}~${b.cl.id}`, a: a.cl, b: b.cl, motivo: r.motivo, clave: k });
        }
      }
      return { porGrupo, grupos, propuestas, fuera, contradicciones };
    }
    // ¿Dos grupos (y, si se da, un nombre principal) nombran como mucho un público? Hombre, Dama y Unisex no se mezclan.
    const publicosGrupo = (cl) => ctx.texto().publicosDe([...cl.miembros.map((x) => x.canon), cl.principal]);
    const compatibles = (a, b, principal = null) => ctx.texto().publicosDe([...publicosGrupo(a), ...publicosGrupo(b), ...(principal ? [principal.publico] : [])].map((publico) => ({ publico }))).length <= 1;
    // Clave de una pareja de modelos (para «Son modelos distintos»): sus identidades, ordenadas.
    const parDe = (a, b) => [a.miembros[0].canon.clave || a.miembros[0].ident.modelo, b.miembros[0].canon.clave || b.miembros[0].ident.modelo].sort().join("~");
    // Análisis de una publicación como ficha propia (sin su agrupación): para elegir quién abre la ficha.
    const comoFicha = (g, L) => enL(L, `propio|${g.id}`, () => analisis(g, L, null, { propio: true }));
    let conjuntos = new WeakMap();
    let siguienteConjunto = 0;
    const idConjunto = (s) => { if (!conjuntos.has(s)) conjuntos.set(s, ++siguienteConjunto); return conjuntos.get(s); };
    /* Quién abre la ficha del modelo: la primera publicación del modelo que ya está en el lote (en una ficha editable); si
       no hay, la primera que se pueda añadir de la selección (o de las marcadas «Incluir», o esta misma). */
    function liderDe(cl, conjunto, g, L) {
      const activos = cl.miembros.map((x) => x.g).filter((x) => !cl.dudas.has(x.id));
      const enLote = enL(L, `lote|${cl.id}`, () => activos.find((x) => { const ya = primerColorEnLote(x, L); return ya && ctx.editable(ya.ficha); }) || null);
      if (enLote) return enLote;
      if (conjunto?.solo) return g;
      const puede = (x) => !comoFicha(x, L).bloqueos.length;
      if (conjunto) return enL(L, `sel|${cl.id}|${idConjunto(conjunto)}`, () => { const pool = activos.filter((x) => conjunto.has(x.id)); return pool.find(puede) || pool[0] || null; }) || g;
      const base = enL(L, `incluir|${cl.id}`, () => activos.filter((x) => x.incluir).find(puede) || null);
      return !base || (numeroG(g) < numeroG(base) && puede(g)) ? g : base;
    }
    /* La relación con la que se añade una publicación: la decidida a mano o, si es parte de un modelo con varias
       publicaciones, «otro color de la misma zapatilla que» la que abre su ficha. */
    function rel(g, conjunto = null, L = null) {
      if (g.relacion.modo !== "ficha") return g.relacion;
      const cl = modelos().porGrupo.get(g.id);
      if (!cl || cl.miembros.length < 2 || cl.dudas.has(g.id)) return g.relacion;
      const lider = liderDe(cl, conjunto, g, L || enPase("L", enElLote));
      return lider === g ? g.relacion : { modo: "color", destino: String(numeroG(lider)), modelo: cl.id };
    }
    const soloDe = (g) => Object.assign(new Set([g.id]), { solo: true });
    const fechaCorta = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const dia = (iso) => fechaCorta.format(new Date(`${iso}T00:00:00Z`));
    const hora = (h) => { const [a, b] = h.split(":").map(Number); return `${a % 12 || 12}:${String(b).padStart(2, "0")} ${a < 12 ? "a. m." : "p. m."}`; };
    const momento = (m) => `${dia(m.fecha)}, ${hora(m.hora)}`;
    // Recibida, preparada y confirmada: lo que se sabe de estas publicaciones por otras exportaciones y lotes.
    function procedenciaDe(r) {
      const { g, L } = r;
      const st = c();
      const borradores = new Set(ctx.borradores().map((b) => b.id));
      const otras = new Map();
      let recibida = "";
      const lineas = new Set();
      for (const m of mensajesDe(g, { propuesta: false })) {
        const k = T.claves.get(m.id);
        const d = registro.mapa.get(k.clave);
        if (L.mensajes.has(k.clave)) {
          const x = L.mensajes.get(k.clave);
          lineas.add(x.ficha.estado === "guardada" ? `Resultado confirmado: ${x.ficha.codigo || "guardada"}${x.ficha.aplicadaA ? " (aplicada a una zapatilla existente)" : ""}.` : `Preparada en este lote: ficha ${ctx.numero(x.ficha)}.`);
        }
        if (d) {
          const anterior = d.exportaciones.filter((x) => x.huella !== st.huella).pop();
          if (anterior && !recibida) recibida = anterior.cuando;
          for (const x of d.confirmada) if (!L.mensajes.has(k.clave)) { otras.set("confirmada", `Resultado confirmado antes${x.codigo ? `: ${x.codigo}` : ""}${x.cuando ? ` (${ctx.formatoFecha(x.cuando)})` : ""}.`); r.repetida = true; }
          for (const x of d.preparada) if (x.lote !== lote().id && borradores.has(x.lote) && !d.confirmada.length) { otras.set("preparada", "Preparada en otro borrador de este navegador: puedes continuarlo en «Borradores»."); r.repetida = true; }
          if (d.dudosa && anterior) { otras.set("iguales", "Hay varios mensajes iguales en ese instante y la otra exportación traía otra cantidad: compara antes de añadirla."); r.repetida = true; }
        }
        if (k.laxa && registro.laxas.get(k.laxa)?.size > 1) {
          if (T.propias?.claves !== T.claves) T.propias = { claves: T.claves, set: new Set([...T.claves.values()].map((x) => x.clave)) };
          if ([...registro.laxas.get(k.laxa)].some((id) => !T.propias.set.has(id))) { otras.set("laxa", "Posible repetición: otra exportación trae el mismo texto en ese minuto, con otro remitente o sin segundos."); r.repetida = true; }
        }
        for (const p of X().piezasDe(m)) {
          const exacta = estadoPieza(p).archivo?.exacta;
          const iguales = exacta && registro.fotos.get(exacta);
          if (iguales && [...iguales].some((id) => id !== k.clave && registro.mapa.get(id)?.instante !== k.instante)) otras.set("foto", "Esta misma foto aparece en otra publicación con otra fecha: se conserva como publicación distinta (puede traer otro precio o tallas).");
          const rec = exacta && ctx.novedades().reconocerFoto(exacta);
          if (rec) otras.set(`memoria-${rec}`, rec);
        }
      }
      if (recibida && !lineas.size && !otras.has("confirmada") && !otras.has("preparada")) lineas.add(`Recibida en otra exportación (${ctx.formatoFecha(recibida)}); sin preparar.`);
      r.procedencia = [...lineas, ...otras.values()];
    }

    const pendientesDeArchivos = (r) => Boolean(r.g.propuesta || r.ambiguas || r.faltantes || r.sinFuente || r.e.sinDecidir.length || (r.g.piezas.length && !mensajePrincipal(r.g)));
    // Calzado con todo decidido y todas sus fotos: lo único que se puede marcar en bloque.
    const sinDudas = (r) => r.tipo.tipo === "calzado" && r.listo && !r.faltantes && !r.repetida && !r.g.incluir;
    const enVista = (r, v) => !excluida(r) && (v === "todas" ? true : v === "pendientes" ? pendientesDeArchivos(r) : r.tipo.tipo === v);

    // ------------------------------------------------------------------ pintar
    function pintar() {
      asegurarT();
      nuevoPase();
      asegurarEquivalencias();
      const st = estado();
      const s = nodo("section", "editor-seccion importador-pdf importador-chat");
      s.id = "imp-chat";
      s.setAttribute("aria-labelledby", "imp-chat-titulo");
      const h = nodo("h3", "editor-seccion-titulo", "Importar chat exportado");
      h.id = "imp-chat-titulo";
      h.tabIndex = -1;
      s.append(h, nodo("p", "campo-ayuda", "Elige la exportación de WhatsApp del proveedor: el ZIP, la carpeta, o el TXT junto con sus archivos. Se lee en este navegador. Revisas qué foto va con qué descripción y solo lo que marques pasa al lote; nada se guarda en Supabase."), pintarElegir());
      if (T.leyendo || T.comprobando || T.anadiendo) {
        const caja = nodo("div", "importador-pdf-avance");
        caja.id = "imp-chat-avance";
        const linea = nodo("p");
        linea.setAttribute("role", "status");
        const barra = nodo("progress");
        barra.setAttribute("aria-label", "Avance");
        caja.append(linea, barra, boton(T.anadiendo ? "Detener" : T.leyendo ? "Cancelar la lectura" : "Cancelar la comprobación", "chat-cancelar", "boton boton-secundario boton-compacto"));
        s.append(caja);
        pintarAvance(caja); // ya con su texto: rellenarlo después movería lo que hay debajo
      }
      if (st.aviso) {
        const p = nodo("p", "editor-nota importador-pdf-aviso", st.aviso);
        p.id = "imp-chat-aviso";
        p.tabIndex = -1;
        p.setAttribute("role", "alert");
        s.append(p);
      }
      if (T.pregunta) s.append(pintarPregunta());
      if (st.ref && !T.listo) {
        s.append(nodo("p", T.error ? "campo-error" : "campo-ayuda", T.error || "Recuperando el chat…"));
        if (!T.error && !T.preparando) queueMicrotask(preparar);
      }
      if (st.ref && T.listo) s.append(...pintarRevision());
      const acciones = nodo("div", "importador-pegado-acciones");
      if (st.cerrar) {
        const caja = nodo("div", "importador-confirmar");
        caja.setAttribute("role", "group");
        caja.setAttribute("aria-label", "Cerrar la importación del chat");
        caja.append(nodo("p", "", "Se cierra la revisión: lo añadido al lote se conserva; los grupos, las decisiones y lo que no se añadió se descartan. La procedencia de lo ya preparado se recuerda."));
        const fila = nodo("div", "editor-botones");
        fila.append(boton("Cerrar la importación", "chat-cerrar-si", "boton boton-principal boton-compacto"), boton("Seguir revisando", "chat-cerrar-no", "boton boton-secundario boton-compacto"));
        caja.append(fila);
        acciones.append(caja);
      } else acciones.append(boton("Cerrar la importación", "chat-cerrar", "boton boton-texto"));
      s.append(acciones);
      requestAnimationFrame(() => { if (s.isConnected) { observar(); ajustarMargenes(); } });
      return s;
    }
    /* Barra de acciones: en el pie del diálogo (fuera del área que se desplaza), así está a mano en cualquier punto de
       la revisión sin tapar nada. Lleva lo incluido y «Añadir al lote (N)», un resumen de lo bloqueado, la selección
       para gestionar y el último resultado. */
    /* En pantallas estrechas el botón muestra la forma corta («Añadir listas (N)»); su nombre accesible y su texto
       completo siguen siendo los largos (la barra dice antes «N seleccionadas · M listas…»). */
    function largoCorto(b, antes, largo, despues) {
      b.setAttribute("aria-label", b.textContent);
      // Un solo elemento dentro del botón: el espacio entre elementos flexibles del botón no separa las palabras.
      const texto = nodo("span");
      texto.append(antes, nodo("span", "importador-chat-barra-largo", largo), despues);
      b.replaceChildren(texto);
      return b;
    }
    function pintarBarraPie() {
      const hueco = document.getElementById("importador-chat-barra-hueco");
      if (!hueco) return;
      const ver = Boolean(lote()?.chat?.ref && T.listo && T.lote === lote());
      if (!ver) { if (hueco.childElementCount) hueco.replaceChildren(); hueco.hidden = true; return; }
      // El foco que estaba en la barra vuelve al mismo control tras repintarla.
      const a = document.activeElement;
      const enFoco = hueco.contains(a) ? (a.dataset.imp || "") : "";
      hueco.hidden = false;
      hueco.replaceChildren(pintarBarra());
      if (enFoco) (hueco.querySelector(`[data-imp="${enFoco}"]:not([aria-disabled="true"])`) || hueco.querySelector("[data-imp]"))?.focus({ preventScroll: true });
    }
    function pintarBarra() {
      const st = c();
      const k = resumen();
      const filas = k.filas.filter((x) => enVista(x, st.vista));
      const barra = nodo("div", "importador-chat-barra");
      barra.id = "imp-chat-barra";
      barra.setAttribute("role", "region");
      barra.setAttribute("aria-label", "Acciones de la revisión del chat");
      // Una fila: qué hay (o el último aviso), la selección para gestionar y «Añadir al lote (N)».
      const incluidas = k.filas.filter((x) => x.g.incluir && !x.hecho).length;
      const elegidas = filas.reduce((n, x) => n + Number(T.grupos.has(x.g.id)), 0);
      const sel = elegidas ? seleccionActual(k) : null;
      const cuenta = sel
        ? `${plural(sel.filas.length, "seleccionada", "seleccionadas")} · ${plural(sel.listas.length, "lista", "listas")} · ${plural(sel.pendientes.length, "pendiente", "pendientes")} · ${sel.hechas.length} ya ${sel.hechas.length === 1 ? "incorporada" : "incorporadas"}${sel.listas.length ? ` → ${resultadoDe(sel.listas)}` : ""}`
        : `${plural(incluidas, "incluida", "incluidas")} en el lote${k.bloqueados.length ? ` · ${k.bloqueados.length} por decidir (${k.bloqueados.slice(0, 4).map((x) => numeroG(x.g)).join(", ")}${k.bloqueados.length > 4 ? "…" : ""})` : ""}`;
      const texto = nodo("p", `importador-chat-barra-texto${T.aviso || T.resultado ? " importador-chat-barra-aviso" : ""}`, T.aviso || T.resultado?.texto || cuenta);
      texto.id = "imp-chat-barra-estado";
      if (T.aviso && T.aviso === T.avisoClasificacion) {
        texto.classList.add("importador-chat-barra-clasificacion");
        texto.tabIndex = -1;
      }
      texto.setAttribute("role", "status");
      if (T.aviso || T.resultado) texto.title = cuenta;
      barra.append(texto);
      if (T.resultado?.fichas.length && !T.aviso) barra.append(boton("Ver en el lote", "chat-ver-lote", "boton boton-secundario boton-mini"));
      if (sel?.pendientes.length) barra.append(boton(`Ver pendientes (${sel.pendientes.length})`, "chat-ver-pendiente", "boton boton-texto boton-mini"));
      else if (!sel && k.bloqueados.length) barra.append(boton("Ver la primera por decidir", "chat-ver-bloqueada", "boton boton-texto boton-mini"));
      if (!elegidas) {
        // En celular se ve «Seleccionar todo»; su nombre accesible dice cuántas (también las no pintadas).
        const todo = largoCorto(boton(`Seleccionar todo: ${plural(filas.length, "publicación", "publicaciones")} de esta vista`, "chat-sel-todo", "boton boton-secundario boton-mini"), "Seleccionar todo", `: ${plural(filas.length, "publicación", "publicaciones")} de esta vista`, "");
        if (!filas.length) todo.setAttribute("aria-disabled", "true");
        barra.append(todo);
      } else barra.append(boton("Quitar selección", "chat-sel-limpiar", "boton boton-texto boton-mini"), largoCorto(boton(`Eliminar seleccionadas (${elegidas})`, "chat-sel-eliminar", "boton boton-secundario boton-mini"), "Eliminar ", "seleccionadas ", `(${elegidas})`));
      if (st.deshacer.length) barra.append(boton("Deshacer la eliminación", "chat-deshacer", "boton boton-texto boton-mini"));
      // Con selección, la acción principal añade SOLO las seleccionadas listas (las marcas «Incluir» de otras no cuentan).
      if (sel) {
        for (const [rol, etiqueta] of ROLES.slice(0, 2)) {
          const clasificar = boton(etiqueta, "chat-sel-roles", "boton boton-secundario boton-mini importador-chat-clasificar", { rol });
          clasificar.setAttribute("aria-label", `${etiqueta} en cada publicación seleccionada`);
          clasificar.disabled = Boolean(T.leyendo || T.comprobando || T.anadiendo);
          barra.append(clasificar);
        }
        const b = largoCorto(boton(`Añadir seleccionadas listas (${sel.listas.length})`, "chat-anadir-seleccion", "boton boton-principal boton-compacto"), "Añadir ", "seleccionadas ", `listas (${sel.listas.length})`);
        b.id = "imp-chat-anadir-seleccion";
        barra.classList.add("con-seleccion");
        b.setAttribute("aria-describedby", "imp-chat-barra-estado");
        // Sin listas sigue respondiendo: explica los motivos (no es solo un botón apagado con un cero).
        if (!sel.listas.length || T.leyendo || T.anadiendo) b.setAttribute("aria-disabled", "true");
        barra.append(b);
        return agruparBarra(barra, b);
      }
      const b = boton(`Añadir al lote (${k.listos.length})`, "chat-anadir", "boton boton-principal boton-compacto");
      b.id = "imp-chat-anadir";
      b.setAttribute("aria-describedby", "imp-chat-barra-estado imp-chat-elegidas");
      if (!k.listos.length || T.leyendo || T.anadiendo) b.setAttribute("aria-disabled", "true");
      barra.append(b);
      return agruparBarra(barra, b);
    }
    /* Rediseño: una sola zona de acciones. El estado arriba (una línea), las acciones secundarias juntas en una fila que se
       desplaza de lado si no caben (nunca varias filas de botones) y la principal aparte, siempre a la vista. */
    /* Rediseño · una sola zona de acciones. El estado arriba (una línea); a la vista, «Seleccionar todo» (sin selección) y la
       acción principal con su cantidad. Las demás (quitar o eliminar la selección, deshacer, ver pendientes, ver en el lote)
       en «Más acciones»: en escritorio, en línea; en pantallas estrechas, un menú que se abre con ese botón. */
    function agruparBarra(barra, principal) {
      const mas = nodo("div", `importador-chat-barra-mas${T.menuBarra ? " es-abierto" : ""}`);
      mas.id = "imp-chat-barra-mas";
      mas.setAttribute("role", "group");
      mas.setAttribute("aria-label", "Más acciones de la revisión");
      const todo = barra.querySelector('[data-imp="chat-sel-todo"]');
      for (const n of [...barra.children]) if (n !== principal && n !== todo && n.matches("button")) mas.append(n);
      principal.classList.add("importador-chat-barra-principal");
      if (todo) todo.classList.add("importador-chat-barra-todo");
      if (mas.childElementCount) {
        const menu = boton(`Más acciones (${mas.childElementCount})`, "chat-barra-menu", "boton boton-secundario boton-mini importador-chat-barra-menu");
        if (barra.classList.contains("con-seleccion")) menu.setAttribute("aria-label", "Más acciones para las publicaciones seleccionadas");
        menu.setAttribute("aria-expanded", String(Boolean(T.menuBarra)));
        menu.setAttribute("aria-controls", mas.id);
        barra.insertBefore(menu, principal);
        barra.insertBefore(mas, menu);
      }
      if (todo) barra.insertBefore(todo, principal);
      return barra;
    }
    function pintarElegir() {
      const caja = nodo("div", "importador-pdf-elegir");
      const entrada = (id, datos) => {
        const i = nodo("input");
        i.type = "file";
        i.multiple = true;
        i.className = "solo-lectores";
        i.id = id;
        i.tabIndex = -1;
        i.setAttribute("aria-hidden", "true");
        Object.assign(i.dataset, datos);
        return i;
      };
      const b = boton(c().ref ? "Elegir otra vez el ZIP o añadir archivos" : "Elegir ZIP o archivos", "chat-elegir", "boton boton-secundario boton-compacto");
      b.id = "imp-chat-elegir";
      const archivos = entrada("imp-chat-archivos", { chatArchivos: "1" });
      archivos.accept = ".zip,.txt,.jpg,.jpeg,.png,.webp,.pdf,.mp4,application/zip,text/plain,image/*,application/pdf";
      caja.append(b, archivos);
      const carpeta = entrada("imp-chat-carpeta", { chatArchivos: "1" });
      if ("webkitdirectory" in carpeta) {
        carpeta.webkitdirectory = true;
        const d = boton("Elegir carpeta", "chat-carpeta", "boton boton-secundario boton-compacto");
        d.id = "imp-chat-elegir-carpeta";
        caja.append(d, carpeta);
      }
      if (T.leyendo || T.anadiendo || T.comprobando) caja.querySelectorAll("button").forEach((x) => x.setAttribute("aria-disabled", "true"));
      caja.append(nodo("p", "campo-ayuda", `ZIP de hasta ${ctx.tamano(Z()?.LIMITES.bytesZip)}, fotos JPEG, PNG o WebP de hasta ${ctx.tamano(maximoFoto())}. Si tu navegador no deja elegir carpetas, selecciona a la vez el TXT y todos sus archivos.`));
      return caja;
    }
    function pintarPregunta() {
      const q = T.pregunta;
      const caja = nodo("div", "importador-confirmar");
      caja.id = "imp-chat-pregunta";
      caja.tabIndex = -1;
      caja.setAttribute("role", "group");
      const fila = nodo("div", "editor-botones");
      if (q.tipo === "txt") {
        caja.setAttribute("aria-label", "¿Cuál es el chat?");
        caja.append(nodo("p", "", "Hay varios TXT con mensajes de WhatsApp. ¿Cuál es el chat que quieres revisar?"));
        q.candidatos.forEach((x, i) => fila.append(boton(`${x.e.ruta} · ${plural(x.mensajes, "mensaje", "mensajes")}${x.dias.length ? ` · ${dia(x.dias[0].fecha)} a ${dia(x.dias[x.dias.length - 1].fecha)}` : ""}`, "chat-txt", "boton boton-secundario boton-compacto", { indice: String(i) })));
      } else {
        caja.setAttribute("aria-label", "Otro chat");
        caja.append(nodo("p", "", `«${q.cand.e.nombre}» no es el chat que estás revisando («${c().nombre}»). Puedes revisar el nuevo (la revisión actual y sus decisiones se descartan; lo añadido al lote se conserva) o usar solo sus archivos para completar las fotos que falten aquí.`));
        fila.append(boton("Revisar el chat nuevo", "chat-otro-si", "boton boton-principal boton-compacto"), boton("Usar solo sus archivos", "chat-otro-archivos", "boton boton-secundario boton-compacto"));
      }
      fila.append(boton("Cancelar", "chat-otro-no", "boton boton-texto boton-compacto"));
      caja.append(fila);
      return caja;
    }
    const grupoBotones = (etiqueta, ...lista) => { const d = nodo("div", "importador-pdf-vistas"); d.setAttribute("role", "group"); d.setAttribute("aria-label", etiqueta); d.append(...lista); return d; };
    function casilla(id, texto, marcada, datos, { bloqueada = false } = {}) {
      const l = nodo("label", "casilla");
      const i = nodo("input");
      i.type = "checkbox";
      i.id = id;
      i.checked = marcada;
      if (bloqueada) { i.disabled = true; i.dataset.bloqueado = "1"; }
      Object.assign(i.dataset, datos);
      l.append(i, nodo("span", "", texto));
      return l;
    }
    function radio(nombre, valor, texto, marcado, datos) {
      const l = nodo("label", "casilla");
      const i = nodo("input");
      i.type = "radio";
      i.name = nombre;
      i.id = `${nombre}-${valor || "vacio"}`.replace(/[^\w-]/g, "_");
      i.value = valor;
      i.checked = marcado;
      Object.assign(i.dataset, datos);
      l.append(i, nodo("span", "", texto));
      return l;
    }
    // ---- cuentas de la exportación (todo el chat)
    function cuentasArchivos() {
      const st = c();
      const k = { referenciadas: 0, encontradas: 0, faltan: [], ambiguas: 0, omitidas: 0, errores: [], noAdmitidas: 0, sinFuente: 0, usados: new Set(), pdf: [], otros: [] };
      for (const p of T.piezas.values()) {
        const e = estadoPieza(p);
        if (p.h.tipo === "omitido") { k.omitidas += 1; continue; }
        k.referenciadas += 1;
        for (const a of e.candidatos || []) k.usados.add(a.id);
        if (e.archivo) k.usados.add(e.archivo.id);
        if (["lista", "por-comprobar", "sin-fuente"].includes(e.estado)) k.encontradas += 1;
        if (e.estado === "sin-fuente") k.sinFuente += 1;
        if (e.estado === "falta") k.faltan.push({ nombre: p.h.nombre, m: p.m, parecidos: e.parecidos });
        if (e.estado === "ambigua") k.ambiguas += 1;
        if (e.estado === "error") k.errores.push({ nombre: p.h.nombre, motivo: e.texto });
        if (e.estado === "no-admitida") k.noAdmitidas += 1;
      }
      for (const m of T.mensajes) for (const h of m.huecos) {
        if (X().esHueco(h) || h.tipo !== "adjunto") continue;
        const r = X().buscar(h.nombre, indice());
        for (const a of r.candidatos) if (r.estado !== "falta") k.usados.add(a.id);
        (h.clase === "pdf" ? k.pdf : k.otros).push({ h, m, r });
      }
      k.sinReferencia = st.archivos.filter((a) => !k.usados.has(a.id));
      return k;
    }
    /* filas: lo del periodo y los remitentes que sigue en esta revisión (sin las eliminadas). excluidas: las que no
       son zapatillas. listos/bloqueados: las marcadas «Incluir en el lote» (nunca una excluida). */
    function resumen() {
      const L = enElLote();
      const quitadas = new Set(c().eliminados);
      const todas = c().grupos.filter((g) => !quitadas.has(g.id) && visible(g)).map((g) => analisis(g, L));
      const filas = todas.filter((r) => !excluida(r));
      const listos = filas.filter((r) => r.g.incluir && r.listo);
      return { filas, todas, excluidas: todas.filter(excluida), listos, bloqueados: filas.filter((r) => r.g.incluir && r.bloqueos.length && !r.hecho) };
    }
    /* La selección de la vista (también lo no pintado por «Mostrar más»), analizada como un conjunto: listas (se pueden
       preparar en el lote ya), pendientes (con su motivo) y ya incorporadas. Una publicación que va con otra cuenta como
       lista solo si esa otra está en el lote o también está lista en la selección. No se toca ninguna marca. */
    function seleccionActual(k = resumen()) {
      const st = c();
      const filas = k.filas.filter((x) => T.grupos.has(x.g.id) && enVista(x, st.vista));
      const conjunto = new Set(filas.map((x) => x.g.id));
      const L = enElLote();
      // Con relación (a mano o por su modelo), el análisis depende de lo que se añade junto: se rehace con la selección.
      const rs = filas.map((x) => (x.R.modo === "ficha" && !x.modelo ? x : analisis(x.g, L, conjunto)));
      const porId = new Map(rs.map((x) => [x.g.id, x]));
      // Dependencias: si la publicación de la que depende no se va a poder añadir, esta tampoco (se explica).
      for (let cambio = true; cambio;) {
        cambio = false;
        for (const x of rs) {
          if (!x.listo || x.R.modo === "ficha") continue;
          const d = destinoDe(x.g, conjunto, x.R, L).destino;
          const dx = d ? porId.get(d.id) : null;
          if (d && !primerColorEnLote(d, L) && dx && !dx.listo) {
            x.listo = false;
            x.bloqueos = [...x.bloqueos, `Va con la publicación ${numeroG(d)}, que tiene algo por resolver: resuélvela primero.`];
            cambio = true;
          }
        }
      }
      const hechas = rs.filter((x) => x.hecho);
      const listas = rs.filter((x) => !x.hecho && x.listo);
      const pendientes = rs.filter((x) => !x.hecho && !x.listo);
      return { filas: rs, porId, conjunto, listas, pendientes, hechas };
    }
    // Lo que crearían unas publicaciones listas: fichas nuevas, colores y fotos («1 ficha nueva, 8 colores y 9 fotos»).
    function resultadoDe(listas) {
      const sum = (k) => listas.reduce((n, x) => n + x[k], 0);
      const fichas = sum("nuevasFichas");
      return `${plural(fichas, "ficha nueva", "fichas nuevas")}, ${plural(sum("nuevosColores"), "color", "colores")} y ${plural(sum("fotos"), "foto", "fotos")}`;
    }
    // Por qué no se puede añadir una publicación (para los pendientes de la selección).
    const motivoDe = (x) => x.bloqueos[0] || (x.guardada ? "Su ficha ya está guardada: usa «Novedades y diferencias»." : x.avisos[0] || "No tiene nada nuevo que añadir.");
    function resumenMotivos(pendientes) {
      const cuenta = new Map();
      for (const x of pendientes) { const m = motivoDe(x).replace(/\d+/g, "n"); cuenta.set(m, (cuenta.get(m) || 0) + 1); }
      return [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m, n]) => `${n} · ${m}`).join(" / ");
    }
    // La selección (para gestionar) se limita a lo que se ve: no quedan elegidas publicaciones de otra vista o día.
    function podarSeleccion() {
      const st = c();
      const ver = new Set(resumen().filas.filter((x) => enVista(x, st.vista)).map((x) => x.g.id));
      for (const id of [...T.grupos]) if (!ver.has(id)) T.grupos.delete(id);
    }
    function pintarRevision() {
      const st = c();
      const L = T.lectura;
      const k = cuentasArchivos();
      const r = resumen();
      const partes = [];
      // 1. Qué trae el archivo.
      const caja = nodo("div", "importador-pdf-doc");
      const fechas = L.dias.length ? `${dia(L.dias[0].fecha)} a ${dia(L.dias[L.dias.length - 1].fecha)}` : "sin fechas";
      const titulo = nodo("h4", "importador-fragmento-titulo", `${st.nombre} · ${st.fuente}`);
      const general = nodo("p", "importador-pdf-doc-datos", `${plural(T.mensajes.length, "mensaje", "mensajes")} (${fechas}) · ${plural(k.referenciadas, "fotografía referenciada", "fotografías referenciadas")}: ${k.encontradas} con su archivo, ${k.faltan.length} sin archivo${k.ambiguas ? `, ${k.ambiguas} con varios archivos posibles` : ""}${k.errores.length ? `, ${k.errores.length} que no se pueden usar` : ""}${k.noAdmitidas ? `, ${k.noAdmitidas} en formato no admitido` : ""} · ${plural(k.omitidas, "imagen omitida", "imágenes omitidas")} · ${plural(k.pdf.length, "PDF adjunto", "PDF adjuntos")}${k.otros.length ? ` · ${plural(k.otros.length, "otro adjunto", "otros adjuntos")}` : ""}.`);
      general.id = "imp-chat-resumen";
      general.tabIndex = -1;
      caja.append(titulo, general);
      if (k.sinFuente) caja.append(nodo("p", "editor-nota importador-chat-reelegir", `Este navegador conserva el texto del chat y tus decisiones, pero no las fotos de la exportación (${plural(k.sinFuente, "foto", "fotos")}). Para verlas o añadirlas, vuelve a elegir el mismo ZIP, carpeta o archivos: se comprueba que sean los mismos.`));
      for (const a of L.avisos) caja.append(nodo("p", "editor-nota", a));
      caja.append(pintarFormato(), pintarArchivos(k));
      partes.push(caja, pintarPeriodo());
      // 2. Recuentos del periodo: cada cosa con su nombre.
      const enPeriodo = T.mensajes.filter((m) => m.tipo === "mensaje" && dentro(m));
      const piezas = enPeriodo.flatMap((m) => X().piezasDe(m));
      const modelos = new Set(r.todas.map((x) => mensajePrincipal(x.g)).filter(Boolean).map((m) => leerTexto(m.texto)).filter((x) => x.marca && x.modelo).map((x) => `${ctx.texto().claveModelo(x.marca, x.modelo)}|${x.publico || ""}`));
      const calzado = r.filas.filter((x) => x.tipo.tipo === "calzado").length;
      const p = nodo("p", "importador-pegado-resumen", `En el periodo: ${plural(enPeriodo.length, "mensaje", "mensajes")} · ${plural(piezas.filter((x) => x.h.tipo === "adjunto").length, "fotografía", "fotografías")} · ${plural(piezas.filter((x) => x.h.tipo === "omitido").length, "imagen omitida", "imágenes omitidas")} · ${plural(r.todas.length, "publicación o grupo por revisar", "publicaciones o grupos por revisar")} (${calzado} de calzado${r.excluidas.length ? `, ${r.excluidas.length} ${r.excluidas.length === 1 ? "excluida: no es zapatilla" : "excluidas: no son zapatillas"}` : ""}) · ${plural(modelos.size, "modelo leído", "modelos leídos")} en los textos. Una fotografía no es una zapatilla: los colores se cuentan al decidirlos.`);
      p.id = "imp-chat-periodo";
      p.setAttribute("role", "status");
      partes.push(p);
      // Etapa 24: publicaciones del mismo modelo, propuestas y equivalencias del proveedor.
      const agrupadas = pintarModelos();
      if (agrupadas) partes.push(agrupadas);
      // 3. Vistas.
      partes.push(grupoBotones("Qué publicaciones ver", ...VISTAS.map(([v, etiqueta]) => {
        const b = boton(`${etiqueta} (${r.filas.filter((x) => enVista(x, v)).length})`, "chat-vista", `boton boton-compacto ${st.vista === v ? "boton-principal" : "boton-secundario"}`, { vista: v });
        b.id = `imp-chat-vista-${v}`;
        b.setAttribute("aria-pressed", String(st.vista === v));
        return b;
      })));
      const filas = r.filas.filter((x) => enVista(x, st.vista));
      const marcables = filas.filter(sinDudas);
      const masivas = nodo("div", "importador-chat-masivas");
      if (marcables.length) masivas.append(boton(`Incluir las de calzado sin dudas (${marcables.length})`, "chat-marcar", "boton boton-secundario boton-compacto"));
      if (filas.some((x) => x.g.incluir)) masivas.append(boton("Quitar «Incluir» en esta vista", "chat-desmarcar", "boton boton-texto boton-compacto"));
      const identicas = [...T.piezas.values()].map((x) => ({ x, e: estadoPieza(x) })).filter(({ e }) => e.estado === "ambigua" && e.candidatos.every((a) => a.exacta && a.exacta === e.candidatos[0].exacta));
      if (identicas.length) masivas.append(boton(`Usar uno de los archivos repetidos e idénticos (${plural(identicas.length, "foto", "fotos")})`, "chat-identicos", "boton boton-secundario boton-compacto"));
      const completables = porCompletar();
      if (completables.fotos) masivas.append(boton(`Completar en el lote (${plural(completables.fotos, "fotografía", "fotografías")})`, "chat-completar", "boton boton-secundario boton-compacto"));
      if (masivas.childElementCount) partes.push(masivas);
      if (completables.fuera) {
        const limite = nodo("p", "campo-ayuda importador-chat-limite", `${plural(completables.fuera, "fotografía recuperable no cabe", "fotografías recuperables no caben")}: su color ya tiene el máximo de ${ctx.fotos().LIMITES.fotosPorColor} fotos. Quita fotos de ese color para hacerles lugar, o sigue sin ellas.`);
        limite.id = "imp-chat-limite";
        partes.push(limite);
      }
      if (T.fotos.size || T.grupos.size) partes.push(pintarSeleccion());
      // 4. Lista.
      const ol = nodo("ol", "importador-pdf-lista importador-chat-lista");
      ol.setAttribute("aria-label", "Publicaciones del chat");
      // Las seleccionadas se pintan con su análisis de la selección (sus relaciones cuentan con las demás seleccionadas).
      const sel = T.grupos.size ? seleccionActual(r) : null;
      for (const x of filas.slice(0, st.mostrar)) ol.append(pintarGrupo(sel?.porId.get(x.g.id) || x));
      if (!filas.length) partes.push(nodo("p", "campo-ayuda", "No hay publicaciones en esta vista con el periodo y los remitentes elegidos."));
      partes.push(ol);
      if (filas.length > st.mostrar) partes.push(boton(`Mostrar ${Math.min(PAGINA, filas.length - st.mostrar)} más (quedan ${filas.length - st.mostrar})`, "chat-mas", "boton boton-secundario"));
      partes.push(pintarExcluidos(r.excluidas), pintarSinUso());
      // 5. Lo que se va a añadir.
      const sum = (n) => r.listos.reduce((t, x) => t + x[n], 0);
      const fotosN = sum("fotos");
      const elegidas = nodo("p", "importador-pegado-resumen", r.listos.length
        ? `Se ${sum("nuevasFichas") === 1 ? "añadirá 1 zapatilla" : `añadirán ${sum("nuevasFichas")} zapatillas`} con ${plural(sum("nuevosColores"), "color", "colores")} y ${plural(fotosN, "fotografía", "fotografías")}.`
        : "Todavía no hay nada listo para añadir: marca «Incluir en el lote» en las publicaciones que quieras, o usa «Añadir esta publicación al lote».");
      if (r.bloqueados.length) elegidas.append(` ${plural(r.bloqueados.length, "publicación marcada tiene", "publicaciones marcadas tienen")} algo por decidir: ${r.bloqueados.slice(0, 6).map((x) => numeroG(x.g)).join(", ")}${r.bloqueados.length > 6 ? "…" : ""}.`);
      const incompletas = r.listos.filter((x) => x.faltantes).length;
      if (incompletas) elegidas.append(` ${plural(incompletas, "se añade", "se añaden")} sin todas sus fotos (omitidas o sin archivo): podrás completarlas cuando aparezcan.`);
      elegidas.id = "imp-chat-elegidas";
      elegidas.setAttribute("role", "status");
      partes.push(elegidas);
      return partes;
    }
    // ---- agrupación por modelo (etapa 24)
    const MODELOS_PAGINA = 8;
    const fotosDe = (g) => estructura(g).usables.length;
    function importesDe(g) {
      const m = mensajePrincipal(g);
      return m ? ctx.pdf().leerImportes(m.texto.split("\n")).map((x) => ({ ...x, condicion: ctx.texto().limpiarLinea(String(x.condicion)) })) : [];
    }
    const precioCorto = (x) => `${ctx.formatoPesos(x.importe)}${x.general ? "" : ` (${x.condicion.toLocaleLowerCase("es")}, condicionado)`}`;
    function pintarModelos() {
      const M = modelos();
      const varios = M.grupos.filter((cl) => cl.miembros.length > 1);
      const p = proveedor();
      const eqs = equivalenciasDe(p);
      if (!varios.length && !M.propuestas.length && !eqs.length && !equiv.error && !M.contradicciones.length) return null;
      const d = nodo("details", "importador-original importador-chat-modelos");
      d.id = "imp-chat-modelos";
      d.open = T.modelosAbierto ?? true;
      const publicaciones = varios.reduce((n, cl) => n + cl.miembros.length, 0);
      const s = nodo("summary", "", `Agrupación por modelo: ${varios.length ? `${plural(publicaciones, "publicación", "publicaciones")} → ${plural(varios.length, "ficha", "fichas")} con varios colores` : "ningún modelo repetido"}${M.propuestas.length ? ` · ${plural(M.propuestas.length, "propuesta por confirmar", "propuestas por confirmar")}` : ""}`);
      if (M.propuestas.length) s.append(" ", nodo("span", "importador-revisar", "Revisar"));
      // Rediseño: la explicación extensa, en un desplegable identificable (no ocupa la pantalla al revisar).
      const como = nodo("details", "importador-original importador-chat-como");
      como.id = "imp-chat-modelos-como";
      como.append(nodo("summary", "", "Cómo se agrupan"), nodo("p", "campo-ayuda", "Las publicaciones del mismo modelo se añaden como colores de una sola ficha. Cada una conserva su mensaje, sus fotos, sus tallas y su precio del proveedor (nunca se copia el de otra). Se agrupan solas las que tienen el mismo modelo, marca y público, y las que confirmaste como equivalentes para este proveedor; lo parecido solo se propone. El precio y las tallas no deciden el modelo."));
      d.append(s, como);
      if (equiv.error) d.append(nodo("p", "editor-nota", equiv.error));
      // Decisiones que juntarían públicos distintos (p. ej. de un borrador anterior): no se aplican y se revisan aquí.
      if (M.contradicciones.length) {
        const caja = nodo("div", "importador-chat-contradicciones");
        caja.id = "imp-chat-contradicciones";
        caja.setAttribute("role", "group");
        caja.setAttribute("aria-label", "Uniones que no se aplican");
        for (const x of M.contradicciones) {
          const p2 = nodo("p", "editor-nota", `No se aplica una unión confirmada antes (publicaciones ${x.ids.map((id) => numeroG(grupo(id))).join(", ")}): juntaría públicos distintos (${x.publicos.map(ctx.textoPublico).join(" y ")}). Cada publicación sigue en su grupo. `);
          p2.prepend(nodo("span", "importador-revisar", "Revisar"), " ");
          p2.append(boton("Quitar esa unión", "chat-union-quitar", "boton boton-texto boton-mini", { indice: String(x.indice), ids: x.ids.join(",") }));
          caja.append(p2);
        }
        d.append(caja);
      }
      if (varios.length) {
        const ol = nodo("ol", "importador-chat-modelos-lista");
        ol.setAttribute("aria-label", "Modelos agrupados");
        const ver = T.modelosVer || MODELOS_PAGINA;
        for (const cl of varios.slice(0, ver)) ol.append(pintarModelo(cl));
        d.append(ol);
        if (varios.length > ver) d.append(boton(`Mostrar ${Math.min(MODELOS_PAGINA, varios.length - ver)} modelos más (quedan ${varios.length - ver})`, "chat-modelos-mas", "boton boton-secundario boton-compacto"));
      }
      if (M.propuestas.length) {
        const ol = nodo("ol", "importador-chat-modelos-lista");
        ol.setAttribute("aria-label", "Propuestas por confirmar");
        for (const x of M.propuestas.slice(0, T.propuestasVer || MODELOS_PAGINA)) ol.append(pintarPropuestaModelo(x, p));
        d.append(nodo("p", "importador-chat-sub", "Parecidos sin confirmar (no se unen solos):"), ol);
        if (M.propuestas.length > (T.propuestasVer || MODELOS_PAGINA)) d.append(boton(`Mostrar más propuestas (quedan ${M.propuestas.length - (T.propuestasVer || MODELOS_PAGINA)})`, "chat-propuestas-mas", "boton boton-secundario boton-compacto"));
      }
      d.append(pintarEquivalencias(eqs, p));
      return d;
    }
    function pintarModelo(cl) {
      const li = nodo("li", `importador-chat-modelo${cl.dudas.size ? " es-dudosa" : ""}`);
      li.id = `imp-chat-modelo-${cl.id}`;
      const activos = cl.miembros.filter((x) => !cl.dudas.has(x.g.id));
      const L = enPase("L", enElLote);
      const h = nodo("h5", "importador-chat-modelo-titulo", nombreModelo(cl.principal));
      h.id = `${li.id}-titulo`;
      h.tabIndex = -1;
      li.setAttribute("aria-labelledby", h.id);
      const fotos = activos.reduce((n, x) => n + fotosDe(x.g), 0);
      const enLote = activos.map((x) => primerColorEnLote(x.g, L)).find(Boolean);
      li.append(h, nodo("p", "importador-chat-modelo-cuenta", `${plural(cl.miembros.length, "publicación", "publicaciones")} → 1 ficha con ${plural(activos.length, "color propuesto", "colores propuestos")} · ${plural(fotos, "foto", "fotos")}${cl.dudas.size ? ` · ${cl.dudas.size} por revisar` : ""}${enLote ? ` · ya en la ficha ${ctx.numero(enLote.ficha)}` : ""}`),
        nodo("p", "campo-ayuda", cl.motivo));
      const ol = nodo("ol", "importador-chat-variantes");
      ol.setAttribute("aria-label", `Colores propuestos de ${nombreModelo(cl.principal)}`);
      let n = 0;
      for (const x of cl.miembros) {
        const duda = cl.dudas.get(x.g.id);
        if (!duda) n += 1;
        const fila = nodo("li", `importador-chat-variante${duda ? " es-dudosa" : ""}`);
        const pieza = x.g.piezas.find((y) => y.rol !== "fuera");
        const e = pieza ? estadoPieza(T.piezas.get(pieza.id)) : null;
        fila.append(pintarMini(e?.archivo && e.estado !== "error" ? e.archivo.id : null, `Publicación ${numeroG(x.g)}`));
        const L2 = leerTexto(mensajePrincipal(x.g).texto);
        const importes = importesDe(x.g);
        const precios = importes.length ? importes.map(precioCorto).join(" · ") : L2.precios.length ? L2.precios.map(ctx.formatoPesos).join(" · ") : "sin precio";
        const datos = nodo("div", "importador-chat-variante-datos");
        const nombre = L2.color ? ctx.mayus(L2.color) : "";
        datos.append(nodo("p", "importador-chat-dato", `${duda ? "Por revisar" : `Color ${n}`}${nombre ? ` · ${nombre}` : " · sin nombre de color (por revisar)"} · publicación ${numeroG(x.g)}`),
          nodo("p", "importador-chat-dato", `Tallas: ${L2.tallas.length ? L2.tallas.join(", ") : "por revisar"} · Precio del proveedor: ${precios} · ${plural(fotosDe(x.g), "foto", "fotos")}${cl.miembros.length > 1 && nombreModelo(x.nombre) !== nombreModelo(cl.principal) ? ` · publicada como «${nombreModelo(x.nombre)}»` : ""}`));
        if (duda) datos.append(nodo("p", "editor-nota", duda));
        const acciones = nodo("div", "editor-botones");
        const ver = boton("Ver publicación", "chat-modelo-ver", "boton boton-texto boton-mini", { grupo: x.g.id });
        ver.setAttribute("aria-label", `Ver la publicación ${numeroG(x.g)}`);
        const separar = boton("Separar", "chat-modelo-separar", "boton boton-texto boton-mini", { grupo: x.g.id });
        separar.setAttribute("aria-label", `Separar la publicación ${numeroG(x.g)} de este modelo (otra ficha)`);
        acciones.append(ver, separar);
        if (duda && /misma foto/.test(duda)) { const otro = boton("Es otro color", "chat-modelo-otro-color", "boton boton-secundario boton-mini", { grupo: x.g.id }); otro.setAttribute("aria-label", `La publicación ${numeroG(x.g)} es otro color del modelo`); acciones.prepend(otro); }
        datos.append(acciones);
        fila.append(datos);
        ol.append(fila);
      }
      const pie = nodo("div", "editor-botones");
      const deshacerB = boton("Deshacer la agrupación", "chat-modelo-deshacer", "boton boton-secundario boton-mini", { modelo: cl.id });
      deshacerB.setAttribute("aria-label", `Deshacer la agrupación de ${nombreModelo(cl.principal)}: cada publicación, en su propia ficha`);
      pie.append(deshacerB);
      li.append(ol, pie);
      return li;
    }
    // Nombres distintos con los que llegan las publicaciones de un modelo (para elegir el principal).
    const nombresDe = (cl) => [...new Map(cl.miembros.map((x) => [x.ident.clave || nombreModelo(x.nombre), x.nombre])).values()];
    function pintarPropuestaModelo(x, p) {
      const li = nodo("li", "importador-chat-modelo es-dudosa");
      li.id = `imp-chat-propuesta-${x.id.replace("~", "-")}`;
      const a = nombreModelo(x.a.principal);
      const b = nombreModelo(x.b.principal);
      const h = nodo("h5", "importador-chat-modelo-titulo", `¿Mismo modelo? «${a}» (${plural(x.a.miembros.length, "publicación", "publicaciones")}) y «${b}» (${plural(x.b.miembros.length, "publicación", "publicaciones")})`);
      h.id = `${li.id}-titulo`;
      h.tabIndex = -1;
      li.setAttribute("aria-labelledby", h.id);
      const fotos = nodo("div", "importador-chat-comparar");
      for (const cl of [x.a, x.b]) {
        const g = cl.miembros[0].g;
        const pieza = g.piezas.find((y) => y.rol !== "fuera");
        const e = pieza ? estadoPieza(T.piezas.get(pieza.id)) : null;
        fotos.append(pintarMini(e?.archivo && e.estado !== "error" ? e.archivo.id : null, `Publicación ${numeroG(g)}`));
      }
      li.append(h, nodo("p", "campo-ayuda", `${x.motivo} Las tallas y el precio no cuentan: compara las fotos. Hasta confirmarlo, cada uno es su propia ficha.`), fotos);
      const nombres = opcionesPrincipal(x);
      const elegido = T.principal?.[x.id] ?? principalPorDefecto(nombres);
      const f = nodo("fieldset", "editor-opciones");
      f.append(nodo("legend", "", "Nombre principal de la ficha"));
      const lista = nodo("div", "editor-opciones-lista");
      nombres.forEach((n, i) => lista.append(radio(`${li.id}-principal`, String(i), nombreModelo(n), i === Number(elegido), { chatPrincipal: x.id })));
      f.append(lista);
      li.append(f);
      li.append(nodo("p", "campo-ayuda", p ? `Al unirlas se recuerda la equivalencia para el proveedor «${ctx.novedades().nombreProveedor(p)}» (solo ese proveedor; puedes quitarla después). No cambia fichas ya añadidas ni guardadas.` : "Con el Perfil general no hay proveedor: la unión vale solo para esta revisión. Elige un perfil de proveedor (o el proveedor en «Novedades y diferencias») para recordarla."));
      const fila = nodo("div", "editor-botones");
      fila.append(boton("Unir: es el mismo modelo", "chat-modelo-unir", "boton boton-secundario boton-compacto", { propuesta: x.id }), boton("Son modelos distintos", "chat-modelo-distintos", "boton boton-texto boton-compacto", { propuesta: x.id }));
      li.append(fila);
      return li;
    }
    function pintarEquivalencias(eqs, p) {
      const d = nodo("details", "importador-original");
      d.id = "imp-chat-equivalencias";
      const quien = p ? `«${ctx.novedades().nombreProveedor(p)}»` : "";
      d.append(nodo("summary", "", p ? `Equivalencias de nombres de ${quien} (${eqs.length})` : "Equivalencias de nombres (sin proveedor)"));
      if (!p) { d.append(nodo("p", "campo-ayuda", "Las equivalencias son de un proveedor: con el Perfil general no se usan ni se guardan, para no mezclar proveedores.")); return d; }
      if (!eqs.length) { d.append(nodo("p", "campo-ayuda", `Todavía no hay equivalencias para ${quien}. Se crean al confirmar una propuesta.`)); return d; }
      d.append(nodo("p", "campo-ayuda", "Solo para este proveedor y en este navegador. Quitar o cambiar una equivalencia no toca las fichas ya añadidas al lote ni las guardadas. Reconocer un nombre no identifica un color de tu inventario."));
      const ul = nodo("ul", "importador-chat-nombres");
      for (const e of eqs) {
        const li = nodo("li");
        li.append(nodo("p", "importador-chat-dato", `«${nombreModelo(e.principal)}» (principal) = ${e.alternativas.map((n) => `«${nombreModelo(n)}»`).join(", ")}`));
        const est = ctx.texto().estadoEquivalencia(e);
        if (est.contradictoria) { const n = nodo("p", "editor-nota", `Mezcla públicos distintos (${est.publicos.map(ctx.textoPublico).join(" y ")}): no se aplica. Quita el nombre que no corresponde o la equivalencia.`); n.prepend(nodo("span", "importador-revisar", "Revisar"), " "); li.append(n); li.classList.add("es-revisar"); }
        else if (est.sinPublico.length) li.append(nodo("p", "campo-ayuda", `${est.sinPublico.map((n) => `«${nombreModelo(n)}»`).join(", ")} no ${est.sinPublico.length === 1 ? "dice" : "dicen"} el público: no se usa para agrupar solo (se confirma en la revisión).`));
        const fila = nodo("div", "editor-botones");
        e.alternativas.forEach((n, i) => {
          const usar = boton(`Usar «${nombreModelo(n)}» como principal`, "chat-equiv-principal", "boton boton-texto boton-mini", { equiv: e.id, indice: String(i) });
          const quitar = boton(`Quitar «${nombreModelo(n)}»`, "chat-equiv-quitar-nombre", "boton boton-texto boton-mini", { equiv: e.id, indice: String(i) });
          fila.append(usar, quitar);
        });
        fila.append(boton("Quitar la equivalencia", "chat-equiv-quitar", "boton boton-secundario boton-mini", { equiv: e.id }));
        li.append(fila);
        ul.append(li);
      }
      d.append(ul);
      return d;
    }
    function pintarFormato() {
      const st = c();
      const L = T.lectura;
      const d = nodo("details", "importador-original importador-chat-formato");
      d.id = "imp-chat-formato";
      d.open = L.ambiguo;
      const nombres = { dma: "día/mes/año", mda: "mes/día/año", amd: "año-mes-día" };
      const zona = X().ZONAS.find(([z]) => z === st.zona)?.[1] || st.zona;
      const s = nodo("summary", "", `Fechas: ${nombres[L.orden]} · ${zona}${st.confirmado ? " · confirmado" : L.ambiguo ? " · por confirmar" : ""}`);
      if (L.ambiguo) s.append(" ", nodo("span", "importador-revisar", "Revisar"));
      d.append(s, nodo("p", "campo-ayuda", `${L.prueba} Ejemplo: «${T.mensajes[0].original.split("\n")[0].replace(/^[^\d[]*/, "").slice(0, 30)}…» se lee como ${momento(T.mensajes[0])}. ${L.conSegundos ? "" : "Este formato no trae segundos. "}El periodo usa la fecha escrita en cada mensaje, nunca la de los archivos.`));
      if (L.posibles.length > 1) {
        const g = nodo("fieldset", "editor-opciones");
        g.append(nodo("legend", "", "Orden de las fechas"));
        const lista = nodo("div", "editor-opciones-lista");
        for (const o of L.posibles) lista.append(radio("imp-chat-orden", o, nombres[o], (st.orden || L.orden) === o, { chatOrden: "1" }));
        g.append(lista);
        d.append(g);
      }
      const gz = nodo("fieldset", "editor-opciones");
      gz.append(nodo("legend", "", "Zona horaria del teléfono que exportó el chat"));
      const lista = nodo("div", "editor-opciones-lista");
      for (const [z, t] of X().ZONAS) lista.append(radio("imp-chat-zona", z, t, st.zona === z, { chatZona: "1" }));
      gz.append(lista, nodo("p", "campo-ayuda", "Sirve para reconocer el mismo mensaje en otra exportación. No cambia los días del periodo."));
      d.append(gz);
      if (!st.confirmado) d.append(boton("Confirmar fechas y zona horaria", "chat-confirmar-fechas", "boton boton-secundario boton-compacto"));
      return d;
    }
    function pintarArchivos(k) {
      const st = c();
      const d = nodo("details", "importador-original importador-chat-archivos");
      d.id = "imp-chat-detalle-archivos";
      d.append(nodo("summary", "", "Archivos de la exportación: PDF, faltantes y sin referencia"));
      const lista = (tituloLista, elementos, clase = "") => {
        if (!elementos.length) return;
        const ul = nodo("ul", "importador-chat-nombres");
        for (const x of elementos.slice(0, 40)) ul.append(x instanceof Node ? x : nodo("li", "", x));
        if (elementos.length > 40) ul.append(nodo("li", "", `… y ${elementos.length - 40} más`));
        d.append(nodo("p", `importador-chat-sub ${clase}`.trim(), tituloLista), ul);
      };
      lista(`PDF adjuntos (${k.pdf.length}): se llevan a «Importar catálogo PDF», donde se elige su papel.`, k.pdf.map(({ h, m, r }) => {
        const li = nodo("li", "", `${h.nombre} · ${momento(m)} · `);
        const a = r.archivo;
        if (r.estado === "encontrado" && T.fuentes.has(a.id)) { const b = boton("Llevar a «Importar catálogo PDF»", "chat-pdf", "boton boton-secundario boton-mini", { archivo: a.id }); b.setAttribute("aria-label", `Llevar ${h.nombre} a Importar catálogo PDF`); li.append(b); }
        else li.append(r.estado === "ambiguo" ? "varios archivos con ese nombre" : r.estado === "falta" ? "el archivo no está" : "vuelve a elegir la exportación");
        return li;
      }));
      lista(`Fotos referenciadas sin archivo (${k.faltan.length}):`, k.faltan.map((x) => `${x.nombre} · ${momento(x.m)}${x.parecidos?.length ? ` · hay un archivo con otro uso de mayúsculas (${x.parecidos[0].nombre}): renómbralo si es el mismo` : ""}`));
      lista(`Fotos que no se pueden usar (${k.errores.length}):`, k.errores.map((x) => `${x.nombre}: ${x.motivo}`));
      lista(`Archivos sin referencia en el texto (${k.sinReferencia.length}): no se asocian a ningún mensaje.`, k.sinReferencia.map((a) => a.ruta));
      lista(`Otros adjuntos (${k.otros.length}): vídeos, audios, contactos o documentos. No son fotografías y no se usan.`, k.otros.map(({ h, m }) => `${h.nombre} · ${momento(m)}`));
      lista(`Archivos rechazados (${st.rechazados.length}):`, st.rechazados.map((x) => `${x.ruta}: ${x.motivo}`));
      if (d.childElementCount === 1) d.append(nodo("p", "campo-ayuda", "Todo lo que nombra el chat está en la exportación."));
      return d;
    }
    function pintarPeriodo() {
      const st = c();
      const s = nodo("fieldset", "editor-opciones importador-chat-periodo");
      s.id = "imp-chat-filtro";
      s.append(nodo("legend", "", "Periodo y remitentes"));
      const todos = boton("Todos los días", "chat-dia", `boton boton-compacto ${!st.rango.desde && !st.rango.hasta ? "boton-principal" : "boton-secundario"}`, { dia: "" });
      todos.setAttribute("aria-pressed", String(!st.rango.desde && !st.rango.hasta));
      const dias = T.lectura.dias;
      const botones = dias.slice(-45).map((d) => {
        const elegido = st.rango.desde === d.fecha && st.rango.hasta === d.fecha;
        const b = boton(`${dia(d.fecha)} · ${plural(d.fotos, "foto", "fotos")}${d.omitidas ? `, ${plural(d.omitidas, "omitida", "omitidas")}` : ""}`, "chat-dia", `boton boton-compacto ${elegido ? "boton-principal" : "boton-secundario"}`, { dia: d.fecha });
        b.id = `imp-chat-dia-${d.fecha}`;
        b.setAttribute("aria-pressed", String(elegido));
        return b;
      });
      s.append(grupoBotones("Días del chat", todos, ...botones));
      if (dias.length > 45) s.append(nodo("p", "campo-ayuda", "Se muestran los últimos 45 días; para otros, escribe el rango."));
      const fila = nodo("div", "campos-fila");
      for (const [k, etiqueta] of [["desde", "Desde"], ["hasta", "Hasta"]]) {
        const x = campo({ id: `imp-chat-${k}`, etiqueta, valor: st.rango[k], tipo: "date", datos: { chatRango: k } });
        const i = x.querySelector("input");
        i.min = dias[0]?.fecha || "";
        i.max = dias[dias.length - 1]?.fecha || "";
        fila.append(x);
      }
      s.append(fila);
      if (T.lectura.remitentes.length > 1) {
        const d = nodo("details", "importador-original");
        d.id = "imp-chat-remitentes";
        d.append(nodo("summary", "", `Remitentes (${st.remitentes === null ? "todos" : `${st.remitentes.length} de ${T.lectura.remitentes.length}`})`));
        const lista = nodo("div", "editor-opciones-lista");
        T.lectura.remitentes.forEach((r, i) => lista.append(casilla(`imp-chat-remitente-${i}`, `${r.nombre} (${r.n})`, st.remitentes === null || st.remitentes.includes(r.nombre), { chatRemitente: r.nombre })));
        d.append(lista);
        s.append(d);
      }
      return s;
    }
    function pintarSeleccion() {
      const caja = nodo("div", "importador-chat-seleccion");
      caja.id = "imp-chat-seleccion";
      caja.setAttribute("role", "group");
      caja.setAttribute("aria-label", "Acciones para lo elegido");
      const b = (texto, accion, datos) => boton(texto, accion, "boton boton-secundario boton-mini", datos);
      if (T.fotos.size) {
        const fila = nodo("div", "importador-chat-acciones");
        fila.append(nodo("strong", "", `${plural(T.fotos.size, "foto elegida", "fotos elegidas")}:`), b("Separar en un grupo nuevo", "chat-sel-separar"), ...ROLES.map(([v, t]) => { const x = b({ foto: "Mismo color", color: "Otro color" }[v] || t, "chat-sel-rol", { rol: v }); x.setAttribute("aria-label", t); return x; }), boton("Quitar la selección", "chat-sel-limpiar", "boton boton-texto boton-mini"));
        const mover = campo({ id: "imp-chat-sel-destino", etiqueta: "Mover a la publicación n.º", valor: "", modo: "numeric", max: 6, datos: { chatSelDestino: "1" } });
        mover.classList.add("importador-chat-mover");
        mover.append(b("Mover", "chat-sel-mover"));
        caja.append(fila, mover);
      }
      if (T.grupos.size) {
        const fila = nodo("div", "importador-chat-acciones");
        fila.append(nodo("strong", "", `${plural(T.grupos.size, "publicación seleccionada", "publicaciones seleccionadas")}:`));
        if (T.grupos.size > 1) fila.append(b("Unir en una", "chat-sel-unir"));
        fila.append(b("Incluir en el lote", "chat-sel-incluir", { valor: "1" }), b("No incluir", "chat-sel-incluir", { valor: "" }), b("Son zapatillas", "chat-sel-tipo", { tipo: "calzado" }), b("Excluir: no son zapatillas", "chat-sel-excluir"), boton("Quitar la selección", "chat-sel-limpiar", "boton boton-texto boton-mini"));
        caja.append(fila);
      }
      return caja;
    }
    function pintarGrupo(r) {
      const { g } = r;
      const id = `imp-chat-${g.id}`;
      // Rediseño: estados distinguibles a simple vista: seleccionada (para gestionar), incluida (para añadir) y en el lote.
      const li = nodo("li", `importador-chat-grupo${g.incluir ? " es-marcado" : ""}${r.bloqueos.length && !r.hecho ? " es-dudosa" : ""}${T.grupos.has(g.id) ? " es-seleccionada" : ""}${r.hecho ? " es-en-lote" : ""}`);
      li.id = id;
      const m = mensajePrincipal(g);
      const L = m ? leerTexto(m.texto) : null;
      const nombre = L && (L.marca || L.modelo) ? [L.marca, L.modelo].filter(Boolean).map(ctx.mayus).join(" ") : m ? m.texto.split("\n").find((t) => t.trim())?.trim().slice(0, 80) : "Fotos sin descripción";
      const h = nodo("h4", "importador-fragmento-titulo", `Publicación ${numeroG(g)} · ${nombre}`);
      h.id = `${id}-titulo`;
      h.tabIndex = -1;
      li.setAttribute("aria-labelledby", h.id);
      const cab = nodo("div", "importador-fragmento-cabecera");
      // «Seleccionar»: para gestionar en bloque (eliminar, unir…). «Incluir en el lote»: preparada para incorporar.
      cab.append(h, casilla(`${id}-elegir`, "Seleccionar", T.grupos.has(g.id), { chatGrupo: g.id }));
      if (r.hecho) cab.append(nodo("span", "importador-pdf-estado", "En el lote"));
      else cab.append(casilla(`${id}-incluir`, "Incluir en el lote", g.incluir, { chatIncluir: g.id }));
      const ms = mensajesDe(g);
      const origenes = { exacta: "Asociación exacta: el mensaje trae su descripción y su archivo.", confirmada: "Agrupación confirmada por ti.", manual: "Agrupación hecha por ti.", suelta: "Fotos sin descripción propia.", texto: "Descripción sin fotografías." };
      li.append(cab, nodo("p", "importador-pdf-procedencia", `${momento(ms[0])}${ms.length > 1 && (ms[ms.length - 1].fecha !== ms[0].fecha || hora(ms[ms.length - 1].hora) !== hora(ms[0].hora)) ? ` a ${ms[ms.length - 1].fecha === ms[0].fecha ? hora(ms[ms.length - 1].hora) : momento(ms[ms.length - 1])}` : ""} · ${[...new Set(ms.map((x) => x.remitente))].join(", ")} · ${origenes[g.origen] || ""}${ms[0].fecha !== ms[ms.length - 1].fecha ? " Cruza la medianoche." : ""}`));
      for (const t of r.procedencia) li.append(nodo("p", "importador-chat-procedencia", t));
      for (const t of r.avisos) li.append(nodo("p", "editor-nota", t));
      if (r.fuera.length) li.append(pintarFuera(r));
      if (g.propuesta) li.append(pintarPropuesta(r));
      // Descripción y datos leídos.
      const desc = T.porId.get(g.desc);
      const texto = desc || (g.piezas.length === 1 ? textoPropio(T.piezas.get(g.piezas[0].id)) : null);
      if (texto) li.append(nodo("p", "importador-fragmento-texto", texto.texto));
      if (L && !g.propuesta) li.append(nodo("p", "importador-pdf-datos", datosLeidos(m)));
      // Etapa 24: su agrupación por modelo (o por qué no se agrupa).
      const fueraModelo = modelos().fuera.get(g.id);
      if (r.modelo) li.append(pintarEnModelo(r));
      else if (fueraModelo === "separada") {
        const p = nodo("p", "importador-chat-procedencia", "Separada de su modelo: se añade como otra ficha. ");
        p.id = `${id}-modelo`;
        p.append(boton("Volver a agrupar", "chat-modelo-reagrupar", "boton boton-texto boton-mini", { grupo: g.id }));
        li.append(p);
      } else if (fueraModelo === "inventario") li.append(nodo("p", "importador-chat-procedencia", "No se agrupa por modelo: su foto ya está relacionada con tu inventario y se resuelve en «Novedades y diferencias»."));
      if (g.piezas.length) li.append(pintarPiezas(r));
      const detalles = nodo("div", "importador-chat-detalles");
      const original = nodo("details", "importador-original");
      original.id = `${id}-original`;
      original.append(nodo("summary", "", `Mensajes originales (${ms.length})`));
      for (const x of ms) original.append(nodo("p", "importador-original-texto", x.original));
      detalles.append(original);
      if (g.piezas.length) detalles.append(pintarCambiarDesc(g));
      li.append(detalles);
      // Clasificación.
      const tipo = nodo("fieldset", `editor-opciones importador-pdf-tipo${r.tipo.tipo === "revisar" ? " es-revisar" : ""}`);
      tipo.append(nodo("legend", "", "Clasificación"));
      const opciones = nodo("div", "editor-opciones-lista");
      for (const [v, t] of [["calzado", "Calzado"], ["otro", "Otro artículo"], ["revisar", "Por revisar"]]) opciones.append(radio(`${id}-tipo`, v, t, r.tipo.tipo === v, { chatTipo: g.id }));
      tipo.append(opciones, nodo("p", "campo-ayuda", r.tipo.motivo));
      li.append(tipo);
      if (g.incluir && !r.hecho) li.append(pintarRelacion(g));
      if (r.guardada) li.append(nodo("p", "editor-nota", "Su ficha ya está guardada y hay fotografías nuevas: añádela como entrada nueva y en «Novedades y diferencias» elige «Añadir otra fotografía a un color existente»."));
      if ((r.repetida && !r.enLote) || r.guardada || g.repetir) li.append(casilla(`${id}-repetir`, "Añadirla de todas formas como entrada nueva", g.repetir, { chatRepetir: g.id }));
      if (r.completar) li.append(nodo("p", "editor-nota", `Ya está en el lote y ahora hay ${plural(r.completar, "fotografía más", "fotografías más")}: usa «Completar en el lote» o «Añadir al lote».`));
      if (r.bloqueos.length && !r.hecho && (g.incluir || g.propuesta || T.intento === g.id || T.grupos.has(g.id))) {
        const ul = nodo("ul", "importador-chat-bloqueos");
        ul.id = `${id}-bloqueos`;
        for (const b of r.bloqueos) ul.append(nodo("li", "", b));
        li.append(ul);
      }
      // Acciones de ESTA publicación: añadirla sola, excluirla (no es zapatilla) o quitarla de la revisión.
      const fila = nodo("div", "editor-botones importador-chat-grupo-acciones");
      if (!r.hecho) {
        const una = boton("Añadir esta publicación al lote", "chat-anadir-una", "boton boton-secundario boton-compacto", { grupo: g.id });
        una.setAttribute("aria-describedby", h.id);
        fila.append(una);
      }
      const excluir = boton("Excluir: no es una zapatilla", "chat-excluir", "boton boton-texto boton-compacto", { grupo: g.id });
      excluir.setAttribute("aria-label", `Excluir la publicación ${numeroG(g)}: no es una zapatilla`);
      const quitar = boton("Eliminar de esta revisión", "chat-eliminar-una", "boton boton-texto boton-compacto", { grupo: g.id });
      quitar.setAttribute("aria-label", `Eliminar la publicación ${numeroG(g)} de esta revisión`);
      fila.append(excluir, quitar);
      li.append(fila);
      return li;
    }
    function pintarEnModelo(r) {
      const { g, R } = r;
      const cl = r.modelo;
      const p = nodo("p", "importador-chat-procedencia importador-chat-en-modelo");
      p.id = `imp-chat-${g.id}-modelo`;
      const nombre = `«${nombreModelo(cl.principal)}» (${plural(cl.miembros.length, "publicación", "publicaciones")})`;
      p.append(cl.dudas.has(g.id) ? `Modelo ${nombre}: por revisar antes de añadirla. `
        : R.modo === "color" ? `Va como otro color en la ficha de la publicación ${R.destino}: modelo ${nombre}. `
          : `Agrupada por modelo ${nombre}: añadidas juntas forman una ficha, con un color por publicación. `);
      p.append(boton("Ver el modelo", "chat-modelo-ir", "boton boton-texto boton-mini", { modelo: cl.id }), " ", boton("Separar de su modelo", "chat-modelo-separar", "boton boton-texto boton-mini", { grupo: g.id }));
      return p;
    }
    // «Excluidos»: lo que no es una zapatilla, compacto, con su motivo y la forma de restaurarlo.
    function pintarExcluidos(lista) {
      const d = nodo("details", "importador-original importador-chat-excluidos");
      d.id = "imp-chat-excluidos";
      if (!lista.length) { d.hidden = true; return d; }
      d.append(nodo("summary", "", `Excluidos (${lista.length}): no son zapatillas`),
        nodo("p", "campo-ayuda", "No se muestran en las vistas ni se pueden añadir al lote. Revisa el motivo; si alguno sí es una zapatilla, restáuralo."));
      const ul = nodo("ul", "importador-chat-excluidos-lista");
      for (const r of lista) {
        const m = mensajePrincipal(r.g);
        const li = nodo("li");
        li.id = `imp-chat-${r.g.id}-excluida`;
        li.append(nodo("p", "", `Publicación ${numeroG(r.g)} · ${m ? m.texto.split("\n").find((t) => t.trim())?.trim().slice(0, 90) : "Fotos sin descripción"}`), nodo("p", "campo-ayuda", r.tipo.motivo));
        const b = boton("Es una zapatilla: restaurar", "chat-restaurar", "boton boton-secundario boton-mini", { grupo: r.g.id });
        b.setAttribute("aria-label", `Restaurar la publicación ${numeroG(r.g)}: es una zapatilla`);
        li.append(b);
        ul.append(li);
      }
      d.append(ul);
      return d;
    }
    function datosLeidos(m) {
      const L = leerTexto(m.texto);
      const importes = ctx.pdf().leerImportes(m.texto.split("\n"));
      const precios = importes.length ? importes.map((x) => `${ctx.formatoPesos(x.importe)}${x.general ? "" : ` (condicionado: ${x.condicion.toLocaleLowerCase("es")})`}`).join(" · ") : L.precios.map(ctx.formatoPesos).join(" · ") || (L.precio ? ctx.formatoPesos(L.precio) : "");
      const dato = (n, v) => `${n}: ${v || "pendiente"}`;
      return [dato("Marca", L.marca && ctx.mayus(L.marca)), dato("Modelo", L.modelo && ctx.mayus(L.modelo)), dato("Público", ctx.textoPublico(L.publico)), dato("Tallas", L.tallas.length ? `${L.tallas[0]} a ${L.tallas[L.tallas.length - 1]}` : ""), dato("Color", L.color && ctx.mayus(L.color)),
        dato("Precio del proveedor", precios && `${precios}${importes.length > 1 || L.precios.length > 1 ? " (se elige en la ficha; ninguno se elige solo)" : ""}`)].join(" · ");
    }
    function pintarFuera(r) {
      const { g } = r;
      const caja = nodo("div", "importador-pdf-aproximada");
      caja.id = `imp-chat-${g.id}-fuera`;
      caja.setAttribute("role", "group");
      caja.setAttribute("aria-label", "Fuera del periodo");
      const p = nodo("p", "", `${plural(r.fuera.length, "mensaje de este grupo está", "mensajes de este grupo están")} fuera del periodo elegido (${[...new Set(r.fuera.map(momento))].slice(0, 4).join("; ")}). `);
      if (!g.fuera) p.prepend(nodo("span", "importador-revisar", "Revisar"), " ");
      else p.append(g.fuera === "incluir" ? "Se incluyen porque lo decidiste." : "Se dejan fuera: solo se usa lo del periodo.");
      const fila = nodo("div", "editor-botones");
      for (const [v, t] of [["incluir", "Incluir también lo de fuera"], ["excluir", "Usar solo lo del periodo"]]) if (g.fuera !== v) fila.append(boton(t, "chat-fuera", "boton boton-secundario boton-compacto", { grupo: g.id, valor: v }));
      caja.append(p, fila);
      return caja;
    }
    function pintarPropuesta(r) {
      const { g } = r;
      const m = T.porId.get(g.propuesta.desc);
      const otro = g.propuesta.grupo ? grupo(g.propuesta.grupo) : null;
      const caja = nodo("div", "importador-pdf-aproximada importador-chat-propuesta");
      caja.id = `imp-chat-${g.id}-propuesta`;
      caja.setAttribute("role", "group");
      caja.setAttribute("aria-label", "Descripción propuesta");
      const p = nodo("p", "", `¿Estas fotos van con la descripción de las ${hora(m.hora)}? Es una propuesta: ${g.propuesta.motivo} ${otro ? `La foto con descripción (publicación ${numeroG(otro)}) conserva la suya; si confirmas, estas pasan a su grupo y después decides si son vistas, colores u otras zapatillas.` : "Hasta confirmarla no se usa."}`);
      p.prepend(nodo("span", "importador-revisar", "Revisar"), " ");
      const fila = nodo("div", "editor-botones");
      fila.append(boton("Sí, van con esta descripción", "chat-propuesta-si", "boton boton-secundario boton-compacto", { grupo: g.id }), boton("No corresponden", "chat-propuesta-no", "boton boton-secundario boton-compacto", { grupo: g.id }));
      const piezasM = X().piezasDe(m).map((x) => estadoPieza(x)).filter((x) => x.archivo);
      caja.append(p, nodo("p", "importador-fragmento-texto", m.texto));
      if (piezasM.length) { const f = nodo("div", "importador-chat-comparar"); for (const x of piezasM.slice(0, 2)) f.append(pintarMini(x.archivo.id, "Foto con la descripción propuesta")); caja.append(f); }
      caja.append(fila);
      return caja;
    }
    function pintarPiezas(r) {
      const { g } = r;
      const marco = nodo("div", "importador-chat-galeria");
      const adicionales = fotosAdicionales(g).length;
      if (adicionales && g.relacion.modo !== "foto") {
        const fila = nodo("div", "importador-chat-acciones");
        fila.append(nodo("strong", "", "Las demás fotos, todas a la vez:"), ...ROLES.slice(0, 3).map(([v, t]) => boton(t, "chat-roles", "boton boton-secundario boton-mini", { grupo: g.id, rol: v })));
        marco.append(fila);
      }
      const ul = nodo("ul", "importador-chat-fotos");
      let primera = true;
      g.piezas.forEach((x, i) => {
        const p = T.piezas.get(x.id);
        const e = estadoPieza(p);
        const id = `imp-chat-${x.id}`;
        const li = nodo("li", `importador-chat-foto es-${e.estado}${x.rol === "fuera" ? " es-fuera" : ""}`);
        const alt = `Foto ${i + 1} de la publicación ${numeroG(g)}`;
        const mini = pintarMini(e.archivo && e.estado !== "error" ? e.archivo.id : null, alt);
        if (mini.classList.contains("es-vacia")) mini.append(nodo("span", "", e.texto));
        li.append(mini, casilla(`${id}-sel`, `Foto ${i + 1}`, T.fotos.has(x.id), { chatFoto: x.id }));
        const info = [momento(p.m), p.h.tipo === "adjunto" ? p.h.nombre : "sin archivo", e.texto].join(" · ");
        li.append(nodo("p", "importador-chat-dato", info));
        if (r.L.fotos.has(clavePieza(p))) li.append(nodo("p", "importador-chat-dato importador-pdf-estado", `En la ficha ${ctx.numero(r.L.fotos.get(clavePieza(p)).ficha)}`));
        const propia = textoPropio(p);
        if (propia && propia.id !== g.desc) li.append(nodo("p", "importador-chat-dato", `Su descripción: ${propia.texto.split("\n").filter(Boolean).slice(0, 2).join(" · ").slice(0, 120)}`));
        if (e.estado === "ambigua" || (c().elegidos[x.id] && e.candidatos.length > 1)) {
          const f = nodo("fieldset", "editor-opciones importador-chat-candidatos");
          f.append(nodo("legend", "", "¿Cuál es su archivo?"));
          const lista = nodo("div", "editor-opciones-lista");
          for (const a of e.candidatos) { const l = radio(`${id}-archivo`, a.id, `${a.ruta} (${ctx.tamano(a.bytes)})${e.candidatos.every((y) => y.exacta && y.exacta === a.exacta) ? " · idéntico" : ""}`, c().elegidos[x.id] === a.id, { chatElegir: x.id }); l.prepend(pintarMini(a.id, "")); lista.append(l); }
          f.append(lista);
          li.append(f);
        }
        if (x.rol === "fuera") li.append(nodo("p", "importador-chat-dato", "No corresponde: no se añade."), boton("Volver a incluirla", "chat-rol", "boton boton-texto boton-mini", { pieza: x.id, rol: "" }));
        else if (primera) { primera = false; li.append(nodo("p", "importador-chat-dato importador-chat-principal", adicionales ? "Primera: abre la zapatilla y es su principal." : "")); li.append(boton("No corresponde", "chat-rol", "boton boton-texto boton-mini", { pieza: x.id, rol: "fuera" })); }
        else if (g.relacion.modo === "foto") li.append(nodo("p", "importador-chat-dato", "Otra foto del mismo color."), boton("No corresponde", "chat-rol", "boton boton-texto boton-mini", { pieza: x.id, rol: "fuera" }));
        else {
          const f = nodo("fieldset", `editor-opciones importador-chat-rol${x.rol ? "" : " es-revisar"}`);
          f.append(nodo("legend", "", `La foto ${i + 1} es`));
          const lista = nodo("div", "editor-opciones-lista");
          for (const [v, t] of ROLES) lista.append(radio(`${id}-rol`, v, t, x.rol === v, { chatRol: x.id }));
          f.append(lista);
          const pr = boton("Poner primera", "chat-primera", "boton boton-texto boton-mini", { pieza: x.id });
          pr.setAttribute("aria-label", `Poner primera la foto ${i + 1}`);
          li.append(f, pr);
        }
        ul.append(li);
      });
      marco.append(ul);
      return marco;
    }
    // Descripciones cercanas (antes y después) para elegir otra, y «sin descripción».
    function pintarCambiarDesc(g) {
      const d = nodo("details", "importador-original");
      d.id = `imp-chat-${g.id}-cambiar`;
      d.append(nodo("summary", "", "Cambiar la descripción asociada"));
      const ns = g.piezas.map((x) => T.piezas.get(x.id).m.n);
      const [a, b] = [Math.min(...ns), Math.max(...ns)];
      const cercanos = T.mensajes.filter((m) => m.tipo === "mensaje" && m.texto.trim() && (m.n >= a - 12 && m.n <= b + 12 || m.id === g.desc || g.otras.includes(m.id))).slice(0, 40);
      const lista = nodo("div", "editor-opciones-lista importador-chat-descs");
      lista.append(radio(`imp-chat-${g.id}-desc`, "", "Sin descripción (los datos se escriben a mano)", !g.desc, { chatDesc: g.id }));
      for (const m of cercanos) lista.append(radio(`imp-chat-${g.id}-desc`, m.id, `${hora(m.hora)} · ${m.remitente}: ${m.texto.split("\n").filter(Boolean).slice(0, 2).join(" · ").slice(0, 110)}${X().piezasDe(m).length ? " (con foto)" : ""}`, g.desc === m.id, { chatDesc: g.id }));
      d.append(lista);
      return d;
    }
    function pintarRelacion(g) {
      const id = `imp-chat-${g.id}`;
      const f = nodo("fieldset", "editor-opciones importador-pdf-asociar");
      f.append(nodo("legend", "", "Esta publicación es"));
      const lista = nodo("div", "editor-opciones-lista");
      for (const [v, t] of [["ficha", "Otra zapatilla"], ["color", "Otro color de la misma zapatilla que la publicación…"], ["foto", "Otras fotos del mismo color que la publicación…"]]) lista.append(radio(`${id}-relacion`, v, t, g.relacion.modo === v, { chatRelacion: g.id }));
      f.append(lista);
      if (g.relacion.modo !== "ficha") {
        const x = campo({ id: `${id}-destino`, etiqueta: "Número de la publicación", valor: g.relacion.destino, modo: "numeric", max: 6, datos: { chatDestino: g.id }, ayuda: "Sus tallas y precios propios se conservan si esta publicación trae descripción." });
        const e = destinoDe(g).error;
        if (e) { const p = nodo("p", "campo-error", e); p.id = `${id}-destino-error`; x.append(p); x.querySelector("input").setAttribute("aria-invalid", "true"); }
        f.append(x);
      }
      return f;
    }
    // Mensajes que no forman una publicación (saludos, avisos, sistema): a la vista, sin convertirlos en productos.
    function pintarSinUso() {
      const usados = new Set(c().grupos.flatMap((g) => mensajesDe(g).map((m) => m.id)));
      const resto = T.mensajes.filter((m) => !usados.has(m.id) && enRango(m) && (m.tipo !== "mensaje" || deRemitente(m)));
      const d = nodo("details", "importador-original importador-chat-resto");
      d.id = "imp-chat-resto";
      if (!resto.length) { d.hidden = true; return d; }
      const sistema = resto.filter((m) => m.tipo !== "mensaje").length;
      d.append(nodo("summary", "", `${plural(resto.length, "mensaje no forma", "mensajes no forman")} una publicación (${plural(sistema, "aviso de WhatsApp", "avisos de WhatsApp")}, ${plural(resto.length - sistema, "mensaje sin datos de artículo", "mensajes sin datos de artículo")})`));
      for (const m of resto.slice(0, 150)) {
        const p = nodo("p", "importador-original-texto", m.original);
        d.append(p);
        if (m.tipo === "mensaje" && m.texto.trim()) d.append(boton("Tratarlo como una descripción", "chat-describir", "boton boton-texto boton-mini", { mensaje: m.id }));
      }
      if (resto.length > 150) d.append(nodo("p", "campo-ayuda", `… y ${resto.length - 150} más. Acota el periodo para verlos.`));
      return d;
    }

    /* Lugar visible: la publicación junto a la que se trabajaba (o la primera que se ve) y su distancia al borde del
       área que se desplaza (#importador-cuerpo; la ventana no se mueve). Tras volver a pintar se recoloca ESA publicación
       en el mismo sitio; si ya no está, una vecina. */
    function capturarLugar(preferida = "") {
      const caja = document.getElementById("importador-cuerpo");
      if (!caja) return null;
      // El lugar lo conserva esto: el ajuste automático del navegador («scroll anchoring») lo compensaría dos veces.
      caja.style.overflowAnchor = "none";
      const arriba = caja.getBoundingClientRect().top;
      let el = preferida ? document.getElementById(preferida) : null;
      if (el && (el.getBoundingClientRect().bottom < arriba || el.getBoundingClientRect().top > arriba + caja.clientHeight)) el = null;
      // Primero una publicación (lo que se mira); si no hay ninguna a la vista, una sección del importador.
      const visibleEn = (n) => n.getBoundingClientRect().bottom > arriba + 4 && n.getBoundingClientRect().top < arriba + caja.clientHeight;
      // La primera que EMPIEZA dentro del área (lo que se está leyendo); la que solo asoma arriba puede cambiar de alto.
      const grupos = [...document.querySelectorAll("#imp-chat .importador-chat-grupo")];
      const empiezaEn = (n) => n.getBoundingClientRect().top >= arriba - 1 && n.getBoundingClientRect().top < arriba + caja.clientHeight;
      if (!el) el = grupos.find(empiezaEn) || grupos.find(visibleEn) || [...caja.children].find(visibleEn) || null;
      if (!el) return { caja, scroll: caja.scrollTop };
      const vecinas = [el.nextElementSibling?.id, el.previousElementSibling?.id].filter(Boolean);
      return { caja, id: el.id, y: el.getBoundingClientRect().top - arriba, vecinas, scroll: caja.scrollTop };
    }
    function restaurarLugar(l) {
      if (!l?.caja?.isConnected) return;
      let el = l.id ? document.getElementById(l.id) : null;
      for (const v of l.id && !el ? l.vecinas : []) { el = document.getElementById(v); if (el) break; }
      if (!el) { if (!l.id) l.caja.scrollTop = l.scroll; return; }
      const delta = el.getBoundingClientRect().top - l.caja.getBoundingClientRect().top - l.y;
      if (Math.abs(delta) >= 1) l.caja.scrollTop += delta;
    }
    /* Lo fijo arriba (lo seleccionado) y abajo (la barra) nunca tapa lo que recibe el foco o se lleva a la vista: el
       área que se desplaza reserva su altura real como margen de desplazamiento. */
    function ajustarMargenes() {
      const caja = document.getElementById("importador-cuerpo");
      if (!caja) return;
      const sel = document.getElementById("imp-chat-seleccion");
      // Solo si de verdad queda fijo arriba (en pantallas estrechas no lo es: reservar su altura haría saltar la vista).
      const fijo = sel && getComputedStyle(sel).position === "sticky";
      caja.style.scrollPaddingTop = fijo ? `${Math.ceil(sel.getBoundingClientRect().height) + 12}px` : "";
      caja.style.overflowAnchor = document.getElementById("imp-chat") ? "none" : "";

    }
    // Repinta todo el importador (p. ej. al añadir fichas) sin mover lo que se está mirando.
    function pintarTodoQuieto() {
      const l = capturarLugar(T.ancla);
      ctx.pintar();
      restaurarLugar(l);
      ajustarMargenes();
    }
    function repintar() {
      const actual = document.getElementById("imp-chat");
      if (!lote()?.chat || !$("#importador")?.open) return; // con el importador cerrado se pinta al volver a abrirlo
      if (!actual) { ctx.pintar(); return; }
      const lugar = capturarLugar(T.ancla);
      T.ancla = "";
      const activo = document.activeElement?.id;
      const abiertos = [...actual.querySelectorAll("details[open]")].map((d) => d.id).filter(Boolean);
      const escritos = document.getElementById("imp-chat-sel-destino")?.value || "";
      actual.replaceWith(pintar());
      for (const id of abiertos) { const d = document.getElementById(id); if (d) d.open = true; }
      const destino = document.getElementById("imp-chat-sel-destino");
      if (destino) destino.value = escritos;
      if (activo && document.getElementById(activo)) document.getElementById(activo).focus({ preventScroll: true });
      restaurarLugar(lugar);
      ajustarMargenes();
      pintarBarraPie();
      ctx.programarGuardado();
      ctx.pintarPie();
    }
    function tras(foco = "") {
      normalizarGrupos();
      repintar();
      if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
    }

    // ------------------------------------------------------------------ correcciones
    const fotosAdicionales = (g) => g.piezas.filter((x) => x.rol !== "fuera").slice(1);

    function cambiarRolAdicional(piezas, rol) {
      let cambiadas = 0;
      for (const pieza of piezas) {
        if (pieza.rol === rol) continue;
        pieza.rol = rol;
        cambiadas += 1;
      }
      return cambiadas;
    }

    function clasificarSeleccion(rol) {
      if (!["foto", "color"].includes(rol) || T.leyendo || T.comprobando || T.anadiendo) return;
      let actualizadas = 0, fotos = 0, incorporadas = 0, sinAdicionales = 0, iguales = 0, asociadas = 0;
      for (const { g, hecho } of resumen().filas.filter((x) => T.grupos.has(x.g.id) && enVista(x, c().vista))) {
        if (hecho) { incorporadas += 1; continue; }
        if (g.relacion.modo === "foto") { asociadas += 1; continue; }
        const piezas = fotosAdicionales(g);
        if (!piezas.length) { sinAdicionales += 1; continue; }
        const cambiadas = cambiarRolAdicional(piezas, rol);
        if (!cambiadas) { iguales += 1; continue; }
        actualizadas += 1;
        fotos += cambiadas;
      }
      const omitidas = [
        incorporadas && `${incorporadas} ya en el lote`,
        sinAdicionales && `${sinAdicionales} sin fotos adicionales`,
        iguales && `${iguales} con la misma clasificación`,
        asociadas && `${asociadas} asociadas como fotos a otra publicación`
      ].filter(Boolean);
      T.aviso = T.avisoClasificacion = `${plural(actualizadas, "publicación actualizada", "publicaciones actualizadas")} · ${plural(fotos, "foto modificada", "fotos modificadas")}.${omitidas.length ? ` Se omitieron ${omitidas.join(", ")}.` : ""}`;
      repintar();
      document.getElementById("imp-chat-barra-estado")?.focus({ preventScroll: true });
    }

    const grupoDePieza = (id) => c().grupos.find((g) => g.piezas.some((x) => x.id === id)) || null;
    function sacar(ids) {
      const s = new Set(ids);
      const fuera = [];
      for (const g of c().grupos) {
        for (const x of g.piezas) if (s.has(x.id)) fuera.push({ ...x, rol: "", de: g });
        g.piezas = g.piezas.filter((x) => !s.has(x.id));
      }
      return fuera;
    }
    const enOrden = (ids) => [...ids].sort((a, b) => T.piezas.get(a).m.n - T.piezas.get(b).m.n || T.piezas.get(a).h.i - T.piezas.get(b).h.i);
    function separarElegidas() {
      const ids = enOrden(T.fotos);
      if (!ids.length) return;
      const fuera = sacar(ids);
      const de = fuera[0].de;
      const propia = ids.map((i) => T.piezas.get(i)).map(textoPropio).find(Boolean);
      const g = grupoNuevo({ piezas: ids.map((id) => ({ id, rol: "" })), desc: propia?.id || "", origen: propia ? "exacta" : "manual" });
      // Sin descripción propia, la del grupo del que sale queda solo propuesta.
      if (!propia && de.desc) g.propuesta = { desc: de.desc, grupo: "", motivo: `venían de la publicación ${numeroG(de)}.` };
      c().grupos.push(g);
      T.fotos.clear();
      tras(`imp-chat-${g.id}-titulo`);
      mensaje(`Publicación ${numeroG(g)} creada con ${plural(ids.length, "foto", "fotos")}.`, "ok");
    }
    function moverElegidas(valor) {
      const d = c().grupos.find((g) => numeroG(g) === Number(valor));
      if (!d) { mensaje("Escribe el número de una publicación de la lista.", "aviso"); document.getElementById("imp-chat-sel-destino")?.focus(); return; }
      const ids = enOrden([...T.fotos].filter((id) => grupoDePieza(id) !== d));
      sacar(ids);
      d.piezas.push(...ids.map((id) => ({ id, rol: "" })));
      if (d.origen === "texto" || d.origen === "suelta") d.origen = "manual";
      T.fotos.clear();
      tras(`imp-chat-${d.id}-titulo`);
      mensaje(`${plural(ids.length, "foto movida", "fotos movidas")} a la publicación ${numeroG(d)}.`, "ok");
    }
    function unirElegidas() {
      const lista = c().grupos.filter((g) => T.grupos.has(g.id));
      if (lista.length < 2) return;
      const [d, ...resto] = lista;
      for (const g of resto) {
        d.piezas.push(...g.piezas.map((x) => ({ id: x.id, rol: "" })));
        for (const m of [g.desc, ...g.otras, g.propuesta && !g.propuesta.grupo ? g.propuesta.desc : ""]) {
          if (!m || m === d.desc) continue;
          if (!d.desc && !d.propuesta && m === g.desc) d.desc = m; else d.otras.push(m);
        }
      }
      const ids = new Set(resto.map((g) => g.id));
      c().grupos = c().grupos.filter((g) => !ids.has(g.id));
      if (d.propuesta && (ids.has(d.propuesta.grupo) || d.desc)) { if (d.desc && d.propuesta.desc !== d.desc) d.otras.push(d.propuesta.desc); else if (!d.desc) d.desc = d.propuesta.desc; d.propuesta = null; }
      d.origen = "manual";
      T.grupos.clear();
      tras(`imp-chat-${d.id}-titulo`);
      mensaje(`Unidas en la publicación ${numeroG(d)}. Cada foto con descripción propia la conserva; decide si son vistas, colores u otras zapatillas.`, "ok");
    }
    function confirmarPropuesta(g) {
      const p = g.propuesta;
      if (!p) return;
      const otro = p.grupo ? grupo(p.grupo) : null;
      if (otro) {
        otro.piezas.push(...g.piezas.map((x) => ({ id: x.id, rol: x.rol === "fuera" ? "fuera" : "" })));
        otro.origen = "confirmada";
        c().grupos = c().grupos.filter((x) => x !== g);
        tras(`imp-chat-${otro.id}-titulo`);
        return;
      }
      g.desc = p.desc;
      g.propuesta = null;
      g.origen = "confirmada";
      tras(`imp-chat-${g.id}-titulo`);
    }
    function cambiarDesc(g, mid) {
      const previa = g.desc;
      g.desc = mid && T.porId.has(mid) ? mid : "";
      g.propuesta = null;
      g.otras = g.otras.filter((m) => m !== g.desc);
      if (previa && previa !== g.desc && esPropia(previa) && g.piezas.some((x) => x.id.startsWith(`${previa}-`))) g.otras.push(previa);
      g.origen = "manual";
      tras(`imp-chat-${g.id}-titulo`);
    }

    // ------------------------------------------------------------------ añadir al lote
    const esTelefono = (t) => /\d[\d\s().-]{6,}\d/.test(t);
    const encabezadoDe = (m) => { const [a, me, d] = m.fecha.split("-"); return `[${d}/${me}/${a}, ${hora(m.hora)}] ${esTelefono(m.remitente) ? "contacto sin nombre" : m.remitente}`.slice(0, 200); };
    // Datos de un color nuevo a partir de sus mensajes.
    function llenar(f, color, { texto, base, piezas, desc, otros, primero }) {
      const st = c();
      const ms = [...new Set([texto, ...piezas.map((p) => p.m), ...otros].filter(Boolean))].sort((a, b) => a.n - b.n);
      color.encabezado = encabezadoDe(texto || ms[0]);
      color.original = ms.map((m) => m.original).join("\n\n").slice(0, 12000);
      const nombres = piezas.filter((p) => p.h.tipo === "adjunto").map((p) => p.h.nombre);
      color.procedencia = `Chat exportado: ${st.nombre}, ${momento(texto || ms[0])}${nombres.length ? ` · ${nombres.slice(0, 3).join(", ")}${nombres.length > 3 ? ` y ${nombres.length - 3} más` : ""}` : ""}`.slice(0, 600);
      color.chat = { huella: st.huella, documento: st.nombre, desc: desc ? clave(desc.id) : "", mensajes: [...new Set(ms.map((m) => clave(m.id)))].slice(0, 200), piezas: piezas.map(clavePieza),
        faltan: piezas.filter(disponible).map(clavePieza), omitidas: piezas.filter((p) => !disponible(p)).map(clavePieza), proveedor: ctx.novedades().proveedorActual(), costes: [], anotado: false, resultado: null };
      if (texto) {
        color.texto = texto.texto.slice(0, 4000);
        ctx.aplicarTexto(f, color);
      } else if (!primero && base) {
        color.preparado = true;
        color.origen = base.clave;
        color.margenAplicado = base.margenAplicado ?? null;
        ctx.proponerDesde(base, color);
        ctx.aplicarRegla(f);
      } else {
        if (primero) for (const k of ["marca", "modelo", "publico"]) f.revisar.add(k);
        for (const k of ["color", "precio", "tallas"]) color.revisar.add(k);
      }
      if (!color.ventaManual && !String(color.venta).trim()) color.revisar.add("venta");
    }
    // Nombre principal de un modelo agrupado (elegido por ti): cuenta como corregido a mano en la ficha.
    function ponerNombre(f, n) {
      if (!n) return;
      if (n.marca) { f.marca = ctx.mayus(n.marca); f.editados.add("marca"); f.revisar.delete("marca"); }
      if (n.modelo) { f.modelo = ctx.mayus(n.modelo); f.editados.add("modelo"); f.revisar.delete("modelo"); }
      if (n.publico) { f.publico = n.publico; f.editados.add("publico"); f.revisar.delete("publico"); ctx.aplicarRegla(f); }
    }
    /* Sin «solo»: todas las incluidas y listas. Con «solo» (id de un grupo): SOLO esa publicación (sus relaciones ya
       confirmadas se validan en su análisis); las marcas y decisiones de las demás no se tocan. */
    async function anadir({ solo = "", seleccion = false } = {}) {
      asegurarT();
      nuevoPase();
      marca("inicio");
      if (T.anadiendo || T.leyendo || ctx.ocupado() || !T.listo) { mensaje("Espera a que termine el proceso en curso.", "aviso"); return; }
      const r = resumen();
      let listos = r.listos;
      let conjunto = null; // ids que se añaden juntos (selección): sus relaciones se validan entre ellos
      let sel = null;
      if (seleccion) {
        sel = seleccionActual(r);
        if (!sel.filas.length) { T.aviso = "No hay publicaciones seleccionadas en esta vista."; repintar(); return; }
        if (!sel.listas.length) {
          T.aviso = sel.pendientes.length
            ? `Ninguna seleccionada se puede añadir todavía: ${plural(sel.pendientes.length, "pendiente", "pendientes")} (${resumenMotivos(sel.pendientes)}). Usa «Ver pendientes» para resolverlas.`
            : `Las ${sel.filas.length} seleccionadas ya están en el lote: no hay nada nuevo que añadir.`;
          mensaje(T.aviso, "aviso");
          repintar();
          return;
        }
        listos = sel.listas;
        conjunto = new Set(listos.map((x) => x.g.id));
      } else if (solo) {
        const g = grupo(solo);
        // Sola: con su modelo solo si la ficha del modelo ya está en el lote (si no, abre ella la ficha).
        conjunto = g ? soloDe(g) : null;
        const a = g && !eliminada(g) ? analisis(g, enElLote(), conjunto) : null;
        if (!a) return;
        if (!a.listo) {
          T.intento = g.id;
          const motivo = a.hecho ? "ya está en el lote." : a.bloqueos[0] || "no tiene nada nuevo que añadir.";
          T.aviso = `Publicación ${numeroG(g)}: ${motivo}`;
          mensaje(T.aviso, "aviso");
          repintar();
          return;
        }
        listos = [a];
      } else if (!listos.length) {
        const x = r.bloqueados[0];
        T.aviso = x ? `Publicación ${numeroG(x.g)}: ${x.bloqueos[0]}` : "Marca «Incluir en el lote» en al menos una publicación, o usa «Añadir esta publicación al lote».";
        mensaje(T.aviso, "aviso");
        repintar();
        return;
      }
      T.aviso = "";
      T.intento = "";
      if (lote().fichas.length + listos.reduce((n, x) => n + x.nuevasFichas, 0) > MAX_FICHAS) { mensaje(`Un lote admite hasta ${MAX_FICHAS} fichas: añade menos publicaciones o guarda primero este lote.`, "aviso"); return; }
      T.comprobando?.control.abort();
      const l = lote();
      const control = new AbortController();
      T.anadiendo = { control, texto: "Añadiendo las fotos al lote:", hechas: 0, total: 0 };
      const vacia = l.fichas.length === 1 && ctx.fichaVacia(l.fichas[0]) ? l.fichas[0] : null;
      const creadas = [];
      const trabajos = [];   // { color, piezas }
      const noCaben = [];
      const colorDeGrupo = new Map(); // grupo → { ficha, color } de su primer color
      const preparados = [];
      const orden = { ficha: 0, color: 1, foto: 2 };
      const maxFotos = ctx.fotos().LIMITES.fotosPorColor;
      let fuera = 0; // fotos que no caben por el máximo de fotos de su color
      /* El espacio de un color es el máximo menos lo que ya tiene y menos lo que tiene reservado: las fotos del chat que
         aún faltan por entrar (las ya encoladas en este proceso están entre ellas). Las que se están decidiendo ahora
         (`piezas`) no se cuentan dos veces. Una que ya estaba pendiente y no cabe sigue pendiente, no se descarta. */
      const encolar = (ref, piezas, previas = new Set()) => {
        const ahora = new Set(piezas.map(clavePieza));
        const reservadas = (ref.color.chat?.faltan || []).filter((k) => !ahora.has(k)).length;
        const libres = maxFotos - ref.color.fotos.length - reservadas;
        const caben = piezas.slice(0, Math.max(0, libres));
        const sobran = piezas.slice(caben.length);
        noCaben.push(...sobran);
        fuera += sobran.length;
        // Las nuevas que no caben no bloquean la ficha, pero quedan anotadas (como omitidas): se ven y se pueden completar después.
        if (ref.color.chat) for (const p of sobran) { const k = clavePieza(p); if (previas.has(k)) continue; ref.color.chat.faltan = ref.color.chat.faltan.filter((x) => x !== k); if (!ref.color.chat.omitidas.includes(k)) ref.color.chat.omitidas.push(k); }
        if (caben.length) trabajos.push({ color: ref.color, piezas: caben });
      };
      // Fotos que se suman a un color que ya estaba: quedan anotadas en él.
      const sumar = (ref, piezas, g) => {
        ref.ficha.pendiente = null;
        const k = ref.color.chat || (ref.color.chat = { huella: c().huella, documento: c().nombre, desc: "", mensajes: [], piezas: [], faltan: [], omitidas: [], proveedor: ctx.novedades().proveedorActual(), costes: [], anotado: false, resultado: null });
        const previas = new Set(k.faltan);
        k.mensajes = [...new Set([...k.mensajes, ...mensajesDe(g, { propuesta: false }).map((m) => clave(m.id))])].slice(0, 200);
        k.piezas = [...new Set([...k.piezas, ...piezas.map(clavePieza)])];
        const listas = piezas.filter(disponible);
        k.omitidas = [...new Set([...k.omitidas, ...piezas.filter((p) => !disponible(p)).map(clavePieza)])].filter((x) => !listas.some((p) => clavePieza(p) === x));
        k.faltan = [...new Set([...k.faltan, ...listas.map(clavePieza)])];
        encolar(ref, listas, previas);
      };
      // Primero lo que no depende de nada y después cada relación tras la publicación de la que depende.
      const L0 = enElLote();
      const profundidad = (g, vistos = new Set()) => {
        const R = rel(g, conjunto, L0);
        if (R.modo === "ficha" || vistos.has(g.id)) return 0;
        vistos.add(g.id);
        const d = destinoDe(g, conjunto, R, L0).destino;
        return d ? 1 + profundidad(d, vistos) : 0;
      };
      const clave0 = new Map(listos.map((x) => [x.g, [profundidad(x.g), orden[rel(x.g, conjunto, L0).modo]]]));
      const sinAnadir = [];
      let sinLugar = 0; // colores que no caben en la ficha de su modelo (máximo de colores por zapatilla)
      for (const x of [...listos].sort((a, b) => clave0.get(a.g)[0] - clave0.get(b.g)[0] || clave0.get(a.g)[1] - clave0.get(b.g)[1] || numeroG(a.g) - numeroG(b.g))) {
        const { g, e } = x;
        const L = enElLote();
        // La relación se vuelve a calcular con el lote de AHORA: la que abre la ficha de su modelo ya puede estar dentro.
        const R = rel(g, conjunto, L);
        const d = R.modo === "ficha" ? null : destinoDe(g, conjunto, R, L).destino;
        const ref = d ? colorDeGrupo.get(d.id) || primerColorEnLote(d, L) : null;
        // Una relación sin su destino en el lote no se convierte en otra zapatilla: queda sin añadir y se dice.
        if (R.modo !== "ficha" && (!d || !ref || !ctx.editable(ref.ficha))) { sinAnadir.push(g); continue; }
        if (R.modo === "foto") {
          const piezas = e.usables.filter((p) => !L.fotos.has(clavePieza(p)));
          sumar(ref, piezas, g);
          colorDeGrupo.set(g.id, ref);
          preparados.push({ g, color: ref.color });
          continue;
        }
        let lleno = false;
        e.fichas.forEach((fila, nf) => {
          let f = nf === 0 && ref ? ref.ficha : null;
          let base = f ? f.colores[0] : null;
          fila.colores.forEach((color, i) => {
            const ya = g.repetir ? null : existente(color, e.desc, i === 0 && nf === 0, L);
            if (ya) {
              if (!f) { f = ya.ficha; base = f.colores[0]; }
              if (ctx.editable(ya.ficha)) { const nuevas = color.piezas.filter((p) => !L.fotos.has(clavePieza(p)) && disponible(p)); if (nuevas.length) sumar(ya, nuevas, g); }
              if (nf === 0 && i === 0) colorDeGrupo.set(g.id, ya);
              return;
            }
            const enFicha = Boolean(f) && ctx.editable(f);
            // El máximo de colores por zapatilla (el del catálogo): el color no se crea y la publicación queda pendiente.
            if (enFicha && f.colores.length >= ctx.comun().LIM.colores) { sinLugar += 1; lleno = true; return; }
            let nuevo;
            const primero = !enFicha;
            if (primero) {
              f = !creadas.length && vacia && !creadas.includes(vacia) ? vacia : ctx.fichaNueva();
              f.perfil = l.perfilLote;
              if (f !== vacia) l.fichas.push(f);
              nuevo = f.colores[0];
              creadas.push(f);
            } else { nuevo = ctx.colorNuevo(); f.colores.push(nuevo); f.pendiente = null; }
            // La descripción propia de una foto manda; si no, la del grupo (solo para el primer color de cada zapatilla).
            const texto = color.propia || (primero || i === 0 ? e.desc : null);
            llenar(f, nuevo, { texto, base, piezas: color.piezas, desc: e.desc, otros: [...(i === 0 ? g.otras.map((m) => T.porId.get(m)) : []), ...(e.desc && !color.propia ? [e.desc] : [])].filter(Boolean), primero });
            // Etapa 24: la ficha que abre un modelo agrupado toma el nombre principal elegido (equivalencia o unión
            // confirmada) como corrección a mano. Solo al crearla: cambiar después la regla no toca esta ficha.
            if (primero && nf === 0 && i === 0 && x.modelo && x.modelo.nivel !== "A") ponerNombre(f, x.modelo.principal);
            if (primero) base = nuevo;
            if (nf === 0 && i === 0) colorDeGrupo.set(g.id, { ficha: f, color: nuevo });
            preparados.push({ g, color: nuevo });
            encolar({ ficha: f, color: nuevo }, color.piezas.filter(disponible));
          });
        });
        // Sin lugar para su color y sin nada añadido: sigue pendiente (con su marca y su selección), no se da por tratada.
        if (lleno && !preparados.some((y) => y.g === g)) { sinAnadir.push(g); continue; }
        g.repetir = false;
        g.incluir = false;
      }
      // Solo las tratadas por ESTA acción dejan de estar marcadas o seleccionadas; las demás conservan sus marcas.
      const tratadas = listos.filter((x) => !sinAnadir.includes(x.g));
      for (const x of tratadas) { x.g.incluir = false; if (seleccion) T.grupos.delete(x.g.id); }
      const nuevas = creadas.filter((f) => f !== vacia);
      if (l.destinos && nuevas.length) l.avisoDestinos = `${nuevas.length === 1 ? "La ficha" : "Las fichas"} ${ctx.listaNumeros(nuevas)} ${nuevas.length === 1 ? "es nueva y no está elegida" : "son nuevas y no están elegidas"} para los ajustes: márcalas si quieres ajustarlas.`;
      T.anadiendo.total = trabajos.reduce((n, t) => n + t.piezas.length, 0);
      // Sin ir a las fichas: se informa y «Ver en el lote» lleva a ellas si se quiere.
      const quedan = sel ? sel.pendientes.length + sinAnadir.length : 0;
      const lugar = sinLugar ? ` ${plural(sinLugar, "color no cabe", "colores no caben")} en la ficha de su modelo (máximo ${ctx.comun().LIM.colores} colores por zapatilla): ${sinLugar === 1 ? "su publicación sigue pendiente" : "sus publicaciones siguen pendientes"}.` : "";
      T.resultado = { texto: `Se ${creadas.length === 1 ? "añadió 1 zapatilla" : `añadieron ${creadas.length} zapatillas`} al lote (${plural(new Set(preparados.map((x) => x.color)).size, "color", "colores")}${T.anadiendo.total ? `, ${plural(T.anadiendo.total, "foto", "fotos")}` : ""})${solo ? ` desde la publicación ${numeroG(grupo(solo))}` : sel ? ` desde ${plural(tratadas.length, "publicación seleccionada", "publicaciones seleccionadas")}` : ""}.${quedan ? ` ${plural(quedan, "sigue pendiente", "siguen pendientes")} y ${quedan === 1 ? "seleccionada" : "seleccionadas"}: «Ver pendientes».` : ""}${sel?.hechas.length ? ` ${sel.hechas.length} ya ${sel.hechas.length === 1 ? "estaba" : "estaban"} en el lote: no se repitió.` : ""}${lugar} Nada se guardó en Supabase.`,
        fichas: [...creadas, ...preparados.map((x) => lote().fichas.find((f) => f.colores.includes(x.color)))].filter(Boolean).map((f) => f.clave) };
      marca("datos");
      pintarTodoQuieto();
      marca("pintado");
      const colores = new Set(preparados.map((x) => x.color)).size;
      mensaje(`Se ${creadas.length === 1 ? "añadió 1 zapatilla" : `añadieron ${creadas.length} zapatillas`} al lote (${plural(colores, "color", "colores")}). ${T.anadiendo.total ? `Sus fotos (${T.anadiendo.total}) se leen y optimizan ahora.` : ""}${noCaben.length ? ` ${plural(noCaben.length, "foto no cabe", "fotos no caben")} en su color (máximo ${maxFotos}): siguen en la revisión.` : ""}${lugar} Nada se guardó en Supabase.`, noCaben.length || sinLugar ? "aviso" : "ok");
      const ok = await ctx.guardarBorrador();
      if (lote() !== l) return;
      // Preparada: solo con el borrador guardado (si no, no hay nada que recuperar).
      if (ok) marcarPreparadas(preparados.map((x) => x.color));
      await anadirFotos(trabajos, control, { fuera });
    }
    function marcarPreparadas(colores) {
      const cuando = new Date().toISOString();
      const lista = [];
      for (const color of new Set(colores)) for (const k of color.chat?.mensajes || []) lista.push({ ...baseRegistro(k), preparada: [{ lote: lote().id, color: color.id, proveedor: color.chat.proveedor, cuando }] });
      return anotar(lista);
    }
    /* Lee y añade las fotos de una en una. Si se detiene (cancelar, cerrar, recargar), las que faltan siguen anotadas
       en su color (c.chat.faltan): se continúa después y la ficha no se guarda sin ellas sin decidirlo. */
    async function anadirFotos(trabajos, control, { fuera = 0 } = {}) {
      const l = lote();
      const mio = T;
      const maximo = ctx.fotos().LIMITES.fotosPorColor;
      let errores = 0;
      let sinEspacio = fuera; // no caben en su color: siguen anotadas (en el color y en la revisión), sin añadir
      try {
        for (const t of trabajos) {
          for (const p of t.piezas) {
            if (control.signal.aborted || T !== mio) return;
            const ref = ctx.colorDe(t.color.clave);
            const k = clavePieza(p);
            if (!ref || !ctx.editable(ref.ficha)) break;
            const a = estadoPieza(p).archivo;
            if (!t.color.chat.faltan.includes(k) || t.color.fotos.some((x) => x.chat === k)) { mio.anadiendo.hechas += 1; continue; }
            // El color pudo llenarse mientras tanto: la foto queda pendiente (no se pierde ni se da por añadida).
            if (t.color.fotos.length >= maximo) { sinEspacio += 1; mio.anadiendo.hechas += 1; continue; }
            let blob;
            try { blob = await contenido(a, { maximo: maximoFoto(), senal: control.signal }); } catch (e) {
              if (e?.name === "AbortError") return;
              a.error = String(e?.message || "No se pudo leer el archivo.").slice(0, 200);
              errores += 1;
              t.color.chat.faltan = t.color.chat.faltan.filter((x) => x !== k);
              t.color.chat.omitidas.push(k);
              mio.anadiendo.hechas += 1;
              continue;
            }
            if (control.signal.aborted || T !== mio || lote() !== l || !ctx.colorDe(t.color.clave)) return;
            if (t.color.fotos.length >= maximo) { sinEspacio += 1; mio.anadiendo.hechas += 1; continue; } // se llenó mientras se leía
            const nombre = a.nombre.slice(0, 200);
            const item = { clave: ctx.nuevaClave("p"), ref: ctx.uuid(), estado: "procesando", archivo: typeof File === "function" ? new File([blob], nombre, { type: blob.type }) : blob, nombre, chat: k };
            t.color.fotos.push(item);
            t.color.chat.faltan = t.color.chat.faltan.filter((x) => x !== k);
            ref.ficha.pendiente = null;
            await ctx.procesarFotos(ref.ficha, t.color, [item], { diferido: true });
            mio.anadiendo.hechas += 1;
            if (T === mio) pintarAvance();
            await ceder();
          }
        }
      } finally {
        const quedan = l.fichas.reduce((n, f) => n + f.colores.reduce((m, x) => m + (x.chat?.faltan.length || 0), 0), 0);
        mio.anadiendo = null;
        // Los repintados agrupados que quedaban (cada 150 ms) los cubre el repintado final: no llegan después.
        ctx.soltarRepintados();
        if (lote() === l) {
          if ($("#importador")?.open) pintarTodoQuieto();
          marca("fotos");
          ctx.guardarBorrador();
          if (sinEspacio) mensaje(`Se alcanzó el máximo de ${maximo} fotos por color: ${plural(sinEspacio, "fotografía quedó fuera", "fotografías quedaron fuera")} (siguen en la revisión, sin añadir). Quita fotos de ese color para hacerles lugar y usa «Completar en el lote», o sigue sin ellas con «Seguir sin esas fotos» en la ficha.${quedan ? " Mientras tanto la ficha no se guarda ni se actualiza." : ""}`, "aviso");
          else if (quedan) mensaje(`Quedan ${plural(quedan, "fotografía por añadir", "fotografías por añadir")}: continúa con «Completar en el lote».`, "aviso");
          else if (errores) mensaje(`${plural(errores, "fotografía no se pudo leer", "fotografías no se pudieron leer")}: su motivo está en la revisión del chat.`, "aviso");
          else if (trabajos.length) mensaje("Fotos añadidas. Revisa lo marcado «Revisar», compáralas en «Novedades y diferencias» y guarda como siempre. Nada se guardó en Supabase.", "ok");
        }
      }
    }
    /* Fotos del chat que ya se pueden añadir a un color del lote: las que faltaban y las que estaban omitidas o sin
       archivo y ahora aparecen (por ejemplo, en otra exportación). */
    function porCompletar() {
      const L = enElLote();
      const maximo = ctx.fotos().LIMITES.fotosPorColor;
      const porColor = new Map();
      for (const p of T.piezas.values()) {
        const ref = L.huecos.get(clavePieza(p));
        if (!ref || !ctx.editable(ref.ficha) || L.fotos.has(clavePieza(p)) || !disponible(p)) continue;
        if (!porColor.has(ref.color)) porColor.set(ref.color, []);
        porColor.get(ref.color).push(p);
      }
      const trabajos = [];
      let fotos = 0;
      let fuera = 0; // recuperables que no caben: el color ya tiene el máximo de fotos
      for (const [color, piezas] of porColor) {
        const orden = color.chat?.piezas || [];
        const lugar = (p) => { const i = orden.indexOf(clavePieza(p)); return i < 0 ? 1e9 : i; };
        piezas.sort((x, y) => lugar(x) - lugar(y));
        // El espacio se reserva por color y de una vez: lo que ya tiene y, aquí, lo que se encola para él.
        const caben = piezas.slice(0, Math.max(0, maximo - color.fotos.length));
        fuera += piezas.length - caben.length;
        if (caben.length) { trabajos.push({ color, piezas: caben }); fotos += caben.length; }
      }
      return { trabajos, fotos, fuera };
    }
    async function completar() {
      if (T.anadiendo || T.leyendo || ctx.ocupado()) { mensaje("Espera a que termine el proceso en curso.", "aviso"); return; }
      const k = porCompletar();
      if (!k.fotos) return;
      T.comprobando?.control.abort();
      const control = new AbortController();
      T.anadiendo = { control, texto: "Completando las fotos del lote:", hechas: 0, total: k.fotos };
      // Solo las que caben pasan a «por añadir»; las demás siguen donde estaban (pendientes u omitidas), sin perderse.
      for (const t of k.trabajos) {
        const claves = t.piezas.map(clavePieza);
        t.color.chat.omitidas = t.color.chat.omitidas.filter((x) => !claves.includes(x));
        t.color.chat.faltan = [...new Set([...t.color.chat.faltan, ...claves])];
      }
      repintar();
      await anadirFotos(k.trabajos, control, { fuera: k.fuera });
    }
    /* Eliminar de ESTA revisión: no borra mensajes, archivos, Storage ni productos, y lo ya añadido al lote se queda
       en el lote. Las decisiones de cada publicación se conservan: «Deshacer» la devuelve tal como estaba. */
    function eliminar(ids) {
      const st = c();
      const nuevos = [...new Set(ids)].filter((id) => grupo(id) && !st.eliminados.includes(id));
      if (!nuevos.length) return;
      const L = enElLote();
      const enLote = nuevos.filter((id) => analisis(grupo(id), L).enLote).length;
      st.eliminados.push(...nuevos);
      st.deshacer = [...st.deshacer, { ids: nuevos }].slice(-10);
      for (const id of nuevos) T.grupos.delete(id);
      T.resultado = null;
      T.aviso = `${nuevos.length === 1 ? `Publicación ${numeroG(grupo(nuevos[0]))} eliminada` : `${nuevos.length} publicaciones eliminadas`} de esta revisión.${enLote ? ` ${enLote === 1 ? "Una ya estaba" : `${enLote} ya estaban`} en el lote: sus fichas y fotos se quedan en el lote; solo dejan de verse aquí.` : ""} No se borró nada de WhatsApp, de los archivos ni de Supabase.`;
      repintar();
      document.querySelector('[data-imp="chat-deshacer"]')?.focus({ preventScroll: true });
    }
    function deshacer() {
      const st = c();
      const u = st.deshacer.pop();
      if (!u) return;
      st.eliminados = st.eliminados.filter((id) => !u.ids.includes(id));
      T.resultado = null;
      T.aviso = `${u.ids.length === 1 ? `Publicación ${numeroG(grupo(u.ids[0]))} recuperada` : `${u.ids.length} publicaciones recuperadas`} con sus decisiones.`;
      T.ancla = `imp-chat-${u.ids[0]}`;
      repintar();
    }
    function enfocar(g) {
      ctx.irAVista("revisar", { foco: false });
      const st = c();
      const r = analisis(g);
      if (!enVista(r, st.vista)) st.vista = "todas";
      const filas = resumen().filas.filter((x) => enVista(x, st.vista));
      const i = filas.findIndex((x) => x.g === g);
      if (i >= st.mostrar) st.mostrar = i + 1;
      repintar();
      const h = document.getElementById(`imp-chat-${g.id}-titulo`);
      h?.scrollIntoView({ block: "center" });
      h?.focus({ preventScroll: true });
    }
    // ---- agrupación por modelo: decisiones
    // Separar de su modelo (cada una en su propia ficha). Con «cl», es deshacer la agrupación entera.
    function separarDeModelo(ids, cl = null) {
      const ag = agrupacion();
      const s = new Set(ids);
      ag.separadas = [...new Set([...ag.separadas, ...ids])];
      ag.uniones = ag.uniones.map((u) => ({ ...u, ids: u.ids.filter((id) => !s.has(id)) })).filter((u) => u.ids.length > 1);
      ag.otroColor = ag.otroColor.filter((id) => !s.has(id));
      const g = grupo(ids[0]);
      T.aviso = cl ? `Agrupación deshecha: las ${ids.length} publicaciones de «${nombreModelo(cl.principal)}» se añadirán cada una en su propia ficha. «Volver a agrupar» en cada publicación lo revierte.`
        : `Publicación ${numeroG(g)} separada de su modelo: se añadirá como otra ficha.`;
      T.ancla = "";
      repintar();
      document.getElementById(cl ? "imp-chat-modelos" : `imp-chat-${g.id}-titulo`)?.focus({ preventScroll: true });
    }
    function irAModelo(id) {
      const varios = modelos().grupos.filter((cl) => cl.miembros.length > 1);
      const i = varios.findIndex((cl) => cl.id === id);
      if (i < 0) return;
      T.modelosAbierto = true;
      if (i >= (T.modelosVer || MODELOS_PAGINA)) T.modelosVer = i + 1;
      repintar();
      const h = document.getElementById(`imp-chat-modelo-${id}-titulo`);
      h?.scrollIntoView({ block: "center" });
      h?.focus({ preventScroll: true });
    }
    /* Nombres que se pueden elegir como principal al unir dos grupos. Si juntos nombran un público, solo los nombres con
       ese público (el principal decide el público de la ficha: nunca uno sin público si el grupo ya lo sabe). */
    function opcionesPrincipal(x) {
      const todos = [...new Map([...nombresDe(x.a), x.a.principal, ...nombresDe(x.b), x.b.principal].map((n) => [nombreModelo(n), n])).values()];
      const conocido = ctx.texto().publicosDe([...publicosGrupo(x.a), ...publicosGrupo(x.b)].map((publico) => ({ publico })))[0] || "";
      const con = conocido ? todos.filter((n) => n.publico === conocido) : todos;
      return con.length ? con : todos;
    }
    const principalPorDefecto = (nombres) => nombres.reduce((m, n, i) => (n.modelo.length > nombres[m].modelo.length ? i : m), 0);
    function unirModelos(pid) {
      // Se comprueba con el estado de AHORA (la propuesta pudo pintarse antes de otra unión o de otro cambio).
      const x = modelos().propuestas.find((y) => y.id === pid);
      if (!x) { T.aviso = "Esa propuesta ya no está disponible: la revisión cambió (otra unión, una separación o un público). Revisa las propuestas actuales."; T.modelosAbierto = true; repintar(); return; }
      const nombres = opcionesPrincipal(x);
      const elegido = nombres[Number(T.principal?.[pid] ?? principalPorDefecto(nombres))] || nombres[0];
      if (!compatibles(x.a, x.b, elegido)) { T.aviso = `No se unieron: juntarían públicos distintos (${publicosGrupo(x.a).concat(publicosGrupo(x.b), elegido.publico ? [elegido.publico] : []).filter((v, i, l) => v && l.indexOf(v) === i).map(ctx.textoPublico).join(" y ")}). Hombre, Dama y Unisex son productos distintos.`; repintar(); return; }
      const ids = [...x.a.miembros, ...x.b.miembros].map((m) => m.g.id);
      const ag = agrupacion();
      ag.uniones.push({ ids, principal: { ...elegido }, motivo: x.motivo.slice(0, 200) });
      ag.separadas = ag.separadas.filter((id) => !ids.includes(id));
      const p = proveedor();
      T.aviso = `Unidas: ${plural(ids.length, "publicación", "publicaciones")} → 1 ficha «${nombreModelo(elegido)}», un color por publicación.${p ? "" : " Sin proveedor: vale solo para esta revisión."}`;
      T.modelosAbierto = true;
      repintar();
      if (p) recordarEquivalencia(p, elegido, nombres);
    }
    // Recuerda (o amplía) la equivalencia del proveedor: una sola por modelo, con el nombre principal elegido.
    async function recordarEquivalencia(p, principal, nombres) {
      const tp = ctx.texto();
      const claves = new Set(nombres.map((n) => tp.identidadModelo(n).clave));
      const previas = equivalenciasDe(p).filter((e) => [e.principal, ...e.alternativas].some((n) => claves.has(tp.identidadModelo(n).clave)));
      const conocido = tp.publicosDe([principal, ...nombres])[0] || "";
      const todos = [...nombres, ...previas.flatMap((e) => [e.principal, ...e.alternativas])].filter((n) => !conocido || n.publico === conocido);
      const ahora = new Date().toISOString();
      const nueva = { id: previas[0]?.id || `m-${ctx.uuid()}`, proveedor: p, principal, alternativas: todos, creado: previas[0]?.creado || ahora, revisado: ahora };
      // Una regla que mezclaría públicos (con una equivalencia previa de otro público) no se guarda: se dice.
      if (tp.publicosDe([principal, ...todos, ...previas.flatMap((x) => [x.principal, ...x.alternativas])]).length > 1) { T.aviso = `${T.aviso} No se recordó la equivalencia: el proveedor ya tiene una con otro público para estos nombres. Revísala en «Equivalencias de nombres».`; repintar(); return; }
      const e = tp.equivalenciaLimpia(nueva);
      if (!e) { T.aviso = `${T.aviso} No se recuerda como equivalencia: el otro nombre no dice el público (la unión vale para esta revisión).`; repintar(); return; }
      if (!previas.length && equivalenciasDe(p).length >= tp.LIMITES_EQUIVALENCIA.porProveedor) { T.aviso = `${T.aviso} No se recordó la equivalencia: este proveedor ya tiene ${tp.LIMITES_EQUIVALENCIA.porProveedor}. Quita alguna que ya no uses.`; repintar(); return; }
      try {
        await escribirEquivalencias({ poner: [e], quitar: previas.slice(1).map((x) => x.id) });
        T.aviso = `${T.aviso} Equivalencia recordada para «${ctx.novedades().nombreProveedor(p)}».`;
      } catch {
        T.aviso = `${T.aviso} No se pudo recordar la equivalencia en este navegador: la unión vale para esta revisión.`;
      }
      if (c()) repintar();
    }
    async function cambiarEquivalencia(accion, id, i) {
      const e = equiv.lista.find((x) => x.id === id);
      if (!e) return;
      const nueva = { ...e, alternativas: [...e.alternativas], revisado: new Date().toISOString() };
      if (accion === "chat-equiv-principal" && nueva.alternativas[i]) [nueva.principal, nueva.alternativas[i]] = [nueva.alternativas[i], nueva.principal];
      if (accion === "chat-equiv-quitar-nombre") nueva.alternativas.splice(i, 1);
      const quitar = accion === "chat-equiv-quitar" || !nueva.alternativas.length;
      try {
        await escribirEquivalencias(quitar ? { quitar: [id] } : { poner: [ctx.texto().equivalenciaLimpia(nueva)].filter(Boolean) });
        T.aviso = quitar ? `Equivalencia de «${nombreModelo(e.principal)}» quitada: esos nombres ya no se agrupan solos (las fichas ya añadidas no cambian).` : `Equivalencia de «${nombreModelo(nueva.principal)}» corregida (las fichas ya añadidas no cambian).`;
      } catch { T.aviso = "No se pudo cambiar la equivalencia en este navegador: vuelve a intentarlo."; }
      if (c()) { repintar(); document.getElementById("imp-chat-equivalencias")?.setAttribute("open", ""); }
    }
    async function llevarPdf(id) {
      const a = archivo(id);
      if (!a || T.leyendo) return;
      let blob;
      try { blob = await contenido(a, { maximo: X().LIMITES.bytesPdf, imagen: false }); } catch (e) { mensaje(`No se pudo abrir «${a.nombre}»: ${e.message}`, "aviso"); return; }
      ctx.abrirPdf();
      ctx.leerPdfs([new File([blob], a.nombre, { type: "application/pdf" })]);
    }
    function abrir() {
      estado();
      ctx.irAVista("revisar", { foco: false }); // rediseño: la revisión se ve en la vista «Revisar»
      ctx.pintar();
      document.getElementById("imp-chat")?.scrollIntoView({ block: "start" });
      document.getElementById("imp-chat-titulo")?.focus({ preventScroll: true });
    }
    function cerrar() {
      soltar();
      lote().chat = null;
      ctx.irAVista("importar", { foco: false }); // rediseño: el foco vuelve a su botón, en la vista «Importar»
      ctx.pintar();
      ajustarMargenes();
      $("#imp-chat-abrir")?.focus();

      mensaje("Importación del chat cerrada. Lo añadido sigue en el lote.");
      ctx.guardarBorrador();
    }

    // ------------------------------------------------------------------ eventos
    function alClic(accion, b) {
      if (!accion.startsWith("chat-")) return false;
      if (accion === "chat-abrir") { abrir(); return true; }
      // Una foto del chat que ya no se va a añadir a este color.
      if (accion === "chat-sin-fotos") {
        const ref = ctx.colorDe(b.dataset.color);
        if (ref?.color.chat && ctx.editable(ref.ficha)) { ref.color.chat.omitidas = [...new Set([...ref.color.chat.omitidas, ...ref.color.chat.faltan])]; ref.color.chat.faltan = []; ref.ficha.errores = []; ctx.repintarFicha(ref.ficha); if (c()) repintar(); if (ctx.novedades().abierto()) ctx.novedades().repintarLuego(0); }
        return true;
      }
      if (accion === "chat-condicion-usar") { usarCondicion(lote()?.fichas.find((f) => f.clave === b.dataset.ficha)); return true; }
      // «Más acciones» de la barra (pantallas estrechas): abre o cierra el menú; elegir una acción lo cierra.
      if (accion === "chat-barra-menu") {
        T.menuBarra = !T.menuBarra;
        pintarBarraPie();
        if (T.menuBarra) document.querySelector("#imp-chat-barra-mas button")?.focus({ preventScroll: true });
        else document.querySelector('[data-imp="chat-barra-menu"]')?.focus({ preventScroll: true });
        return true;
      }
      T.menuBarra = false;
      if (!c()) return true;
      asegurarT();
      nuevoPase();
      const st = c();
      T.ancla = b.closest(".importador-chat-grupo")?.id || "";
      // Mientras se añade, un clic de más (p. ej. el segundo de un doble clic) no borra el resultado ni hace otra cosa.
      if (T.anadiendo && !["chat-cancelar", "chat-vista", "chat-mas", "chat-ver-lote"].includes(accion)) { mensaje("Espera a que terminen de añadirse las fotos, o detén el proceso.", "aviso"); return true; }
      if (accion !== "chat-ver-lote") { T.aviso = ""; if (accion !== "chat-mas" && accion !== "chat-vista") T.resultado = null; }
      const inactivo = b.getAttribute("aria-disabled") === "true";
      const g = grupo(b.dataset.grupo);
      switch (accion) {
        case "chat-elegir": case "chat-carpeta":
          if (inactivo) mensaje("Espera a que termine el proceso en curso.", "aviso"); else document.getElementById(accion === "chat-elegir" ? "imp-chat-archivos" : "imp-chat-carpeta")?.click();
          break;
        case "chat-cancelar": (T.anadiendo || T.leyendo || T.comprobando)?.control.abort(); break;
        case "chat-txt": { const q = T.pregunta; if (q) { const cand = q.candidatos[Number(b.dataset.indice)]; elegirTxt(cand, q.datos).then(() => repintar()); } break; }
        case "chat-otro-si": { const q = T.pregunta; T.pregunta = null; if (q) abrirChat(q.cand, q.datos).then(() => repintar()); break; }
        case "chat-otro-archivos": { const q = T.pregunta; T.pregunta = null; if (q) conectar(q.datos, ""); repintar(); break; }
        case "chat-otro-no": T.pregunta = null; repintar(); $("#imp-chat-elegir")?.focus(); break;
        case "chat-confirmar-fechas":
          st.confirmado = true;
          if (T.lectura.ambiguo) { st.orden = T.lectura.orden; releer(); } else repintar();
          break;
        case "chat-dia": st.rango = { desde: b.dataset.dia, hasta: b.dataset.dia }; st.mostrar = PAGINA; podarSeleccion(); repintar(); break;
        case "chat-vista": st.vista = b.dataset.vista; st.mostrar = PAGINA; podarSeleccion(); repintar(); document.getElementById(`imp-chat-vista-${st.vista}`)?.focus({ preventScroll: true }); break;
        case "chat-mas": st.mostrar += PAGINA; repintar(); break;
        case "chat-marcar": for (const x of resumen().filas) if (enVista(x, st.vista) && sinDudas(x)) x.g.incluir = true; repintar(); break;
        case "chat-desmarcar": for (const x of resumen().filas) if (enVista(x, st.vista)) x.g.incluir = false; repintar(); break;
        case "chat-identicos":
          for (const p of T.piezas.values()) { const e = estadoPieza(p); if (e.estado === "ambigua" && e.candidatos.every((a) => a.exacta && a.exacta === e.candidatos[0].exacta)) st.elegidos[p.id] = (e.candidatos.find((a) => T.fuentes.has(a.id)) || e.candidatos[0]).id; }
          repintar();
          break;
        case "chat-completar": completar(); break;
        case "chat-anadir":
          if (inactivo && (T.leyendo || T.anadiendo)) mensaje("Espera a que termine el proceso en curso.", "aviso"); else anadir();
          break;
        case "chat-anadir-una": if (g) anadir({ solo: g.id }); break;
        case "chat-anadir-seleccion": anadir({ seleccion: true }); break;
        case "chat-ver-pendiente": {
          // Recorre las pendientes de la selección, una tras otra (navegación expresa).
          const pend = seleccionActual().pendientes;
          if (!pend.length) break;
          const i = pend.findIndex((x) => x.g.id === T.ultimaPendiente);
          const x = pend[(i + 1) % pend.length];
          T.ultimaPendiente = x.g.id;
          enfocar(x.g);
          break;
        }
        case "chat-eliminar-una": if (g) eliminar([g.id]); break;
        case "chat-excluir": if (g) { g.tipo = "otro"; g.incluir = false; T.grupos.delete(g.id); T.aviso = `Publicación ${numeroG(g)} excluida: no es una zapatilla. Está en «Excluidos», donde puedes restaurarla.`; repintar(); } break;
        case "chat-restaurar": if (g) { g.tipo = "calzado"; T.aviso = `Publicación ${numeroG(g)} restaurada como zapatilla.`; T.ancla = ""; repintar(); } break;
        case "chat-sel-todo": if (!inactivo) { for (const x of resumen().filas) if (enVista(x, st.vista)) T.grupos.add(x.g.id); repintar(); } break;
        case "chat-sel-eliminar": eliminar([...T.grupos]); break;
        case "chat-deshacer": deshacer(); break;
        case "chat-ver-bloqueada": { const x = resumen().bloqueados[0]; if (x) enfocar(x.g); break; }
        case "chat-ver-lote": {
          // En un lote paginado, «Ver en el lote» pasa a la página de la primera ficha añadida.
          const k0 = (T.resultado?.fichas || []).find((k) => lote().fichas.some((f) => f.clave === k));
          const f = k0 ? ctx.mostrarFicha(k0) : null;
          f?.scrollIntoView({ block: "start" });
          f?.querySelector("h3, [tabindex='-1']")?.focus({ preventScroll: true });
          break;
        }
        case "chat-propuesta-si": if (g) confirmarPropuesta(g); break;
        case "chat-propuesta-no": if (g) { g.propuesta = null; tras(`imp-chat-${g.id}-titulo`); } break;
        case "chat-fuera": if (g) { g.fuera = b.dataset.valor; tras(`imp-chat-${g.id}-titulo`); } break;
        case "chat-roles": if (g) { cambiarRolAdicional(fotosAdicionales(g), b.dataset.rol); tras(`imp-chat-${g.id}-titulo`); } break;
        case "chat-sel-roles": if (!inactivo) clasificarSeleccion(b.dataset.rol); break;
        case "chat-rol": { const d = grupoDePieza(b.dataset.pieza); const x = d?.piezas.find((y) => y.id === b.dataset.pieza); if (x) { x.rol = b.dataset.rol; tras(`imp-chat-${d.id}-titulo`); } break; }
        case "chat-primera": { const d = grupoDePieza(b.dataset.pieza); if (d) { const x = d.piezas.find((y) => y.id === b.dataset.pieza); const antes = d.piezas.find((y) => y.rol !== "fuera"); if (antes !== x && x.rol === "foto" && !antes.rol) antes.rol = "foto"; d.piezas = [x, ...d.piezas.filter((y) => y !== x)]; tras(`imp-chat-${d.id}-titulo`); } break; }
        case "chat-sel-separar": separarElegidas(); break;
        case "chat-sel-rol": for (const id of T.fotos) { const x = grupoDePieza(id)?.piezas.find((y) => y.id === id); if (x) x.rol = b.dataset.rol; } T.fotos.clear(); tras("imp-chat-titulo"); break;
        case "chat-sel-mover": moverElegidas(document.getElementById("imp-chat-sel-destino")?.value); break;
        case "chat-sel-unir": unirElegidas(); break;
        case "chat-sel-incluir": for (const id of T.grupos) grupo(id).incluir = Boolean(b.dataset.valor); T.grupos.clear(); repintar(); break;
        case "chat-sel-tipo": for (const id of T.grupos) grupo(id).tipo = b.dataset.tipo; T.grupos.clear(); tras(); break;
        case "chat-sel-limpiar": T.fotos.clear(); T.grupos.clear(); repintar(); break;
        case "chat-sel-excluir": for (const id of T.grupos) { const x = grupo(id); if (x) { x.tipo = "otro"; x.incluir = false; } } T.grupos.clear(); repintar(); break;
        case "chat-describir": T.descriptivos.add(b.dataset.mensaje); if (!st.grupos.some((x) => x.desc === b.dataset.mensaje)) st.grupos.push(grupoNuevo({ desc: b.dataset.mensaje, origen: "texto", tipo: "revisar" })); tras(); break;
        case "chat-pdf": llevarPdf(b.dataset.archivo); break;
        // Etapa 24: agrupación por modelo.
        case "chat-modelo-separar": if (g) separarDeModelo([g.id]); break;
        case "chat-modelo-reagrupar": if (g) { const ag = agrupacion(); ag.separadas = ag.separadas.filter((x) => x !== g.id); T.aviso = `Publicación ${numeroG(g)}: vuelve a agruparse con su modelo.`; tras(`imp-chat-${g.id}-titulo`); } break;
        case "chat-modelo-deshacer": { const cl = modelos().grupos.find((x) => x.id === b.dataset.modelo); if (cl) separarDeModelo(cl.miembros.map((x) => x.g.id), cl); break; }
        case "chat-modelo-otro-color": if (g) { agrupacion().otroColor.push(g.id); T.aviso = `Publicación ${numeroG(g)}: otro color del modelo aunque traiga la misma foto.`; repintar(); } break;
        case "chat-modelo-ver": if (g) enfocar(g); break;
        case "chat-modelo-ir": irAModelo(b.dataset.modelo); break;
        case "chat-modelos-mas": T.modelosVer = (T.modelosVer || MODELOS_PAGINA) + MODELOS_PAGINA; repintar(); break;
        case "chat-propuestas-mas": T.propuestasVer = (T.propuestasVer || MODELOS_PAGINA) + MODELOS_PAGINA; repintar(); break;
        case "chat-modelo-unir": unirModelos(b.dataset.propuesta); break;
        case "chat-modelo-distintos": {
          const x = modelos().propuestas.find((y) => y.id === b.dataset.propuesta);
          if (x) { agrupacion().distintos.push(x.clave); T.aviso = `«${nombreModelo(x.a.principal)}» y «${nombreModelo(x.b.principal)}» quedan como modelos distintos en esta revisión.`; repintar(); }
          break;
        }
        case "chat-union-quitar": {
          const ag = agrupacion();
          const i = Number(b.dataset.indice);
          // Solo si sigue siendo la misma unión (el estado pudo cambiar después de pintarla).
          if (ag.uniones[i] && ag.uniones[i].ids.filter((id) => grupo(id)).join(",") === b.dataset.ids) { ag.uniones.splice(i, 1); T.aviso = "Unión contradictoria quitada: las publicaciones siguen cada una en su grupo."; }
          T.modelosAbierto = true;
          repintar();
          break;
        }
        case "chat-equiv-quitar": case "chat-equiv-quitar-nombre": case "chat-equiv-principal": cambiarEquivalencia(accion, b.dataset.equiv, Number(b.dataset.indice)); break;
        case "chat-cerrar": st.cerrar = true; repintar(); $('[data-imp="chat-cerrar-no"]')?.focus(); break;
        case "chat-cerrar-no": st.cerrar = false; repintar(); $('[data-imp="chat-cerrar"]')?.focus(); break;
        case "chat-cerrar-si": cerrar(); break;
        default: break;
      }
      return true;
    }
    // Cambia el orden de las fechas o la zona: se vuelve a leer el texto (los grupos y las decisiones se conservan).
    function releer() { T.preparando = false; preparar().then(() => { if (c() && T.listo) recibir(); }); }
    function alEscribir(n) {
      const d = n.dataset;
      const propios = Object.keys(d).filter((k) => k.startsWith("chat"));
      if (!propios.length) return false;
      nuevoPase();
      if (!c() || n.type === "file" || d.chatSelDestino) return true;
      // Rediseño: una casilla u opción de una publicación la deja como ancla (al repintar, esa publicación no se mueve).
      T.ancla = n.closest(".importador-chat-grupo")?.id || T.ancla;
      asegurarT();
      const st = c();
      T.ancla = n.closest?.(".importador-chat-grupo")?.id || "";
      T.aviso = "";
      T.resultado = null;
      if (n.type === "radio" && !n.checked) return true;
      if (T.anadiendo) { repintar(); return true; }
      if (d.chatRango) { st.rango[d.chatRango] = RE_FECHA.test(n.value) ? n.value : ""; st.mostrar = PAGINA; ctx.programar("chat", repintar, 500); return true; }
      if (d.chatDestino) { const g = grupo(d.chatDestino); if (g) g.relacion.destino = n.value.trim().slice(0, 6); ctx.programar("chat", repintar, 400); return true; }
      if ((d.chatOrden || d.chatZona) && lote().fichas.some((f) => f.colores.some((x) => x.chat?.huella === st.huella))) {
        mensaje("Ya hay publicaciones de este chat en el lote: su identidad usa estas fechas, así que no se cambian ahora.", "aviso");
        repintar();
        return true;
      }
      if (d.chatOrden) { st.orden = n.value; st.confirmado = true; releer(); return true; }
      if (d.chatZona) { if (X().zonaValida(n.value)) { st.zona = n.value; st.confirmado = true; releer(); } return true; }
      if (d.chatRemitente !== undefined) {
        const todos = T.lectura.remitentes.map((r) => r.nombre);
        const s = new Set(st.remitentes === null ? todos : st.remitentes);
        if (n.checked) s.add(d.chatRemitente); else s.delete(d.chatRemitente);
        st.remitentes = s.size === todos.length ? null : [...s];
        podarSeleccion();
        repintar();
        return true;
      }
      if (d.chatFoto) { if (n.checked) T.fotos.add(d.chatFoto); else T.fotos.delete(d.chatFoto); repintar(); return true; }
      if (d.chatGrupo) { if (n.checked) T.grupos.add(d.chatGrupo); else T.grupos.delete(d.chatGrupo); repintar(); return true; }
      if (d.chatIncluir) { const g = grupo(d.chatIncluir); if (g) g.incluir = n.checked; repintar(); return true; }
      if (d.chatRepetir) { const g = grupo(d.chatRepetir); if (g) g.repetir = n.checked; repintar(); return true; }
      if (d.chatTipo) { const g = grupo(d.chatTipo); if (g) { g.tipo = n.value; if (n.value === "otro") { g.incluir = false; T.grupos.delete(g.id); T.aviso = `Publicación ${numeroG(g)} excluida: no es una zapatilla. Está en «Excluidos».`; T.ancla = ""; } } tras(n.id); return true; }
      if (d.chatPrincipal) { T.principal = { ...(T.principal || {}), [d.chatPrincipal]: Number(n.value) }; return true; }
      if (d.chatRelacion) { const g = grupo(d.chatRelacion); if (g) g.relacion = { modo: n.value, destino: g.relacion.destino }; tras(n.id); return true; }
      if (d.chatRol) { const x = grupoDePieza(d.chatRol)?.piezas.find((y) => y.id === d.chatRol); if (x) x.rol = n.value; tras(n.id); return true; }
      if (d.chatElegir) { if (RE_ARCHIVO.test(n.value)) st.elegidos[d.chatElegir] = n.value; tras(n.id); return true; }
      if (d.chatDesc) { const g = grupo(d.chatDesc); if (g) cambiarDesc(g, n.value); return true; }
      return true;
    }

    // ------------------------------------------------------------------ borrador, respaldo y ficha
    const pendientes = (l) => (l.chat?.ref ? 1 : 0);
    const fotosPendientes = (l) => (l.chat?.ref && l.chat.blob ? [{ ref: l.chat.ref, clase: "chat", blob: l.chat.blob, nombre: l.chat.nombre }] : []);
    // Comprueba y limpia lo leído de un borrador o de un respaldo. Lo que no encaja se descarta; nunca rompe el resto.
    function normalizar(l) {
      const UUID = ctx.almacen().UUID;
      for (const f of l.fichas) for (const color of f.colores) {
        for (const x of color.fotos) if (!RE_CLAVE_PIEZA.test(String(x.chat || ""))) delete x.chat;
        const k = color.chat;
        if (!k || typeof k !== "object" || Array.isArray(k)) { color.chat = null; continue; }
        const hex = (v, n) => (Array.isArray(v) ? v.filter((x) => HEX64.test(String(x))).slice(0, n) : []);
        const piezas = (v) => (Array.isArray(v) ? v.filter((x) => RE_CLAVE_PIEZA.test(String(x))).slice(0, 200) : []);
        const r = k.resultado;
        color.chat = { huella: HEX64.test(String(k.huella)) ? k.huella : "", documento: corto(k.documento, 200), desc: HEX64.test(String(k.desc)) ? k.desc : "", mensajes: hex(k.mensajes, 200), piezas: piezas(k.piezas), faltan: piezas(k.faltan), omitidas: piezas(k.omitidas),
          proveedor: corto(k.proveedor, 60), costes: (Array.isArray(k.costes) ? k.costes : []).filter((x) => x && Number.isInteger(x.importe)).slice(0, 6).map((x) => ({ importe: x.importe, condicion: corto(x.condicion, 120), general: Boolean(x.general) })),
          anotado: k.anotado === true, resultado: r && UUID.test(String(r.producto)) ? { producto: r.producto, variante: corto(r.variante, 36), operacion: corto(r.operacion, 36), proveedor: corto(r.proveedor, 60), codigo: corto(r.codigo, 40), cuando: corto(r.cuando, 30) } : null };
      }
      const st = l.chat;
      if (!st) { l.chat = null; return; }
      if (typeof st !== "object" || Array.isArray(st) || !UUID.test(String(st.ref)) || !HEX64.test(String(st.huella))) { l.chat = null; return; }
      const limpio = vacio();
      const entero = (n, min, max, d) => (Number.isInteger(n) && n >= min && n <= max ? n : d);
      Object.assign(limpio, { ref: st.ref, nombre: corto(st.nombre, 200), fuente: corto(st.fuente, 200), huella: st.huella, aviso: corto(st.aviso, 600), orden: ["dma", "mda", "amd"].includes(st.orden) ? st.orden : "", confirmado: st.confirmado === true,
        zona: X().zonaValida(st.zona) ? st.zona : "America/Bogota", vista: VISTAS.some(([v]) => v === st.vista) ? st.vista : "calzado", mostrar: entero(st.mostrar, PAGINA, 5000, PAGINA) });
      // Eliminadas de la revisión y lo que se puede deshacer (los borradores anteriores no lo tienen).
      limpio.eliminados = [...new Set((Array.isArray(st.eliminados) ? st.eliminados : []).filter((x) => RE_GRUPO.test(String(x))))].slice(0, 50000);
      limpio.deshacer = (Array.isArray(st.deshacer) ? st.deshacer : []).slice(-10).map((u) => ({ ids: (Array.isArray(u?.ids) ? u.ids : []).filter((x) => RE_GRUPO.test(String(x))).slice(0, 50000) })).filter((u) => u.ids.length);
      // Etapa 24: decisiones de la agrupación por modelo (los borradores anteriores no las tienen).
      const ag = st.agrupacion && typeof st.agrupacion === "object" && !Array.isArray(st.agrupacion) ? st.agrupacion : {};
      const idsGrupo = (v) => [...new Set((Array.isArray(v) ? v : []).filter((x) => RE_GRUPO.test(String(x))))].slice(0, 50000);
      const nombreLimpio = (n) => (n && typeof n === "object" ? { marca: corto(n.marca, 120), modelo: corto(n.modelo, 120), publico: ["hombre", "dama", "unisex"].includes(n.publico) ? n.publico : "" } : null);
      limpio.agrupacion = { separadas: idsGrupo(ag.separadas), otroColor: idsGrupo(ag.otroColor),
        uniones: (Array.isArray(ag.uniones) ? ag.uniones : []).slice(0, 5000).map((u) => ({ ids: idsGrupo(u?.ids), principal: nombreLimpio(u?.principal), motivo: corto(u?.motivo, 200) })).filter((u) => u.ids.length > 1),
        distintos: [...new Set((Array.isArray(ag.distintos) ? ag.distintos : []).filter((x) => typeof x === "string" && x.length <= 600))].slice(0, 5000) };
      const ids = new Set();
      limpio.archivos = (Array.isArray(st.archivos) ? st.archivos : []).slice(0, X().LIMITES.archivos).filter((a) => a && RE_ARCHIVO.test(String(a.id)) && !ids.has(a.id) && ids.add(a.id) && typeof a.nombre === "string" && Number.isInteger(a.bytes) && a.bytes >= 0)
        .map((a) => ({ id: a.id, ruta: corto(a.ruta, 500), nombre: a.nombre.slice(0, 300), bytes: a.bytes, crc: Number.isInteger(a.crc) ? a.crc : null, exacta: HEX64.test(String(a.exacta)) ? a.exacta : "", error: corto(a.error, 200) }));
      limpio.siguienteArchivo = Math.max(1, ...limpio.archivos.map((a) => Number(a.id.slice(1)) + 1));
      limpio.rechazados = (Array.isArray(st.rechazados) ? st.rechazados : []).slice(0, 200).map((x) => ({ ruta: corto(x?.ruta, 200), motivo: corto(x?.motivo, 120) }));
      for (const [k, v] of Object.entries(st.elegidos && typeof st.elegidos === "object" ? st.elegidos : {})) if (RE_PIEZA.test(k) && RE_ARCHIVO.test(String(v))) limpio.elegidos[k] = v;
      for (const k of ["desde", "hasta"]) if (RE_FECHA.test(String(st.rango?.[k]))) limpio.rango[k] = st.rango[k];
      limpio.remitentes = Array.isArray(st.remitentes) ? st.remitentes.filter((x) => typeof x === "string").slice(0, 2000).map((x) => x.slice(0, 120)) : null;
      const vistos = new Set();
      limpio.grupos = (Array.isArray(st.grupos) ? st.grupos : []).slice(0, 50000).filter((g) => g && RE_GRUPO.test(String(g.id)) && !vistos.has(g.id) && vistos.add(g.id)).map((g) => ({
        id: g.id, piezas: (Array.isArray(g.piezas) ? g.piezas : []).filter((p) => p && RE_PIEZA.test(String(p.id))).slice(0, 500).map((p) => ({ id: p.id, rol: ROLES.some(([v]) => v === p.rol) ? p.rol : "" })),
        desc: RE_MENSAJE.test(String(g.desc)) ? g.desc : "", otras: (Array.isArray(g.otras) ? g.otras : []).filter((m) => RE_MENSAJE.test(String(m))).slice(0, 100),
        propuesta: g.propuesta && RE_MENSAJE.test(String(g.propuesta.desc)) ? { desc: g.propuesta.desc, grupo: RE_GRUPO.test(String(g.propuesta.grupo)) ? g.propuesta.grupo : "", motivo: corto(g.propuesta.motivo, 200) } : null,
        origen: ["exacta", "confirmada", "manual", "suelta", "texto"].includes(g.origen) ? g.origen : "manual", tipo: ["calzado", "otro", "revisar"].includes(g.tipo) ? g.tipo : "", incluir: g.incluir === true, repetir: g.repetir === true, fuera: ["incluir", "excluir"].includes(g.fuera) ? g.fuera : "",
        relacion: { modo: ["ficha", "color", "foto"].includes(g.relacion?.modo) ? g.relacion.modo : "ficha", destino: corto(g.relacion?.destino, 6) } }));
      limpio.siguiente = Math.max(1, ...limpio.grupos.map((g) => Number(g.id.slice(1)) + 1), entero(st.siguiente, 1, 1e6, 1));
      l.chat = limpio;
    }
    function restaurarFotos(l, guardadas) {
      if (!l.chat) return;
      const g = guardadas.get(l.chat.ref);
      if (g?.clase === "chat") l.chat.blob = g.blob;
      else { l.chat = { ...vacio(), aviso: "No se pudo recuperar el texto del chat: vuelve a elegir la exportación. Lo añadido al lote sigue aquí." }; }
    }
    // Un borrador de otro proyecto o usuario: sin resultados confirmados de aquel entorno.
    function adaptar(l) { for (const f of l.fichas) for (const color of f.colores) if (color.chat) Object.assign(color.chat, { anotado: false, resultado: null, proveedor: "" }); }
    /* Importes del mensaje con su condición («por caja»): solo para elegir el del proveedor. Un único importe
       condicionado no se toma como el ordinario: queda vacío y «Revisar» (tampoco alimenta el precio de venta). */
    function alLeerTexto(f, color) {
      if (!color.chat) return;
      // La condición, sin emojis ni signos decorativos («precio al por mayor 🔥» → «precio al por mayor»).
      color.chat.costes = ctx.pdf().leerImportes(color.texto.split("\n")).slice(0, 6).map((x) => ({ importe: x.importe, condicion: ctx.texto().limpiarLinea(String(x.condicion)).slice(0, 120), general: Boolean(x.general) }));
      const unico = color.chat.costes.length === 1 && !color.chat.costes[0].general ? color.chat.costes[0] : null;
      if (unico && !color.editados.has("proveedor")) { color.proveedor = ""; color.revisar.add("precio"); color.notas.push(`El único precio del mensaje, ${ctx.formatoPesos(unico.importe)}, es condicionado (${unico.condicion.toLocaleLowerCase("es")}): escríbelo si es el del proveedor.`); }
    }
    /* Etapa 24: varios colores de una ficha con un ÚNICO precio del proveedor y la MISMA condición («precio al por
       mayor»): ninguno se toma solo como ordinario (sigue la decisión de la etapa 21), pero se puede elegir de una vez.
       Cada color usa SU importe (100.000 y 95.000 siguen distintos); un precio escrito o elegido a mano no se toca, y
       el de venta solo sigue un ajuste aplicado antes expresamente («Sumar al precio del proveedor»). */
    function condicionComun(f) {
      if (!f || !ctx.editable(f) || f.colores.length < 2) return null;
      const porCondicion = new Map();
      for (const color of f.colores) {
        const k = color.chat?.costes;
        if (!k || k.length !== 1 || k[0].general || color.editados.has("proveedor") || String(color.proveedor).trim()) continue;
        const condicion = String(k[0].condicion || "").toLocaleLowerCase("es").trim();
        if (!condicion) continue;
        if (!porCondicion.has(condicion)) porCondicion.set(condicion, []);
        porCondicion.get(condicion).push(color);
      }
      const [condicion, colores] = [...porCondicion].sort((a, b) => b[1].length - a[1].length)[0] || [];
      return colores && colores.length >= 2 ? { condicion, colores } : null;
    }
    function pintarCondicionFicha(f) {
      const x = condicionComun(f);
      if (!x) return null;
      const caja = nodo("div", "importador-coincidencia importador-chat-condicion");
      caja.id = `imp-${f.clave}-condicion`;
      caja.setAttribute("role", "group");
      caja.setAttribute("aria-label", "Precio del proveedor con condición");
      const lista = x.colores.map((color) => `${color.color.trim() || `color ${f.colores.indexOf(color) + 1}`}: ${ctx.formatoPesos(color.chat.costes[0].importe)}`).join(" · ");
      caja.append(nodo("p", "", `${x.colores.length} colores traen un único precio del proveedor con la misma condición («${x.condicion}»): ${lista}. Si esa es la condición con la que compras, úsalo en todos: cada color conserva su importe (no se igualan) y los precios de venta escritos a mano no cambian.`),
        boton(`Usar el precio «${x.condicion}» de cada color (${x.colores.length})`, "chat-condicion-usar", "boton boton-secundario boton-mini", { ficha: f.clave }));
      return caja;
    }
    function usarCondicion(f) {
      const x = condicionComun(f);
      if (!x || ctx.guardandoLote()) return;
      for (const color of x.colores) {
        color.proveedor = String(color.chat.costes[0].importe);
        color.editados.add("proveedor");
        color.revisar.delete("precio");
        color.notas = color.notas.filter((t) => !t.startsWith("El único precio del mensaje"));
        if (!color.ventaManual) ctx.ventaAutomatica(color);
      }
      f.pendiente = null;
      ctx.repintarFicha(f);
      document.getElementById(`imp-${x.colores[0].clave}-proveedor`)?.focus({ preventScroll: true });
      mensaje(`Precio del proveedor elegido en ${plural(x.colores.length, "color", "colores")} con la condición «${x.condicion}», cada uno con el suyo: ${x.colores.map((color) => ctx.formatoPesos(color.chat.costes[0].importe)).join(" · ")}. Cuenta como elegido a mano.`, "ok");
      ctx.programarGuardado();
    }
    // Recupera el archivo de una foto del lote si su exportación sigue conectada.
    function fuenteFoto(huella, clave, exacta) {
      if (!clave || !huella || T.lote !== lote() || c()?.huella !== huella) return null;
      for (const p of T.piezas.values()) {
        if (!T.claves.has(p.m.id) || clavePieza(p) !== clave || !disponible(p)) continue;
        const { archivo } = estadoPieza(p);
        if (exacta && archivo.exacta && archivo.exacta !== exacta) return null;
        return async () => {
          const blob = await contenido(archivo, { maximo: maximoFoto() });
          if (exacta && archivo.exacta !== exacta) throw new (ctx.fotos().ErrorFoto)("El archivo disponible es distinto del original del lote. Elige la foto de nuevo.");
          return blob;
        };
      }
      return null;
    }
    // Claves con un archivo disponible: separan «no cabe» de «no estaba en la exportación».
    function clavesConArchivo() {
      const claves = new Set();
      if (T.lote === lote()) for (const p of T.piezas.values()) if (T.claves.has(p.m.id) && disponible(p)) claves.add(clavePieza(p));
      return claves;
    }
    function pintarNotaColor(f, color) {
      const k = color.chat;
      if (!k || !ctx.editable(f) || !(k.faltan.length || k.omitidas.length)) return null;
      const p = nodo("p", "editor-nota importador-chat-nota", k.faltan.length ? `${plural(k.faltan.length, "fotografía del chat está", "fotografías del chat están")} por añadir a este color: continúa en «Importar chat exportado». ` : "");
      p.id = `imp-${color.clave}-chat`;
      const libres = Math.max(0, ctx.fotos().LIMITES.fotosPorColor - color.fotos.length);
      if (k.faltan.length > libres) p.append(`El color tiene ${color.fotos.length} de ${ctx.fotos().LIMITES.fotosPorColor} fotos: ${plural(k.faltan.length - libres, "fotografía del chat no cabe", "fotografías del chat no caben")}. Quita fotos para hacerles lugar y usa «Completar en el lote», o sigue sin ellas. `);
      const conArchivo = k.omitidas.length ? clavesConArchivo() : null;
      const sinLugar = conArchivo ? k.omitidas.filter((x) => conArchivo.has(x)).length : 0;
      const ausentes = k.omitidas.length - sinLugar;
      if (sinLugar) p.append(`${plural(sinLugar, "fotografía del chat tiene su archivo pero no cabe", "fotografías del chat tienen su archivo pero no caben")}: el color ya tiene el máximo de ${ctx.fotos().LIMITES.fotosPorColor} fotos. Quita fotos para hacerles lugar y usa «Completar en el lote». `);
      if (ausentes) p.append(`${plural(ausentes, "fotografía de este mensaje no estaba", "fotografías de este mensaje no estaban")} en la exportación (omitida o sin archivo). Puedes completarla cuando aparezca. `);
      if (k.faltan.length) p.append(boton("Seguir sin esas fotos", "chat-sin-fotos", "boton boton-texto boton-mini", { color: color.clave }));
      return p;
    }
    /* Las fotos de un color cambiaron (a mano, al optimizarse o al quitarlas): lo que cabe en «Completar en el lote» cambia
       con ellas, así que la sección se vuelve a pintar (sin prisa y sin interrumpir un proceso del chat). */
    function alCambiarFotos() {
      if (!c() || !abierto() || ocupado()) return;
      ctx.programar("chat-fotos", () => { if (c() && T.lote === lote() && !T.anadiendo && !T.leyendo) repintar(); }, 250);
    }
    function erroresFicha(f) {
      const errores = [];
      for (const color of f.colores) if (color.chat?.faltan.length) errores.push({ campo: null, mensaje: `Faltan por añadir ${plural(color.chat.faltan.length, "fotografía del chat", "fotografías del chat")} en ${color.color.trim() || "un color"}: complétalas en «Importar chat exportado» o pulsa «Seguir sin esas fotos».` });
      return errores;
    }
    // Suelta los recursos (cerrar sesión, cambiar de lote, descartar).
    // Abrir o plegar la agrupación por modelo se recuerda en esta pestaña (al repintar sigue igual).
    function alAlternar(d) { if (d?.id === "imp-chat-modelos") T.modelosAbierto = d.open; }
    // Las equivalencias cambiaron fuera de la revisión (p. ej. al importar la memoria): se vuelven a leer.
    function recargarEquivalencias() { equiv.ambito = undefined; asegurarEquivalencias(); }
    return Object.freeze({ alAlternar, pintarCondicionFicha, recargarEquivalencias, abierto, abrir, cargar, pintar, repintar, ocupado, alClic, alEscribir, alResultado, alLeerTexto, pendientes, fotosPendientes, normalizar, restaurarFotos, adaptar, pintarNotaColor, fuenteFoto, erroresFicha, alCambiarFotos, pintarBarraPie, sincronizar, soltar });
  }

  window.GamaTallaImportarChat = Object.freeze({ crear });
})();
