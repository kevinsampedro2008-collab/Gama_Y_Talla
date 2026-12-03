"use strict";

/* =========================================================
   GAMA & TALLA — catálogo, detalle con variantes de color,
   guía de tallas y carrito.
   Edita los datos comerciales en CONFIG y los productos en
   data/productos.json. Los productos incluidos son ejemplos.
   ========================================================= */
const CONFIG = {
  tienda: "Gama & Talla",
  descripcion: "Tienda de zapatillas en Colombia. Explora el catálogo, consulta tallas y arma tu pedido por WhatsApp.",
  whatsapp: "573124745942", // Sustituir por el número real antes de publicar.
  horario: "",
  mensajeGeneral: "Hola, quiero consultar los modelos y tallas disponibles en Gama & Talla.",
  // Los 28 productos de este JSON son EJEMPLOS: solo se muestran en desarrollo (localhost,
  // file://) o con fuenteLocal: true. Nunca son el respaldo del catálogo real.
  datosUrl: "data/productos.json",
  // Proyecto de Supabase (o la URL completa de su vista catalogo_publico). Vacío = sin
  // configurar. Se declara FUERA del código, en config.js (ver config.ejemplo.js).
  catalogoUrl: "",
  catalogoClave: "",          // clave pública (sb_publishable_ o anon). Nunca la secreta: iría al navegador.
  claveRechazada: "",         // se rellena sola si la clave declarada no es un formato admitido (ver más abajo)
  tipoClave: "",              // «publicable» o «jwt-anon»: decide las cabeceras (ver cabecerasPublicas)
  claveSecreta: false,        // la clave rechazada era secreta (el aviso pide revocarla)
  // Último catálogo REAL bueno, para seguir mostrando la tienda en modo consulta si Supabase no
  // responde. Lleva el proyecto y la versión de formato: una caché de otro proyecto, de otro
  // formato o anterior a la etapa 16 (que podía contener los ejemplos) no se usa.
  claveCache: "gama-talla-catalogo-v2",
  claveCacheAnterior: "gama-talla-catalogo-cache",
  formatoCache: 2,
  // Filas por petición a la vista: menos que el límite de la API, y se piden todas las páginas.
  filasPorPagina: 500,
  paginasMaximas: 40,
  // Tablas de tallas por marca; su origen está documentado en data/guias-tallas-fuentes.md.
  guiasUrl: "data/guias-tallas.json",
  // Catálogo ficticio para probar variantes de color. Solo se carga con «?datos-prueba»
  // y nunca se mezcla con el catálogo real.
  datosPruebaUrl: "data/pruebas/productos-prueba.json",
  imagenRespaldo: "assets/images/branding/placeholder.svg",
  // Carrito V3: producto + variante (color) + talla. El V2 se migra una vez y se conserva.
  claveCarrito: "gama-talla-carrito-v3",
  claveCarritoAnterior: "gama-talla-carrito-v2",
  cantidadMaxima: 10,
  limiteEnlaceWhatsApp: 3000,
  // Fotos de prueba ya recortadas (sin barras de captura). Es provisional:
  // con el catálogo definitivo, cada ruta irá directamente en el JSON.
  carpetaFotosEditadas: "assets/images/productos/editadas/",
  fotosEditadas: [
    "zapatilla_01.webp", "zapatilla_02.webp", "zapatilla_03.webp", "zapatilla_04.webp",
    "zapatilla_08.webp", "zapatilla_11.webp", "zapatilla_14.webp", "zapatilla_24.webp",
    "zapatilla_27.webp", "zapatilla_29.webp", "zapatilla_32.webp", "zapatilla_44.webp",
    "zapatilla_48.webp"
  ]
};

/* La conexión a Supabase se configura FUERA del código, en config.js (no versionado; la
   plantilla es config.ejemplo.js), que index.html carga antes que este archivo:
     window.GAMA_TALLA_CONFIG = { supabaseUrl: "https://<ref>.supabase.co", clavePublicable: "sb_publishable_…" };
   Se aceptan también los nombres anteriores, catalogoUrl y catalogoClave.
   Solo se admite la clave PÚBLICA: la secreta nunca debe llegar al navegador.
   La tienda consulta siempre como visitante: nunca usa la sesión del panel privado.
   Sin configuración: en desarrollo se ven los ejemplos del JSON; en producción, un aviso. */
/* Lista EXPLÍCITA de claves admitidas (etapa 16). Se decide por su forma, sin llamar a nadie:
     · «sb_publishable_…» con caracteres válidos   → «publicable»: viaja solo en apikey.
     · JWT antiguo legible cuyo `role` es «anon»   → «jwt-anon»: apikey y Bearer.
   Todo lo demás se RECHAZA y no se envía en ninguna cabecera:
     · «sb_secret_…» y JWT con role «service_role» → claves secretas (hay que revocarlas);
     · JWT con role «authenticated»                → el token de una sesión de usuario;
     · JWT sin rol o con otro rol, JWT ilegible, cualquier otro texto, o ninguna clave.
   Es una RED DE SEGURIDAD contra un descuido al publicar: la seguridad real la dan el RLS y
   los permisos de Supabase. Devuelve el TIPO, nunca la clave. */
function leerParteJwt(parte) {
  if (!/^[A-Za-z0-9_-]+$/.test(parte)) return null;
  try {
    const base64 = parte.replace(/-/g, "+").replace(/_/g, "/");
    const objeto = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    return objeto && typeof objeto === "object" && !Array.isArray(objeto) ? objeto : null;
  } catch {
    return null;
  }
}

function clasificarClave(clave) {
  const texto = String(clave || "").trim();
  if (!texto) return { rechazo: "sin-clave" };
  if (/^sb_secret_/i.test(texto)) return { rechazo: "sb_secret_", secreta: true };
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(texto)) return { tipo: "publicable" };
  const partes = texto.split(".");
  if (partes.length === 3 && texto.startsWith("eyJ")) {
    const cabecera = leerParteJwt(partes[0]);
    const carga = leerParteJwt(partes[1]);
    if (!cabecera || !carga || typeof cabecera.alg !== "string" || !/^[A-Za-z0-9_-]+$/.test(partes[2])) return { rechazo: "jwt-ilegible" };
    if (carga.role === "anon") return { tipo: "jwt-anon" };
    if (carga.role === "service_role") return { rechazo: "service_role", secreta: true };
    if (carga.role === "authenticated") return { rechazo: "authenticated" };
    return { rechazo: "rol-desconocido" };
  }
  return { rechazo: "formato-no-admitido" };
}

Object.assign(CONFIG, (() => {
  const fuera = globalThis.GAMA_TALLA_CONFIG;
  if (!fuera || typeof fuera !== "object") return {};
  const leer = (...claves) => {
    const clave = claves.find((c) => typeof fuera[c] === "string");
    return clave ? fuera[clave].trim() : undefined;
  };
  const salida = {};
  const url = leer("supabaseUrl", "catalogoUrl");
  const clave = leer("clavePublicable", "catalogoClave");
  if (url !== undefined) salida.catalogoUrl = url;
  if (clave !== undefined) salida.catalogoClave = clave;
  // fuenteLocal fuerza (true) o descarta (false) fiarse del JSON del repositorio.
  // Sin indicarlo, se deduce del entorno: ver esEntornoDePruebas().
  if (typeof fuera.fuenteLocal === "boolean") salida.fuenteLocal = fuera.fuenteLocal;
  // Publicación (config.js generado al compilar): el número comercial viene del entorno y el catálogo
  // de demostración («?datos-prueba») queda desactivado. En desarrollo no se declaran y todo sigue igual.
  const whatsapp = leer("whatsapp");
  if (whatsapp !== undefined && /^\d{10,15}$/.test(whatsapp)) salida.whatsapp = whatsapp;
  if (fuera.produccion === true) salida.produccion = true;
  // Una clave no admitida se descarta aquí mismo: ningún otro punto del código llega a verla.
  if (salida.catalogoUrl || salida.catalogoClave) {
    const { tipo, rechazo, secreta } = clasificarClave(salida.catalogoClave);
    if (rechazo) {
      salida.catalogoClave = "";
      salida.claveRechazada = rechazo;
      salida.claveSecreta = Boolean(secreta);
    } else {
      salida.tipoClave = tipo;
    }
  }
  return salida;
})());

const NUMERO_PROVISIONAL = "573000000000";
const TODOS = "Todos";
const $ = (selector, raiz = document) => raiz.querySelector(selector);
const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];
const formatoNumero = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const formatoMoneda = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const normalizarTexto = (valor) => String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/* ---------- Público y muestras de color (etapas 16.3 y 17) ----------
   «publico» clasifica el producto para la tienda (hombre → «Caballero», dama → «Dama», unisex →
   «Unisex»); vacío = heredado sin clasificar: no lleva etiqueta y solo aparece en «Todos». Es
   independiente de «segmento», que elige la tabla de la guía de tallas. La muestra de un color es
   un hexadecimal validado; sin ella, un nombre INEQUÍVOCO se resuelve con esta paleta y uno
   compuesto o desconocido usa un círculo neutro identificable, siempre con el nombre real del color. */
const PUBLICOS = Object.freeze({ hombre: "Caballero", dama: "Dama", unisex: "Unisex" });
const etiquetaPublico = (publico, etiquetas = PUBLICOS) => (Object.hasOwn(etiquetas, publico) ? etiquetas[publico] : "");
// 17: en los filtros, Marca, Categoría y Público se leen con la primera letra en mayúscula y el resto
// en minúscula («ADIDAS» → «Adidas», «BOTAS CASUALES» → «Botas casuales»). Solo cambia el texto
// visible: los valores guardados, las claves de selección y los recuentos siguen siendo los mismos.
function textoFiltro(valor) {
  const [primera = "", ...resto] = [...String(valor ?? "").toLocaleLowerCase("es-CO")];
  return primera.toLocaleUpperCase("es-CO") + resto.join("");
}
// 17.4: la marca se muestra con la misma regla («ADIDAS» → «Adidas», «NEW BALANCE» → «New balance»,
// «ÉCLAT» → «Éclat»). Es solo presentación: el dato, los filtros y la búsqueda no cambian.
const textoMarca = (marca) => textoFiltro(marca);
const MUESTRA_VALIDA = /^#[0-9a-f]{6}$/i;
const PALETA_COLORES = new Map(Object.entries({
  negro: "#141414", blanco: "#ffffff", gris: "#8c8c88", "gris claro": "#c9c9c4", "gris oscuro": "#4a4a47",
  rojo: "#c62828", azul: "#1f4fd1", "azul marino": "#1b2a4a", "azul claro": "#8ecae6", celeste: "#8ecae6",
  verde: "#2e7d32", "verde oliva": "#6b7136", amarillo: "#f2c94c", naranja: "#ef7d22", rosa: "#f4a7b9",
  fucsia: "#d81b78", morado: "#6a3fa0", lila: "#b39ddb", violeta: "#7e57c2", beige: "#e8dcc8", beis: "#e8dcc8",
  crema: "#f3ead6", hueso: "#efe8da", cafe: "#6d4c41", marron: "#6d4c41", camel: "#c19a6b", vino: "#6d1a2a",
  burdeos: "#6d1a2a", dorado: "#c9a227", plateado: "#c0c0c0", turquesa: "#1fb5ad"
}));
function luminanciaDe(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// { css: "#rrggbb" validado o "" (círculo neutro), clara: necesita borde para verse sobre el papel }
function muestraDeColor(variante) {
  const propia = MUESTRA_VALIDA.test(variante?.muestra || "") ? variante.muestra.toLowerCase() : "";
  const css = propia || PALETA_COLORES.get(normalizarTexto(variante?.color).replace(/\s+/g, " ")) || "";
  return { css: MUESTRA_VALIDA.test(css) ? css : "", clara: Boolean(css) && luminanciaDe(css) > 0.6 };
}
/* Etapa 18: un color configurado como «foto» se elige con la miniatura de su foto principal (la
   primera de su galería). Solo cuenta una foto PROPIA del color: sin fotos, la variante no trae
   miniatura y se usa su círculo. La imagen es decorativa: el nombre lo lleva el botón. */
function crearMiniaturaColor(variante, clase = "muestra-foto") {
  const marco = crearElemento("span", clase);
  marco.setAttribute("aria-hidden", "true");
  const img = document.createElement("img");
  img.src = variante.miniatura;
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  img.draggable = false;
  marco.append(img);
  return marco;
}
const muestraOMiniatura = (variante, clase) => (variante.miniatura
  ? crearMiniaturaColor(variante, clase ? `muestra-foto ${clase}` : "muestra-foto")
  : crearMuestra(variante, clase ? `muestra-circulo ${clase}` : "muestra-circulo"));
function crearMuestra(variante, clase = "muestra-circulo") {
  const { css, clara } = muestraDeColor(variante);
  const circulo = crearElemento("span", `${clase}${css ? "" : " muestra-neutra"}${clara ? " muestra-clara" : ""}`);
  // Solo un hexadecimal validado llega a CSS, y como propiedad personalizada (nunca como texto de estilo).
  if (css) circulo.style.setProperty("--muestra", css);
  circulo.setAttribute("aria-hidden", "true");
  return circulo;
}
const limpiarTexto = (valor, respaldo = "") => {
  const texto = typeof valor === "string" || typeof valor === "number" ? String(valor).trim() : "";
  return texto || respaldo;
};
const pesos = (valor) => formatoMoneda.format(Number(valor) || 0).replace(/\u00a0/g, " ");
const precioMensaje = (valor) => Number(valor) > 0 ? `$${formatoNumero.format(Number(valor))}` : "Por confirmar";
const formatearPrecio = (valor) => Number(valor) > 0 ? pesos(valor) : "Precio por confirmar";
const animacionReducida = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const grilla = () => $("#grilla-productos");
// En producción (config.js generado con produccion: true) «?datos-prueba» no activa los ejemplos.
const MODO_PRUEBA = !CONFIG.produccion && new URLSearchParams(window.location.search).has("datos-prueba");
// El modo de prueba usa su propio carrito: nunca toca el carrito real ni migra el V2.
if (MODO_PRUEBA) {
  CONFIG.claveCarrito += "-prueba";
  CONFIG.claveCarritoAnterior = "";
}
const productoPorClave = (clave) => estado.productos.find((producto) => producto.clave === clave);
const claveLinea = (producto, variante, talla) => `${producto}|${variante}|${talla}`;
const fotosEditadas = new Set(CONFIG.fotosEditadas);
const MAX_TALLAS_TARJETA = 5;

function rutaImagen(ruta) {
  const archivo = String(ruta).split("/").pop();
  return fotosEditadas.has(archivo) ? `${CONFIG.carpetaFotosEditadas}${archivo}` : ruta;
}

function unirConY(lista) {
  return lista.length > 1 ? `${lista.slice(0, -1).join(", ")} y ${lista[lista.length - 1]}` : (lista[0] || "");
}

function crearElemento(etiqueta, clase = "", texto = null) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== null) nodo.textContent = texto;
  return nodo;
}

function crearIcono(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icono");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${id}`);
  svg.append(use);
  return svg;
}

function crearBoton(clase, contenido, datos = {}) {
  const boton = crearElemento("button", clase);
  boton.type = "button";
  (Array.isArray(contenido) ? contenido : [contenido]).forEach((parte) => {
    boton.append(typeof parte === "string" ? document.createTextNode(parte) : parte);
  });
  Object.assign(boton.dataset, datos);
  return boton;
}

function abrirWhatsApp(mensaje) {
  const numero = String(CONFIG.whatsapp).replace(/\D/g, "");
  if (!numero || numero === NUMERO_PROVISIONAL) {
    mostrarAvisoFlotante("El número de WhatsApp todavía es provisional. Actualízalo en CONFIG antes de publicar.", false);
    return false;
  }
  window.open(enlaceWhatsApp(mensaje), "_blank", "noopener,noreferrer");
  return true;
}

// Va directo a api.whatsapp.com: la redirección de wa.me convierte los emojis en «�».
const enlaceWhatsApp = (mensaje) => `https://api.whatsapp.com/send?phone=${String(CONFIG.whatsapp).replace(/\D/g, "")}&text=${encodeURIComponent(mensaje)}`;

/* ---------- Mensaje de pedido por WhatsApp ----------
   Un solo formato para los dos flujos: «Pedir este par» pasa una línea y «Enviar pedido» todas
   las del carrito. Los importes salen de resumenCarrito, igual que en el carrito y la confirmación.
   Los asteriscos del encabezado son la negrita de WhatsApp; los de cada campo («* Marca: …») son
   parte literal del formato pedido: WhatsApp los muestra como viñetas. */
const ENCABEZADO_PEDIDO = `*${CONFIG.tienda.toUpperCase()} — NUEVO PEDIDO*`;
const SEPARADOR_PEDIDO = "─".repeat(16);
const textoUnidades = (cantidad) => `${cantidad} ${cantidad === 1 ? "artículo" : "artículos"}`;

function totalPedido(resumen) {
  return resumen.todosPorConfirmar ? "Por confirmar" : precioMensaje(resumen.subtotal);
}

// El total y el envío van juntos, sin línea vacía entre ellos.
const cierreTotales = (resumen) => [SEPARADOR_PEDIDO, `💰TOTAL: ${totalPedido(resumen)}`, "🚚 Envío: Por confirmar."];

/* Autorización de datos (etapa 17.6). Sin ella no se guarda una dirección ni se abre WhatsApp con los datos
   de envío, tampoco al usar una dirección que ya estaba guardada. Las casillas nacen DESMARCADAS en cada
   visita; marcarla al guardar una dirección vale para el resto de la visita. El mensaje de WhatsApp no
   lleva línea de autorización y no se guarda nada en servidores. */
const POLITICA_PRIVACIDAD = Object.freeze({ version: "v1", ruta: "privacidad/" });
let autorizacionVisita = false;

// Datos de envío ya validados (etapa 16.1). La nota solo aparece si se escribió.
function bloqueDatosEnvio(envio) {
  if (!envio) return [];
  return [
    SEPARADOR_PEDIDO, "*Mis datos:*",
    `Nombre: ${envio.nombre}`, `Teléfono: ${envio.telefono}`, `Ciudad: ${envio.ciudad}`, `Dirección: ${envio.direccion}`,
    ...(envio.nota ? [`Nota: ${envio.nota}`] : [])
  ];
}

/* Un pedido siempre lleva datos de envío válidos: quien lo arma (carrito o ficha) los comprueba
   antes, y aquí se exige otra vez. Los importes salen del estado ACTUAL de las líneas. */
function crearMensajePedido(lineas, envio, resumenVisual = "") {
  const resumen = resumenCarrito(lineas);
  const partes = [ENCABEZADO_PEDIDO, SEPARADOR_PEDIDO, ""];
  if (lineas.some((linea) => linea.producto.prueba)) partes.push("Nota: pedido de prueba con productos ficticios.", "");
  lineas.forEach(({ producto, variante, talla, cantidad }, indice) => {
    const campos = [
      ["Marca", producto.marca],
      ["Color", variante.color],
      ["Variante", variante.distinguir ? `Variante ${variante.numero}` : ""],
      ["Referencia", variante.referencia],
      ["Talla EU", talla],
      ["Género", etiquetaPublico(producto.publico, window.GamaTallaResumenPedido.generos) || "Por confirmar"],
      ["Cantidad", cantidad],
      ["Precio unit.", precioMensaje(variante.precio)],
      ["Subtotal", variante.precio > 0 ? precioMensaje(variante.precio * cantidad) : "Por confirmar"],
    ];
    // Campos consecutivos; una sola línea vacía separa un producto del siguiente.
    partes.push(`${indice + 1}. ${producto.nombre.toLocaleUpperCase("es-CO")}`, ...campos.filter(([, valor]) => limpiarTexto(valor)).map(([rotulo, valor]) => `* ${rotulo}: ${valor}`), "");
  });
  partes.push(...bloqueDatosEnvio(envio), ...cierreTotales(resumen));
  if (resumen.hayPorConfirmar && !resumen.todosPorConfirmar) partes.push("No incluye los productos con precio por confirmar.");
  partes.push("", "Quedo a la espera de confirmación. ¡Gracias!");
  if (resumenVisual) partes.push("", `📸 Ver fotos de este pedido: ${resumenVisual}`);
  return partes.join("\n");
}

// Cuando el pedido no cabe en el enlace: abre el chat con lo esencial (también los datos de
// envío) y el detalle completo se pega aparte.
function crearMensajeAlternativo(lineas, envio, resumenVisual = "") {
  const resumen = resumenCarrito(lineas);
  const inicio = [ENCABEZADO_PEDIDO, SEPARADOR_PEDIDO, "", textoUnidades(resumen.unidades), ""];
  const fin = ["", "Te envío el detalle completo en el siguiente mensaje."];
  if (resumenVisual) fin.push("", `📸 Ver fotos de este pedido: ${resumenVisual}`);
  const conEnvio = [...inicio, ...bloqueDatosEnvio(envio), ...cierreTotales(resumen), ...fin].join("\n");
  return enlaceWhatsApp(conEnvio).length <= CONFIG.limiteEnlaceWhatsApp
    ? conEnvio : [...inicio, ...cierreTotales(resumen), ...fin].join("\n");
}

const resumenPedidos = window.GamaTallaResumenPedido.crearPreparador({ url: CONFIG.catalogoUrl, clave: CONFIG.catalogoClave });
const avisoPreparacion = "Preparando el enlace a las fotos. Cuando esté listo, pulsa de nuevo el botón de WhatsApp.";
const falloPreparacion = "No pudimos preparar el enlace a las fotos. Pulsa el botón de WhatsApp para reintentar o continúa solo con el texto.";
const ultimoEnvio = { carrito: -Infinity, directo: -Infinity };

function seleccionResumen(lineas) {
  return lineas.map(({ producto, variante, talla, cantidad }) => ({
    producto: producto.id, variante: variante.id, referencia: variante.referencia, talla, cantidad,
    foto: window.GamaTallaResumenPedido.direccionFoto(variante.fotoCatalogo, resumenPedidos.origen) ? variante.fotoCatalogo : null,
    publico: producto.publico, marca: producto.marca, modelo: producto.nombre, color: variante.color
  }));
}

function alcanceResumen(modo) {
  const carrito = modo === "carrito";
  const visible = carrito ? carritoDialogo()?.open : ventanaEnvio()?.open && contextoEnvio === "directo" && !$("#envio-revision").hidden;
  const par = carrito ? null : lineaDirecta();
  const lineas = carrito ? lineasComprables() : par ? [par] : [];
  return visible && lineas.length && datosEnvioValidos() ? seleccionResumen(lineas) : [];
}

function actualizarOpcionTexto(modo) {
  const boton = modo === "carrito" ? $("#carrito-enviar-sin-fotos") : $("#envio-enviar-sin-fotos");
  if (boton) boton.hidden = resumenPedidos.estado(alcanceResumen(modo))?.estado !== "fallida";
}

function prepararResumen(modo, { aviso = false, reintentar = false } = {}) {
  const seleccion = alcanceResumen(modo);
  if (!seleccion.length) return;
  const anterior = resumenPedidos.estado(seleccion);
  if (anterior && !reintentar) return;
  const firma = resumenPedidos.claveDe(seleccion);
  const informar = modo === "carrito" ? notificarCarrito : (texto) => { $("#envio-aviso").textContent = texto; };
  if (aviso) informar(avisoPreparacion);
  const promesa = resumenPedidos.preparar(seleccion);
  actualizarOpcionTexto(modo);
  promesa.then(() => {
    if (resumenPedidos.claveDe(alcanceResumen(modo)) !== firma) return;
    const fallo = resumenPedidos.estado(seleccion)?.estado === "fallida";
    actualizarOpcionTexto(modo);
    if (fallo || aviso) informar(fallo ? falloPreparacion : "El enlace a las fotos está listo. Pulsa WhatsApp para enviar el pedido.");
  });
}

function enlaceResumen(modo, lineas, soloTexto) {
  const intento = resumenPedidos.estado(seleccionResumen(lineas));
  if (soloTexto && intento?.estado === "fallida") return "";
  if (intento?.estado === "lista") return intento.url;
  prepararResumen(modo, { aviso: true, reintentar: true });
  return null;
}

function permitirEnvio(modo) {
  const ahora = performance.now();
  if (ahora - ultimoEnvio[modo] < 600) return false;
  ultimoEnvio[modo] = ahora;
  return true;
}

/* ---------- Datos de envío: libreta de direcciones (etapa 16.2) ----------
   Varias direcciones guardadas en ESTE navegador (LocalStorage), con su propia clave y formato
   versionado, aparte del carrito V3, la caché del catálogo y la sesión del panel. Nunca van a
   Supabase, a URLs internas ni a la consola, y no hay cuentas de clientes. Se escribe solo al
   confirmar un formulario válido, al elegir otra dirección o al eliminar una. Lo leído se valida
   como lo escrito a mano. Si el navegador no deja guardar, se usan durante la visita y se dice. */
const CLAVE_DIRECCIONES = "gama-talla-direcciones";
const VERSION_DIRECCIONES = 1;
const MAXIMO_DIRECCIONES = 10;
const ID_DIRECCION = /^[A-Za-z0-9-]{8,64}$/;
const libreta = {
  direcciones: [],      // [{ id, nombre, telefono, ciudad, direccion, nota }] congeladas
  seleccionada: null,   // id de la dirección del pedido, o null si hay que elegir una
  persistente: true,    // false = el navegador no deja leer o escribir: solo esta visita
  intacta: false,       // true = hay datos de un formato más nuevo: no se sobrescriben
  aviso: ""             // explicación para la persona (lectura o escritura fallida)
};

const CAMPOS_ENVIO = [
  { id: "nombre", maximo: 80 },
  { id: "telefono", maximo: 20 },
  { id: "ciudad", maximo: 60 },
  { id: "direccion", maximo: 120 },
  { id: "nota", maximo: 200 }
];

// Un solo renglón por campo: sin saltos ni caracteres de control, espacios repetidos reducidos.
const limpiarCampoEnvio = (valor) => String(valor ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();

function validarEnvio(bruto = {}) {
  const datos = Object.fromEntries(CAMPOS_ENVIO.map(({ id }) => [id, limpiarCampoEnvio(bruto[id])]));
  const errores = {};
  const largo = (id) => datos[id].length > CAMPOS_ENVIO.find((c) => c.id === id).maximo;
  if (!datos.nombre) errores.nombre = "Escribe tu nombre completo.";
  else if (datos.nombre.length < 3 || !/\p{L}/u.test(datos.nombre)) errores.nombre = "Escribe tu nombre completo, con letras.";
  else if (largo("nombre")) errores.nombre = "El nombre admite hasta 80 caracteres.";
  const digitos = datos.telefono.replace(/\D/g, "");
  if (!datos.telefono) errores.telefono = "Escribe un teléfono de contacto.";
  else if (!/^\+?[0-9\s().-]+$/.test(datos.telefono)) errores.telefono = "Usa solo números, espacios y, si quieres, el prefijo (por ejemplo +57).";
  else if (digitos.length < 7 || digitos.length > 15 || largo("telefono")) errores.telefono = "Revisa el teléfono: debe tener entre 7 y 15 dígitos.";
  if (!datos.ciudad) errores.ciudad = "Escribe la ciudad.";
  else if (datos.ciudad.length < 2 || !/\p{L}/u.test(datos.ciudad)) errores.ciudad = "Escribe el nombre de la ciudad.";
  else if (largo("ciudad")) errores.ciudad = "La ciudad admite hasta 60 caracteres.";
  if (!datos.direccion) errores.direccion = "Escribe la dirección de entrega.";
  else if (datos.direccion.length < 5) errores.direccion = "Escribe la dirección completa (calle, número y, si aplica, apartamento).";
  else if (largo("direccion")) errores.direccion = "La dirección admite hasta 120 caracteres.";
  if (largo("nota")) errores.nota = "La nota admite hasta 200 caracteres.";
  return { valido: Object.keys(errores).length === 0, datos, errores };
}

const direccionPorId = (id) => libreta.direcciones.find((d) => d.id === id) || null;

// La dirección SELECCIONADA, solo si sigue siendo válida. Es la condición para cualquier pedido:
// nunca se usa otra en su lugar.
function datosEnvioValidos() {
  const elegida = direccionPorId(libreta.seleccionada);
  return elegida && validarEnvio(elegida).valido ? elegida : null;
}

const congelarDireccion = (id, datos) => Object.freeze({ id, ...Object.fromEntries(CAMPOS_ENVIO.map(({ id: campo }) => [campo, datos[campo]])) });

function nuevoIdDireccion() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const AVISO_SIN_ALMACENAMIENTO = "Este navegador no nos deja guardar direcciones: las que escribas servirán durante esta visita, pero no se recordarán.";
const AVISO_ILEGIBLE = "No pudimos leer las direcciones guardadas en este navegador. Puedes volver a añadirlas.";
const AVISO_FORMATO_NUEVO = "Hay direcciones guardadas en un formato que esta versión de la tienda no reconoce; no las modificamos. Las que escribas ahora servirán durante esta visita.";
const CAMPOS_OBLIGATORIOS_ENVIO = ["nombre", "telefono", "ciudad", "direccion"];

// Una dirección LEÍDA del almacenamiento. Los tipos se comprueban ANTES de normalizar: los campos
// obligatorios deben ser texto y la nota, texto o ausente. Un objeto, número o lista (por un fallo o
// a propósito) se descarta en vez de convertirse en «[object Object]».
function direccionGuardadaValida(bruta) {
  if (!bruta || typeof bruta !== "object" || Array.isArray(bruta)) return null;
  if (typeof bruta.id !== "string" || !ID_DIRECCION.test(bruta.id)) return null;
  if (CAMPOS_OBLIGATORIOS_ENVIO.some((campo) => typeof bruta[campo] !== "string")) return null;
  if (bruta.nota !== undefined && typeof bruta.nota !== "string") return null;
  const { valido, datos } = validarEnvio(bruta);
  return valido ? congelarDireccion(bruta.id, datos) : null;
}

/* Lee la libreta GUARDADA en este momento, sin tocar la copia en memoria.
   estado: «vacia», «valida», «ilegible» (JSON roto o formato desconocido), «nueva» (formato de
   una versión posterior: no se interpreta ni se toca) o «bloqueada» (el navegador no deja leer). */
function leerLibretaGuardada() {
  let texto;
  try {
    texto = localStorage.getItem(CLAVE_DIRECCIONES);
  } catch {
    return { estado: "bloqueada" };
  }
  if (texto === null) return { estado: "vacia", direcciones: [], seleccionada: null, descartadas: 0 };
  let datos;
  try { datos = JSON.parse(texto); } catch { datos = null; }
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) return { estado: "ilegible" };
  if (datos.version !== VERSION_DIRECCIONES) {
    return { estado: Number.isInteger(datos.version) && datos.version > VERSION_DIRECCIONES ? "nueva" : "ilegible" };
  }
  const direcciones = [];
  const vistas = new Set();
  let descartadas = 0;
  for (const bruta of Array.isArray(datos.direcciones) ? datos.direcciones : []) {
    const direccion = direccionGuardadaValida(bruta);
    if (!direccion || vistas.has(direccion.id) || direcciones.length >= MAXIMO_DIRECCIONES) { descartadas += 1; continue; }
    vistas.add(direccion.id);
    direcciones.push(direccion);
  }
  const seleccionada = typeof datos.seleccionada === "string" && vistas.has(datos.seleccionada) ? datos.seleccionada : null;
  return { estado: "valida", direcciones, seleccionada, descartadas };
}

// Lleva a la memoria lo leído, con el aviso que corresponda.
function aplicarLecturaLibreta(lectura) {
  libreta.direcciones = lectura.direcciones || [];
  libreta.seleccionada = lectura.seleccionada || null;
  libreta.persistente = lectura.estado !== "bloqueada" && lectura.estado !== "nueva";
  libreta.intacta = lectura.estado === "nueva";
  libreta.aviso = lectura.estado === "bloqueada" ? AVISO_SIN_ALMACENAMIENTO
    : lectura.estado === "nueva" ? AVISO_FORMATO_NUEVO
      : lectura.estado === "ilegible" ? AVISO_ILEGIBLE
        : lectura.descartadas === 1 ? "Una dirección guardada no era válida y no se muestra."
          : lectura.descartadas > 1 ? `${lectura.descartadas} direcciones guardadas no eran válidas y no se muestran.` : "";
}

function leerLibreta() {
  aplicarLecturaLibreta(leerLibretaGuardada());
}

// Escribe una libreta v1 completa. Devuelve true solo si quedó guardada de verdad.
function escribirLibretaGuardada({ direcciones, seleccionada }) {
  const texto = JSON.stringify({ version: VERSION_DIRECCIONES, direcciones: direcciones.map((d) => ({ ...d })), seleccionada });
  try {
    localStorage.setItem(CLAVE_DIRECCIONES, texto);
    return localStorage.getItem(CLAVE_DIRECCIONES) === texto;
  } catch {
    return false;
  }
}

/* Toda modificación (añadir, editar, elegir, eliminar) parte de la ÚLTIMA libreta GUARDADA, no de
   la copia en memoria: si otra pestaña guardó algo y esta aún no recibió el aviso, su cambio se
   conserva. La lectura, el cambio y la escritura van juntos y, donde el navegador lo admite, bajo un
   bloqueo compartido entre pestañas (Web Locks), así dos guardados solapados no se pisan. La versión
   se comprueba dentro de cada operación: un formato posterior nunca se sobrescribe y el cambio vale
   solo para esta visita. `cambio` recibe una copia y devuelve { direcciones, seleccionada, ... } o
   { error }. Devuelve lo que devolvió `cambio` más { guardada }. */
let colaLibreta = Promise.resolve();
function operarLibreta(cambio) {
  const ejecutar = () => {
    const lectura = leerLibretaGuardada();
    const memoria = { direcciones: libreta.direcciones, seleccionada: libreta.seleccionada };
    // Lo ilegible se reemplaza por una libreta válida; lo bloqueado o de formato posterior, no se toca.
    // Si el almacenamiento falla, la libreta en memoria dura toda esta visita.
    const temporal = !libreta.persistente;
    const usable = !temporal && (lectura.estado === "valida" || lectura.estado === "vacia");
    const escribir = usable || (!temporal && lectura.estado === "ilegible");
    const base = usable ? lectura : memoria;
    const resultado = cambio({ direcciones: [...base.direcciones], seleccionada: base.seleccionada });
    if (resultado.error) {
      if (usable) aplicarLecturaLibreta(lectura);   // al menos se muestra lo último guardado
      return { ...resultado, guardada: false };
    }
    const guardada = escribir && escribirLibretaGuardada(resultado);
    libreta.direcciones = resultado.direcciones;
    libreta.seleccionada = resultado.seleccionada;
    if (lectura.estado === "nueva" || (temporal && libreta.intacta)) {
      libreta.intacta = true;
      libreta.persistente = false;
      libreta.aviso = AVISO_FORMATO_NUEVO;
    } else if (!guardada) {
      libreta.intacta = false;
      libreta.persistente = false;
      libreta.aviso = AVISO_SIN_ALMACENAMIENTO;
    } else {
      // Lo guardado ya es esta libreta válida: los avisos anteriores sobran.
      libreta.intacta = false;
      libreta.persistente = true;
      libreta.aviso = "";
    }
    return { ...resultado, guardada };
  };
  const conBloqueo = () => (navigator.locks?.request ? navigator.locks.request(CLAVE_DIRECCIONES, ejecutar) : ejecutar());
  const enCurso = colaLibreta.then(conBloqueo, conBloqueo);
  colaLibreta = enCurso.catch(() => undefined);
  return enCurso;
}

/* ---------- Mensaje de consulta de disponibilidad ----------
   Es OTRO mensaje, con su propia función: NUEVO PEDIDO no se toca. Solo recibe líneas
   POR REVISAR, nunca se mezcla con un pedido, y no lleva subtotal ni total porque nada
   está confirmado. Pide confirmar dos cosas: que siga disponible y que el precio
   publicado siga vigente. La redacción pasa a plural con más de un producto. */
const ENCABEZADO_CONSULTA = `*${CONFIG.tienda.toUpperCase()} — CONSULTA DE DISPONIBILIDAD*`;

function crearMensajeConsulta(lineas) {
  const varios = lineas.length > 1;
  const partes = [ENCABEZADO_CONSULTA, SEPARADOR_PEDIDO, ""];
  if (lineas.some((linea) => linea.producto.prueba)) partes.push("Nota: consulta de prueba con productos ficticios.", "");
  lineas.forEach(({ producto, variante, talla, cantidad }, indice) => {
    const campos = [
      ["Marca", producto.marca],
      ["Color", variante.color],
      ["Variante", variante.distinguir ? `Variante ${variante.numero}` : ""],
      ["Referencia", variante.referencia],
      ["Talla EU", talla],
      ["Cantidad", cantidad],
      ["Precio publicado", precioMensaje(variante.precio)],
    ];
    partes.push(`${indice + 1}. ${producto.nombre.toLocaleUpperCase("es-CO")}`, ...campos.filter(([, valor]) => limpiarTexto(valor)).map(([rotulo, valor]) => `* ${rotulo}: ${valor}`), "");
  });
  partes.push(
    SEPARADOR_PEDIDO,
    varios
      ? "🔎 ¿Me confirmas si estos modelos y estas tallas siguen disponibles y si los precios publicados continúan vigentes?"
      : "🔎 ¿Me confirmas si este modelo y esta talla siguen disponibles y si el precio publicado continúa vigente?",
    "",
    varios
      ? "Si están disponibles y los precios siguen vigentes, confirmo el pedido. ¡Gracias!"
      : "Si están disponibles y el precio sigue vigente, confirmo el pedido. ¡Gracias!"
  );
  return partes.join("\n");
}

// Igual que en el pedido: si no cabe en el enlace, se abre el chat con lo esencial y el detalle se pega aparte.
function crearConsultaAlternativa(lineas) {
  const unidades = lineas.reduce((suma, linea) => suma + linea.cantidad, 0);
  return [ENCABEZADO_CONSULTA, SEPARADOR_PEDIDO, "", textoUnidades(unidades), "", "Te envío el detalle completo en el siguiente mensaje."].join("\n");
}

function nombreCompleto(producto) {
  const nombre = normalizarTexto(producto.nombre);
  const marca = normalizarTexto(producto.marca);
  return nombre.includes(marca) ? producto.nombre : `${textoMarca(producto.marca)} ${producto.nombre}`;
}

const estado = {
  productos: [],
  guias: { marcas: {}, fuentes: {}, disponible: false },
  // Tabla de equivalencias elegida por el cliente; se mantiene al pasar de un producto a otro.
  segmentoGuia: "hombre",
  firmaDatos: "",
  catalogoListo: false,
  // null = datos verificados. Si no, {motivo, desde} y TODAS las tallas pasan a POR REVISAR.
  respaldo: null,
  cargando: false,
  busqueda: "",
  marca: TODOS,
  categoria: TODOS,
  soloNuevos: false,
  publico: TODOS,
  talla: TODOS,
  orden: "destacados",
  productosVisibles: 12,
  animarDesde: null,
  firmaVistaCatalogo: "",
  conflictos: [],
  identificadoresV2: new Map(),
  // Color y talla elegidos por producto (en memoria): el detalle y el añadido rápido los recuerdan.
  seleccion: new Map(),
  detalle: null,
  carrito: [],
  pendientes: [],
  carritoOrigen: "vacio",
  carritoPreparado: false,
  unidadesPrevias: 0,
  avisoCarrito: ""
};

const ordenadores = {
  // «ofrecida», no «disponible»: una vigencia vencida no debe reordenar el catálogo.
  destacados: (a, b) => Number(b.destacado) - Number(a.destacado) || Number(b.ofrecida) - Number(a.ofrecida) || a.indice - b.indice,
  "precio-asc": (a, b) => a.precio - b.precio || a.indice - b.indice,
  "precio-desc": (a, b) => b.precio - a.precio || a.indice - b.indice,
  nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" })
};

/* ---------- Disponibilidad por talla ----------
   Tres estados, calculados en Supabase y entregados por la vista pública:
     DISPONIBLE  el proveedor lo confirmó y la vigencia no ha vencido -> se puede comprar
     POR_REVISAR vencida, sin fecha fiable, o estamos en modo respaldo -> solo consulta
     AGOTADO     el proveedor confirmó que no hay -> se retira del carrito
   Con el JSON local (y en el modo de prueba) no hay estados: las tallas disponibles
   son DISPONIBLE y las agotadas AGOTADO, igual que hasta ahora. */
const DISPONIBLE = "DISPONIBLE";
const POR_REVISAR = "POR_REVISAR";
const AGOTADO = "AGOTADO";
const AUSENTE = "AUSENTE";           // la talla ya no figura en el catálogo

// Lo activa leerCatalogo antes de normalizar: en respaldo nada se da por confirmado.
let modoRespaldoActivo = false;

function listaDeTallas(valor) {
  if (!Array.isArray(valor)) return [];
  return [...new Set(valor.map((talla) => limpiarTexto(talla).replace(/^eu\s*/i, "")).filter(Boolean))];
}

function compararTallas(a, b) {
  const convertir = (valor) => {
    const texto = String(valor).trim().replace(",", ".");
    const fraccion = texto.match(/^(\d+)\s+(\d+)\/(\d+)$/);
    return fraccion ? Number(fraccion[1]) + Number(fraccion[2]) / Number(fraccion[3]) : Number(texto);
  };
  const numeroA = convertir(a);
  const numeroB = convertir(b);
  if (Number.isFinite(numeroA) && Number.isFinite(numeroB)) return numeroA - numeroB;
  return String(a).localeCompare(String(b), "es", { numeric: true });
}

const slug = (valor) => normalizarTexto(valor).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const enteroPositivo = (valor) => Math.max(0, Math.round(Number(valor) || 0));
const calcularDescuento = window.GamaTallaPrecios.descuento;
const definido = (valor) => valor !== undefined && valor !== null && valor !== "";

// Primera lista de fotos que tenga contenido (variante → producto → respaldo).
function listaDeImagenes(...fuentes) {
  for (const fuente of fuentes) {
    const lista = (Array.isArray(fuente) ? fuente : [fuente]).map((ruta) => limpiarTexto(ruta)).filter(Boolean);
    if (lista.length) return [...new Set(lista)];
  }
  return [CONFIG.imagenRespaldo];
}

/* Variante = un color del modelo, con sus fotos, sus tallas EU y, si lo indica, su precio.
   Los productos con el formato anterior (sin variantes[]) reciben una variante única
   «heredada» construida con color, imagen/imagenes, tallas y precios del propio producto. */
// Estados por talla de una variante. La vista de Supabase manda; si no viene
// (JSON local o datos de prueba), se deducen de las listas de siempre.
function estadosDeTallas(bruto) {
  const estados = new Map();
  const detalle = Array.isArray(bruto.tallas) ? bruto.tallas : null;
  if (detalle) {
    detalle.forEach((fila) => {
      const talla = limpiarTexto(fila?.talla);
      if (!talla) return;
      const valor = String(fila?.estado || "").toUpperCase();
      estados.set(talla, valor === DISPONIBLE || valor === AGOTADO ? valor : POR_REVISAR);
    });
  } else {
    listaDeTallas(bruto.tallasAgotadas).forEach((talla) => estados.set(talla, AGOTADO));
    listaDeTallas(bruto.tallasPorRevisar).forEach((talla) => estados.set(talla, POR_REVISAR));
    listaDeTallas(bruto.tallasDisponibles).forEach((talla) => {
      if (!estados.has(talla)) estados.set(talla, DISPONIBLE);
    });
  }
  /* En modo consulta no sabemos nada con certeza: ni que algo esté disponible, ni
     que esté agotado. Un «agotada» de hace días es tan poco fiable como un
     «disponible». Todas pasan a POR REVISAR, así el producto sigue visible y
     consultable, y no afirmamos lo que no podemos comprobar. */
  if (modoRespaldoActivo) {
    estados.forEach((_, talla) => estados.set(talla, POR_REVISAR));
  }
  return estados;
}

function normalizarVariante(bruto, base, idsUsados) {
  const estados = estadosDeTallas(bruto);
  const porEstado = (valor) => [...estados].filter(([, e]) => e === valor).map(([talla]) => talla).sort(compararTallas);
  const agotadas = porEstado(AGOTADO);
  const disponibles = porEstado(DISPONIBLE);
  const porRevisar = porEstado(POR_REVISAR);
  const color = limpiarTexto(bruto.color);
  // Con precio propio, el precio anterior solo viene de la variante: no se hereda un descuento.
  const precioPropio = !base.heredada && definido(bruto.precio);
  const precio = precioPropio ? enteroPositivo(bruto.precio) : base.precio;
  const precioAnterior = precioPropio || (!base.heredada && definido(bruto.precioAnterior)) ? enteroPositivo(bruto.precioAnterior) : base.precioAnterior;

  let id = base.heredada ? "unica" : limpiarTexto(bruto.id) || `${base.id}-${slug(color) || "color"}`;
  if (idsUsados.has(id)) {
    let numero = 2;
    while (idsUsados.has(`${id}-${numero}`)) numero += 1;
    id = `${id}-${numero}`;
  }
  idsUsados.add(id);

  const imagenes = base.heredada ? listaDeImagenes(bruto.imagenes, bruto.imagen) : listaDeImagenes(bruto.imagenes, bruto.imagen, base.imagenes);
  // 18: miniatura solo con forma «foto» y una foto propia del color (nunca la de respaldo).
  const fotosPropias = Array.isArray(bruto.imagenes) ? bruto.imagenes.map((ruta) => limpiarTexto(ruta)).filter(Boolean) : [];
  const miniatura = !base.heredada && bruto.forma === "foto" && fotosPropias.length ? rutaImagen(fotosPropias[0]) : "";
  return {
    id,
    heredada: base.heredada,
    color,
    // Referencia que ve el cliente (ficha, carrito, WhatsApp): el código ACTUAL del color
    // (codigoVariante, editable en el panel). Datos sin código (JSON local o antiguo): la
    // referencia que traigan o su identificador. «id» es la clave técnica y nunca se muestra.
    referencia: limpiarTexto(bruto.codigoVariante) || (base.heredada ? base.id : limpiarTexto(bruto.referencia, id)),
    // Referencia del proveedor para este color: informativa, aparte del código.
    referenciaProveedor: base.heredada ? "" : limpiarTexto(bruto.referencia),
    // 16.3: muestra del color, solo si es un hexadecimal #rrggbb (cualquier otra cosa se ignora).
    muestra: typeof bruto.muestra === "string" && MUESTRA_VALIDA.test(bruto.muestra) ? bruto.muestra.toLowerCase() : "",
    // 18: «foto» o «circulo» tal como se ve: una «foto» sin fotos propias se muestra como círculo.
    forma: miniatura ? "foto" : "circulo",
    miniatura,
    fotoPrincipal: imagenes[0],
    fotoCatalogo: fotosPropias[0] || null,
    imagenes: imagenes.map(rutaImagen),
    tallasDisponibles: disponibles,
    tallasAgotadas: agotadas,
    tallasPorRevisar: porRevisar,
    // Todas las que se siguen ofreciendo, estén confirmadas o por revisar.
    tallasOfrecidas: [...disponibles, ...porRevisar].sort(compararTallas),
    estadosTalla: Object.fromEntries(estados),
    // «disponible» = se puede comprar ahora. Es lo que miran el carrito y la compra.
    disponible: bruto.disponible !== false && disponibles.length > 0,
    // «ofrecida» = sigue en el catálogo aunque su disponibilidad no esté confirmada.
    // La usan la insignia «Agotado», el orden y los filtros: una vigencia vencida
    // no debe esconder ni reordenar un producto.
    ofrecida: bruto.disponible !== false && (disponibles.length + porRevisar.length) > 0,
    precio,
    precioAnterior,
    descuento: calcularDescuento(precio, precioAnterior)
  };
}

function normalizarProducto(bruto, indice) {
  if (!bruto || typeof bruto !== "object") return null;
  const nombre = limpiarTexto(bruto.nombre, "Modelo sin nombre");
  const marca = limpiarTexto(bruto.marca, "Marca por confirmar");
  // Sin referencia, una derivada del contenido (nunca de la posición en el JSON).
  const id = limpiarTexto(bruto.id) || `SIN-REF-${slug(marca)}-${slug(nombre)}`;
  const base = { id, precio: enteroPositivo(bruto.precio), precioAnterior: enteroPositivo(bruto.precioAnterior) };
  const idsVariantes = new Set();
  const explicitas = Array.isArray(bruto.variantes) ? bruto.variantes.filter((variante) => variante && typeof variante === "object") : [];
  const variantes = explicitas.length
    ? explicitas.map((variante) => normalizarVariante(variante, { ...base, heredada: false, imagenes: bruto.imagenes ?? bruto.imagen }, idsVariantes))
    : [normalizarVariante(bruto, { ...base, heredada: true }, idsVariantes)];

  const usos = new Map();
  for (const { color } of variantes) {
    const claveColor = normalizarTexto(color);
    usos.set(claveColor, (usos.get(claveColor) || 0) + 1);
  }
  variantes.forEach((variante, indice) => {
    variante.numero = indice + 1;
    variante.distinguir = !variante.color || usos.get(normalizarTexto(variante.color)) > 1;
    variante.etiqueta = variante.color || (variante.heredada ? "Color por confirmar" : `Variante ${variante.numero}`);
    if (variante.color && variante.distinguir) variante.etiqueta += ` · Variante ${variante.numero}`;
  });

  const aLaVenta = variantes.filter((variante) => variante.disponible);
  const ofrecidas = variantes.filter((variante) => variante.ofrecida);
  const principal = aLaVenta[0] || ofrecidas[0] || variantes[0];
  const referencias = aLaVenta.length ? aLaVenta : (ofrecidas.length ? ofrecidas : variantes);
  const conPrecio = referencias.map((variante) => variante.precio).filter((precio) => precio > 0);
  // Si los colores tienen precios distintos, la tarjeta muestra «Desde» y no anuncia un descuento único.
  const preciosDistintos = new Set(referencias.map((variante) => variante.precio)).size > 1;
  const tallasDisponibles = [...new Set(aLaVenta.flatMap((variante) => variante.tallasDisponibles))].sort(compararTallas);
  const tallasPorRevisar = [...new Set(ofrecidas.flatMap((variante) => variante.tallasPorRevisar))]
    .filter((talla) => !tallasDisponibles.includes(talla)).sort(compararTallas);
  const tallasOfrecidas = [...tallasDisponibles, ...tallasPorRevisar].sort(compararTallas);
  const tallasAgotadas = [...new Set(variantes.flatMap((variante) => variante.tallasAgotadas))]
    .filter((talla) => !tallasOfrecidas.includes(talla)).sort(compararTallas);

  const producto = {
    id,
    clave: id,
    // Código comercial (editable en el panel). La clave técnica («id») no se muestra ni se busca.
    codigo: limpiarTexto(bruto.codigoInterno) || id,
    firma: slug(String(principal.fotoPrincipal).split("/").pop().replace(/\.[a-z0-9]+$/i, "")) || "sin-foto",
    nombre,
    marca,
    categoria: limpiarTexto(bruto.categoria, "Otras"),
    segmento: normalizarTexto(limpiarTexto(bruto.segmento)),
    descripcion: limpiarTexto(bruto.descripcion),
    variantes,
    principal: principal.id,
    color: principal.etiqueta,
    imagen: principal.imagenes[0],
    precio: preciosDistintos ? (conPrecio.length ? Math.min(...conPrecio) : 0) : principal.precio,
    precioAnterior: preciosDistintos ? 0 : principal.precioAnterior,
    precioDesde: preciosDistintos,
    descuento: preciosDistintos ? 0 : principal.descuento,
    tallasDisponibles,
    tallasPorRevisar,
    tallasOfrecidas,
    tallasAgotadas,
    disponible: bruto.disponible !== false && aLaVenta.length > 0,
    ofrecida: bruto.disponible !== false && ofrecidas.length > 0,
    destacado: bruto.destacado === true,
    nuevoIngreso: bruto.nuevoIngreso === true,
    // 16.3: «hombre», «dama» o "" (sin clasificar).
    publico: Object.hasOwn(PUBLICOS, bruto.publico) ? bruto.publico : "",
    // 24: fecha límite de la publicación (ms) o null (sin vencimiento). La decide el servidor.
    publicadoHasta: instanteValido(bruto.publicadoHasta),
    prueba: MODO_PRUEBA,
    referenciaRepetida: false,
    indice
  };
  // Evita mostrar reclamos comerciales no confirmados. Solo mostramos «Nuevo» si el campo lo indica.
  producto.badge = producto.nuevoIngreso ? "Nuevo" : "";
  // Búsqueda por los códigos comerciales ACTUALES (zapatilla y colores) y las referencias del
  // proveedor; nunca por la clave técnica, que para lo nuevo es un UUID.
  producto.textoBusqueda = normalizarTexto([producto.nombre, producto.marca, producto.categoria, producto.codigo, limpiarTexto(bruto.referencia),
    ...variantes.flatMap((variante) => [variante.color, variante.referencia, variante.referenciaProveedor])].join(" "));
  return producto;
}

// Datos comerciales de un registro (para saber si dos registros con la misma referencia son el mismo par).
const firmaComercial = (producto) => JSON.stringify([
  producto.nombre, producto.marca, producto.categoria,
  producto.variantes.map((variante) => [variante.color, variante.precio, variante.precioAnterior, variante.tallasDisponibles, variante.tallasAgotadas])
]);

/* Clave interna estable de cada registro. Es la referencia comercial cuando es única; si se
   repite, se le añade el nombre de la foto principal del registro (no su posición en el JSON),
   así que reordenar el archivo no cambia la clave. Registros idénticos se numeran entre sí.
   Las referencias comerciales no se renombran: los conflictos se informan. */
function asignarClaves(productos) {
  const grupos = new Map();
  productos.forEach((producto) => grupos.set(producto.id, [...(grupos.get(producto.id) || []), producto]));
  const conflictos = [];
  grupos.forEach((grupo, id) => {
    if (grupo.length === 1) return;
    const vistas = new Map();
    grupo.forEach((producto) => {
      const numero = (vistas.get(producto.firma) || 0) + 1;
      vistas.set(producto.firma, numero);
      producto.clave = numero === 1 ? `${id}~${producto.firma}` : `${id}~${producto.firma}-${numero}`;
      producto.referenciaRepetida = true;
    });
    conflictos.push({
      referencia: id,
      registros: grupo.length,
      mismosDatos: grupo.every((producto) => firmaComercial(producto) === firmaComercial(grupo[0])),
      fotosRepetidas: [...vistas.values()].some((numero) => numero > 1)
    });
  });
  return conflictos;
}

// Reproduce cómo identificaba el carrito V2 cada registro: su referencia y, si ya se había
// usado, «referencia-posición». Solo sirve para migrar carritos guardados con esa versión.
function identificadoresV2(lista, productos) {
  const porIndice = new Map(productos.map((producto) => [producto.indice, producto]));
  const usados = new Set();
  const mapa = new Map();
  lista.forEach((bruto, indice) => {
    if (!bruto || typeof bruto !== "object") return;
    let id = limpiarTexto(bruto.id, `GT-${String(indice + 1).padStart(3, "0")}`);
    if (usados.has(id)) id = `${id}-${indice + 1}`;
    usados.add(id);
    if (porIndice.has(indice)) mapa.set(id, porIndice.get(indice));
  });
  return mapa;
}

/* ---------- Guías de tallas ----------
   Cada marca tiene sus tablas en data/guias-tallas.json, separadas por segmento. Aquí nunca se
   calcula una talla: solo se muestran las filas publicadas y se comparan por igualdad exacta. */
function normalizarGuias(datos) {
  const marcas = {};
  (Array.isArray(datos?.marcas) ? datos.marcas : []).forEach((marca) => {
    const segmentos = (Array.isArray(marca?.segmentos) ? marca.segmentos : []).filter((segmento) => Array.isArray(segmento?.filas) && segmento.filas.length);
    if (marca?.nombre && segmentos.length) marcas[normalizarTexto(marca.nombre)] = { ...marca, segmentos };
  });
  return { marcas, fuentes: datos?.fuentes && typeof datos.fuentes === "object" ? datos.fuentes : {}, disponible: Object.keys(marcas).length > 0 };
}

// Sin guías la tienda sigue funcionando: el detalle lo indica y el catálogo no se interrumpe.
async function leerGuias() {
  try {
    const respuesta = await fetch(CONFIG.guiasUrl, { cache: "no-cache" });
    if (!respuesta.ok) throw new Error(`Respuesta HTTP ${respuesta.status}`);
    return normalizarGuias(await respuesta.json());
  } catch (error) {
    console.info("No se pudieron cargar las guías de tallas.", error);
    return normalizarGuias(null);
  }
}

const guiaDeMarca = (marca) => estado.guias.marcas[normalizarTexto(marca)] || null;

// El catálogo aún no indica el segmento de cada producto: si llega a indicarlo, esa tabla queda fija;
// si no, se muestra la que elija el cliente, sin suponer nada.
function segmentoDeGuia(guia, producto) {
  return guia.segmentos.find((segmento) => segmento.id === producto.segmento)
    || guia.segmentos.find((segmento) => segmento.id === estado.segmentoGuia)
    || guia.segmentos[0];
}

// Valor numérico de una talla publicada («40 2/3» → 40,67). Solo sirve para ordenar y situar filas.
function valorTalla(talla) {
  const [entero, fraccion] = String(talla).replace(",", ".").split(" ");
  const [arriba, abajo] = String(fraccion || "").split("/").map(Number);
  return Number(entero) + (abajo ? arriba / abajo : 0);
}

function aplicarConfiguracion() {
  $$('[data-marca]').forEach((nodo) => { nodo.textContent = CONFIG.tienda; });
  $$('[data-descripcion]').forEach((nodo) => { nodo.textContent = CONFIG.descripcion; });
  $$('[data-wa]').forEach((enlace) => {
    enlace.href = String(CONFIG.whatsapp).replace(/\D/g, "") === NUMERO_PROVISIONAL
      ? "#contacto"
      : enlaceWhatsApp(CONFIG.mensajeGeneral);
    enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";
  });
  $$('[data-horario]').forEach((nodo) => {
    nodo.textContent = CONFIG.horario || "Lunes a viernes: 8:00 a. m. - 6:00 p. m. / Sábados y domingos: 8:00 a. m. - 1:00 p. m.";


  });
  $$('[data-anio]').forEach((nodo) => { nodo.textContent = String(new Date().getFullYear()); });
  if (String(CONFIG.whatsapp).replace(/\D/g, "") === NUMERO_PROVISIONAL) {
    console.warn("Gama & Talla: el número de WhatsApp es provisional. Cámbialo en CONFIG.whatsapp antes de publicar.");
  }
}

function actualizarContador(texto) {
  const nodo = $("#contador");
  if (nodo) nodo.textContent = texto;
}

function mostrarCarga() {
  const contenedor = grilla();
  const paginacion = $("#catalogo-paginacion");
  if (paginacion) paginacion.hidden = true;
  if (!contenedor) return;
  const fragmento = document.createDocumentFragment();
  for (let i = 0; i < 6; i += 1) {
    const tarjeta = crearElemento("div", "tarjeta-esqueleto");
    tarjeta.setAttribute("aria-hidden", "true");
    tarjeta.append(crearElemento("span", "esqueleto-imagen"), crearElemento("span", "esqueleto-linea"), crearElemento("span", "esqueleto-linea corta"));
    fragmento.append(tarjeta);
  }
  contenedor.replaceChildren(fragmento);
  contenedor.setAttribute("aria-busy", "true");
  actualizarContador("Cargando catálogo…");
}

function mostrarEstado({ titulo, mensaje, textoBoton = "", accion = "" }) {
  const contenedor = grilla();
  const paginacion = $("#catalogo-paginacion");
  if (paginacion) paginacion.hidden = true;
  if (!contenedor) return;
  const bloque = crearElemento("div", "estado-catalogo");
  bloque.setAttribute("role", "status");
  bloque.append(crearElemento("h3", "", titulo), crearElemento("p", "", mensaje));
  if (textoBoton) bloque.append(crearBoton("boton boton-claro", textoBoton, { accion }));
  contenedor.replaceChildren(bloque);
  contenedor.setAttribute("aria-busy", "false");
}

/* ---------- De dónde salen los productos ----------
   1. Supabase (vista pública catalogo_publico), si hay configuración válida. Una respuesta
      200 con [] es un catálogo VACÍO de verdad: no se rellena con nada.
   2. Si no responde: el último catálogo REAL guardado en este navegador para ese mismo
      proyecto, en MODO CONSULTA (precios y disponibilidad sin verificar, todo por revisar).
   3. Si tampoco lo hay: un estado claro de conexión. Nunca los ejemplos del JSON.
   Los 28 productos de data/productos.json son ejemplos de desarrollo: solo se ven en local
   (o con fuenteLocal: true) y sin configuración de Supabase. */
/* ¿Podemos presentar las disponibilidades del JSON del repositorio como vigentes?
   SOLO en desarrollo y pruebas. En producción, un despliegue al que se le olvidó la
   configuración NO debe mostrar las tallas antiguas del JSON como confirmadas: entra
   en modo consulta. Se decide así:
     1. CONFIG.fuenteLocal, si se indicó explícitamente (true o false).
     2. Si no, el entorno: file://, localhost o 127.0.0.1 son desarrollo. */
function esEntornoDePruebas() {
  if (MODO_PRUEBA) return true;
  if (typeof CONFIG.fuenteLocal === "boolean") return CONFIG.fuenteLocal;
  if (location.protocol === "file:") return true;
  return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(location.hostname);
}

/* Devuelve la URL de la vista (sin paginar) solo si es utilizable; si no, null. Se admite la
   dirección del proyecto (https://<ref>.supabase.co) o la URL completa de catalogo_publico.
   El orden se fija siempre (orden y código interno, que es único) para que las páginas no
   se solapen ni dejen huecos. */
function urlCatalogoValida() {
  const valor = String(CONFIG.catalogoUrl || "").trim();
  if (!valor) return null;
  try {
    // Sin base a propósito: una dirección relativa no es una URL de Supabase.
    const url = new URL(valor);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    const ruta = url.pathname.replace(/\/+$/, "");
    if (ruta === "") {
      url.pathname = "/rest/v1/catalogo_publico";
      url.search = "";
    } else if (ruta !== "/rest/v1/catalogo_publico") {
      return null;
    }
    if (!url.searchParams.has("select")) url.searchParams.set("select", "*");
    url.searchParams.set("order", "orden.asc,codigoInterno.asc");
    url.searchParams.delete("limit");
    url.searchParams.delete("offset");
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

async function traerTexto(url, opciones = {}) {
  const respuesta = await fetch(url, { cache: "no-cache", ...opciones });
  if (!respuesta.ok) throw new Error(`Respuesta HTTP ${respuesta.status}`);
  return respuesta.text();
}

/* Cabeceras del visitante, según el TIPO admitido. Una clave sb_publishable_ NO es un JWT: va
   solo en «apikey» (como Bearer, el servidor intentaría leerla como un token). Una clave anon
   antigua (JWT con role anon) va también como Bearer. Una clave rechazada no va en ninguna.
   Nunca se envía la sesión del panel: la tienda no la lee. */
function cabecerasPublicas() {
  const clave = CONFIG.catalogoClave;
  if (!clave || CONFIG.claveRechazada) return {};
  if (CONFIG.tipoClave === "publicable") return { apikey: clave };
  if (CONFIG.tipoClave === "jwt-anon") return { apikey: clave, Authorization: `Bearer ${clave}` };
  return {};
}

// Todas las páginas de la vista. Una página incompleta es la última.
async function traerCatalogoPublico(base) {
  const productos = [];
  for (let pagina = 0; pagina < CONFIG.paginasMaximas; pagina += 1) {
    const url = new URL(base.href);
    url.searchParams.set("limit", String(CONFIG.filasPorPagina));
    url.searchParams.set("offset", String(pagina * CONFIG.filasPorPagina));
    const datos = JSON.parse(await traerTexto(url.href, { headers: cabecerasPublicas(), credentials: "omit" }));
    if (!Array.isArray(datos)) throw new Error("La vista del catálogo no devolvió una lista.");
    productos.push(...datos);
    if (datos.length < CONFIG.filasPorPagina) return productos;
  }
  throw new Error("El catálogo tiene más páginas de las previstas.");
}

/* ---------- Etapa 24: vencimiento de las publicaciones ----------
   El servidor es la autoridad: catalogo_publico ya no devuelve una publicación vencida. Aquí solo se cubre lo que
   está en pantalla o en la caché: se calcula la hora del servidor (desfase con este dispositivo, medido en cada
   consulta) y, al llegar la fecha límite más próxima, se vuelve a consultar. Sin conexión, el catálogo guardado
   tampoco presenta como vigente lo que ya venció. */
const instanteValido = (valor) => {
  if (typeof valor !== "string" || !valor) return null;
  const ms = Date.parse(valor);
  return Number.isFinite(ms) ? ms : null;
};
const horaServidor = () => Date.now() + (estado.desfaseServidor || 0);
const publicacionVencida = (bruto, ahora) => {
  const hasta = instanteValido(bruto?.publicadoHasta);
  return hasta !== null && hasta <= ahora;
};
// Desfase entre la hora del servidor y la de este dispositivo. Si la base aún no tiene la función, se usa el reloj local.
async function medirDesfase(base) {
  try {
    const url = new URL("/rest/v1/rpc/fn_hora_servidor", base.origin);
    const inicio = Date.now();
    const respuesta = await fetch(url.href, { method: "POST", cache: "no-store", credentials: "omit", headers: { ...cabecerasPublicas(), "Content-Type": "application/json" }, body: "{}" });
    if (!respuesta.ok) return null;
    const servidor = instanteValido(JSON.parse(await respuesta.text()));
    if (servidor === null) return null;
    return servidor - Math.round((inicio + Date.now()) / 2);
  } catch { return null; }
}
let temporizadorVencimiento = 0;
let proximoVencimiento = null;
// Programa una nueva consulta al servidor para la fecha límite más próxima de lo que está a la vista.
function programarVencimiento() {
  clearTimeout(temporizadorVencimiento);
  const ahora = horaServidor();
  const proximas = estado.productos.map((producto) => producto.publicadoHasta).filter((hasta) => hasta !== null && hasta > ahora);
  proximoVencimiento = proximas.length ? Math.min(...proximas) : null;
  if (proximoVencimiento === null) return;
  // setTimeout no admite más de ~24,8 días: se reprograma al llegar.
  const espera = Math.min(proximoVencimiento - ahora + 250, 2 ** 31 - 1);
  temporizadorVencimiento = setTimeout(alVencer, Math.max(0, espera));
}
async function alVencer() {
  if (proximoVencimiento !== null && horaServidor() < proximoVencimiento) { programarVencimiento(); return; }
  await refrescarCatalogo();
  programarVencimiento();
}
// Una pestaña en segundo plano puede retrasar sus temporizadores: al volver se comprueba.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && estado.catalogoListo && proximoVencimiento !== null && horaServidor() >= proximoVencimiento) alVencer();
});

function guardarCacheCatalogo(proyecto, productos) {
  try {
    localStorage.setItem(CONFIG.claveCache, JSON.stringify({ formato: CONFIG.formatoCache, proyecto, fecha: Date.now(), desfase: estado.desfaseServidor || 0, productos }));
  } catch { /* sin espacio o sin permiso: no habrá respaldo en este navegador */ }
}

// Solo una caché del MISMO proyecto y del formato actual, con datos que vinieron de Supabase.
function leerCacheCatalogo(proyecto) {
  try {
    const guardado = JSON.parse(localStorage.getItem(CONFIG.claveCache) || "null");
    const valida = guardado && guardado.formato === CONFIG.formatoCache && guardado.proyecto === proyecto
      && Array.isArray(guardado.productos) && Number.isFinite(guardado.fecha);
    return valida ? guardado : null;
  } catch { return null; }
}

// La caché anterior a la etapa 16 no decía de dónde venía (pudo guardar los ejemplos): se retira.
function descartarCacheAnterior() {
  try { if (CONFIG.claveCacheAnterior) localStorage.removeItem(CONFIG.claveCacheAnterior); } catch { /* sin almacenamiento */ }
}

async function leerFuente() {
  // El modo de prueba no toca Supabase: su catálogo ficticio es siempre local y válido.
  if (MODO_PRUEBA) return { texto: await traerTexto(CONFIG.datosPruebaUrl), respaldo: null };
  descartarCacheAnterior();
  const base = urlCatalogoValida();

  // Una clave secreta en el navegador es un error grave de publicación. No se contacta
  // con Supabase y la tienda queda en modo consulta, también en desarrollo, para que se vea.
  // El aviso nombra el TIPO de clave, jamás su valor.
  if (CONFIG.claveRechazada) {
    console.warn(CONFIG.claveSecreta
      ? `Gama & Talla: la clave de Supabase declarada es SECRETA (${CONFIG.claveRechazada}) y se ha rechazado. Nunca debe estar en el navegador: revócala en Supabase y usa la clave publicable. La tienda queda en modo consulta.`
      : `Gama & Talla: la clave de Supabase declarada no es una clave publicable admitida (${CONFIG.claveRechazada}) y se ha rechazado. Usa la clave publicable (sb_publishable_…). La tienda queda en modo consulta.`);
    return leerRespaldo(base?.origin, "clave-rechazada");
  }

  if (!base) {
    // Sin configuración o con una URL inválida. En desarrollo se ven los EJEMPLOS del JSON;
    // en producción no hay catálogo que mostrar.
    if (esEntornoDePruebas()) return { texto: await traerTexto(CONFIG.datosUrl), respaldo: null };
    const motivo = CONFIG.catalogoUrl ? "configuracion-invalida" : "sin-configuracion";
    console.warn(`Gama & Talla: ${motivo}. La tienda no puede mostrar el catálogo.`);
    return { texto: "[]", respaldo: { motivo, desde: null }, sinCatalogo: true };
  }

  try {
    const [productos, desfase] = await Promise.all([traerCatalogoPublico(base), medirDesfase(base)]);
    if (desfase !== null) estado.desfaseServidor = desfase;
    guardarCacheCatalogo(base.origin, productos);
    return { texto: JSON.stringify(productos), respaldo: null, proyecto: base.origin, desde: Date.now() };
  } catch (error) {
    console.warn("Gama & Talla: no pudimos leer el catálogo. Se usa el último guardado, si lo hay, en modo consulta.", error);
    return leerRespaldo(base.origin, "conexion");
  }
}

/* Modo consulta: el último catálogo REAL de este proyecto. Puede estar guardado en este
   navegador (caché) o, si no se pudo guardar (cuota llena, almacenamiento bloqueado), seguir en
   la memoria de esta página: se usa el más reciente. Sin ninguno de los dos no hay nada que
   mostrar: los ejemplos del JSON no sustituyen al catálogo real. */
function leerRespaldo(proyecto, motivo) {
  const cache = proyecto ? leerCacheCatalogo(proyecto) : null;
  const memoria = proyecto && estado.catalogoListo && estado.proyectoDatos === proyecto && estado.firmaDatos
    ? { texto: estado.firmaDatos, desde: estado.datosDesde || null } : null;
  if (memoria && (!cache || (memoria.desde || 0) >= cache.fecha)) {
    return { texto: memoria.texto, respaldo: { motivo: "memoria", desde: memoria.desde }, proyecto, desde: memoria.desde };
  }
  if (cache) {
    // Sin conexión, el desfase más reciente conocido es el de la caché (si en esta página no se midió otro).
    if (!estado.desfaseServidor && Number.isFinite(cache.desfase)) estado.desfaseServidor = cache.desfase;
    return { texto: JSON.stringify(cache.productos), respaldo: { motivo: "cache", desde: cache.fecha }, proyecto, desde: cache.fecha };
  }
  return { texto: "[]", respaldo: { motivo, desde: null }, sinCatalogo: true };
}

async function leerCatalogo() {
  const fuente = await leerFuente();
  if (fuente.sinCatalogo) {
    const error = new Error("No hay un catálogo real que mostrar.");
    error.motivo = fuente.respaldo?.motivo || "conexion";
    throw error;
  }
  return construirCatalogo(fuente);
}

// Del texto de una fuente al catálogo normalizado. `guias` se reutiliza al degradar.
async function construirCatalogo(fuente, guias = null) {
  const datos = JSON.parse(fuente.texto);
  const lista = Array.isArray(datos) ? datos : datos?.productos;
  if (!Array.isArray(lista)) throw new Error("El JSON no contiene una lista de productos.");
  // Debe quedar puesto ANTES de normalizar: decide si alguna talla puede ser DISPONIBLE.
  modoRespaldoActivo = Boolean(fuente.respaldo);
  // 24: una publicación vencida no se presenta, venga de la consulta, de la memoria o de la caché.
  const ahora = horaServidor();
  const vencidas = lista.filter((bruto) => publicacionVencida(bruto, ahora));
  const vigentes = vencidas.length ? lista.filter((bruto) => !vencidas.includes(bruto)) : lista;
  const productos = vigentes.map((bruto, indice) => normalizarProducto(bruto, indice)).filter(Boolean);
  modoRespaldoActivo = false;
  const conflictos = asignarClaves(productos);
  return {
    firma: fuente.texto,
    vencidas: vencidas.map((bruto) => String(bruto.id)).sort().join("|"),
    respaldo: fuente.respaldo,
    proyecto: fuente.proyecto || null,
    desde: fuente.desde || null,
    productos,
    conflictos,
    identificadoresV2: identificadoresV2(lista, productos),
    guias: guias || await leerGuias()
  };
}

function aplicarCatalogo(catalogo) {
  const cambio = catalogo.firma !== estado.firmaDatos || Boolean(catalogo.respaldo) !== Boolean(estado.respaldo)
    || (catalogo.vencidas || "") !== (estado.vencidas || "");
  estado.vencidas = catalogo.vencidas || "";
  estado.respaldo = catalogo.respaldo || null;
  estado.firmaDatos = catalogo.firma;
  estado.proyectoDatos = catalogo.proyecto;
  estado.datosDesde = catalogo.desde;
  estado.productos = catalogo.productos;
  estado.guias = catalogo.guias;
  estado.identificadoresV2 = catalogo.identificadoresV2;
  if (cambio && catalogo.conflictos.length) {
    // Informativo: las referencias repetidas no se renombran; se distinguen por su foto principal.
    console.info(`Gama & Talla: ${catalogo.conflictos.length} referencias se repiten en el catálogo y se distinguen por su foto principal:`,
      catalogo.conflictos.map((c) => `${c.referencia} (${c.registros} registros${c.mismosDatos ? "" : ", con datos distintos"})`).join(", "));
  }
  estado.conflictos = catalogo.conflictos;
  estado.catalogoListo = true;
  pintarAvisoRespaldo();
  if (cambio) {
    estado.productosVisibles = 12;
    estado.firmaVistaCatalogo = "";
  }
  return cambio;
}

async function cargarProductos() {
  if (estado.cargando) return;
  estado.cargando = true;
  mostrarCarga();
  try {
    aplicarCatalogo(await leerCatalogo());
    programarVencimiento();
    prepararCarrito();
    construirFiltros();
    renderizarCatalogo();
    validarCarrito(false);
    if (MODO_PRUEBA) mostrarAvisoPrueba();
  } catch (error) {
    // Ya había un catálogo: no se pierde, pero deja de darse por verificado.
    if (estado.catalogoListo) { await degradarAConsulta(error); return; }
    actualizarContador("Catálogo no disponible");
    // El carrito no se toca: sus productos siguen guardados y se validan al volver la conexión.
    if (error?.motivo === "sin-configuracion" || error?.motivo === "configuracion-invalida" || error?.motivo === "clave-rechazada") {
      // Un problema de publicación, no del visitante: el detalle técnico ya está en la consola.
      mostrarEstado({
        titulo: "El catálogo no está disponible en este momento",
        mensaje: "Escríbenos por WhatsApp para consultar modelos, precios y tallas mientras lo resolvemos."
      });
      return;
    }
    if (!error?.motivo) console.error("No se pudo cargar el catálogo:", error);
    mostrarEstado({
      titulo: "No pudimos cargar las zapatillas",
      mensaje: window.location.protocol === "file:" ? "Abre la página con Live Server en Visual Studio Code. El navegador bloquea la lectura del JSON al abrir el HTML directamente." : "No pudimos conectar con el catálogo. Comprueba tu conexión e inténtalo de nuevo.",
      textoBoton: "Reintentar",
      accion: "reintentar"
    });
  } finally {
    estado.cargando = false;
  }
}

/* Modo consulta: el visitante debe saber que ni los precios ni la disponibilidad
   están verificados. Se coloca arriba del todo, no sobre el contenido. */
function pintarAvisoRespaldo() {
  const existente = $("#aviso-respaldo");
  if (!estado.respaldo) { existente?.remove(); return; }
  const cuando = estado.respaldo.desde
    ? ` Última información del ${new Date(estado.respaldo.desde).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}.`
    : "";
  const texto = `Modo consulta: no pudimos verificar precios ni disponibilidad.${cuando} Confírmalos por WhatsApp antes de comprar.`;
  // El motivo técnico queda en la consola, para quien publica; el cliente solo ve el aviso.
  if (!$("#aviso-respaldo")) console.info(`Gama & Talla: modo consulta (${estado.respaldo.motivo}).`);
  if (existente) { $(".aviso-respaldo-texto", existente).textContent = texto; return; }
  const aviso = crearElemento("div", "aviso-respaldo");
  aviso.id = "aviso-respaldo";
  aviso.setAttribute("role", "status");
  aviso.append(crearIcono("icono-info"), crearElemento("span", "aviso-respaldo-texto", texto));
  $("#contenido")?.prepend(aviso);
}

// Modo de prueba: un aviso visible deja claro que el catálogo es ficticio.
function mostrarAvisoPrueba() {
  if ($("#aviso-prueba")) return;
  const aviso = crearElemento("p", "aviso-prueba", "Modo de prueba: catálogo ficticio para revisar variantes de color. No son productos reales.");
  aviso.id = "aviso-prueba";
  aviso.setAttribute("role", "note");
  $("#catalogo .seccion-encabezado")?.after(aviso);
}

async function refrescarCatalogo() {
  try {
    const cambio = aplicarCatalogo(await leerCatalogo());
    programarVencimiento();
    prepararCarrito();
    if (cambio) {
      construirFiltros();
      renderizarCatalogo();
      validarCarrito(false);
      // La ficha abierta se pone al día sin cerrarse ni perder la galería.
      refrescarDisponibilidadDetalle();
    }
    return true;
  } catch (error) {
    if (!estado.catalogoListo) { console.warn("No se pudo actualizar el catálogo:", error); return false; }
    // Un fallo de actualización nunca deja como confirmada la disponibilidad anterior.
    await degradarAConsulta(error);
    return true;
  }
}

/* Un fallo después de haber cargado. El catálogo que está en pantalla es real, pero ya no está
   verificado: se vuelve a normalizar en MODO CONSULTA (todas las tallas por revisar; se puede
   consultar, no pedir). Si ni eso fuera posible, se bloquean los pedidos sobre lo que hay.
   Nunca se cargan los ejemplos del JSON ni se retira nada del carrito. */
async function degradarAConsulta(motivo) {
  console.warn("Gama & Talla: no se pudo actualizar el catálogo. Se muestra el último en modo consulta.", motivo);
  if (!estado.respaldo) {
    try {
      aplicarCatalogo(await construirCatalogo({
        texto: estado.firmaDatos,
        respaldo: { motivo: "memoria", desde: estado.datosDesde || null },
        proyecto: estado.proyectoDatos,
        desde: estado.datosDesde
      }, estado.guias));
    } catch {
      bloquearPedidos();
    }
  }
  estado.firmaVistaCatalogo = "";
  prepararCarrito();
  construirFiltros();
  renderizarCatalogo();
  validarCarrito(false);
  refrescarDisponibilidadDetalle();
  if (carritoDialogo()?.open) renderizarCarrito();
}

// Último recurso: ninguna talla queda comprable; lo que había se puede consultar.
function bloquearPedidos() {
  estado.respaldo = { motivo: "sin-verificar", desde: null };
  for (const producto of estado.productos) {
    for (const variante of producto.variantes) {
      Object.keys(variante.estadosTalla).forEach((talla) => { variante.estadosTalla[talla] = POR_REVISAR; });
      variante.tallasPorRevisar = [...variante.tallasOfrecidas];
      variante.tallasDisponibles = [];
      variante.disponible = false;
    }
    producto.tallasPorRevisar = [...(producto.tallasOfrecidas || [])];
    producto.tallasDisponibles = [];
  }
  pintarAvisoRespaldo();
}

const valoresUnicos = (campo) => [...new Set(estado.productos.map((producto) => producto[campo]).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));

// Opción de marca o categoría: marca de selección, nombre y cantidad de resultados.
function crearOpcion(tipo, valor, texto) {
  const opcion = crearBoton("opcion", [crearIcono("icono-tilde"), crearElemento("span", "opcion-texto", texto), crearElemento("span", "opcion-cantidad")], { filtro: tipo, valor });
  opcion.setAttribute("aria-pressed", "false");
  return opcion;
}

function crearOpcionTalla(valor) {
  const opcion = crearBoton(`opcion-talla${valor === TODOS ? " opcion-talla-todas" : ""}`, valor === TODOS ? "Todas" : valor, { filtro: "talla", valor });
  opcion.setAttribute("aria-pressed", "false");
  if (valor !== TODOS) opcion.setAttribute("aria-label", `Talla EU ${valor}`);
  return opcion;
}

function construirFiltros() {
  const marcas = valoresUnicos("marca");
  const categorias = valoresUnicos("categoria");
  const tallas = tallasCatalogo();
  const grupo = $("#filtros");
  if (grupo) grupo.hidden = estado.productos.length === 0;

  // Las mismas opciones viven en los paneles de escritorio y en la hoja de celular;
  // sincronizarFiltros() mantiene ambas copias al día.
  const opcionesMarca = () => [TODOS, ...marcas].map((marca) => crearOpcion("marca", marca, marca === TODOS ? "Todas las marcas" : textoFiltro(marca)));
  const opcionesCategoria = () => [TODOS, ...categorias].map((categoria) => crearOpcion("categoria", categoria, categoria === TODOS ? "Todas las categorías" : textoFiltro(categoria)));
  const opcionesTalla = () => [TODOS, ...tallas].map(crearOpcionTalla);
  $("#filtro-marca")?.replaceChildren(...opcionesMarca());
  $("#hoja-marca")?.replaceChildren(...opcionesMarca());
  $("#filtro-categoria")?.replaceChildren(...opcionesCategoria());
  $("#hoja-categoria")?.replaceChildren(...opcionesCategoria());
  $("#filtro-talla")?.replaceChildren(...opcionesTalla());
  $("#hoja-talla")?.replaceChildren(...opcionesTalla());
  // Público (16.3, 17 con Unisex): solo aparece cuando al menos un producto está clasificado.
  // «Todos» incluye los heredados sin clasificar; cada opción filtra por su clasificación exacta.
  const opcionesPublico = () => [[TODOS, "Todos"], ...Object.entries(PUBLICOS)].map(([valor, texto]) => crearOpcion("publico", valor, textoFiltro(texto)));
  $("#filtro-publico")?.replaceChildren(...opcionesPublico());
  $("#hoja-publico")?.replaceChildren(...opcionesPublico());
  const hayPublico = estado.productos.some((producto) => producto.publico);
  for (const id of ["#campo-publico", "#hoja-grupo-publico"]) { const nodo = $(id); if (nodo) nodo.hidden = !hayPublico; }
  if (!hayPublico) estado.publico = TODOS;

  const hayNuevos = estado.productos.some((producto) => producto.nuevoIngreso);
  const chipNuevos = $("#chip-nuevos");
  if (chipNuevos) chipNuevos.hidden = !hayNuevos;
  const grupoNuevos = $("#hoja-grupo-nuevos");
  if (grupoNuevos) grupoNuevos.hidden = !hayNuevos;
  if (!hayNuevos) estado.soloNuevos = false;
  if (!marcas.includes(estado.marca)) estado.marca = TODOS;
  if (!categorias.includes(estado.categoria)) estado.categoria = TODOS;
  if (!tallas.includes(estado.talla)) estado.talla = TODOS;
  actualizarPortada(tallas);
  sincronizarFiltros();
}

// Tallas EU con existencias en al menos un producto disponible.
function tallasCatalogo() {
  const tallas = new Set();
  estado.productos.forEach((producto) => {
    if (producto.ofrecida) producto.tallasOfrecidas.forEach((talla) => tallas.add(talla));
  });
  return [...tallas].sort(compararTallas);
}

// Selector «Tu talla EU», marcas y resumen de la etiqueta: todo sale del JSON.
function actualizarPortada(tallas) {
  const selector = $("#selector-talla");
  const opciones = $("#portada-tallas");
  if (selector && opciones) {
    selector.hidden = tallas.length === 0;
    opciones.replaceChildren(...tallas.map((talla) => {
      const boton = crearBoton("boton-talla", talla, { filtro: "talla", valor: talla, origen: "portada" });
      boton.setAttribute("aria-pressed", "false");
      boton.setAttribute("aria-label", `Talla EU ${talla}`);
      return boton;
    }));
  }

  const conteo = new Map();
  estado.productos.forEach((producto) => conteo.set(producto.marca, (conteo.get(producto.marca) || 0) + 1));
  const marcas = [...conteo.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
    .map(([marca]) => textoMarca(marca));
  const textoMarcas = $("[data-marcas-portada]");
  if (textoMarcas && marcas.length) {
    textoMarcas.textContent = marcas.length > 4 ? `${marcas.slice(0, 4).join(", ")} y más` : unirConY(marcas);
  }

  const etiqueta = $("#etiqueta-caja");
  if (!etiqueta) return;
  etiqueta.hidden = estado.productos.length === 0;
  const resumen = {
    productos: String(estado.productos.length),
    marcas: String(conteo.size),
    tallas: tallas.length > 1 ? `${tallas[0]}–${tallas[tallas.length - 1]}` : (tallas[0] || "—")
  };
  $$("[data-resumen]", etiqueta).forEach((nodo) => { nodo.textContent = resumen[nodo.dataset.resumen] ?? "—"; });
}

function irAlCatalogo() {
  $("#catalogo")?.scrollIntoView({ behavior: animacionReducida() ? "auto" : "smooth", block: "start" });
  $("#titulo-catalogo")?.focus({ preventScroll: true });
}

function sincronizarFiltros() {
  $$('[data-filtro]').forEach((boton) => {
    const tipo = boton.dataset.filtro;
    const valor = boton.dataset.valor;
    const activo = tipo === "marca" ? valor === estado.marca
      : tipo === "categoria" ? valor === estado.categoria
        : tipo === "talla" ? valor === estado.talla
          : tipo === "publico" ? valor === estado.publico
            : tipo === "nuevos" ? estado.soloNuevos : false;
    boton.setAttribute("aria-pressed", String(activo));
    boton.classList.toggle("activo", activo);
  });
  const hayFiltros = Boolean(estado.busqueda.trim()) || estado.marca !== TODOS || estado.categoria !== TODOS || estado.talla !== TODOS || estado.publico !== TODOS || estado.soloNuevos;
  const limpiar = $("#limpiar-filtros");
  if (limpiar) limpiar.hidden = !hayFiltros;

  // Valor visible de cada campo de escritorio y marca de campo activo.
  const valores = {
    marca: estado.marca === TODOS ? "Todas" : textoFiltro(estado.marca),
    categoria: estado.categoria === TODOS ? "Todas" : textoFiltro(estado.categoria),
    talla: estado.talla === TODOS ? "Todas" : `EU ${estado.talla}`,
    publico: estado.publico === TODOS ? "Todos" : textoFiltro(etiquetaPublico(estado.publico))
  };
  $$("[data-valor-campo]").forEach((nodo) => { nodo.textContent = valores[nodo.dataset.valorCampo]; });
  $$(".campo[data-campo]").forEach((campo) => campo.toggleAttribute("data-activo", estado[campo.dataset.campo] !== TODOS));

  // Cuántos productos daría cada opción manteniendo los demás criterios.
  $$(".opcion[data-filtro], .opcion-talla[data-filtro]").forEach((opcion) => {
    const { filtro, valor } = opcion.dataset;
    if (filtro === "nuevos") return;
    const cantidad = contarCon({ [filtro]: valor });
    opcion.classList.toggle("sin-resultados", cantidad === 0);
    $(".opcion-cantidad", opcion)?.replaceChildren(String(cantidad), crearElemento("span", "sr-only", cantidad === 1 ? " producto" : " productos"));
  });

  // Resumen del acceso móvil y botón de la hoja con el total en vivo.
  const activos = [estado.marca !== TODOS, estado.categoria !== TODOS, estado.talla !== TODOS, estado.publico !== TODOS, estado.soloNuevos].filter(Boolean).length;
  const resumen = $("#resumen-filtros");
  if (resumen) resumen.textContent = activos ? `${activos} ${activos === 1 ? "activo" : "activos"}` : "Ninguno";
  $("#abrir-filtros")?.toggleAttribute("data-activo", activos > 0);
  const aplicar = $("#hoja-aplicar");
  if (aplicar) {
    const total = estado.catalogoListo ? filtrarProductos().length : 0;
    aplicar.textContent = total ? `Ver ${total} ${total === 1 ? "producto" : "productos"}` : "Sin resultados";
  }
  renderizarFiltrosActivos();
}

// Fichas de los criterios aplicados; cada una se quita por separado.
function renderizarFiltrosActivos() {
  const lista = $("#filtros-activos");
  if (!lista) return;
  const busqueda = estado.busqueda.trim();
  const activos = [
    busqueda && ["busqueda", "Búsqueda", `“${busqueda}”`],
    estado.marca !== TODOS && ["marca", "Marca", textoFiltro(estado.marca)],
    estado.categoria !== TODOS && ["categoria", "Categoría", textoFiltro(estado.categoria)],
    estado.talla !== TODOS && ["talla", "Talla", `EU ${estado.talla}`],
    estado.publico !== TODOS && ["publico", "Público", textoFiltro(etiquetaPublico(estado.publico))],
    estado.soloNuevos && ["nuevos", "Novedades", "Solo nuevos"]
  ].filter(Boolean);
  lista.replaceChildren(...activos.map(([tipo, etiqueta, valor]) => {
    const item = crearElemento("li");
    const boton = crearBoton("filtro-activo", [crearElemento("span", "filtro-activo-tipo", etiqueta), crearElemento("span", "filtro-activo-valor", valor), crearIcono("icono-cerrar")], { quitar: tipo });
    boton.setAttribute("aria-label", `Quitar ${etiqueta.toLowerCase()}: ${valor}`);
    item.append(boton);
    return item;
  }));
  lista.hidden = activos.length === 0;
}

// Aplica búsqueda y filtros con los criterios dados (por defecto, el estado actual).
function filtrarProductos(criterios = estado) {
  const terminos = normalizarTexto(criterios.busqueda).split(/\s+/).filter(Boolean);
  return estado.productos.filter((producto) =>
    (criterios.marca === TODOS || producto.marca === criterios.marca)
    && (criterios.categoria === TODOS || producto.categoria === criterios.categoria)
    && (!criterios.soloNuevos || producto.nuevoIngreso)
    && (!criterios.publico || criterios.publico === TODOS || producto.publico === criterios.publico)
    && (criterios.talla === TODOS || (producto.ofrecida && producto.tallasOfrecidas.includes(criterios.talla)))
    && terminos.every((termino) => producto.textoBusqueda.includes(termino)));
}

const contarCon = (cambio) => filtrarProductos({ ...estado, ...cambio }).length;

function productosFiltrados() {
  return filtrarProductos().sort(ordenadores[estado.orden] || ordenadores.destacados);
}

function limpiarFiltros({ conservarBusqueda = false } = {}) {
  if (!conservarBusqueda) {
    estado.busqueda = "";
    if ($("#buscar")) $("#buscar").value = "";
  }
  estado.marca = TODOS;
  estado.categoria = TODOS;
  estado.talla = TODOS;
  estado.publico = TODOS;
  estado.soloNuevos = false;
  renderizarCatalogo();
}

function firmaFiltrosCatalogo() {
  return [
    normalizarTexto(estado.busqueda),
    estado.marca,
    estado.categoria,
    estado.talla,
    estado.publico,
    estado.soloNuevos ? "1" : "0",
    estado.orden
  ].join("¦");
}

function actualizarPaginacionCatalogo(total, visibles) {
  const contenedor = $("#catalogo-paginacion");
  const boton = $("#mostrar-mas");
  const etiqueta = boton?.querySelector("span");
  const ayuda = $("#catalogo-paginacion-ayuda");
  const progreso = $("#paginacion-progreso-barra");
  if (!contenedor || !boton || !etiqueta) return;

  // El control se mantiene visible al llegar al final para poder retroceder un grupo.
  if (total <= 12) {
    contenedor.hidden = true;
    return;
  }

  contenedor.hidden = false;
  const restantes = Math.max(0, total - visibles);
  const mostrarMenos = restantes === 0;
  boton.classList.toggle("boton-mostrar-mas--menos", mostrarMenos);
  etiqueta.textContent = mostrarMenos ? "Mostrar menos" : "Mostrar más";
  boton.setAttribute(
    "aria-label",
    mostrarMenos ? "Mostrar el grupo anterior de zapatillas" : `Mostrar ${Math.min(12, restantes)} productos más`
  );
  if (progreso) progreso.style.transform = `scaleX(${total ? visibles / total : 0})`;

  if (ayuda) {
    ayuda.textContent = mostrarMenos
      ? `Estás viendo los ${total} productos`
      : `Viendo ${visibles} de ${total} · ${restantes} ${restantes === 1 ? "zapatilla más" : "zapatillas más"}`;
  }
}

function renderizarCatalogo() {
  sincronizarFiltros();
  const contenedor = grilla();
  if (!contenedor) return;

  // Cada cambio de búsqueda, filtro u orden inicia de nuevo desde las primeras 12 tarjetas.
  const firmaActual = firmaFiltrosCatalogo();
  if (firmaActual !== estado.firmaVistaCatalogo) {
    estado.firmaVistaCatalogo = firmaActual;
    estado.productosVisibles = 12;
  }

  if (!estado.productos.length) {
    actualizarContador("0 productos");
    actualizarPaginacionCatalogo(0, 0);
    mostrarEstado({ titulo: "Aún no hay productos", mensaje: "Pronto publicaremos nuestro catálogo. Escríbenos por WhatsApp para consultar modelos y tallas." });
    return;
  }

  const lista = productosFiltrados();
  if (!lista.length) {
    actualizarContador("0 productos");
    actualizarPaginacionCatalogo(0, 0);
    mostrarEstado({ titulo: "No encontramos zapatillas", mensaje: "Prueba con otra búsqueda o elimina algunos filtros.", textoBoton: "Limpiar filtros", accion: "limpiar" });
    return;
  }

  const cantidadVisible = Math.min(estado.productosVisibles, lista.length);
  const productosParaMostrar = lista.slice(0, cantidadVisible);
  if (cantidadVisible < lista.length) {
    actualizarContador(`Mostrando ${cantidadVisible} de ${lista.length} productos`);
  } else {
    actualizarContador(lista.length === estado.productos.length
      ? `${lista.length} ${lista.length === 1 ? "producto" : "productos"}`
      : `${lista.length} de ${estado.productos.length} productos`);
  }

  // Solo las tarjetas que llegan con «Mostrar más» entran con una animación escalonada.
  const animarDesde = estado.animarDesde;
  estado.animarDesde = null;
  const fragmento = document.createDocumentFragment();
  productosParaMostrar.forEach((producto, indice) => {
    const tarjeta = crearTarjeta(producto, indice);
    if (animarDesde !== null && indice >= animarDesde) {
      tarjeta.classList.add("tarjeta-entrante");
      tarjeta.style.setProperty("--retardo", `${Math.min(indice - animarDesde, 8) * 40}ms`);
    }
    fragmento.append(tarjeta);
  });
  contenedor.replaceChildren(fragmento);
  contenedor.setAttribute("aria-busy", "false");
  actualizarPaginacionCatalogo(lista.length, cantidadVisible);
}

function crearImagenRuta(ruta, alt, { perezosa = true, prioridad = false } = {}) {
  const imagen = new Image(800, 800);
  // El navegador pospone las imágenes perezosas que están fuera de pantalla.
  imagen.loading = perezosa ? "lazy" : "eager";
  imagen.decoding = "async";
  imagen.setAttribute("fetchpriority", prioridad ? "high" : perezosa ? "low" : "auto");
  imagen.alt = alt;
  imagen.addEventListener("error", () => {
    if (imagen.dataset.respaldo === "true") return;
    imagen.dataset.respaldo = "true";
    imagen.src = CONFIG.imagenRespaldo;
  });
  imagen.src = ruta;
  return imagen;
}

function crearImagen(producto, { perezosa = true } = {}) {
  return crearImagenRuta(producto.imagen, `Zapatillas ${nombreCompleto(producto)}, color ${producto.color}`, { perezosa, prioridad: !perezosa });
}

// Insignia única por tarjeta. Prioridad: Agotado > descuento > Nuevo.
function crearInsignia(producto) {
  if (!producto.ofrecida) return crearElemento("span", "insignia-producto insignia-agotado", "Agotado");
  if (producto.descuento) {
    // Sello estrellado «SALE» + placa con el porcentaje (diseño original).
    const insignia = crearElemento("span", "insignia-producto insignia-descuento");
    const sello = crearElemento("span", "insignia-sello", "SALE");
    const porcentaje = crearElemento("span", "insignia-porcentaje", `-${producto.descuento}%`);
    sello.setAttribute("aria-hidden", "true");
    porcentaje.setAttribute("aria-hidden", "true");
    insignia.append(sello, porcentaje, crearElemento("span", "sr-only", `Oferta: descuento del ${producto.descuento} %`));
    return insignia;
  }
  if (producto.badge) return crearElemento("span", "insignia-producto insignia-nuevo", producto.badge);
  return null;
}

// Tira de tallas EU disponibles; la talla filtrada siempre queda visible y resaltada.
function crearTiraTallas(producto) {
  if (!producto.ofrecida) return crearElemento("p", "tarjeta-sin-tallas", "Sin tallas disponibles");
  const tallas = producto.tallasOfrecidas;
  let visibles = tallas.slice(0, MAX_TALLAS_TARJETA);
  if (estado.talla !== TODOS && tallas.includes(estado.talla) && !visibles.includes(estado.talla)) {
    visibles = [...visibles.slice(0, MAX_TALLAS_TARJETA - 1), estado.talla].sort(compararTallas);
  }
  const tira = crearElemento("div", "tarjeta-tallas");
  tira.append(crearElemento("span", "sr-only", `Tallas EU disponibles: ${tallas.join(", ")}`));
  visibles.forEach((talla) => {
    const pieza = crearElemento("span", `talla-mini${talla === estado.talla ? " es-tu-talla" : ""}`, talla);
    pieza.setAttribute("aria-hidden", "true");
    tira.append(pieza);
  });
  const restantes = tallas.length - visibles.length;
  if (restantes > 0) {
    const mas = crearElemento("span", "talla-mini tarjeta-tallas-mas", `+${restantes}`);
    mas.setAttribute("aria-hidden", "true");
    tira.append(mas);
  }
  return tira;
}

function crearTarjeta(producto, indiceVisible = 12) {
  const agotado = !producto.ofrecida;
  const tarjeta = crearElemento("article", `tarjeta${agotado ? " tarjeta-agotada" : ""}`);
  tarjeta.dataset.id = producto.clave;

  const media = crearElemento("div", "tarjeta-media");
  media.append(crearImagen(producto, { perezosa: indiceVisible >= 4 }));
  const insignia = crearInsignia(producto);
  if (insignia) media.append(insignia);
  // Añadido rápido con el color y la talla que se eligieron en el detalle.
  const elegida = seleccionRecordada(producto);
  if (elegida) {
    const color = producto.variantes.length > 1 ? ` · ${elegida.variante.etiqueta}` : "";
    const rapido = crearBoton("tarjeta-rapido", [crearIcono("icono-mas"), `EU ${elegida.talla}`], { accion: "rapido" });
    rapido.setAttribute("aria-label", `Añadir ${nombreCompleto(producto)}${color}, talla EU ${elegida.talla}, al carrito`);
    rapido.title = "Añadir al carrito con el color y la talla elegidos";
    media.append(rapido);
  }

  const cuerpo = crearElemento("div", "tarjeta-cuerpo");
  const nombre = crearElemento("h3", "tarjeta-nombre");
  nombre.append(crearElemento("span", "", producto.nombre));
  const precio = crearElemento("p", "tarjeta-precio");
  // Si los colores tienen precios distintos, se indica el menor («Desde»).
  precio.append(crearElemento("span", "precio-actual", producto.precioDesde && producto.precio > 0 ? `Desde ${formatearPrecio(producto.precio)}` : formatearPrecio(producto.precio)));
  if (producto.descuento) precio.append(crearElemento("del", "precio-anterior", formatearPrecio(producto.precioAnterior)));
  // «Ver detalles» es el único control de la tarjeta; su ::after la cubre entera,
  // así que la foto y el texto también lo activan (un solo botón, un solo evento).
  // El marco vive en una «caja» interior: el botón no puede posicionarse ni transformarse sin
  // encoger ese ::after. Encima va la capa de tinta (repite el texto por CSS, no en el DOM):
  // en reposo solo asoma su celda con la flecha; al activar se abre sobre toda la caja.
  const acciones = crearElemento("div", "tarjeta-acciones");
  const flecha = crearElemento("span", "tarjeta-enlace-flecha");
  flecha.setAttribute("aria-hidden", "true");
  const tinta = crearElemento("span", "tarjeta-enlace-tinta");
  tinta.setAttribute("aria-hidden", "true");
  tinta.dataset.texto = "Ver detalles";
  tinta.append(flecha);
  const caja = crearElemento("span", "tarjeta-enlace-caja");
  caja.append(crearElemento("span", "tarjeta-enlace-texto", "Ver detalles"), tinta);
  const detalles = crearBoton("tarjeta-enlace", caja, { accion: "detalles" });
  detalles.setAttribute("aria-label", `Ver detalles de ${nombreCompleto(producto)}`);
  acciones.append(detalles);
  // 17: marca · público (si está asignado) · recuento de colores (si hay más de uno), p. ej.
  // «NIKE · CABALLERO · 2 COLORES». La categoría ya no va en esta línea (sigue en la ficha y en el
  // filtro). Público y recuento nunca se recortan: si no caben, en celular pasan a una segunda
  // línea; solo la marca puede recortarse en una línea muy estrecha.
  const meta = crearElemento("p", "tarjeta-meta");
  meta.append(crearElemento("span", "tarjeta-meta-marca", textoMarca(producto.marca)));
  if (producto.publico) meta.append(crearElemento("span", "tarjeta-publico", ` · ${etiquetaPublico(producto.publico)}`));
  if (producto.variantes.length > 1) meta.append(crearElemento("span", "tarjeta-colores", ` · ${producto.variantes.length} colores`));
  cuerpo.append(meta, nombre, precio, crearTiraTallas(producto), acciones);
  if (producto.prueba) cuerpo.prepend(crearElemento("p", "sello sello-prueba", "Dato de prueba"));

  tarjeta.append(media, cuerpo);
  return tarjeta;
}

// Un toque rápido dura menos que la respuesta visual: la tinta se mantiene abierta un instante,
// mientras el detalle empieza a entrar, para que pulsar siempre se vea (también en celular).
function sostenerPulsacion(boton) {
  boton.dataset.pulsado = "";
  window.setTimeout(() => boton.removeAttribute("data-pulsado"), 420);
}

/* Con el dedo, :active no es fiable: cada navegador móvil lo activa a su manera y Safari en iOS
   ni siquiera lo aplica sin un oyente de toque. La respuesta se da aquí, al apoyar el dedo en
   cualquier punto de la tarjeta. Espera 70 ms porque un desplazamiento también empieza apoyando
   el dedo: si es eso, llega pointercancel antes y la tinta no llega a parpadear. */
const ESPERA_PULSACION_TACTIL = 70;
function iniciarPulsacionTactil() {
  const contenedor = grilla();
  if (!contenedor) return;
  let boton = null;
  let temporizador = 0;
  const soltar = () => {
    window.clearTimeout(temporizador);
    boton?.removeAttribute("data-pulsado");
    boton = null;
  };
  contenedor.addEventListener("pointerdown", (evento) => {
    if (evento.pointerType !== "touch") return;
    soltar();
    boton = evento.target.closest?.(".tarjeta-enlace") || null;
    if (boton) temporizador = window.setTimeout(() => { boton.dataset.pulsado = ""; }, ESPERA_PULSACION_TACTIL);
  }, { passive: true });
  contenedor.addEventListener("pointerup", soltar, { passive: true });
  contenedor.addEventListener("pointercancel", soltar, { passive: true });
}

// Sustituye solo la tarjeta afectada, sin volver a construir toda la grilla.
function actualizarTarjeta(clave) {
  const contenedor = grilla();
  const producto = productoPorClave(clave);
  const actual = contenedor && $(`.tarjeta[data-id="${CSS.escape(clave)}"]`, contenedor);
  if (!actual || !producto) return;
  const nueva = crearTarjeta(producto, [...contenedor.children].indexOf(actual));
  actual.replaceWith(nueva);
  // Si el detalle se abrió desde esta tarjeta, el foco debe volver a la versión nueva al cerrar.
  const dialogo = modalProducto();
  if (dialogo && actual.contains(origenesFoco.get(dialogo))) origenesFoco.set(dialogo, $(".tarjeta-enlace", nueva));
}

/* ---------- Diálogos y foco ---------- */
const origenesFoco = new WeakMap();
const modalProducto = () => $("#modal-producto");
const carritoDialogo = () => $("#carrito");

function abrirDialogo(dialogo, origen = document.activeElement) {
  if (!dialogo || dialogo.open) return;
  origenesFoco.set(dialogo, origen instanceof HTMLElement ? origen : null);
  cerrarMenu();
  dialogo.showModal();
  document.documentElement.classList.add("sin-desplazamiento");
}

function cerrarDialogo(dialogo) {
  if (dialogo?.open) dialogo.close();
}

function iniciarDialogos() {
  $$('dialog.modal').forEach((dialogo) => {
    dialogo.addEventListener("click", (evento) => {
      if (evento.target === dialogo || evento.target.closest("[data-cerrar]")) cerrarDialogo(dialogo);
    });
    dialogo.addEventListener("close", () => {
      if (dialogo === modalProducto()) cerrarDetalleLimpio();
      if (!$$("dialog.modal").some((otro) => otro.open)) document.documentElement.classList.remove("sin-desplazamiento");
      const origen = origenesFoco.get(dialogo);
      if (origen?.isConnected) origen.focus({ preventScroll: true });
    });
  });
}

/* ---------- Política de privacidad encima del pedido (17.7) ----------
   El texto vive UNA sola vez, en privacidad/index.html (bloque [data-politica-texto]); aquí se lee de esa
   misma página y se muestra en un diálogo apilado sobre el carrito, los datos de envío o «Pedir este par».
   Esos diálogos siguen debajo, intactos (campos, selección, casilla, desplazamiento). Abrirla o cerrarla
   nunca marca la autorización. El enlace conserva su href real a /privacidad/ como respaldo. */
let politicaNodos = null;

async function cargarPolitica() {
  if (politicaNodos) return politicaNodos;
  const opciones = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(12000) } : {};
  const respuesta = await fetch(POLITICA_PRIVACIDAD.ruta, opciones);
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  const documento = new DOMParser().parseFromString(await respuesta.text(), "text/html");
  const texto = documento.querySelector("[data-politica-texto]");
  if (!texto || !texto.childNodes.length) throw new Error("La página de la política no trae el texto");
  politicaNodos = [...texto.childNodes].map((nodo) => document.importNode(nodo, true));
  return politicaNodos;
}

async function pintarPolitica() {
  const cuerpo = $("#privacidad-dialogo-cuerpo");
  if (!cuerpo || cuerpo.dataset.listo === "1") return;
  const estado = (texto, reintentar = false) => {
    const caja = document.createElement("div");
    caja.className = "privacidad-dialogo-estado";
    caja.setAttribute("role", reintentar ? "alert" : "status");
    const p = document.createElement("p");
    p.textContent = texto;
    caja.append(p);
    if (reintentar) {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "boton boton-secundario";
      boton.dataset.politicaReintentar = "";
      boton.textContent = "Reintentar";
      caja.append(boton);
    }
    return caja;
  };
  cuerpo.replaceChildren(estado("Cargando la política…"));
  try {
    const nodos = await cargarPolitica();
    cuerpo.replaceChildren(...nodos.map((nodo) => nodo.cloneNode(true)));
    cuerpo.dataset.listo = "1";
  } catch {
    cuerpo.replaceChildren(estado("No pudimos cargar la política de privacidad. Tu pedido no cambió.", true));
    cuerpo.querySelector("[data-politica-reintentar]")?.focus({ preventScroll: true });
  }
}

function abrirPolitica(origen) {
  const dialogo = $("#dialogo-privacidad");
  if (!dialogo) return;
  const volver = $("#privacidad-dialogo-volver");
  if (volver) volver.textContent = origen.dataset.privacidad || "Volver";
  abrirDialogo(dialogo, origen);
  const cuerpo = $("#privacidad-dialogo-cuerpo");
  if (cuerpo) cuerpo.scrollTop = 0;
  $("#privacidad-dialogo-titulo")?.focus({ preventScroll: true });
  pintarPolitica();
}

function iniciarPolitica() {
  document.addEventListener("click", (evento) => {
    const enlace = evento.target instanceof Element ? evento.target.closest("a[data-privacidad]") : null;
    if (!enlace || evento.defaultPrevented || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
    if (!$("#dialogo-privacidad")) return;
    evento.preventDefault(); // sin pestaña nueva, sin recargar, sin cambiar la URL
    abrirPolitica(enlace);
  });
  $("#privacidad-dialogo-cuerpo")?.addEventListener("click", (evento) => {
    if (evento.target instanceof Element && evento.target.closest("[data-politica-reintentar]")) pintarPolitica();
  });
}

/* ---------- Variante y talla elegidas ---------- */
const varianteDe = (producto, id) => producto?.variantes.find((variante) => variante.id === id) || null;

// Estado de una talla concreta. AUSENTE = ya no figura en el catálogo.
function estadoTalla(producto, variante, talla) {
  if (!producto || !variante || !talla) return AUSENTE;
  return variante.estadosTalla?.[String(talla)] || AUSENTE;
}

// «Válida» = se puede comprar. Solo DISPONIBLE. Lo miran el carrito y la compra.
function tallaValida(producto, variante, talla) {
  return Boolean(variante?.disponible) && estadoTalla(producto, variante, talla) === DISPONIBLE;
}

// Sigue en el catálogo aunque su disponibilidad no esté confirmada.
function tallaOfrecida(producto, variante, talla) {
  const valor = estadoTalla(producto, variante, talla);
  return valor === DISPONIBLE || valor === POR_REVISAR;
}

// Selección recordada de un producto (color + talla), solo si sigue siendo válida.
function seleccionRecordada(producto) {
  const guardada = producto && estado.seleccion.get(producto.clave);
  const variante = varianteDe(producto, guardada?.variante);
  if (!variante || !tallaValida(producto, variante, guardada.talla)) return null;
  return { variante, talla: guardada.talla };
}

// Color con el que se abre el detalle: el último elegido; si hay un filtro de talla, uno que la tenga.
function varianteInicial(producto) {
  const recordada = varianteDe(producto, estado.seleccion.get(producto.clave)?.variante);
  if (recordada) return recordada;
  if (estado.talla !== TODOS) {
    const conTalla = producto.variantes.find((variante) => tallaValida(producto, variante, estado.talla));
    if (conTalla) return conTalla;
  }
  return varianteDe(producto, producto.principal) || producto.variantes[0];
}

function crearSelectorCantidad(valor, etiqueta, datos = {}, maximo = CONFIG.cantidadMaxima) {
  const grupo = crearElemento("div", "cantidad");
  grupo.setAttribute("role", "group");
  grupo.setAttribute("aria-label", etiqueta);
  const menos = crearBoton("cantidad-boton", crearIcono("icono-menos"), { ...datos, paso: "-1" });
  menos.disabled = valor <= 1;
  menos.setAttribute("aria-label", "Disminuir cantidad");
  const numero = crearElemento("output", "cantidad-valor", String(valor));
  numero.setAttribute("aria-live", "polite");
  const mas = crearBoton("cantidad-boton", crearIcono("icono-mas"), { ...datos, paso: "1" });
  mas.disabled = valor >= maximo;
  mas.setAttribute("aria-label", "Aumentar cantidad");
  grupo.append(menos, numero, mas);
  return grupo;
}

/* ---------- Detalle del producto ----------
   Se construye una vez al abrir y después solo se actualizan las partes que cambian:
   elegir talla o cantidad no reinicia la galería; cambiar de color sí la lleva a la primera foto. */
const enDetalle = (selector) => $(selector, modalProducto());
let observadorBarra = null;
let destinoGaleria = null;
let temporizadorGaleria = 0;
let ultimoAgregado = -Infinity; // sin añadidos previos: el primero nunca se toma por doble clic

function detalleActual() {
  const producto = estado.detalle && productoPorClave(estado.detalle.clave);
  const variante = varianteDe(producto, estado.detalle?.variante);
  return producto && variante ? { producto, variante } : null;
}

function anunciarDetalle(mensaje) {
  const nodo = enDetalle("#detalle-anuncio");
  if (!nodo) return;
  nodo.textContent = "";
  window.setTimeout(() => { nodo.textContent = mensaje; }, 30);
}

function mostrarAvisoDetalle(mensaje, tipo = "error") {
  const nodo = $("#detalle-aviso");
  if (!nodo) return;
  nodo.dataset.tipo = tipo;
  nodo.textContent = mensaje;
}

function crearBotonAgregar(clase) {
  const boton = crearBoton(clase, [crearIcono("icono-bolsa"), crearElemento("span", "boton-agregar-texto", "Añadir al carrito")], { accion: "agregar" });
  return boton;
}

/* Código de barras de la etiqueta de compra: Code 39 real de la referencia de la variante (no un
   dibujo): cambia con cada color, como en la caja. Cada carácter son 9 elementos alternos
   barra/espacio, de los que 3 son anchos (w = 3 módulos, n = 1), más un espacio entre caracteres. */
const CODE_39 = {
  0: "nnnwwnwnn", 1: "wnnwnnnnw", 2: "nnwwnnnnw", 3: "wnwwnnnnn", 4: "nnnwwnnnw", 5: "wnnwwnnnn", 6: "nnwwwnnnn", 7: "nnnwnnwnw", 8: "wnnwnnwnn", 9: "nnwwnnwnn",
  A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn", F: "nnwnwwnnn", G: "nnnnnwwnw", H: "wnnnnwwnn", I: "nnwnnwwnn", J: "nnnnwwwnn",
  K: "wnnnnnnww", L: "nnwnnnnww", M: "wnwnnnnwn", N: "nnnnwnnww", O: "wnnnwnnwn", P: "nnwnwnnwn", Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn",
  U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw", Y: "wwnnwnnnn", Z: "nwwnwnnnn", "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", "$": "nwnwnwnnn",
  "/": "nwnwnnnwn", "+": "nwnnnwnwn", "%": "nnnwnwnwn", "*": "nwnnwnwnn",
};

function crearCodigoBarras(referencia) {
  const texto = String(referencia || "").toUpperCase();
  // Una referencia que Code 39 no puede representar se queda sin barras antes que con unas falsas.
  if (!texto || [...texto].some((letra) => letra === "*" || !CODE_39[letra])) return null;
  let x = 0;
  let trazo = "";
  [...`*${texto}*`].forEach((letra) => {
    [...CODE_39[letra]].forEach((tipo, indice) => {
      const ancho = tipo === "w" ? 3 : 1;
      if (indice % 2 === 0) trazo += `M${x} 0h${ancho}v1h-${ancho}z`;
      x += ancho;
    });
    x += 1;
  });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${x - 1} 1`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const barras = document.createElementNS("http://www.w3.org/2000/svg", "path");
  barras.setAttribute("d", trazo);
  svg.append(barras);
  return svg;
}

function construirDetalle(producto) {
  const contenedor = $("#detalle-contenido");
  if (!contenedor) return;
  modalProducto().setAttribute("aria-label", `Detalles de ${nombreCompleto(producto)}`);

  /* Ruta superior: dónde está el cliente. Sigue visible al desplazar la ficha, así que nombra
     el modelo; marca y categoría van encima del nombre, no aquí. */
  const ruta = crearElemento("p", "detalle-ruta");
  ruta.append(...["Catálogo", producto.nombre].filter(Boolean).map((texto) => crearElemento("span", "", texto)));

  /* Galería: pista con desplazamiento nativo (scroll-snap), flechas, puntos y contador. */
  const galeria = crearElemento("section", "detalle-media galeria");
  galeria.setAttribute("aria-label", "Fotos del producto");
  const visor = crearElemento("div", "galeria-visor");
  const pista = crearElemento("ul", "galeria-pista");
  pista.tabIndex = 0;
  pista.setAttribute("aria-roledescription", "carrusel");
  const anterior = crearBoton("galeria-flecha galeria-anterior", crearIcono("icono-chevron"), { galeria: "-1" });
  anterior.setAttribute("aria-label", "Foto anterior");
  const siguiente = crearBoton("galeria-flecha galeria-siguiente", crearIcono("icono-chevron"), { galeria: "1" });
  siguiente.setAttribute("aria-label", "Foto siguiente");
  const sinStock = crearElemento("span", "etiqueta etiqueta-agotado", "Agotado");
  sinStock.hidden = true;
  visor.append(pista, anterior, siguiente, sinStock);
  const pie = crearElemento("div", "galeria-pie");
  const puntos = crearElemento("div", "galeria-puntos");
  puntos.setAttribute("role", "group");
  puntos.setAttribute("aria-label", "Elegir foto");
  const contador = crearElemento("p", "galeria-contador");
  contador.setAttribute("aria-hidden", "true");
  pie.append(puntos, contador);
  galeria.append(visor, pie);

  /* Información, en el orden de lectura de la ficha. */
  const info = crearElemento("div", "detalle-info");
  const cabecera = crearElemento("header", "detalle-cabecera");
  // Primer nivel: marca y categoría. Segundo nivel: el modelo, con todo el protagonismo.
  const identidad = crearElemento("p", "detalle-marca");
  identidad.append(crearElemento("span", "detalle-marca-nombre", textoMarca(producto.marca)));
  if (producto.categoria) identidad.append(` · ${producto.categoria}`);
  if (producto.publico) identidad.append(crearElemento("span", "detalle-publico", ` · ${etiquetaPublico(producto.publico)}`));
  const titulo = crearElemento("h2", "detalle-nombre", producto.nombre);
  titulo.id = "detalle-nombre";
  const precio = crearElemento("div", "detalle-precio detalle-precio-oferta");
  precio.id = "detalle-precio";
  cabecera.append(identidad, titulo, precio);
  if (producto.prueba) cabecera.prepend(crearElemento("p", "sello sello-prueba", "Dato de prueba · no es un producto real"));

  const colores = crearElemento("section", "detalle-bloque detalle-colores");
  const tituloColor = crearElemento("div", "detalle-bloque-titulo");
  const etiquetaColor = crearElemento("p", "detalle-etiqueta", "Color");
  etiquetaColor.id = "etiqueta-color";
  const valorColor = crearElemento("p", "detalle-valor");
  valorColor.id = "detalle-color";
  tituloColor.append(etiquetaColor, valorColor);
  const variantes = crearElemento("div", "variantes");
  variantes.setAttribute("role", "group");
  variantes.setAttribute("aria-labelledby", "etiqueta-color");
  /* 16.3: círculos de muestra (la galería grande sigue mostrando las fotos del color). Cada uno es
     un botón con el nombre del color y su estado; conserva el identificador de su variante. Con un
     solo color se nombra y se muestra su círculo, sin selector.
     18: cada color se muestra como lo eligió el panel, círculo o miniatura de su foto principal, y
     ambos pueden convivir en el mismo selector. */
  if (producto.variantes.length > 1) {
    variantes.classList.add("variantes-muestras");
    producto.variantes.forEach((variante) => {
      const nombreColor = `${variante.etiqueta}${variante.ofrecida ? "" : ", agotado"}`;
      const clase = `variante variante-muestra${variante.miniatura ? " variante-miniatura" : ""}`;
      const pieza = crearBoton(clase, muestraOMiniatura(variante), { variante: variante.id });
      pieza.setAttribute("aria-label", nombreColor);
      pieza.title = nombreColor;
      if (variante.distinguir) {
        const numero = crearElemento("span", "variante-numero", String(variante.numero));
        numero.setAttribute("aria-hidden", "true");
        pieza.append(numero);
      }
      pieza.classList.toggle("variante-agotada", !variante.ofrecida);
      variantes.append(pieza);
    });
    colores.append(tituloColor, variantes);
  } else {
    colores.classList.add("detalle-colores-unico");
    tituloColor.prepend(muestraOMiniatura(producto.variantes[0], "muestra-unica"));
    tituloColor.append(crearElemento("span", "variante-unica", producto.variantes[0].color ? "Único color" : "Única variante"));
    colores.append(tituloColor);
  }

  const tallas = crearElemento("section", "detalle-bloque detalle-tallas");
  const tituloTallas = crearElemento("div", "detalle-bloque-titulo detalle-tallas-titulo");
  const etiquetaTallas = crearElemento("p", "detalle-etiqueta", "Talla EU");
  etiquetaTallas.id = "etiqueta-tallas";
  const guia = crearBoton("boton-texto detalle-guia", "Guía de tallas", { abrirGuia: "", marcaGuia: producto.marca });
  guia.setAttribute("aria-haspopup", "dialog");
  tituloTallas.append(etiquetaTallas, guia);
  const rejilla = crearElemento("div", "tallas");
  rejilla.setAttribute("role", "group");
  rejilla.setAttribute("aria-labelledby", "etiqueta-tallas");
  const nota = crearElemento("p", "tallas-nota");
  tallas.append(tituloTallas, rejilla, nota);

  // Guía de equivalencias de la marca del producto; se pinta en pintarEquivalencias.
  const equivalencias = crearElemento("section", "equivalencias");
  equivalencias.setAttribute("aria-labelledby", "equivalencias-titulo");
  const aviso = crearElemento("p", "detalle-aviso");
  aviso.id = "detalle-aviso";
  aviso.setAttribute("role", "status");

  /* La etiqueta de compra: un solo objeto impreso, como la etiqueta de la caja. Arriba, los datos
     de la variante con su código de barras y, en su celda, la talla que elige el cliente;
     debajo, sin separación, las acciones. */
  const ficha = crearElemento("dl", "detalle-ficha");
  [["Referencia", "detalle-referencia"], ["Disponibilidad", "detalle-disponibilidad"]].forEach(([clave, id]) => {
    const fila = crearElemento("div");
    const valor = crearElemento("dd");
    valor.id = id;
    fila.append(crearElemento("dt", "", clave), valor);
    ficha.append(fila);
  });
  const datos = crearElemento("div", "compra-datos");
  datos.append(ficha, crearElemento("div", "compra-barras"));
  const celdaTalla = crearElemento("div", "compra-talla");
  const valorTalla = crearElemento("p", "compra-talla-valor");
  valorTalla.id = "detalle-talla";
  celdaTalla.append(crearElemento("p", "compra-talla-rotulo", "Talla EU"), valorTalla);
  const etiquetaCompra = crearElemento("div", "compra-etiqueta");
  etiquetaCompra.append(datos, celdaTalla);

  const acciones = crearElemento("div", "detalle-acciones");
  const compra = crearElemento("div", "detalle-compra");
  compra.append(crearSelectorCantidad(estado.detalle.cantidad, "Cantidad", { cantidadDetalle: "" }), crearBotonAgregar("boton boton-comprar boton-ancho boton-agregar"));
  const pedir = crearBoton("boton boton-whatsapp-suave boton-ancho", [crearIcono("icono-whatsapp-solido"), "Pedir este par por WhatsApp"], { accion: "pedir-ahora" });
  const agotadoColor = crearBoton("boton boton-claro boton-ancho detalle-sin-stock", "Este color está agotado");
  agotadoColor.disabled = true;
  acciones.append(etiquetaCompra, compra, pedir, agotadoColor);

  info.append(cabecera, colores, tallas, equivalencias, aviso, acciones);

  // «Sobre este modelo» solo con una descripción real del producto.
  if (producto.descripcion) {
    const descripcion = crearElemento("section", "detalle-bloque detalle-descripcion");
    const tituloDescripcion = crearElemento("h3", "detalle-etiqueta", "Sobre este modelo");
    tituloDescripcion.id = "detalle-sobre";
    const texto = crearElemento("p", "detalle-descripcion-texto", producto.descripcion);
    texto.id = "detalle-descripcion-texto";
    descripcion.setAttribute("aria-labelledby", "detalle-sobre");
    descripcion.append(tituloDescripcion, texto);
    if (producto.descripcion.length > 320) {
      texto.classList.add("recortada");
      const leer = crearBoton("boton-texto detalle-leer-mas", "Leer más", { leerMas: "" });
      leer.setAttribute("aria-expanded", "false");
      leer.setAttribute("aria-controls", texto.id);
      descripcion.append(leer);
    }
    info.append(descripcion);
  }

  // Barra fija de compra (celular y tableta): aparece solo cuando las acciones no están a la vista.
  const barra = crearElemento("div", "detalle-barra");
  barra.inert = true;
  barra.setAttribute("aria-hidden", "true");
  const barraPrecio = crearElemento("p", "detalle-barra-precio");
  barra.append(barraPrecio, crearBotonAgregar("boton boton-comprar boton-agregar"));

  const anuncio = crearElemento("p", "sr-only");
  anuncio.id = "detalle-anuncio";
  anuncio.setAttribute("aria-live", "polite");

  contenedor.replaceChildren(ruta, galeria, info, barra, anuncio);
  pista.addEventListener("scroll", alDesplazarGaleria, { passive: true });
  pista.addEventListener("keydown", teclaGaleria);
  pintarVariante(producto, varianteDe(producto, estado.detalle.variante));
}

// Todo lo que depende del color elegido.
function pintarVariante(producto, variante) {
  pintarGaleria(producto, variante);
  $$(".variante[data-variante]", modalProducto()).forEach((boton) => boton.setAttribute("aria-pressed", String(boton.dataset.variante === variante.id)));
  $("#detalle-color").textContent = variante.etiqueta;
  pintarPrecio($("#detalle-precio"), variante);
  const barraPrecio = enDetalle(".detalle-barra-precio");
  barraPrecio.replaceChildren(crearElemento("span", "", formatearPrecio(variante.precio)), crearElemento("span", "detalle-barra-talla"));
  pintarTallas(producto, variante);
  $("#detalle-referencia").textContent = variante.referencia;
  const barras = crearCodigoBarras(variante.referencia);
  enDetalle(".compra-barras").replaceChildren(...(barras ? [barras] : []));
  pintarEstadoVariante(producto, variante);
}

// Lo que depende de la disponibilidad del color. Separado de pintarVariante para
// poder refrescarlo solo, sin reconstruir la galería.
function pintarEstadoVariante(producto, variante) {
  const disponibilidad = $("#detalle-disponibilidad");
  if (!disponibilidad) return;
  /* El rótulo general hablaba del COLOR y, junto a una talla por revisar, decía «Disponible»
     y confundía. El estado vive en cada talla, así que mientras el color se ofrezca la fila
     se retira por completo. Solo queda cuando el color entero está agotado, que es un hecho
     del color y no choca con ninguna talla. */
  const fila = disponibilidad.closest("div");
  if (fila) fila.hidden = variante.ofrecida;
  disponibilidad.textContent = variante.ofrecida
    ? ""
    : producto.variantes.length > 1 ? "Agotado en este color" : "Agotado";
  disponibilidad.className = variante.ofrecida ? "" : "estado-stock no";
  enDetalle(".galeria .etiqueta-agotado").hidden = variante.ofrecida;
  // Solo un color agotado de verdad oculta la compra. «Por revisar» se sigue viendo.
  $$(".detalle-compra, [data-accion='pedir-ahora'], .detalle-barra", modalProducto()).forEach((nodo) => nodo.classList.toggle("oculto-sin-stock", !variante.ofrecida));
  enDetalle(".detalle-sin-stock").hidden = variante.ofrecida;
}

/* El catálogo cambió mientras la ficha estaba abierta. Se repinta SOLO lo que depende
   de la disponibilidad: tallas, estado del color y acciones. La galería, la foto
   visible y el desplazamiento se quedan donde estaban, y la ficha no se cierra. */
function refrescarDisponibilidadDetalle() {
  if (!modalProducto()?.open) return;
  const actual = detalleActual();
  if (!actual) return;
  const { producto, variante } = actual;
  const elegida = estado.detalle.talla;
  // Una talla que ya no se puede ni consultar deja de estar elegida: así el botón
  // de compra nunca queda habilitado para algo que el sistema va a rechazar.
  if (elegida && !tallaOfrecida(producto, variante, elegida)) {
    estado.detalle.talla = "";
    estado.seleccion.set(producto.clave, { variante: variante.id, talla: "" });
    const motivo = estadoTalla(producto, variante, elegida) === AGOTADO ? "se agotó" : "ya no está disponible";
    mostrarAvisoDetalle(`La talla EU ${elegida} ${motivo}. Elige otra talla.`, "info");
    anunciarDetalle(`La talla EU ${elegida} ${motivo}.`);
  }
  pintarTallas(producto, variante);          // rejilla + pintarTallaElegida
  pintarEstadoVariante(producto, variante);
}

function pintarPrecio(contenedor, variante) {
  contenedor.replaceChildren(crearElemento("span", "precio-actual", formatearPrecio(variante.precio)));
  // El descuento se muestra una sola vez, en verde junto al precio anterior.
  if (variante.descuento) {
    contenedor.append(crearElemento("del", "precio-anterior", formatearPrecio(variante.precioAnterior)));
    contenedor.append(crearElemento("span", "precio-ahorro", `${variante.descuento}% OFF`));
  }
}

function pintarTallas(producto, variante) {
  const talla = estado.detalle.talla;
  const rejilla = enDetalle(".tallas");
  const ROTULO = { [DISPONIBLE]: "", [POR_REVISAR]: ", por revisar", [AGOTADO]: ", agotada" };
  rejilla.replaceChildren(...[...variante.tallasOfrecidas, ...variante.tallasAgotadas]
    .sort(compararTallas)
    .map((valor) => {
      const suEstado = estadoTalla(producto, variante, valor);
      const agotada = suEstado === AGOTADO;
      const porRevisar = suEstado === POR_REVISAR;
      const boton = crearBoton(`talla${agotada ? " talla-agotada" : ""}${porRevisar ? " talla-por-revisar" : ""}`, valor, { talla: valor });
      // Una talla por revisar SÍ se puede elegir: sirve para consultarla.
      boton.disabled = agotada;
      boton.setAttribute("aria-pressed", String(valor === talla));
      boton.setAttribute("aria-label", `EU ${valor}${ROTULO[suEstado] || ""}`);
      return boton;
    }));
  // Tabla completa: en celular, ocho tallas son 4 + 4 (no 6 + 2); en escritorio, una sola fila.
  const total = Math.max(1, rejilla.children.length);
  rejilla.style.setProperty("--tallas-total", total);
  rejilla.style.setProperty("--tallas-fila", total <= 6 ? total : Math.ceil(total / 2));
  const nota = enDetalle(".tallas-nota");
  nota.textContent = !variante.ofrecida
    ? "Este color no tiene tallas disponibles."
    : variante.tallasPorRevisar.length
      ? "Las tallas marcadas están por revisar: consúltalas antes de comprar."
      : variante.tallasAgotadas.length ? "Las tallas tachadas están agotadas en este color." : "";
  pintarTallaElegida(producto, variante);
}

// Actualiza la talla elegida sin reconstruir los botones (el foco se queda donde está).
function pintarTallaElegida(producto, variante) {
  const talla = estado.detalle.talla;
  $$(".tallas .talla", modalProducto()).forEach((boton) => boton.setAttribute("aria-pressed", String(boton.dataset.talla === talla)));
  // La talla se imprime en la celda de la etiqueta y se repite en la barra fija de compra.
  // El rótulo ya dice «Talla EU»: aquí basta el número.
  const valor = $("#detalle-talla");
  // En un color agotado no hay nada que elegir: la celda no lo pide.
  valor.textContent = talla || (variante.disponible ? "Sin elegir" : "—");
  valor.classList.toggle("pendiente", !talla);
  valor.classList.toggle("extensa", String(talla || "").length > 2);
  enDetalle(".compra-talla").toggleAttribute("data-elegida", Boolean(talla));
  const enBarra = enDetalle(".detalle-barra-talla");
  enBarra.textContent = talla ? `EU ${talla}` : "Sin talla";
  enBarra.classList.toggle("pendiente", !talla);
  // Con una talla por revisar, «Añadir al carrito» no debe invitar a pulsarlo: se puede elegir
  // para consultarla, pero no es una compra.
  const porRevisar = estadoTalla(producto, variante, talla) === POR_REVISAR;
  $$(".detalle-compra, .detalle-barra", modalProducto())
    .forEach((nodo) => nodo.toggleAttribute("data-talla-por-revisar", porRevisar));
  /* Apagarlo con color no basta. Un boton que parece pulsable y no hace nada deja al
     cliente sin saber si fallo el o la tienda, y un lector de pantalla lo sigue
     anunciando como disponible. Se marca como inerte de verdad. No se usa `disabled`
     porque entonces el boton pierde el foco y la nota que lo explica nunca se lee. */
  $$(".boton-comprar", modalProducto()).forEach((nodo) => {
    if (porRevisar) {
      nodo.setAttribute("aria-disabled", "true");
      nodo.setAttribute("aria-describedby", NOTA_POR_REVISAR);
    } else {
      nodo.removeAttribute("aria-disabled");
      nodo.removeAttribute("aria-describedby");
    }
  });
  /* Un solo botón de WhatsApp que cambia con la talla (etapa 16.1): disponible = pedir este
     par; por revisar = consultar esa talla (operativo: no es una compra). Sin talla, al
     pulsarlo se pide elegirla. Se repinta también cuando una actualización cambia la
     disponibilidad o la tienda pasa a modo consulta. */
  const pedir = enDetalle("[data-accion='pedir-ahora']");
  if (pedir) {
    pedir.dataset.modo = porRevisar ? "consulta" : "pedido";
    pedir.lastChild.textContent = porRevisar ? "Consultar esta talla por WhatsApp" : "Pedir este par por WhatsApp";
    if (porRevisar) pedir.setAttribute("aria-describedby", NOTA_POR_REVISAR); else pedir.removeAttribute("aria-describedby");
  }
  pintarNotaPorRevisar(porRevisar, talla);
  actualizarRevisionEnvio();
  pintarEquivalencias(producto, talla);
}

const NOTA_POR_REVISAR = "detalle-nota-por-revisar";

/* Un botón apagado sin explicación deja al cliente sin saber qué hacer. Esta nota
   aparece junto a las acciones solo cuando la talla elegida está por revisar. */
function pintarNotaPorRevisar(mostrar, talla) {
  const acciones = enDetalle(".detalle-acciones");
  if (!acciones) return;
  let nota = enDetalle(".detalle-por-revisar");
  if (!mostrar) { nota?.remove(); return; }
  if (!nota) {
    nota = crearElemento("p", "detalle-por-revisar");
    nota.id = NOTA_POR_REVISAR;
    nota.setAttribute("role", "note");
    acciones.after(nota);
  }
  nota.textContent = `La talla EU ${talla} necesita confirmación: todavía no podemos venderla. Consúltala por WhatsApp y la comprobamos con el proveedor.`;
}

// Al elegir, el número se estampa en la etiqueta: confirma que la talla quedó impresa.
function estamparTalla() {
  const valor = $("#detalle-talla");
  if (!valor || animacionReducida()) return;
  valor.animate?.([{ transform: "scale(1.22)", opacity: 0.35 }, { transform: "none", opacity: 1 }], { duration: 200, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
}

/* ---------- Guía de equivalencias del detalle ----------
   Muestra la tabla de la marca del producto. La talla elegida se resalta solo si la tabla publica
   exactamente esa talla EU: nunca se aproxima a la fila vecina ni se toca la talla real. */
// En escritorio no hay barra fija de compra: la fila elegida y sus vecinas bastan para conservar el botón a la vista.
const filasEquivalencias = () => (window.matchMedia("(min-width: 960px)").matches ? 3 : 5);
const NIVEL_EQUIVALENCIAS = {
  OFICIAL_DE_MARCA: "Tabla oficial de la marca",
  OFICIAL_POR_CORRESPONDENCIA: "Tablas oficiales de la marca, cruzadas por talla US",
  SIN_EQUIVALENCIA_CONFIRMADA: "La marca no publica talla colombiana",
};

function crearEnlaceFuente(fuente, texto) {
  const enlace = crearElemento("a", "orientacion-fuente", texto);
  enlace.href = fuente.url;
  enlace.target = "_blank";
  enlace.rel = "noopener noreferrer";
  return enlace;
}

// Las filas a la vista: alrededor de la talla elegida o, sin elegir, de las tallas del producto.
function filasAlrededor(filas, referencia) {
  const visibles = filasEquivalencias();
  if (filas.length <= visibles + 1) return filas;
  const cercana = filas.reduce((mejor, fila, indice) => (Math.abs(valorTalla(fila.eu) - referencia) < Math.abs(valorTalla(filas[mejor].eu) - referencia) ? indice : mejor), 0);
  const inicio = Math.max(0, Math.min(filas.length - visibles, cercana - Math.floor(visibles / 2)));
  return filas.slice(inicio, inicio + visibles);
}

function crearTablaEquivalencias(guia, segmento, filas, talla) {
  const conCol = segmento.filas.some((fila) => fila.col);
  const conCm = segmento.medidaCm?.enFicha && segmento.filas.some((fila) => fila.cm);
  const columnas = [
    ...(conCol ? [["Talla COL", (fila) => fila.col || "—"], ["Talla EU", (fila) => fila.eu]] : [["Talla EU", (fila) => fila.eu], ["Talla US", (fila) => fila.us || "—"]]),
    ...(conCm ? [[segmento.medidaCm.rotulo, (fila) => fila.cm || "—"]] : []),
  ];
  const tabla = crearElemento("table", "equivalencias-tabla");
  const leyenda = crearElemento("caption", "sr-only", `Equivalencias de tallas de ${guia.nombre}, ${segmento.rotulo.toLowerCase()}`);
  const cabecera = crearElemento("tr");
  columnas.forEach(([rotulo]) => {
    const celda = crearElemento("th", "", rotulo);
    celda.scope = "col";
    cabecera.append(celda);
  });
  const encabezado = crearElemento("thead");
  encabezado.append(cabecera);
  const cuerpo = crearElemento("tbody");
  filas.forEach((fila) => {
    const tr = crearElemento("tr");
    tr.dataset.eu = fila.eu;
    if (fila.eu === talla) tr.setAttribute("aria-current", "true");
    columnas.forEach(([, valor], indice) => {
      const celda = crearElemento(indice === 0 ? "th" : "td", "", valor(fila));
      if (indice === 0) celda.scope = "row";
      tr.append(celda);
    });
    cuerpo.append(tr);
  });
  tabla.append(leyenda, encabezado, cuerpo);
  return tabla;
}

// Lo que dice la tabla sobre la talla elegida. Si no la publica, se dice tal cual.
function textoEquivalencia(guia, segmento, talla) {
  const conCol = segmento.filas.some((fila) => fila.col);
  const tablaDe = `la tabla de ${segmento.rotulo.toLowerCase()}`;
  if (!talla) return conCol ? "Elige una talla EU para ver su equivalencia." : `${guia.nombre} no publica una conversión a talla colombiana. Compara por talla EU, US o largo.`;
  const fila = segmento.filas.find((candidata) => candidata.eu === talla);
  if (fila?.col) return `EU ${talla} equivale a talla Colombia ${fila.col} en ${tablaDe}.`;
  if (fila) return `EU ${talla} no tiene talla Colombia publicada en ${tablaDe} de ${guia.nombre}.`;
  // Sin fila exacta se nombran las vecinas publicadas, sin elegir por el cliente.
  const valor = valorTalla(talla);
  const anterior = [...segmento.filas].reverse().find((candidata) => valorTalla(candidata.eu) < valor);
  const siguiente = segmento.filas.find((candidata) => valorTalla(candidata.eu) > valor);
  const vecinas = anterior && siguiente ? ` Publica ${anterior.eu} y ${siguiente.eu}.` : "";
  return `EU ${talla} no figura en ${tablaDe} de ${guia.nombre}.${vecinas} Confírmala con nosotros antes de comprar.`;
}

function pintarEquivalencias(producto, talla) {
  const bloque = enDetalle(".equivalencias");
  if (!bloque) return;
  const titulo = crearElemento("h3", "detalle-etiqueta", "Guía de equivalencias");
  titulo.id = "equivalencias-titulo";
  const cabecera = crearElemento("div", "equivalencias-cabecera");
  cabecera.append(titulo);
  const guia = guiaDeMarca(producto.marca);
  if (!guia) {
    const texto = estado.guias.disponible ? "No hay una guía de tallas registrada para esta marca." : "No pudimos cargar la guía de tallas en este momento.";
    bloque.replaceChildren(cabecera, crearElemento("p", "equivalencias-estado", texto));
    return;
  }
  const segmento = segmentoDeGuia(guia, producto);
  const fijo = guia.segmentos.some((candidato) => candidato.id === producto.segmento);
  if (!fijo && guia.segmentos.length > 1) {
    const selector = crearElemento("div", "equivalencias-segmentos");
    selector.setAttribute("role", "group");
    selector.setAttribute("aria-label", "Elegir tabla de equivalencias");
    guia.segmentos.forEach((candidato) => {
      const boton = crearBoton("equivalencias-segmento", candidato.rotulo, { segmentoGuia: candidato.id });
      boton.setAttribute("aria-pressed", String(candidato.id === segmento.id));
      selector.append(boton);
    });
    cabecera.append(selector);
  }

  const identidad = crearElemento("p", "equivalencias-marca");
  identidad.append(crearElemento("span", "equivalencias-marca-nombre", `${guia.nombre} · ${segmento.rotulo}`), ` · ${NIVEL_EQUIVALENCIAS[segmento.nivel] || ""}`);

  const tallasProducto = producto.variantes.flatMap((variante) => [...variante.tallasDisponibles, ...variante.tallasAgotadas]).map(valorTalla);
  const referencia = talla ? valorTalla(talla) : tallasProducto.length ? (Math.min(...tallasProducto) + Math.max(...tallasProducto)) / 2 : 40;
  const completa = estado.detalle.tablaCompleta === true;
  const filas = completa ? segmento.filas : filasAlrededor(segmento.filas, referencia);

  const estadoTalla = crearElemento("p", "equivalencias-estado", textoEquivalencia(guia, segmento, talla));
  estadoTalla.setAttribute("role", "status");

  const partes = [cabecera, identidad, crearTablaEquivalencias(guia, segmento, filas, talla), estadoTalla];

  // Si la otra tabla sí publica esta talla, se ofrece; cambiar de tabla sigue siendo decisión del cliente.
  const otra = talla && !segmento.filas.some((fila) => fila.eu === talla && fila.col) && guia.segmentos.find((candidato) => candidato.id !== segmento.id && candidato.filas.some((fila) => fila.eu === talla && fila.col));
  const pie = crearElemento("div", "equivalencias-pie");
  if (otra && !fijo) pie.append(crearBoton("boton-texto equivalencias-accion", `Ver tabla de ${otra.rotulo.toLowerCase()}`, { segmentoGuia: otra.id }));
  if (segmento.filas.length > filasEquivalencias() + 1) {
    const alternar = crearBoton("boton-texto equivalencias-accion", completa ? "Ver menos filas" : `Ver las ${segmento.filas.length} filas`, { tablaCompleta: "" });
    alternar.setAttribute("aria-expanded", String(completa));
    pie.append(alternar);
  }
  const principal = estado.guias.fuentes[segmento.fuentePrincipal];
  if (principal?.url) pie.append(crearEnlaceFuente(principal, `Guía original: ${principal.entidad}`));
  const cruce = estado.guias.fuentes[segmento.fuenteCruce];
  if (cruce?.url) pie.append(crearEnlaceFuente(cruce, `${segmento.rotuloCruce || "Fuente"}: ${cruce.entidad}`));
  partes.push(pie);
  bloque.replaceChildren(...partes);
}

function elegirSegmentoGuia(id) {
  const actual = detalleActual();
  if (!actual) return;
  estado.segmentoGuia = id;
  pintarEquivalencias(actual.producto, estado.detalle.talla);
  enDetalle(`.equivalencias-segmento[data-segmento-guia="${id}"]`)?.focus({ preventScroll: true });
}

function alternarTablaCompleta() {
  const actual = detalleActual();
  if (!actual) return;
  estado.detalle.tablaCompleta = !estado.detalle.tablaCompleta;
  pintarEquivalencias(actual.producto, estado.detalle.talla);
  enDetalle("[data-tabla-completa]")?.focus({ preventScroll: true });
}

/* ---------- Galería ---------- */
function pintarGaleria(producto, variante) {
  const galeria = enDetalle(".galeria");
  const pista = $(".galeria-pista", galeria);
  const fotos = variante.imagenes;
  const varias = fotos.length > 1;
  pista.setAttribute("aria-label", `Fotos de ${producto.nombre} · ${variante.etiqueta}`);
  pista.replaceChildren(...fotos.map((ruta, indice) => {
    const diapositiva = crearElemento("li", "galeria-foto");
    diapositiva.setAttribute("role", "group");
    diapositiva.setAttribute("aria-roledescription", "foto");
    diapositiva.setAttribute("aria-label", `${indice + 1} de ${fotos.length}`);
    diapositiva.append(crearImagenRuta(ruta, `${nombreCompleto(producto)}, ${variante.etiqueta}${varias ? `, foto ${indice + 1} de ${fotos.length}` : ""}`, { perezosa: false, prioridad: indice === 0 }));
    return diapositiva;
  }));
  // Un color nuevo siempre empieza en su primera foto.
  destinoGaleria = null;
  pista.scrollLeft = 0;
  estado.detalle.foto = 0;
  pista.tabIndex = varias ? 0 : -1;
  $$(".galeria-flecha", galeria).forEach((flecha) => { flecha.hidden = !varias; });
  $(".galeria-pie", galeria).hidden = !varias;
  $(".galeria-puntos", galeria).replaceChildren(...fotos.map((_, indice) => {
    const punto = crearBoton("galeria-punto", crearElemento("span"), { foto: String(indice) });
    punto.setAttribute("aria-label", `Foto ${indice + 1} de ${fotos.length}`);
    return punto;
  }));
  pintarIndicadoresGaleria();
  // El fundido de cambio de color solo con la ficha ya abierta; al abrir manda la entrada.
  if (!animacionReducida() && modalProducto().open) {
    galeria.classList.remove("cambiando");
    void galeria.offsetWidth;
    galeria.classList.add("cambiando");
  }
}

function pintarIndicadoresGaleria() {
  const galeria = enDetalle(".galeria");
  if (!galeria || !estado.detalle) return;
  const total = $(".galeria-pista", galeria).children.length;
  const actual = estado.detalle.foto;
  $(".galeria-contador", galeria).textContent = `${actual + 1} / ${total}`;
  $$(".galeria-punto", galeria).forEach((punto, indice) => {
    if (indice === actual) punto.setAttribute("aria-current", "true");
    else punto.removeAttribute("aria-current");
  });
  $(".galeria-anterior", galeria).disabled = actual <= 0;
  $(".galeria-siguiente", galeria).disabled = actual >= total - 1;
}

function irAFoto(indice) {
  const pista = enDetalle(".galeria-pista");
  if (!pista || !estado.detalle) return;
  const total = pista.children.length;
  const destino = Math.max(0, Math.min(total - 1, indice));
  if (destino === estado.detalle.foto && destinoGaleria === null) return;
  destinoGaleria = destino;
  window.clearTimeout(temporizadorGaleria);
  temporizadorGaleria = window.setTimeout(() => { destinoGaleria = null; }, 700);
  pista.scrollTo({ left: destino * pista.clientWidth, behavior: animacionReducida() ? "auto" : "smooth" });
  estado.detalle.foto = destino;
  pintarIndicadoresGaleria();
  anunciarDetalle(`Foto ${destino + 1} de ${total}`);
}

// Deslizar con el dedo o el trackpad: la foto visible manda sobre los indicadores.
let galeriaPendiente = false;
function alDesplazarGaleria(evento) {
  if (galeriaPendiente) return;
  galeriaPendiente = true;
  requestAnimationFrame(() => {
    galeriaPendiente = false;
    const pista = evento.target;
    if (!estado.detalle || !pista.isConnected) return;
    const visible = Math.round(pista.scrollLeft / Math.max(1, pista.clientWidth));
    if (destinoGaleria !== null) {
      if (visible !== destinoGaleria) return;
      destinoGaleria = null;
    }
    if (visible !== estado.detalle.foto) {
      estado.detalle.foto = visible;
      pintarIndicadoresGaleria();
    }
  });
}

function teclaGaleria(evento) {
  const pasos = { ArrowRight: 1, ArrowLeft: -1 };
  if (!estado.detalle) return;
  if (evento.key in pasos) irAFoto(estado.detalle.foto + pasos[evento.key]);
  else if (evento.key === "Home") irAFoto(0);
  else if (evento.key === "End") irAFoto(Number.MAX_SAFE_INTEGER);
  else return;
  evento.preventDefault();
}

/* ---------- Elegir color, talla y cantidad ---------- */
function elegirVariante(id) {
  const actual = detalleActual();
  if (!actual) return;
  const { producto, variante } = actual;
  const nueva = varianteDe(producto, id);
  if (!nueva || nueva.id === variante.id) return;
  const anterior = estado.detalle.talla;
  // La talla se conserva si el nuevo color la tiene disponible; si no, se limpia.
  const conserva = Boolean(anterior) && tallaValida(producto, nueva, anterior);
  estado.detalle.variante = nueva.id;
  estado.detalle.talla = conserva ? anterior : "";
  estado.seleccion.set(producto.clave, { variante: nueva.id, talla: estado.detalle.talla });
  pintarVariante(producto, nueva);
  const tallasLibres = nueva.tallasDisponibles.length;
  let mensaje = `Color ${nueva.color}. ${nueva.disponible ? `${tallasLibres} ${tallasLibres === 1 ? "talla disponible" : "tallas disponibles"}.` : "Agotado en este color."}`;
  if (anterior && conserva) mensaje += ` Se mantiene la talla EU ${anterior}.`;
  if (anterior && !conserva) {
    mensaje += ` La talla EU ${anterior} no está disponible en este color.`;
    mostrarAvisoDetalle(`La talla EU ${anterior} no está disponible en ${nueva.color}. Elige otra talla.`, "info");
  } else {
    mostrarAvisoDetalle("");
  }
  anunciarDetalle(mensaje);
  actualizarTarjeta(producto.clave);
}

function elegirTalla(talla) {
  const actual = detalleActual();
  if (!actual) return;
  const { producto, variante } = actual;
  // Se admite DISPONIBLE y POR REVISAR: la segunda no se compra, pero sí se consulta.
  if (!tallaOfrecida(producto, variante, talla)) {
    mostrarAvisoDetalle("Esa talla no está disponible en este color. Elige otra talla.");
    return;
  }
  estado.detalle.talla = talla;
  estado.seleccion.set(producto.clave, { variante: variante.id, talla });
  mostrarAvisoDetalle("");
  enDetalle(".detalle-tallas")?.removeAttribute("data-requerida");
  enDetalle(".compra-etiqueta")?.removeAttribute("data-requerida");
  pintarTallaElegida(producto, variante);
  estamparTalla();
  actualizarTarjeta(producto.clave);
}

function cambiarCantidadDetalle(paso) {
  if (!estado.detalle) return;
  estado.detalle.cantidad = Math.min(CONFIG.cantidadMaxima, Math.max(1, estado.detalle.cantidad + paso));
  const anterior = enDetalle(".detalle-compra .cantidad");
  const nuevo = crearSelectorCantidad(estado.detalle.cantidad, "Cantidad", { cantidadDetalle: "" });
  anterior.replaceWith(nuevo);
  $(`[data-paso="${paso}"]:not(:disabled)`, nuevo)?.focus();
}

// Sin talla: mensaje claro, la sección se resalta con suavidad y el foco va a la primera talla libre.
function pedirTalla() {
  const bloque = enDetalle(".detalle-tallas");
  mostrarAvisoDetalle("Elige una talla EU para continuar.");
  if (bloque) {
    bloque.removeAttribute("data-requerida");
    void bloque.offsetWidth;
    bloque.setAttribute("data-requerida", "");
  }
  enDetalle(".compra-etiqueta")?.setAttribute("data-requerida", "");
  const primera = enDetalle(".tallas .talla:not(:disabled)");
  primera?.focus({ preventScroll: true });
  (primera || bloque)?.scrollIntoView({ block: "center", behavior: animacionReducida() ? "auto" : "smooth" });
}

const cantidadValida = (cantidad) => Number.isInteger(cantidad) && cantidad >= 1 && cantidad <= CONFIG.cantidadMaxima;

// La ficha se cierra solo cuando el carrito confirma la adición. Si algo falla (sin talla, color
// o talla agotados, cantidad no válida, línea ya en el máximo), sigue abierta con su aviso.
function agregarDesdeDetalle() {
  const actual = detalleActual();
  if (!actual) return;
  const { producto, variante } = actual;
  // Por revisar: se conserva la talla elegida, pero no se añade como compra.
  if (estadoTalla(producto, variante, estado.detalle.talla) === POR_REVISAR) {
    mostrarAvisoDetalle("Esta talla está por revisar. Consúltanos su disponibilidad antes de comprarla.");
    return;
  }
  if (!tallaValida(producto, variante, estado.detalle.talla)) { pedirTalla(); return; }
  if (!cantidadValida(estado.detalle.cantidad)) { mostrarAvisoDetalle(`Elige una cantidad entre 1 y ${CONFIG.cantidadMaxima}.`); return; }
  // Un doble clic accidental no añade dos veces.
  const ahora = performance.now();
  if (ahora - ultimoAgregado < 450) return;
  ultimoAgregado = ahora;
  const anadido = agregarAlCarrito(producto.clave, variante.id, estado.detalle.talla, estado.detalle.cantidad);
  if (!anadido) return;
  confirmarAgregado();
  abrirConfirmacionCarrito(anadido);
}

// «Añadido ✓» durante 1,5 s en los botones de añadir (el de la ficha y el de la barra).
let temporizadorAgregado = 0;
function confirmarAgregado() {
  const botones = $$("[data-accion='agregar']", modalProducto());
  botones.forEach((boton) => {
    boton.dataset.estado = "anadido";
    $(".boton-agregar-texto", boton).textContent = "Añadido ✓";
  });
  window.clearTimeout(temporizadorAgregado);
  temporizadorAgregado = window.setTimeout(() => {
    botones.forEach((boton) => {
      delete boton.dataset.estado;
      const texto = $(".boton-agregar-texto", boton);
      if (texto) texto.textContent = "Añadir al carrito";
    });
  }, 1500);
}

/* El botón de WhatsApp de la ficha. Talla por revisar: CONSULTA de esa talla, con el formato
   de consulta de disponibilidad, sin datos de envío. Talla disponible: pedido de ESE par (no
   del carrito), que exige datos de envío y una confirmación explícita en la ventana de envío. */
function pedirDesdeDetalle(origen) {
  const actual = detalleActual();
  if (!actual) return;
  const { producto, variante } = actual;
  const talla = estado.detalle.talla;
  if (!talla || !tallaOfrecida(producto, variante, talla)) { pedirTalla(); return; }
  if (!cantidadValida(estado.detalle.cantidad)) { mostrarAvisoDetalle(`Elige una cantidad entre 1 y ${CONFIG.cantidadMaxima}.`); return; }
  const linea = { producto, variante, talla, cantidad: estado.detalle.cantidad };
  if (estadoTalla(producto, variante, talla) === POR_REVISAR) { consultarDesdeDetalle(linea); return; }
  if (!tallaValida(producto, variante, talla)) { pedirTalla(); return; }
  abrirEnvio("directo", origen);
}

// Consultar no exige datos de envío, no toca existencias ni el carrito.
async function consultarDesdeDetalle(linea) {
  const mensaje = crearMensajeConsulta([linea]);
  if (enlaceWhatsApp(mensaje).length <= CONFIG.limiteEnlaceWhatsApp) {
    if (abrirWhatsApp(mensaje)) mostrarAvisoDetalle("");
    return;
  }
  const abierto = abrirWhatsApp(crearConsultaAlternativa([linea]));
  const copiado = await copiarTexto(mensaje);
  mostrarAvisoDetalle(copiado
    ? "Copiamos la consulta completa. Pégala en el chat de WhatsApp que se abrió."
    : (abierto ? "La consulta es larga y no pudimos copiarla. Escríbenos el modelo, el color y la talla en el chat." : "Abre WhatsApp y escríbenos el modelo, el color y la talla."), "info");
}

function alternarDescripcion(boton) {
  const texto = $("#detalle-descripcion-texto");
  const abierta = boton.getAttribute("aria-expanded") !== "true";
  texto.classList.toggle("recortada", !abierta);
  boton.setAttribute("aria-expanded", String(abierta));
  boton.textContent = abierta ? "Leer menos" : "Leer más";
}

/* ---------- Barra fija de compra ---------- */
function activarBarraCompra() {
  observadorBarra?.disconnect();
  const caja = $(".modal-caja", modalProducto());
  // Se vigila la fila de «Añadir al carrito», no toda la etiqueta: si solo asoma la parte de
  // arriba de la etiqueta, el botón sigue sin verse y la barra debe seguir ahí.
  const compra = enDetalle(".detalle-compra");
  if (!caja || !compra || !("IntersectionObserver" in window)) return;
  observadorBarra = new IntersectionObserver(([entrada]) => mostrarBarraCompra(!entrada.isIntersecting), { root: caja, threshold: 0 });
  observadorBarra.observe(compra);
}

function mostrarBarraCompra(visible) {
  const barra = enDetalle(".detalle-barra");
  if (!barra) return;
  barra.toggleAttribute("data-visible", visible);
  barra.inert = !visible;
  barra.setAttribute("aria-hidden", String(!visible));
}

function abrirDetalles(clave, origen) {
  const producto = productoPorClave(clave);
  if (!producto) return;
  const variante = varianteInicial(producto);
  const recordada = estado.seleccion.get(clave);
  const talla = recordada?.variante === variante.id && tallaValida(producto, variante, recordada.talla) ? recordada.talla : "";
  estado.detalle = { clave, variante: variante.id, talla, cantidad: 1, foto: 0 };
  construirDetalle(producto);
  prepararEntradaDetalle();
  abrirDialogo(modalProducto(), origen);
  // Foco inicial siempre en la ficha (no en «Cerrar», que mostraba su anillo al abrir con el
  // ratón). Con teclado, el primer Tab lleva a «Cerrar»; el lector anuncia «Detalles de…».
  const caja = $(".modal-caja", modalProducto());
  /* 16.3: la ficha abre SIEMPRE desde arriba. .modal-caja es el contenedor que se desplaza y el
     mismo diálogo se reutiliza entre productos: sin esto conservaba el desplazamiento de la ficha
     anterior. Solo al abrir: cambiar de color, de talla o refrescar la disponibilidad dentro de una
     ficha abierta no pasa por aquí y conserva la posición. El catálogo, detrás, no se mueve. */
  caja.scrollTop = 0;
  caja.tabIndex = -1;
  caja.focus({ preventScroll: true });
  enDetalle(".galeria-pista").scrollLeft = 0;
  activarBarraCompra();
  iniciarEntradaDetalle();
}

/* ---------- Entrada del detalle ----------
   Construir la ficha, decodificar las fotos y calcular el diseño ocupa el hilo principal
   durante el primer fotograma (en un celular, 200 ms o más). Si la animación arrancara a la
   vez, ese tiempo se comería casi todo su recorrido y la ficha «aparecería de golpe».
   Por eso: la ficha se abre invisible («preparando»), se deja pintar un fotograma y solo
   entonces arranca la coreografía («entrada»), que el CSS escalona por piezas. */
const DURACION_ENTRADA = 1000;
let temporizadorEntrada = 0;
let entradaPendiente = 0;

function prepararEntradaDetalle() {
  const dialogo = modalProducto();
  window.clearTimeout(temporizadorEntrada);
  dialogo.removeAttribute("data-entrada");
  if (!animacionReducida()) dialogo.setAttribute("data-preparando", "");
}

function iniciarEntradaDetalle() {
  const dialogo = modalProducto();
  if (!dialogo.hasAttribute("data-preparando")) return;
  const turno = ++entradaPendiente;
  const arrancar = () => {
    // Un solo arranque por apertura, aunque lleguen el rAF y el respaldo por tiempo.
    if (turno !== entradaPendiente || !dialogo.open || !dialogo.hasAttribute("data-preparando")) return;
    dialogo.removeAttribute("data-preparando");
    dialogo.setAttribute("data-entrada", "");
    temporizadorEntrada = window.setTimeout(() => dialogo.removeAttribute("data-entrada"), DURACION_ENTRADA);
  };
  requestAnimationFrame(() => requestAnimationFrame(arrancar));
  // Respaldo: si la pestaña no pinta (en segundo plano), la ficha no se queda invisible.
  window.setTimeout(arrancar, 250);
}

function cerrarDetalleLimpio() {
  observadorBarra?.disconnect();
  observadorBarra = null;
  window.clearTimeout(temporizadorAgregado);
  window.clearTimeout(temporizadorEntrada);
  entradaPendiente += 1;
  modalProducto().removeAttribute("data-preparando");
  modalProducto().removeAttribute("data-entrada");
  devolverAvisoFlotante();
}

function renderizarGuia(marcaDestacada = "") {
  const contenedor = $("#guia-marcas");
  if (!contenedor) return;
  const marcas = valoresUnicos("marca");
  if (marcaDestacada && marcas.includes(marcaDestacada)) {
    marcas.splice(marcas.indexOf(marcaDestacada), 1);
    marcas.unshift(marcaDestacada);
  }
  if (!marcas.length) {
    contenedor.replaceChildren(crearElemento("p", "guia-vacia", "Las guías aparecerán cuando cargue el catálogo."));
    return;
  }

  const SELLOS = { OFICIAL_DE_MARCA: ["sello-ok", "Oficial de marca"], OFICIAL_POR_CORRESPONDENCIA: ["sello-ok", "Oficial por correspondencia"], SIN_EQUIVALENCIA_CONFIRMADA: ["sello-pendiente", "Sin talla COL publicada"] };
  const bloques = marcas.map((marca) => {
    const guia = guiaDeMarca(marca);
    const bloque = crearElemento("section", `guia-marca${marca === marcaDestacada ? " destacada" : ""}`);
    const cabecera = crearElemento("div", "guia-marca-cabecera");
    const [claseSello, textoSello] = (guia && SELLOS[guia.segmentos[0].nivel]) || ["sello-pendiente", "Sin guía"];
    cabecera.append(crearElemento("h3", "", marca), crearElemento("span", `sello ${claseSello}`, textoSello));
    bloque.append(cabecera);
    if (!guia) {
      bloque.append(crearElemento("p", "", "No hay una guía de tallas registrada para esta marca."), crearElemento("p", "guia-consulta", "Confirma la talla de este modelo con nosotros por WhatsApp."));
      return bloque;
    }
    guia.segmentos.forEach((segmento) => {
      bloque.append(crearElemento("h4", "guia-segmento", segmento.rotulo));
      // La guía completa muestra todos los sistemas publicados, también los centímetros sin definir.
      const conCol = segmento.filas.some((fila) => fila.col);
      const conCm = segmento.filas.some((fila) => fila.cm);
      const tabla = crearElemento("table", "guia-tabla");
      tabla.append(crearElemento("caption", "sr-only", `${guia.nombre}, ${segmento.rotulo.toLowerCase()}`));
      const thead = crearElemento("thead");
      const filaCab = crearElemento("tr");
      [...(conCol ? ["Talla COL"] : []), "Talla EU", "Talla US", ...(conCm ? [segmento.medidaCm?.rotulo || "cm"] : [])].forEach((texto) => {
        const th = crearElemento("th", "", texto);
        th.scope = "col";
        filaCab.append(th);
      });
      thead.append(filaCab);
      const tbody = crearElemento("tbody");
      segmento.filas.forEach((dato) => {
        const fila = crearElemento("tr");
        const valores = [...(conCol ? [dato.col || "—"] : []), dato.eu, dato.us || "—", ...(conCm ? [dato.cm || "—"] : [])];
        valores.forEach((valor, indice) => {
          const celda = crearElemento(indice === 0 ? "th" : "td", "", valor);
          if (indice === 0) celda.scope = "row";
          fila.append(celda);
        });
        tbody.append(fila);
      });
      tabla.append(thead, tbody);
      const envoltura = crearElemento("div", "guia-tabla-envoltura");
      envoltura.append(tabla);
      bloque.append(envoltura);
      if (segmento.medidaCm?.definicion) bloque.append(crearElemento("p", "guia-fuente", segmento.medidaCm.definicion));
      if (segmento.observaciones) bloque.append(crearElemento("p", "guia-fuente", segmento.observaciones));
      [segmento.fuentePrincipal, segmento.fuenteCruce].map((id) => estado.guias.fuentes[id]).filter((fuente) => fuente?.url).forEach((fuente) => {
        bloque.append(crearEnlaceFuente(fuente, `${fuente.entidad}: ${fuente.titulo}`));
      });
    });
    return bloque;
  });
  contenedor.replaceChildren(...bloques);
}

function abrirGuia(origen, marca = "") {
  renderizarGuia(marca);
  prepararGuiaProveedor();
  abrirDialogo($("#guia-tallas"), origen);
  /* Cada apertura empieza arriba (la marca del producto va primero). El reinicio va DESPUÉS de abrir: con el diálogo
     cerrado no hay caja de desplazamiento y «scrollTop = 0» no hace nada, así que la guía se reabría donde se dejó. */
  const cuerpo = $("#guia-tallas .guia-cuerpo");
  if (cuerpo) cuerpo.scrollTop = 0;
}

/* ---------- Guías del proveedor (dentro de la guía de tallas) ----------
   Las dos imágenes que entrega el proveedor (hombre y dama), tal cual, con su transcripción para lectores de pantalla.
   Son ORIENTATIVAS: no son equivalencias oficiales (esas son las tablas verificadas de data/guias-tallas.json, que
   siguen intactas) y no cambian las tallas del inventario. Los valores se copian exactamente de las imágenes, con la
   misma notación que las tablas verificadas (8.5) y «40/41» tal cual: aquí no se calcula ni se corrige nada.
   - Celular y tableta: una guía a la vez, con pestañas. Escritorio (960 px o más): las dos, una junto a otra.
   - Las imágenes se piden al abrir la guía por primera vez (y con loading="lazy", la oculta espera a mostrarse).
   - «Ampliar» abre la imagen completa en #guia-zoom, encima de la guía; al cerrarla, el foco vuelve a su botón. */
const GUIAS_PROVEEDOR = Object.freeze({
  hombre: Object.freeze({
    rotulo: "Hombre",
    tablas: Object.freeze([
      { marcas: "Nike", nacional: ["37", "38", "39", "40/41", "42"], us: ["7", "8", "8.5", "9.5", "10"], eu: ["40", "41", "42", "43", "44"], cm: ["25", "26", "26.5", "27.5", "28"] },
      { marcas: "Adidas", nacional: ["37", "38", "39", "40/41", "42"], us: ["7", "8", "8.5", "9.5", "10"], eu: ["40", "41", "42", "43", "44"], cm: ["25", "26", "26.5", "27.5", "28"] },
      { marcas: "Reebok", nacional: ["37", "38", "39", "40/41", "42"], us: ["7.5", "8.5", "9", "10", "10.5"], eu: ["40", "41", "42", "43", "44"], cm: ["25", "26", "26.5", "27.5", "28"] }
    ])
  }),
  dama: Object.freeze({
    rotulo: "Dama",
    tablas: Object.freeze([
      { marcas: "Nike", nacional: ["35", "36", "37", "38"], us: ["5.5", "6.5", "7", "8"], eu: ["36", "37", "38", "39"], cm: ["22.5", "23.5", "24", "24.5"] },
      { marcas: "Adidas", nacional: ["35", "36", "37", "38"], us: ["5", "6", "6.5", "7.5"], eu: ["36", "37", "38", "39"], cm: ["22.5", "23.5", "24", "24.5"] },
      { marcas: "Puma, Reebok y Le Coq Sportif", nacional: ["35", "36", "37", "38"], us: ["6", "7", "7.5", "8.5"], eu: ["36", "37", "38", "39"], cm: ["22.5", "23.5", "24", "24.5"] }
    ])
  })
});
const FILAS_PROVEEDOR = Object.freeze([["nacional", "Nacional"], ["us", "US"], ["eu", "EUR / FR"], ["cm", "Centímetros"]]);
const ZOOM_GUIA = Object.freeze([1, 1.5, 2, 3]);
const guiaProveedor = { elegida: "hombre", preparada: false, zoom: 0, abierta: "" };
const escritorioGuia = () => window.matchMedia("(min-width: 960px)").matches;

function crearTablasProveedor(id) {
  const guia = GUIAS_PROVEEDOR[id];
  return guia.tablas.map((datos) => {
    const tabla = crearElemento("table", "guia-tabla guia-tabla-proveedor");
    tabla.append(crearElemento("caption", "", `${datos.marcas} · ${guia.rotulo.toLowerCase()} (según el proveedor)`));
    const tbody = crearElemento("tbody");
    FILAS_PROVEEDOR.forEach(([clave, rotulo]) => {
      const fila = crearElemento("tr");
      const cabecera = crearElemento("th", "", rotulo);
      cabecera.scope = "row";
      fila.append(cabecera, ...datos[clave].map((valor) => crearElemento("td", "", valor)));
      tbody.append(fila);
    });
    tabla.append(tbody);
    const envoltura = crearElemento("div", "guia-tabla-envoltura");
    envoltura.append(tabla);
    return envoltura;
  });
}

// Primera apertura: pide las imágenes y pinta la transcripción. Las siguientes solo ajustan la composición.
function prepararGuiaProveedor() {
  if (!guiaProveedor.preparada) {
    $$("#guia-proveedor img[data-guia-src]").forEach((img) => { img.src = img.dataset.guiaSrc; });
    $$("#guia-proveedor [data-tablas-proveedor]").forEach((caja) => caja.replaceChildren(...crearTablasProveedor(caja.dataset.tablasProveedor)));
    guiaProveedor.preparada = true;
  }
  componerGuiaProveedor();
}

/* Pestañas en pantallas estrechas; en escritorio no hay pestañas (las dos guías se ven a la vez), así que se quitan
   sus funciones de accesibilidad para no anunciar un control que no existe. */
function componerGuiaProveedor() {
  const seccion = $("#guia-proveedor");
  if (!seccion) return;
  const ancho = escritorioGuia();
  seccion.classList.toggle("es-doble", ancho);
  $$("[data-guia-proveedor]", seccion).forEach((pestana) => {
    const activa = pestana.dataset.guiaProveedor === guiaProveedor.elegida;
    pestana.setAttribute("aria-selected", String(activa));
    pestana.tabIndex = activa ? 0 : -1;
  });
  $$("[data-panel-proveedor]", seccion).forEach((panel) => {
    panel.hidden = !ancho && panel.dataset.panelProveedor !== guiaProveedor.elegida;
    if (ancho) { panel.removeAttribute("role"); panel.removeAttribute("aria-labelledby"); }
    else { panel.setAttribute("role", "tabpanel"); panel.setAttribute("aria-labelledby", `guia-prov-tab-${panel.dataset.panelProveedor}`); }
  });
}

function elegirGuiaProveedor(id, { foco = false } = {}) {
  if (!GUIAS_PROVEEDOR[id]) return;
  guiaProveedor.elegida = id;
  componerGuiaProveedor();
  if (foco) $(`#guia-prov-tab-${id}`)?.focus();
}

function irAGuiaProveedor() {
  const seccion = $("#guia-proveedor");
  if (!seccion) return;
  seccion.scrollIntoView({ block: "start", behavior: animacionReducida() ? "auto" : "smooth" });
  seccion.focus({ preventScroll: true });
}

/* Ampliación: la imagen completa, primero ajustada al ancho disponible (sin recortes ni deformaciones) y luego a
   1,5×, 2× o 3× de ese ancho. Se recorre con el desplazamiento propio de la vista (arrastre, rueda o flechas). */
function abrirZoomGuia(id, origen) {
  const dialogo = $("#guia-zoom");
  const guia = GUIAS_PROVEEDOR[id];
  const original = $(`#guia-prov-${id} img`);
  if (!dialogo || !guia || !original) return;
  const imagen = $(".zoom-guia-imagen", dialogo);
  imagen.src = original.dataset.guiaSrc;
  imagen.alt = original.alt;
  $("#guia-zoom-titulo").textContent = `Guía del proveedor · ${guia.rotulo}`;
  guiaProveedor.abierta = id;
  fijarZoomGuia(0);
  abrirDialogo(dialogo, origen);
  const vista = $("[data-zoom-vista]", dialogo);
  vista.scrollTo(0, 0);
  vista.focus({ preventScroll: true });
}

function fijarZoomGuia(nivel, punto = null) {
  const dialogo = $("#guia-zoom");
  const vista = dialogo && $("[data-zoom-vista]", dialogo);
  if (!vista) return;
  const anterior = ZOOM_GUIA[guiaProveedor.zoom];
  guiaProveedor.zoom = Math.max(0, Math.min(ZOOM_GUIA.length - 1, nivel));
  const escala = ZOOM_GUIA[guiaProveedor.zoom];
  // Conserva el punto que se miraba (el centro, o donde se hizo doble clic) al cambiar de tamaño.
  const centroX = punto ? punto.x : vista.clientWidth / 2;
  const centroY = punto ? punto.y : vista.clientHeight / 2;
  const relX = (vista.scrollLeft + centroX) / Math.max(1, vista.scrollWidth);
  const relY = (vista.scrollTop + centroY) / Math.max(1, vista.scrollHeight);
  vista.style.setProperty("--zoom-guia", String(escala));
  vista.classList.toggle("es-ampliada", escala > 1);
  $("#guia-zoom-nivel").textContent = escala === 1 ? "Ajustada" : `${String(escala).replace(".", ",")}×`;
  $$("[data-zoom-guia]", dialogo).forEach((boton) => {
    const paso = Number(boton.dataset.zoomGuia);
    boton.disabled = paso < 0 ? guiaProveedor.zoom === 0 : guiaProveedor.zoom === ZOOM_GUIA.length - 1;
  });
  if (anterior !== escala) {
    vista.scrollLeft = relX * vista.scrollWidth - centroX;
    vista.scrollTop = relY * vista.scrollHeight - centroY;
  }
}

function iniciarGuiaProveedor() {
  const guia = $("#guia-tallas");
  const zoom = $("#guia-zoom");
  if (!guia || !zoom) return;
  guia.addEventListener("click", (evento) => {
    const pestana = evento.target.closest("[data-guia-proveedor]");
    if (pestana) { elegirGuiaProveedor(pestana.dataset.guiaProveedor); return; }
    const ampliar = evento.target.closest("[data-ampliar-guia]");
    if (ampliar) { abrirZoomGuia(ampliar.dataset.ampliarGuia, ampliar); return; }
    if (evento.target.closest("[data-ir-guia-proveedor]")) irAGuiaProveedor();
  });
  // Pestañas con el teclado: flechas, Inicio y Fin (activación automática).
  $(".guia-proveedor-pestanas", guia)?.addEventListener("keydown", (evento) => {
    const orden = Object.keys(GUIAS_PROVEEDOR);
    const actual = orden.indexOf(guiaProveedor.elegida);
    const destino = { ArrowRight: actual + 1, ArrowLeft: actual - 1, Home: 0, End: orden.length - 1 }[evento.key];
    if (destino === undefined) return;
    evento.preventDefault();
    elegirGuiaProveedor(orden[(destino + orden.length) % orden.length], { foco: true });
  });
  window.matchMedia("(min-width: 960px)").addEventListener("change", componerGuiaProveedor);

  const vista = $("[data-zoom-vista]", zoom);
  zoom.addEventListener("click", (evento) => {
    const paso = evento.target.closest("[data-zoom-guia]");
    if (paso) fijarZoomGuia(guiaProveedor.zoom + Number(paso.dataset.zoomGuia));
  });
  zoom.addEventListener("keydown", (evento) => {
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return; // el zoom del navegador sigue siendo suyo
    if (evento.key === "+" || evento.key === "=") { evento.preventDefault(); fijarZoomGuia(guiaProveedor.zoom + 1); }
    else if (evento.key === "-" || evento.key === "_") { evento.preventDefault(); fijarZoomGuia(guiaProveedor.zoom - 1); }
    else if (evento.key === "0") { evento.preventDefault(); fijarZoomGuia(0); }
  });
  // Doble clic o doble toque: acerca a 2× en ese punto; en la imagen ya ampliada, vuelve a ajustarla.
  vista.addEventListener("dblclick", (evento) => {
    const caja = vista.getBoundingClientRect();
    fijarZoomGuia(guiaProveedor.zoom === 0 ? 2 : 0, { x: evento.clientX - caja.left, y: evento.clientY - caja.top });
  });
  // Arrastrar con el ratón para recorrer la imagen ampliada (en pantallas táctiles, el desplazamiento nativo).
  let arrastre = null;
  vista.addEventListener("pointerdown", (evento) => {
    if (evento.pointerType !== "mouse" || evento.button !== 0 || !vista.classList.contains("es-ampliada")) return;
    arrastre = { x: evento.clientX, y: evento.clientY, izquierda: vista.scrollLeft, arriba: vista.scrollTop };
    vista.setPointerCapture(evento.pointerId);
    vista.classList.add("es-arrastrando");
  });
  vista.addEventListener("pointermove", (evento) => {
    if (!arrastre) return;
    vista.scrollLeft = arrastre.izquierda - (evento.clientX - arrastre.x);
    vista.scrollTop = arrastre.arriba - (evento.clientY - arrastre.y);
  });
  const soltar = () => { arrastre = null; vista.classList.remove("es-arrastrando"); };
  vista.addEventListener("pointerup", soltar);
  vista.addEventListener("pointercancel", soltar);
  zoom.addEventListener("close", () => { guiaProveedor.abierta = ""; soltar(); });
}

/* ---------- Carrito ----------
   Cada línea es producto (clave interna) + variante (color) + talla EU. Se guarda en
   CONFIG.claveCarrito (V3). El carrito V2 (producto + talla) se migra una sola vez y nunca
   se borra ni se sobrescribe. */
function leerAlmacen(clave) {
  try {
    const texto = window.localStorage.getItem(clave);
    return texto === null ? { existe: false } : { existe: true, datos: JSON.parse(texto) };
  } catch (error) {
    return { existe: true, datos: undefined, error };
  }
}

const unidades = (lineas) => lineas.reduce((suma, linea) => suma + linea.cantidad, 0);

function limpiarLineaV3(bruta) {
  const producto = limpiarTexto(bruta?.producto);
  const variante = limpiarTexto(bruta?.variante);
  const talla = limpiarTexto(bruta?.talla).replace(/^eu\s*/i, "");
  const cantidad = Math.floor(Number(bruta?.cantidad));
  if (!producto || !variante || !talla || !(cantidad > 0)) return null;
  return { producto, variante, talla, cantidad: Math.min(CONFIG.cantidadMaxima, cantidad), precio: enteroPositivo(bruta?.precio) };
}

// Devuelve { estado: "vacio" | "valido" | "invalido", lineas, pendientes }. Las líneas
// repetidas se unen y las ilegibles se descartan una a una (sin perder el resto).
function leerCarritoV3() {
  const { existe, datos } = leerAlmacen(CONFIG.claveCarrito);
  if (!existe) return { estado: "vacio", lineas: [], pendientes: [] };
  if (!datos || typeof datos !== "object" || datos.version !== 3 || !Array.isArray(datos.lineas)) return { estado: "invalido", lineas: [], pendientes: [] };
  const lineas = new Map();
  datos.lineas.forEach((bruta) => {
    const linea = limpiarLineaV3(bruta);
    if (!linea) return;
    const clave = claveLinea(linea.producto, linea.variante, linea.talla);
    const previa = lineas.get(clave);
    lineas.set(clave, previa ? { ...previa, cantidad: Math.min(CONFIG.cantidadMaxima, previa.cantidad + linea.cantidad) } : linea);
  });
  const pendientes = (Array.isArray(datos.pendientes) ? datos.pendientes : [])
    .map((bruta) => ({
      id: limpiarTexto(bruta?.id),
      talla: limpiarTexto(bruta?.talla),
      cantidad: Math.max(1, Math.floor(Number(bruta?.cantidad)) || 1),
      nombre: limpiarTexto(bruta?.nombre),
      motivo: limpiarTexto(bruta?.motivo)
    }))
    .filter((pendiente) => pendiente.id && pendiente.talla);
  return { estado: "valido", lineas: [...lineas.values()], pendientes };
}

// Carrito V2 tal como lo leía la versión anterior: [{ id, talla, cantidad }].
function leerCarritoV2() {
  if (!CONFIG.claveCarritoAnterior) return [];
  const { datos } = leerAlmacen(CONFIG.claveCarritoAnterior);
  if (!Array.isArray(datos)) return [];
  const lineas = new Map();
  datos.forEach((linea) => {
    const id = limpiarTexto(linea?.id);
    const talla = limpiarTexto(linea?.talla).replace(/^eu\s*/i, "");
    const cantidad = Math.floor(Number(linea?.cantidad));
    if (!id || !talla || !(cantidad > 0)) return;
    const clave = `${id}__${talla}`;
    const previa = lineas.get(clave);
    lineas.set(clave, { id, talla, cantidad: Math.min(CONFIG.cantidadMaxima, (previa?.cantidad || 0) + cantidad) });
  });
  return [...lineas.values()];
}

function escribirCarrito(datos) {
  try {
    window.localStorage.setItem(CONFIG.claveCarrito, JSON.stringify(datos));
    return true;
  } catch (error) {
    console.warn("No se pudo guardar el carrito:", error);
    return false;
  }
}

function guardarCarrito() {
  return escribirCarrito({ version: 3, lineas: estado.carrito, pendientes: estado.pendientes });
}

// Una línea V2 solo se asigna si el registro se identifica sin ambigüedad.
function motivoSinMigrar(producto) {
  if (!producto) return "ya no está en el catálogo";
  if (producto.variantes.length > 1) return "el modelo ahora tiene varios colores y no sabemos cuál elegiste";
  if (!producto.referenciaRepetida) return "";
  const grupo = estado.productos.filter((otro) => otro.id === producto.id);
  return grupo.every((otro) => firmaComercial(otro) === firmaComercial(producto))
    ? ""
    : "la referencia se repite en el catálogo con datos distintos";
}

/* Migración V2 → V3: solo cuando V3 no existe o es ilegible, con el catálogo ya cargado.
   1. Se traducen las líneas V2 (las dudosas quedan como «pendientes», con sus datos originales).
   2. Se guarda V3, se vuelve a leer y se comprueba que líneas y unidades coinciden.
   3. V2 queda intacto. Si la comprobación falla, V3 se retira y se avisa. */
function migrarCarritoV2() {
  // Si otra pestaña ya migró mientras esta cargaba, se adopta su carrito (no se pisa).
  const yaMigrado = leerCarritoV3();
  if (yaMigrado.estado === "valido") {
    estado.carrito = yaMigrado.lineas;
    estado.pendientes = yaMigrado.pendientes;
    return { migradas: 0, pendientes: yaMigrado.pendientes.length };
  }
  const anteriores = leerCarritoV2();
  if (!anteriores.length) return { migradas: 0, pendientes: 0 };
  const lineas = new Map();
  const pendientes = [];
  anteriores.forEach(({ id, talla, cantidad }) => {
    const producto = estado.identificadoresV2.get(id);
    const motivo = motivoSinMigrar(producto);
    if (motivo) {
      pendientes.push({ id, talla, cantidad, nombre: producto ? producto.nombre : "", motivo });
      return;
    }
    const variante = producto.variantes[0];
    const clave = claveLinea(producto.clave, variante.id, talla);
    const previa = lineas.get(clave);
    lineas.set(clave, { producto: producto.clave, variante: variante.id, talla, cantidad: Math.min(CONFIG.cantidadMaxima, (previa?.cantidad || 0) + cantidad), precio: variante.precio });
  });
  const propuesta = { version: 3, lineas: [...lineas.values()], pendientes, migradoDesde: "v2" };
  const guardado = escribirCarrito(propuesta);
  const leido = leerCarritoV3();
  const correcto = guardado && leido.estado === "valido"
    && leido.lineas.length === propuesta.lineas.length
    && unidades(leido.lineas) === unidades(propuesta.lineas)
    && leido.pendientes.length === pendientes.length
    && unidades(propuesta.lineas) + unidades(pendientes) === unidades(anteriores);
  if (!correcto) {
    try { window.localStorage.removeItem(CONFIG.claveCarrito); } catch { /* sin acceso al almacenamiento */ }
    console.error("Gama & Talla: la migración del carrito no se pudo verificar; se conserva el carrito anterior sin cambios.");
    return { error: true };
  }
  estado.carrito = leido.lineas;
  estado.pendientes = leido.pendientes;
  return { migradas: leido.lineas.length, pendientes: leido.pendientes.length };
}

// Se llama cada vez que hay catálogo; solo hace algo la primera vez.
function prepararCarrito() {
  if (estado.carritoPreparado) return;
  estado.carritoPreparado = true;
  if (estado.carritoOrigen !== "v3") {
    const resultado = migrarCarritoV2();
    if (resultado.error) {
      estado.avisoCarrito = "No pudimos actualizar tu carrito guardado. Lo conservamos tal cual; vuelve a intentarlo recargando la página.";
    } else if (resultado.pendientes) {
      estado.avisoCarrito = "Actualizamos tu carrito. Algunos productos necesitan que los elijas de nuevo.";
    } else if (estado.carritoOrigen === "invalido") {
      estado.avisoCarrito = "No pudimos leer tu carrito guardado y empezamos uno nuevo.";
    }
  }
  estado.unidadesPrevias = 0;
}

const unidadesCarrito = () => (estado.catalogoListo ? unidades(lineasCarrito()) : unidades(estado.carrito)) + (estado.carritoPreparado ? 0 : estado.unidadesPrevias);

function actualizarInsignia() {
  const total = unidadesCarrito();
  const insignia = $("#insignia-carrito");
  if (insignia) { insignia.textContent = total > 99 ? "99+" : String(total); insignia.hidden = total === 0; }
  $("#boton-carrito")?.setAttribute("aria-label", `Abrir carrito, ${total} ${total === 1 ? "unidad" : "unidades"}`);
}

function notificarCarrito(mensaje) {
  const nodo = $("#carrito-notificacion");
  if (!nodo) return;
  nodo.textContent = mensaje;
  nodo.hidden = !mensaje;
}

function resolverLinea(linea) {
  const producto = productoPorClave(linea.producto);
  const variante = varianteDe(producto, linea.variante);
  return { ...linea, producto, variante };
}

// guardar = false: solo se revisa lo que se muestra (p. ej. al recibir el carrito de otra pestaña,
// que puede tener un catálogo más reciente). No se borra nada: las líneas que esta pestaña no
// reconoce se conservan guardadas, aunque no se muestran ni se cuentan.
/* Una línea solo se retira si el proveedor confirmó que esa talla se agotó, o si
   el producto ya no figura en el catálogo. Que la vigencia haya vencido NO la
   retira: pasa a POR REVISAR y se conserva, marcada. Y con datos de respaldo no
   se retira nada, porque un fallo de conexión no es un agotado. */
function motivoRetiro(linea) {
  const { producto, variante } = resolverLinea(linea);
  if (!producto || !variante) return "ausente";
  const suEstado = estadoTalla(producto, variante, linea.talla);
  if (suEstado === AGOTADO) return "agotada";
  if (suEstado === AUSENTE) return "ausente";
  return null;
}

// Etapa 24: nombre de cada línea mientras se pudo resolver, para nombrarla si después deja de estar publicada.
const nombresDeLineas = new Map();
function validarCarrito(notificar = true, { guardar = true } = {}) {
  if (!estado.catalogoListo) return [];
  // Datos de respaldo: no sabemos lo suficiente para retirar nada.
  if (estado.respaldo) { actualizarInsignia(); if (carritoDialogo()?.open) renderizarCarrito(); return []; }
  const retirados = [];
  const agotados = [];
  const ausentes = [];
  const validas = estado.carrito.filter((linea) => {
    const { producto, variante } = resolverLinea(linea);
    const clave = `${linea.producto}|${linea.variante}`;
    if (producto) nombresDeLineas.set(clave, `${nombreCompleto(producto)}${variante ? ` · ${variante.etiqueta}` : ""}`);
    const motivo = motivoRetiro(linea);
    if (!motivo) return true;
    const texto = `${producto ? nombresDeLineas.get(clave) : nombresDeLineas.get(clave) || linea.producto} (EU ${linea.talla})`;
    retirados.push(texto);
    (motivo === "agotada" ? agotados : ausentes).push(texto);
    return false;
  });
  if (retirados.length && guardar) {
    estado.carrito = validas;
    guardarCarrito();
    // Etapa 24: un producto que dejó de estar publicado (oculto o con su publicación vencida) no es un agotado.
    const aviso = [agotados.length ? `Retiramos del carrito los productos que el proveedor confirmó como agotados: ${agotados.join(", ")}.` : "",
      ausentes.length ? `Retiramos del carrito los productos que ya no están publicados en la tienda: ${ausentes.join(", ")}.` : ""].filter(Boolean).join(" ");
    // Si la validación es silenciosa (al refrescar en segundo plano), el aviso espera
    // a que se abra el carrito en lugar de perderse.
    if (notificar) notificarCarrito(aviso); else estado.avisoCarrito = aviso;
  }
  actualizarInsignia();
  if (carritoDialogo()?.open) renderizarCarrito();
  return retirados;
}

function agregarAlCarrito(claveProducto, idVariante, talla, cantidad = 1) {
  const producto = productoPorClave(claveProducto);
  const variante = varianteDe(producto, idVariante);
  if (!tallaValida(producto, variante, talla)) {
    // Una talla por revisar no entra al carrito como compra: primero se consulta.
    mostrarAvisoFlotante(estadoTalla(producto, variante, talla) === POR_REVISAR
      ? "Esa talla está por revisar. Consúltanos su disponibilidad antes de comprarla."
      : "Esa talla ya no está disponible en este color. Elige otra.", false);
    return false;
  }
  const pedido = Math.max(1, Math.min(CONFIG.cantidadMaxima, Math.floor(Number(cantidad) || 1)));
  const existente = estado.carrito.find((linea) => linea.producto === producto.clave && linea.variante === variante.id && linea.talla === String(talla));
  const previa = existente?.cantidad ?? 0;
  const final = Math.min(CONFIG.cantidadMaxima, previa + pedido);
  // La línea ya estaba en el máximo: no se añadió nada, así que no hay nada que confirmar.
  if (final === previa) {
    mostrarAvisoFlotante(`Máximo ${CONFIG.cantidadMaxima} unidades por color y talla. ${nombreCompleto(producto)} · ${variante.etiqueta} · EU ${talla}: ${final} en el carrito.`, true);
    return null;
  }
  if (existente) {
    existente.cantidad = final;
    existente.precio = variante.precio;
  } else {
    estado.carrito.push({ producto: producto.clave, variante: variante.id, talla: String(talla), cantidad: final, precio: variante.precio });
    nombresDeLineas.set(`${producto.clave}|${variante.id}`, `${nombreCompleto(producto)} · ${variante.etiqueta}`);
  }
  guardarCarrito();
  actualizarInsignia();
  animarInsignia();
  // Instantánea de lo añadido: la confirmación se pinta solo con estos datos, sin consultar la
  // ficha (que ya estará cerrada) ni depender de ningún elemento que pueda desaparecer.
  return Object.freeze({
    claveProducto: producto.clave,
    idVariante: variante.id,
    marca: producto.marca,
    categoria: producto.categoria,
    nombre: producto.nombre,
    descripcionFoto: `${nombreCompleto(producto)}, ${variante.etiqueta}`,
    foto: variante.imagenes[0],
    color: variante.etiqueta,
    referencia: variante.referencia,
    talla: String(talla),
    precio: variante.precio,
    precioAnterior: variante.precioAnterior,
    descuento: variante.descuento,
    anadida: final - previa,
    enLinea: final,
    recortada: previa + pedido > final
  });
}

/* ---------- Confirmación al añadir ----------
   Ventana propia sobre el detalle o el catálogo. Lee el carrito real ya actualizado, así que el
   producto recién añadido cuenta una sola vez. */
const confirmacionDialogo = () => $("#confirmacion-carrito");
let temporizadorConfirmacion = 0;

function pintarResumenConfirmacion() {
  const resumen = resumenCarrito(lineasComprables());
  const total = resumen.todosPorConfirmar ? "Por confirmar" : pesos(resumen.subtotal);
  $("#confirmacion-unidades").textContent = textoUnidades(resumen.unidades);
  $("#confirmacion-costo").textContent = total;
  $("#confirmacion-total").textContent = total;
  $("#confirmacion-nota").textContent = `${resumen.hayPorConfirmar && !resumen.todosPorConfirmar ? "No incluye los productos con precio por confirmar. " : ""}El costo de envío se confirma por WhatsApp y no está incluido en este valor.`;
}

function pintarProductoConfirmacion(anadido) {
  const { foto: ruta, descripcionFoto, marca: nombreMarca, categoria, nombre, color, referencia, talla, anadida, enLinea, recortada } = anadido;
  const foto = crearElemento("div", "confirmacion-foto");
  foto.append(crearImagenRuta(ruta, descripcionFoto, { perezosa: false }));

  const marca = crearElemento("p", "detalle-marca");
  marca.append(crearElemento("span", "detalle-marca-nombre", textoMarca(nombreMarca)), document.createTextNode(` · ${categoria}`));
  const precio = crearElemento("p", "detalle-precio confirmacion-precio");
  pintarPrecio(precio, anadido);
  const identidad = crearElemento("div", "confirmacion-identidad");
  identidad.append(marca, crearElemento("h3", "confirmacion-modelo", nombre), crearElemento("p", "confirmacion-referencia", `Ref. ${referencia}`), precio);

  const datos = crearElemento("dl", "confirmacion-datos");
  [["Color", color, "color"], ["Talla EU", talla, "talla"], ["Cantidad", anadida, "cantidad"]].forEach(([rotulo, valor, tipo]) => {
    const celda = crearElemento("div", `confirmacion-dato-${tipo}`);
    celda.append(crearElemento("dt", "", rotulo), crearElemento("dd", "", String(valor)));
    datos.append(celda);
  });

  const piezas = [foto, identidad, datos];
  if (recortada) piezas.push(crearElemento("p", "confirmacion-tope", `Máximo ${CONFIG.cantidadMaxima} unidades por color y talla: ya tienes ${enLinea} en el carrito.`));
  $("#confirmacion-producto").replaceChildren(...piezas);
}

/* Pasa de la ficha (o del catálogo) a la confirmación. Nunca hay dos diálogos abiertos a la vez:
   la ficha, si está abierta, se cierra en el mismo instante en que se abre la confirmación, y el
   foco que le tocaba a ella pasa a la confirmación. Cuando esta se cierra, el foco vuelve a la
   tarjeta de origen (si sigue en la página) y no a un botón de una ficha que ya no existe. */
function abrirConfirmacionCarrito(anadido, origen) {
  const dialogo = confirmacionDialogo();
  if (!dialogo) return;
  pintarProductoConfirmacion(anadido);
  pintarResumenConfirmacion();
  const detalle = modalProducto();
  if (detalle?.open) {
    origen = origenesFoco.get(detalle) ?? origen;
    origenesFoco.delete(detalle);
    cerrarDialogo(detalle);
  }
  // El segundo toque de un doble toque caería sobre esta ventana: durante un instante no recibe pulsaciones.
  dialogo.dataset.recien = "";
  window.clearTimeout(temporizadorConfirmacion);
  temporizadorConfirmacion = window.setTimeout(() => dialogo.removeAttribute("data-recien"), 320);
  abrirDialogo(dialogo, origen);
  $(".confirmacion-cuerpo", dialogo).scrollTop = 0;
  $("#confirmacion-titulo").focus({ preventScroll: true });
  marcarContenidoDebajo();
}

// En un teléfono bajo no todo cabe: el velo sobre las acciones avisa de que queda contenido debajo.
function marcarContenidoDebajo() {
  const dialogo = confirmacionDialogo();
  const cuerpo = dialogo && $(".confirmacion-cuerpo", dialogo);
  if (!cuerpo || !dialogo.open) return;
  $(".confirmacion", dialogo).toggleAttribute("data-mas-abajo", cuerpo.scrollHeight - cuerpo.clientHeight - cuerpo.scrollTop > 1);
}

function iniciarConfirmacion() {
  const dialogo = confirmacionDialogo();
  if (!dialogo) return;
  dialogo.addEventListener("click", (evento) => {
    if (evento.target.closest("[data-confirmacion-carrito]")) {
      // El carrito se abre sobre el catálogo (la ficha ya está cerrada) y, al cerrarlo, el foco
      // vuelve a la tarjeta de origen. Se cierra la confirmación primero: nunca dos a la vez.
      const origen = origenesFoco.get(dialogo);
      origenesFoco.delete(dialogo);
      cerrarDialogo(dialogo);
      abrirCarrito(origen);
      return;
    }
    // Seguir explorando: queda el catálogo, y el foco vuelve a la tarjeta de origen al cerrarse.
    if (evento.target.closest("[data-confirmacion-explorar]")) cerrarDialogo(dialogo);
  });
  $(".confirmacion-cuerpo", dialogo).addEventListener("scroll", marcarContenidoDebajo, { passive: true });
  window.addEventListener("resize", marcarContenidoDebajo, { passive: true });
  // Con el dedo, :active no es fiable: la respuesta se da al apoyarlo.
  const soltar = () => $$("[data-pulsado]", dialogo).forEach((boton) => boton.removeAttribute("data-pulsado"));
  dialogo.addEventListener("pointerdown", (evento) => {
    const boton = evento.target.closest(".confirmacion-acciones .boton");
    if (boton) boton.dataset.pulsado = "";
  }, { passive: true });
  ["pointerup", "pointercancel", "pointerleave"].forEach((tipo) => dialogo.addEventListener(tipo, soltar, { passive: true }));
}

function resumenCarrito(lineas) {
  const conPrecio = lineas.filter((linea) => linea.variante.precio > 0);
  const subtotal = conPrecio.reduce((suma, linea) => suma + linea.variante.precio * linea.cantidad, 0);
  return { unidades: unidades(lineas), subtotal, hayPorConfirmar: conPrecio.length < lineas.length, todosPorConfirmar: conPrecio.length === 0 };
}

/* Todas las líneas que siguen en el catálogo, cada una con su estado.
   Las agotadas y las que ya no existen las retira validarCarrito. */
function lineasCarrito() {
  return estado.carrito
    .map(resolverLinea)
    .filter((linea) => tallaOfrecida(linea.producto, linea.variante, linea.talla))
    .map((linea) => ({ ...linea, estado: estadoTalla(linea.producto, linea.variante, linea.talla) }));
}

// Las que se pueden pedir ahora: son las únicas que entran en NUEVO PEDIDO.
const lineasComprables = (lineas = lineasCarrito()) => lineas.filter((linea) => linea.estado === DISPONIBLE);
// Las que hay que consultar antes de comprar.
const lineasPorRevisar = (lineas = lineasCarrito()) => lineas.filter((linea) => linea.estado === POR_REVISAR);

function crearLineaCarrito(linea) {
  const { producto, variante, talla, cantidad } = linea;
  const clave = claveLinea(producto.clave, variante.id, talla);
  const porRevisar = linea.estado === POR_REVISAR;
  const item = crearElemento("li", `linea${porRevisar ? " linea-por-revisar" : ""}`);
  item.dataset.clave = clave;
  if (porRevisar) item.dataset.estado = POR_REVISAR;
  const media = crearElemento("div", "linea-media");
  media.append(crearImagenRuta(variante.imagenes[0], `${nombreCompleto(producto)}, ${variante.etiqueta}`));
  const info = crearElemento("div", "linea-info");
  info.append(
    crearElemento("p", "linea-nombre", nombreCompleto(producto)),
    crearElemento("p", "linea-meta", `EU ${talla} · ${variante.etiqueta}`),
    crearElemento("p", "linea-unitario", `${formatearPrecio(variante.precio)}${variante.precio > 0 ? " c/u" : ""} · Ref. ${variante.referencia}`)
  );
  // Se conserva en el carrito, pero no se envía como compra confirmada.
  if (porRevisar) {
    const marca = crearElemento("p", "linea-aviso", "Por revisar: no se incluye en el pedido hasta confirmarla.");
    marca.setAttribute("role", "note");
    info.append(marca);
  }
  // Etapa 17.1: una sola fila bajo el texto, con espacio para tocar: cantidad · subtotal · quitar.
  const controles = crearElemento("div", "linea-controles");
  const subtotal = crearElemento("p", "linea-subtotal", variante.precio > 0 ? pesos(variante.precio * cantidad) : "Por confirmar");
  const eliminar = crearBoton("boton-icono", crearIcono("icono-papelera"), { eliminar: clave });
  eliminar.setAttribute("aria-label", `Eliminar ${nombreCompleto(producto)}, ${variante.etiqueta}, EU ${talla} del carrito`);
  controles.append(crearSelectorCantidad(cantidad, `Cantidad de ${nombreCompleto(producto)}, ${variante.etiqueta}, talla EU ${talla}`, { linea: clave }), subtotal, eliminar);
  item.append(media, info, controles);
  return item;
}

// Productos del carrito anterior que no se pudieron asignar con certeza: se muestran tal cual.
function crearPendientes() {
  const bloque = crearElemento("section", "carrito-pendientes");
  bloque.setAttribute("aria-labelledby", "carrito-pendientes-titulo");
  const titulo = crearElemento("h3", "", "Revisa estos productos");
  titulo.id = "carrito-pendientes-titulo";
  const lista = crearElemento("ul");
  estado.pendientes.forEach((pendiente) => {
    const item = crearElemento("li");
    item.append(
      crearElemento("strong", "", pendiente.nombre || `Referencia ${pendiente.id}`),
      crearElemento("span", "", `${pendiente.nombre ? `Ref. ${pendiente.id} · ` : ""}EU ${pendiente.talla} · ${pendiente.cantidad} ${pendiente.cantidad === 1 ? "unidad" : "unidades"}`),
      crearElemento("span", "carrito-pendiente-motivo", `No los añadimos porque ${pendiente.motivo}.`)
    );
    lista.append(item);
  });
  bloque.append(
    titulo,
    crearElemento("p", "", "Estaban en tu carrito anterior y no pudimos identificar con certeza el producto. Ábrelos desde el catálogo y vuelve a añadirlos con su color y talla."),
    lista,
    crearBoton("boton-texto", "Entendido, quitar este aviso", { descartarPendientes: "" })
  );
  return bloque;
}

function renderizarCarrito({ selectorFoco = "" } = {}) {
  const cuerpo = $("#carrito-cuerpo");
  const pie = $("#carrito-pie");
  const complemento = $("#carrito-complemento");
  if (!cuerpo || !pie || !complemento) return;
  if (!estado.catalogoListo && (estado.carrito.length || estado.unidadesPrevias)) {
    const vacio = crearElemento("div", "carrito-vacio");
    vacio.append(crearElemento("h3", "", "No pudimos verificar el carrito"), crearElemento("p", "", "Necesitamos cargar el catálogo para comprobar los colores, las tallas y los precios."), crearBoton("boton boton-claro", "Reintentar", { reintentarCarrito: "" }));
    cuerpo.replaceChildren(vacio);
    pie.hidden = true;
    complemento.hidden = true;
    return;
  }
  const lineas = lineasCarrito();
  const bloques = estado.pendientes.length ? [crearPendientes()] : [];
  if (!lineas.length) {
    const vacio = crearElemento("div", "carrito-vacio");
    const dibujo = crearElemento("span", "carrito-vacio-icono"); dibujo.append(crearIcono("icono-bolsa"));
    const explorar = crearElemento("a", "boton boton-principal", "Explorar catálogo"); explorar.href = "#catalogo"; explorar.dataset.cerrar = "";
    vacio.append(dibujo, crearElemento("h3", "", "Tu carrito está vacío"), crearElemento("p", "", "Abre los detalles de una zapatilla, elige el color y la talla EU y añádela aquí. Puedes combinar varios pares."), explorar);
    cuerpo.replaceChildren(...bloques, vacio);
    pie.hidden = true;
    complemento.hidden = true;
    return;
  }
  const lista = crearElemento("ul", "lineas");
  lineas.forEach((linea) => lista.append(crearLineaCarrito(linea)));
  cuerpo.replaceChildren(...bloques, lista);
  pie.hidden = false;
  complemento.hidden = false;
  // El resumen y el pedido cuentan solo lo que se puede pedir ahora.
  const comprables = lineasComprables(lineas);
  const porRevisar = lineasPorRevisar(lineas);
  const resumen = resumenCarrito(comprables);
  $("#carrito-unidades").textContent = String(resumen.unidades);
  $("#carrito-subtotal").textContent = comprables.length === 0
    ? "Por confirmar"
    : resumen.todosPorConfirmar ? "Por confirmar" : pesos(resumen.subtotal);
  $("#carrito-nota").textContent = porRevisar.length && comprables.length === 0
    ? `${porRevisar.length === 1 ? "El producto de tu carrito está" : "Todos los productos de tu carrito están"} por revisar. Los conservamos aquí; escríbenos por WhatsApp y confirmamos su disponibilidad.`
    : porRevisar.length
    ? `${porRevisar.length} ${porRevisar.length === 1 ? "producto está" : "productos están"} por revisar y no ${porRevisar.length === 1 ? "entra" : "entran"} en el pedido. Los conservamos aquí para que los consultes.`
    : resumen.hayPorConfirmar && !resumen.todosPorConfirmar
      ? "Subtotal estimado sin incluir productos con precio por confirmar ni el envío. El vendedor confirmará el precio final."
      : "El subtotal es estimado y no incluye envío. El vendedor confirmará precio final y disponibilidad.";

  const enviar = $("#carrito-enviar");
  const consultar = botonConsultar();
  const sinPedido = comprables.length === 0;
  const envio = datosEnvioValidos();
  /* Sin nada que pedir, «Unidades 0» y «Subtotal $0» junto a productos visibles
     confunden: esas dos filas se ocultan y la nota explica la situación.
     «Envío: Por confirmar» se queda, porque sigue siendo cierto. */
  [$("#carrito-unidades"), $("#carrito-subtotal")].forEach((celda) => {
    const fila = celda?.closest("div");
    if (fila) fila.hidden = sinPedido;
  });
  enviar.dataset.sinPedido = String(sinPedido);
  // Sin datos de envío válidos y guardados, el pedido no se puede enviar (y la función que lo
  // envía lo comprueba otra vez: el aspecto del botón no basta).
  enviar.setAttribute("aria-disabled", String(sinPedido || !envio));
  enviar.dataset.sinEnvio = String(!envio);
  // Si no hay nada confirmado, no se ofrece ninguna acción de pedido normal ni se piden datos.
  enviar.hidden = sinPedido;
  pintarEnvioCarrito(sinPedido ? null : envio, sinPedido);
  sincronizarRespaldoCarrito(sinPedido ? null : pedidoCarritoActual());
  // CONSULTAR DISPONIBILIDAD: solo existe si hay algo por revisar, y solo lleva eso.
  consultar.hidden = porRevisar.length === 0;
  if (porRevisar.length) {
    const mensaje = crearMensajeConsulta(porRevisar);
    const demasiadoLargo = enlaceWhatsApp(mensaje).length > CONFIG.limiteEnlaceWhatsApp;
    consultar.href = enlaceWhatsApp(demasiadoLargo ? crearConsultaAlternativa(porRevisar) : mensaje);
    consultar.dataset.largo = String(demasiadoLargo);
    consultar.lastChild.textContent = "Consultar disponibilidad";
  } else {
    consultar.removeAttribute("href");
    consultar.dataset.largo = "false";
  }
  if (selectorFoco) $(selectorFoco, cuerpo)?.focus();
}

/* La acción de consulta se crea aquí, una sola vez, justo después de «Enviar pedido» (etapa
   16.1: ya no hay «Copiar pedido»; el pie lleva los datos de envío). */
function botonConsultar() {
  let boton = $("#carrito-consultar");
  if (boton) return boton;
  boton = crearElemento("a", "boton boton-whatsapp-suave boton-ancho");
  boton.id = "carrito-consultar";
  boton.target = "_blank";
  boton.rel = "noopener noreferrer";
  boton.hidden = true;
  boton.append(crearIcono("icono-whatsapp-solido"), document.createTextNode("Consultar disponibilidad"));
  $("#carrito-enviar").after(boton);
  return boton;
}

/* Dirección del carrito (etapa 17.1). Una fila breve con la ciudad y las acciones «Ver datos» y
   «Cambiar» (o «Agregar dirección» si falta); el nombre, el teléfono, la dirección completa y la
   nota van en el detalle desplegable (#carrito-envio). El aviso de «falta la dirección» queda junto
   al botón de enviar, en el pie, porque es lo que explica por qué está bloqueado. */
function fijarDetalleEnvio(abierto) {
  const ver = $("#carrito-envio-ver");
  const detalle = $("#carrito-envio");
  if (!ver || !detalle) return;
  ver.setAttribute("aria-expanded", String(abierto));
  const texto = abierto ? "Ocultar datos" : "Ver datos";
  if (ver.textContent !== texto) ver.textContent = texto;
  detalle.hidden = !abierto;
}

// Confirmación breve junto a la fila de la dirección (antes era el aviso azul de arriba).
function notificarEnvioCarrito(mensaje) {
  const nodo = $("#carrito-envio-confirmacion");
  if (!nodo) return;
  nodo.textContent = mensaje;
  nodo.hidden = !mensaje || !datosEnvioValidos();
  // La fila de la dirección y su confirmación se llevan a la vista (el pie fijo no las tapa).
  if (!nodo.hidden && carritoDialogo()?.open) nodo.scrollIntoView({ block: "nearest" });
}

function pintarEnvioCarrito(envio, sinPedido) {
  const entrega = $("#carrito-entrega");
  const aviso = $("#carrito-envio-aviso");
  const boton = $("#carrito-datos");
  const ver = $("#carrito-envio-ver");
  const confirmacion = $("#carrito-envio-confirmacion");
  if (!entrega || !aviso || !boton || !ver) return;
  entrega.hidden = sinPedido;
  aviso.hidden = sinPedido || Boolean(envio);
  // Con direcciones guardadas pero ninguna elegida (por ejemplo, se eliminó la elegida) se pide
  // elegir una: nunca se usa otra en su lugar.
  const hayGuardadas = libreta.direcciones.length > 0;
  const accion = envio ? "Cambiar" : hayGuardadas ? "Elegir dirección" : "Agregar dirección";
  $(".carrito-datos-texto", boton).textContent = accion;
  boton.setAttribute("aria-label", `${envio ? "Cambiar" : hayGuardadas ? "Elegir" : "Agregar"} dirección de envío`);
  $("#carrito-entrega-ciudad").textContent = envio ? envio.ciudad : hayGuardadas ? "Sin dirección elegida" : "Sin dirección";
  aviso.lastChild.textContent = hayGuardadas ? "Elige una dirección de envío para continuar." : "Completa tus datos de envío para continuar.";
  ver.hidden = !envio;
  const filaAutorizo = $("#carrito-autorizo-fila");
  if (filaAutorizo) { filaAutorizo.hidden = !envio; sincronizarAutorizacion(); }
  if (envio) {
    $("#carrito-envio-datos").replaceChildren(...filasDatosEnvio(envio));
    fijarDetalleEnvio(ver.getAttribute("aria-expanded") === "true");
  } else {
    fijarDetalleEnvio(false);
    if (confirmacion) { confirmacion.textContent = ""; confirmacion.hidden = true; }
  }
}

function filasDatosEnvio(envio) {
  return [["Nombre", envio.nombre], ["Teléfono", envio.telefono], ["Ciudad", envio.ciudad], ["Dirección", envio.direccion], ["Nota", envio.nota]]
    .filter(([, valor]) => valor)
    .map(([rotulo, valor]) => {
      const fila = crearElemento("div");
      fila.append(crearElemento("dt", "", rotulo), crearElemento("dd", "", valor));
      return fila;
    });
}

function ocultarRespaldoCarrito() {
  const respaldo = $("#carrito-respaldo");
  if (respaldo) respaldo.hidden = true;
  const area = $("#carrito-mensaje-completo");
  if (area) { area.hidden = true; area.value = ""; }
}

// El pedido del carrito tal como se enviaría AHORA, o null si no se puede pedir.
function pedidoCarritoActual(soloTexto = false) {
  const lineas = lineasComprables();
  const envio = datosEnvioValidos();
  if (!lineas.length || !envio) return null;
  const resumenVisual = soloTexto ? "" : resumenPedidos.estado(seleccionResumen(lineas))?.url;
  const mensaje = crearMensajePedido(lineas, envio, resumenVisual);
  return { lineas, envio, mensaje, largo: enlaceWhatsApp(mensaje).length > CONFIG.limiteEnlaceWhatsApp };
}

// El respaldo nunca ofrece un texto viejo: si el mensaje completo está a la vista, se rehace
// con el pedido y los datos de AHORA; si ya no hace falta (sin líneas, sin datos válidos o ya
// no es largo), se oculta y se vacía. Largo o no se decide siempre con el mensaje actual.
function sincronizarRespaldoCarrito(pedido) {
  actualizarOpcionTexto("carrito");
  const area = $("#carrito-mensaje-completo");
  if (!area) return;
  const estabaVisible = !area.hidden;
  if (!pedido?.largo) {
    ocultarRespaldoCarrito();
    if (estabaVisible && pedido) notificarCarrito("El pedido cambió. Revísalo y vuelve a enviarlo por WhatsApp.");
    return;
  }
  $("#carrito-respaldo").hidden = false;
  if (estabaVisible && area.value !== pedido.mensaje) {
    area.value = pedido.mensaje;
    notificarCarrito("El pedido cambió: actualizamos el mensaje completo de abajo.");
  }
}

// Pedido largo: el chat se abre con lo esencial y el mensaje completo se copia. Si no se puede
// copiar, se muestra entero para seleccionarlo: nunca se recorta en silencio.
function mostrarMensajeCompleto(area, mensaje) {
  area.value = mensaje;
  area.hidden = false;
  area.focus({ preventScroll: true });
  area.select();
  // El pie del carrito tiene desplazamiento propio: se lleva el mensaje a la vista.
  area.scrollIntoView({ block: "nearest" });
}

async function enviarPedidoCarrito(soloTexto = false) {
  const lineas = lineasComprables();
  if (!lineas.length) {
    notificarCarrito(lineasPorRevisar().length
      ? "Todos los productos del carrito están por revisar. Consúltanos su disponibilidad antes de hacer el pedido."
      : "Tu carrito está vacío. Añade al menos un producto.");
    return;
  }
  const envio = datosEnvioValidos();
  if (!envio) {
    notificarCarrito(libreta.direcciones.length ? "Elige una dirección de envío para continuar." : "Completa tus datos de envío para continuar.");
    $("#carrito-datos")?.focus();
    return;
  }
  if (!pedirAutorizacion($("#carrito-autorizo"), "Marca la autorización de datos para abrir WhatsApp con tu pedido.")) return;
  const resumenVisual = enlaceResumen("carrito", lineas, soloTexto);
  if (resumenVisual === null || !permitirEnvio("carrito")) return;
  const mensaje = crearMensajePedido(lineas, envio, resumenVisual);
  if (enlaceWhatsApp(mensaje).length <= CONFIG.limiteEnlaceWhatsApp) {
    abrirWhatsApp(mensaje);
    // No se vacía el carrito: abrir WhatsApp no confirma una compra.
    return;
  }
  const abierto = abrirWhatsApp(crearMensajeAlternativo(lineas, envio, resumenVisual));
  const copiado = await copiarTexto(mensaje);
  // Mientras se copiaba pudo cambiar el pedido o los datos: el mensaje de antes ya no se
  // muestra ni se da por bueno; el respaldo ya quedó sincronizado con el pedido actual.
  if (pedidoCarritoActual(soloTexto)?.mensaje !== mensaje) {
    notificarCarrito("El pedido cambió mientras preparábamos el mensaje. Revísalo y vuelve a enviarlo por WhatsApp.");
    return;
  }
  $("#carrito-respaldo").hidden = false;
  // El mensaje completo vive en la zona con desplazamiento (ya no en el pie): se lleva a la vista.
  $("#carrito-respaldo").scrollIntoView({ block: "nearest" });
  if (copiado) {
    notificarCarrito("El pedido es largo: copiamos el mensaje completo. Pégalo en el chat de WhatsApp que se abrió.");
  } else {
    mostrarMensajeCompleto($("#carrito-mensaje-completo"), mensaje);
    notificarCarrito(abierto ? "No pudimos copiar automáticamente. Selecciona el mensaje completo de abajo y pégalo en WhatsApp." : "Copia el mensaje completo de abajo y pégalo en WhatsApp.");
  }
}

async function abrirCarrito(origen) {
  notificarCarrito(estado.avisoCarrito || "");
  notificarEnvioCarrito("");
  fijarDetalleEnvio(false);
  estado.avisoCarrito = "";
  renderizarCarrito();
  abrirDialogo(carritoDialogo(), origen);
  await refrescarCatalogo();
  prepararResumen("carrito");
  validarCarrito();
  // Al refrescar se pudo retirar algo en silencio: ese aviso se muestra ahora.
  if (estado.avisoCarrito) {
    notificarCarrito(estado.avisoCarrito);
    estado.avisoCarrito = "";
  }
  renderizarCarrito();
}

async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const area = crearElemento("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    (carritoDialogo()?.open ? carritoDialogo() : modalProducto()?.open ? modalProducto() : document.body).append(area);
    area.select();
    let resultado = false;
    try { resultado = document.execCommand("copy"); } catch { resultado = false; }
    area.remove();
    return resultado;
  }
}

/* ---------- Ventana de datos de envío (etapas 16.1 y 16.2) ----------
   La misma para el carrito y para «Pedir este par», con tres vistas: el gestor de direcciones
   guardadas, el formulario (nueva dirección o editar una) y, desde la ficha, la revisión del par.
   Guardar valida y guarda; NO abre WhatsApp. Cancelar (o Escape) no toca lo que estaba guardado.
   Nunca se cambia de dirección en silencio: si falta la elegida, se pide elegir otra. */
const ventanaEnvio = () => $("#datos-envio");
let contextoEnvio = "carrito";
let editandoDireccion = null;    // id de la dirección del formulario; null = dirección nueva
let eliminandoDireccion = null;  // id con la confirmación de borrado a la vista

const VISTAS_ENVIO = ["#envio-formulario", "#envio-libreta", "#envio-revision"];
function mostrarVistaEnvio(selector) {
  VISTAS_ENVIO.forEach((otra) => { const nodo = $(otra); if (nodo) nodo.hidden = otra !== selector; });
}

function abrirEnvio(contexto, origen) {
  const dialogo = ventanaEnvio();
  if (!dialogo) return;
  contextoEnvio = contexto;
  // Primero se abre: la revisión solo se pinta con la ventana abierta.
  abrirDialogo(dialogo, origen);
  if (contexto === "directo" && datosEnvioValidos()) {
    mostrarRevisionEnvio();
    $("#envio-revision-titulo")?.focus({ preventScroll: true });
    return;
  }
  if (libreta.direcciones.length) {
    mostrarGestorEnvio();
    enfocarGestor();
    return;
  }
  mostrarFormularioEnvio(null);
  $("#envio-nombre")?.focus({ preventScroll: true });
}

function avisoFormularioEnvio(texto) {
  const nodo = $("#envio-formulario-aviso");
  if (!nodo) return;
  nodo.textContent = texto || "";
  nodo.hidden = !texto;
}

// Formulario de una dirección: la indicada (editar) o una nueva. Se rellena con lo GUARDADO: lo
// que se escribió y se canceló no se conserva.
// Las casillas del carrito y de la revisión siguen a la autorización de la visita; la del formulario
// siempre nace desmarcada. Marcar o desmarcar una cambia la autorización de la visita.
function sincronizarAutorizacion() {
  for (const id of ["#carrito-autorizo", "#envio-autorizo-revision"]) { const c = $(id); if (c) c.checked = autorizacionVisita; }
}
function fijarAutorizacion(valor) {
  autorizacionVisita = Boolean(valor);
  sincronizarAutorizacion();
  if (autorizacionVisita) { const e = $("#envio-autorizo-error"); if (e) { e.textContent = ""; e.hidden = true; } }
}
function pedirAutorizacion(casilla, mensaje) {
  if (autorizacionVisita) return true;
  notificarCarrito(mensaje);
  casilla?.focus();
  return false;
}

function mostrarFormularioEnvio(id = null) {
  const actual = id ? direccionPorId(id) : null;
  editandoDireccion = actual ? actual.id : null;
  CAMPOS_ENVIO.forEach(({ id: campo }) => {
    $(`#envio-${campo}`).value = actual?.[campo] || "";
    limpiarErrorEnvio(campo);
  });
  $("#envio-autorizo").checked = false;
  const errorAutorizo = $("#envio-autorizo-error");
  if (errorAutorizo) { errorAutorizo.textContent = ""; errorAutorizo.hidden = true; }
  $("#envio-titulo").textContent = actual ? "Editar dirección de envío" : (libreta.direcciones.length ? "Nueva dirección de envío" : "Datos de envío");
  $("#envio-guardar").textContent = actual ? "Guardar cambios" : (contextoEnvio === "directo" ? "Guardar y revisar el pedido" : "Guardar dirección");
  avisoFormularioEnvio(libreta.aviso);
  mostrarVistaEnvio("#envio-formulario");
}

function limpiarErrorEnvio(id) {
  const campo = $(`#envio-${id}`);
  const error = $(`#envio-${id}-error`);
  campo?.removeAttribute("aria-invalid");
  if (error) { error.textContent = ""; error.hidden = true; }
}

const notaSinGuardar = (guardada) => (guardada ? ""
  : libreta.intacta ? " No la guardamos para no modificar las direcciones de una versión más nueva de la tienda: servirá durante esta visita."
    : " Este navegador no nos deja guardarla: servirá durante esta visita, pero no se recordará.");

// Mientras se guarda una dirección, otras pulsaciones (doble clic, Enter repetido) no hacen nada.
let guardandoDireccion = false;

async function guardarEnvio(evento) {
  evento.preventDefault();
  if (guardandoDireccion) return;
  const bruto = Object.fromEntries(CAMPOS_ENVIO.map(({ id }) => [id, $(`#envio-${id}`).value]));
  const { valido, datos, errores } = validarEnvio(bruto);
  CAMPOS_ENVIO.forEach(({ id }) => {
    limpiarErrorEnvio(id);
    if (!errores[id]) return;
    $(`#envio-${id}`).setAttribute("aria-invalid", "true");
    const error = $(`#envio-${id}-error`);
    error.textContent = errores[id];
    error.hidden = false;
  });
  const autorizo = $("#envio-autorizo");
  const errorAutorizo = $("#envio-autorizo-error");
  const sinAutorizar = !autorizo.checked;
  errorAutorizo.textContent = sinAutorizar ? "Marca la autorización para guardar tu dirección y poder enviar el pedido por WhatsApp." : "";
  errorAutorizo.hidden = !sinAutorizar;
  autorizo.setAttribute("aria-invalid", String(sinAutorizar));
  if (sinAutorizar) autorizo.setAttribute("aria-describedby", "envio-autorizo-error"); else autorizo.removeAttribute("aria-describedby");
  if (!valido || sinAutorizar) {
    const primero = CAMPOS_ENVIO.find(({ id }) => errores[id]);
    (primero ? $(`#envio-${primero.id}`) : autorizo).focus();
    return;
  }
  // Editar cambia SOLO esa dirección; añadir no toca las demás y elige la nueva. Ambas cosas se
  // hacen sobre la última libreta guardada (otra pestaña pudo cambiarla).
  const editadaId = editandoDireccion;
  const idNueva = nuevoIdDireccion();
  const guardar = $("#envio-guardar");
  guardandoDireccion = true;
  guardar.setAttribute("aria-busy", "true");
  let r;
  try {
    r = await operarLibreta((base) => {
      if (editadaId && base.direcciones.some((d) => d.id === editadaId)) {
        return { direcciones: base.direcciones.map((d) => (d.id === editadaId ? congelarDireccion(d.id, datos) : d)), seleccionada: base.seleccionada, editada: true };
      }
      if (base.direcciones.length >= MAXIMO_DIRECCIONES) return { error: "llena" };
      // Una edición de una dirección que otra pestaña eliminó se guarda como dirección nueva.
      return { direcciones: [...base.direcciones, congelarDireccion(idNueva, datos)], seleccionada: idNueva, eliminadaEnOtra: Boolean(editadaId) };
    });
  } finally {
    guardandoDireccion = false;
    guardar.removeAttribute("aria-busy");
  }
  if (r.error === "llena") {
    avisoFormularioEnvio(`Puedes guardar hasta ${MAXIMO_DIRECCIONES} direcciones. Elimina alguna para añadir otra.`);
    return;
  }
  const nota = notaSinGuardar(r.guardada);
  editandoDireccion = null;
  fijarAutorizacion(true);
  // El resumen, el envío y los respaldos largos se rehacen con la dirección actual.
  renderizarCarrito();
  actualizarRevisionEnvio();
  if (r.editada) {
    mostrarGestorEnvio(`Dirección actualizada.${nota}`);
    enfocarGestor(editadaId);
    return;
  }
  const previa = r.eliminadaEnOtra ? " Esa dirección se había eliminado en otra pestaña: la guardamos como una dirección nueva." : "";
  if (contextoEnvio === "directo") {
    mostrarRevisionEnvio(`${previa}${nota}`.trim());
    $("#envio-revision-titulo")?.focus({ preventScroll: true });
    return;
  }
  cerrarDialogo(ventanaEnvio());
  notificarEnvioCarrito(`Dirección elegida para este pedido.${previa}${nota}`);
  prepararResumen("carrito");
}

function cancelarFormularioEnvio() {
  const editada = editandoDireccion;
  editandoDireccion = null;
  if (libreta.direcciones.length) {
    mostrarGestorEnvio();
    enfocarGestor(editada);
  } else {
    cerrarDialogo(ventanaEnvio());
  }
}

// ---------- Gestor de direcciones guardadas
function mostrarGestorEnvio(mensaje = "") {
  eliminandoDireccion = null;
  $("#envio-titulo").textContent = "Dirección de envío";
  pintarGestorEnvio(mensaje);
  mostrarVistaEnvio("#envio-libreta");
}

function avisoGestor(mensaje) {
  const pedirEleccion = libreta.direcciones.length && !datosEnvioValidos() ? "Elige la dirección para el pedido antes de enviarlo." : "";
  $("#envio-libreta-aviso").textContent = [mensaje || pedirEleccion, libreta.aviso].filter(Boolean).join(" ");
}

function pintarGestorEnvio(mensaje = "") {
  const lista = $("#envio-direcciones");
  if (!lista) return;
  lista.replaceChildren(...(libreta.direcciones.length
    ? libreta.direcciones.map(itemDireccion)
    : [crearElemento("li", "envio-direcciones-vacia", "No hay direcciones guardadas en este navegador.")]));
  avisoGestor(mensaje);
  actualizarGestorSeleccion();
  const nueva = $("#envio-nueva");
  const llena = libreta.direcciones.length >= MAXIMO_DIRECCIONES;
  nueva.setAttribute("aria-disabled", String(llena));
  nueva.title = llena ? `Puedes guardar hasta ${MAXIMO_DIRECCIONES} direcciones.` : "";
}

// Sin repintar la lista (el foco sigue en la opción): marca la elegida y el botón de continuar.
function actualizarGestorSeleccion() {
  $$("#envio-direcciones .envio-direccion").forEach((item) => {
    const elegida = item.dataset.direccion === libreta.seleccionada;
    item.classList.toggle("es-seleccionada", elegida);
    const radio = $("input[type='radio']", item);
    if (radio) radio.checked = elegida;
  });
  const usar = $("#envio-usar");
  if (usar) {
    usar.textContent = contextoEnvio === "directo" ? "Revisar el pedido" : "Usar esta dirección";
    usar.setAttribute("aria-disabled", String(!datosEnvioValidos()));
  }
}

function itemDireccion(direccion) {
  const item = crearElemento("li", "envio-direccion");
  item.dataset.direccion = direccion.id;
  const opcion = crearElemento("label", "envio-direccion-opcion");
  const radio = document.createElement("input");
  radio.type = "radio";
  radio.name = "envio-direccion";
  radio.value = direccion.id;
  const texto = crearElemento("span", "envio-direccion-texto");
  texto.append(crearElemento("strong", "", direccion.nombre),
    crearElemento("span", "", `${direccion.direccion}, ${direccion.ciudad}`),
    crearElemento("span", "", direccion.telefono));
  if (direccion.nota) texto.append(crearElemento("span", "envio-direccion-nota", direccion.nota));
  opcion.append(radio, texto);
  const resumen = `${direccion.nombre}, ${direccion.direccion}, ${direccion.ciudad}`;
  const editar = crearBoton("boton boton-texto envio-direccion-boton", "Editar", { envioEditarId: direccion.id });
  editar.setAttribute("aria-label", `Editar la dirección: ${resumen}`);
  const eliminar = crearBoton("boton boton-texto envio-direccion-boton", "Eliminar", { envioEliminar: direccion.id });
  eliminar.setAttribute("aria-label", `Eliminar la dirección: ${resumen}`);
  const acciones = crearElemento("div", "envio-direccion-acciones");
  acciones.append(editar, eliminar);
  item.append(opcion, acciones);
  if (eliminandoDireccion === direccion.id) {
    const confirmar = crearElemento("div", "envio-direccion-confirmar");
    confirmar.setAttribute("role", "group");
    confirmar.setAttribute("aria-label", `Confirmar: eliminar la dirección ${resumen}`);
    confirmar.append(crearElemento("p", "", "¿Eliminar esta dirección de este navegador? No se puede deshacer."),
      crearBoton("boton boton-secundario envio-direccion-boton", "Sí, eliminar", { envioConfirmarEliminar: direccion.id }),
      crearBoton("boton boton-claro envio-direccion-boton", "Conservar", { envioConservar: direccion.id }));
    item.append(confirmar);
  }
  return item;
}

function enfocarGestor(id = null) {
  const objetivo = (id && $(`#envio-direcciones [data-direccion="${CSS.escape(id)}"] input`))
    || $("#envio-direcciones input:checked") || $("#envio-direcciones input") || $("#envio-nueva");
  objetivo?.focus({ preventScroll: true });
}

// ¿Cambió la lista (otra pestaña añadió o quitó algo)? Entonces hay que repintarla entera.
const firmaDirecciones = () => libreta.direcciones.map((d) => JSON.stringify(d)).join("|");

async function seleccionarDireccion(id) {
  const antes = firmaDirecciones();
  const r = await operarLibreta((base) => (base.direcciones.some((d) => d.id === id)
    ? { direcciones: base.direcciones, seleccionada: id }
    : { error: "no-existe" }));
  renderizarCarrito();
  actualizarRevisionEnvio();
  if (r.error) {
    pintarGestorEnvio("Esa dirección ya no está guardada: cambió en otra pestaña. Elige otra.");
    enfocarGestor();
    return;
  }
  const mensaje = r.guardada ? "Dirección elegida para el pedido." : "Dirección elegida para esta visita: este navegador no nos deja recordarla.";
  if (firmaDirecciones() !== antes) { pintarGestorEnvio(mensaje); enfocarGestor(id); return; }
  actualizarGestorSeleccion();
  avisoGestor(mensaje);
}

async function eliminarDireccion(id) {
  const r = await operarLibreta((base) => {
    if (!base.direcciones.some((d) => d.id === id)) return { error: "no-existe" };
    const eraLaElegida = base.seleccionada === id;
    // Nunca se elige otra en silencio.
    return { direcciones: base.direcciones.filter((d) => d.id !== id), seleccionada: eraLaElegida ? null : base.seleccionada, eraLaElegida };
  });
  eliminandoDireccion = null;
  renderizarCarrito();
  actualizarRevisionEnvio();
  if (r.error) {
    pintarGestorEnvio("Esa dirección ya se había eliminado en otra pestaña.");
    enfocarGestor();
    return;
  }
  const mensaje = !r.eraLaElegida ? "Dirección eliminada."
    : libreta.direcciones.length ? "Eliminaste la dirección elegida. Elige otra antes de enviar el pedido."
      : "Eliminaste la dirección. Añade una para poder enviar el pedido.";
  pintarGestorEnvio(`${mensaje}${r.guardada ? "" : " El cambio vale solo para esta visita: este navegador no nos deja guardarlo."}`);
  enfocarGestor();
}

function usarDireccionElegida() {
  if (!datosEnvioValidos()) {
    avisoGestor("Elige una dirección de la lista o añade una nueva.");
    enfocarGestor();
    return;
  }
  if (contextoEnvio === "directo") {
    mostrarRevisionEnvio();
    $("#envio-revision-titulo")?.focus({ preventScroll: true });
    return;
  }
  cerrarDialogo(ventanaEnvio());
  notificarEnvioCarrito("Dirección elegida para este pedido.");
}

// Otra pestaña cambió la libreta: se vuelve a leer y se actualizan selección, resumen, envío,
// respaldos y lo que esté a la vista. No se escribe nada en respuesta.
function alCambiarLibretaEnOtraPestana(evento) {
  if (evento.storageArea !== localStorage || (evento.key !== CLAVE_DIRECCIONES && evento.key !== null)) return;
  if (!libreta.persistente) return;   // esta pestaña trabaja solo en memoria
  const editando = editandoDireccion;
  leerLibreta();
  renderizarCarrito();
  actualizarRevisionEnvio();
  const dialogo = ventanaEnvio();
  if (!dialogo?.open) return;
  if (!$("#envio-libreta").hidden) {
    eliminandoDireccion = null;
    pintarGestorEnvio("Tus direcciones cambiaron en otra pestaña.");
  } else if (!$("#envio-formulario").hidden && editando && !direccionPorId(editando)) {
    editandoDireccion = null;
    $("#envio-titulo").textContent = "Nueva dirección de envío";
    $("#envio-guardar").textContent = contextoEnvio === "directo" ? "Guardar y revisar el pedido" : "Guardar dirección";
    avisoFormularioEnvio("Esta dirección se eliminó en otra pestaña. Si guardas, se añadirá como una dirección nueva.");
  } else if (!$("#envio-revision").hidden && !datosEnvioValidos()) {
    $("#envio-aviso").textContent = "La dirección elegida ya no está disponible (cambió en otra pestaña). Elige una antes de enviar.";
  }
}

// El par que se pediría AHORA desde la ficha, o null si ya no se puede pedir.
function lineaDirecta() {
  const actual = detalleActual();
  if (!actual || !estado.detalle) return null;
  const { producto, variante } = actual;
  const talla = estado.detalle.talla;
  if (!talla || !tallaValida(producto, variante, talla) || !cantidadValida(estado.detalle.cantidad)) return null;
  return { producto, variante, talla, cantidad: estado.detalle.cantidad };
}

function mostrarRevisionEnvio(aviso = "") {
  mostrarVistaEnvio("#envio-revision");
  $("#envio-titulo").textContent = "Revisa tu pedido";
  $("#envio-respaldo").hidden = true;
  $("#envio-respaldo").value = "";
  $("#envio-aviso").textContent = aviso;
  actualizarRevisionEnvio();
  prepararResumen("directo");
}

// Se repinta con el estado actual (talla, cantidad, disponibilidad y datos guardados).
function actualizarRevisionEnvio() {
  const dialogo = ventanaEnvio();
  if (!dialogo?.open || contextoEnvio !== "directo" || $("#envio-revision").hidden) return;
  const linea = lineaDirecta();
  const envio = datosEnvioValidos();
  const par = $("#envio-revision-par");
  if (linea) {
    const { producto, variante, talla, cantidad } = linea;
    const filas = [["Modelo", producto.nombre], ["Marca", textoMarca(producto.marca)], ["Color", variante.etiqueta], ["Referencia", variante.referencia],
      ["Talla EU", talla], ["Cantidad", String(cantidad)],
      ["Precio unit.", formatearPrecio(variante.precio)], ["Subtotal", variante.precio > 0 ? pesos(variante.precio * cantidad) : "Precio por confirmar"]];
    par.replaceChildren(...filas.map(([rotulo, valor]) => { const fila = crearElemento("div"); fila.append(crearElemento("dt", "", rotulo), crearElemento("dd", "", valor)); return fila; }));
  } else {
    par.replaceChildren(crearElemento("p", "envio-sin-par", "Esta talla ya no se puede pedir. Vuelve a la ficha y elige otra, o consúltala por WhatsApp."));
  }
  $("#envio-revision-datos").replaceChildren(...(envio ? filasDatosEnvio(envio) : []));
  const enviar = $("#envio-enviar");
  enviar.setAttribute("aria-disabled", String(!linea || !envio));
  actualizarOpcionTexto("directo");
  // Mismo criterio que en el carrito: el respaldo visible sigue al par y a los datos actuales
  // (precio, referencia, disponibilidad); si ya no hay pedido largo posible, se retira.
  const respaldo = $("#envio-respaldo");
  if (respaldo.hidden) return;
  const pedido = pedidoDirectoActual();
  if (pedido?.largo) {
    if (respaldo.value !== pedido.mensaje) {
      respaldo.value = pedido.mensaje;
      $("#envio-aviso").textContent = "El pedido cambió: actualizamos el mensaje completo de abajo.";
    }
    return;
  }
  respaldo.hidden = true;
  respaldo.value = "";
  $("#envio-aviso").textContent = pedido ? "El pedido cambió. Revísalo y vuelve a enviarlo por WhatsApp." : "";
}

// El par de la ficha tal como se pediría AHORA, o null si no se puede pedir.
function pedidoDirectoActual(soloTexto = false) {
  const linea = lineaDirecta();
  const envio = datosEnvioValidos();
  if (!linea || !envio) return null;
  const resumenVisual = soloTexto ? "" : resumenPedidos.estado(seleccionResumen([linea]))?.url;
  const mensaje = crearMensajePedido([linea], envio, resumenVisual);
  return { linea, envio, mensaje, largo: enlaceWhatsApp(mensaje).length > CONFIG.limiteEnlaceWhatsApp };
}

// Pedido de UN par: solo esa línea y su cantidad; no toca el carrito.
async function enviarPedidoDirecto(soloTexto = false) {
  const linea = lineaDirecta();
  const envio = datosEnvioValidos();
  const aviso = $("#envio-aviso");
  if (!envio) {
    // Sin dirección elegida no se envía ni se usa otra: se pide elegir (o añadir) una.
    if (libreta.direcciones.length) { mostrarGestorEnvio("Elige la dirección para este pedido."); enfocarGestor(); }
    else { mostrarFormularioEnvio(null); $("#envio-nombre").focus(); }
    return;
  }
  if (!linea) { aviso.textContent = "Esta talla ya no se puede pedir. Vuelve a la ficha y elige otra."; actualizarRevisionEnvio(); return; }
  if (!autorizacionVisita) { aviso.textContent = "Marca la autorización de datos para abrir WhatsApp con tu pedido."; $("#envio-autorizo-revision")?.focus(); return; }
  const resumenVisual = enlaceResumen("directo", [linea], soloTexto);
  if (resumenVisual === null || !permitirEnvio("directo")) return;
  const mensaje = crearMensajePedido([linea], envio, resumenVisual);
  if (enlaceWhatsApp(mensaje).length <= CONFIG.limiteEnlaceWhatsApp) {
    if (abrirWhatsApp(mensaje)) aviso.textContent = "Abrimos WhatsApp con tu pedido. Tu carrito no cambió.";
    return;
  }
  const abierto = abrirWhatsApp(crearMensajeAlternativo([linea], envio, resumenVisual));
  const copiado = await copiarTexto(mensaje);
  // Si mientras se copiaba cambió el par, los datos o se cerró la revisión, no se muestra
  // ni se da por copiado el mensaje de antes.
  if (pedidoDirectoActual(soloTexto)?.mensaje !== mensaje || !ventanaEnvio()?.open || contextoEnvio !== "directo" || $("#envio-revision").hidden) {
    aviso.textContent = "El pedido cambió mientras preparábamos el mensaje. Revísalo y vuelve a enviarlo por WhatsApp.";
    return;
  }
  if (copiado) {
    aviso.textContent = "El pedido es largo: copiamos el mensaje completo. Pégalo en el chat de WhatsApp que se abrió.";
  } else {
    mostrarMensajeCompleto($("#envio-respaldo"), mensaje);
    aviso.textContent = abierto ? "No pudimos copiar automáticamente. Selecciona el mensaje completo de abajo y pégalo en WhatsApp." : "Copia el mensaje completo de abajo y pégalo en WhatsApp.";
  }
}

function iniciarEnvio() {
  leerLibreta();
  window.addEventListener("storage", alCambiarLibretaEnOtraPestana);
  const dialogo = ventanaEnvio();
  if (!dialogo) return;
  // Las casillas nacen desmarcadas en cada visita (Firefox restaura su estado al recargar).
  autorizacionVisita = false;
  sincronizarAutorizacion();
  $("#envio-autorizo").checked = false;
  $("#envio-formulario").addEventListener("submit", guardarEnvio);
  $("#envio-autorizo")?.addEventListener("change", (e) => { if (e.target.checked) { const err = $("#envio-autorizo-error"); err.textContent = ""; err.hidden = true; e.target.removeAttribute("aria-invalid"); } });
  for (const id of ["#carrito-autorizo", "#envio-autorizo-revision"]) $(id)?.addEventListener("change", (e) => fijarAutorizacion(e.target.checked));
  CAMPOS_ENVIO.forEach(({ id }) => $(`#envio-${id}`)?.addEventListener("input", () => limpiarErrorEnvio(id)));
  dialogo.addEventListener("click", (evento) => {
    const objetivo = evento.target;
    const con = (selector) => objetivo.closest(selector);
    if (con("[data-envio-editar]")) { mostrarGestorEnvio(); enfocarGestor(); return; }
    if (con("#envio-enviar")) { enviarPedidoDirecto(); return; }
    if (con("#envio-enviar-sin-fotos")) { enviarPedidoDirecto(true); return; }
    if (con("#envio-usar")) { usarDireccionElegida(); return; }
    if (con("[data-envio-cancelar]")) { cancelarFormularioEnvio(); return; }
    if (con("[data-envio-nueva]")) {
      if (libreta.direcciones.length >= MAXIMO_DIRECCIONES) { avisoGestor(`Puedes guardar hasta ${MAXIMO_DIRECCIONES} direcciones. Elimina alguna para añadir otra.`); return; }
      mostrarFormularioEnvio(null);
      $("#envio-nombre").focus();
      return;
    }
    const editar = con("[data-envio-editar-id]");
    if (editar) { mostrarFormularioEnvio(editar.dataset.envioEditarId); $("#envio-nombre").focus(); return; }
    const eliminar = con("[data-envio-eliminar]");
    if (eliminar) {
      eliminandoDireccion = eliminar.dataset.envioEliminar;
      pintarGestorEnvio("");
      $(`[data-envio-confirmar-eliminar="${CSS.escape(eliminandoDireccion)}"]`)?.focus();
      return;
    }
    const conservar = con("[data-envio-conservar]");
    if (conservar) {
      const id = conservar.dataset.envioConservar;
      eliminandoDireccion = null;
      pintarGestorEnvio("");
      $(`[data-envio-eliminar="${CSS.escape(id)}"]`)?.focus();
      return;
    }
    const confirmar = con("[data-envio-confirmar-eliminar]");
    if (confirmar) eliminarDireccion(confirmar.dataset.envioConfirmarEliminar);
  });
  dialogo.addEventListener("change", (evento) => {
    if (evento.target.name === "envio-direccion" && evento.target.checked) seleccionarDireccion(evento.target.value);
  });
}

function iniciarCarrito() {
  const v3 = leerCarritoV3();
  estado.carritoOrigen = v3.estado === "valido" ? "v3" : v3.estado;
  estado.carrito = v3.lineas;
  estado.pendientes = v3.pendientes;
  // Mientras llega el catálogo, la insignia cuenta el carrito anterior que se va a migrar.
  estado.unidadesPrevias = estado.carritoOrigen === "v3" ? 0 : unidades(leerCarritoV2());
  actualizarInsignia();
  $("#boton-carrito")?.addEventListener("click", (evento) => abrirCarrito(evento.currentTarget));
  document.addEventListener("click", (evento) => {
    const abrir = evento.target.closest("[data-abrir-carrito]");
    if (abrir) { ocultarAvisoFlotante(); abrirCarrito(abrir); }
  });

  const dialogo = carritoDialogo();
  dialogo?.addEventListener("click", async (evento) => {
    const paso = evento.target.closest("[data-linea]");
    if (paso) { cambiarCantidad(paso.dataset.linea, Number(paso.dataset.paso)); return; }
    const eliminar = evento.target.closest("[data-eliminar]");
    if (eliminar) { eliminarLinea(eliminar.dataset.eliminar); return; }
    if (evento.target.closest("[data-descartar-pendientes]")) {
      estado.pendientes = [];
      guardarCarrito();
      renderizarCarrito();
      $("#carrito-titulo")?.focus?.();
      return;
    }
    if (evento.target.closest("[data-reintentar-carrito]")) { await cargarProductos(); renderizarCarrito(); }
  });

  $("#carrito-enviar")?.addEventListener("click", () => enviarPedidoCarrito());
  $("#carrito-enviar-sin-fotos")?.addEventListener("click", () => enviarPedidoCarrito(true));
  $("#carrito-datos")?.addEventListener("click", (evento) => abrirEnvio("carrito", evento.currentTarget));
  $("#carrito-envio-ver")?.addEventListener("click", (evento) => fijarDetalleEnvio(evento.currentTarget.getAttribute("aria-expanded") !== "true"));
  $("#carrito-copiar-completo")?.addEventListener("click", async () => {
    const lineas = lineasComprables();
    const envio = datosEnvioValidos();
    if (!lineas.length || !envio) { ocultarRespaldoCarrito(); return; }
    const { mensaje } = pedidoCarritoActual();
    const copiado = await copiarTexto(mensaje);
    if (pedidoCarritoActual()?.mensaje !== mensaje) {
      notificarCarrito("El pedido cambió mientras lo copiábamos. Revísalo y vuelve a copiar el mensaje completo.");
      return;
    }
    if (copiado) notificarCarrito("Mensaje completo copiado. Pégalo en el chat de WhatsApp.");
    else {
      mostrarMensajeCompleto($("#carrito-mensaje-completo"), mensaje);
      notificarCarrito("No pudimos copiar automáticamente. Selecciona el mensaje completo de abajo y cópialo.");
    }
  });

  // Consultar no confirma nada ni vacía el carrito: los productos siguen guardados.
  botonConsultar().addEventListener("click", async (evento) => {
    const lineas = lineasPorRevisar();
    if (!lineas.length) {
      evento.preventDefault();
      notificarCarrito("No hay productos por revisar que consultar.");
      return;
    }
    if (evento.currentTarget.dataset.largo === "true") {
      evento.preventDefault();
      const ventana = window.open(enlaceWhatsApp(crearConsultaAlternativa(lineas)), "_blank", "noopener,noreferrer");
      const copiado = await copiarTexto(crearMensajeConsulta(lineas));
      notificarCarrito(copiado ? "Copiamos la consulta completa. Pégala en el chat de WhatsApp que se abrió." : (ventana ? "La consulta es larga y no pudimos copiarla. Inténtalo con menos productos." : "La consulta es larga. Abre WhatsApp manualmente y vuelve a intentarlo."));
    }
  });

  // Otra pestaña cambió el carrito V3: se adopta su versión (el V2 ya no manda tras la migración).
  window.addEventListener("storage", (evento) => {
    if (evento.key !== CONFIG.claveCarrito) return;
    const v3Actual = leerCarritoV3();
    if (v3Actual.estado !== "valido") return;
    estado.carrito = v3Actual.lineas;
    estado.pendientes = v3Actual.pendientes;
    estado.carritoOrigen = "v3";
    estado.unidadesPrevias = 0;
    validarCarrito(true, { guardar: false });
    actualizarInsignia();
    if (dialogo?.open) renderizarCarrito();
    if (confirmacionDialogo()?.open) pintarResumenConfirmacion();
  });
}

function cambiarCantidad(clave, paso) {
  const linea = estado.carrito.find((item) => claveLinea(item.producto, item.variante, item.talla) === clave);
  if (!linea) return;
  linea.cantidad = Math.min(CONFIG.cantidadMaxima, Math.max(1, linea.cantidad + paso));
  guardarCarrito(); actualizarInsignia(); renderizarCarrito({ selectorFoco: `[data-linea="${CSS.escape(clave)}"][data-paso="${paso}"]:not(:disabled)` });
}

function eliminarLinea(clave) {
  const indice = estado.carrito.findIndex((item) => claveLinea(item.producto, item.variante, item.talla) === clave);
  if (indice < 0) return;
  estado.carrito.splice(indice, 1);
  guardarCarrito(); actualizarInsignia(); renderizarCarrito();
  $("#carrito-titulo")?.focus?.();
}

/* ---------- Aviso flotante ---------- */
let temporizadorAviso = 0;
function mostrarAvisoFlotante(mensaje, conCarrito = true) {
  const aviso = $("#aviso-flotante");
  if (!aviso) return;
  const detalle = modalProducto();
  if (detalle?.open && aviso.parentElement !== detalle) detalle.append(aviso);
  $("#aviso-flotante-texto").textContent = mensaje;
  const boton = $("[data-abrir-carrito]", aviso);
  if (boton) boton.hidden = !conCarrito;
  aviso.hidden = false;
  void aviso.offsetWidth; // Fija el estado inicial para que la entrada se anime.
  aviso.classList.add("visible");
  window.clearTimeout(temporizadorAviso);
  temporizadorAviso = window.setTimeout(ocultarAvisoFlotante, 4500);
}

// Al cerrar el detalle, el aviso vuelve a la página y sigue visible el tiempo que le queda.
function devolverAvisoFlotante() {
  const aviso = $("#aviso-flotante");
  if (aviso && aviso.parentElement !== document.body) document.body.append(aviso);
}

function ocultarAvisoFlotante() {
  const aviso = $("#aviso-flotante");
  if (!aviso) return;
  aviso.classList.remove("visible");
  window.setTimeout(() => { if (!aviso.classList.contains("visible")) aviso.hidden = true; }, 200);
}

function animarInsignia() {
  const boton = $("#boton-carrito");
  if (!boton || animacionReducida()) return;
  boton.classList.remove("rebote");
  void boton.offsetWidth;
  boton.classList.add("rebote");
}

/* ---------- Eventos de catálogo y panel de producto ---------- */
function iniciarCatalogo() {
  $("#mostrar-mas")?.addEventListener("click", () => {
    const total = productosFiltrados().length;
    const yaEstanTodosVisibles = estado.productosVisibles >= total;

    if (yaEstanTodosVisibles && total > 12) {
      // Vuelve al estado inmediatamente anterior de la carga por grupos de 12.
      // Ejemplos: 24 → 12, 25 → 24, 36 → 24, 37 → 36.
      estado.productosVisibles = Math.max(12, Math.floor((total - 1) / 12) * 12);
      renderizarCatalogo();
      // La grilla se acorta: mantenemos el control a la vista.
      $("#catalogo-paginacion")?.scrollIntoView({ block: "center", behavior: animacionReducida() ? "auto" : "smooth" });
      return;
    }
    estado.animarDesde = estado.productosVisibles;
    estado.productosVisibles = Math.min(total, estado.productosVisibles + 12);
    renderizarCatalogo();
  });

  $("#buscar")?.addEventListener("input", (evento) => { estado.busqueda = evento.target.value; renderizarCatalogo(); });
  $("#orden")?.addEventListener("change", (evento) => { estado.orden = ordenadores[evento.target.value] ? evento.target.value : "destacados"; renderizarCatalogo(); });
  $("#limpiar-filtros")?.addEventListener("click", () => limpiarFiltros());

  // Filtros (paneles de escritorio, hoja de celular), «Novedades» y selector «Tu talla EU» de la portada.
  document.addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-filtro]");
    if (!boton) return;
    const { filtro, valor, origen } = boton.dataset;
    const desdePortada = origen === "portada";
    if (filtro === "marca") estado.marca = valor;
    if (filtro === "categoria") estado.categoria = valor;
    if (filtro === "talla") estado.talla = desdePortada && estado.talla === valor ? TODOS : valor;
    if (filtro === "nuevos") estado.soloNuevos = !estado.soloNuevos;
    if (filtro === "publico") estado.publico = Object.hasOwn(PUBLICOS, valor) ? valor : TODOS;
    renderizarCatalogo();
    // En escritorio cada panel es de selección única: se cierra y el foco vuelve a su campo.
    const desplegable = boton.closest("[data-desplegable]");
    if (desplegable) cerrarDesplegable(desplegable, true);
    if (desdePortada && estado.talla !== TODOS) irAlCatalogo();
  });

  // Quitar un filtro desde su ficha; el foco pasa a la ficha que ocupa su lugar.
  $("#filtros-activos")?.addEventListener("click", (evento) => {
    const boton = evento.target.closest("[data-quitar]");
    if (!boton) return;
    const indice = $$("#filtros-activos [data-quitar]").indexOf(boton);
    const tipo = boton.dataset.quitar;
    if (tipo === "busqueda") {
      estado.busqueda = "";
      if ($("#buscar")) $("#buscar").value = "";
    }
    if (tipo === "nuevos") estado.soloNuevos = false;
    if (tipo === "marca" || tipo === "categoria" || tipo === "talla" || tipo === "publico") estado[tipo] = TODOS;
    renderizarCatalogo();
    const restantes = $$("#filtros-activos [data-quitar]");
    (restantes[Math.min(indice, restantes.length - 1)] || $("#titulo-catalogo"))?.focus({ preventScroll: true });
  });

  // Hoja de filtros en celular y tableta.
  $("#abrir-filtros")?.addEventListener("click", (evento) => abrirDialogo($("#hoja-filtros"), evento.currentTarget));
  $("#hoja-restablecer")?.addEventListener("click", () => limpiarFiltros({ conservarBusqueda: true }));

  iniciarPulsacionTactil();

  grilla()?.addEventListener("click", (evento) => {
    const accion = evento.target.closest("[data-accion]");
    if (!accion) return;
    if (accion.dataset.accion === "reintentar") { cargarProductos(); return; }
    if (accion.dataset.accion === "limpiar") { limpiarFiltros(); return; }
    const tarjeta = accion.closest(".tarjeta");
    if (!tarjeta) return;
    if (accion.dataset.accion === "detalles") {
      sostenerPulsacion(accion);
      abrirDetalles(tarjeta.dataset.id, accion);
    }
    if (accion.dataset.accion === "rapido") {
      const producto = productoPorClave(tarjeta.dataset.id);
      const elegida = seleccionRecordada(producto);
      const anadido = elegida && agregarAlCarrito(producto.clave, elegida.variante.id, elegida.talla, 1);
      if (anadido) abrirConfirmacionCarrito(anadido, accion);
    }
  });

  const detalle = modalProducto();
  detalle?.addEventListener("click", (evento) => {
    const botonGuia = evento.target.closest("[data-abrir-guia]");
    // La guía se abre encima del detalle: el color y la talla elegidos no se pierden.
    if (botonGuia) { abrirGuia(botonGuia, botonGuia.dataset.marcaGuia || ""); return; }
    if (!detalleActual()) return;
    const variante = evento.target.closest("[data-variante]");
    if (variante) { elegirVariante(variante.dataset.variante); return; }
    const talla = evento.target.closest("[data-talla]");
    if (talla) { elegirTalla(talla.dataset.talla); return; }
    const paso = evento.target.closest("[data-cantidad-detalle]");
    if (paso) { cambiarCantidadDetalle(Number(paso.dataset.paso)); return; }
    const flecha = evento.target.closest("[data-galeria]");
    if (flecha) { irAFoto(estado.detalle.foto + Number(flecha.dataset.galeria)); return; }
    const punto = evento.target.closest("[data-foto]");
    if (punto) { irAFoto(Number(punto.dataset.foto)); return; }
    const leer = evento.target.closest("[data-leer-mas]");
    if (leer) { alternarDescripcion(leer); return; }
    const segmentoGuia = evento.target.closest("[data-segmento-guia]");
    if (segmentoGuia) { elegirSegmentoGuia(segmentoGuia.dataset.segmentoGuia); return; }
    if (evento.target.closest("[data-tabla-completa]")) { alternarTablaCompleta(); return; }
    const tipo = evento.target.closest("[data-accion]")?.dataset.accion;
    if (tipo === "agregar") agregarDesdeDetalle();
    if (tipo === "pedir-ahora") pedirDesdeDetalle(evento.target.closest("[data-accion]"));
  });
  // Si cambia el ancho, la galería se recoloca en la foto actual.
  window.addEventListener("resize", () => {
    const pista = detalle?.open && enDetalle(".galeria-pista");
    if (pista && estado.detalle) pista.scrollLeft = estado.detalle.foto * pista.clientWidth;
  }, { passive: true });
}

function iniciarGuia() {
  document.addEventListener("click", (evento) => {
    const enlaceWhats = evento.target.closest("[data-wa]");
    if (enlaceWhats && String(CONFIG.whatsapp).replace(/\D/g, "") === NUMERO_PROVISIONAL) {
      evento.preventDefault();
      mostrarAvisoFlotante("Configura el número real de WhatsApp en app.js antes de publicar.", false);
      return;
    }
    const boton = evento.target.closest("[data-abrir-guia]");
    if (!boton || modalProducto()?.contains(boton)) return;
    abrirGuia(boton, boton.dataset.marcaGuia || "");
  });
}

/* ---------- Campos desplegables del catálogo (escritorio) ---------- */
let cerrarDesplegable = () => {};
function iniciarDesplegables() {
  const desplegables = $$("[data-desplegable]");
  if (!desplegables.length) return;
  const campo = (desplegable) => $(".campo", desplegable);
  const opciones = (desplegable) => $$("[data-filtro]", desplegable);
  const abierto = () => desplegables.find((desplegable) => desplegable.hasAttribute("data-abierto"));

  cerrarDesplegable = (desplegable, devolverFoco = false) => {
    if (!desplegable?.hasAttribute("data-abierto")) return;
    desplegable.removeAttribute("data-abierto");
    campo(desplegable).setAttribute("aria-expanded", "false");
    if (devolverFoco) campo(desplegable).focus();
  };

  function abrir(desplegable, enfocarOpcion = false) {
    const actual = abierto();
    if (actual && actual !== desplegable) cerrarDesplegable(actual);
    desplegable.setAttribute("data-abierto", "");
    campo(desplegable).setAttribute("aria-expanded", "true");
    if (enfocarOpcion) {
      const lista = opciones(desplegable);
      (lista.find((opcion) => opcion.getAttribute("aria-pressed") === "true") || lista[0])?.focus();
    }
  }

  desplegables.forEach((desplegable) => {
    campo(desplegable).addEventListener("click", () => {
      if (desplegable.hasAttribute("data-abierto")) cerrarDesplegable(desplegable);
      else abrir(desplegable);
    });
    desplegable.addEventListener("keydown", (evento) => {
      if (evento.key === "Escape" && desplegable.hasAttribute("data-abierto")) {
        evento.preventDefault();
        cerrarDesplegable(desplegable, true);
        return;
      }
      if (evento.target === campo(desplegable) && evento.key === "ArrowDown") {
        evento.preventDefault();
        abrir(desplegable, true);
        return;
      }
      // Flechas, Inicio y Fin recorren las opciones del panel abierto.
      const lista = opciones(desplegable);
      const actual = lista.indexOf(document.activeElement);
      const pasos = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
      if (actual < 0 || !(evento.key in pasos || evento.key === "Home" || evento.key === "End")) return;
      evento.preventDefault();
      const destino = evento.key === "Home" ? 0
        : evento.key === "End" ? lista.length - 1
          : Math.min(lista.length - 1, Math.max(0, actual + pasos[evento.key]));
      lista[destino].focus();
    });
    // Si el foco sale del campo y su panel (Tab), el panel se cierra.
    desplegable.addEventListener("focusout", (evento) => {
      if (evento.relatedTarget && !desplegable.contains(evento.relatedTarget)) cerrarDesplegable(desplegable);
    });
  });

  document.addEventListener("click", (evento) => {
    const actual = abierto();
    if (actual && !actual.contains(evento.target)) cerrarDesplegable(actual);
  });
  window.matchMedia("(min-width: 960px)").addEventListener("change", () => cerrarDesplegable(abierto()));
}

/* ---------- Menú adaptable ---------- */
let cerrarMenu = () => {};
function iniciarMenu() {
  const cabecera = $("#cabecera");
  const boton = $("#boton-menu");
  const menu = $("#menu-principal");
  if (!cabecera || !boton || !menu) return;
  const escritorio = window.matchMedia("(min-width: 960px)");
  const cambiarMenu = (abrir) => {
    cabecera.classList.toggle("menu-abierto", abrir);
    boton.setAttribute("aria-expanded", String(abrir));
    boton.setAttribute("aria-label", abrir ? "Cerrar menú" : "Abrir menú");
  };
  cerrarMenu = () => cambiarMenu(false);
  boton.addEventListener("click", () => cambiarMenu(boton.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", (evento) => { if (evento.target.closest("a")) cerrarMenu(); });
  document.addEventListener("click", (evento) => {
    if (cabecera.classList.contains("menu-abierto") && !cabecera.contains(evento.target)) cerrarMenu();
  });
  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && cabecera.classList.contains("menu-abierto")) { cerrarMenu(); boton.focus(); }
  });
  escritorio.addEventListener("change", (consulta) => { if (consulta.matches) cerrarMenu(); });
  const marcarDesplazamiento = () => cabecera.classList.toggle("desplazada", window.scrollY > 12);
  window.addEventListener("scroll", marcarDesplazamiento, { passive: true });
  marcarDesplazamiento();
}

/* ---------- Enlace activo del menú ---------- */
// La sección activa es la última cuyo borde superior ya pasó por debajo de la
// cabecera fija. Se ordenan por su posición real en la página (no por el orden del
// menú) y, al pulsar un enlace, se marca de inmediato y se mantiene hasta que
// termina el desplazamiento para que el scroll en curso no la cambie.
function iniciarNavegacionActiva() {
  const enlaces = $$(".menu-enlaces a[href^='#']");
  const secciones = enlaces
    .map((enlace) => document.getElementById(enlace.hash.slice(1)))
    .filter(Boolean)
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  if (!secciones.length) return;
  const cabecera = $("#cabecera");
  let fijada = "";
  let temporizador = 0;
  // Secciones que empiezan a la misma altura (Pagos y Contacto en escritorio): el desempate es la
  // última que se pidió con un enlace, mientras no se desplace la página a mano.
  let elegida = "";
  let yElegida = 0;

  function marcar(id) {
    enlaces.forEach((enlace) => {
      const activo = enlace.hash === `#${id}`;
      enlace.classList.toggle("navegacion-activa", activo);
      if (activo) enlace.setAttribute("aria-current", "location"); else enlace.removeAttribute("aria-current");
    });
  }

  function detectar() {
    // Margen bajo la cabecera; mayor que el scroll-padding para absorber redondeos.
    const linea = (cabecera ? cabecera.getBoundingClientRect().bottom : 0) + 32;
    let actual = null;
    secciones.forEach((seccion) => { if (seccion.getBoundingClientRect().top <= linea) actual = seccion; });
    // Al final de la página, la última sección queda activa aunque no alcance la línea.
    const alFinal = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24;
    const referencia = alFinal ? secciones[secciones.length - 1] : actual;
    if (!referencia) return "";
    const arriba = referencia.getBoundingClientRect().top;
    const grupo = secciones.filter((seccion) => Math.abs(seccion.getBoundingClientRect().top - arriba) < 2);
    if (grupo.length < 2) return referencia.id;
    if (grupo.some((seccion) => seccion.id === elegida)) return elegida;
    return alFinal ? grupo[grupo.length - 1].id : grupo[0].id;
  }

  // Libera la selección fijada cuando el desplazamiento se detiene.
  function esperarFinDeDesplazamiento() {
    window.clearTimeout(temporizador);
    temporizador = window.setTimeout(() => { fijada = ""; yElegida = window.scrollY; marcar(detectar()); }, 140);
  }

  function actualizar() {
    if (fijada) { esperarFinDeDesplazamiento(); return; }
    // Un desplazamiento a mano suelta el desempate de la última elección.
    if (elegida && Math.abs(window.scrollY - yElegida) > 48) elegida = "";
    marcar(detectar());
  }

  let pendiente = false;
  const programar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; actualizar(); });
  };

  // Cualquier enlace interno que lleve a una de estas secciones (menú, portada, pie).
  document.addEventListener("click", (evento) => {
    const enlace = evento.target.closest("a[href^='#']");
    if (!enlace || evento.defaultPrevented || enlace.hash.length < 2) return;
    const destino = secciones.find((seccion) => seccion.id === enlace.hash.slice(1));
    if (!destino) return;
    fijada = destino.id;
    elegida = destino.id;
    marcar(fijada);
    esperarFinDeDesplazamiento();
  });

  window.addEventListener("scroll", programar, { passive: true });
  window.addEventListener("resize", programar, { passive: true });
  window.addEventListener("load", programar);
  actualizar();
}

function iniciar() {
  iniciarNavegacionActiva();
  aplicarConfiguracion();
  iniciarMenu();
  iniciarDialogos();
  iniciarCatalogo();
  iniciarDesplegables();
  iniciarCarrito();
  iniciarConfirmacion();
  iniciarEnvio();
  iniciarPolitica();
  iniciarGuia();
  iniciarGuiaProveedor();
  cargarProductos();
}

iniciar();
