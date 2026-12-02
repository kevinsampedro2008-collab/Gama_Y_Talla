/* Codificador de respaldo. Recibe únicamente los píxeles del lienzo ya orientado y reducido. */
import crearCodificador from "./vendor/jsquash-webp-1.5.0/codec/enc/webp_enc.js";
import { defaultOptions } from "./vendor/jsquash-webp-1.5.0/meta.js";

let inicializacion;

async function cargar() {
  const ruta = new URL("./vendor/jsquash-webp-1.5.0/codec/enc/webp_enc.wasm", import.meta.url);
  const respuesta = await fetch(ruta, { mode: "same-origin" });
  if (!respuesta.ok) throw new Error("No se pudo cargar el codificador WebP.");
  return crearCodificador({ wasmBinary: new Uint8Array(await respuesta.arrayBuffer()), noInitialRun: true });
}

self.onmessage = async ({ data: { pixeles, ancho, alto, calidades, objetivo } }) => {
  try {
    const codificador = await (inicializacion ||= cargar());
    let mejor;
    for (const calidad of calidades) {
      const salida = codificador.encode(pixeles, ancho, alto, {
        ...defaultOptions, quality: Math.round(calidad * 100), low_memory: 1
      });
      if (!salida?.length) throw new Error("El codificador devolvió una foto vacía.");
      if (!mejor || salida.length < mejor.length) mejor = salida.slice();
      if (mejor.length <= objetivo) break;
    }
    self.postMessage(mejor.buffer, [mejor.buffer]);
  } catch {
    self.postMessage(null);
  }
};
