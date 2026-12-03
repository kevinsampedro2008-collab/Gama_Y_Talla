(() => {
  "use strict";
  const tokenValido = /^[0-9a-f]{32}$/;
  const generos = Object.freeze({ dama: "Dama", hombre: "Hombre", unisex: "Unisex" });
  const genero = (valor) => Object.hasOwn(generos, valor) ? generos[valor] : "Por confirmar";

  function configuracion(url, clave) {
    const u = new URL(url);
    const local = u.protocol === "http:" && u.hostname === "127.0.0.1";
    if ((!local && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(u.origin)) || u.href !== u.origin + "/" ||
        !clave || /^sb_secret_/i.test(clave)) throw new Error("Resumen de pedido no disponible.");
    if (!clave.startsWith("sb_publishable_")) {
      try {
        const [, cuerpo, firma] = clave.split(".");
        if (!firma || JSON.parse(atob(cuerpo.replace(/-/g,"+").replace(/_/g,"/"))).role !== "anon") throw new Error();
      } catch { throw new Error("Resumen de pedido no disponible."); }
    }
    return { origen: u.origin, clave };
  }

  function direccionFoto(ruta, origenCatalogo, origenSitio = location.origin) {
    if (typeof ruta !== "string" || ruta.includes("..")) return "";
    if (/^assets\/[A-Za-z0-9_./ -]+\.(webp|png|jpe?g)$/.test(ruta)) return new URL("/" + ruta, origenSitio).href;
    if (!origenCatalogo || !ruta.startsWith(origenCatalogo + "/storage/v1/object/public/fotos-catalogo/")) return "";
    const objeto = ruta.slice((origenCatalogo + "/storage/v1/object/public/fotos-catalogo/").length);
    return /^productos\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9]{13}-[0-9a-z]{10}\.webp$/.test(objeto) ? ruta : "";
  }

  async function rpc(conf, nombre, cuerpo) {
    const headers = { apikey: conf.clave, "Content-Type": "application/json" };
    if (!conf.clave.startsWith("sb_publishable_")) headers.Authorization = "Bearer " + conf.clave;
    const r = await fetch(conf.origen + "/rest/v1/rpc/" + nombre, {
      method: "POST", headers, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(9500),
      cache: "no-store", redirect: "error", referrerPolicy: "no-referrer"
    });
    if (!r.ok) throw new Error("El resumen no está disponible.");
    return r.json();
  }
  const leer = (conf, token) => tokenValido.test(token) ? rpc(conf, "fn_leer_resumen_pedido", { p_token: token }) : Promise.resolve(null);

  // Cache por selección, no por dirección. Reintentar conserva la operación si se perdió la respuesta.
  function crearPreparador({ url, clave }) {
    let conf;
    try { conf = configuracion(url, clave); } catch { /* El envío de texto sigue disponible. */ }
    const intentos = new Map();
    function claveDe(lineas) { return JSON.stringify(lineas); }
    function estado(lineas) { return intentos.get(claveDe(lineas)); }
    function preparar(lineas) {
      const firma = claveDe(lineas);
      let intento = intentos.get(firma);
      if (intento?.estado === "preparando" || intento?.estado === "lista") return intento.promesa;
      if (!intento) {
        if (intentos.size >= 12) {
          const antigua = [...intentos].find(([, i]) => i.estado !== "preparando");
          if (antigua) intentos.delete(antigua[0]);
        }
        intento = {};
        intentos.set(firma, intento);
      }
      intento.estado = "preparando";
      intento.promesa = Promise.resolve().then(async () => {
        if (!conf || !lineas.length || lineas.length > 50) throw new Error();
        intento.operacion ??= crypto.randomUUID();
        const token = await rpc(conf, "fn_crear_resumen_pedido", { p_operacion: intento.operacion, p_lineas: lineas });
        if (typeof token !== "string" || !tokenValido.test(token)) throw new Error();
        intento.url = new URL("/pedido/#" + token, location.origin).href;
        intento.estado = "lista";
      }).catch(() => { intento.estado = "fallida"; });
      return intento.promesa;
    }
    return { preparar, estado, claveDe, origen: conf?.origen };
  }

  window.GamaTallaResumenPedido = Object.freeze({ configuracion, direccionFoto, leer, generos, genero, crearPreparador });
})();
