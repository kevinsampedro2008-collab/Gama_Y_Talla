/* =========================================================
   GAMA & TALLA — Presentación cinematográfica de bienvenida
   Controlador. Se reproduce automáticamente en cada carga del documento
   (nunca durante la navegación interna) y termina en la portada (#inicio).
   Gestiona la capa, los textos, la línea de tiempo, el salto, la elección
   del modo y del nivel de calidad según el dispositivo, la adaptación en
   ejecución y los respaldos. La escena 3D vive en catalog-intro-escena.js.

   Modos, por prioridad:
     1. Estático (póster): movimiento reducido, ahorro de datos o conexión 2G.
     2. 3D: WebGL con aceleración por hardware.
     3. Vídeo: sin WebGL, WebGL por software o fallo de la escena 3D (si el
        navegador reproduce MP4). Lo generó la misma escena (mismo modelo,
        cámara, luces y guion); los textos siguen siendo HTML y avanzan con el
        tiempo real del vídeo.
     4. Estático: el vídeo no se puede reproducir o deja de avanzar.

   No guarda nada de forma persistente: el estado vive en memoria y una
   nueva carga del documento inicia una nueva presentación.
   Emite «bienvenida:fin» al terminar.
   ========================================================= */

const AJUSTES = {
  posterAmplio: "assets/images/intro/poster-amplio.webp",
  posterCompacto: "assets/images/intro/poster-compacto.webp",
  // Vídeos de respaldo (MP4 H.264, sin audio). Empiezan en «puntoDeEspera» del guion: antes solo hay
  // oscuridad y la apertura en HTML. Se descarga solo el del formato de la pantalla.
  videoAmplio: "assets/images/intro/presentacion-amplia.mp4",
  videoVertical: "assets/images/intro/presentacion-vertical.mp4",
  tipoVideo: 'video/mp4; codecs="avc1.640028"', // H.264 High 4.0: el perfil con el que se codificaron
  esperaMaximaModelo: 12000, // ms antes de abandonar el 3D
  esperaMaximaVideo: 12000, // ms desde que se pide el vídeo hasta que empieza a reproducirse
  esperaMaximaAtasco: 9000, // ms que el vídeo puede quedarse quieto (sin datos) antes de pasar a estático
  puntoDeEspera: 2.2, // segundo en el que la secuencia espera al modelo o al vídeo si aún no están listos
  // Rendimiento real: se mide en ventanas de ~1 s, después de un calentamiento (compilación de
  // sombreadores y subida de texturas). Umbral por debajo de 30: los modos de ahorro de energía
  // limitan a 30 cuadros sin que haya problema. Por debajo de «fpsCritico» se pasa directo al respaldo
  // (vídeo si el navegador lo reproduce; si no, estático).
  rendimiento: { ventana: 1000, calentamiento: 800, pausaTrasAjuste: 400, fpsAceptable: 27, fpsMinimo: 18, fpsCritico: 9 }
};

// Copias optimizadas del modelo (el original, af1-model.glb, se conserva intacto como fuente).
// Mismo guion en todos los niveles: cambian geometría, texturas, resolución y efectos.
const RUTA_MODELOS = "assets/images/models/";
const NIVELES = {
  alto: {
    modelo: RUTA_MODELOS + "optimized/af1-model-high.glb",
    textura: { amplio: 2048, compacto: 2048 },
    pixeles: { amplio: 1.75, compacto: 1.5 },
    pisoPixeles: 1,
    antialias: true,
    precision: "highp",
    sombra: true
  },
  medio: {
    modelo: RUTA_MODELOS + "optimized/af1-model-medium.glb",
    textura: { amplio: 1024, compacto: 1024 },
    pixeles: { amplio: 1.25, compacto: 1.25 },
    pisoPixeles: 0.85,
    antialias: true,
    precision: "highp",
    sombra: true
  },
  bajo: {
    modelo: RUTA_MODELOS + "optimized/af1-model-low.glb",
    textura: { amplio: 1024, compacto: 1024 },
    pixeles: { amplio: 1, compacto: 1 },
    pisoPixeles: 0.75,
    antialias: true,
    precision: "mediump",
    sombra: false
  },
  // Solo para comparar en depuración (?intro-depurar&intro-nivel=original).
  original: {
    modelo: RUTA_MODELOS + "af1-model.glb",
    textura: { amplio: 2048, compacto: 1024 },
    pixeles: { amplio: 1.75, compacto: 1.5 },
    pisoPixeles: 1,
    antialias: true,
    precision: "highp",
    sombra: true
  }
};

const CONSULTA_COMPACTA = "(max-width: 959px), (orientation: portrait)";
// Celular acostado o ventana baja: los textos van en la columna izquierda y la zapatilla a la derecha.
const CONSULTA_HORIZONTAL = "(orientation: landscape) and (max-width: 959px), (orientation: landscape) and (max-height: 500px)";

// Secuencia completa (segundos). Cada paso es un elemento [data-intro-paso]. La usan el 3D y el vídeo.
const SECUENCIA_3D = {
  salida: 16.0,
  pasos: [
    { id: "apertura", desde: 0.25, hasta: 2.35 },
    { id: "frase-1", desde: 5.2, hasta: 7.3 },
    { id: "frase-2", desde: 7.8, hasta: 9.3 },
    { id: "frase-3", desde: 9.8, hasta: 11.5 },
    { id: "frase-4", desde: 11.9, hasta: 13.3 },
    { id: "cierre", desde: 14.0, hasta: Infinity }
  ]
};

// Versión estática: movimiento reducido, ahorro de datos, 2G o si el vídeo no está disponible.
const SECUENCIA_ESTATICA = {
  salida: 4.0,
  pasos: [
    { id: "apertura", desde: 0.15, hasta: 1.45 },
    { id: "poster", desde: 1.1, hasta: Infinity },
    { id: "cierre", desde: 1.7, hasta: Infinity }
  ]
};

const capa = document.getElementById("intro-catalogo");
const portada = document.getElementById("inicio");
const parametros = new URLSearchParams(window.location.search);
const depurar = parametros.has("intro-depurar");
const raiz = document.documentElement;

if (!capa || !portada || parametros.get("intro") === "no") {
  // Sin capa o desactivada solo para esta carga (diagnóstico y pruebas de la tienda).
  raiz.classList.remove("intro-pendiente");
} else {
  iniciar();
}

function iniciar() {
  const $ = (selector) => capa.querySelector(selector);
  const lienzo = $("[data-intro-lienzo]");
  const cajaVideo = $("[data-intro-video]");
  const bloqueo = $("[data-intro-bloqueo]");
  const botonVer = $("[data-intro-ver]");
  const fondo = $("[data-intro-fondo]");
  const poster = $("[data-intro-paso='poster']");
  const carga = $("[data-intro-carga]");
  const cargaBarra = $("[data-intro-carga-progreso]");
  const cargaTexto = $("[data-intro-carga-texto]");
  const pasos = new Map([...capa.querySelectorAll("[data-intro-paso]")].map((nodo) => [nodo.dataset.introPaso, nodo]));
  const botonRepetir = document.getElementById("repetir-presentacion");
  const consultaCompacta = window.matchMedia(CONSULTA_COMPACTA);
  const consultaHorizontal = window.matchMedia(CONSULTA_HORIZONTAL);
  const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)");

  const estado = {
    activa: false,
    modo: null, // "3d" | "video" | "estatico"
    nivel: null, // "alto" | "medio" | "bajo" | "video" | "estatico"
    motivo: "",
    limitado: false, // el rendimiento real del 3D no alcanzó: el resto de la visita usa el vídeo
    fallos: [], // diagnóstico: qué falló en esta reproducción (3D o vídeo) y por qué
    adaptaciones: [],
    fps: null,
    secuencia: SECUENCIA_3D,
    t: 0,
    pausado: false,
    velocidad: 1,
    ultimo: null,
    cuadro: 0,
    escena: null,
    turno: 0,
    saliendo: false,
    // Solo para diagnóstico: vive en memoria y desaparece con la carga del documento.
    reproducciones: 0,
    ultimoOrigen: null,
    ultimoFinal: null
  };
  let descarga = null;
  let moduloEscena = null;
  let grafica = null;
  let video = null; // reproducción de vídeo en curso (un elemento <video> nuevo por reproducción)
  let videoSaliente = null; // el anterior, quieto en su último cuadro, mientras el nuevo arranca
  let ultimoVideo = null; // diagnóstico de la última reproducción de vídeo ya liberada
  let soporteVideo = null;
  const monitor = { cuadros: 0, tiempo: 0, ignorar: 0, desde: 0 };

  /* ---------- Decisiones: nivel de calidad según el dispositivo ---------- */

  // "amplio" (computador), "compacto" (vertical) u "horizontal" (celular acostado o ventana baja).
  function formatoActual() {
    if (consultaHorizontal.matches) return "horizontal";
    return consultaCompacta.matches ? "compacto" : "amplio";
  }
  // Texturas y resolución: todo lo que no es una pantalla amplia se trata como celular.
  const esCompacto = () => formatoActual() !== "amplio";
  // Vídeo: el vertical solo en pantallas verticales; acostado o en computador, el amplio.
  const formatoVideo = () => (formatoActual() === "compacto" ? "vertical" : "amplio");

  function soportaVideo() {
    if (soporteVideo === null) {
      try { soporteVideo = document.createElement("video").canPlayType(AJUSTES.tipoVideo) || ""; } catch { soporteVideo = ""; }
    }
    return soporteVideo !== "";
  }

  // Capacidades gráficas reales. failIfMajorPerformanceCaveat descarta el WebGL por software
  // (GPU bloqueada o ausente), que no puede mover la escena con estabilidad.
  function sondearGrafica() {
    if (grafica) return grafica;
    const crear = (tipo, opciones) => {
      try { return document.createElement("canvas").getContext(tipo, opciones); } catch { return null; }
    };
    const soltar = (contexto) => contexto?.getExtension("WEBGL_lose_context")?.loseContext();
    let contexto = crear("webgl2", { failIfMajorPerformanceCaveat: true });
    const webgl2 = Boolean(contexto);
    if (!contexto) contexto = crear("webgl", { failIfMajorPerformanceCaveat: true });
    if (!contexto) {
      const lento = crear("webgl2") || crear("webgl");
      soltar(lento);
      grafica = { webgl: Boolean(lento), software: Boolean(lento), webgl2: false, maxTextura: 0 };
      return grafica;
    }
    const maxTextura = contexto.getParameter(contexto.MAX_TEXTURE_SIZE) || 0;
    // Segunda señal: el nombre del motor gráfico (algunos navegadores no aplican la advertencia
    // anterior cuando se fuerza el renderizado por software).
    let motor = "";
    try {
      const info = contexto.getExtension("WEBGL_debug_renderer_info");
      motor = String(contexto.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : contexto.RENDERER) || "");
    } catch { /* sin información del motor */ }
    soltar(contexto);
    const software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(motor);
    grafica = { webgl: true, software, webgl2, maxTextura, motor: motor.slice(0, 80) };
    return grafica;
  }

  // El vídeo solo se elige si el navegador lo reproduce; si no, la imagen estática.
  const conVideo = (motivo) => (soportaVideo()
    ? { nivel: "video", motivo }
    : { nivel: "estatico", motivo: `${motivo} · el navegador no reproduce MP4 (H.264)` });

  // Elección conservadora. No depende del user-agent: usa las preferencias del visitante, la conexión,
  // WebGL, límites de textura, memoria y núcleos (solo cuando el navegador los informa) y el tamaño de
  // pantalla. Después, el rendimiento real de los primeros cuadros puede bajar la calidad (nunca subirla).
  // Preferencias y conexión que piden evitar contenido pesado (ni modelo ni vídeo).
  function motivoSinPeso() {
    if (movimientoReducido.matches) return "movimiento reducido";
    const conexion = navigator.connection;
    if (conexion?.saveData) return "ahorro de datos";
    if (/(^|-)2g$/.test(conexion?.effectiveType || "")) return "conexión 2G";
    return null;
  }

  function decidirNivel() {
    const sinPeso = motivoSinPeso();
    // Si en esta visita el dispositivo ya no sostuvo la escena 3D, no se vuelve a intentar.
    if (estado.limitado) return sinPeso ? { nivel: "estatico", motivo: sinPeso } : conVideo("la escena 3D no tuvo rendimiento suficiente en esta visita");
    const forzado = depurar ? parametros.get("intro-nivel") : null;
    if (forzado && (forzado in NIVELES || forzado === "estatico" || forzado === "video")) return { nivel: forzado, motivo: "forzado en depuración" };
    // 1. Preferencias y conexión: imagen estática.
    if (sinPeso) return { nivel: "estatico", motivo: sinPeso };
    // 2. Sin WebGL útil: el vídeo con la misma presentación.
    const g = sondearGrafica();
    if (!g.webgl) return conVideo("sin WebGL");
    if (g.software) return conVideo("WebGL sin aceleración por hardware");

    // deviceMemory solo existe en navegadores Chromium; Safari limita hardwareConcurrency,
    // así que los núcleos solo cuentan cuando también se conoce la memoria.
    const conexion = navigator.connection;
    const memoria = navigator.deviceMemory;
    const nucleos = navigator.hardwareConcurrency || 0;
    let nivel;
    let motivo;
    if (!g.webgl2 || g.maxTextura < 4096) {
      nivel = "bajo"; motivo = "WebGL limitado";
    } else if (memoria !== undefined && (memoria <= 2 || (nucleos > 0 && nucleos <= 4))) {
      nivel = "bajo"; motivo = "memoria o procesador modestos";
    } else if (esCompacto()) {
      const potente = memoria !== undefined && memoria >= 8 && nucleos >= 8;
      nivel = potente ? "alto" : "medio"; motivo = potente ? "celular potente" : "celular";
    } else if (memoria !== undefined && memoria < 4) {
      nivel = "medio"; motivo = "computador con poca memoria";
    } else {
      nivel = "alto"; motivo = "computador";
    }
    // Una conexión lenta recibe un archivo más ligero.
    const bajada = conexion?.downlink || 0;
    if (conexion?.effectiveType === "3g" || (bajada > 0 && bajada < 1.5)) {
      nivel = "bajo"; motivo += " · conexión lenta";
    } else if (nivel === "alto" && bajada > 0 && bajada < 5) {
      nivel = "medio"; motivo += " · conexión moderada";
    }
    return { nivel, motivo };
  }

  function rutaModelo(perfil) {
    // Depuración: comparar otra copia servida desde este equipo (?intro-modelo=http://127.0.0.1:…).
    const otro = depurar ? parametros.get("intro-modelo") : null;
    if (otro) {
      try {
        const url = new URL(otro, window.location.href);
        if (["127.0.0.1", "localhost"].includes(url.hostname)) return url.href;
      } catch { /* dirección no válida: se usa la del nivel */ }
    }
    return perfil.modelo;
  }

  /* ---------- Carga del modelo (una sola descarga por página y archivo) ---------- */

  function descargarModelo(url) {
    if (descarga?.url === url) return descarga.promesa;
    const controlador = new AbortController();
    const actual = { url, recibido: 0, total: 0, terminada: false, inicio: performance.now(), controlador, promesa: null };
    actual.promesa = (async () => {
      const respuesta = await fetch(url, { signal: controlador.signal });
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status} al cargar el modelo`);
      const comprimido = respuesta.headers.get("content-encoding");
      actual.total = comprimido ? 0 : Number(respuesta.headers.get("content-length")) || 0;
      if (!respuesta.body || !actual.total) {
        const buffer = await respuesta.arrayBuffer();
        actual.recibido = buffer.byteLength;
        actual.terminada = true;
        return buffer;
      }
      // Lectura por partes para mostrar un porcentaje real.
      const lector = respuesta.body.getReader();
      let datos = new Uint8Array(actual.total);
      let posicion = 0;
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        if (posicion + value.length > datos.length) {
          const mayor = new Uint8Array(Math.max(datos.length * 2, posicion + value.length));
          mayor.set(datos);
          datos = mayor;
        }
        datos.set(value, posicion);
        posicion += value.length;
        actual.recibido = posicion;
      }
      actual.terminada = true;
      return posicion === datos.length ? datos.buffer : datos.buffer.slice(0, posicion);
    })();
    // Si falla, se olvida para poder reintentar en otra reproducción.
    actual.promesa.catch(() => { if (descarga === actual) descarga = null; });
    descarga = actual;
    return actual.promesa;
  }

  function cargarModuloEscena() {
    if (!moduloEscena) {
      moduloEscena = import("./catalog-intro-escena.js");
      moduloEscena.catch(() => { moduloEscena = null; });
    }
    return moduloEscena;
  }

  async function prepararEscena3D(turno) {
    const perfil = NIVELES[estado.nivel];
    const [buffer, modulo] = await Promise.all([descargarModelo(rutaModelo(perfil)), cargarModuloEscena()]);
    if (turno !== estado.turno || !estado.activa) return;
    const formato = esCompacto() ? "compacto" : "amplio"; // texturas y resolución
    const tamanoTextura = Math.min(perfil.textura[formato], grafica?.maxTextura || 4096);
    const preparado = await modulo.prepararModelo(buffer, { tamanoTextura });
    if (turno !== estado.turno || !estado.activa) return;
    const escena = modulo.crearEscena({
      contenedor: lienzo,
      preparado,
      formato: formatoActual(),
      calidad: {
        pixeles: perfil.pixeles[formato],
        pisoPixeles: perfil.pisoPixeles,
        antialias: perfil.antialias,
        precision: perfil.precision,
        sombra: perfil.sombra
      }
    });
    escena.precalentar();
    if (turno !== estado.turno || !estado.activa) { escena.destruir(); return; }
    estado.escena = escena;
    reiniciarMonitor(AJUSTES.rendimiento.calentamiento, 3);
  }

  /* ---------- Reproducción ---------- */

  function reproducir(origen = "manual") {
    if (estado.activa) return;
    estado.activa = true;
    estado.turno += 1;
    estado.reproducciones += 1;
    estado.ultimoOrigen = origen;
    estado.ultimoFinal = null;
    estado.t = 0;
    estado.pausado = false;
    estado.ultimo = null;
    estado.saliendo = false;
    estado.adaptaciones = [];
    estado.fallos = [];
    estado.fps = null;
    liberarVideo(); // por si quedara algo de una reproducción anterior
    const decision = decidirNivel();
    estado.nivel = decision.nivel;
    estado.motivo = decision.motivo;
    estado.modo = decision.nivel === "estatico" || decision.nivel === "video" ? decision.nivel : "3d";
    estado.secuencia = estado.modo === "estatico" ? SECUENCIA_ESTATICA : SECUENCIA_3D;
    capa.dataset.modo = estado.modo;
    capa.dataset.nivel = estado.nivel;
    delete capa.dataset.fase;
    delete capa.dataset.video;
    bloqueo.hidden = true;
    pasos.forEach((nodo) => nodo.removeAttribute("data-visible"));
    carga.hidden = true;
    fondo.style.setProperty("--intro-luz", estado.modo === "estatico" ? "1" : "0");
    if (estado.modo === "estatico") prepararPoster();

    // Al cerrar, el dialog devuelve el foco al elemento previo; sin foco previo,
    // no hay nada que desplace la página fuera de la portada.
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    if (!capa.open) capa.showModal();
    raiz.classList.add("intro-activa");
    raiz.classList.remove("intro-pendiente");
    // El foco queda en la capa (que anuncia título y cómo saltarla), no en el botón:
    // así «Saltar presentación» no muestra el anillo de foco hasta que se navega con teclado.
    capa.focus({ preventScroll: true });

    if (estado.modo === "3d") {
      const turno = estado.turno;
      prepararEscena3D(turno).catch((error) => {
        if (turno !== estado.turno) return; // se saltó, terminó o cambió de modo: no es un fallo
        console.warn("Presentación 3D no disponible; se usa el respaldo.", error);
        alternativaAl3D("el modelo no se pudo cargar o preparar", { video: true, detalle: String(error?.message || error).slice(0, 120) });
      });
      window.setTimeout(() => {
        if (turno !== estado.turno || !estado.activa || estado.escena || estado.modo !== "3d") return;
        // Si el archivo ya llegó, el problema es preparar la escena (el vídeo sí sirve). Si la red es la
        // lenta, el vídeo (más pesado que el modelo) tampoco llegaría a tiempo: imagen estática.
        alternativaAl3D("el modelo tardó demasiado", { video: Boolean(descarga?.terminada) });
      }, AJUSTES.esperaMaximaModelo);
    } else if (estado.modo === "video") {
      prepararVideo(estado.turno, AJUSTES.puntoDeEspera);
    }
    estado.cuadro = requestAnimationFrame(cuadro);
  }

  function registrarFallo(modo, motivo, detalle) {
    if (estado.fallos.length < 20) estado.fallos.push({ modo, motivo, t: Number(estado.t.toFixed(2)), ...(detalle ? { detalle } : {}) });
  }

  // La escena 3D no sirve en este dispositivo: vídeo si es posible; si no, imagen estática.
  function alternativaAl3D(motivo, { video: probarVideo = false, detalle } = {}) {
    if (!estado.activa || estado.modo !== "3d") return;
    registrarFallo("3d", motivo, detalle);
    if (probarVideo && soportaVideo()) pasarAVideo(motivo);
    else pasarAEstatico(motivo);
  }

  // Del 3D al vídeo sin reiniciar: el vídeo continúa en el mismo segundo del guion. Mientras carga, la
  // secuencia espera y la escena (si llegó a verse) queda quieta en su último cuadro; se retira cuando el
  // vídeo ya se está reproduciendo.
  function pasarAVideo(motivo) {
    estado.turno += 1; // invalida la preparación 3D en curso
    if (descarga && !descarga.terminada) descarga.controlador.abort();
    estado.modo = "video";
    estado.nivel = "video";
    estado.motivo = `${motivo} → vídeo`;
    estado.secuencia = SECUENCIA_3D;
    capa.dataset.modo = "video";
    capa.dataset.nivel = "video";
    carga.hidden = true;
    prepararVideo(estado.turno, Math.max(AJUSTES.puntoDeEspera, estado.t));
  }

  // Cambio a la versión estática: rápido y sin pantalla de error. Si la escena ya estaba en
  // marcha, el lienzo se funde antes de liberar la memoria gráfica.
  function pasarAEstatico(motivo) {
    if (!estado.activa || estado.modo === "estatico") return;
    estado.turno += 1; // invalida la preparación 3D en curso y las respuestas del vídeo
    if (descarga && !descarga.terminada) descarga.controlador.abort();
    liberarVideo();
    delete capa.dataset.video;
    bloqueo.hidden = true;
    estado.modo = "estatico";
    estado.nivel = "estatico";
    if (motivo) estado.motivo = motivo;
    estado.secuencia = SECUENCIA_ESTATICA;
    capa.dataset.modo = "estatico";
    capa.dataset.nivel = "estatico";
    // Si la apertura ya pasó, no se repite: se continúa con el póster y el cierre.
    const apertura = SECUENCIA_3D.pasos[0];
    estado.t = estado.t > apertura.hasta ? SECUENCIA_ESTATICA.pasos[0].hasta : Math.min(estado.t, SECUENCIA_ESTATICA.pasos[1].desde);
    carga.hidden = true;
    fondo.style.setProperty("--intro-luz", "1");
    prepararPoster();
    retirarEscena();
  }

  function retirarEscena() {
    const escena = estado.escena;
    if (!escena) return;
    estado.escena = null;
    lienzo.classList.add("retirando");
    window.setTimeout(() => {
      escena.destruir();
      lienzo.classList.remove("retirando");
    }, 420);
  }

  // Rendimiento real: si el dispositivo no sostiene la animación, se baja la resolución,
  // después se quita la sombra de contacto y, como último recurso, se pasa a la versión
  // estática. Solo hacia abajo y un paso por ventana: no hay saltos entre niveles ni reinicios.
  function reiniciarMonitor(pausa, cuadros = 0) {
    monitor.cuadros = 0;
    monitor.tiempo = 0;
    monitor.ignorar = cuadros;
    // Mismo reloj que los cuadros (marca de tiempo de requestAnimationFrame).
    monitor.desde = (estado.ultimo ?? performance.now()) + pausa;
  }

  function medirRendimiento(intervalo, ahora) {
    if (!estado.escena || estado.modo !== "3d" || estado.pausado || document.hidden || intervalo <= 0) return;
    if (depurar && parametros.get("intro-adaptar") === "no") return;
    if (monitor.ignorar > 0) { monitor.ignorar -= 1; return; }
    if (ahora < monitor.desde) return;
    const r = AJUSTES.rendimiento;
    monitor.cuadros += 1;
    monitor.tiempo += Math.min(intervalo, 5000);
    if (monitor.tiempo < r.ventana) return;
    const fps = (monitor.cuadros * 1000) / monitor.tiempo;
    monitor.cuadros = 0;
    monitor.tiempo = 0;
    estado.fps = Math.round(fps * 10) / 10;
    if (fps >= r.fpsAceptable) return;
    const registro = { t: Number(estado.t.toFixed(1)), fps: estado.fps };
    const paso = fps >= r.fpsCritico ? estado.escena.reducirCalidad() : null;
    if (paso) {
      estado.adaptaciones.push({ ...registro, ...paso });
      reiniciarMonitor(r.pausaTrasAjuste);
    } else if (fps < r.fpsMinimo) {
      estado.limitado = true;
      const conVideoPosible = soportaVideo();
      estado.adaptaciones.push({ ...registro, paso: conVideoPosible ? "video" : "estatico" });
      alternativaAl3D("rendimiento insuficiente", { video: true, detalle: `${estado.fps} cuadros por segundo` });
    }
  }

  // Si la descarga avanza tan despacio que no terminaría a tiempo, no se hace esperar al visitante.
  function descargaDemasiadoLenta() {
    if (!descarga || descarga.terminada || !descarga.total || descarga.recibido <= 0) return false;
    const transcurrido = performance.now() - descarga.inicio;
    return transcurrido > 2500 && (transcurrido * descarga.total) / descarga.recibido > AJUSTES.esperaMaximaModelo;
  }

  /* ---------- Vídeo de respaldo ---------- */

  // Un elemento <video> nuevo por reproducción (y por cambio de formato). Sus eventos solo cuentan
  // mientras sigue siendo el vigente: una respuesta tardía de una reproducción anterior no reabre la
  // presentación ni toca la actual. Silencioso y dentro de la página (iPhone incluido), sin controles.
  function prepararVideo(turno, desde) {
    liberarVideo({ conservarCuadro: Boolean(video?.iniciado) });
    const formato = formatoVideo();
    const el = document.createElement("video");
    const oyentes = new AbortController();
    const v = {
      el, turno, formato, desde, oyentes,
      url: formato === "vertical" ? AJUSTES.videoVertical : AJUSTES.videoAmplio,
      estado: "cargando", // cargando | reproduciendo | esperando | bloqueado | error
      iniciado: false, pidiendo: false, fijado: false, ajuste: null,
      creado: performance.now(), esperaDesde: null, avance: { tiempo: -1, ahora: performance.now() },
      esperas: 0, error: null
    };
    el.muted = true;
    el.defaultMuted = true;
    el.playsInline = true;
    for (const atributo of ["muted", "playsinline", "webkit-playsinline", "disablepictureinpicture", "disableremoteplayback"]) el.setAttribute(atributo, "");
    el.preload = "auto";
    el.tabIndex = -1;
    el.setAttribute("aria-hidden", "true");
    const vigente = () => video === v && v.turno === estado.turno && estado.activa;
    const escuchar = (tipo, accion) => el.addEventListener(tipo, (evento) => { if (vigente()) accion(evento); }, { signal: oyentes.signal });
    escuchar("loadedmetadata", () => {
      const inicio = v.desde - AJUSTES.puntoDeEspera;
      if (inicio > 0.01) el.currentTime = Math.min(inicio, Math.max(0, el.duration - 0.1));
      posicionarVideo();
    });
    // Se muestra cuando reproduce de verdad y ya está en el segundo pedido (tras el salto, si venía del 3D).
    const quizaIniciar = () => {
      if (v.iniciado || el.paused || el.seeking || el.readyState < 3) return;
      if (el.currentTime + 0.15 < v.desde - AJUSTES.puntoDeEspera) return;
      iniciarVideo(v);
    };
    escuchar("playing", () => { v.estado = "reproduciendo"; quizaIniciar(); });
    escuchar("timeupdate", quizaIniciar);
    escuchar("seeked", quizaIniciar);
    escuchar("waiting", () => { if (v.iniciado) { v.estado = "esperando"; v.esperas += 1; } });
    escuchar("error", () => fallarVideo("el vídeo no se pudo reproducir", describirErrorVideo(el.error)));
    escuchar("ended", () => { if (!estado.saliendo) salir(); });
    el.src = v.url;
    cajaVideo.append(el);
    video = v;
    posicionarVideo();
  }

  function describirErrorVideo(error) {
    const tipos = { 1: "abortado", 2: "red", 3: "decodificación", 4: "formato no admitido" };
    return error ? `${tipos[error.code] || `código ${error.code}`}${error.message ? `: ${error.message.slice(0, 80)}` : ""}` : "sin detalle";
  }

  // Ya hay imagen: el vídeo aparece (fundido corto) y releva a la escena 3D si venía de ella.
  function iniciarVideo(v) {
    v.iniciado = true;
    v.avance = { tiempo: v.el.currentTime, ahora: performance.now() };
    v.el.setAttribute("data-visible", "");
    carga.hidden = true;
    fondo.style.setProperty("--intro-luz", "0"); // el vídeo ya trae su propio fondo
    retirarEscena();
    if (videoSaliente) window.setTimeout(soltarSaliente, 450);
  }

  function intentarReproducir(v, { gesto = false } = {}) {
    if (v.pidiendo || v.estado === "bloqueado" || !v.el.paused) return;
    v.pidiendo = true;
    let promesa;
    try { promesa = v.el.play(); } catch (error) { promesa = Promise.reject(error); }
    Promise.resolve(promesa).then(() => { v.pidiendo = false; }, (error) => {
      v.pidiendo = false;
      if (video !== v || v.turno !== estado.turno || !estado.activa) return; // respuesta tardía: se ignora
      if (error?.name === "AbortError") return; // interrumpido por una pausa o un cambio de fuente
      if (error?.name === "NotAllowedError" && !gesto) bloquearVideo(v);
      else fallarVideo(gesto ? "reproducción rechazada tras pulsar «Ver presentación»" : "el navegador rechazó la reproducción", error?.name || "error");
    });
  }

  // El navegador no deja reproducir sin un gesto (p. ej. iPhone en modo de ahorro de batería):
  // se muestra el póster y «Ver presentación». «Saltar presentación» sigue disponible.
  function bloquearVideo(v) {
    v.estado = "bloqueado";
    registrarFallo("video", "reproducción automática rechazada");
    capa.dataset.video = "bloqueado";
    carga.hidden = true;
    prepararPoster();
    poster.setAttribute("data-visible", "");
    fondo.style.setProperty("--intro-luz", "1");
    bloqueo.hidden = false;
    botonVer.focus({ preventScroll: true });
  }

  function verPresentacion() {
    const v = video;
    if (!estado.activa || !v || v.estado !== "bloqueado") return;
    v.estado = "cargando";
    v.creado = performance.now(); // nueva espera completa desde el gesto
    v.esperaDesde = null;
    delete capa.dataset.video;
    bloqueo.hidden = true;
    poster.removeAttribute("data-visible");
    fondo.style.setProperty("--intro-luz", "0");
    capa.focus({ preventScroll: true });
    intentarReproducir(v, { gesto: true });
  }

  function fallarVideo(motivo, detalle) {
    if (!estado.activa || estado.modo !== "video") return;
    registrarFallo("video", motivo, detalle);
    if (video) { video.estado = "error"; video.error = detalle || null; }
    console.warn(`Vídeo de la presentación no disponible (${motivo}); se muestra la versión estática.`);
    pasarAEstatico(motivo);
  }

  // Pausa, quita la fuente (el navegador suelta la conexión y la memoria de decodificación) y retira el
  // elemento. Con conservarCuadro, el anterior queda quieto en pantalla hasta que el nuevo arranca.
  function liberarVideo({ conservarCuadro = false } = {}) {
    soltarSaliente();
    const v = video;
    if (!v) return;
    video = null;
    ultimoVideo = infoVideo(v);
    v.oyentes.abort();
    try { v.el.pause(); } catch { /* ya detenido */ }
    if (conservarCuadro) { videoSaliente = v; return; }
    soltarElemento(v.el);
  }

  function soltarSaliente() {
    const v = videoSaliente;
    videoSaliente = null;
    if (v) soltarElemento(v.el);
  }

  function soltarElemento(el) {
    el.removeAttribute("src");
    try { el.load(); } catch { /* sin fuente */ }
    el.remove();
  }

  // Tamaño y posición del vídeo. Si las proporciones de la pantalla y del vídeo se parecen, lo cubre
  // todo (recorte de ≤ 10 % por lado; los encuadres del vídeo dejan ese margen). Si no, ocupa el alto
  // (o el ancho) y sus bordes se funden con el fondo, que es del mismo tono. En horizontal compacto se
  // corre a la derecha para dejar la columna de textos libre.
  function posicionarVideo() {
    const v = video;
    if (!v) return;
    const ancho = capa.clientWidth || window.innerWidth;
    const alto = capa.clientHeight || window.innerHeight;
    const proporcion = v.el.videoWidth && v.el.videoHeight ? v.el.videoWidth / v.el.videoHeight : (v.formato === "vertical" ? 0.5 : 16 / 9);
    const formato = formatoActual();
    const relacion = ancho / alto / proporcion;
    let w;
    let h;
    let ajuste;
    if (formato !== "horizontal" && relacion >= 0.8 && relacion <= 1.25) {
      ajuste = "cubrir";
      if (relacion > 1) { w = ancho; h = ancho / proporcion; } else { h = alto; w = alto * proporcion; }
    } else if (formato === "horizontal" || relacion > 1) {
      ajuste = "alto"; h = alto; w = alto * proporcion;
    } else {
      ajuste = "ancho"; w = ancho; h = ancho / proporcion;
    }
    const centro = formato === "horizontal" ? ancho * 0.7 : ancho / 2;
    const x = ajuste === "cubrir" ? (ancho - w) / 2 : centro - w / 2;
    const y = ajuste === "ancho" ? (alto - h) * 0.42 : (alto - h) / 2;
    Object.assign(v.el.style, { width: `${w.toFixed(1)}px`, height: `${h.toFixed(1)}px`, left: `${x.toFixed(1)}px`, top: `${y.toFixed(1)}px` });
    v.el.dataset.ajuste = ajuste;
    v.ajuste = ajuste;
  }

  // Si la pantalla gira y cambia el formato de vídeo, se pide el otro archivo y continúa en el mismo
  // segundo; el actual queda quieto en pantalla hasta que el nuevo arranca.
  function cambiarFormatoVideo() {
    const anterior = video;
    const bloqueado = anterior.estado === "bloqueado";
    const desde = anterior.iniciado ? Math.max(AJUSTES.puntoDeEspera, estado.t) : anterior.desde;
    prepararVideo(estado.turno, desde);
    if (bloqueado) video.estado = "bloqueado";
  }

  // Durante la reproducción: si el vídeo se queda sin datos, el tiempo (y los textos) esperan; si no
  // vuelve a avanzar en «esperaMaximaAtasco», se pasa a la imagen estática.
  function vigilarAvance(v, ahora) {
    if (v.fijado || v.el.ended || estado.saliendo) return;
    const tiempo = v.el.currentTime;
    if (tiempo !== v.avance.tiempo) {
      v.avance = { tiempo, ahora };
      if (v.estado === "esperando" && !v.el.paused) v.estado = "reproduciendo";
      return;
    }
    if (v.el.paused && !v.pidiendo) intentarReproducir(v); // p. ej. el navegador lo pausó con la pestaña oculta
    if (!document.hidden && ahora - v.avance.ahora > AJUSTES.esperaMaximaAtasco) fallarVideo("el vídeo dejó de avanzar");
  }

  function infoVideo(v) {
    if (!v) return null;
    const calidad = v.el.getVideoPlaybackQuality?.();
    return {
      archivo: v.url.split("/").pop(),
      formato: v.formato,
      ajuste: v.ajuste,
      estado: v.estado,
      desde: Number(v.desde.toFixed(2)),
      tiempo: Number((v.el.currentTime || 0).toFixed(2)),
      duracion: Number.isFinite(v.el.duration) ? Number(v.el.duration.toFixed(2)) : null,
      dimensiones: v.el.videoWidth ? `${v.el.videoWidth}×${v.el.videoHeight}` : null,
      cuadros: calidad ? calidad.totalVideoFrames : null,
      descartados: calidad ? calidad.droppedVideoFrames : null,
      esperas: v.esperas,
      listo: v.el.readyState,
      error: v.error
    };
  }

  // La imagen de respaldo solo se crea cuando hace falta (estática o reproducción bloqueada).
  function prepararPoster() {
    const fuente = formatoActual() === "compacto" ? AJUSTES.posterCompacto : AJUSTES.posterAmplio;
    let imagen = poster.querySelector("img");
    if (imagen?.getAttribute("src") === fuente) return;
    if (!imagen) {
      imagen = new Image();
      imagen.alt = "";
      imagen.decoding = "async";
      imagen.addEventListener("error", () => { imagen.hidden = true; });
      poster.append(imagen);
    }
    imagen.src = fuente;
  }

  function cuadro(ahora) {
    if (!estado.activa) return;
    const intervalo = estado.ultimo === null ? 0 : ahora - estado.ultimo;
    const dt = Math.min(0.05, intervalo / 1000);
    estado.ultimo = ahora;
    const v = estado.modo === "video" ? video : null;
    if (v?.iniciado) {
      // El vídeo marca el tiempo: si se detiene a cargar, los textos y el cierre esperan con él.
      const tiempoVideo = AJUSTES.puntoDeEspera + v.el.currentTime;
      estado.t = v.fijado ? tiempoVideo : Math.max(estado.t, tiempoVideo);
      vigilarAvance(v, ahora);
    } else if (!estado.pausado) {
      estado.t += dt * estado.velocidad;
    }
    medirRendimiento(intervalo, ahora);

    // Si el modelo o el vídeo aún no están listos, la secuencia espera (en la apertura, con el
    // indicador de carga); nunca avanza hacia el mensaje final sin ellos.
    if (estado.modo === "3d" && !estado.escena && estado.t >= AJUSTES.puntoDeEspera) {
      estado.t = AJUSTES.puntoDeEspera;
      mostrarCargaModelo();
      if (descargaDemasiadoLenta()) alternativaAl3D("descarga lenta");
    } else if (v && !v.iniciado && estado.t >= v.desde) {
      estado.t = v.desde;
      if (v.estado !== "bloqueado") {
        v.esperaDesde ??= ahora;
        intentarReproducir(v);
        if (ahora - v.esperaDesde > 400) mostrarCarga("Cargando la presentación");
        if (!document.hidden && ahora - v.creado > AJUSTES.esperaMaximaVideo) fallarVideo("el vídeo tardó demasiado en empezar");
      }
    } else if (!carga.hidden) {
      carga.hidden = true;
    }

    for (const paso of estado.secuencia.pasos) {
      const nodo = pasos.get(paso.id);
      const visible = estado.t >= paso.desde && estado.t < paso.hasta;
      if (nodo && visible !== nodo.hasAttribute("data-visible")) nodo.toggleAttribute("data-visible", visible);
    }

    if (estado.escena && estado.modo === "3d") {
      const luz = estado.escena.actualizar(estado.t);
      fondo.style.setProperty("--intro-luz", luz.toFixed(3));
    }
    if (estado.t >= estado.secuencia.salida && !estado.saliendo) salir();
    estado.cuadro = requestAnimationFrame(cuadro);
  }

  function mostrarCargaModelo() {
    const total = descarga?.total || 0;
    if (total > 0 && descarga && !descarga.terminada) mostrarCarga("Cargando el modelo 3D", descarga.recibido / total);
    else mostrarCarga(descarga?.terminada ? "Preparando el modelo 3D" : "Cargando el modelo 3D");
  }

  // fraccion: progreso real (0…1) o nada si no se puede medir (barra indeterminada).
  function mostrarCarga(texto, fraccion = null) {
    carga.hidden = false;
    const medible = fraccion !== null;
    carga.classList.toggle("indeterminada", !medible);
    if (medible) {
      const porcentaje = Math.min(99, Math.floor(fraccion * 100));
      cargaBarra.style.setProperty("--progreso", (porcentaje / 100).toFixed(3));
      texto = `${texto} · ${porcentaje} %`;
    }
    if (cargaTexto.textContent !== texto) cargaTexto.textContent = texto;
  }

  /* ---------- Salida: siempre a la portada ---------- */

  // Final natural: el telón claro (el tono de la portada) sube y deja la tienda arriba.
  function salir() {
    estado.saliendo = true;
    capa.dataset.fase = "salida";
    const telon = $("[data-intro-telon]");
    let hecho = false;
    const terminar = () => { if (!hecho) { hecho = true; finalizar(); } };
    telon.addEventListener("transitionend", terminar, { once: true });
    window.setTimeout(terminar, 1100);
  }

  // Saltar: la portada aparece de inmediato (la capa solo se desvanece un instante).
  function saltar() {
    if (!estado.activa) return;
    estado.turno += 1; // invalida la preparación en curso antes de cancelar la descarga
    if (descarga && !descarga.terminada) descarga.controlador.abort();
    liberarVideo(); // pausa y suelta el vídeo de inmediato
    llevarAPortada();
    capa.dataset.fase = "saltando";
    window.setTimeout(() => finalizar({ saltada: true }), 180);
  }

  // Inicio de la página, sin ancla en la dirección ni entradas nuevas en el historial.
  function llevarAPortada() {
    raiz.classList.remove("intro-activa");
    if (window.location.hash) history.replaceState(history.state, "", window.location.pathname + window.location.search);
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }

  function finalizar({ saltada = false } = {}) {
    if (!estado.activa) return;
    estado.activa = false;
    estado.turno += 1;
    estado.ultimoFinal = saltada ? "saltada" : "completa";
    cancelAnimationFrame(estado.cuadro);
    llevarAPortada();
    if (capa.open) capa.close();
    delete capa.dataset.fase;
    estado.escena?.destruir();
    estado.escena = null;
    liberarVideo();
    delete capa.dataset.video;
    bloqueo.hidden = true;
    lienzo.classList.remove("retirando");
    poster.removeAttribute("data-visible");
    carga.hidden = true;
    // El cierre del dialog podría haber movido la vista al devolver el foco: se fija arriba.
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    if (!saltada) {
      portada.classList.add("portada-entrada");
      window.setTimeout(() => portada.classList.remove("portada-entrada"), 1200);
    }
    if (botonRepetir) botonRepetir.hidden = false;
    document.dispatchEvent(new CustomEvent("bienvenida:fin", { detail: { saltada, modo: estado.modo } }));
  }

  /* ---------- Controles ---------- */

  capa.querySelector("[data-intro-saltar]")?.addEventListener("click", saltar);
  botonVer?.addEventListener("click", verPresentacion);
  capa.addEventListener("cancel", (evento) => { evento.preventDefault(); saltar(); });
  // Si el navegador cierra la capa por su cuenta (Esc repetido), se termina limpiamente.
  capa.addEventListener("close", () => { if (estado.activa) finalizar({ saltada: true }); });

  // «Volver a ver la presentación» (portada): reproducción manual; no cambia las próximas visitas.
  botonRepetir?.addEventListener("click", () => { if (!estado.activa) reproducir("manual"); });

  const alCambiarTamano = () => {
    if (!estado.activa) return;
    estado.escena?.redimensionar(formatoActual());
    if (estado.modo === "estatico" || video?.estado === "bloqueado") prepararPoster();
    if (estado.modo === "video" && video) {
      if (video.formato !== formatoVideo()) cambiarFormatoVideo();
      else posicionarVideo();
    }
  };
  window.addEventListener("resize", alCambiarTamano, { passive: true });
  // Al volver a la pestaña, el primer cuadro no cuenta el tiempo que estuvo oculta.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || !estado.activa) return;
    estado.ultimo = null;
    reiniciarMonitor(AJUSTES.rendimiento.pausaTrasAjuste, 1);
    // El tiempo oculto no cuenta como atasco ni como espera del vídeo.
    if (video) { video.avance.ahora = performance.now(); if (!video.iniciado) video.creado = performance.now(); }
  });
  consultaCompacta.addEventListener("change", alCambiarTamano);
  consultaHorizontal.addEventListener("change", alCambiarTamano);

  /* ---------- Diagnóstico (solo lectura, sin almacenamiento) ---------- */
  // window.GamaTallaBienvenida.diagnostico() permite comprobar que cada carga inicia
  // una presentación nueva sin tocar el carrito ni otras preferencias.
  const navegacion = performance.getEntriesByType?.("navigation")?.[0];
  window.GamaTallaBienvenida = Object.freeze({
    diagnostico: () => ({
      carga: Math.round(performance.timeOrigin),
      tipoDeCarga: navegacion?.type || "desconocido",
      reproduccionesEnEstaCarga: estado.reproducciones,
      ultimoOrigen: estado.ultimoOrigen,
      ultimoFinal: estado.ultimoFinal,
      activa: estado.activa,
      modo: estado.modo,
      nivel: estado.nivel,
      motivo: estado.motivo,
      formato: formatoActual(),
      modelo: descarga?.url?.split("/").pop() || null,
      escena: estado.escena?.info() || null,
      video: infoVideo(video) || (ultimoVideo ? { ...ultimoVideo } : null),
      fallos: estado.fallos.map((fallo) => ({ ...fallo })),
      fps: estado.fps,
      adaptaciones: estado.adaptaciones.map((paso) => ({ ...paso })),
      senales: {
        grafica: grafica ? { ...grafica } : null,
        memoria: navigator.deviceMemory ?? null,
        nucleos: navigator.hardwareConcurrency ?? null,
        pixelRatio: window.devicePixelRatio || 1,
        video: soportaVideo() ? soporteVideo : "no",
        movimientoReducido: movimientoReducido.matches,
        conexion: navigator.connection
          ? { tipo: navigator.connection.effectiveType ?? null, bajada: navigator.connection.downlink ?? null, ahorro: Boolean(navigator.connection.saveData) }
          : null
      },
      almacenamientoPersistente: false
    })
  });

  /* ---------- Arranque: en cada carga del documento ---------- */
  reproducir("automatica");

  /* ---------- Controles de prueba (solo con ?intro-depurar) ---------- */
  if (depurar) {
    window.__introDepuracion = {
      reproducir: () => reproducir("manual"),
      saltar,
      fijarTiempo(t) {
        estado.t = t;
        estado.pausado = true;
        if (estado.modo === "video" && video?.iniciado) {
          video.fijado = true;
          video.el.pause();
          video.el.currentTime = Math.max(0, t - AJUSTES.puntoDeEspera);
        }
      },
      reanudar() {
        estado.pausado = false;
        if (video?.fijado) { video.fijado = false; intentarReproducir(video); }
      },
      velocidad(v) { estado.velocidad = v; if (video) video.el.playbackRate = v; },
      estado: () => ({ activa: estado.activa, modo: estado.modo, nivel: estado.nivel, t: estado.t, escena: Boolean(estado.escena), info: estado.escena?.info() || null, cargaVisible: !carga.hidden, video: video ? { listo: video.iniciado, estado: video.estado, tiempo: video.el.currentTime, buscando: video.el.seeking } : null, descarga: descarga ? { url: descarga.url, recibido: descarga.recibido, total: descarga.total, terminada: descarga.terminada } : null }),
      exportarLienzo: () => {
        if (!estado.escena) return null;
        estado.escena.actualizar(estado.t); // la pose del tiempo fijado, aunque aún no haya llegado un cuadro
        return estado.escena.exportar();
      }
    };
  }
}
