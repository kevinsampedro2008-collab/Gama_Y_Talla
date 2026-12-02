/* Panel privado de Gama & Talla · etapa 26: «Leer una captura» en una ficha del lote del importador.
 * Expone window.GamaTallaLeerCaptura ({ crear(ctx) }, las funciones puras del análisis y `ajustes` para las pruebas).
 *
 * Recorrido: elegir una captura (galería o archivos) → leer su texto y proponer el recorte de la foto → revisar datos y
 * foto → «Usar en esta ficha». Solo prepara el BORRADOR de la ficha: no guarda en Supabase, no publica, no confirma
 * tallas ni toca el inventario. Cancelar o cerrar deja la ficha exactamente como estaba.
 *
 * Lectura del texto (OCR)
 *  - Tesseract.js 7.0.0 con su núcleo WebAssembly (tesseract.js-core 7.0.0) y el modelo español 4.0.0_best_int, TODO
 *    servido desde admin/vendor (rutas fijas en RUTAS; sin CDN). Se carga al pedir la primera lectura, en un trabajador
 *    (Web Worker) que lee una captura cada vez; se termina al cerrar la ventana o al pulsar «Detener». La captura no
 *    sale del navegador: no hay servicios externos ni APIs de pago. Sin caché en IndexedDB (cacheMethod "none").
 *  - La foto y el mensaje se separan ANTES de leer: el marco de la aplicación (un color uniforme alrededor de la foto) se
 *    detecta en una copia reducida (detectarFoto). El mensaje se lee fuera de la foto; dentro de la foto solo se busca una
 *    etiqueta de referencia («Ref1495»), que nunca se toma como el principio del mensaje.
 *  - El preprocesado de la lectura (gris, inversión, contraste, ampliación) se hace en lienzos aparte: la foto final sale
 *    del original y no lo hereda.
 *  - Los restos de emojis y controles se quitan de los extremos de cada línea (limpiarLinea). El texto reconocido es
 *    texto: se muestra con textContent / value, nunca como HTML.
 *  - Los datos los extrae el lector de siempre (texto-proveedor.js) a partir del texto reconocido, que se puede corregir
 *    aquí antes de usarlo. Direcciones, teléfonos y promociones se omiten como al pegar un mensaje.
 *
 * Protección de lo que ya tiene la ficha
 *  - Un dato vacío se completa; uno igual no cambia; uno distinto se CONSERVA salvo que se elija «Usar lo leído» (se
 *    enseñan los dos valores). Un dato que la captura no trae no borra nada.
 *  - Precio condicionado («precio al por mayor»): se enseña con su condición y no se toma solo como el del proveedor (la
 *    regla de las etapas 21 y 24). El precio de venta nunca sale del precio del proveedor por esta vía.
 *  - Las respuestas llevan un turno y el contexto de la ficha (lote, ficha, color, perfil del proveedor, sesión). Una
 *    respuesta tardía o de otro contexto se descarta sin tocar nada. «Usar en esta ficha» actúa una sola vez.
 *  - Mientras se guarda el lote no se aplica nada (el mismo bloqueo del importador).
 *
 * Foto
 *  - Se propone el rectángulo de la foto (sin el mensaje ni el marco), con el par completo y su proporción; se ajusta con
 *    los tiradores o con los controles de cada borde. La foto se recorta del original (con la orientación corregida y sin
 *    filtros) y entra por el procesamiento de siempre (fotos.js: WebP, peso, orden y límites). La captura completa NUNCA
 *    se añade como foto: no se acepta un recorte que ocupa (casi) toda la captura ni uno por debajo del lado mínimo. Si se
 *    detecta texto dentro del recorte solo se AVISA (los logos y las etiquetas de la zapatilla o de su caja son parte de
 *    la foto): quien revisa ve la vista previa y decide.
 *  - La captura original se guarda en el borrador local (no en Supabase) para volver a recortarla.
 */
(() => {
  "use strict";

  const LIMITES = Object.freeze({
    bytesMax: 15 * 1024 * 1024,   // archivo de la captura
    megapixelesMax: 40,           // más es anómalo
    ladoMinimo: 200,              // una captura más pequeña no se puede leer
    ladoAnalisis: 640,            // copia reducida para detectar el marco
    anchoLectura: 1400,           // ancho objetivo del lienzo de lectura del mensaje
    pixelesLecturaMax: 4.5e6,     // tope de un lienzo de lectura
    esperaMaxima: 90000,          // ms: la lectura se detiene sola si tarda más
    textoMax: 4000,               // como el mensaje de una ficha
    referenciaMax: 60,            // como la referencia del proveedor del catálogo
    recorteLadoMax: 2400,         // el recorte se entrega como mucho a este lado (fotos.js lo deja en 1600)
    recorteMinimo: 40,            // lado mínimo del rectángulo al ajustarlo (px del original)
    areaCapturaCompleta: 0.97     // un recorte con esta fracción del área o más es «la captura completa»
  });
  const RUTAS = Object.freeze({
    libreria: "vendor/tesseract.js-7.0.0/tesseract.min.js",
    trabajador: "vendor/tesseract.js-7.0.0/worker.min.js",
    nucleo: "vendor/tesseract.js-core-7.0.0/",
    idiomas: "vendor/tessdata-spa-4.0.0_best_int"
  });
  const MOTOR = "Tesseract.js 7.0.0 (núcleo 7.0.0, español 4.0.0_best_int)";
  // Puntos de enganche para las pruebas (nunca los usa el panel): retener una respuesta para simular que llega tarde.
  const ajustes = { antesDeEntregar: null };

  // ------------------------------------------------------------------ análisis puro: el marco y la foto
  /* Detecta la foto dentro de una captura de pantalla a partir de una copia reducida { data (RGBA), width, height }.
     El marco de la aplicación es un color uniforme en el borde; las filas y columnas de la foto difieren casi enteras de
     ese color, y las del mensaje solo en las letras. Devuelve fracciones (0..1) de la imagen:
     { encontrada, x, y, ancho, alto, segura, motivos[] }. Nunca inventa: si algo no cuadra, lo dice en «motivos». */
  function detectarFoto({ data, width: w, height: h }) {
    const motivos = [];
    if (!w || !h || w < 8 || h < 8) return { encontrada: false, segura: false, motivos: ["La imagen es demasiado pequeña."] };
    const i4 = (x, y) => (y * w + x) * 4;
    const borde = [];
    for (let x = 0; x < w; x++) borde.push(i4(x, 0), i4(x, h - 1));
    for (let y = 1; y < h - 1; y++) borde.push(i4(0, y), i4(w - 1, y));
    const mediana = (k) => { const v = borde.map((i) => data[i + k]).sort((a, b) => a - b); return v[v.length >> 1]; };
    const fondo = [mediana(0), mediana(1), mediana(2)];
    const distinto = (i) => Math.max(Math.abs(data[i] - fondo[0]), Math.abs(data[i + 1] - fondo[1]), Math.abs(data[i + 2] - fondo[2])) > 28;
    const uniforme = borde.filter((i) => !distinto(i)).length / borde.length;
    /* El marco de una aplicación es un color plano: entre los píxeles del borde que tienen su color, casi no hay variación
       (solo el ruido de la compresión). Un degradado o la textura de una foto sí varían: entonces no hay marco. La foto
       puede tocar el borde (a lo ancho, como en WhatsApp): por eso solo se miden los píxeles del color del marco. */
    const delFondo = borde.filter((i) => !distinto(i));
    const desviacion = delFondo.reduce((a, i) => a + Math.max(Math.abs(data[i] - fondo[0]), Math.abs(data[i + 1] - fondo[1]), Math.abs(data[i + 2] - fondo[2])), 0) / Math.max(1, delFondo.length);
    if (desviacion > 5) return { encontrada: false, segura: false, motivos: ["No se distingue el marco de la aplicación alrededor de la foto."] };
    const mascara = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mascara[y * w + x] = distinto(i4(x, y)) ? 1 : 0;
    const filaEn = (y, x0, x1) => { let n = 0; for (let x = x0; x <= x1; x++) n += mascara[y * w + x]; return n / (x1 - x0 + 1); };
    const columnaEn = (x, y0, y1) => { let n = 0; for (let y = y0; y <= y1; y++) n += mascara[y * w + x]; return n / (y1 - y0 + 1); };
    /* Etapa 26 (corrección): la foto es la región MÁS GRANDE que no es marco. El marco se reconoce rellenándolo desde el
       borde con su color plano (tolerancia estrecha, según el ruido medido): una zona oscura de la foto (zapatillas
       negras, sombras) casi del color del marco no la corta, porque no está unida al marco. Antes se contaban las filas
       con un 60 % de píxeles distintos del marco y una foto oscura se partía: la parte de arriba se leía como mensaje. Las
       letras y los emojis del mensaje son regiones pequeñas y separadas de la foto. */
    const tolerancia = Math.max(10, Math.ceil(desviacion * 3) + 6);
    const plano = (p) => { const i = p * 4; return Math.max(Math.abs(data[i] - fondo[0]), Math.abs(data[i + 1] - fondo[1]), Math.abs(data[i + 2] - fondo[2])) <= tolerancia; };
    const marco = new Uint8Array(w * h);
    const cola = new Int32Array(w * h);
    let fin = 0;
    const sembrar = (p) => { if (!marco[p] && plano(p)) { marco[p] = 1; cola[fin++] = p; } };
    for (let x = 0; x < w; x++) { sembrar(x); sembrar((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { sembrar(y * w); sembrar(y * w + w - 1); }
    for (let ini = 0; ini < fin; ini++) {
      const p = cola[ini]; const x = p % w;
      if (x > 0) sembrar(p - 1);
      if (x < w - 1) sembrar(p + 1);
      if (p >= w) sembrar(p - w);
      if (p < w * (h - 1)) sembrar(p + w);
    }
    // Regiones conexas de lo que no es marco: la mayor es la foto.
    const visto = new Uint8Array(w * h);
    const regiones = [];
    for (let p0 = 0; p0 < w * h; p0++) {
      if (marco[p0] || visto[p0]) continue;
      let n = 0; let ini = 0; fin = 0;
      let rx0 = w, ry0 = h, rx1 = -1, ry1 = -1;
      visto[p0] = 1; cola[fin++] = p0;
      while (ini < fin) {
        const p = cola[ini++]; const x = p % w; const y = (p - x) / w; n += 1;
        if (x < rx0) rx0 = x; if (x > rx1) rx1 = x; if (y < ry0) ry0 = y; if (y > ry1) ry1 = y;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
          if (q >= 0 && !marco[q] && !visto[q]) { visto[q] = 1; cola[fin++] = q; }
        }
      }
      regiones.push({ n, x0: rx0, y0: ry0, x1: rx1, y1: ry1 });
    }
    regiones.sort((a, b) => b.n - a.n);
    const [mayor, segunda] = regiones;
    if (!mayor || (mayor.x1 - mayor.x0 + 1) < w * 0.15 || (mayor.y1 - mayor.y0 + 1) < h * 0.15) {
      return { encontrada: false, segura: false, motivos: ["No se distingue una foto dentro de la captura."] };
    }
    let { x0, y0, x1, y1 } = mayor;
    if (segunda && segunda.n > mayor.n * 0.25) motivos.push("La captura tiene más de una imagen grande: revisa que el recorte sea la foto de la zapatilla.");
    // Afinar los bordes: fuera la fila o columna de transición (mezcla de foto y marco), como mucho 4 px por lado.
    for (let n = 0; n < 4 && y1 - y0 > 8 && filaEn(y0, x0, x1) < 0.85; n++) y0 += 1;
    for (let n = 0; n < 4 && y1 - y0 > 8 && filaEn(y1, x0, x1) < 0.85; n++) y1 -= 1;
    for (let n = 0; n < 4 && x1 - x0 > 8 && columnaEn(x0, y0, y1) < 0.85; n++) x0 += 1;
    for (let n = 0; n < 4 && x1 - x0 > 8 && columnaEn(x1, y0, y1) < 0.85; n++) x1 -= 1;

    if (uniforme < 0.6) motivos.push("El borde de la captura no tiene un color uniforme: revisa que el recorte sea solo la foto.");
    if (x0 <= 1 && y0 <= 1 && x1 >= w - 2 && y1 >= h - 2) motivos.push("No se distingue la foto del resto de la captura.");
    if (((x1 - x0 + 1) * (y1 - y0 + 1)) / (w * h) < 0.15) motivos.push("La foto propuesta es muy pequeña frente a la captura.");
    // Justo fuera del rectángulo debería verse el marco (casi nada distinto). Una franja a medias indica un corte dudoso.
    const banda = Math.max(2, Math.round(h * 0.03));
    const mediaFilas = (desde, hasta) => {
      const ys = []; for (let y = Math.max(0, desde); y <= Math.min(h - 1, hasta); y++) ys.push(filaEn(y, x0, x1));
      return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 0;
    };
    const arriba = y0 > 1 ? mediaFilas(y0 - banda, y0 - 1) : 0;
    const abajo = y1 < h - 2 ? mediaFilas(y1 + 1, y1 + banda) : 0;
    if (arriba > 0.35 || abajo > 0.35) motivos.push("El borde superior o inferior de la foto no está claro.");
    return { encontrada: true, x: x0 / w, y: y0 / h, ancho: (x1 - x0 + 1) / w, alto: (y1 - y0 + 1) / h, segura: motivos.length === 0, motivos, fondo };
  }

  // Fracciones de la copia reducida → píxeles del original, hacia dentro (nunca entra una línea del marco).
  function rectanguloEn(propuesta, ancho, alto) {
    const x = Math.min(ancho - 1, Math.ceil(propuesta.x * ancho));
    const y = Math.min(alto - 1, Math.ceil(propuesta.y * alto));
    const x2 = Math.max(x + 1, Math.floor((propuesta.x + propuesta.ancho) * ancho));
    const y2 = Math.max(y + 1, Math.floor((propuesta.y + propuesta.alto) * alto));
    return { x, y, ancho: Math.min(ancho, x2) - x, alto: Math.min(alto, y2) - y };
  }

  /* Sin marco reconocible: si hay líneas de texto, se propone la franja más alta sin texto (arriba o abajo de él).
     Siempre «dudosa». Sin texto, la imagen entera menos un margen (para que no sea la captura completa sin querer). */
  function proponerSinMarco(ancho, alto, cajas) {
    const margen = Math.round(Math.min(ancho, alto) * 0.04);
    if (!cajas.length) return { x: margen, y: margen, ancho: ancho - 2 * margen, alto: alto - 2 * margen };
    const arriba = Math.min(...cajas.map((c) => c.y0));
    const abajo = Math.max(...cajas.map((c) => c.y1));
    const encima = arriba - margen;
    const debajo = alto - abajo - margen;
    if (Math.max(encima, debajo) < alto * 0.2) return { x: margen, y: margen, ancho: ancho - 2 * margen, alto: alto - 2 * margen };
    return encima >= debajo
      ? { x: 0, y: 0, ancho, alto: Math.max(1, Math.floor(encima)) }
      : { x: 0, y: Math.ceil(abajo + margen), ancho, alto: Math.max(1, alto - Math.ceil(abajo + margen)) };
  }

  /* Etiquetas dentro de la foto: rectángulos casi blancos y de poco color, pequeños y alargados, con texto oscuro dentro
     (como «Ref1495» en una esquina). Sobre { data, width, height } (la zona de la foto). Devuelve hasta 4 cajas
     { x0, y0, x1, y1 } en esas coordenadas, de la más a la menos probable. Una zapatilla blanca no cuenta: es grande,
     irregular o sin texto. */
  function detectarEtiquetas({ data, width: w, height: h }) {
    const claro = new Uint8Array(w * h);
    for (let i = 0, p = 0; p < w * h; p++, i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      claro[p] = r > 222 && g > 222 && b > 222 && Math.max(r, g, b) - Math.min(r, g, b) < 28 ? 1 : 0;
    }
    const visto = new Uint8Array(w * h);
    const cola = new Int32Array(w * h);
    const cajas = [];
    for (let p0 = 0; p0 < w * h; p0++) {
      if (!claro[p0] || visto[p0]) continue;
      let ini = 0; let fin = 0; let n = 0;
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      cola[fin++] = p0; visto[p0] = 1;
      while (ini < fin) {
        const p = cola[ini++]; const x = p % w; const y = (p - x) / w; n += 1;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
          if (q >= 0 && claro[q] && !visto[q]) { visto[q] = 1; cola[fin++] = q; }
        }
      }
      const ancho = x1 - x0 + 1; const alto = y1 - y0 + 1;
      if (ancho < 18 || alto < 7 || ancho > w * 0.45 || alto > h * 0.15) continue;
      const proporcion = ancho / alto;
      if (proporcion < 1.6 || proporcion > 12) continue;
      if (n / (ancho * alto) < 0.45) continue; // un rectángulo, no una mancha irregular
      // Texto dentro: píxeles oscuros en el interior de la caja.
      let oscuros = 0;
      for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) {
        const i = (y * w + x) * 4;
        if (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < 120) oscuros += 1;
      }
      const tinta = oscuros / Math.max(1, (ancho - 2) * (alto - 2));
      if (tinta < 0.04 || tinta > 0.5) continue;
      cajas.push({ x0, y0, x1, y1, puntos: Math.min(proporcion, 6) + tinta * 4 });
    }
    return cajas.sort((a, b) => b.puntos - a.puntos).slice(0, 4).map(({ x0, y0, x1, y1 }) => ({ x0, y0, x1, y1 }));
  }

  // ------------------------------------------------------------------ análisis puro: las líneas leídas
  const SOLO_SIGNOS = /^[^\p{L}\p{N}]+$/u;
  const SIGNOS_UTILES = /^[-–—/$:.,+%()#]+$/;
  /* Una línea del OCR → su texto limpio. Fuera, en los extremos: signos sueltos, una sola letra o cifra (restos de
     emojis, del 🔥 o de la barra de desplazamiento) y piezas de dos caracteres poco seguras. Dentro de la línea solo se
     quitan los signos que no son de un mensaje (los «- / $ : . ,» se conservan). Devuelve { texto, confianza } o null. */
  function limpiarLinea(palabras) {
    const lista = (palabras || []).map((p) => ({ texto: String(p.texto ?? p.text ?? "").trim(), confianza: Number(p.confianza ?? p.confidence ?? 0), caja: p.caja || p.bbox || null })).filter((p) => p.texto);
    const resto = (p) => Boolean(p) && (SOLO_SIGNOS.test(p.texto) || (p.texto.length === 1 && !/\d/.test(p.texto)) || (p.texto.length === 2 && p.confianza < 60 && !/^\d\d$/.test(p.texto)));
    // Una cifra suelta en el borde solo sobra si la acompaña otro resto («$95,000 $ 6 Q»); «local 1» la conserva.
    const sobra = (p, vecino) => resto(p) || (/^\d$/.test(p.texto) && resto(vecino));
    while (lista.length && sobra(lista[0], lista[1])) lista.shift();
    while (lista.length && sobra(lista[lista.length - 1], lista[lista.length - 2])) lista.pop();
    const quedan = lista.filter((p) => !SOLO_SIGNOS.test(p.texto) || SIGNOS_UTILES.test(p.texto));
    // Una línea de verdad trae al menos una palabra o cifra de dos caracteres («=D» de un dibujo no lo es).
    if (!quedan.some((p) => /[\p{L}\p{N}]{2,}/u.test(p.texto))) return null;
    const confianza = quedan.reduce((a, p) => a + p.confianza, 0) / quedan.length;
    if (confianza < 45) return null;
    // La caja de la línea es la de las palabras que QUEDAN: los restos descartados (emojis, controles) no la agrandan.
    const cajas = quedan.map((p) => p.caja).filter(Boolean);
    const caja = cajas.length === quedan.length ? { x0: Math.min(...cajas.map((k) => k.x0)), y0: Math.min(...cajas.map((k) => k.y0)), x1: Math.max(...cajas.map((k) => k.x1)), y1: Math.max(...cajas.map((k) => k.y1)) } : null;
    return { texto: quedan.map((p) => p.texto).join(" "), confianza: Math.round(confianza), minima: Math.round(Math.min(...quedan.map((p) => p.confianza))), ...(caja ? { caja } : {}) };
  }

  // Líneas de un resultado de Tesseract (formato «blocks»), con su caja en coordenadas del lienzo leído.
  function lineasDe(datos) {
    const lineas = [];
    for (const bloque of datos?.blocks || []) for (const parrafo of bloque.paragraphs || []) for (const linea of parrafo.lines || []) {
      lineas.push({ palabras: (linea.words || []).map((p) => ({ texto: p.text, confianza: p.confidence, caja: p.bbox })), caja: linea.bbox });
    }
    return lineas;
  }

  // «Ref1495», «REF 1495», «Ref.1495»: la etiqueta de referencia de una foto. Devuelve el texto tal cual o "".
  const RE_REFERENCIA = /^ref[.:#-]?\s?(\d{2,10})$/i;
  function referenciaEn(texto) {
    const t = String(texto || "").replace(/\s+/g, " ").trim();
    const m = RE_REFERENCIA.exec(t);
    return m ? `Ref${m[1]}` : "";
  }
  // Palabras de las líneas leídas en la foto que forman una referencia (también «Ref» y el número separados).
  function buscarReferencia(lineas) {
    const halladas = [];
    for (const l of lineas) {
      const ps = l.palabras;
      for (let i = 0; i < ps.length; i++) {
        const sola = referenciaEn(ps[i].texto);
        if (sola) { halladas.push({ texto: sola, confianza: ps[i].confianza, caja: ps[i].caja }); continue; }
        if (/^ref[.:#-]?$/i.test(ps[i].texto) && ps[i + 1] && /^\d{2,10}$/.test(ps[i + 1].texto)) {
          const a = ps[i].caja; const b = ps[i + 1].caja;
          halladas.push({ texto: `Ref${ps[i + 1].texto}`, confianza: Math.min(ps[i].confianza, ps[i + 1].confianza),
            caja: { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } });
        }
      }
    }
    return halladas.sort((a, b) => b.confianza - a.confianza);
  }

  // ------------------------------------------------------------------ imágenes (navegador)
  async function abrirMapa(blob) {
    try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch { /* sin opciones (navegadores antiguos) */ }
    try { return await createImageBitmap(blob); } catch { return null; }
  }
  function lienzo(ancho, alto) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(ancho));
    c.height = Math.max(1, Math.round(alto));
    return c;
  }
  // Copia reducida (para detectar el marco), sin suavizado extra.
  function copiaReducida(mapa) {
    const escala = Math.min(1, LIMITES.ladoAnalisis / Math.max(mapa.width, mapa.height));
    const c = lienzo(mapa.width * escala, mapa.height * escala);
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(mapa, 0, 0, c.width, c.height);
    return g.getImageData(0, 0, c.width, c.height);
  }
  /* Lienzo de lectura de una zona del original: ampliado, en gris, con contraste estirado y con el texto oscuro sobre
     claro (se invierte si el fondo es oscuro). Solo para el OCR: la foto final nunca pasa por aquí. */
  /* Adornos del mensaje (emojis), quitados antes de leer para que «dama🌸» se lea «dama» y no «damage».
     El color NO basta: el mensaje puede estar escrito en azul, rojo o verde y eso es información (marca, modelo, tallas,
     precio). Una región conexa de la zona (resolución original) es un adorno solo si cumple TODO:
       1. es mayoritariamente de color (≥ 65 % de sus píxeles con color > 60, o ≥ 30 % con color > 100). El texto blanco o
          gris con bordes ClearType no llega (medido: ≤ 52 % y ≤ 19 %); el texto de color sí, por eso hacen falta 2 y 3;
       2. es casi cuadrada (ancho/alto entre 0,6 y 1,6; medido: emojis 0,64–1,04; «$» 0,54–0,65; «(» mucho menos);
       3. y es un DIBUJO, no una letra: o bien su interior tiene varios tonos (≥ 13 % de los píxeles interiores lejos del
          color dominante; medido: letras de cualquier color y «$» ≤ 10 %, emojis 16–77 %), o bien mide ≥ 1,6 veces la
          altura de las letras de su línea (percentil 70 de las demás regiones; medido: un emoji plano como las manos 1,92;
          una mayúscula o una cifra de color entre minúsculas ≤ 1,33).
     Lo que no cumple todo se conserva y se lee: ante la duda, un resto que se revisa es mejor que un dato perdido. */
  function regionesEmoji({ data, width: w, height: h }, fondo) {
    const distinto = (i) => Math.max(Math.abs(data[i] - fondo[0]), Math.abs(data[i + 1] - fondo[1]), Math.abs(data[i + 2] - fondo[2])) > 30;
    const etiqueta = new Int32Array(w * h);
    const cola = new Int32Array(w * h);
    const regiones = [];
    for (let p0 = 0; p0 < w * h; p0++) {
      if (etiqueta[p0] || !distinto(p0 * 4)) continue;
      const id = regiones.length + 1;
      let ini = 0; let fin = 0; let c60 = 0; let c100 = 0;
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      etiqueta[p0] = id; cola[fin++] = p0;
      while (ini < fin) {
        const p = cola[ini++]; const x = p % w; const y = (p - x) / w; const i = p * 4;
        const color = Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
        if (color > 60) c60 += 1; if (color > 100) c100 += 1;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; const yy = y + dy;
          if ((dx || dy) && xx >= 0 && yy >= 0 && xx < w && yy < h) { const q = yy * w + xx; if (!etiqueta[q] && distinto(q * 4)) { etiqueta[q] = id; cola[fin++] = q; } }
        }
      }
      const n = fin;
      const region = { x0, y0, x1, y1, alto: y1 - y0 + 1, ancho: x1 - x0 + 1, n, color: n >= 12 && (c60 / n >= 0.65 || c100 / n >= 0.3), tonos: 0 };
      if (region.color) {
        // Variedad de tonos del interior (píxeles con sus 8 vecinos en la región: fuera el suavizado de los bordes).
        const interior = [];
        for (let k = 0; k < n; k++) {
          const p = cola[k]; const x = p % w; const y = (p - x) / w;
          if (x === 0 || y === 0 || x === w - 1 || y === h - 1) continue;
          let dentro = true;
          for (let dy = -1; dy <= 1 && dentro; dy++) for (let dx = -1; dx <= 1; dx++) if (etiqueta[(y + dy) * w + x + dx] !== id) { dentro = false; break; }
          if (dentro) interior.push(p * 4);
        }
        if (interior.length) {
          const cuenta = new Map(); let moda = null; let mas = 0;
          for (const i of interior) { const k = (data[i] >> 3) << 10 | (data[i + 1] >> 3) << 5 | (data[i + 2] >> 3); const c = (cuenta.get(k) || 0) + 1; cuenta.set(k, c); if (c > mas) { mas = c; moda = i; } }
          const lejos = interior.filter((i) => Math.max(Math.abs(data[i] - data[moda]), Math.abs(data[i + 1] - data[moda + 1]), Math.abs(data[i + 2] - data[moda + 2])) > 40).length;
          region.tonos = lejos / interior.length;
        }
      }
      regiones.push(region);
    }
    const visibles = regiones.filter((k) => k.n >= 12);
    return visibles.filter((k) => {
      if (!k.color) return false;
      const proporcion = k.ancho / k.alto;
      if (proporcion < 0.6 || proporcion > 1.6) return false;
      if (k.tonos >= 0.13) return true;
      const linea = visibles.filter((o) => o !== k && (o.y0 + o.y1) / 2 >= k.y0 && (o.y0 + o.y1) / 2 <= k.y1).map((o) => o.alto).sort((a, b) => a - b);
      if (linea.length < 2) return false; // sin letras al lado con las que comparar: se conserva
      return k.alto >= 1.6 * linea[Math.floor(linea.length * 0.7)];
    }).map(({ x0, y0, x1, y1 }) => ({ x0, y0, x1, y1 }));
  }
  // Adornos de una zona: { cajas (coordenadas de la zona), fondo (el color más frecuente: el marco) }.
  function adornosDe(mapa, zona) {
    const c = lienzo(zona.ancho, zona.alto);
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(mapa, zona.x, zona.y, zona.ancho, zona.alto, 0, 0, c.width, c.height);
    const img = g.getImageData(0, 0, c.width, c.height);
    const cuenta = new Map(); let fondo = [0, 0, 0]; let mas = 0;
    for (let i = 0; i < img.data.length; i += 16) {
      const k = (img.data[i] >> 2) << 12 | (img.data[i + 1] >> 2) << 6 | (img.data[i + 2] >> 2);
      const n = (cuenta.get(k) || 0) + 1; cuenta.set(k, n);
      if (n > mas) { mas = n; fondo = [img.data[i], img.data[i + 1], img.data[i + 2]]; }
    }
    return { cajas: regionesEmoji(img, fondo), fondo };
  }
  function sinAdornos(mapa, zona, adornos, fondo) {
    const c = lienzo(zona.ancho, zona.alto);
    const g = c.getContext("2d");
    g.drawImage(mapa, zona.x, zona.y, zona.ancho, zona.alto, 0, 0, c.width, c.height);
    g.fillStyle = `rgb(${fondo[0]}, ${fondo[1]}, ${fondo[2]})`;
    for (const k of adornos) g.fillRect(k.x0 - 1, k.y0 - 1, k.x1 - k.x0 + 3, k.y1 - k.y0 + 3);
    return c;
  }

  function lienzoLectura(mapa, zona, { anchoObjetivo = LIMITES.anchoLectura, escalaMax = 4, invertir = "auto", adornos = null } = {}) {
    let escala = Math.min(escalaMax, Math.max(1, anchoObjetivo / zona.ancho));
    if (zona.ancho * escala * zona.alto * escala > LIMITES.pixelesLecturaMax) escala = Math.max(1, Math.sqrt(LIMITES.pixelesLecturaMax / (zona.ancho * zona.alto)));
    const c = lienzo(zona.ancho * escala, zona.alto * escala);
    const g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    const fuente = adornos?.cajas.length ? sinAdornos(mapa, zona, adornos.cajas, adornos.fondo) : null;
    g.drawImage(fuente || mapa, fuente ? 0 : zona.x, fuente ? 0 : zona.y, zona.ancho, zona.alto, 0, 0, c.width, c.height);
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    const histo = new Uint32Array(256);
    let suma = 0;
    for (let i = 0; i < d.length; i += 4) d[i] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    for (let i = 0; i < d.length; i += 4) { histo[d[i]] += 1; suma += d[i]; }
    const total = d.length / 4;
    const invierte = invertir === "auto" ? suma / total < 128 : Boolean(invertir);
    const percentil = (p) => { let n = 0; for (let v = 0; v < 256; v++) { n += histo[v]; if (n >= total * p) return v; } return 255; };
    const bajo = percentil(0.02); const alto = Math.max(bajo + 1, percentil(0.98));
    for (let i = 0; i < d.length; i += 4) {
      let l = Math.min(255, Math.max(0, ((d[i] - bajo) * 255) / (alto - bajo)));
      if (invierte) l = 255 - l;
      d[i] = d[i + 1] = d[i + 2] = l;
      d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return { lienzo: c, escala };
  }
  // El recorte final, del original y sin filtros: PNG (sin pérdida). Lo convierte después fotos.js, como cualquier foto.
  async function recortar(mapa, r, nombre) {
    const escala = Math.min(1, LIMITES.recorteLadoMax / Math.max(r.ancho, r.alto));
    const c = lienzo(r.ancho * escala, r.alto * escala);
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(mapa, r.x, r.y, r.ancho, r.alto, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => { try { c.toBlob(ok, "image/png"); } catch { ok(null); } });
    if (!blob) return null;
    return new File([blob], nombre, { type: "image/png", lastModified: Date.now() });
  }

  /* Lee el mensaje de una zona con un trabajador de Tesseract, sin sus adornos (adornosDe). vigente(): false si la lectura
     ya no vale. Devuelve { lineas (lineasDe, en el lienzo leído), escala, adornos } o null. */
  async function leerMensaje(t, mapa, zona, vigente = () => true) {
    const adornos = adornosDe(mapa, zona);
    const { lienzo: l, escala } = lienzoLectura(mapa, zona, { adornos });
    await t.setParameters({ tessedit_pageseg_mode: "6", user_defined_dpi: "300" });
    const r = await t.recognize(l, {}, { text: false, blocks: true });
    if (!vigente()) return null;
    return { lineas: lineasDe(r.data), escala, adornos: adornos.cajas };
  }

  // ------------------------------------------------------------------ motor OCR
  /* Un trabajador por ventana abierta (se termina al cerrarla o al detener). La librería se carga una vez, como script
     del propio panel (CSP script-src 'self'); el trabajador es un archivo del panel (worker-src 'self', sin blob:). */
  let promesaLibreria = null;
  function cargarLibreria() {
    if (window.Tesseract?.createWorker) return Promise.resolve(window.Tesseract);
    if (promesaLibreria) return promesaLibreria;
    promesaLibreria = new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = RUTAS.libreria;
      s.async = true;
      s.dataset.lectorCapturas = "";
      s.onload = () => (window.Tesseract?.createWorker ? ok(window.Tesseract) : mal(new Error("La librería de lectura no se inició.")));
      s.onerror = () => { s.remove(); mal(new Error("No se pudo cargar la librería de lectura.")); };
      document.head.append(s);
    }).catch((e) => { promesaLibreria = null; throw e; });
    return promesaLibreria;
  }
  const absoluta = (ruta) => new URL(ruta, document.baseURI).href;

  // ------------------------------------------------------------------ ventana
  function crear(ctx) {
    let s = null;            // sesión de la ventana abierta (null si está cerrada)
    let turnos = 0;          // cada lectura y cada apertura tienen su turno: lo de un turno anterior se descarta
    let dialogo = null;
    let motor = null;        // { trabajador, alAvance }
    const $ = (sel, raiz = dialogo) => raiz?.querySelector(sel) || null;

    function nodo(etiqueta, clase, contenido) {
      const n = document.createElement(etiqueta);
      if (clase) n.className = clase;
      if (contenido !== undefined && contenido !== null) n.textContent = contenido;
      return n;
    }
    function boton(texto, accion, clase = "boton boton-secundario boton-compacto", datos = {}) {
      const b = nodo("button", clase, texto);
      b.type = "button";
      b.dataset.captura = accion;
      Object.assign(b.dataset, datos);
      return b;
    }
    const pesos = (n) => ctx.formatoPesos(n);
    const peso = (b) => (b >= 1024 * 1024 ? `${(b / 1048576).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

    // ---------------------------------------------------------- contexto (ficha, lote, sesión y perfil)
    function contextoDe(f, c) {
      const l = ctx.lote();
      return { lote: l, loteId: l?.id, ficha: f.clave, fichaId: f.id, color: c.clave, colorId: c.id, ambito: ctx.ambito(), perfil: f.perfil };
    }
    /* ¿Sigue siendo la misma ficha y color, del mismo lote, sesión y perfil del proveedor, y editable? Devuelve
       { f, c } o un motivo. */
    function vigente(x = s?.contexto) {
      if (!x) return { motivo: "La ventana ya no está abierta." };
      const l = ctx.lote();
      if (!l || l !== x.lote || l.id !== x.loteId) return { motivo: "El lote abierto cambió." };
      if (ctx.ambito() !== x.ambito) return { motivo: "La sesión cambió." };
      const ref = ctx.colorDe(x.color);
      if (!ref || ref.ficha.clave !== x.ficha || ref.ficha.id !== x.fichaId || ref.color.id !== x.colorId) return { motivo: "La ficha o el color ya no están (se quitaron, se agruparon o se separaron)." };
      if (!ctx.editable(ref.ficha)) return { motivo: "La ficha ya se guardó o se está guardando." };
      if (ref.ficha.perfil !== x.perfil) return { motivo: "Cambió el perfil del proveedor de la ficha." };
      return { f: ref.ficha, c: ref.color };
    }

    // ---------------------------------------------------------- abrir y cerrar
    function asegurarDialogo() {
      if (dialogo) return dialogo;
      dialogo = nodo("dialog", "leer-captura");
      dialogo.id = "leer-captura";
      dialogo.setAttribute("aria-labelledby", "leer-captura-titulo");
      const barra = nodo("header", "leer-captura-barra");
      const textos = nodo("div", "leer-captura-textos");
      const h = nodo("h2", "leer-captura-titulo", "Leer una captura");
      h.id = "leer-captura-titulo";
      h.tabIndex = -1;
      const sub = nodo("p", "leer-captura-sub");
      sub.id = "leer-captura-sub";
      textos.append(h, sub);
      const cerrarB = boton("Cerrar", "cancelar", "boton boton-secundario boton-mini leer-captura-cerrar");
      cerrarB.setAttribute("aria-label", "Cerrar sin cambiar la ficha");
      barra.append(textos, cerrarB);
      const cuerpo = nodo("div", "leer-captura-cuerpo");
      cuerpo.id = "leer-captura-cuerpo";
      const pie = nodo("footer", "leer-captura-pie");
      pie.id = "leer-captura-pie";
      const estado = nodo("p", "leer-captura-estado");
      estado.id = "leer-captura-estado";
      estado.setAttribute("role", "status");
      estado.setAttribute("aria-live", "polite");
      dialogo.append(barra, cuerpo, estado, pie);
      dialogo.addEventListener("click", alClic);
      dialogo.addEventListener("input", alEscribir);
      dialogo.addEventListener("change", alCambiar);
      dialogo.addEventListener("cancel", (e) => { e.preventDefault(); cerrar(); });
      dialogo.addEventListener("keydown", alTecla);
      dialogo.addEventListener("toggle", (e) => { if (s && e.target.id === "leer-captura-fino") s.finoAbierto = e.target.open; }, true);
      document.body.append(dialogo);
      return dialogo;
    }

    /* Abre la ventana para un color de una ficha. modo "nueva" (elegir una captura) o "recortar" (la captura guardada en
       el color: se revisa sin volver a leerla). */
    function abrir(f, c, disparador, { modo = "nueva" } = {}) {
      if (s) return false; // ya hay una abierta: un doble clic no abre otra
      if (ctx.guardandoLote()) { ctx.avisar("Espera a que termine el guardado del lote para leer una captura."); return false; }
      if (!ctx.editable(f)) return false;
      asegurarDialogo();
      turnos += 1;
      s = {
        turno: turnos, contexto: contextoDe(f, c), disparador, modo, fase: "elegir", error: "", aviso: "",
        archivo: null, mapa: null, url: "", propuesta: null, recorte: null, lectura: null, texto: "", decisiones: {},
        sinFoto: false, condicionado: false, visto: null, aplicada: false, estadoLectura: null, cajasMensaje: []
      };
      if (modo === "recortar" && c.captura?.blob) {
        s.fase = "abriendo";
        prepararDesdeGuardada(c.captura).catch(() => { if (s) { s.fase = "elegir"; s.error = "No se pudo abrir la captura guardada. Elígela otra vez."; pintar(); } });
      }
      pintar();
      if (!dialogo.open) dialogo.showModal();
      $("#leer-captura-titulo")?.focus();
      return true;
    }

    // Libera todo lo de la sesión (URL, mapa, trabajador) y cierra. No toca la ficha.
    function cerrar({ silencio = false } = {}) {
      if (!s) { if (dialogo?.open) dialogo.close(); return; }
      const volver = s.disparador;
      const colorClave = s.contexto.color;
      const accion = s.modo;
      turnos += 1;
      detenerMotor();
      if (s.url) URL.revokeObjectURL(s.url);
      s.mapa?.close?.();
      s = null;
      if (dialogo?.open) dialogo.close();
      if (silencio) return;
      // El foco vuelve al botón que abrió la ventana (o, si la ficha se repintó, al botón equivalente).
      const destino = volver?.isConnected ? volver : document.querySelector(`[data-imp="${accion === "recortar" ? "captura-recortar" : "captura-leer"}"][data-color="${colorClave}"]`);
      destino?.focus?.({ preventScroll: true });
    }
    const abierta = () => Boolean(s);

    // ---------------------------------------------------------- elegir la captura
    async function elegirArchivo(archivo) {
      if (!s || s.fase === "leyendo") return;
      s.error = "";
      const turno = s.turno;
      const fallo = (texto) => { if (s && s.turno === turno) { s.error = texto; s.fase = "elegir"; pintar(); $("#leer-captura-archivo")?.focus(); } };
      if (!(archivo instanceof Blob) || !archivo.size) return fallo("El archivo está vacío.");
      if (archivo.size > LIMITES.bytesMax) return fallo(`La captura pesa ${peso(archivo.size)}; el máximo es ${peso(LIMITES.bytesMax)}.`);
      const tipo = await ctx.firma(archivo);
      if (!s || s.turno !== turno) return;
      if (!tipo) return fallo("No es una imagen PNG, JPEG o WebP. Lo comprobamos por su contenido, no por el nombre del archivo.");
      const mapa = await abrirMapa(archivo);
      if (!s || s.turno !== turno) { mapa?.close?.(); return; }
      if (!mapa) return fallo("No pudimos abrir la imagen: está dañada o este navegador no puede leerla.");
      if (mapa.width * mapa.height > LIMITES.megapixelesMax * 1e6) { mapa.close?.(); return fallo(`Mide ${mapa.width}×${mapa.height} px: es demasiado grande para leerla aquí (máximo ${LIMITES.megapixelesMax} megapíxeles).`); }
      if (Math.max(mapa.width, mapa.height) < LIMITES.ladoMinimo) { mapa.close?.(); return fallo(`Mide ${mapa.width}×${mapa.height} px: es demasiado pequeña para leer su texto.`); }
      if (s.url) URL.revokeObjectURL(s.url);
      s.mapa?.close?.();
      // Huella del contenido: la MISMA captura leída otra vez sustituye su foto en vez de añadir otra igual.
      let huella = "";
      try { huella = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await archivo.arrayBuffer()))].map((b) => b.toString(16).padStart(2, "0")).join(""); } catch { huella = ""; }
      if (!s || s.turno !== turno) { mapa.close?.(); return; }
      s.archivo = { blob: archivo, nombre: String(archivo.name || "captura").slice(0, 200), tipo, ancho: mapa.width, alto: mapa.height, huella };
      s.mapa = mapa;
      s.url = URL.createObjectURL(archivo);
      await leer();
    }

    // Recortar de nuevo una captura guardada: sin volver a leer (el texto reconocido está en el borrador).
    async function prepararDesdeGuardada(g) {
      const turno = s.turno;
      const mapa = await abrirMapa(g.blob);
      if (!s || s.turno !== turno) { mapa?.close?.(); return; }
      if (!mapa) throw new Error("sin mapa");
      s.archivo = { blob: g.blob, nombre: g.nombre, tipo: g.tipo, ancho: mapa.width, alto: mapa.height, huella: g.huella || "" };
      s.mapa = mapa;
      s.url = URL.createObjectURL(g.blob);
      s.propuesta = { ...g.propuesta, segura: g.segura !== false, motivos: g.motivos || [] };
      s.recorte = { ...g.recorte };
      s.lectura = { texto: g.texto || "", lineas: [], referencia: g.referencia ? { texto: g.referencia, coinciden: g.referenciaSegura !== false, confianza: null } : null, avisos: [], guardada: true };
      s.texto = g.texto || "";
      s.sinFoto = Boolean(g.sinFoto);
      s.fase = "revisar";
      pintar();
    }

    // ---------------------------------------------------------- leer (detección del marco + OCR)
    async function leer() {
      const turno = (s.turno = ++turnos);
      s.fase = "leyendo";
      s.estadoLectura = { etapa: "Preparando la imagen…", fraccion: 0 };
      s.lectura = null;
      s.texto = "";
      s.decisiones = {};
      s.condicionado = false;
      s.aplicada = false;
      pintar();
      $("[data-captura='detener']")?.focus();
      const mapa = s.mapa;
      const ancho = mapa.width; const alto = mapa.height;
      // 1. El marco y la foto (local, sin OCR).
      const det = detectarFoto(copiaReducida(mapa));
      let rect = det.encontrada ? rectanguloEn(det, ancho, alto) : null;
      const avisos = [];
      // 2. El texto: fuera de la foto (o toda la imagen si no hay foto clara) y la referencia dentro de la foto.
      let lineas = [];
      let referencia = null;
      let fallo = "";
      const vigila = setTimeout(() => { if (s && s.turno === turno) detener("La lectura tardó demasiado y se detuvo."); }, LIMITES.esperaMaxima);
      try {
        const t = await trabajador((m) => avance(turno, m));
        if (!s || s.turno !== turno) return;
        const zonas = rect ? zonasFuera(rect, ancho, alto) : [{ x: 0, y: 0, ancho, alto }];
        for (const [n, zona] of zonas.entries()) {
          s.estadoLectura = { etapa: "Leyendo el mensaje…", fraccion: 0.25 + (0.5 * n) / zonas.length };
          pintarAvance();
          const r = await leerMensaje(t, mapa, zona, () => Boolean(s && s.turno === turno));
          if (!r || !s || s.turno !== turno) return;
          const { escala } = r;
          for (const linea of r.lineas) {
            const limpia = limpiarLinea(linea.palabras);
            if (!limpia) continue;
            const c = limpia.caja || linea.caja;
            lineas.push({ ...limpia, caja: { x0: zona.x + c.x0 / escala, y0: zona.y + c.y0 / escala, x1: zona.x + c.x1 / escala, y1: zona.y + c.y1 / escala } });
          }
        }
        if (rect) {
          s.estadoLectura = { etapa: "Buscando la referencia en la foto…", fraccion: 0.8 };
          pintarAvance();
          referencia = await leerReferencia(t, mapa, rect, turno);
          if (!s || s.turno !== turno) return;
        }
      } catch (e) {
        if (!s || s.turno !== turno) return;
        fallo = e?.motivo || "No se pudo usar el lector de texto en este navegador.";
      } finally {
        clearTimeout(vigila);
      }
      if (ajustes.antesDeEntregar) await ajustes.antesDeEntregar({ turno });
      // Una respuesta de una lectura anterior (detenida, reemplazada o de una ventana ya cerrada) no se usa.
      if (!s || s.turno !== turno) return;
      if (fallo) avisos.push(`${fallo} Puedes escribir el texto aquí abajo o cancelar.`);
      // Sin marco claro: se propone la franja sin texto más alta y queda dudosa.
      if (!rect) rect = proponerSinMarco(ancho, alto, lineas.filter((l) => l.confianza >= 60).map((l) => l.caja));
      s.propuesta = { ...rect, segura: det.encontrada && det.segura, motivos: det.encontrada ? det.motivos : det.motivos.concat("El recorte propuesto es una estimación: ajústalo a la foto.") };
      s.recorte = { ...rect };
      s.cajasMensaje = lineas.filter((l) => l.confianza >= 60).map((l) => l.caja);
      lineas.sort((a, b) => a.caja.y0 - b.caja.y0);
      const texto = lineas.map((l) => l.texto).join("\n").slice(0, LIMITES.textoMax);
      if (!fallo && !texto) avisos.push(lineas.length ? "El texto de la captura no se pudo leer con seguridad." : "No encontramos texto en la captura. Puedes escribirlo aquí abajo o cancelar.");
      s.lectura = { texto, lineas, referencia, avisos, guardada: false };
      s.texto = texto;
      s.fase = "revisar";
      pintar();
      $("#leer-captura-revision-titulo")?.focus();
    }

    // Zonas de la captura fuera de la foto (arriba, abajo y, si son anchas, los lados), en orden de lectura.
    // (La lectura de cada zona, con sus adornos, está en leerMensaje, fuera de la ventana: la usan también las pruebas.)
    function zonasFuera(r, ancho, alto) {
      const z = [];
      if (r.y >= 16) z.push({ x: 0, y: 0, ancho, alto: r.y });
      if (alto - (r.y + r.alto) >= 16) z.push({ x: 0, y: r.y + r.alto, ancho, alto: alto - (r.y + r.alto) });
      if (r.x >= ancho * 0.15) z.push({ x: 0, y: r.y, ancho: r.x, alto: r.alto });
      if (ancho - (r.x + r.ancho) >= ancho * 0.15) z.push({ x: r.x + r.ancho, y: r.y, ancho: ancho - (r.x + r.ancho), alto: r.alto });
      return z;
    }

    /* Referencia dentro de la foto: primera pasada en texto disperso por zonas solapadas (en la foto entera, el análisis de
       página de Tesseract suele tomar una etiqueta pequeña por parte de la imagen) y solo se aceptan palabras «Ref…»; si
       aparece, una segunda lectura ampliada de esa etiqueta. «coinciden» = las dos dicen lo mismo. */
    async function leerReferencia(t, mapa, rect, turno) {
      // 1. Etiquetas que se ven en la imagen (rectángulo claro con texto): una lectura ampliada de cada una.
      for (const caja of etiquetasEn(mapa, rect)) {
        const r = await leerEtiqueta(t, mapa, caja, turno);
        if (!s || s.turno !== turno) return null;
        if (r) return r;
      }
      // 2. Sin etiqueta clara: texto disperso por zonas y, si aparece «Ref…», la lectura ampliada de esa palabra.
      await t.setParameters({ tessedit_pageseg_mode: "11", user_defined_dpi: "300" });
      const halladas = [];
      for (const { zona, aumento } of zonasFoto(rect)) {
        const { lienzo: l, escala } = lienzoLectura(mapa, zona, { anchoObjetivo: zona.ancho * aumento, escalaMax: aumento, invertir: false });
        const r = await t.recognize(l, {}, { text: false, blocks: true });
        if (!s || s.turno !== turno) return null;
        for (const h of buscarReferencia(lineasDe(r.data))) {
          halladas.push({ ...h, caja: { x0: zona.x + h.caja.x0 / escala, y0: zona.y + h.caja.y0 / escala, x1: zona.x + h.caja.x1 / escala, y1: zona.y + h.caja.y1 / escala } });
        }
        if (halladas.some((h) => h.confianza >= 60)) break; // ya hay una lectura clara: no hace falta seguir
      }
      const mejor = halladas.sort((a, b) => b.confianza - a.confianza)[0];
      if (!mejor) return null;
      const comprobada = await leerEtiqueta(t, mapa, mejor.caja, turno);
      if (!s || s.turno !== turno) return null;
      const coinciden = Boolean(comprobada && comprobada.texto.toUpperCase() === mejor.texto.toUpperCase());
      return { texto: mejor.texto.slice(0, LIMITES.referenciaMax), confianza: Math.round(Math.max(mejor.confianza, comprobada?.confianza || 0)), coinciden, caja: mejor.caja };
    }
    // Cajas de etiqueta dentro de la foto (detectarEtiquetas), en píxeles del original.
    function etiquetasEn(mapa, rect) {
      const escala = Math.min(1, 1600 / rect.ancho);
      const c = lienzo(rect.ancho * escala, rect.alto * escala);
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(mapa, rect.x, rect.y, rect.ancho, rect.alto, 0, 0, c.width, c.height);
      return detectarEtiquetas(g.getImageData(0, 0, c.width, c.height))
        .map((k) => ({ x0: rect.x + k.x0 / escala, y0: rect.y + k.y0 / escala, x1: rect.x + (k.x1 + 1) / escala, y1: rect.y + (k.y1 + 1) / escala }));
    }
    /* Una etiqueta leída como una sola línea a dos aumentos (6× y 4×). Solo vale si dice «Ref…»; «coinciden» = las dos
       lecturas dicen lo mismo. */
    async function leerEtiqueta(t, mapa, caja, turno) {
      const margen = Math.max(3, (caja.y1 - caja.y0) * 0.4);
      const zona = { x: Math.max(0, Math.floor(caja.x0 - margen)), y: Math.max(0, Math.floor(caja.y0 - margen)) };
      zona.ancho = Math.max(1, Math.min(mapa.width, Math.ceil(caja.x1 + margen)) - zona.x);
      zona.alto = Math.max(1, Math.min(mapa.height, Math.ceil(caja.y1 + margen)) - zona.y);
      await t.setParameters({ tessedit_pageseg_mode: "7", user_defined_dpi: "300" });
      const lecturas = [];
      for (const aumento of [6, 4]) {
        const { lienzo: l } = lienzoLectura(mapa, zona, { anchoObjetivo: zona.ancho * aumento, escalaMax: aumento, invertir: false });
        const r = await t.recognize(l, {}, { text: false, blocks: true });
        if (!s || s.turno !== turno) return null;
        lecturas.push(buscarReferencia(lineasDe(r.data))[0] || null);
      }
      const [a, b] = lecturas;
      const mejor = a && b ? (a.confianza >= b.confianza ? a : b) : a || b;
      if (!mejor) return null;
      return { texto: mejor.texto.slice(0, LIMITES.referenciaMax), confianza: Math.round(mejor.confianza), coinciden: Boolean(a && b && a.texto.toUpperCase() === b.texto.toUpperCase()), caja };
    }

    /* Zonas de la foto donde buscar la etiqueta, en orden (se para al encontrar una lectura clara): las franjas de arriba y
       de abajo a 2×, los cuatro cuadrantes a 3× y la franja de arriba a 3×. Solapadas para no partir una etiqueta. El
       análisis de página de Tesseract encuentra o no una etiqueta pequeña según el recorte y la escala: por eso varias. */
    function zonasFoto(r) {
      const medio = Math.ceil(r.alto * 0.55);
      const arriba = { x: r.x, y: r.y, ancho: r.ancho, alto: medio };
      const abajo = { x: r.x, y: r.y + r.alto - medio, ancho: r.ancho, alto: medio };
      const an = Math.ceil(r.ancho * 0.55);
      const cuadrantes = [[r.x, r.y], [r.x + r.ancho - an, r.y], [r.x, r.y + r.alto - medio], [r.x + r.ancho - an, r.y + r.alto - medio]].map(([x, y]) => ({ x, y, ancho: an, alto: medio }));
      const limitar = (zona, aumento) => ({ zona, aumento: Math.max(1, Math.min(aumento, Math.sqrt(LIMITES.pixelesLecturaMax / (zona.ancho * zona.alto)))) });
      return [limitar(arriba, 2), limitar(abajo, 2), ...cuadrantes.map((z) => limitar(z, 3)), limitar(arriba, 3)];
    }

    async function trabajador(alAvance) {
      if (motor?.trabajador) { motor.alAvance = alAvance; return motor.trabajador; }
      s.estadoLectura = { etapa: "Cargando el lector de texto (la primera vez tarda unos segundos)…", fraccion: 0.02 };
      pintarAvance();
      const propio = { trabajador: null, alAvance };
      motor = propio;
      let T;
      try { T = await cargarLibreria(); } catch { throw Object.assign(new Error("libreria"), { motivo: "No se pudo cargar el lector de texto." }); }
      if (motor !== propio) throw Object.assign(new Error("detenido"), { motivo: "Lectura detenida." });
      let t;
      try {
        t = await T.createWorker("spa", 1, {
          workerPath: absoluta(RUTAS.trabajador), corePath: absoluta(RUTAS.nucleo), langPath: absoluta(RUTAS.idiomas).replace(/\/$/, ""),
          workerBlobURL: false, cacheMethod: "none", gzip: true,
          logger: (m) => propio.alAvance?.(m), errorHandler: () => {}
        });
      } catch {
        throw Object.assign(new Error("trabajador"), { motivo: "No se pudo iniciar el lector de texto en este navegador." });
      }
      if (motor !== propio) { t.terminate().catch(() => {}); throw Object.assign(new Error("detenido"), { motivo: "Lectura detenida." }); }
      propio.trabajador = t;
      return t;
    }
    function detenerMotor() {
      const m = motor;
      motor = null;
      m?.trabajador?.terminate?.().catch?.(() => {});
    }
    function avance(turno, m) {
      if (!s || s.turno !== turno || s.fase !== "leyendo" || !m) return;
      const e = s.estadoLectura || { etapa: "", fraccion: 0 };
      if (/loading|initializ/i.test(m.status || "")) e.fraccion = Math.max(e.fraccion, 0.05 + 0.18 * (Number(m.progress) || 0));
      else if (/recognizing/i.test(m.status || "")) e.fraccion = Math.max(e.fraccion, Math.min(0.97, e.fraccion + 0.02));
      s.estadoLectura = e;
      pintarAvance();
    }
    // «Detener»: termina el trabajador; la lectura en curso ya no entrega nada. Se pasa a revisar con el texto vacío.
    function detener(motivo = "Lectura detenida. La ficha no cambió.") {
      if (!s || s.fase !== "leyendo") return;
      turnos += 1;
      s.turno = turnos;
      detenerMotor();
      const mapa = s.mapa;
      const det = detectarFoto(copiaReducida(mapa));
      const rect = det.encontrada ? rectanguloEn(det, mapa.width, mapa.height) : proponerSinMarco(mapa.width, mapa.height, []);
      s.propuesta = { ...rect, segura: det.encontrada && det.segura, motivos: det.encontrada ? det.motivos : det.motivos.concat("El recorte propuesto es una estimación: ajústalo a la foto.") };
      s.recorte = { ...rect };
      s.cajasMensaje = [];
      s.lectura = { texto: "", lineas: [], referencia: null, avisos: [`${motivo} Puedes escribir el texto aquí abajo o cancelar.`], guardada: false };
      s.texto = "";
      s.fase = "revisar";
      pintar();
      $("#leer-captura-texto")?.focus();
    }

    // ---------------------------------------------------------- revisión: los datos
    const NOMBRES = { mensaje: "Mensaje", marca: "Marca", modelo: "Nombre leído (modelo)", publico: "Público", tallas: "Tallas EU", proveedor: "Precio del proveedor", color: "Color", referencia: "Referencia del proveedor" };
    const vacio = (v) => !String(v ?? "").trim();
    const igualTexto = (a, b) => String(a ?? "").replace(/\s+/g, " ").trim().toUpperCase() === String(b ?? "").replace(/\s+/g, " ").trim().toUpperCase();
    // Lo que dice la lectura (con el lector de siempre y el perfil de la ficha) y lo que hay en la ficha, campo a campo.
    function comparar(f, c) {
      const principal = f.colores[0] === c;
      const r = ctx.analizar(f, s.texto);
      const lineas = s.texto.split("\n");
      const costes = ctx.importes(lineas).filter((x) => x.importe === r.precio);
      const conf = confianzas();
      const dudoso = (k, valor) => r.revisar.includes(k) || (valor && conf(valor) < 70);
      const tallasLeidas = r.tallas.join("; ");
      const filas = [];
      filas.push({ campo: "mensaje", leido: s.texto.trim(), actual: c.texto.trim(), dudoso: false });
      if (principal) {
        filas.push({ campo: "marca", leido: r.marca ? ctx.mayus(r.marca) : "", actual: f.marca.trim(), dudoso: dudoso("marca", r.marca) });
        filas.push({ campo: "modelo", leido: r.modelo ? ctx.mayus(r.modelo) : "", actual: f.modelo.trim(), dudoso: dudoso("modelo", r.modelo) });
        filas.push({ campo: "publico", leido: r.publico || "", actual: f.publico || "", dudoso: dudoso("publico", r.publico), texto: (v) => ctx.textoPublico(v) });
      }
      filas.push({ campo: "tallas", leido: tallasLeidas, actual: c.tallasTexto.trim(), dudoso: dudoso("tallas", r.tallas[0]), igual: (a, b) => ctx.mismasTallas(a, b) });
      const condicion = costes.length === 1 && !costes[0].general ? ctx.limpiarLinea(costes[0].condicion).toLocaleLowerCase("es") : "";
      filas.push({ campo: "proveedor", leido: r.precio ? String(r.precio) : "", actual: String(c.proveedor ?? "").trim(), dudoso: dudoso("precio", r.precio ? String(r.precio).slice(0, 2) : ""),
        condicion, texto: (v) => (vacio(v) ? "" : Number.isFinite(Number(v)) ? pesos(Number(v)) : String(v)) });
      filas.push({ campo: "color", leido: r.color ? ctx.mayus(r.color) : "", actual: c.color.trim(), dudoso: dudoso("color", r.color) });
      if (principal) {
        const ref = s.lectura?.referencia;
        filas.push({ campo: "referencia", leido: ref?.texto || "", actual: String(f.referencia || "").trim(), dudoso: Boolean(ref && !ref.coinciden), dentroFoto: Boolean(ref) });
      }
      const marcaLector = { marca: "marca", modelo: "modelo", publico: "publico", tallas: "tallas", proveedor: "precio", color: "color" };
      for (const x of filas) {
        x.marcar = Boolean(marcaLector[x.campo] && r.revisar.includes(marcaLector[x.campo]));
        const igual = x.igual || igualTexto;
        x.estado = vacio(x.leido) ? "sin-dato" : vacio(x.actual) ? "llenar" : igual(x.leido, x.actual) ? "igual" : "conflicto";
      }
      return { filas, analisis: r };
    }
    // Confianza del OCR de la línea donde aparece un valor (100 si se escribió o corrigió aquí: ya no es del OCR).
    function confianzas() {
      const lineas = s.lectura?.lineas || [];
      const actuales = new Set(s.texto.split("\n"));
      return (valor) => {
        const v = String(valor || "").toUpperCase();
        // La línea del OCR que trae el valor, si sigue tal cual en el texto (corregida a mano ya no es del OCR).
        const linea = v && lineas.find((l) => actuales.has(l.texto) && l.texto.toUpperCase().includes(v));
        return linea ? linea.minima ?? linea.confianza : 100;
      };
    }

    // ---------------------------------------------------------- revisión: el recorte
    /* Etapa 26 (corrección 3): el texto detectado dentro del recorte AVISA, no impide aplicar. Los logos, las etiquetas y
       las palabras impresas en la zapatilla o en su caja son parte legítima de la foto, y la detección no las distingue del
       mensaje con seguridad: decidir es de quien revisa, que ve la vista previa. Siguen impidiendo aplicar solo las dos
       cosas que no son una foto de catálogo: la captura completa y un recorte por debajo del lado mínimo de fotos.js.
       Devuelve { causa (corta, para el pie), bloqueo (explicación), aviso }. */
    function validarRecorte() {
      const r = s.recorte; const a = s.archivo;
      if (!r || !a) return { causa: "", bloqueo: "", aviso: "" };
      const L = ctx.limitesFotos();
      if ((r.ancho * r.alto) / (a.ancho * a.alto) >= LIMITES.areaCapturaCompleta) {
        return { causa: "El recorte ocupa toda la captura.", bloqueo: "El recorte ocupa toda la captura: ajústalo a la foto de la zapatilla. La captura completa no se añade como foto.", aviso: "" };
      }
      if (Math.max(r.ancho, r.alto) < L.ladoMinimo) {
        return { causa: `El recorte es demasiado pequeño (${r.ancho}×${r.alto} px; mínimo ${L.ladoMinimo} px en su lado mayor).`, bloqueo: `El recorte mide ${r.ancho}×${r.alto} px: una foto del catálogo necesita al menos ${L.ladoMinimo} px en su lado mayor (no se amplían fotos pequeñas).`, aviso: "" };
      }
      const pisa = s.cajasMensaje.some((b) => b.x0 < r.x + r.ancho && b.x1 > r.x && b.y0 < r.y + r.alto && b.y1 > r.y);
      const avisos = [];
      if (pisa) avisos.push("El recorte podría incluir texto. Revisa la vista previa antes de usarlo.");
      if (Math.max(r.ancho, r.alto) < L.ladoPequeno) avisos.push(`El recorte mide ${r.ancho}×${r.alto} px: se verá con poca nitidez en pantallas grandes.`);
      return { causa: "", bloqueo: "", aviso: avisos.join(" ") };
    }
    function fijarBorde(borde, valor) {
      const r = { ...s.recorte }; const a = s.archivo; const m = LIMITES.recorteMinimo;
      const v = Math.round(Number(valor));
      if (!Number.isFinite(v)) return;
      if (borde === "arriba") { const fin = r.y + r.alto; r.y = Math.max(0, Math.min(v, fin - m)); r.alto = fin - r.y; }
      if (borde === "abajo") { r.alto = Math.max(m, Math.min(v, a.alto) - r.y); }
      if (borde === "izquierda") { const fin = r.x + r.ancho; r.x = Math.max(0, Math.min(v, fin - m)); r.ancho = fin - r.x; }
      if (borde === "derecha") { r.ancho = Math.max(m, Math.min(v, a.ancho) - r.x); }
      s.recorte = r;
    }
    function moverRecorte(dx, dy) {
      const r = { ...s.recorte }; const a = s.archivo;
      r.x = Math.max(0, Math.min(a.ancho - r.ancho, Math.round(r.x + dx)));
      r.y = Math.max(0, Math.min(a.alto - r.alto, Math.round(r.y + dy)));
      s.recorte = r;
    }

    // ---------------------------------------------------------- pintar
    function pintar() {
      if (!dialogo || !s) return;
      const ref = vigente();
      const sub = $("#leer-captura-sub");
      sub.textContent = ref.f ? `Ficha ${ctx.numero(ref.f)} · ${ref.f.colores.length > 1 ? `color ${ref.f.colores.indexOf(ref.c) + 1}` : "publicación"} · ${ctx.etiquetaFicha(ref.f)}` : ref.motivo;
      const cuerpo = $("#leer-captura-cuerpo");
      const activo = document.activeElement && dialogo.contains(document.activeElement) ? document.activeElement.id : "";
      const desplazamiento = cuerpo.scrollTop;
      cuerpo.replaceChildren(...(s.fase === "elegir" ? pintarElegir() : s.fase === "leyendo" ? pintarLeyendo() : s.fase === "abriendo" ? [nodo("p", "campo-ayuda", "Abriendo la captura guardada…")] : pintarRevision()));
      cuerpo.scrollTop = desplazamiento;
      pintarPie();
      if (activo && document.getElementById(activo) && dialogo.contains(document.getElementById(activo))) document.getElementById(activo).focus({ preventScroll: true });
    }
    function pintarElegir() {
      const caja = nodo("section", "leer-captura-elegir");
      caja.setAttribute("aria-labelledby", "leer-captura-elegir-titulo");
      const h = nodo("h3", "leer-captura-seccion", "Elige la captura de la publicación");
      h.id = "leer-captura-elegir-titulo";
      const p = nodo("p", "campo-ayuda", "Una captura de pantalla del mensaje del proveedor con su foto, de la galería o de tus archivos. Se lee en este navegador: no se envía a nadie. Después revisas los datos y el recorte de la foto antes de usarlos.");
      const etiqueta = nodo("label", "boton boton-principal leer-captura-elegir-boton");
      etiqueta.htmlFor = "leer-captura-archivo";
      etiqueta.append(nodo("span", "", "Elegir captura"));
      const entrada = nodo("input", "solo-lectores leer-captura-archivo");
      entrada.type = "file";
      entrada.id = "leer-captura-archivo";
      entrada.accept = "image/png,image/jpeg,image/webp";
      entrada.dataset.captura = "archivo";
      entrada.setAttribute("aria-describedby", "leer-captura-limites");
      const limites = nodo("p", "campo-ayuda", `PNG, JPEG o WebP · hasta ${peso(LIMITES.bytesMax)} y ${LIMITES.megapixelesMax} megapíxeles.`);
      limites.id = "leer-captura-limites";
      caja.append(h, p, entrada, etiqueta, limites);
      if (s.error) {
        const e = nodo("p", "campo-error leer-captura-error", s.error);
        e.id = "leer-captura-error";
        e.setAttribute("role", "alert");
        caja.append(e);
      }
      return [caja];
    }
    function pintarLeyendo() {
      const caja = nodo("section", "leer-captura-leyendo");
      caja.setAttribute("aria-labelledby", "leer-captura-leyendo-titulo");
      caja.setAttribute("aria-busy", "true");
      const h = nodo("h3", "leer-captura-seccion", "Leyendo la captura");
      h.id = "leer-captura-leyendo-titulo";
      const mini = nodo("img", "leer-captura-mini");
      mini.src = s.url;
      mini.alt = "Captura elegida";
      const barra = nodo("progress", "leer-captura-progreso");
      barra.id = "leer-captura-progreso";
      barra.max = 100;
      barra.value = Math.round((s.estadoLectura?.fraccion || 0) * 100);
      barra.setAttribute("aria-labelledby", "leer-captura-etapa");
      const etapa = nodo("p", "leer-captura-etapa", s.estadoLectura?.etapa || "");
      etapa.id = "leer-captura-etapa";
      caja.append(h, mini, etapa, barra, nodo("p", "campo-ayuda", `${MOTOR}, en este navegador. La ficha no cambia hasta que pulses «Usar en esta ficha».`));
      return [caja];
    }
    function pintarAvance() {
      if (!s || s.fase !== "leyendo") return;
      const barra = $("#leer-captura-progreso");
      const etapa = $("#leer-captura-etapa");
      if (barra) barra.value = Math.round((s.estadoLectura?.fraccion || 0) * 100);
      if (etapa && etapa.textContent !== s.estadoLectura?.etapa) etapa.textContent = s.estadoLectura?.etapa || "";
    }

    function pintarRevision() {
      const ref = vigente();
      const partes = [];
      const h = nodo("h3", "leer-captura-seccion leer-captura-revision-titulo", "Revisa la foto y los datos");
      h.id = "leer-captura-revision-titulo";
      h.tabIndex = -1;
      partes.push(h);
      if (!ref.f) {
        const p = nodo("p", "campo-error", `${ref.motivo} No se aplicó nada.`);
        p.setAttribute("role", "alert");
        partes.push(p);
        return partes;
      }
      for (const a of s.lectura?.avisos || []) partes.push(nodo("p", "editor-nota leer-captura-aviso", a));
      if (s.aviso) { const p = nodo("p", "editor-nota leer-captura-aviso es-cambio", s.aviso); p.setAttribute("role", "alert"); partes.push(p); }
      const rejilla = nodo("div", "leer-captura-rejilla");
      rejilla.append(pintarFoto(ref.f, ref.c), pintarDatos(ref.f, ref.c));
      partes.push(rejilla);
      return partes;
    }

    function pintarFoto(f, c) {
      const sec = nodo("section", "leer-captura-foto");
      sec.setAttribute("aria-labelledby", "leer-captura-foto-titulo");
      const h = nodo("h4", "leer-captura-subtitulo", "Foto");
      h.id = "leer-captura-foto-titulo";
      sec.append(h);
      const p = s.propuesta;
      const estado = nodo("p", `leer-captura-recorte-estado ${p?.segura ? "es-segura" : "es-dudosa"}`,
        p?.segura ? "Recorte propuesto: la foto completa, sin el mensaje ni el marco de la captura." : `Recorte dudoso: ${(p?.motivos || []).join(" ")} Revísalo antes de usarlo.`);
      estado.id = "leer-captura-recorte-estado";
      sec.append(estado);
      const a = s.archivo;
      const lienzoR = nodo("div", "leer-captura-recorte");
      lienzoR.id = "leer-captura-recorte";
      lienzoR.tabIndex = 0;
      lienzoR.setAttribute("role", "group");
      lienzoR.setAttribute("aria-label", "Recorte de la foto: arrastra el rectángulo o sus bordes; con el teclado, las flechas lo mueven");
      lienzoR.style.setProperty("--proporcion", `${a.ancho} / ${a.alto}`);
      const img = nodo("img", "leer-captura-imagen");
      img.src = s.url;
      img.alt = "Captura completa; el rectángulo marca la foto que se añadirá";
      img.draggable = false;
      const marco = nodo("div", "leer-captura-marco");
      marco.dataset.capturaMarco = "mover";
      colocarMarco(marco);
      for (const t of ["arriba", "abajo", "izquierda", "derecha", "arriba-izquierda", "arriba-derecha", "abajo-izquierda", "abajo-derecha"]) {
        const tirador = nodo("span", `leer-captura-tirador es-${t}`);
        tirador.dataset.capturaMarco = t;
        tirador.setAttribute("aria-hidden", "true");
        marco.append(tirador);
      }
      lienzoR.append(img, marco);
      sec.append(lienzoR);
      // Ajuste fino accesible: un control por borde (también cómodo en el celular).
      const fino = nodo("details", "leer-captura-fino");
      fino.id = "leer-captura-fino";
      fino.open = Boolean(s.finoAbierto ?? !p?.segura);
      fino.append(nodo("summary", "", "Ajustar los bordes"));
      const r = s.recorte;
      const bordes = [["arriba", "Borde superior", 0, a.alto, r.y], ["abajo", "Borde inferior", 0, a.alto, r.y + r.alto], ["izquierda", "Borde izquierdo", 0, a.ancho, r.x], ["derecha", "Borde derecho", 0, a.ancho, r.x + r.ancho]];
      for (const [k, etiqueta, min, max, valor] of bordes) {
        const fila = nodo("div", "leer-captura-borde");
        const l = nodo("label", "", etiqueta);
        l.htmlFor = `leer-captura-borde-${k}`;
        const rango = nodo("input");
        rango.type = "range";
        rango.id = `leer-captura-borde-${k}`;
        rango.min = String(min);
        rango.max = String(max);
        rango.step = "1";
        rango.value = String(valor);
        rango.dataset.capturaBorde = k;
        rango.setAttribute("aria-valuetext", `${valor} px`);
        const v = nodo("output", "leer-captura-borde-valor", `${valor} px`);
        v.htmlFor = rango.id;
        fila.append(l, rango, v);
        fino.append(fila);
      }
      fino.append(boton("Restablecer la propuesta", "restablecer", "boton boton-texto boton-mini"));
      sec.append(fino);
      // Así quedará la foto (del original, sin filtros) y lo que impide usarla.
      const previa = nodo("figure", "leer-captura-previa");
      const lienzoP = nodo("canvas", "leer-captura-previa-lienzo");
      lienzoP.id = "leer-captura-previa";
      lienzoP.setAttribute("role", "img");
      lienzoP.setAttribute("aria-label", `Vista previa del recorte, ${r.ancho} por ${r.alto} píxeles`);
      dibujarPrevia(lienzoP);
      const pie = nodo("figcaption", "campo-ayuda", `Así quedará la foto · ${r.ancho}×${r.alto} px`);
      pie.id = "leer-captura-previa-pie";
      previa.append(lienzoP, pie);
      sec.append(previa);
      const v = validarRecorte();
      const sinHueco = c.fotos.length >= ctx.limitesFotos().fotosPorColor && !fotoReemplazable(c);
      const nota = nodo("p", v.bloqueo || sinHueco ? "campo-error leer-captura-recorte-error" : "campo-ayuda leer-captura-recorte-aviso",
        sinHueco ? `Este color ya tiene ${ctx.limitesFotos().fotosPorColor} fotos: la foto no se añadirá (los datos sí se pueden usar).` : v.bloqueo || v.aviso || "");
      nota.id = "leer-captura-recorte-nota";
      nota.hidden = !nota.textContent;
      sec.append(nota);
      const sin = nodo("label", "casilla leer-captura-sinfoto");
      const caja = nodo("input");
      caja.type = "checkbox";
      caja.id = "leer-captura-sinfoto";
      caja.checked = s.sinFoto || sinHueco;
      caja.disabled = sinHueco;
      caja.dataset.captura = "sinfoto";
      sin.append(caja, nodo("span", "", "No añadir la foto (usar solo los datos)"));
      sec.append(sin);
      return sec;
    }
    function colocarMarco(marco) {
      const r = s.recorte; const a = s.archivo;
      marco.style.left = `${(r.x / a.ancho) * 100}%`;
      marco.style.top = `${(r.y / a.alto) * 100}%`;
      marco.style.width = `${(r.ancho / a.ancho) * 100}%`;
      marco.style.height = `${(r.alto / a.alto) * 100}%`;
    }
    function dibujarPrevia(c = $("#leer-captura-previa")) {
      if (!c || !s?.mapa) return;
      const r = s.recorte;
      const escala = Math.min(1, 320 / Math.max(r.ancho, r.alto));
      c.width = Math.max(1, Math.round(r.ancho * escala));
      c.height = Math.max(1, Math.round(r.alto * escala));
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(s.mapa, r.x, r.y, r.ancho, r.alto, 0, 0, c.width, c.height);
    }
    // Tras mover un borde: marco, controles, vista previa y avisos, sin rehacer la ventana (el foco y el gesto siguen).
    function refrescarRecorte() {
      const marco = $(".leer-captura-marco");
      if (marco) colocarMarco(marco);
      const r = s.recorte;
      const valores = { arriba: r.y, abajo: r.y + r.alto, izquierda: r.x, derecha: r.x + r.ancho };
      for (const [k, v] of Object.entries(valores)) {
        const rango = $(`#leer-captura-borde-${k}`);
        if (rango && document.activeElement !== rango) rango.value = String(v);
        rango?.setAttribute("aria-valuetext", `${v} px`);
        const salida = rango?.parentElement?.querySelector("output");
        if (salida) salida.textContent = `${v} px`;
      }
      dibujarPrevia();
      const pie = $("#leer-captura-previa-pie");
      if (pie) pie.textContent = `Así quedará la foto · ${r.ancho}×${r.alto} px`;
      $("#leer-captura-previa")?.setAttribute("aria-label", `Vista previa del recorte, ${r.ancho} por ${r.alto} píxeles`);
      const ref = vigente();
      const v = validarRecorte();
      const nota = $("#leer-captura-recorte-nota");
      const sinHueco = ref.c && ref.c.fotos.length >= ctx.limitesFotos().fotosPorColor && !fotoReemplazable(ref.c);
      if (nota && !sinHueco) {
        nota.textContent = v.bloqueo || v.aviso || "";
        nota.className = v.bloqueo ? "campo-error leer-captura-recorte-error" : "campo-ayuda leer-captura-recorte-aviso";
        nota.hidden = !nota.textContent;
      }
      pintarPie();
    }

    function pintarDatos(f, c) {
      const sec = nodo("section", "leer-captura-datos");
      sec.setAttribute("aria-labelledby", "leer-captura-datos-titulo");
      const h = nodo("h4", "leer-captura-subtitulo", "Datos leídos");
      h.id = "leer-captura-datos-titulo";
      sec.append(h, nodo("p", "campo-ayuda", "Lo vacío en la ficha se completa. Lo que ya tiene la ficha se conserva salvo que elijas «Usar lo leído». Lo dudoso queda «Revisar» en la ficha."));
      const { filas } = comparar(f, c);
      s.visto = filas.map((x) => [x.campo, x.actual]);
      const lista = nodo("ul", "leer-captura-campos");
      for (const x of filas) if (x.campo !== "mensaje") lista.append(pintarCampo(x));
      sec.append(lista);
      // Referencia leída dentro de la foto: no es parte del mensaje.
      if (s.lectura?.referencia) {
        const r = s.lectura.referencia;
        sec.append(nodo("p", "campo-ayuda leer-captura-nota-ref", `«${r.texto}» está dentro de la foto: se toma como referencia del proveedor, no como el principio del mensaje.${r.coinciden ? "" : " Las dos lecturas de la etiqueta no coinciden: revísala."}`));
      }
      // El texto reconocido: editable; al corregirlo se vuelven a leer los datos.
      const t = nodo("div", "campo leer-captura-texto-caja");
      const etiqueta = nodo("label", "", "Texto reconocido del mensaje (puedes corregirlo)");
      etiqueta.htmlFor = "leer-captura-texto";
      const area = nodo("textarea", "leer-captura-texto");
      area.id = "leer-captura-texto";
      area.rows = Math.min(10, Math.max(4, s.texto.split("\n").length + 1));
      area.maxLength = LIMITES.textoMax;
      area.spellcheck = false;
      area.autocomplete = "off";
      area.value = s.texto;
      area.dataset.captura = "texto";
      const ayuda = nodo("p", "campo-ayuda", "Se usa como el mensaje de la ficha. Teléfonos, direcciones y texto promocional no pasan a los datos.");
      ayuda.id = "leer-captura-texto-ayuda";
      area.setAttribute("aria-describedby", ayuda.id);
      t.append(etiqueta, area, ayuda);
      const fila = filas.find((x) => x.campo === "mensaje");
      if (fila.estado === "conflicto") t.append(pintarDecision(fila, "Conservar el mensaje que ya tiene la ficha", "Sustituirlo por el texto reconocido"));
      else t.append(nodo("p", "campo-ayuda leer-captura-estado-campo", fila.estado === "llenar" ? "La ficha no tiene mensaje: se pondrá este texto." : fila.estado === "igual" ? "Coincide con el mensaje de la ficha." : "Sin texto: el mensaje de la ficha no cambia."));
      sec.append(t);
      return sec;
    }
    function pintarCampo(x) {
      const li = nodo("li", `leer-captura-campo es-${x.estado}${x.dudoso && x.estado !== "sin-dato" ? " es-dudoso" : ""}`);
      li.id = `leer-captura-campo-${x.campo}`;
      li.dataset.campo = x.campo;
      const ver = (v) => (vacio(v) ? "—" : x.texto ? x.texto(v) || v : v);
      const cab = nodo("div", "leer-captura-campo-cab");
      cab.append(nodo("span", "leer-captura-campo-nombre", NOMBRES[x.campo]));
      if (x.dudoso && x.estado !== "sin-dato") cab.append(nodo("span", "importador-chip es-revisar", "Revisar"));
      li.append(cab);
      const valores = nodo("dl", "leer-captura-valores");
      valores.append(nodo("dt", "", "Leído"), nodo("dd", "leer-captura-leido", ver(x.leido)));
      if (x.condicion && !vacio(x.leido)) valores.append(nodo("dt", "", "Condición"), nodo("dd", "leer-captura-condicion", `«${x.condicion}» (precio condicionado)`));
      valores.append(nodo("dt", "", "En la ficha"), nodo("dd", "leer-captura-actual", ver(x.actual)));
      li.append(valores);
      if (x.campo === "proveedor" && x.condicion && x.estado !== "sin-dato" && x.estado !== "igual") {
        // Precio condicionado: no se toma solo como el del proveedor (etapas 21 y 24). Elegirlo es una decisión expresa.
        if (x.estado === "llenar") {
          const l = nodo("label", "casilla leer-captura-condicionado");
          const caja = nodo("input");
          caja.type = "checkbox";
          caja.id = "leer-captura-usar-condicionado";
          caja.checked = Boolean(s.condicionado);
          caja.dataset.captura = "condicionado";
          l.append(caja, nodo("span", "", `Usar ${pesos(Number(x.leido))} («${x.condicion}») como precio del proveedor`));
          li.append(l, nodo("p", "campo-ayuda", "Es un precio con condición: no se toma solo como el del proveedor. Si no lo eliges, el precio queda vacío y «Revisar». El precio de venta no cambia."));
        } else li.append(pintarDecision(x, "Conservar el de la ficha", `Usar ${pesos(Number(x.leido))} («${x.condicion}»)`));
        return li;
      }
      if (x.estado === "conflicto") li.append(pintarDecision(x, "Conservar el de la ficha", "Usar lo leído"));
      else li.append(nodo("p", "campo-ayuda leer-captura-estado-campo", x.estado === "llenar" ? "Se completará." : x.estado === "igual" ? "Coincide." : vacio(x.actual) ? (x.marcar ? "No se leyó: queda vacío y marcado «Revisar»." : "No se leyó: queda vacío.") : "No se leyó: se conserva el de la ficha."));
      return li;
    }
    function pintarDecision(x, conservar, usar) {
      const grupo = nodo("fieldset", "leer-captura-decision");
      grupo.append(nodo("legend", "solo-lectores", `${NOMBRES[x.campo]}: qué hacer`));
      const elegido = s.decisiones[x.campo] || "conservar";
      for (const [valor, texto] of [["conservar", conservar], ["usar", usar]]) {
        const l = nodo("label", "casilla");
        const radio = nodo("input");
        radio.type = "radio";
        radio.name = `leer-captura-${x.campo}`;
        radio.id = `leer-captura-${x.campo}-${valor}`;
        radio.value = valor;
        radio.checked = elegido === valor;
        radio.dataset.capturaDecision = x.campo;
        l.append(radio, nodo("span", "", texto));
        grupo.append(l);
      }
      return grupo;
    }

    function pintarPie() {
      const pie = $("#leer-captura-pie");
      if (!pie || !s) return;
      const botones = [];
      if (s.fase === "leyendo") botones.push(boton("Detener", "detener", "boton boton-secundario boton-compacto"));
      if (s.fase === "revisar") {
        const ref = vigente();
        if (s.archivo && !s.lectura?.guardada) botones.push(boton("Elegir otra captura", "otra", "boton boton-texto boton-compacto"));
        if (s.lectura?.guardada) botones.push(boton("Volver a leer el texto", "releer", "boton boton-texto boton-compacto"));
        const usar = boton("Usar en esta ficha", "usar", "boton boton-principal boton-compacto");
        usar.id = "leer-captura-usar";
        /* Etapa 26 (corrección): si «Usar en esta ficha» no puede aplicar nada, el botón NO se ofrece como disponible y el
           motivo va junto a él (también en el celular, en el pie fijo), con cómo resolverlo. Un recorte que no vale se
           corrige ajustando los bordes o con la alternativa expresa «No añadir la foto». */
        const sinHueco = ref.c ? ref.c.fotos.length >= ctx.limitesFotos().fotosPorColor && !fotoReemplazable(ref.c) : false;
        const recorte = ref.f && s.archivo && !s.sinFoto && !sinHueco ? validarRecorte().causa || "" : "";
        const motivo = !ref.f ? `${ref.motivo} No se puede aplicar.` : ctx.guardandoLote() ? "Se está guardando el lote: «Usar en esta ficha» se activa al terminar."
          : s.aplicada ? "Ya se usó." : recorte ? `${recorte} Ajusta los bordes o elige «No añadir la foto» para usar solo los datos.` : "";
        if (motivo) {
          usar.disabled = true;
          const aviso = nodo("p", "leer-captura-pie-motivo", motivo);
          aviso.id = "leer-captura-pie-motivo";
          aviso.setAttribute("role", "status");
          usar.setAttribute("aria-describedby", aviso.id);
          const acciones = nodo("div", "leer-captura-pie-arreglos");
          if (recorte) acciones.append(boton("Ajustar el recorte", "ir-recorte", "boton boton-secundario boton-mini"), boton("No añadir la foto", "sin-foto", "boton boton-secundario boton-mini"));
          pie.replaceChildren(aviso, ...(acciones.childElementCount ? [acciones] : []));
        } else pie.replaceChildren();
        botones.push(usar);
      }
      botones.unshift(boton(s.fase === "revisar" ? "Cancelar" : "Cerrar", "cancelar", "boton boton-secundario boton-compacto"));
      if (s.fase !== "revisar") pie.replaceChildren();
      pie.append(...botones);
    }

    // ---------------------------------------------------------- usar en esta ficha
    async function usar() {
      if (!s || s.fase !== "revisar" || s.aplicada) return;
      const estado = $("#leer-captura-estado");
      const ref = vigente();
      if (!ref.f) { s.aviso = `${ref.motivo} No se aplicó nada.`; pintar(); return; }
      if (ctx.guardandoLote()) { s.aviso = "Se está guardando el lote: espera a que termine. No se aplicó nada."; pintar(); return; }
      const { f, c } = ref;
      const { filas } = comparar(f, c);
      // La ficha cambió desde que se mostró la revisión: se vuelve a enseñar, sin aplicar.
      const ahora = filas.map((x) => [x.campo, x.actual]);
      if (JSON.stringify(ahora) !== JSON.stringify(s.visto)) {
        s.aviso = "La ficha cambió mientras revisabas: revisa de nuevo las diferencias. No se aplicó nada.";
        pintar();
        return;
      }
      const v = validarRecorte();
      const sinHueco = c.fotos.length >= ctx.limitesFotos().fotosPorColor && !fotoReemplazable(c);
      const conFoto = !s.sinFoto && !sinHueco;
      if (conFoto && v.bloqueo) {
        s.aviso = `${v.bloqueo} O marca «No añadir la foto».`;
        pintar();
        $("#leer-captura-recorte-nota")?.scrollIntoView({ block: "center" });
        return;
      }
      s.aplicada = true; // un segundo clic ya no hace nada
      pintarPie();
      if (estado) estado.textContent = "Preparando…";
      const turno = s.turno;
      let archivo = null;
      if (conFoto) {
        const base = String(s.archivo.nombre || "captura").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 60) || "captura";
        archivo = await recortar(s.mapa, s.recorte, `${base}-recorte.png`);
        if (!s || s.turno !== turno) return;
        if (!archivo) { s.aplicada = false; s.aviso = "Este navegador no pudo preparar el recorte. Prueba de nuevo o marca «No añadir la foto»."; pintar(); return; }
      }
      // Volver a comprobar después de preparar el recorte (pudo empezar un guardado, cambiar el contexto o la ficha).
      const otra = vigente();
      if (!otra.f || otra.f !== f || otra.c !== c || ctx.guardandoLote()) { s.aplicada = false; s.aviso = `${otra.motivo || "Se está guardando el lote."} No se aplicó nada.`; pintar(); return; }
      if (JSON.stringify(comparar(f, c).filas.map((x) => [x.campo, x.actual])) !== JSON.stringify(s.visto)) {
        s.aplicada = false;
        s.aviso = "La ficha cambió mientras revisabas: revisa de nuevo las diferencias. No se aplicó nada.";
        pintar();
        return;
      }
      const decisiones = {};
      for (const x of filas) {
        if (x.estado === "conflicto") decisiones[x.campo] = s.decisiones[x.campo] === "usar" ? "usar" : "conservar";
        else decisiones[x.campo] = x.estado === "llenar" ? "llenar" : "nada";
      }
      const proveedor = filas.find((x) => x.campo === "proveedor");
      if (proveedor.condicion && proveedor.estado === "llenar") decisiones.proveedor = s.condicionado ? "usar" : "condicionado";
      const plan = {
        texto: s.texto.trim().slice(0, LIMITES.textoMax),
        decisiones,
        filas: Object.fromEntries(filas.map((x) => [x.campo, { leido: x.leido, dudoso: x.dudoso && x.estado !== "sin-dato", condicion: x.condicion || "" }])),
        foto: archivo,
        captura: {
          blob: s.archivo.blob, nombre: s.archivo.nombre, tipo: s.archivo.tipo, ancho: s.archivo.ancho, alto: s.archivo.alto, huella: s.archivo.huella || "",
          recorte: { ...s.recorte }, propuesta: { x: s.propuesta.x, y: s.propuesta.y, ancho: s.propuesta.ancho, alto: s.propuesta.alto },
          segura: Boolean(s.propuesta.segura), motivos: [...(s.propuesta.motivos || [])], texto: s.texto.trim().slice(0, LIMITES.textoMax),
          referencia: s.lectura?.referencia?.texto || "", referenciaSegura: Boolean(s.lectura?.referencia?.coinciden), sinFoto: !conFoto
        }
      };
      const r = ctx.aplicar(f, c, plan);
      if (!r?.ok) { s.aplicada = false; s.aviso = `${r?.mensaje || "No se pudo aplicar."} No se aplicó nada.`; pintar(); return; }
      cerrar({ silencio: true });
      ctx.alAplicar(f, c, r);
    }

    // ¿Hay una foto de ESTA misma captura que se sustituiría (no ocupa un hueco nuevo)?
    const fotoReemplazable = (c) => Boolean(s?.archivo && c.captura?.fotoRef && (c.captura.blob === s.archivo.blob || (s.archivo.huella && c.captura.huella === s.archivo.huella))
      && c.fotos.some((x) => x.ref === c.captura.fotoRef && !["subida", "subiendo"].includes(x.estado)));

    // ---------------------------------------------------------- eventos
    function alClic(e) {
      if (e.target === dialogo) return; // clic en el fondo: no cierra (hay trabajo en la ventana)
      const b = e.target.closest("[data-captura]");
      if (!b || b.disabled || !s) return;
      const accion = b.dataset.captura;
      if (accion === "cancelar") cerrar();
      else if (accion === "detener") detener();
      else if (accion === "usar") usar();
      else if (accion === "otra") { detenerMotor(); turnos += 1; s.turno = turnos; s.fase = "elegir"; s.error = ""; s.aviso = ""; pintar(); $("#leer-captura-archivo")?.focus(); }
      else if (accion === "releer") { s.lectura.guardada = false; leer(); }
      else if (accion === "restablecer") { s.recorte = { x: s.propuesta.x, y: s.propuesta.y, ancho: s.propuesta.ancho, alto: s.propuesta.alto }; refrescarRecorte(); }
      else if (accion === "ir-recorte") {
        // Lleva al recorte con los controles de cada borde abiertos (lo escrito y lo elegido se conservan).
        s.finoAbierto = true;
        const fino = $("#leer-captura-fino");
        if (fino) fino.open = true;
        $("#leer-captura-recorte")?.scrollIntoView({ block: "center" });
        $("#leer-captura-borde-abajo")?.focus({ preventScroll: true });
      } else if (accion === "sin-foto") {
        s.sinFoto = true;
        const caja = $("#leer-captura-sinfoto");
        if (caja) caja.checked = true;
        pintarPie();
        $("#leer-captura-usar")?.focus();
      }
    }
    function alEscribir(e) {
      const n = e.target;
      if (!s) return;
      if (n.dataset.captura === "texto") {
        s.texto = n.value;
        clearTimeout(s.temporizador);
        // Los datos se vuelven a leer del texto corregido (sin rehacer la ventana mientras se escribe).
        s.temporizador = setTimeout(() => { if (s && s.fase === "revisar") { const ref = vigente(); if (ref.f) { const nueva = pintarDatos(ref.f, ref.c); $(".leer-captura-datos")?.replaceWith(nueva); const area = $("#leer-captura-texto"); if (area && document.activeElement !== area) area.focus({ preventScroll: true }); pintarPie(); } } }, 350);
        return;
      }
      if (n.dataset.capturaBorde) { fijarBorde(n.dataset.capturaBorde, n.value); refrescarRecorte(); }
    }
    function alCambiar(e) {
      const n = e.target;
      if (!s) return;
      if (n.dataset.captura === "archivo") { const a = n.files?.[0]; n.value = ""; if (a) elegirArchivo(a); return; }
      if (n.dataset.captura === "sinfoto") { s.sinFoto = n.checked; pintarPie(); return; }
      if (n.dataset.captura === "condicionado") { s.condicionado = n.checked; return; }
      if (n.dataset.capturaDecision && n.checked) s.decisiones[n.dataset.capturaDecision] = n.value;
    }
    function alTecla(e) {
      // Flechas sobre el rectángulo enfocado: mueven el recorte (Mayús: de 10 en 10).
      if (!s || s.fase !== "revisar" || !e.target.classList?.contains("leer-captura-recorte")) return;
      const paso = e.shiftKey ? 10 : 1;
      const d = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
      if (!d) return;
      e.preventDefault();
      moverRecorte(...d);
      refrescarRecorte();
    }
    // Arrastre de los tiradores y del rectángulo (ratón, dedo o lápiz). Un solo puntero a la vez.
    let gesto = null;
    document.addEventListener("pointerdown", (e) => {
      if (!s || s.fase !== "revisar" || gesto || !dialogo?.contains(e.target)) return;
      const t = e.target.closest("[data-captura-marco]");
      if (!t) return;
      const caja = $(".leer-captura-recorte").getBoundingClientRect();
      gesto = { id: e.pointerId, tipo: t.dataset.capturaMarco, x: e.clientX, y: e.clientY, inicio: { ...s.recorte }, escala: s.archivo.ancho / caja.width, elemento: t };
      t.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    document.addEventListener("pointermove", (e) => {
      if (!gesto || e.pointerId !== gesto.id || !s) return;
      const dx = (e.clientX - gesto.x) * gesto.escala;
      const dy = (e.clientY - gesto.y) * gesto.escala;
      const r0 = gesto.inicio;
      s.recorte = { ...r0 };
      if (gesto.tipo === "mover") moverRecorte(dx, dy);
      else {
        if (gesto.tipo.includes("arriba")) fijarBorde("arriba", r0.y + dy);
        if (gesto.tipo.includes("abajo")) fijarBorde("abajo", r0.y + r0.alto + dy);
        if (gesto.tipo.includes("izquierda")) fijarBorde("izquierda", r0.x + dx);
        if (gesto.tipo.includes("derecha")) fijarBorde("derecha", r0.x + r0.ancho + dx);
      }
      refrescarRecorte();
    });
    const soltar = (e) => { if (gesto && e.pointerId === gesto.id) gesto = null; };
    document.addEventListener("pointerup", soltar);
    document.addEventListener("pointercancel", soltar);

    // El importador avisa cuando empieza o termina un guardado: «Usar en esta ficha» se bloquea o se libera.
    const refrescar = () => { if (s && dialogo?.open) pintarPie(); };
    return { abrir, cerrar, abierta, refrescar, detener: () => detener() };
  }

  window.GamaTallaLeerCaptura = Object.freeze({ LIMITES, RUTAS, MOTOR, ajustes, crear, detectarFoto, detectarEtiquetas, regionesEmoji, leerMensaje, abrirMapa, rectanguloEn, proponerSinMarco, limpiarLinea, lineasDe, buscarReferencia, referenciaEn });
})();
