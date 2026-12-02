/* Panel privado de Gama & Talla · etapa 16: fotografías.
 *
 * Validación y optimización EN EL NAVEGADOR antes de subir a Supabase Storage, y la subida
 * con progreso. Expone window.GamaTallaFotos.
 *
 *  - El tipo se decide por el CONTENIDO (firma de los primeros bytes), no por la extensión ni
 *    por el tipo que declara el sistema. Después el navegador debe poder decodificarla.
 *  - Se conservan las proporciones: nunca se recorta. Nunca se amplía una foto pequeña.
 *  - Un WebP que ya es adecuado (hasta 1600 px y 300 KB) se sube tal cual, sin recomprimir.
 *  - La salida se comprueba: debe ser WebP de verdad (algunos navegadores, como Safari en
 *    ciertas versiones, devuelven PNG cuando se les pide WebP). En ese caso se carga
 *    el codificador WebAssembly del panel en un trabajador.
 *  - Cada versión de una foto es un archivo nuevo, con nombre único: nada se sobrescribe.
 */
(() => {
  "use strict";

  const LIMITES = Object.freeze({
    bytesEntradaMax: 15 * 1024 * 1024,    // archivo original: hasta 15 MB
    megapixelesMax: 50,                   // más es anómalo (o una «bomba» de descompresión)
    ladoMinimo: 400,                      // lado mayor mínimo; no se amplía nada
    ladoPequeno: 900,                     // por debajo, aviso: se verá poco nítida en pantallas grandes
    ladoMaximo: 1600,                     // lado mayor de la foto publicada
    ladoReducido: 1280,                   // segundo intento si a 1600 px pesa demasiado
    bytesObjetivo: 250 * 1024,            // objetivo orientativo: 150–250 KB
    bytesSinRecomprimir: 300 * 1024,      // un WebP adecuado hasta este peso no se toca
    bytesFinalMax: 600 * 1024,            // por encima se rechaza (el bucket admite 1 MiB)
    fotosPorColor: 12,
    fotosPorOperacion: 12
  });
  const CALIDADES = [0.86, 0.8, 0.74, 0.68];
  const BUCKET = "fotos-catalogo";
  const RUTA_CODIFICADOR = new URL("fotos-webp.worker.mjs", document.currentScript?.src || document.baseURI);
  let cola = Promise.resolve();
  let nativoDevuelvePng = false;
  let trabajador;
  let liberarTrabajador;

  const kb = (bytes) => `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("es-CO")} KB`;
  const mb = (bytes) => `${(bytes / (1024 * 1024)).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`;
  const peso = (bytes) => (bytes >= 1024 * 1024 ? mb(bytes) : kb(bytes));

  class ErrorFoto extends Error {}
  const fallo = (mensaje, reintentable = false) => Object.assign(new ErrorFoto(mensaje), { reintentable });

  // Firma del contenido: «webp», «jpeg», «png» o null.
  async function firma(blob) {
    const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    const ascii = (desde, hasta) => String.fromCharCode(...b.slice(desde, hasta));
    if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
    if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "png";
    return null;
  }

  function codificar(lienzo, calidad) {
    return new Promise((resolver) => {
      const terminar = (blob) => { clearTimeout(plazo); resolver(blob); };
      const plazo = setTimeout(() => terminar(null), 12000);
      try { lienzo.toBlob(terminar, "image/webp", calidad); } catch { terminar(null); }
    });
  }

  async function abrirImagen(archivo) {
    try {
      return await createImageBitmap(archivo, { imageOrientation: "from-image" });
    } catch {
      // Safari con createImageBitmap ausente o con soporte parcial para ciertos JPEG.
      const url = URL.createObjectURL(archivo);
      try {
        const imagen = new Image();
        imagen.src = url;
        await imagen.decode();
        return imagen;
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }

  function liberarWebp() {
    clearTimeout(liberarTrabajador);
    trabajador?.terminate();
    trabajador = null;
  }

  // La cola de preparación garantiza un único trabajo activo, con un tamaño cada vez.
  async function codificarEnTrabajador(lienzo) {
    try {
      const { width: ancho, height: alto } = lienzo;
      const { data } = lienzo.getContext("2d").getImageData(0, 0, ancho, alto);
      clearTimeout(liberarTrabajador);
      const motor = trabajador ||= new Worker(RUTA_CODIFICADOR, { type: "module" });
      const bytes = await new Promise((resolver, rechazar) => {
        const terminar = (error, resultado) => {
          clearTimeout(plazo);
          motor.onmessage = motor.onerror = motor.onmessageerror = null;
          if (error) rechazar(error); else resolver(resultado);
        };
        const error = () => terminar(new Error("Falló el codificador WebP."));
        const plazo = setTimeout(error, 45000);
        motor.onmessage = ({ data: resultado }) => {
          if (resultado instanceof ArrayBuffer) terminar(null, resultado);
          else error();
        };
        motor.onerror = (evento) => { evento.preventDefault(); error(); };
        motor.onmessageerror = error;
        try {
          motor.postMessage({ pixeles: data, ancho, alto, calidades: CALIDADES, objetivo: LIMITES.bytesObjetivo }, [data.buffer]);
        } catch {
          error();
        }
      });
      liberarTrabajador = setTimeout(liberarWebp, 8000);
      const blob = new Blob([bytes], { type: "image/webp" });
      if (await firma(blob) !== "webp") throw new Error("Firma WebP inválida.");
      return blob;
    } catch {
      liberarWebp();
      throw fallo("No pudimos convertir la foto a WebP. Puedes reintentar con la misma foto.", true);
    }
  }

  async function codificarTamano(lienzo) {
    if (nativoDevuelvePng) return codificarEnTrabajador(lienzo);
    let mejor;
    for (const calidad of CALIDADES) {
      const blob = await codificar(lienzo, calidad);
      const tipo = blob && await firma(blob);
      if (tipo !== "webp") {
        if (tipo === "png") nativoDevuelvePng = true;
        return mejor || codificarEnTrabajador(lienzo);
      }
      if (!mejor || blob.size < mejor.size) mejor = blob;
      if (mejor.size <= LIMITES.bytesObjetivo) break;
    }
    return mejor;
  }

  function dibujar(mapa, ancho, alto) {
    const lienzo = document.createElement("canvas");
    lienzo.width = ancho;
    lienzo.height = alto;
    const contexto = lienzo.getContext("2d");
    contexto.imageSmoothingEnabled = true;
    contexto.imageSmoothingQuality = "high";
    contexto.drawImage(mapa, 0, 0, ancho, alto);
    return lienzo;
  }

  /* Valida y optimiza un archivo. Devuelve { blob, ancho, alto, pesoOriginal, pesoFinal,
     recomprimida, tipoOriginal, aviso } o lanza ErrorFoto con un mensaje para la persona. */
  function preparar(archivo, { vigente = () => true } = {}) {
    const proceso = cola.then(() => {
      if (!vigente()) throw fallo("Se canceló la preparación de la foto.");
      return prepararUna(archivo);
    });
    cola = proceso.catch(() => {});
    return proceso;
  }

  async function prepararUna(archivo) {
    if (!(archivo instanceof Blob)) throw fallo("No es un archivo.");
    if (!archivo.size) throw fallo("El archivo está vacío.");
    if (archivo.size > LIMITES.bytesEntradaMax) throw fallo(`Pesa ${peso(archivo.size)}; el máximo es ${mb(LIMITES.bytesEntradaMax)}.`);
    const tipo = await firma(archivo);
    if (!tipo) throw fallo("No es una foto JPEG, PNG o WebP. Lo comprobamos por su contenido, no por el nombre del archivo.");

    let mapa;
    try { mapa = await abrirImagen(archivo); } catch { mapa = null; }
    if (!mapa) throw fallo("No pudimos abrir la imagen: el archivo está dañado o este navegador no puede leerla.");
    try {
      const ancho = mapa.naturalWidth ?? mapa.width;
      const alto = mapa.naturalHeight ?? mapa.height;
      if (!ancho || !alto) throw fallo("La imagen no tiene dimensiones válidas.");
      if (ancho * alto > LIMITES.megapixelesMax * 1e6) throw fallo(`Mide ${ancho}×${alto} px: es demasiado grande para procesarla aquí (máximo ${LIMITES.megapixelesMax} megapíxeles).`);
      const lado = Math.max(ancho, alto);
      if (lado < LIMITES.ladoMinimo) throw fallo(`Mide ${ancho}×${alto} px; el lado mayor debe tener al menos ${LIMITES.ladoMinimo} px. No ampliamos fotos pequeñas.`);
      const aviso = lado < LIMITES.ladoPequeno ? `Es pequeña (${ancho}×${alto} px): se verá con poca nitidez en pantallas grandes.` : "";
      const original = (extra = "") => ({
        blob: archivo, ancho, alto, pesoOriginal: archivo.size, pesoFinal: archivo.size,
        recomprimida: false, tipoOriginal: tipo, aviso: [aviso, extra].filter(Boolean).join(" ")
      });

      // Un WebP ya adecuado se sube tal cual.
      if (tipo === "webp" && archivo.size <= LIMITES.bytesSinRecomprimir && lado <= LIMITES.ladoMaximo) return original();

      const originalUtil = tipo === "webp" && lado <= LIMITES.ladoMaximo && archivo.size <= LIMITES.bytesFinalMax;
      const tamanos = lado > LIMITES.ladoReducido ? [LIMITES.ladoMaximo, LIMITES.ladoReducido] : [LIMITES.ladoMaximo];
      let mejor = null;
      try {
        for (const maximo of tamanos) {
          const escala = Math.min(1, maximo / lado);
          const w = Math.max(1, Math.round(ancho * escala));
          const h = Math.max(1, Math.round(alto * escala));
          const lienzo = dibujar(mapa, w, h);
          try {
            const blob = await codificarTamano(lienzo);
            if (!mejor || blob.size < mejor.blob.size) mejor = { blob, w, h };
          } finally {
            lienzo.width = lienzo.height = 0;
          }
          if (mejor.blob.size <= LIMITES.bytesFinalMax) break;
        }
      } catch (error) {
        if (originalUtil) return original("No pudimos optimizar el WebP; se conserva la foto original.");
        if (error instanceof ErrorFoto) throw error;
        throw fallo("No pudimos preparar la foto. Puedes reintentar con la misma foto.", true);
      }
      // Recomprimir no ayudó: se conserva el WebP original, sin perder calidad.
      if (originalUtil && archivo.size <= mejor.blob.size) return original();
      if (mejor.blob.size > LIMITES.bytesFinalMax) {
        throw fallo(`Aun optimizada pesa ${peso(mejor.blob.size)}; el máximo es ${kb(LIMITES.bytesFinalMax)}. Prueba con otra foto.`);
      }
      try {
        const comprobacion = await abrirImagen(mejor.blob);
        const w = comprobacion.naturalWidth ?? comprobacion.width;
        const h = comprobacion.naturalHeight ?? comprobacion.height;
        comprobacion.close?.();
        if (w !== mejor.w || h !== mejor.h) throw new Error("Dimensiones incorrectas.");
      } catch {
        if (originalUtil) return original("No pudimos comprobar el WebP optimizado; se conserva la foto original.");
        throw fallo("No pudimos comprobar la foto convertida. Puedes reintentar con la misma foto.", true);
      }
      return {
        blob: mejor.blob, ancho: mejor.w, alto: mejor.h, pesoOriginal: archivo.size, pesoFinal: mejor.blob.size,
        recomprimida: true, tipoOriginal: tipo, aviso
      };
    } finally {
      mapa.close?.();
    }
  }

  // Nombre único y versionado: productos/<producto>/<color>/<milisegundos>-<10 aleatorios>.webp
  function nombreObjeto(productoId, varianteId) {
    const letras = "0123456789abcdefghijklmnopqrstuvwxyz";
    const azar = crypto.getRandomValues(new Uint8Array(10));
    const sufijo = Array.from(azar, (n) => letras[n % letras.length]).join("");
    return `productos/${productoId}/${varianteId}/${String(Date.now()).padStart(13, "0")}-${sufijo}.webp`;
  }

  const urlPublica = (base, objeto) => `${base}/storage/v1/object/public/${BUCKET}/${objeto}`;
  const objetoDe = (ruta) => {
    const m = /\/storage\/v1\/object\/public\/fotos-catalogo\/(productos\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9]{13}-[0-9a-z]{10}\.webp)$/.exec(String(ruta || ""));
    return m ? m[1] : null;
  };

  /* Sube un archivo con la sesión del administrador, sin sobrescribir (x-upsert: false).
     Resuelve siempre: { ok: true } o { ok: false, tipo, mensaje }. «red» significa que NO
     sabemos si llegó: quien llama debe comprobarlo antes de dar nada por hecho. */
  function subir({ base, clave, token, objeto, blob, alProgreso = () => {}, tiempoMax = 90000 }) {
    return new Promise((resolver) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${base}/storage/v1/object/${BUCKET}/${objeto}`);
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.setRequestHeader("apikey", clave);
      xhr.setRequestHeader("Content-Type", "image/webp");
      xhr.setRequestHeader("x-upsert", "false");
      xhr.setRequestHeader("cache-control", "max-age=31536000");
      xhr.timeout = tiempoMax;
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) alProgreso(e.loaded / e.total); };
      xhr.onload = () => {
        const estado = xhr.status;
        let cuerpo = {};
        try { cuerpo = JSON.parse(xhr.responseText || "{}"); } catch { cuerpo = {}; }
        const codigo = String(cuerpo.statusCode || estado);
        const texto = `${cuerpo.error || ""} ${cuerpo.message || ""}`;
        if (estado >= 200 && estado < 300) return resolver({ ok: true });
        if (codigo === "409" || /duplicate|already exists/i.test(texto)) return resolver({ ok: false, tipo: "duplicado" });
        if (estado === 401 || /jwt|token/i.test(texto) && codigo !== "403") return resolver({ ok: false, tipo: "sin-sesion", mensaje: "La sesión terminó." });
        if (codigo === "403" || /row-level security|unauthorized/i.test(texto)) return resolver({ ok: false, tipo: "sin-permiso", mensaje: "El servidor no permite esta subida (permiso o nombre de archivo)." });
        if (codigo === "413" || /maximum allowed size|too large/i.test(texto)) return resolver({ ok: false, tipo: "rechazo", mensaje: "El servidor rechazó la foto por su tamaño (máximo 1 MB)." });
        if (codigo === "415" || /mime/i.test(texto)) return resolver({ ok: false, tipo: "rechazo", mensaje: "El servidor solo admite fotos WebP." });
        if (estado >= 500 || estado === 0) return resolver({ ok: false, tipo: "red" });
        return resolver({ ok: false, tipo: "rechazo", mensaje: "El servidor rechazó la foto." });
      };
      xhr.onerror = () => resolver({ ok: false, tipo: "red" });
      xhr.ontimeout = () => resolver({ ok: false, tipo: "red" });
      xhr.onabort = () => resolver({ ok: false, tipo: "red" });
      xhr.send(blob);
    });
  }

  window.GamaTallaFotos = Object.freeze({ LIMITES, BUCKET, preparar, firma, nombreObjeto, urlPublica, objetoDe, subir, peso, ErrorFoto });
})();
