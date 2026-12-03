(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const api = window.GamaTallaResumenPedido;
  let seleccion = [];
  let conf;
  const fotosDescarga = new Map();
  const urls = new Set();
  const campos = (f) => [
    ["Género", api.genero(f.publico)], ["Referencia", f.referencia], ["Talla EU", f.talla], ["Cantidad", f.cantidad],
    ...(f.color ? [["Color", f.color]] : [])
  ];
  function nodo(tag, texto, clase) {
    const n = document.createElement(tag);
    if (texto !== undefined) n.textContent = texto;
    if (clase) n.className = clase;
    return n;
  }
  const fotoDe = (f) => api.direccionFoto(f.foto, conf.origen);
  const avisoFoto = (f) => "Foto no disponible · " + f.referencia;
  function tarjeta(f) {
    const item = nodo("li", undefined, "ficha");
    const foto = nodo("div", undefined, "foto");
    const url = fotoDe(f);
    if (url) {
      const img = nodo("img");
      img.loading = "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      img.alt = f.marca + " " + f.modelo + " · " + f.referencia;
      img.addEventListener("error", () => foto.replaceChildren(nodo("p", avisoFoto(f))), { once: true });
      img.src = url;
      foto.append(img);
    } else foto.append(nodo("p", avisoFoto(f)));
    const datos = nodo("div", undefined, "datos");
    const lista = nodo("dl");
    for (const [llave, valor] of campos(f)) {
      const par = nodo("div");
      par.append(nodo("dt", llave), nodo("dd", valor));
      lista.append(par);
    }
    datos.append(nodo("h2", f.numero + ". " + f.marca + " " + f.modelo), lista);
    item.append(foto, datos);
    return item;
  }

  async function cargar() {
    $("reintentar").hidden = true;
    $("estado").textContent = "Cargando selección…";
    try {
      const config = window.GAMA_TALLA_CONFIG || {};
      conf = api.configuracion(config.supabaseUrl, config.clavePublicable);
      const filas = await api.leer(conf, location.hash.slice(1));
      if (!Array.isArray(filas) || !filas.length || filas.length > 50) {
        $("estado").textContent = "Este enlace venció o no corresponde a un pedido.";
        return;
      }
      seleccion = filas;
      $("fichas").replaceChildren(...seleccion.map(tarjeta));
      $("estado").textContent = `${seleccion.length} ${seleccion.length === 1 ? "referencia" : "líneas del pedido"}`;
      $("acciones").hidden = false;
    } catch {
      $("estado").textContent = "No pudimos cargar las fotos del pedido. Revisa tu conexión e inténtalo de nuevo.";
      $("reintentar").hidden = false;
    }
  }

  function bajarFoto(ruta) {
    if (!ruta) return Promise.resolve(null);
    if (fotosDescarga.has(ruta)) return fotosDescarga.get(ruta);
    const espera = new Promise((resolve) => {
      const img = new Image();
      const terminar = (resultado) => {
        clearTimeout(limite);
        img.onload = img.onerror = null;
        if (!resultado) img.removeAttribute("src");
        resolve(resultado);
      };
      const limite = setTimeout(() => terminar(null), 7500);
      img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
      img.onload = () => terminar(img);
      img.onerror = () => terminar(null);
      img.src = ruta;
    });
    fotosDescarga.set(ruta, espera);
    return espera;
  }

  function textoEnLineas(ctx, texto, ancho) {
    const salida = [];
    let linea = "";
    let separador = "";
    for (const palabra of String(texto).split(/\s+/)) {
      if (linea && ctx.measureText(linea + separador + palabra).width > ancho) {
        salida.push(linea);
        linea = "";
        separador = "";
      }
      for (const letra of palabra) {
        if (linea && ctx.measureText(linea + separador + letra).width > ancho) {
          salida.push(linea);
          linea = "";
          separador = "";
        }
        linea += separador + letra;
        separador = "";
      }
      separador = " ";
    }
    if (linea) salida.push(linea);
    return salida;
  }

  function escribir(ctx, texto, x, y, ancho, salto) {
    for (const linea of textoEnLineas(ctx, texto, ancho)) {
      ctx.fillText(linea, x, y);
      y += salto;
    }
    return y;
  }

  async function lamina(filas, parte, total) {
    const imgs = await Promise.all(filas.map((f) => bajarFoto(fotoDe(f))));
    const lienzo = document.createElement("canvas");
    lienzo.width = 1040;
    const ctx = lienzo.getContext("2d");
    const bloques = filas.map((f) => {
      ctx.font = "bold 33px system-ui";
      const titulo = textoEnLineas(ctx, f.numero + ". " + f.marca + " " + f.modelo, 505).length;
      ctx.font = "24px system-ui";
      const datos = campos(f).reduce((n, [k, v]) => n + textoEnLineas(ctx, k + ": " + v, 505).length, 0);
      return Math.max(290, titulo * 40 + datos * 34 + 64);
    });
    lienzo.height = 136 + bloques.reduce((a, b) => a + b + 18, 0);
    ctx.fillStyle = "#f5f4f0";
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.fillStyle = "#171716";
    ctx.font = "bold 39px system-ui";
    ctx.fillText("Gama & Talla · Fotos del pedido", 35, 59);
    if (total > 1) {
      ctx.font = "24px system-ui";
      ctx.fillText(`Parte ${parte} de ${total}`, 35, 100);
    }

    let y = 130;
    filas.forEach((f, i) => {
      const alto = bloques[i], x = 44, ancho = 414, visor = alto - 32;
      ctx.fillStyle = "#fff";
      ctx.fillRect(23, y, 994, alto);
      ctx.fillStyle = "#eeece6";
      ctx.fillRect(x, y + 16, ancho, visor);
      const img = imgs[i];
      if (img) {
        const escala = Math.min(ancho / img.naturalWidth, visor / img.naturalHeight);
        const w = img.naturalWidth * escala, h = img.naturalHeight * escala;
        ctx.drawImage(img, x + (ancho - w) / 2, y + 16 + (visor - h) / 2, w, h);
      } else {
        ctx.fillStyle = "#514b42";
        ctx.font = "22px system-ui";
        escribir(ctx, avisoFoto(f), x + 22, y + Math.floor(visor / 2), ancho - 44, 27);
      }
      ctx.fillStyle = "#171716";
      ctx.font = "bold 33px system-ui";
      let textoY = escribir(ctx, f.numero + ". " + f.marca + " " + f.modelo, 480, y + 44, 505, 40);
      ctx.font = "24px system-ui";
      for (const [k, v] of campos(f)) textoY = escribir(ctx, k + ": " + v, 480, textoY, 505, 34);
      y += alto + 18;
    });
    return new Promise((resolve, reject) => {
      lienzo.toBlob((blob) => {
        lienzo.width = lienzo.height = 0;
        if (!blob || blob.type !== "image/jpeg") reject(new Error());
        else resolve(blob);
      }, "image/jpeg", .9);
    });
  }

  function liberarDescargas() {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
    $("descargas").replaceChildren();
  }

  async function descargar() {
    $("descargar").disabled = true;
    $("estado-descarga").textContent = "Preparando imágenes…";
    liberarDescargas();
    try {
      const porPagina = 5, total = Math.ceil(seleccion.length / porPagina);
      for (let i = 0; i < total; i += 1) {
        const blob = await lamina(seleccion.slice(i * porPagina, (i + 1) * porPagina), i + 1, total);
        const enlace = nodo("a", total > 1 ? `Descargar parte ${i + 1} de ${total}` : "Descargar JPEG");
        const url = URL.createObjectURL(blob);
        urls.add(url);
        enlace.href = url;
        enlace.download = total > 1 ? `gama-talla-pedido-${i + 1}-de-${total}.jpg` : "gama-talla-pedido.jpg";
        $("descargas").append(enlace);
      }
      $("estado-descarga").textContent = total === 1 ? "Imagen lista para descargar." : `${total} imágenes listas para descargar.`;
      if (total === 1) $("descargas").firstElementChild.click();
    } catch {
      $("estado-descarga").textContent = "No se pudieron preparar todas las imágenes. Puedes descargar las que están listas o reintentar.";
    } finally {
      fotosDescarga.clear();
      $("descargar").disabled = false;
    }
  }

  $("descargar").addEventListener("click", descargar);
  $("reintentar").addEventListener("click", cargar);
  window.addEventListener("pagehide", (e) => { if (!e.persisted) liberarDescargas(); });
  window.addEventListener("hashchange", () => location.reload());
  cargar();
})();
