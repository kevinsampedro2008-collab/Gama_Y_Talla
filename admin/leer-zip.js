/* Panel privado de Gama & Talla · etapa 24: leer un ZIP en este navegador, sin dependencias.
 *
 * Solo LEE: índice (directorio central) y entradas de una en una, con Blob.slice. El ZIP nunca se carga
 * entero en memoria y nada de su contenido se ejecuta. La descompresión es la del navegador
 * (DecompressionStream «deflate-raw»: Chrome y Edge 103, Firefox 113 y Safari 16.4 en adelante). Sin ella se
 * explica la alternativa (descomprimir y elegir la carpeta o los archivos).
 *
 * Comprobaciones ANTES de usar nada
 *  - Estructura: fin del directorio, posiciones dentro del archivo, entradas que no se pisan.
 *  - Rutas: se rechazan las absolutas, las que suben de carpeta («..»), con unidad, con «\» o con caracteres de control.
 *  - Métodos: guardado (0) y deflate (8). Cifradas u otros métodos: se dicen y no se abren.
 *  - Tamaños: del archivo, por entrada, total declarado, número de entradas y relación de compresión.
 *  - Al abrir una entrada: la salida no puede pasar de lo declarado y su CRC-32 tiene que coincidir.
 *
 * Expone window.GamaTallaZip.
 */
(() => {
  "use strict";

  const LIMITES = Object.freeze({
    bytesZip: 1024 * 1024 * 1024,          // 1 GB (la exportación real pesa unos 126 MB)
    entradas: 20000,
    directorio: 32 * 1024 * 1024,          // bytes del índice
    descomprimido: 4 * 1024 * 1024 * 1024, // suma declarada de todas las entradas
    ratio: 200,                            // descomprimido / comprimido, por entrada de más de 1 MB
    nombre: 1024                           // bytes del nombre de una entrada
  });

  class ErrorZip extends Error {}
  const fallo = (m) => new ErrorZip(m);
  const cancelado = () => Object.assign(new Error("cancelado"), { name: "AbortError" });

  const TABLA = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  // CRC-32 por partes: crc(bytes, previo).
  function crc32(bytes, previo = 0) {
    let c = (previo ^ 0xffffffff) >>> 0;
    for (let i = 0; i < bytes.length; i += 1) c = (TABLA[(c ^ bytes[i]) & 255] ^ (c >>> 8)) >>> 0;
    return (c ^ 0xffffffff) >>> 0;
  }

  const u64 = (v, p) => {
    const n = v.getBigUint64(p, true);
    if (n > BigInt(Number.MAX_SAFE_INTEGER)) throw fallo("El ZIP declara tamaños imposibles.");
    return Number(n);
  };
  const leer = async (blob, desde, hasta) => new DataView(await blob.slice(desde, hasta).arrayBuffer());

  // Nombre de una entrada: UTF-8 (marcado o válido); si no, la página de códigos occidental.
  function nombreDe(bytes) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
  }
  // Por qué no sirve una ruta ("" = válida).
  function problemaDeRuta(ruta) {
    if (!ruta || ruta.length > LIMITES.nombre) return "ruta vacía o demasiado larga";
    if (/[\u0000-\u001f\u007f]/.test(ruta)) return "ruta con caracteres de control";
    if (ruta.includes("\\")) return "ruta con «\\»";
    if (ruta.startsWith("/") || /^[a-z]:/i.test(ruta)) return "ruta absoluta";
    if (ruta.split("/").some((p) => p === ".." || p === ".")) return "ruta que sale de su carpeta";
    return "";
  }
  const puedeDescomprimir = () => {
    try { return typeof DecompressionStream === "function" && Boolean(new DecompressionStream("deflate-raw")); } catch { return false; }
  };

  /* Índice de un ZIP. Devuelve { entradas: [{ ruta, bytes, comprimido, crc, metodo, desplazamiento, carpeta,
     problema }], total }. problema: "" = se puede leer. Lanza ErrorZip si el archivo no sirve. */
  async function indice(blob, { senal = null, limites = LIMITES } = {}) {
    if (!(blob instanceof Blob)) throw fallo("No es un archivo.");
    if (blob.size > limites.bytesZip) throw fallo(`El ZIP pesa más de ${Math.round(limites.bytesZip / 1048576).toLocaleString("es-CO")} MB. Descomprímelo y elige la carpeta o los archivos.`);
    if (blob.size < 22) throw fallo("No es un ZIP válido (está vacío o incompleto).");
    // Fin del directorio central: en los últimos 64 KB (puede llevar un comentario detrás).
    const colaDesde = Math.max(0, blob.size - 65557);
    const cola = await leer(blob, colaDesde, blob.size);
    if (senal?.aborted) throw cancelado();
    let fin = -1;
    for (let i = cola.byteLength - 22; i >= 0; i -= 1) {
      if (cola.getUint32(i, true) === 0x06054b50 && colaDesde + i + 22 + cola.getUint16(i + 20, true) <= blob.size) { fin = i; break; }
    }
    if (fin < 0) throw fallo("No es un ZIP válido o está incompleto (puede que la descarga no terminara).");
    if (cola.getUint16(fin + 4, true) !== 0 && cola.getUint16(fin + 4, true) !== 0xffff) throw fallo("El ZIP está dividido en varias partes: no se puede leer así.");
    let cuantas = cola.getUint16(fin + 10, true);
    let largo = cola.getUint32(fin + 12, true);
    let inicio = cola.getUint32(fin + 16, true);
    if (cuantas === 0xffff || largo === 0xffffffff || inicio === 0xffffffff) {
      // ZIP64: el localizador va justo delante.
      if (fin < 20 || cola.getUint32(fin - 20, true) !== 0x07064b50) throw fallo("El ZIP está dañado (falta su índice extendido).");
      const donde = u64(cola, fin - 12);
      if (donde + 56 > blob.size) throw fallo("El ZIP está dañado (índice fuera del archivo).");
      const z = await leer(blob, donde, donde + 56);
      if (z.getUint32(0, true) !== 0x06064b50) throw fallo("El ZIP está dañado (índice extendido no válido).");
      cuantas = u64(z, 32);
      largo = u64(z, 40);
      inicio = u64(z, 48);
    }
    if (cuantas > limites.entradas) throw fallo(`El ZIP declara ${cuantas.toLocaleString("es-CO")} archivos; como mucho ${limites.entradas.toLocaleString("es-CO")}.`);
    if (largo > limites.directorio || inicio + largo > blob.size) throw fallo("El ZIP está dañado (su índice no cabe en el archivo).");
    const dir = await leer(blob, inicio, inicio + largo);
    if (senal?.aborted) throw cancelado();
    const entradas = [];
    let p = 0;
    let total = 0;
    for (let i = 0; i < cuantas; i += 1) {
      if (p + 46 > dir.byteLength || dir.getUint32(p, true) !== 0x02014b50) throw fallo("El ZIP está dañado (índice incompleto).");
      const marcas = dir.getUint16(p + 8, true);
      const metodo = dir.getUint16(p + 10, true);
      const crc = dir.getUint32(p + 16, true);
      let comprimido = dir.getUint32(p + 20, true);
      let bytes = dir.getUint32(p + 24, true);
      const nombreLargo = dir.getUint16(p + 28, true);
      const extraLargo = dir.getUint16(p + 30, true);
      const comentario = dir.getUint16(p + 32, true);
      let desplazamiento = dir.getUint32(p + 42, true);
      if (p + 46 + nombreLargo + extraLargo + comentario > dir.byteLength) throw fallo("El ZIP está dañado (índice incompleto).");
      const ruta = nombreDe(new Uint8Array(dir.buffer, dir.byteOffset + p + 46, nombreLargo));
      // Campo extra 0x0001 (ZIP64): solo trae los valores que no cabían.
      if (bytes === 0xffffffff || comprimido === 0xffffffff || desplazamiento === 0xffffffff) {
        let x = p + 46 + nombreLargo;
        const hasta = x + extraLargo;
        while (x + 4 <= hasta) {
          const id = dir.getUint16(x, true);
          const n = dir.getUint16(x + 2, true);
          if (id === 1) {
            let y = x + 4;
            const limite = Math.min(x + 4 + n, hasta);
            if (bytes === 0xffffffff && y + 8 <= limite) { bytes = u64(dir, y); y += 8; }
            if (comprimido === 0xffffffff && y + 8 <= limite) { comprimido = u64(dir, y); y += 8; }
            if (desplazamiento === 0xffffffff && y + 8 <= limite) desplazamiento = u64(dir, y);
          }
          x += 4 + n;
        }
      }
      p += 46 + nombreLargo + extraLargo + comentario;
      const carpeta = ruta.endsWith("/");
      let problema = problemaDeRuta(carpeta ? ruta.slice(0, -1) : ruta);
      if (!problema && marcas & 0x1) problema = "cifrado con contraseña";
      if (!problema && metodo !== 0 && metodo !== 8) problema = `método de compresión no admitido (${metodo})`;
      if (!problema && metodo === 0 && bytes !== comprimido) problema = "tamaños contradictorios";
      if (!problema && desplazamiento + 30 + comprimido > inicio) problema = "posición fuera del archivo";
      if (!problema && bytes > 1048576 && bytes / Math.max(1, comprimido) > limites.ratio) problema = "compresión anómala";
      if (!problema) total += bytes;
      entradas.push({ ruta, bytes, comprimido, crc, metodo, desplazamiento, carpeta, problema });
    }
    if (total > limites.descomprimido) throw fallo("El ZIP ocuparía demasiado al descomprimirlo. Descomprímelo y elige solo los archivos que necesitas.");
    // Dos entradas no pueden compartir los mismos bytes (ZIP fabricado para multiplicar su contenido).
    const enOrden = entradas.filter((e) => !e.carpeta && !e.problema).sort((a, b) => a.desplazamiento - b.desplazamiento);
    for (let i = 1; i < enOrden.length; i += 1) {
      if (enOrden[i].desplazamiento < enOrden[i - 1].desplazamiento + 30 + enOrden[i - 1].comprimido) enOrden[i].problema = "se superpone con otra entrada";
    }
    return { entradas, total };
  }

  // Contenido de una entrada, comprobado (tamaño y CRC). Devuelve un Blob.
  async function abrir(blob, e, { maximo = Infinity, tipo = "", senal = null } = {}) {
    if (e.carpeta || e.problema) throw fallo(e.problema || "Es una carpeta.");
    if (e.bytes > maximo) throw fallo("El archivo es demasiado grande.");
    const cab = await leer(blob, e.desplazamiento, e.desplazamiento + 30);
    if (cab.byteLength < 30 || cab.getUint32(0, true) !== 0x04034b50) throw fallo("La entrada del ZIP está dañada.");
    const desde = e.desplazamiento + 30 + cab.getUint16(26, true) + cab.getUint16(28, true);
    if (desde + e.comprimido > blob.size) throw fallo("La entrada del ZIP está incompleta.");
    const crudo = blob.slice(desde, desde + e.comprimido);
    if (e.metodo === 0) {
      const bytes = new Uint8Array(await crudo.arrayBuffer());
      if (senal?.aborted) throw cancelado();
      if (crc32(bytes) !== e.crc) throw fallo("La entrada del ZIP está dañada (no coincide su comprobación).");
      return new Blob([bytes], { type: tipo });
    }
    if (!puedeDescomprimir()) throw fallo("Este navegador no puede descomprimir ZIP: descomprímelo y elige la carpeta o los archivos.");
    const lector = crudo.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const partes = [];
    let suma = 0;
    let crc = 0;
    try {
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        if (senal?.aborted) throw cancelado();
        suma += value.length;
        // Nunca más de lo declarado: se corta en cuanto lo supera.
        if (suma > e.bytes) throw fallo("La entrada del ZIP es mayor de lo que declara: no se abre.");
        crc = crc32(value, crc);
        partes.push(value);
      }
    } catch (error) {
      try { await lector.cancel(); } catch { /* ya estaba cerrado */ }
      if (error instanceof ErrorZip || error?.name === "AbortError") throw error;
      throw fallo("La entrada del ZIP está dañada.");
    }
    if (suma !== e.bytes || crc !== e.crc) throw fallo("La entrada del ZIP está dañada (no coincide su comprobación).");
    return new Blob(partes, { type: tipo });
  }
  async function esZip(blob) {
    if (!(blob instanceof Blob) || blob.size < 22) return false;
    const v = await leer(blob, 0, 4);
    return [0x04034b50, 0x06054b50].includes(v.getUint32(0, true));
  }

  window.GamaTallaZip = Object.freeze({ LIMITES, ErrorZip, indice, abrir, esZip, crc32, puedeDescomprimir, problemaDeRuta });
})();
