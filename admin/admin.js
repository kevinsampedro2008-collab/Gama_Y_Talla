/* Panel privado de Gama & Talla · etapa 15A: ingreso y tablero de consulta; 15B: disponibilidad;
 * 16: puente para el editor del catálogo (editor.js), que reutiliza la sesión y el acceso de aquí.
 *
 * Seguridad
 *  - El navegador solo usa la URL del proyecto, la clave PUBLICABLE y la sesión del usuario.
 *    La protección real la hacen el RLS y las funciones de Supabase; esta página solo decide
 *    qué mostrar.
 *  - Antes de mostrar o recargar datos se comprueba la sesión con Auth (getUser, que consulta
 *    al servidor) y el permiso con fn_es_administrador().
 *  - La sesión vive en una clave propia de localStorage (CLAVE_SESION). Nunca se usa
 *    localStorage.clear(): el carrito y la caché de la tienda no se tocan.
 *  - Todo el contenido se pinta con textContent: ningún dato llega a innerHTML.
 *  - Un contador de «generación» descarta respuestas que lleguen tarde, después de cerrar
 *    sesión o de perder el permiso, para no mostrar datos antiguos como vigentes.
 */
(() => {
  "use strict";

  const CLAVE_SESION = "gama-talla-panel-sesion";
  const REVISION_MINIMA_MS = 30000; // como mucho una comprobación de permiso por foco cada 30 s

  const $ = (selector) => document.querySelector(selector);
  const vistas = ["inicio", "ingreso", "configuracion", "denegado", "error", "tablero"];

  let cliente = null;
  let generacion = 0;          // cambia al entrar, salir o perder el acceso
  let enviando = false;        // evita envíos duplicados del formulario
  let ultimaRevision = 0;
  let catalogo = [];           // productos ya preparados para pintar
  let catalogoLeido = false;   // etapa 23: ¿«catalogo» es una lectura completa? (vacío mientras se relee o si falló)
  let temporizadorBusqueda = 0;
  let cierreLocal = false;     // el propio panel está cerrando la sesión (no es un vencimiento)

  // -------------------------------------------------------------- configuración
  function leerConfiguracion() {
    const fuera = window.GAMA_TALLA_ADMIN_CONFIG;
    if (!fuera || typeof fuera !== "object") return null;
    const url = String(fuera.supabaseUrl || "").trim().replace(/\/+$/, "");
    const clave = String(fuera.clavePublicable || "").trim();
    let direccion;
    try { direccion = new URL(url); } catch { return null; }
    const local = ["127.0.0.1", "localhost"].includes(direccion.hostname);
    if (direccion.protocol !== "https:" && !(local && direccion.protocol === "http:")) return null;
    // Solo la clave publicable. Una secreta o un JWT nunca deben llegar al navegador.
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(clave)) {
      if (/^sb_secret_/i.test(clave) || /^eyJ/.test(clave)) {
        console.warn("Gama & Talla · panel: la clave configurada no es la publicable y se ha rechazado.");
      }
      return null;
    }
    return { url: direccion.origin, clave };
  }

  // ------------------------------------------------------------------- vistas
  function mostrar(nombre) {
    for (const vista of vistas) {
      const nodo = $(`#vista-${vista}`);
      if (nodo) nodo.hidden = vista !== nombre;
    }
    document.body.dataset.vista = nombre;
  }

  function mostrarIngreso(aviso = "") {
    limpiarTablero();
    mostrar("ingreso");
    const info = $("#aviso-ingreso");
    info.textContent = aviso;
    info.hidden = !aviso;
    ocultarErrorIngreso();
    $("#clave").value = "";
    $("#correo").focus();
  }

  function mostrarDenegado(usuario) {
    limpiarTablero();
    $("#denegado-correo").textContent = usuario?.email || "esta cuenta";
    mostrar("denegado");
    $("#denegado-titulo").focus();
  }

  function mostrarError(texto) {
    limpiarTablero();
    $("#error-texto").textContent = texto;
    mostrar("error");
    $("#error-titulo").focus();
  }

  // ------------------------------------------------------------ sesión y acceso
  // Clasifica un error de Auth o de PostgREST: «sin-sesion» (vencida o inválida) o «red».
  function clasificar(error) {
    if (!error) return "red";
    const estado = Number(error.status) || 0;
    const codigo = String(error.code || "");
    if (error.name === "AuthSessionMissingError") return "sin-sesion";
    if (estado === 401 || estado === 403 || /^PGRST30[0-3]$/.test(codigo) || ["bad_jwt", "session_not_found", "user_not_found", "refresh_token_not_found"].includes(codigo)) {
      return "sin-sesion";
    }
    return "red";
  }

  // Comprueba con el servidor la sesión y el permiso de administración.
  async function comprobarAcceso() {
    let usuario;
    try {
      const { data, error } = await cliente.auth.getUser();
      if (error) return { estado: clasificar(error) };
      usuario = data?.user;
    } catch {
      return { estado: "red" };
    }
    if (!usuario) return { estado: "sin-sesion" };
    try {
      const { data, error } = await cliente.rpc("fn_es_administrador");
      if (error) return { estado: clasificar(error), usuario };
      return { estado: data === true ? "admin" : "denegado", usuario };
    } catch {
      return { estado: "red", usuario };
    }
  }

  // Aplica el resultado de una comprobación. Devuelve true si se puede seguir mostrando datos.
  async function aplicarAcceso(acceso) {
    ultimaRevision = Date.now();
    if (acceso.estado === "admin") { usuarioActual = acceso.usuario || usuarioActual; return true; }
    generacion += 1; // cualquier respuesta pendiente queda descartada
    if (acceso.estado === "sin-sesion") {
      await borrarSesionLocal();
      mostrarIngreso("Tu sesión terminó. Vuelve a ingresar.");
    } else if (acceso.estado === "denegado") {
      mostrarDenegado(acceso.usuario);
    } else {
      mostrarError("No pudimos comprobar tu acceso. Revisa tu conexión a internet e inténtalo de nuevo.");
    }
    return false;
  }

  async function entrar() {
    const mia = ++generacion;
    limpiarTablero();
    mostrar("inicio");
    const acceso = await comprobarAcceso();
    if (mia !== generacion) return;
    if (!(await aplicarAcceso(acceso))) return;
    $("#barra-correo").textContent = acceso.usuario.email || "";
    mostrar("tablero");
    await cargarCatalogo();
  }

  // Quita SOLO las claves de la sesión del panel; nada más del almacenamiento del sitio.
  async function borrarSesionLocal() {
    cierreLocal = true;
    try { await cliente.auth.signOut({ scope: "local" }); } catch { /* sin red: se limpia abajo */ }
    finally { cierreLocal = false; }
    try {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const clave = localStorage.key(i);
        if (clave && clave.startsWith(CLAVE_SESION)) localStorage.removeItem(clave);
      }
    } catch { /* almacenamiento no disponible */ }
  }

  async function salir() {
    generacion += 1;
    limpiarTablero();
    document.querySelectorAll('[data-accion="salir"]').forEach((b) => { b.disabled = true; });
    await borrarSesionLocal();
    document.querySelectorAll('[data-accion="salir"]').forEach((b) => { b.disabled = false; });
    mostrarIngreso("Cerraste la sesión en este dispositivo.");
  }

  // Al volver a la pestaña se revisa el permiso: si se retiró, los datos desaparecen.
  async function revisarAlVolver() {
    if (document.body.dataset.vista !== "tablero" || document.visibilityState !== "visible") return;
    if (Date.now() - ultimaRevision < REVISION_MINIMA_MS) return;
    const mia = generacion;
    const acceso = await comprobarAcceso();
    if (mia !== generacion) return;
    await aplicarAcceso(acceso);
  }

  // ------------------------------------------------------------------ ingreso
  function ocultarErrorIngreso() {
    const error = $("#error-ingreso");
    error.hidden = true;
    error.textContent = "";
    for (const id of ["correo", "clave"]) {
      $(`#${id}`).removeAttribute("aria-invalid");
      $(`#${id}`).removeAttribute("aria-describedby");
    }
  }

  function errorIngreso(texto, campo) {
    const error = $("#error-ingreso");
    error.textContent = texto;
    error.hidden = false;
    if (campo) {
      const nodo = $(`#${campo}`);
      nodo.setAttribute("aria-invalid", "true");
      nodo.setAttribute("aria-describedby", "error-ingreso");
      nodo.focus();
    }
  }

  // Mensajes comprensibles, sin detalles técnicos y sin distinguir si la cuenta existe.
  function mensajeDeIngreso(error) {
    const estado = Number(error?.status) || 0;
    const codigo = String(error?.code || "");
    if (estado === 429 || /rate_limit/.test(codigo)) return "Demasiados intentos. Espera unos minutos antes de volver a intentarlo.";
    if (error?.name === "AuthRetryableFetchError" || estado === 0 || estado >= 500) return "No pudimos conectar. Revisa tu conexión a internet e inténtalo de nuevo.";
    return "El correo o la contraseña no son correctos.";
  }

  async function ingresar(evento) {
    evento.preventDefault();
    if (enviando) return;
    ocultarErrorIngreso();
    $("#aviso-ingreso").hidden = true;
    const correo = $("#correo").value.trim();
    const clave = $("#clave").value;
    if (!correo) return errorIngreso("Escribe tu correo.", "correo");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return errorIngreso("Revisa el correo: parece incompleto.", "correo");
    if (!clave) return errorIngreso("Escribe tu contraseña.", "clave");

    enviando = true;
    const boton = $("#boton-ingresar");
    boton.disabled = true;
    boton.setAttribute("aria-busy", "true");
    boton.querySelector(".boton-texto").textContent = "Ingresando…";
    try {
      let resultado;
      try {
        resultado = await cliente.auth.signInWithPassword({ email: correo, password: clave });
      } catch (e) {
        resultado = { error: e };
      }
      if (resultado.error || !resultado.data?.session) {
        errorIngreso(mensajeDeIngreso(resultado.error), resultado.error && (Number(resultado.error.status) || 0) === 400 ? "clave" : null);
        return;
      }
      $("#clave").value = "";
      await entrar();
    } finally {
      enviando = false;
      boton.disabled = false;
      boton.removeAttribute("aria-busy");
      boton.querySelector(".boton-texto").textContent = "Ingresar";
    }
  }

  function alternarClave() {
    const campo = $("#clave");
    const boton = $("#boton-ver-clave");
    const ver = campo.type === "password";
    campo.type = ver ? "text" : "password";
    boton.setAttribute("aria-pressed", String(ver));
    boton.textContent = ver ? "Ocultar" : "Mostrar";
    boton.setAttribute("aria-label", ver ? "Ocultar contraseña" : "Mostrar contraseña");
  }

  // ------------------------------------------------------------------ catálogo
  const pesos = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
  const normalizar = (texto) => String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const ESTADOS = {
    DISPONIBLE: { clase: "talla-disponible", texto: "disponible", nombre: "Disponible" },
    POR_REVISAR: { clase: "talla-revisar", texto: "por revisar", nombre: "Por revisar" },
    AGOTADO: { clase: "talla-agotada", texto: "agotada", nombre: "Agotada" },
    OCULTA: { clase: "talla-oculta", texto: "no visible en la tienda", nombre: "No visible en la tienda" }
  };
  const GUARDADOS = { CONFIRMADA: "Confirmada", AGOTADA: "Agotada", REVISAR: "Por revisar" };
  const ORIGENES = { publicacion: "publicación del proveedor", proveedor: "confirmación del proveedor", manual: "registro manual", migracion: "catálogo anterior" };
  // Las retiradas (etapa 16) solo aparecen en su propio filtro: siguen existiendo, con todo.
  const vigente = (p) => !p.retirado_en;
  const FILTROS = [
    { id: "todas", texto: "Todas", cumple: vigente },
    { id: "disponibles", texto: "Con tallas disponibles", cumple: (p) => vigente(p) && p.estados.has("DISPONIBLE") },
    { id: "revisar", texto: "Con tallas por revisar", cumple: (p) => vigente(p) && p.estados.has("POR_REVISAR") },
    { id: "agotadas", texto: "Con tallas agotadas", cumple: (p) => vigente(p) && p.estados.has("AGOTADO") },
    { id: "ocultos", texto: "Con elementos ocultos", cumple: (p) => vigente(p) && p.tieneOculto },
    { id: "retiradas", texto: "Retiradas", cumple: (p) => !vigente(p) }
  ];
  const PAGINA = 500;           // por debajo del máximo de filas de la API: se pide por páginas
  const COLUMNAS_TALLA = "id,variante_id,talla,estado,activa,vigencia_desde,vence_en,vigencia_horas,origen,publicado_en,confirmado_en,actualizado_en";
  // Colombia usa UTC−5 todo el año (sin horario de verano): la conversión no depende del computador.
  const ZONA = "America/Bogota";
  const DESFASE_COLOMBIA_MS = -5 * 3600e3;
  const formatoFecha = new Intl.DateTimeFormat("es-CO", { timeZone: ZONA, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  const fecha = (iso) => (iso ? formatoFecha.format(new Date(iso)) : "—");

  let filtro = "todas";
  let vigenciaPredeterminada = 48;
  let seleccion = new Set();        // etapa 18: UUID de cada talla seleccionada (de cualquier modelo y color)
  let ocupado = false;               // hay una acción en curso: todo lo demás queda bloqueado
  let verificacionPendiente = false; // un resultado quedó incierto: nada se repite hasta recargar
  let historialCursor = null;
  let accionAbierta = null;
  let usuarioActual = null;     // para mostrar «Tú» en el historial
  let configuracionPanel = null; // { url, clave } ya validadas: el editor sube fotos con ellas

  // Valor de una talla solo para ordenar en pantalla (misma gramática que la base).
  function valorTalla(talla) {
    const m = /^(\d{1,3})(?:[.,](\d{1,2})| (\d{1,2})\/(\d{1,2}))?$/.exec(String(talla));
    if (!m) return Number.POSITIVE_INFINITY;
    let valor = Number(m[1]);
    if (m[2]) valor += Number(`0.${m[2]}`);
    if (m[3] && Number(m[4]) > 0) valor += Number(m[3]) / Number(m[4]);
    return valor;
  }

  function limpiarTablero() {
    // El editor guarda en memoria lo que no se llegó a guardar (por ejemplo, si la sesión vence).
    window.GamaTallaEditor?.alPerderAcceso?.();
    window.GamaTallaImportador?.alPerderAcceso?.();
    usuarioActual = null; // etapa 20: se vuelve a fijar al comprobar el acceso (los borradores van por usuario)
    catalogo = [];
    catalogoLeido = false;
    seleccion = new Set();
    avisosProducto.clear();
    operacionesEstado.clear();
    accionAbierta = null;
    lugar = null;
    panelBarra = "";
    pintarPanelesBarra();
    cerrarMenuTallas();
    const dialogo = $("#dialogo-accion");
    if (dialogo?.open) dialogo.close();
    const lista = $("#lista-productos");
    if (lista) lista.replaceChildren();
    for (const id of ["tablero-resumen", "tablero-estado", "barra-correo", "historial-estado"]) {
      const n = $(`#${id}`);
      if (n) n.textContent = "";
    }
    // Etapa 24: ningún temporizador de aviso sobrevive a la sesión.
    cancelarTodosLosAvisos();
    for (const id of ["tablero-aviso", "resultado-accion", "historial-lista"]) {
      const n = $(`#${id}`);
      if (n) n.replaceChildren();
    }
    for (const id of ["tablero-aviso", "resultado-accion", "historial", "leyenda", "filtros", "barra-acciones"]) {
      const n = $(`#${id}`);
      if (n) n.hidden = true;
    }
    $("#boton-historial")?.setAttribute("aria-expanded", "false");
    // 17: lo que llegue tarde del historial se descarta, y al volver empieza en «Todos».
    historialPeticion += 1;
    historialCursor = null;
    historialFiltro = "todos";
    nombresAdmin = new Map();
    pintarFiltrosHistorial();
    $("#historial-mas")?.setAttribute("hidden", "");
    document.body.classList.remove("con-seleccion");
  }

  // Fotos: rutas del sitio («assets/...») o URLs http(s). Cualquier otra cosa se descarta.
  function urlFoto(ruta) {
    try {
      const url = new URL(String(ruta || ""), new URL("../", location.href));
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
    } catch { return null; }
  }

  // Lee todas las filas por páginas ordenadas: nunca se trunca en silencio en el límite de la API.
  async function leerPaginado(fabrica) {
    const filas = [];
    for (let desde = 0; ; desde += PAGINA) {
      let respuesta;
      try { respuesta = await fabrica().range(desde, desde + PAGINA - 1); } catch { return { error: { status: 0 } }; }
      if (respuesta.error) return { error: respuesta.error, status: respuesta.status };
      const datos = respuesta.data || [];
      filas.push(...datos);
      if (datos.length < PAGINA) return { data: filas };
    }
  }

  function preparar(productos, tallas, vista) {
    // Estado efectivo calculado por Supabase (catalogo_publico): solo existe para lo que la
    // tienda muestra. Lo que no está publicado se presenta como «no visible en la tienda».
    const efectivo = new Map();
    for (const p of vista || []) {
      for (const v of p.variantes || []) {
        for (const t of v.tallas || []) efectivo.set(`${v.codigoVariante}|${t.talla}`, t.estado);
      }
    }
    const tallasPorVariante = new Map();
    for (const t of tallas || []) {
      if (!tallasPorVariante.has(t.variante_id)) tallasPorVariante.set(t.variante_id, []);
      tallasPorVariante.get(t.variante_id).push(t);
    }
    return (productos || []).map((p) => {
      const variantes = [...(p.variantes || [])]
        .sort((a, b) => a.orden - b.orden || a.codigo_variante.localeCompare(b.codigo_variante))
        .map((v) => ({
          ...v,
          fotos: [...(v.fotos || [])].sort((a, b) => a.orden - b.orden),
          tallas: (tallasPorVariante.get(v.id) || [])
            .sort((a, b) => valorTalla(a.talla) - valorTalla(b.talla) || a.talla.localeCompare(b.talla))
            .map((t) => {
              const visible = p.activo && v.activa && t.activa;
              const estado = visible ? efectivo.get(`${v.codigo_variante}|${t.talla}`) : "OCULTA";
              return { ...t, efectivo: ESTADOS[estado] ? estado : "OCULTA" };
            })
        }));
      const todas = variantes.flatMap((v) => v.tallas);
      const busqueda = normalizar([p.codigo_interno, p.referencia_proveedor, p.marca, p.nombre,
        ...variantes.flatMap((v) => [v.codigo_variante, v.referencia_variante, v.color])].join(" "));
      return {
        ...p,
        variantes,
        busqueda,
        estados: new Set(todas.map((t) => t.efectivo).filter((e) => e !== "OCULTA")),
        // Etapa 24: una publicación vencida también es algo oculto (la tienda ya no la muestra).
        tieneOculto: !p.activo || presentarPlazo(p)?.clave === "vencida" || variantes.some((v) => !v.activa) || todas.some((t) => !t.activa)
      };
    });
  }

  // Etapa 18: «forma_muestra» (círculo o foto) solo existe con la migración 20261117010000. Con un
  // esquema anterior se lee sin ella y el tablero no avisa de nada sobre la forma.
  let leerFormaMuestra = true;
  const columnasVariantesTablero = () => "variantes(id,codigo_variante,color,referencia_variante,precio,precio_anterior,activa,orden" +
    `${leerFormaMuestra ? ",forma_muestra" : ""},fotos(ruta,orden,alt))`;
  const faltaFormaMuestra = (error) => String(error?.code) === "42703" && /forma_muestra/.test(error?.message || "");
  // Etapa 24: duración de la publicación (migración 20261126010000). Sin ella, el tablero no presenta ningún plazo.
  let leerPlazo = true;
  const columnasPlazo = () => (leerPlazo ? "dias_publicacion,publicado_hasta," : "");
  const faltaPlazo = (error) => String(error?.code) === "42703" && /dias_publicacion|publicado_hasta/.test(error?.message || "");
  const plazoActivo = () => leerPlazo && Boolean(window.GamaTallaPlazo);
  const presentarPlazo = (p) => (plazoActivo() ? window.GamaTallaPlazo.presentar(p) : null);
  // Al llegar la fecha límite más próxima se vuelve a leer el catálogo: una vencida no se presenta como visible.
  let temporizadorPlazo = 0;
  function programarPlazo() {
    clearTimeout(temporizadorPlazo);
    if (!plazoActivo()) return;
    const proximo = window.GamaTallaPlazo.proximo(catalogo);
    if (proximo === null) return;
    const espera = Math.min(Math.max(0, proximo - window.GamaTallaPlazo.ahora() + 500), 2 ** 31 - 1);
    temporizadorPlazo = setTimeout(function alVencer() {
      if (ocupado) { temporizadorPlazo = setTimeout(alVencer, 2000); return; }
      cargarCatalogo({ conservarPosicion: true });
    }, espera);
  }

  /* Etapa 19: «conservarPosicion» ya no restaura un número de píxeles (los avisos, la selección y las
     imágenes cambian las alturas): vuelve a poner la misma referencia (talla, color o modelo, por UUID)
     a la misma altura de la pantalla. Mientras se relee, la lista conserva su alto para que el
     navegador no recorte el desplazamiento. Devuelve true si se pintó el catálogo. */
  async function cargarCatalogo({ conservarPosicion = false, ancla = null } = {}) {
    const mia = generacion;
    const referencia = conservarPosicion ? (ancla || capturarAncla()) : null;
    const lista = $("#lista-productos");
    if (referencia && lista) lista.style.minHeight = `${lista.offsetHeight}px`;
    limpiarCatalogoVisible();
    const estado = $("#tablero-estado");
    estado.textContent = "Cargando catálogo…";
    $("#tablero").setAttribute("aria-busy", "true");
    $("#boton-actualizar").disabled = true;
    try {
      // El permiso se vuelve a comprobar en cada carga: si se retiró, no se pinta nada.
      const acceso = await comprobarAcceso();
      if (mia !== generacion) return;
      if (!(await aplicarAcceso(acceso))) return;

      const respuestas = await Promise.all([
        leerPaginado(() => cliente.from("productos")
          // publico (etapa 19): el importador distingue las versiones de un mismo modelo para otro público.
          // Etapa 22: version y ultima_operacion para publicar u ocultar desde la tarjeta (control de versión y
          // comprobación de la operación, como el editor).
          .select("id,codigo_interno,referencia_proveedor,nombre,marca,categoria,publico,activo,orden,retirado_en,version,ultima_operacion," + columnasPlazo() + columnasVariantesTablero())
          .order("orden").order("codigo_interno").order("id")),
        leerPaginado(() => cliente.rpc("fn_admin_tallas").select(COLUMNAS_TALLA).order("variante_id").order("id")),
        leerPaginado(() => cliente.from("catalogo_publico").select("codigoInterno,variantes").order("orden").order("codigoInterno")),
        cliente.from("configuracion").select("valor").eq("clave", "vigencia_horas_predeterminada").maybeSingle()
          .then((r) => r, () => ({ error: { status: 0 } })),
        // Etapa 24: hora del servidor (para el plazo de publicación); si falla, se usa este reloj.
        leerPlazo && window.GamaTallaPlazo ? window.GamaTallaPlazo.medir(cliente) : Promise.resolve(false)
      ]);
      if (mia !== generacion) return;
      if (leerPlazo && faltaPlazo(respuestas[0].error)) {
        leerPlazo = false;
        return await cargarCatalogo({ conservarPosicion, ancla: referencia });
      }
      if (leerFormaMuestra && faltaFormaMuestra(respuestas[0].error)) {
        leerFormaMuestra = false;
        return await cargarCatalogo({ conservarPosicion, ancla: referencia });
      }
      const fallo = respuestas.find((r) => r.error);
      if (fallo) {
        if (clasificar(fallo.error) === "sin-sesion") { await aplicarAcceso({ estado: "sin-sesion" }); return false; }
        mostrarFalloCatalogo();
        return false;
      }
      const horas = Number(respuestas[3].data?.valor);
      vigenciaPredeterminada = Number.isInteger(horas) && horas >= 1 && horas <= 60 ? horas : 48;
      catalogo = preparar(respuestas[0].data, respuestas[1].data, respuestas[2].data);
      catalogoLeido = true;
      podarSeleccion();
      verificacionPendiente = false; // los datos vuelven a venir del servidor
      pintarCatalogo();
      if (lista) lista.style.minHeight = "";
      if (referencia) restaurarAncla(referencia);
      programarPlazo();
      return true;
    } finally {
      if (lista) lista.style.minHeight = "";
      if (mia === generacion) {
        $("#tablero").removeAttribute("aria-busy");
        $("#boton-actualizar").disabled = ocupado;
      }
    }
  }

  function limpiarCatalogoVisible() {
    catalogo = [];
    catalogoLeido = false;
    // La selección se conserva (se poda al volver a cargar): solo se limpia al perder el acceso.
    $("#lista-productos").replaceChildren();
    $("#tablero-resumen").textContent = "";
    $("#tablero-estado").textContent = "";
    const aviso = $("#tablero-aviso");
    aviso.hidden = true;
    aviso.replaceChildren();
    $("#leyenda").hidden = true;
    $("#filtros").hidden = true;
    actualizarBarraAcciones();
  }

  function avisoTablero({ titulo, texto, accion, rol = "status" }) {
    const aviso = $("#tablero-aviso");
    aviso.setAttribute("role", rol);
    aviso.replaceChildren(nodo("h2", "", titulo), nodo("p", "", texto));
    if (accion) {
      const boton = nodo("button", "boton boton-secundario", accion.texto);
      boton.type = "button";
      boton.addEventListener("click", accion.alPulsar);
      aviso.append(boton);
    }
    aviso.hidden = false;
  }

  function mostrarFalloCatalogo() {
    limpiarCatalogoVisible();
    avisoTablero({
      titulo: "No pudimos cargar el catálogo",
      texto: "Revisa tu conexión a internet. No mostramos datos anteriores para evitar confusiones.",
      accion: { texto: "Reintentar", alPulsar: () => cargarCatalogo() },
      rol: "alert"
    });
  }

  function resumen() {
    const variantes = catalogo.reduce((n, p) => n + p.variantes.length, 0);
    const conteo = { DISPONIBLE: 0, POR_REVISAR: 0, AGOTADO: 0 };
    for (const p of catalogo) for (const v of p.variantes) for (const t of v.tallas) if (t.efectivo in conteo) conteo[t.efectivo] += 1;
    const partes = [
      `${catalogo.length} ${catalogo.length === 1 ? "zapatilla" : "zapatillas"}`,
      `${variantes} ${variantes === 1 ? "color" : "colores"}`
    ];
    const tallas = [
      `${conteo.DISPONIBLE} ${conteo.DISPONIBLE === 1 ? "talla disponible" : "tallas disponibles"}`,
      `${conteo.POR_REVISAR} por revisar`,
      `${conteo.AGOTADO} ${conteo.AGOTADO === 1 ? "agotada" : "agotadas"}`
    ];
    return `${partes.join(" · ")}. En la tienda: ${tallas.join(", ")}.`;
  }

  // 16.3: el resumen del plegable «Filtros» (celular) dice qué filtro está elegido.
  function pintarEstadoFiltros() {
    const elegido = FILTROS.find((f) => f.id === filtro) || FILTROS[0];
    const estadoFiltros = $("#filtros-estado");
    if (estadoFiltros) estadoFiltros.textContent = `${elegido.texto} (${catalogo.filter(elegido.cumple).length})`;
  }

  function pintarFiltros() {
    const caja = $("#filtros");
    caja.replaceChildren(...FILTROS.map((f) => {
      const cuantos = catalogo.filter(f.cumple).length;
      const boton = nodo("button", "filtro", `${f.texto} (${cuantos})`);
      boton.type = "button";
      boton.dataset.filtro = f.id;
      boton.setAttribute("aria-pressed", String(filtro === f.id));
      boton.disabled = ocupado;
      return boton;
    }));
    caja.hidden = false;
    pintarEstadoFiltros();
  }

  /* Etapa 19 · Búsqueda con espera de 120 ms. Si al cumplirse hay una pulsación en curso sobre el
     panel, se espera a que termine (el clic se completa sobre el control original y después se
     repinta). Mismo enfoque que los repintados diferidos del importador. */
  let pulsando = false;
  function programarBusqueda(ms) {
    clearTimeout(temporizadorBusqueda);
    temporizadorBusqueda = setTimeout(() => {
      if (pulsando) { programarBusqueda(60); return; }
      pintarCatalogo();
    }, ms);
  }

  // Control con foco dentro de la lista, para devolvérselo a su equivalente tras repintarla.
  function controlEnfocado(lista) {
    const activo = document.activeElement;
    if (!activo || !lista.contains(activo)) return null;
    if (activo.dataset.tallaId) return `.talla[data-talla-id="${CSS.escape(activo.dataset.tallaId)}"]`;
    if (activo.dataset.menuTallas) return `[data-menu-tallas="${CSS.escape(activo.dataset.menuTallas)}"]`;
    if (activo.dataset.accion === "editar-producto") return `[data-accion="editar-producto"][data-producto-id="${CSS.escape(activo.dataset.productoId)}"]`;
    if (activo.dataset.accion === "estado-producto") return `[data-accion="estado-producto"][data-producto-id="${CSS.escape(activo.dataset.productoId)}"]`;
    return null;
  }

  function pintarCatalogo() {
    cerrarMenuTallas(); // la lista se vuelve a crear: el menú abierto pertenecía a la anterior
    const lista = $("#lista-productos");
    const conFoco = controlEnfocado(lista);
    const estado = $("#tablero-estado");
    const aviso = $("#tablero-aviso");
    aviso.hidden = true;
    aviso.replaceChildren();
    const buscador = $("#formulario-buscar");

    if (!catalogo.length) {
      lista.replaceChildren();
      $("#tablero-resumen").textContent = "";
      $("#leyenda").hidden = true;
      $("#filtros").hidden = true;
      buscador.hidden = true;
      estado.textContent = "";
      seleccion = new Set();
      actualizarBarraAcciones();
      window.GamaTallaEditor?.ofrecerBorrador?.();
      avisoTablero({
        titulo: "Todavía no hay zapatillas en el catálogo",
        texto: "Agrega la primera con sus colores, precios, tallas y fotos. Se guarda oculta hasta que decidas publicarla.",
        accion: { texto: "Agregar zapatilla", alPulsar: (e) => abrirEditor(null, e?.currentTarget || null) }
      });
      return;
    }

    buscador.hidden = false;
    $("#tablero-resumen").textContent = resumen();
    $("#leyenda").hidden = false;
    pintarFiltros();
    const consulta = normalizar($("#buscar").value);
    const criterio = FILTROS.find((f) => f.id === filtro) || FILTROS[0];
    const visibles = catalogo.filter((p) => (!consulta || p.busqueda.includes(consulta)) && criterio.cumple(p));

    // Etapa 18: la selección se conserva al buscar o filtrar; se dice cuántas tallas quedan fuera.
    lista.replaceChildren(...visibles.map(tarjetaProducto));
    if (conFoco) lista.querySelector(conFoco)?.focus({ preventScroll: true });
    actualizarBarraAcciones();
    const fuera = fueraDeLaVista();
    const nota = fuera ? `${fuera === 1 ? "1 talla seleccionada queda" : `${fuera} tallas seleccionadas quedan`} fuera de la vista (búsqueda o filtro); sigue${fuera === 1 ? "" : "n"} seleccionada${fuera === 1 ? "" : "s"}. ` : "";

    if (!visibles.length) {
      estado.textContent = nota.trim();
      const texto = $("#buscar").value.trim();
      avisoTablero(consulta
        ? {
            titulo: `Ninguna zapatilla coincide con «${texto}»`,
            texto: "Prueba con el código interno (GT-…), la referencia del proveedor, la marca o el nombre del modelo.",
            accion: { texto: "Limpiar búsqueda", alPulsar: () => { $("#buscar").value = ""; pintarCatalogo(); $("#buscar").focus(); } }
          }
        : {
            titulo: "Ninguna zapatilla tiene tallas en ese estado",
            texto: "Elige otro filtro para ver el resto del catálogo.",
            accion: { texto: "Ver todas", alPulsar: () => { filtro = "todas"; pintarCatalogo(); } }
          });
      return;
    }
    estado.textContent = (nota + (consulta || filtro !== "todas"
      ? `${visibles.length} de ${catalogo.length} ${catalogo.length === 1 ? "zapatilla" : "zapatillas"} a la vista.`
      : "")).trim();
    window.GamaTallaEditor?.ofrecerBorrador?.();
  }

  function nodo(etiqueta, clase, texto) {
    const n = document.createElement(etiqueta);
    if (clase) n.className = clase;
    if (texto !== undefined && texto !== null) n.textContent = texto;
    return n;
  }

  function tarjetaProducto(p) {
    const li = nodo("li", "producto");
    li.dataset.productoId = p.id; // etapa 19: identificador estable para volver al mismo modelo
    const articulo = nodo("article", "producto-articulo");
    const idTitulo = `producto-${p.id}`;
    articulo.setAttribute("aria-labelledby", idTitulo);

    const portada = p.variantes.flatMap((v) => v.fotos.map((f) => ({ f, v })))[0];
    const marco = nodo("div", "producto-foto");
    const url = portada ? urlFoto(portada.f.ruta) : null;
    if (url) {
      const img = document.createElement("img");
      img.src = url;
      img.alt = portada.f.alt || `${p.nombre}, color ${portada.v.color}`;
      img.loading = "lazy";
      img.decoding = "async";
      img.addEventListener("error", () => { marco.replaceChildren(nodo("span", "producto-sin-foto", "Foto no disponible")); }, { once: true });
      marco.append(img);
    } else {
      marco.append(nodo("span", "producto-sin-foto", "Sin foto"));
    }

    const cuerpo = nodo("div", "producto-cuerpo");
    const codigos = nodo("p", "producto-codigos");
    codigos.append(nodo("span", "codigo", p.codigo_interno));
    if (p.referencia_proveedor) codigos.append(nodo("span", "producto-ref", `Ref. ${p.referencia_proveedor}`));
    const titulo = nodo("h2", "producto-nombre", p.nombre);
    titulo.id = idTitulo;
    titulo.tabIndex = -1; // etapa 19: destino del foco si el color en el que se trabajaba desaparece
    const meta = nodo("p", "producto-meta", [p.marca, p.categoria].filter(Boolean).join(" · "));
    const plazo = presentarPlazo(p);
    const vencida = plazo?.clave === "vencida";
    const publicado = nodo("p", `producto-estado ${p.retirado_en ? "es-retirado" : p.activo && !vencida ? "es-publicado" : "es-oculto"}${vencida ? " es-vencido" : ""}`,
      plazo ? plazo.estado : p.retirado_en ? "Retirado del catálogo" : p.activo ? "Publicado en la tienda" : "Oculto en la tienda");
    const editar = nodo("button", "boton boton-secundario boton-compacto producto-editar", "Editar");
    editar.type = "button";
    editar.dataset.accion = "editar-producto";
    editar.dataset.productoId = p.id;
    editar.setAttribute("aria-label", `Editar ${p.nombre} (${p.codigo_interno})`);
    editar.disabled = ocupado;
    cuerpo.append(codigos, titulo, meta, publicado);
    // Etapa 24: plazo de la publicación (hasta cuándo, cuánto queda, vencida o sin vencimiento), en hora de Colombia.
    if (plazo?.detalle) cuerpo.append(nodo("p", `producto-plazo${vencida ? " es-vencido" : ""}`, plazo.detalle));

    // Etapa 19: «Editar» y «Seleccionar tallas» en su propia fila (en celular, a todo el ancho).
    // Etapa 22: «Publicar» u «Ocultar» (el modelo completo, según su estado de publicación) entre los dos.
    const botones = nodo("div", "producto-botones");
    botones.append(editar);
    const botonEstado = botonEstadoProducto(p);
    if (botonEstado) botones.append(botonEstado);
    if (p.variantes.some((v) => v.tallas.length)) {
      const menuCaja = nodo("div", "menu-tallas");
      const abrir = nodo("button", "boton boton-secundario boton-compacto menu-tallas-boton", "Seleccionar tallas");
      abrir.type = "button";
      abrir.dataset.menuTallas = p.id;
      abrir.setAttribute("aria-haspopup", "menu");
      abrir.setAttribute("aria-expanded", "false");
      abrir.setAttribute("aria-label", `Seleccionar tallas de ${p.nombre} (${p.codigo_interno})`);
      abrir.disabled = ocupado || verificacionPendiente;
      menuCaja.append(abrir);
      botones.append(menuCaja);
    }

    const variantes = nodo("ul", "variantes");
    variantes.setAttribute("aria-label", `Colores de ${p.nombre}`);
    if (!p.variantes.length) variantes.append(nodo("li", "variante-vacia", "Sin colores registrados."));
    for (const v of p.variantes) variantes.append(filaVariante(p, v));

    articulo.append(marco, cuerpo, botones);
    const aviso = avisoDeProducto(p.id);
    if (aviso) articulo.append(aviso);
    articulo.append(variantes);
    li.append(articulo);
    return li;
  }

  // Etapa 19: miniatura del color = primera foto de SU galería (ya ordenada por «orden»).
  function miniaturaVariante(p, v) {
    const caja = nodo("div", "variante-foto");
    const foto = (v.fotos || [])[0];
    const url = foto ? urlFoto(foto.ruta) : null;
    if (!url) {
      caja.classList.add("es-vacia");
      caja.append(nodo("span", "variante-sin-foto", "Sin foto"));
      return caja;
    }
    const img = document.createElement("img");
    img.src = url;
    img.alt = foto.alt || `${p.nombre} en ${v.color ? `color ${v.color}` : `variante ${v.codigo_variante}`}`;
    img.width = 160;
    img.height = 160;
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => {
      caja.classList.add("es-vacia");
      caja.replaceChildren(nodo("span", "variante-sin-foto", "Foto no disponible"));
    }, { once: true });
    caja.append(img);
    return caja;
  }

  function filaVariante(p, v) {
    const li = nodo("li", "variante");
    li.dataset.varianteId = v.id;
    li.append(miniaturaVariante(p, v));
    const cabecera = nodo("div", "variante-cabecera");
    cabecera.append(nodo("span", "variante-color", v.color || "Color sin nombre"));
    const datos = nodo("span", "variante-datos");
    datos.append(nodo("span", "codigo codigo-suave", v.codigo_variante));
    // Referencia que ve el cliente (16.1): la propia si se escribió; si no, es el mismo código.
    const referencia = String(v.referencia_variante || "").trim();
    const precio = nodo("span", "variante-precio");
    if (v.precio > 0) {
      precio.append(nodo("span", "", pesos.format(v.precio)));
      if (v.precio_anterior > v.precio) {
        const antes = nodo("s", "variante-antes", pesos.format(v.precio_anterior));
        antes.setAttribute("aria-label", `antes ${pesos.format(v.precio_anterior)}`);
        precio.append(antes);
      }
    } else {
      precio.append(nodo("span", "variante-sin-precio", "Precio por confirmar"));
    }
    datos.append(precio);
    cabecera.append(datos);
    // Etapa 16.2: el código del color es la referencia que ve el cliente; la del proveedor es aparte.
    if (referencia && referencia !== v.codigo_variante) cabecera.append(nodo("span", "variante-referencia", `Ref. proveedor: ${referencia}`));
    if (p.activo && !v.activa) cabecera.append(nodo("span", "variante-oculta", "Color oculto en la tienda"));
    li.append(cabecera);
    // 18: el color se muestra con su foto, pero no tiene ninguna: la tienda usa el círculo.
    if (v.forma_muestra === "foto" && !(v.fotos || []).length) {
      li.append(nodo("p", "variante-aviso-forma", "Se muestra con foto, pero este color no tiene fotos: en la tienda se ve su círculo. Añade una foto o elige «Círculo de color»."));
    }

    if (!v.tallas.length) {
      li.append(nodo("p", "variante-sin-tallas", "Sin tallas registradas."));
      return li;
    }
    const tallas = nodo("ul", "tallas");
    tallas.setAttribute("aria-label", `Tallas EU de ${p.nombre}, ${v.color ? `color ${v.color}` : `variante ${v.codigo_variante}`}. Pulsa una talla para seleccionarla o quitarla; puedes elegir tallas de varios modelos y colores`);
    for (const t of v.tallas) {
      const item = nodo("li");
      const boton = nodo("button", `talla ${ESTADOS[t.efectivo].clase}`, t.talla);
      boton.type = "button";
      boton.dataset.tallaId = t.id;
      boton.dataset.varianteId = v.id;
      boton.title = `Talla ${t.talla}: ${ESTADOS[t.efectivo].texto}`;
      boton.setAttribute("aria-pressed", String(seleccion.has(t.id)));
      boton.disabled = ocupado || verificacionPendiente;
      boton.append(nodo("span", "solo-lectores", `, ${ESTADOS[t.efectivo].texto}`));
      item.append(boton);
      tallas.append(item);
    }
    li.append(tallas);
    return li;
  }

  // ------------------------------------------------------------------ selección
  /* Etapa 18: la selección es un conjunto de UUID de tallas, de cualquier modelo y color. Cada talla se
     marca y desmarca por separado (sin teclas modificadoras); una talla 40 de un color es distinta de
     la 40 de otro. Cambiar la búsqueda o el filtro NO la quita: se dice cuántas quedan fuera de la vista. */
  function buscarTalla(tallaId) {
    for (const p of catalogo) {
      for (const v of p.variantes) {
        const t = v.tallas.find((x) => x.id === tallaId);
        if (t) return { producto: p, variante: v, talla: t };
      }
    }
    return null;
  }
  function buscarVariante(varianteId) {
    for (const p of catalogo) {
      const v = p.variantes.find((x) => x.id === varianteId);
      if (v) return { producto: p, variante: v };
    }
    return null;
  }

  // Grupos por modelo y color, en el orden del catálogo: [{ producto, variante, tallas }].
  function tallasSeleccionadas() {
    if (!seleccion.size) return null;
    const grupos = [];
    for (const p of catalogo) {
      for (const v of p.variantes) {
        const tallas = v.tallas.filter((t) => seleccion.has(t.id));
        if (tallas.length) grupos.push({ producto: p, variante: v, tallas });
      }
    }
    if (!grupos.length) return null;
    const total = grupos.reduce((n, g) => n + g.tallas.length, 0);
    const modelos = new Set(grupos.map((g) => g.producto.id)).size;
    return { grupos, total, modelos, colores: grupos.length };
  }
  // Tras recargar: solo se conservan las tallas que siguen existiendo.
  function podarSeleccion() {
    for (const id of [...seleccion]) if (!buscarTalla(id)) seleccion.delete(id);
  }
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

  /* Etapa 19 · Estado de una talla para elegirla por grupos. Si la tienda la muestra, es el estado
     efectivo que calcula Supabase (catalogo_publico, con la vigencia ya evaluada). Si no la muestra
     (modelo, color o talla ocultos), se interpreta lo guardado con la MISMA regla que
     fn_estado_publico: agotada nunca vence; por revisar; confirmada solo si la vigencia está en curso. */
  function estadoTalla(t) {
    if (t.efectivo !== "OCULTA") return t.efectivo;
    if (t.estado === "AGOTADA") return "AGOTADO";
    if (t.estado === "REVISAR" || !t.vigencia_desde || !t.vence_en) return "POR_REVISAR";
    const ahora = Date.now();
    return Date.parse(t.vigencia_desde) <= ahora && ahora < Date.parse(t.vence_en) ? "DISPONIBLE" : "POR_REVISAR";
  }

  // Lo que ayuda a decidir: estado en la tienda, estado guardado, vigencia y procedencia (plegable).
  function detalleTalla(t) {
    const item = nodo("li", "detalle-talla");
    const plegable = nodo("details", "detalle-talla-plegable");
    const resumen = nodo("summary", "detalle-talla-resumen");
    resumen.append(nodo("strong", "", `Talla ${t.talla}`), nodo("span", "", ESTADOS[t.efectivo].texto));
    const datos = [
      `En la tienda: ${ESTADOS[t.efectivo].texto}`,
      `Guardada como: ${(GUARDADOS[t.estado] || t.estado).toLowerCase()}`
    ];
    if (t.vigencia_desde) datos.push(`Vigencia: ${fecha(t.vigencia_desde)} → ${fecha(t.vence_en)} (${t.vigencia_horas} h)`);
    if (t.origen) datos.push(`Procedencia: ${ORIGENES[t.origen] || t.origen}`);
    if (t.publicado_en) datos.push(`Publicación original: ${fecha(t.publicado_en)}`);
    if (!t.activa) datos.push("Talla desactivada");
    const cuerpo = nodo("ul", "detalle-talla-datos");
    for (const d of datos) cuerpo.append(nodo("li", "", d));
    plegable.append(resumen, cuerpo);
    item.append(plegable);
    return item;
  }

  // «Ver selección»: el detalle por modelo, color y talla vive en la barra, no entre las tarjetas.
  function pintarDetalleSeleccion(elegidas) {
    const caja = $("#seleccion-detalle");
    if (!caja || caja.hidden) return;
    const grupos = nodo("ul", "seleccion-grupos");
    for (const { producto, variante, tallas } of elegidas.grupos) {
      const grupo = nodo("li", "seleccion-grupo");
      const cabecera = nodo("div", "seleccion-grupo-cabecera");
      const nombre = nodo("p", "seleccion-grupo-nombre");
      nombre.append(nodo("strong", "", `${producto.nombre} · ${variante.color || variante.codigo_variante}`), " ", nodo("span", "codigo", variante.codigo_variante));
      const ir = nodo("button", "boton boton-texto boton-compacto", "Ir al color");
      ir.type = "button";
      ir.dataset.accion = "ir-al-color";
      ir.dataset.varianteId = variante.id;
      ir.setAttribute("aria-label", `Ir a ${producto.nombre} · ${variante.color || variante.codigo_variante} en el catálogo`);
      cabecera.append(nombre, ir);
      const lista = nodo("ul", "detalle-seleccion");
      lista.setAttribute("aria-label", `Tallas seleccionadas de ${producto.nombre} · ${variante.color || variante.codigo_variante}`);
      for (const t of tallas) lista.append(detalleTalla(t));
      grupo.append(cabecera, lista);
      grupos.append(grupo);
    }
    const fuera = fueraDeLaVista();
    caja.replaceChildren(grupos);
    if (fuera) caja.prepend(nodo("p", "seleccion-detalle-nota", `${fuera === 1 ? "1 talla está" : `${fuera} tallas están`} fuera de la vista por la búsqueda o el filtro; sigue${fuera === 1 ? "" : "n"} seleccionada${fuera === 1 ? "" : "s"}.`));
  }

  // ------------------------------------------------- lugar de trabajo (etapa 19)
  /* El último modelo, color y talla con los que se trabajó. Al terminar una acción (o cancelarla) se
     vuelve ahí: se mide la posición en pantalla ANTES de abrir la acción y, tras releer y repintar,
     se desplaza lo justo para que la misma referencia quede en el mismo sitio. Todo por UUID. */
  let lugar = null; // { productoId, nombre, varianteId, tallaId, control: "talla" | "menu" }

  const enLista = (selector) => document.querySelector(`#lista-productos ${selector}`);
  const tarjetaEnLista = (id) => (id ? enLista(`li[data-producto-id="${CSS.escape(id)}"]`) : null);
  const filaEnLista = (id) => (id ? enLista(`.variante[data-variante-id="${CSS.escape(id)}"]`) : null);
  const tallaEnLista = (id) => (id ? enLista(`.talla[data-talla-id="${CSS.escape(id)}"]`) : null);

  function recordarTalla(boton) {
    const encontrado = buscarTalla(boton.dataset.tallaId);
    if (!encontrado) return;
    lugar = { productoId: encontrado.producto.id, nombre: encontrado.producto.nombre, varianteId: encontrado.variante.id, tallaId: encontrado.talla.id, control: "talla" };
  }

  // Elemento de referencia de un lugar: la talla; si ya no está, su color; si no, su modelo.
  function elementoDeLugar(l) {
    if (!l) return null;
    return tallaEnLista(l.tallaId) || filaEnLista(l.varianteId) || tarjetaEnLista(l.productoId);
  }

  // Qué hay en pantalla ahora: la referencia (el lugar, si se ve; si no, lo primero visible) y su altura.
  function capturarAncla() {
    const tarjetas = [...document.querySelectorAll("#lista-productos > li[data-producto-id]")];
    if (!tarjetas.length) return null;
    const alto = window.innerHeight;
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < alto; };
    let referencia = null;
    const propio = elementoDeLugar(lugar);
    if (propio && visible(propio)) referencia = { ...lugar, top: propio.getBoundingClientRect().top };
    if (!referencia) {
      const tarjeta = tarjetas.find(visible) || tarjetas.find((t) => t.getBoundingClientRect().top >= 0) || tarjetas[tarjetas.length - 1];
      const fila = [...tarjeta.querySelectorAll(".variante[data-variante-id]")].find(visible);
      const el = fila || tarjeta;
      referencia = { productoId: tarjeta.dataset.productoId, varianteId: fila?.dataset.varianteId || null, tallaId: null, top: el.getBoundingClientRect().top };
    }
    return { referencia, foco: lugar ? { ...lugar } : null, orden: tarjetas.map((t) => t.dataset.productoId) };
  }

  function desplazarA(el, top) {
    const delta = el.getBoundingClientRect().top - top;
    if (Math.abs(delta) >= 1) window.scrollTo(window.scrollX, window.scrollY + delta);
  }

  // El modelo más cercano que sigue en la lista: el siguiente y, si no hay, el anterior.
  function vecinoEnLista(orden, productoId) {
    const i = orden.indexOf(productoId);
    const candidatos = i < 0 ? orden : [...orden.slice(i + 1), ...orden.slice(0, i).reverse()];
    for (const id of candidatos) { const t = tarjetaEnLista(id); if (t) return t; }
    return document.querySelector("#lista-productos > li[data-producto-id]");
  }

  // Por qué un modelo ya no aparece (filtro, búsqueda o ya no existe).
  function motivoAusencia(productoId, nombre) {
    const p = catalogo.find((x) => x.id === productoId);
    if (!p) return `«${nombre}» ya no está en el catálogo`;
    const criterio = FILTROS.find((f) => f.id === filtro) || FILTROS[0];
    const consulta = $("#buscar").value.trim();
    if (!criterio.cumple(p)) return `«${p.nombre}» ya no aparece con el filtro «${criterio.texto}»`;
    if (consulta) return `«${p.nombre}» ya no coincide con la búsqueda «${consulta}»`;
    return `«${p.nombre}» ya no aparece en la lista`;
  }

  /* Devuelve la vista a la referencia y, si se pide, el foco al lugar de trabajo (sin desplazar).
     Si el modelo dejó de aparecer, queda el más cercano y se devuelve una explicación breve. */
  function restaurarAncla(ancla, { enfocar = false } = {}) {
    if (!ancla) return "";
    const { referencia, foco, orden } = ancla;
    let destino = elementoDeLugar(referencia);
    if (!destino) destino = vecinoEnLista(orden, referencia.productoId);
    if (destino) {
      desplazarA(destino, referencia.top);
      // Segunda pasada tras el siguiente fotograma (imágenes o fuentes que terminan de colocarse),
      // solo si la persona no se ha desplazado entretanto.
      const y = window.scrollY;
      requestAnimationFrame(() => { if (window.scrollY === y && destino.isConnected) desplazarA(destino, referencia.top); });
    }
    if (!enfocar) return "";
    let nota = "";
    let objetivo = null;
    if (foco) {
      const tarjeta = tarjetaEnLista(foco.productoId);
      if (tarjeta) {
        if (foco.control === "menu") objetivo = tarjeta.querySelector("[data-menu-tallas]");
        // Etapa 22: «Publicar»/«Ocultar»: el foco vuelve al mismo botón; mientras la acción sigue en curso está
        // deshabilitado y ejecutarEstado lo enfoca al terminar (aquí queda el nombre del modelo).
        if (foco.control === "estado") objetivo = tarjeta.querySelector('[data-accion="estado-producto"]:not(:disabled)');
        objetivo = objetivo || tallaEnLista(foco.tallaId) || filaEnLista(foco.varianteId)?.querySelector(".talla[data-talla-id]") || tarjeta.querySelector(".producto-nombre");
      } else {
        const vecino = vecinoEnLista(orden, foco.productoId);
        nota = `${motivoAusencia(foco.productoId, foco.nombre)}; ${vecino ? `te dejamos junto a «${vecino.querySelector(".producto-nombre")?.textContent || "el modelo más cercano"}»` : "no queda ningún modelo a la vista"}.`;
        objetivo = vecino?.querySelector(".producto-nombre") || null;
      }
    }
    if (!objetivo && destino) objetivo = destino.closest("li[data-producto-id]")?.querySelector(".producto-nombre") || null;
    if (!objetivo && !document.querySelector("#lista-productos > li")) objetivo = $("#tablero-aviso button");
    if (objetivo && !objetivo.disabled) objetivo.focus({ preventScroll: true });
    return nota;
  }

  // Tras una acción (aplicada, parcial, con error o con cambio concurrente): releer, repintar y volver
  // al lugar de trabajo. Si el modelo ya no aparece (p. ej. por el filtro), se explica en el resultado.
  async function volverAlLugar(accion) {
    // El aviso de esta acción (si lo hay). Una recarga tardía no resucita un aviso ya retirado ni toca otro.
    const caja = $("#resultado-accion");
    const avisoDeLaAccion = caja && !caja.hidden ? caja.dataset.avisoId : "";
    const pintado = await cargarCatalogo({ conservarPosicion: true, ancla: accion.ancla });
    if (!pintado) return;
    const nota = restaurarAncla(accion.ancla, { enfocar: true });
    if (!nota) return;
    if (avisoDeLaAccion && caja.dataset.avisoId === avisoDeLaAccion && !caja.hidden) caja.append(nodo("p", "resultado-nota", nota));
    else $("#tablero-estado").textContent = nota;
  }

  // Cancelar el diálogo: la página no se mueve y el foco vuelve al botón que abrió la acción (o, en
  // celular, a «Cambiar estado», porque las seis acciones se pliegan al elegir una).
  function alCancelarAccion(a) {
    restaurarAncla(a.ancla);
    const visible = (b) => b instanceof HTMLButtonElement && b.isConnected && !b.disabled && b.getClientRects().length > 0;
    const objetivo = [a.disparador, a.nivel === "modelo" ? $("#boton-acciones-modelos") : $("#boton-cambiar-estado")].find(visible);
    if (objetivo) objetivo.focus({ preventScroll: true });
    else restaurarAncla(a.ancla, { enfocar: true });
  }

  function alternarTalla(boton) {
    if (ocupado || verificacionPendiente) return;
    const { tallaId } = boton.dataset;
    if (seleccion.has(tallaId)) seleccion.delete(tallaId); else seleccion.add(tallaId);
    recordarTalla(boton);
    refrescarSeleccionVisible();
  }

  // ------------------------------------------- menú «Seleccionar tallas» (etapa 19)
  /* Por modelo: cada opción DEFINE la selección dentro de ese modelo (quita las suyas y pone las que
     cumplen) y conserva las de los demás. Activa/desactivada = indicador «activa»; agotada y por
     revisar = estadoTalla (el mismo estado que muestra el panel, con la vigencia vencida incluida). */
  const OPCIONES_TALLAS = [
    { id: "todas", texto: "Todas las tallas", cumple: () => true, hecho: (n) => (n === 1 ? "su única talla" : `sus ${n} tallas`) },
    { id: "activas", texto: "Tallas activas", cumple: (t) => t.activa, hecho: (n) => plural(n, "talla activa", "tallas activas") },
    { id: "desactivadas", texto: "Tallas desactivadas", cumple: (t) => !t.activa, hecho: (n) => plural(n, "talla desactivada", "tallas desactivadas") },
    { id: "agotadas", texto: "Tallas agotadas", cumple: (t) => estadoTalla(t) === "AGOTADO", hecho: (n) => plural(n, "talla agotada", "tallas agotadas") },
    { id: "revisar", texto: "Tallas por revisar", cumple: (t) => estadoTalla(t) === "POR_REVISAR", hecho: (n) => plural(n, "talla por revisar", "tallas por revisar") }
  ];
  let menuTallas = null; // { productoId, boton, panel }

  function cerrarMenuTallas({ enfocar = false } = {}) {
    if (!menuTallas) return;
    const { boton, panel } = menuTallas;
    menuTallas = null;
    panel.remove();
    boton.setAttribute("aria-expanded", "false");
    boton.removeAttribute("aria-controls");
    if (enfocar && boton.isConnected && !boton.disabled) boton.focus({ preventScroll: true });
  }

  function abrirMenuTallas(boton, primero = "primera") {
    if (ocupado || verificacionPendiente) return;
    cerrarMenuTallas();
    const p = catalogo.find((x) => x.id === boton.dataset.menuTallas);
    if (!p) return;
    const todas = p.variantes.flatMap((v) => v.tallas);
    const panel = nodo("div", "menu-tallas-panel");
    panel.id = `menu-tallas-${p.id}`;
    const titulo = nodo("p", "menu-tallas-titulo");
    titulo.id = `menu-tallas-titulo-${p.id}`;
    titulo.append("Seleccionar tallas de ", nodo("strong", "", p.nombre), " ", nodo("span", "codigo", p.codigo_interno));
    const lista = nodo("ul", "menu-tallas-lista");
    lista.setAttribute("role", "menu");
    lista.setAttribute("aria-labelledby", titulo.id);
    for (const o of OPCIONES_TALLAS) {
      const cuantas = todas.filter(o.cumple).length;
      const item = nodo("li");
      item.setAttribute("role", "none");
      const opcion = nodo("button", "menu-tallas-opcion");
      opcion.type = "button";
      opcion.tabIndex = -1;
      opcion.setAttribute("role", "menuitem");
      opcion.dataset.opcionTallas = o.id;
      opcion.setAttribute("aria-label", `Seleccionar ${o.texto.toLowerCase()} (${cuantas || "ninguna"})`);
      opcion.append(nodo("span", "menu-tallas-texto", o.texto), nodo("span", "menu-tallas-cuantas", cuantas ? String(cuantas) : "Ninguna"));
      if (!cuantas) opcion.setAttribute("aria-disabled", "true");
      item.append(opcion);
      lista.append(item);
    }
    const nota = nodo("p", "menu-tallas-nota");
    nota.setAttribute("role", "status");
    panel.append(titulo, lista, nota);
    boton.after(panel);
    boton.setAttribute("aria-expanded", "true");
    boton.setAttribute("aria-controls", panel.id);
    menuTallas = { productoId: p.id, boton, panel };
    const opciones = [...lista.querySelectorAll("[role='menuitem']")];
    (primero === "ultima" ? opciones[opciones.length - 1] : opciones[0]).focus({ preventScroll: true });
    panel.scrollIntoView({ block: "nearest" });
  }

  function elegirOpcionTallas(opcion) {
    if (!menuTallas || ocupado || verificacionPendiente) return;
    const o = OPCIONES_TALLAS.find((x) => x.id === opcion.dataset.opcionTallas);
    const p = catalogo.find((x) => x.id === menuTallas.productoId);
    if (!o || !p) return;
    if (opcion.getAttribute("aria-disabled") === "true") {
      menuTallas.panel.querySelector(".menu-tallas-nota").textContent = `${p.nombre} no tiene ${o.texto.toLowerCase()}: no hay nada que seleccionar.`;
      return;
    }
    const todas = p.variantes.flatMap((v) => v.tallas);
    const otras = [...seleccion].filter((id) => !todas.some((t) => t.id === id)).length;
    for (const t of todas) seleccion.delete(t.id);
    const elegidas = todas.filter(o.cumple);
    for (const t of elegidas) seleccion.add(t.id);
    lugar = { productoId: p.id, nombre: p.nombre, varianteId: elegidas[0]?.variante_id || null, tallaId: elegidas[0]?.id || null, control: "menu" };
    cerrarMenuTallas({ enfocar: true });
    refrescarSeleccionVisible();
    const resto = todas.length - elegidas.length;
    $("#tablero-estado").textContent = `${p.nombre}: ${elegidas.length === 1 ? "seleccionada" : "seleccionadas"} ${o.hecho(elegidas.length)}` +
      `${resto ? ` (${resto === 1 ? "la otra talla del modelo queda" : `las otras ${resto} del modelo quedan`} sin seleccionar)` : ""}.` +
      (otras ? ` ${otras === 1 ? "Se conserva 1 talla" : `Se conservan ${otras} tallas`} de otros modelos.` : "");
  }

  function teclaMenuTallas(e) {
    if (!menuTallas) return;
    const opciones = [...menuTallas.panel.querySelectorAll("[role='menuitem']")];
    const i = opciones.indexOf(document.activeElement);
    let destino = null;
    if (e.key === "ArrowDown") destino = opciones[(i + 1) % opciones.length];
    else if (e.key === "ArrowUp") destino = opciones[(i - 1 + opciones.length) % opciones.length];
    else if (e.key === "Home") destino = opciones[0];
    else if (e.key === "End") destino = opciones[opciones.length - 1];
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrarMenuTallas({ enfocar: true }); return; }
    else if (e.key === "Tab") { cerrarMenuTallas(); return; }
    if (destino) { e.preventDefault(); destino.focus({ preventScroll: true }); destino.scrollIntoView({ block: "nearest" }); }
  }

  function seleccionarVisibles() {
    if (ocupado || verificacionPendiente) return;
    const antes = seleccion.size;
    document.querySelectorAll("#lista-productos .talla[data-talla-id]").forEach((b) => seleccion.add(b.dataset.tallaId));
    refrescarSeleccionVisible();
    const nuevas = seleccion.size - antes;
    $("#tablero-estado").textContent = nuevas
      ? `Se ${nuevas === 1 ? "añadió 1 talla visible" : `añadieron ${nuevas} tallas visibles`} a la selección.`
      : "Todas las tallas visibles ya estaban seleccionadas.";
  }

  // Actualiza la selección sin repintar la lista: el foco se queda en la talla pulsada. Etapa 19:
  // tampoco cambia la altura de nada en el catálogo (el detalle está en «Ver selección»).
  function refrescarSeleccionVisible() {
    document.querySelectorAll("#lista-productos .talla[data-talla-id]").forEach((b) => {
      b.setAttribute("aria-pressed", String(seleccion.has(b.dataset.tallaId)));
    });
    actualizarBarraAcciones();
  }

  // ------------------------------------------------- barra de acciones (etapa 19)
  /* Compacta: total, «Ver selección», «Cambiar estado» y «Quitar selección». Los dos plegables viven
     DENTRO de la barra (no son ventanas encima de otras) y solo uno está abierto a la vez. En
     escritorio las seis acciones se ven siempre; en celular, al pulsar «Cambiar estado». */
  let panelBarra = ""; // "" | "seleccion" | "acciones"

  function abrirPanelBarra(nombre) {
    panelBarra = panelBarra === nombre ? "" : nombre;
    pintarPanelesBarra();
    if (panelBarra === "acciones") $("#barra-acciones-botones button:not(:disabled)")?.focus({ preventScroll: true });
  }
  function cerrarPanelBarra({ enfocar = false } = {}) {
    const antes = panelBarra;
    panelBarra = "";
    pintarPanelesBarra();
    if (!enfocar || !antes) return;
    // El foco vuelve a un control VISIBLE (en escritorio «Cambiar estado» no se muestra).
    const visible = (b) => b && b.getClientRects().length > 0 && !b.disabled;
    const objetivo = [antes === "seleccion" ? "#boton-ver-seleccion" : "#boton-cambiar-estado", "#boton-ver-seleccion", "#barra-acciones [data-accion=\"deseleccionar\"]"].map((s) => $(s)).find(visible);
    objetivo?.focus({ preventScroll: true });
  }
  function pintarPanelesBarra() {
    const barra = $("#barra-acciones");
    if (!barra) return;
    barra.dataset.panel = panelBarra;
    $("#boton-ver-seleccion")?.setAttribute("aria-expanded", String(panelBarra === "seleccion"));
    $("#boton-cambiar-estado")?.setAttribute("aria-expanded", String(panelBarra === "acciones"));
    const detalle = $("#seleccion-detalle");
    if (detalle) {
      detalle.hidden = panelBarra !== "seleccion";
      if (detalle.hidden) detalle.replaceChildren();
      else { const elegidas = tallasSeleccionadas(); if (elegidas) pintarDetalleSeleccion(elegidas); }
    }
  }

  // «Ir al color» desde «Ver selección»: cierra el plegable y lleva a ese color (si está a la vista).
  function irAlColor(varianteId) {
    cerrarPanelBarra();
    const fila = filaEnLista(varianteId);
    if (!fila) {
      $("#tablero-estado").textContent = "Ese color está fuera de la vista por la búsqueda o el filtro; sus tallas siguen seleccionadas.";
      $("#boton-ver-seleccion")?.focus({ preventScroll: true });
      return;
    }
    fila.scrollIntoView({ block: "center" });
    const talla = [...fila.querySelectorAll(".talla[data-talla-id]")].find((b) => seleccion.has(b.dataset.tallaId)) || fila.querySelector(".talla[data-talla-id]");
    if (talla) { recordarTalla(talla); talla.focus({ preventScroll: true }); }
  }

  // Alto real de lo que está fijo abajo (resultado + barra): el catálogo deja ese sitio libre y el
  // foco con teclado nunca queda tapado (scroll-padding). Se mide, no se adivina.
  function vigilarDock() {
    const dock = $("#dock-inferior");
    if (!dock) return;
    const aplicar = () => document.documentElement.style.setProperty("--alto-dock", `${Math.ceil(dock.getBoundingClientRect().height)}px`);
    if ("ResizeObserver" in window) new ResizeObserver(aplicar).observe(dock);
    window.addEventListener("resize", aplicar);
    aplicar();
  }

  function quitarSeleccion() {
    seleccion = new Set();
    refrescarSeleccionVisible();
  }

  // Tallas seleccionadas que la búsqueda o el filtro dejan fuera de la lista.
  function fueraDeLaVista() {
    const visibles = new Set([...document.querySelectorAll("#lista-productos .talla[data-talla-id]")].map((b) => b.dataset.tallaId));
    return [...seleccion].filter((id) => !visibles.has(id)).length;
  }

  function actualizarBarraAcciones() {
    const barra = $("#barra-acciones");
    if (!barra) return;
    const herramientas = $("#seleccion-herramientas");
    if (herramientas) {
      herramientas.hidden = !document.querySelector("#lista-productos .talla[data-talla-id]");
      herramientas.querySelectorAll("button").forEach((b) => { b.disabled = ocupado || verificacionPendiente; });
    }
    // Etapa 26: «Acciones de modelos (N)», junto a «Seleccionar tallas visibles». N = modelos distintos, deducidos
    // de la selección de tallas (cada modelo cuenta una sola vez, tenga una o varias tallas o colores elegidos).
    const botonModelos = $("#boton-acciones-modelos");
    if (botonModelos) {
      const modelosElegidos = modelosSeleccionados();
      botonModelos.hidden = !modelosElegidos;
      botonModelos.textContent = modelosElegidos ? `Acciones de modelos (${modelosElegidos.length})` : "Acciones de modelos";
      if (!modelosElegidos) cerrarMenuModelos();
    }
    const elegidas = tallasSeleccionadas();
    const dock = $("#dock-inferior");
    if (!elegidas) {
      barra.hidden = true;
      if (panelBarra) { panelBarra = ""; pintarPanelesBarra(); }
      document.body.classList.remove("con-seleccion");
      dock?.classList.remove("con-barra");
      return;
    }
    const { total, modelos, colores } = elegidas;
    const fuera = fueraDeLaVista();
    // Total destacado; modelos, colores y lo que queda fuera de la vista, en una segunda línea en celular.
    const resumen = $("#seleccion-resumen");
    const detalle = nodo("span", "barra-acciones-detalle");
    detalle.append(nodo("span", "barra-acciones-sep", " · "), `${plural(modelos, "modelo", "modelos")} · ${plural(colores, "color", "colores")}${fuera ? ` · ${fuera} fuera de la vista` : ""}`);
    resumen.replaceChildren(nodo("strong", "barra-acciones-total", plural(total, "talla seleccionada", "tallas seleccionadas")), detalle);
    // Etapa 24: la cabecera mínima de las acciones abiertas (celular).
    const resumenAcciones = $("#acciones-resumen");
    if (resumenAcciones) resumenAcciones.textContent = plural(total, "talla seleccionada", "tallas seleccionadas");
    barra.querySelectorAll("button").forEach((b) => { b.disabled = ocupado || verificacionPendiente; });
    barra.hidden = false;
    document.body.classList.add("con-seleccion");
    dock?.classList.add("con-barra");
    if (panelBarra === "seleccion") pintarDetalleSeleccion(elegidas);
  }

  function marcarOcupado(si) {
    ocupado = si;
    if (si) { cerrarMenuTallas(); cerrarMenuModelos(); }
    document.querySelectorAll("#lista-productos .talla[data-talla-id], #lista-productos .producto-editar, #lista-productos .producto-estado-boton, #lista-productos .producto-aviso button, #lista-productos [data-menu-tallas], #boton-nuevo, #filtros button, #barra-acciones button, #seleccion-herramientas button, #boton-actualizar, #boton-historial, #boton-exportar, [data-accion='salir'], #historial button")
      // Un modelo con una operación de estado sin confirmar mantiene deshabilitado su botón principal: primero se comprueba.
      .forEach((b) => { b.disabled = si || (verificacionPendiente && b.matches(".talla, [data-menu-tallas], #barra-acciones button, #seleccion-herramientas button")) || (!si && b.matches(".producto-estado-boton") && operacionesEstado.has(b.dataset.productoId)); });
    $("#barra-acciones")?.setAttribute("aria-busy", String(si));
    document.querySelectorAll("#dialogo-accion button").forEach((b) => { b.disabled = si; });
  }

  // ------------------------------------------------------------------- publicar y ocultar un modelo (etapa 22)
  /* «Publicar»/«Ocultar» en la tarjeta de cada modelo. Escribe SOLO con fn_admin_estado_producto (la misma vía
     que el editor, con sus validaciones, el control de versión, el permiso y el identificador de operación):
     no hay otra escritura ni se completa nada para poder publicar. El botón sale del estado de publicación del
     producto (p.activo), no del de sus tallas; un modelo retirado no lleva botón.
     - Un clic ejecuta la acción, sin editor ni confirmaciones. Mientras se procesa (todo el tablero queda
       ocupado) el botón dice «Publicando…» u «Ocultando…»; un segundo clic no hace nada.
     - El resultado solo se anuncia cuando el servidor lo confirma. Si se pierde la respuesta, se lee el producto y se
       compara su ultima_operacion con la de ESTA operación (que el estado coincida con el deseado no basta); sin
       confirmar, queda «Comprobar otra vez» y «Reintentar» (la misma operación: si ya se aplicó, no se repite).
     - El resultado se muestra junto al modelo (y en una región accesible), sin avisos fijos arriba ni saltos:
       se conserva la posición, la búsqueda, el filtro y la selección de tallas. Si el modelo deja de verse por el
       filtro, se explica en el modelo más cercano. */
  const TEXTOS_ESTADO = {
    publicar: { boton: "Publicar", ocupado: "Publicando…", hecho: "Publicado: ya se ve en la tienda.", sigue: "El modelo sigue oculto." },
    ocultar: { boton: "Ocultar", ocupado: "Ocultando…", hecho: "Oculto: ya no se ve en la tienda.", sigue: "El modelo sigue publicado." },
    // Las acciones en lote también usan estos textos al comprobar o reintentar una respuesta perdida.
    retirar: { boton: "Retirar del catálogo", ocupado: "Retirando…", hecho: "Retirado del catálogo. Se conserva todo y puedes restaurarlo.", sigue: "El modelo sigue en el catálogo." },
    // Etapa 26: restaurar una tarjeta retirada (individual). Vuelve al inventario oculto; publicarla es un paso aparte.
    restaurar: { boton: "Restaurar", ocupado: "Restaurando…", hecho: "Restaurado: vuelve al inventario oculto. Puedes publicarlo con «Publicar».", sigue: "El modelo sigue retirado." }
  };
  const NO_CAMBIA = "Sus tallas, su disponibilidad y sus fechas no cambiaron.";
  const avisosProducto = new Map();    // productoId → { texto, tipo: "ok" | "aviso", acciones: [{ texto, accion }] }
  const operacionesEstado = new Map(); // productoId → { accion, operacion, version }: enviada y sin confirmar
  const accionDeEstado = (p) => (p.retirado_en ? "restaurar" : p.activo ? "ocultar" : "publicar");

  function botonEstadoProducto(p) {
    // Etapa 26: una tarjeta retirada solo ofrece «Restaurar» (vuelve oculta; publicarla es la acción de después).
    if (p.retirado_en) {
      const b = nodo("button", "boton boton-secundario boton-compacto producto-estado-boton", TEXTOS_ESTADO.restaurar.boton);
      b.type = "button";
      b.dataset.accion = "estado-producto";
      b.dataset.estadoAccion = "restaurar";
      b.dataset.productoId = p.id;
      b.setAttribute("aria-label", `Restaurar ${p.nombre} (${p.codigo_interno}): vuelve al inventario oculto`);
      b.disabled = ocupado || operacionesEstado.has(p.id);
      return b;
    }
    // Etapa 24: una vencida no se republica con un clic: se abre su ficha, donde se elige un plazo nuevo o «Sin vencimiento».
    if (presentarPlazo(p)?.clave === "vencida") {
      const b = nodo("button", "boton boton-secundario boton-compacto producto-estado-boton", "Volver a publicar…");
      b.type = "button";
      b.dataset.accion = "editar-producto";
      b.dataset.productoId = p.id;
      b.dataset.enfocar = "plazo";
      b.setAttribute("aria-label", `Volver a publicar ${p.nombre} (${p.codigo_interno}): elegir un plazo nuevo`);
      b.disabled = ocupado;
      return b;
    }
    const accion = accionDeEstado(p);
    const b = nodo("button", "boton boton-secundario boton-compacto producto-estado-boton", TEXTOS_ESTADO[accion].boton);
    b.type = "button";
    b.dataset.accion = "estado-producto";
    b.dataset.estadoAccion = accion;
    b.dataset.productoId = p.id;
    b.setAttribute("aria-label", `${TEXTOS_ESTADO[accion].boton} ${p.nombre} (${p.codigo_interno})`);
    b.disabled = ocupado || operacionesEstado.has(p.id);
    return b;
  }

  function avisoDeProducto(productoId) {
    const a = avisosProducto.get(productoId);
    if (!a) return null;
    const caja = nodo("div", `producto-aviso es-${a.tipo}`);
    caja.dataset.avisoProducto = productoId;
    caja.append(nodo("p", "producto-aviso-texto", a.texto));
    const fila = nodo("div", "producto-aviso-acciones");
    for (const x of a.acciones || []) {
      const b = nodo("button", "boton boton-secundario boton-mini", x.texto);
      b.type = "button";
      b.dataset.accion = x.accion;
      b.dataset.productoId = productoId;
      b.disabled = ocupado;
      fila.append(b);
    }
    const cerrar = nodo("button", "boton boton-texto boton-mini", "Cerrar aviso");
    cerrar.type = "button";
    cerrar.dataset.accion = "cerrar-aviso-producto";
    cerrar.dataset.productoId = productoId;
    fila.append(cerrar);
    caja.append(fila);
    // Etapa 24: identidad del aviso (su temporizador solo puede cerrar ESTE aviso).
    if (a.id) caja.dataset.avisoId = a.id;
    return caja;
  }

  // Coloca (o quita) el aviso de un modelo en su tarjeta ya pintada, sin repintar la lista.
  function pintarAvisoEn(productoId) {
    const tarjeta = tarjetaEnLista(productoId);
    const articulo = tarjeta?.querySelector(".producto-articulo");
    if (!articulo) return;
    articulo.querySelector(".producto-aviso")?.remove();
    const nuevo = avisoDeProducto(productoId);
    if (nuevo) articulo.querySelector(".variantes")?.before(nuevo);
  }

  // Región accesible (siempre presente, fuera de la lista que se repinta): anuncia el resultado sin mover el foco.
  function anunciarProducto(texto) {
    const region = $("#anuncio-producto");
    if (!region) return;
    region.textContent = "";
    requestAnimationFrame(() => { region.textContent = texto; });
  }

  function ponerBotonEstado(productoId, { ocupadoTexto = null } = {}) {
    const p = catalogo.find((x) => x.id === productoId);
    const b = tarjetaEnLista(productoId)?.querySelector('[data-accion="estado-producto"]');
    if (!p || !b) return;
    const accion = ocupadoTexto || accionDeEstado(p);
    const t = TEXTOS_ESTADO[accion];
    b.textContent = ocupadoTexto ? t.ocupado : t.boton;
    b.dataset.estadoAccion = accion;
    b.setAttribute("aria-label", ocupadoTexto ? `${t.ocupado.replace("…", "")} ${p.nombre}` : `${t.boton} ${p.nombre} (${p.codigo_interno})`);
    if (ocupadoTexto) b.setAttribute("aria-busy", "true"); else b.removeAttribute("aria-busy");
  }

  const tipoErrorEstado = (r) => {
    const e = r.error || {};
    const estado = Number(r.status ?? e.status) || 0;
    const codigo = String(e.code || "");
    if (estado === 0 && !codigo) return "red";
    if (estado === 401 || /^PGRST30[0-3]$/.test(codigo)) return "sin-sesion";
    if (codigo === "42501" || estado === 403) return "sin-permiso";
    if (codigo === "PT409" || estado === 409) return "conflicto";
    if (codigo === "PT404") return "no-existe";
    if (codigo === "PT422" || ["23514", "22P02", "23505", "22003"].includes(codigo) || estado === 400 || estado === 422) return "datos";
    if (estado >= 500) return "red";
    return "otro";
  };

  /* Cierra una operación con su aviso. «recargar»: se vuelve a leer el catálogo conservando la posición (el
     estado cambió o puede haber cambiado); si no, solo se pone el aviso en la tarjeta (la página no se mueve). */
  async function terminarEstado(productoId, aviso, { recargar = false, ancla = null, anuncio = null } = {}) {
    // Etapa 24: cada aviso con su identidad; los informativos (éxito, sin acciones pendientes) se retiran solos
    // cuando la acción terminó (también la recarga del catálogo).
    aviso.id = nuevoIdAviso();
    const temporal = aviso.tipo === "ok" && !(aviso.acciones || []).length;
    const anterior = avisosProducto.get(productoId);
    if (anterior?.id) cancelarCierreAviso(anterior.id);
    avisosProducto.set(productoId, aviso);
    anunciarProducto(anuncio || aviso.texto);
    if (!recargar) {
      ponerBotonEstado(productoId);
      pintarAvisoEn(productoId);
      if (temporal) programarCierreAviso(aviso.id, () => retirarAvisoProducto(productoId, aviso.id));
      return;
    }
    const pintado = await cargarCatalogo({ conservarPosicion: true, ancla });
    if (!pintado) return;
    const nota = restaurarAncla(ancla, { enfocar: true });
    if (tarjetaEnLista(productoId)) {
      if (temporal && avisosProducto.get(productoId)?.id === aviso.id) programarCierreAviso(aviso.id, () => retirarAvisoProducto(productoId, aviso.id));
      return;
    }
    // Si mientras se releía el catálogo ese aviso se cerró o se sustituyó, no se traslada (no reaparece).
    if (avisosProducto.get(productoId)?.id !== aviso.id) return;
    // El modelo ya no aparece (filtro o búsqueda): se explica en el más cercano, que es donde queda el foco.
    avisosProducto.delete(productoId);
    const texto = `${aviso.texto}${nota ? ` ${nota}` : ""}`;
    const vecino = vecinoEnLista(ancla.orden, productoId);
    const vecinoId = vecino?.dataset.productoId;
    if (vecinoId) {
      const delVecino = { ...aviso, texto, acciones: [], id: nuevoIdAviso() };
      const previo = avisosProducto.get(vecinoId);
      if (previo?.id) cancelarCierreAviso(previo.id);
      avisosProducto.set(vecinoId, delVecino);
      pintarAvisoEn(vecinoId);
      if (temporal) programarCierreAviso(delVecino.id, () => retirarAvisoProducto(vecinoId, delVecino.id));
    } else {
      $("#tablero-estado").textContent = texto;
    }
    anunciarProducto(texto);
  }
  // Retira el aviso de un modelo solo si sigue siendo ESE aviso (un temporizador antiguo no cierra uno nuevo).
  function retirarAvisoProducto(productoId, id) {
    if (avisosProducto.get(productoId)?.id !== id) return;
    avisosProducto.delete(productoId);
    pintarAvisoEn(productoId);
  }

  async function ejecutarEstado(productoId, modo = "nuevo") {
    if (ocupado || verificacionPendiente) return;
    const p = catalogo.find((x) => x.id === productoId);
    if (!p) return;
    let op = operacionesEstado.get(productoId);
    if (modo === "nuevo") {
      if (op) return; // hay una operación sin confirmar: primero se comprueba
      // Etapa 26: un producto retirado sí tiene acción desde aquí (Restaurar); accionDeEstado la calcula.
      if (!Number.isInteger(p.version)) {
        avisosProducto.set(productoId, { tipo: "aviso", texto: "No se pudo leer la versión de esta zapatilla. No se cambió nada: actualiza el tablero e inténtalo de nuevo.", acciones: [] });
        pintarAvisoEn(productoId);
        return;
      }
      op = { accion: accionDeEstado(p), operacion: crypto.randomUUID(), version: p.version };
      operacionesEstado.set(productoId, op);
    } else if (!op) {
      return;
    }
    const t = TEXTOS_ESTADO[op.accion];
    const mia = generacion;
    // Un solo envío a la vez: el tablero queda ocupado ANTES de cualquier espera (un segundo clic no hace nada).
    marcarOcupado(true);
    lugar = { productoId, nombre: p.nombre, varianteId: null, tallaId: null, control: "estado" };
    const ancla = capturarAncla();
    avisosProducto.delete(productoId);
    tarjetaEnLista(productoId)?.querySelector(".producto-aviso")?.remove();
    if (modo !== "comprobar") ponerBotonEstado(productoId, { ocupadoTexto: op.accion });
    anunciarProducto(modo === "comprobar" ? `Comprobando el resultado en ${p.nombre}…` : `${t.ocupado.replace("…", "")} ${p.nombre}…`);
    let hecho = false;
    try {
      if (modo === "comprobar") { await comprobarEstado(productoId, op, ancla, mia); return; }
      const acceso = await comprobarAcceso();
      if (mia !== generacion) return;
      if (acceso.estado !== "admin") {
        operacionesEstado.delete(productoId);
        if (acceso.estado === "red") {
          await terminarEstado(productoId, { tipo: "aviso", texto: "No pudimos comprobar tu sesión. No se cambió nada: revisa tu conexión e inténtalo de nuevo.", acciones: [] });
          return;
        }
        marcarOcupado(false);
        hecho = true;
        await aplicarAcceso(acceso);
        return;
      }
      let r;
      try { r = await cliente.rpc("fn_admin_estado_producto", { p_id: productoId, p_accion: op.accion, p_version: op.version, p_operacion: op.operacion }); } catch { r = { error: { status: 0 } }; }
      if (mia !== generacion) return;
      if (!r.error) { await confirmarEstado(productoId, op, r.data, ancla, false); return; }
      const tipo = tipoErrorEstado(r);
      if (tipo === "red") { await comprobarEstado(productoId, op, ancla, mia, true); return; }
      operacionesEstado.delete(productoId);
      if (tipo === "conflicto") {
        await terminarEstado(productoId, { tipo: "aviso", texto: `Otra edición de esta zapatilla se guardó antes que tu cambio. No se cambió nada: cargamos su estado actual. Si todavía quieres ${op.accion}la, vuelve a pulsar el botón.`, acciones: [] }, { recargar: true, ancla });
        return;
      }
      if (tipo === "no-existe") {
        await terminarEstado(productoId, { tipo: "aviso", texto: `«${p.nombre}» ya no existe en el catálogo. Cargamos la lista actual.`, acciones: [] }, { recargar: true, ancla });
        return;
      }
      if (tipo === "sin-sesion" || tipo === "sin-permiso") {
        marcarOcupado(false);
        hecho = true;
        await aplicarAcceso(await comprobarAcceso());
        return;
      }
      if (tipo === "datos") {
        // Lo que impide publicar (o la razón del rechazo): se muestra en la tarjeta y el estado no cambia.
        await terminarEstado(productoId, { tipo: "aviso", texto: `${r.error.message || "No se pudo completar la acción."}${op.accion === "publicar" ? ` ${t.sigue} No se completó ni se activó nada.` : ` ${t.sigue}`}`, acciones: [] });
        return;
      }
      await terminarEstado(productoId, { tipo: "aviso", texto: `El servidor no pudo completar la acción. No se cambió nada. ${t.sigue}`, acciones: [] });
    } finally {
      if (!hecho) marcarOcupado(false);
      // El foco vuelve al botón de ese modelo (si el modelo sigue en la lista) sin mover la página.
      const tarjeta = tarjetaEnLista(productoId);
      const boton = tarjeta?.querySelector('[data-accion="estado-producto"]:not(:disabled)');
      const a = document.activeElement;
      if (boton && a !== boton && (!a || a === document.body || a.disabled || a === tarjeta.querySelector(".producto-nombre"))) boton.focus({ preventScroll: true });
    }
  }

  // Respuesta válida del servidor: solo ella confirma. «ya_aplicada» = el servidor reconoce ESTA operación.
  async function confirmarEstado(productoId, op, respuesta, ancla, comprobado) {
    const t = TEXTOS_ESTADO[op.accion];
    operacionesEstado.delete(productoId);
    const p = catalogo.find((x) => x.id === productoId);
    if (p) { p.activo = Boolean(respuesta.activo); p.version = respuesta.version; p.ultima_operacion = op.operacion; p.retirado_en = respuesta.retirado ? (p.retirado_en || true) : null; }
    const prefijo = comprobado ? "Comprobado con el identificador de esta operación. " : respuesta.estado === "ya_aplicada" ? "Esa acción ya se había aplicado; no se repitió. " : "";
    // Etapa 24: con plazo, hasta cuándo se verá (la fecha la fijó el servidor al confirmar).
    const hasta = op.accion === "publicar" && plazoActivo() ? window.GamaTallaPlazo.instante(respuesta.publicado_hasta) : null;
    const plazoTexto = hasta !== null ? ` Se verá hasta el ${window.GamaTallaPlazo.formatoFecha(hasta)}.` : "";
    await terminarEstado(productoId, { tipo: "ok", texto: `${prefijo}${t.hecho}${plazoTexto} ${NO_CAMBIA}`, acciones: [] }, { recargar: true, ancla, anuncio: `${p?.nombre || "El modelo"}: ${prefijo}${t.hecho}` });
  }

  /* Respuesta perdida o resultado dudoso: se lee el producto (solo lectura) y se compara su ultima_operacion con la
     de esta operación. Que el estado actual coincida con el deseado NO es una confirmación. */
  async function comprobarEstado(productoId, op, ancla, mia, tras = false) {
    const p = catalogo.find((x) => x.id === productoId);
    const t = TEXTOS_ESTADO[op.accion];
    let r;
    try { r = await cliente.from("productos").select("id,version,ultima_operacion,activo,retirado_en").eq("id", productoId).maybeSingle(); } catch { r = { error: { status: 0 } }; }
    if (mia !== generacion) return;
    const acciones = [{ texto: "Comprobar otra vez", accion: "estado-comprobar" }, { texto: "Reintentar", accion: "estado-reintentar" }];
    const nota = " «Reintentar» usa la misma operación: si ya se aplicó, no se repite.";
    const entrada = tras ? "Se perdió la respuesta del servidor. " : "";
    if (r.error) {
      const tipo = tipoErrorEstado(r);
      if (tipo === "sin-sesion" || tipo === "sin-permiso") { operacionesEstado.delete(productoId); marcarOcupado(false); await aplicarAcceso(await comprobarAcceso()); return; }
      await terminarEstado(productoId, { tipo: "aviso", texto: `${entrada}Resultado no confirmado: tampoco pudimos leer el estado actual (revisa tu conexión). ${t.sigue.replace("sigue", "podría seguir")} hasta comprobarlo.${nota}`, acciones });
      return;
    }
    const actual = r.data;
    if (actual && actual.ultima_operacion === op.operacion) {
      await confirmarEstado(productoId, op, { estado: "aplicada", version: actual.version, activo: actual.activo, retirado: Boolean(actual.retirado_en) }, ancla, true);
      return;
    }
    if (!actual) {
      operacionesEstado.delete(productoId);
      await terminarEstado(productoId, { tipo: "aviso", texto: `«${p?.nombre || "La zapatilla"}» ya no existe en el catálogo. Cargamos la lista actual.`, acciones: [] }, { recargar: true, ancla });
      return;
    }
    if (actual.version === op.version) {
      await terminarEstado(productoId, { tipo: "aviso", texto: `${entrada}Resultado no confirmado: la zapatilla sigue sin cambios por ahora, pero la operación todavía podría aplicarse.${nota}`, acciones });
      return;
    }
    // Cambió, pero no por esta operación: otra edición se guardó. No se anuncia éxito ni se repite nada.
    operacionesEstado.delete(productoId);
    await terminarEstado(productoId, { tipo: "aviso", texto: "Resultado no confirmado: la zapatilla cambió, pero no por esta operación (otra edición se guardó). No sabemos si la tuya llegó antes. Cargamos su estado actual: revísalo y vuelve a elegir.", acciones: [] }, { recargar: true, ancla });
  }

  // ------------------------------------------------------------------- acciones de MODELOS completos (etapa 26)
  /* «Acciones de modelos», junto a «Seleccionar tallas visibles»: publica, oculta, retira o restaura los MODELOS
     completos deducidos de la selección de tallas (un modelo cuenta una sola vez, aunque tenga varias tallas o
     colores seleccionados; incluye los que la búsqueda o el filtro actual dejan fuera de la vista, porque la
     selección no depende de lo que se ve). La acción siempre abarca TODOS los colores y TODAS las tallas de cada
     modelo, nunca solo los seleccionados: eso se explica antes de pedir confirmación.
     - Reutiliza fn_admin_estado_producto (igual que el botón individual y el editor): una operación (UUID) por
       modelo, con su versión; nunca una migración ni otra vía de escritura.
     - Elegibilidad (antes de mostrar el diálogo y otra vez, con datos frescos, antes de escribir):
         publicar   → oculto y no retirado (uno ya publicado no se vuelve a publicar ni se renueva desde aquí).
         ocultar    → publicado y no retirado.
         retirar    → no retirado.
         restaurar  → retirado (vuelve oculto; publicarlo es la acción de después).
       Lo no elegible se muestra en el diálogo, aparte, con su motivo, y no se envía al servidor.
     - Bloqueo (marcarOcupado) desde antes de la primera espera (como el resto del panel) hasta que el conjunto
       entero termina. Sesión y permiso se comprueban una vez; si se pierden a mitad, el resto de los modelos no se
       intenta (es un fallo del propio acceso, no de cada modelo) y se informa cuántos sí se alcanzaron a aplicar.
     - Una respuesta perdida (red) de UN modelo no detiene a los demás: se comprueba con el MISMO identificador de
       operación (nunca se repite la escritura a ciegas); si sigue sin confirmarse, ese modelo queda con
       «Comprobar otra vez» / «Reintentar» en su propia tarjeta (la misma operación guardada en operacionesEstado,
       el mismo mecanismo del botón individual). Un conflicto de versión revalida la elegibilidad con datos
       frescos; no se reintenta a ciegas con la versión nueva.
     - El resultado por modelo es real: aplicado, sin cambios (ya estaba así, o no era elegible), pendiente (sin
       confirmar, o le faltan requisitos para publicarse: se informa el motivo, sin completar nada) o fallido.
       Nunca se anuncia éxito total si el resultado fue parcial. */
  const ACCIONES_MODELOS = {
    publicar: {
      titulo: "Publicar en la tienda", boton: "Publicar",
      frase: (n) => `Se ${n === 1 ? "publicará" : "publicarán"} en la tienda ${n === 1 ? "el siguiente modelo" : `los siguientes ${n} modelos`}.`,
      hecho: "publicado", hechas: "publicados"
    },
    ocultar: {
      titulo: "Ocultar de la tienda", boton: "Ocultar",
      frase: (n) => `Se ${n === 1 ? "ocultará" : "ocultarán"} de la tienda ${n === 1 ? "el siguiente modelo" : `los siguientes ${n} modelos`}.`,
      hecho: "oculto", hechas: "ocultos"
    },
    retirar: {
      titulo: "Retirar del catálogo", boton: "Retirar",
      frase: (n) => `Se ${n === 1 ? "retirará" : "retirarán"} del catálogo ${n === 1 ? "el siguiente modelo" : `los siguientes ${n} modelos`}. Se conservan sus datos: podrás restaurarlo${n === 1 ? "" : "s"}.`,
      hecho: "retirado", hechas: "retirados"
    },
    restaurar: {
      titulo: "Restaurar", boton: "Restaurar",
      frase: (n) => `${n === 1 ? "Volverá" : "Volverán"} al inventario, oculto${n === 1 ? "" : "s"}, ${n === 1 ? "el siguiente modelo" : `los siguientes ${n} modelos`}. Después puedes publicarlo${n === 1 ? "" : "s"} con «Publicar».`,
      hecho: "restaurado", hechas: "restaurados"
    }
  };
  // Por qué un modelo NO es elegible para esta acción ahora mismo ("" = sí es elegible).
  function motivoNoElegibleModelo(tipo, p) {
    if (operacionesEstado.has(p.id)) return "tiene una operación sin confirmar: compruébala o reinténtala desde su tarjeta";
    if (tipo === "publicar") return p.retirado_en ? "está retirado: restáuralo antes de publicarlo" : p.activo ? "ya está publicado" : "";
    if (tipo === "ocultar") return p.retirado_en ? "está retirado" : !p.activo ? "ya está oculto" : "";
    if (tipo === "retirar") return p.retirado_en ? "ya está retirado" : "";
    if (tipo === "restaurar") return p.retirado_en ? "" : "no está retirado";
    return "";
  }
  // Modelos completos de la selección de tallas, uno por producto, en el orden del catálogo (o null sin selección).
  function modelosSeleccionados() {
    const elegidas = tallasSeleccionadas();
    if (!elegidas) return null;
    const vistos = new Set();
    const modelos = [];
    for (const { producto } of elegidas.grupos) { if (!vistos.has(producto.id)) { vistos.add(producto.id); modelos.push(producto); } }
    return modelos;
  }
  // ¿La búsqueda o el filtro actuales dejan este modelo fuera de la vista? (la selección no depende de la vista).
  function fueraDeVistaModelo(p) {
    const criterio = FILTROS.find((f) => f.id === filtro) || FILTROS[0];
    const consulta = normalizar($("#buscar")?.value || "");
    return !criterio.cumple(p) || Boolean(consulta && !p.busqueda.includes(consulta));
  }

  /* El CSS (.menu-modelos-panel) lo abre pegado al borde derecho de su botón, pensado para cuando ese botón
     ya está en el borde derecho de la barra de herramientas (escritorio y celular, con .menu-modelos a todo
     lo ancho de su fila). Entre esos dos casos (p. ej. ~768 px, donde ambos botones caben en una sola fila sin
     que «Acciones de modelos» llegue al borde) ese anclaje puede sacarlo de la pantalla. Esta comprobación,
     tras insertarlo, corrige con un «left» en píxeles SOLO si de verdad se sale; si ya cabe, no toca nada.
     Nunca cambia la selección ni el foco: es puramente visual. */
  function ajustarMenuEnPantalla(panel, contenedor) {
    const MARGEN_MINIMO = 8;
    const ancho = document.documentElement.clientWidth;
    const rp = panel.getBoundingClientRect();
    const rc = contenedor.getBoundingClientRect();
    if (rp.left < MARGEN_MINIMO) panel.style.left = `${MARGEN_MINIMO - rc.left}px`;
    else if (rp.right > ancho - MARGEN_MINIMO) panel.style.left = `${ancho - MARGEN_MINIMO - rp.width - rc.left}px`;
    else return;
    panel.style.right = "auto";
  }

  let menuModelos = null; // { boton, panel }
  function cerrarMenuModelos({ enfocar = false } = {}) {
    if (!menuModelos) return;
    const { boton, panel } = menuModelos;
    menuModelos = null;
    panel.remove();
    boton.setAttribute("aria-expanded", "false");
    boton.removeAttribute("aria-controls");
    if (enfocar && boton.isConnected && !boton.disabled) boton.focus({ preventScroll: true });
  }
  function abrirMenuModelos(boton) {
    if (ocupado || verificacionPendiente) return;
    cerrarMenuModelos();
    cerrarMenuTallas();
    const modelos = modelosSeleccionados();
    if (!modelos) return;
    const panel = nodo("div", "menu-tallas-panel menu-modelos-panel");
    panel.id = "menu-modelos-panel";
    const titulo = nodo("p", "menu-tallas-titulo");
    titulo.id = "menu-modelos-titulo";
    titulo.append(`Acciones para ${plural(modelos.length, "modelo seleccionado", "modelos seleccionados")}`);
    const lista = nodo("ul", "menu-tallas-lista");
    lista.setAttribute("role", "menu");
    lista.setAttribute("aria-labelledby", titulo.id);
    for (const [tipo, def] of Object.entries(ACCIONES_MODELOS)) {
      const elegibles = modelos.filter((p) => !motivoNoElegibleModelo(tipo, p)).length;
      const item = nodo("li");
      item.setAttribute("role", "none");
      const opcion = nodo("button", "menu-tallas-opcion");
      opcion.type = "button";
      opcion.tabIndex = -1;
      opcion.setAttribute("role", "menuitem");
      opcion.dataset.accionModelos = tipo;
      opcion.setAttribute("aria-label", `${def.boton} (${elegibles || "ninguno"} de ${plural(modelos.length, "modelo", "modelos")})`);
      opcion.append(nodo("span", "menu-tallas-texto", def.boton), nodo("span", "menu-tallas-cuantas", elegibles ? String(elegibles) : "Ninguno"));
      if (!elegibles) opcion.setAttribute("aria-disabled", "true");
      item.append(opcion);
      lista.append(item);
    }
    const nota = nodo("p", "menu-tallas-nota");
    nota.setAttribute("role", "status");
    panel.append(titulo, lista, nota);
    boton.after(panel);
    ajustarMenuEnPantalla(panel, boton.parentElement);
    boton.setAttribute("aria-expanded", "true");
    boton.setAttribute("aria-controls", panel.id);
    menuModelos = { boton, panel };
    lista.querySelector("[role='menuitem']")?.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "nearest" });
  }
  function elegirAccionModelos(opcion) {
    if (!menuModelos || ocupado || verificacionPendiente) return;
    const tipo = opcion.dataset.accionModelos;
    const def = ACCIONES_MODELOS[tipo];
    if (!def) return;
    if (opcion.getAttribute("aria-disabled") === "true") {
      menuModelos.panel.querySelector(".menu-tallas-nota").textContent = `Ningún modelo seleccionado puede ${def.boton.toLowerCase()} ahora mismo.`;
      return;
    }
    const boton = menuModelos.boton;
    cerrarMenuModelos();
    abrirAccionModelos(tipo, boton);
  }
  function teclaMenuModelos(e) {
    if (!menuModelos) return;
    const opciones = [...menuModelos.panel.querySelectorAll("[role='menuitem']")];
    const i = opciones.indexOf(document.activeElement);
    let destino = null;
    if (e.key === "ArrowDown") destino = opciones[(i + 1) % opciones.length];
    else if (e.key === "ArrowUp") destino = opciones[(i - 1 + opciones.length) % opciones.length];
    else if (e.key === "Home") destino = opciones[0];
    else if (e.key === "End") destino = opciones[opciones.length - 1];
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrarMenuModelos({ enfocar: true }); return; }
    else if (e.key === "Tab") { cerrarMenuModelos(); return; }
    if (destino) { e.preventDefault(); destino.focus({ preventScroll: true }); destino.scrollIntoView({ block: "nearest" }); }
  }

  // Confirmación: códigos y nombres afectados, explicando que abarca TODOS los colores y tallas de cada modelo,
  // y lo que queda fuera (no elegible) con su motivo. Cancelar (cerrar el diálogo sin enviar) no escribe nada.
  function abrirAccionModelos(tipo, boton = null) {
    if (ocupado || verificacionPendiente) return;
    const modelos = modelosSeleccionados();
    if (!modelos) { anunciarResultado({ titulo: "Selecciona al menos una talla", lineas: [], tipo: "aviso" }); return; }
    const def = ACCIONES_MODELOS[tipo];
    const clasificados = modelos.map((p) => ({ producto: p, motivo: motivoNoElegibleModelo(tipo, p) }));
    const elegibles = clasificados.filter((c) => !c.motivo);
    const excluidos = clasificados.filter((c) => c.motivo);
    if (!elegibles.length) {
      anunciarResultado({ titulo: `Ningún modelo seleccionado puede ${def.boton.toLowerCase()}`, lineas: excluidos.map((c) => `${c.producto.nombre} (${c.producto.codigo_interno}): ${c.motivo}.`), tipo: "aviso" });
      return;
    }
    accionAbierta = { tipo, nivel: "modelo", productos: elegibles.map((c) => c.producto), excluidos, ancla: capturarAncla(), disparador: boton || document.activeElement, ejecutada: false };
    cerrarMenuTallas();
    cerrarMenuModelos();
    if (panelBarra) cerrarPanelBarra();

    $("#dialogo-titulo").textContent = def.titulo;
    $("#dialogo-confirmar").textContent = def.boton;
    $("#dialogo-error").hidden = true;
    $("#dialogo-progreso").textContent = "";
    const cuerpo = $("#dialogo-cuerpo");
    cuerpo.replaceChildren();

    cuerpo.append(nodo("p", "dialogo-alcance", def.frase(elegibles.length)));
    cuerpo.append(nodo("p", "", "Esta acción afecta TODOS los colores y TODAS las tallas de cada modelo listado, no solo los que seleccionaste."));
    const lista = nodo("ul", "dialogo-grupos");
    lista.setAttribute("aria-label", "Modelos que se modificarán, con todos sus colores y tallas");
    for (const { producto: p } of elegibles) {
      const item = nodo("li", "dialogo-grupo");
      item.append(nodo("strong", "", `${p.nombre} (${p.codigo_interno})`));
      if (fueraDeVistaModelo(p)) item.append(nodo("span", "", "Fuera del filtro o la búsqueda actuales: se incluye igual, porque la selección no depende de lo que se ve."));
      lista.append(item);
    }
    cuerpo.append(lista);

    if (excluidos.length) {
      cuerpo.append(nodo("p", "", `${plural(excluidos.length, "modelo seleccionado no se incluye", "modelos seleccionados no se incluyen")} en esta acción:`));
      const listaExcl = nodo("ul", "dialogo-grupos");
      listaExcl.setAttribute("aria-label", "Modelos seleccionados que no se incluyen, con su motivo");
      for (const { producto: p, motivo } of excluidos) {
        const item = nodo("li", "dialogo-grupo");
        item.append(nodo("strong", "", `${p.nombre} (${p.codigo_interno})`), nodo("span", "", motivo));
        listaExcl.append(item);
      }
      cuerpo.append(listaExcl);
    }

    const dialogo = $("#dialogo-accion");
    dialogo.showModal();
    $("#dialogo-confirmar").focus();
  }

  // Lectura previa (solo lectura, nunca escribe) del estado real de varios productos, por id.
  async function leerProductosDe(ids) {
    try {
      const r = await cliente.from("productos").select("id,version,ultima_operacion,activo,retirado_en").in("id", ids);
      return r.error ? { error: r.error, status: r.status } : { data: r.data };
    } catch { return { error: { status: 0 } }; }
  }

  async function ejecutarAccionModelos(accion) {
    accion.ejecutada = true; // al cerrarse el diálogo ya no es una cancelación
    const mia = generacion;
    const def = ACCIONES_MODELOS[accion.tipo];
    const progreso = $("#dialogo-progreso");
    const resultados = accion.productos.map((p) => ({ producto: p, resultado: "no-intentada", detalle: "", motivo: "" }));
    marcarOcupado(true);
    try {
      progreso.textContent = "Comprobando tu sesión y tu permiso…";
      const acceso = await comprobarAcceso();
      if (mia !== generacion) return;
      if (acceso.estado !== "admin") { cerrarDialogo(true); await aplicarAcceso(acceso); return; }

      // Datos frescos de TODOS los modelos implicados, en una sola lectura: revalida la elegibilidad antes de
      // escribir nada (alguien pudo publicarlos, ocultarlos, retirarlos o restaurarlos mientras se revisaba).
      progreso.textContent = "Comprobando que la selección sigue vigente…";
      const frescos = await leerProductosDe(resultados.map((r) => r.producto.id));
      if (mia !== generacion) return;
      if (frescos.error) {
        errorDialogo("No pudimos comprobar el estado actual de los modelos. No se cambió nada: revisa tu conexión e inténtalo de nuevo.");
        progreso.textContent = "";
        return;
      }
      const actuales = new Map(frescos.data.map((p) => [p.id, p]));
      for (const r of resultados) {
        const actual = actuales.get(r.producto.id);
        if (!actual) { r.resultado = "fallida"; r.detalle = "ya no existe en el catálogo"; continue; }
        const motivo = motivoNoElegibleModelo(accion.tipo, actual);
        if (motivo) { r.resultado = "sin-cambios"; r.detalle = motivo; continue; }
        r.version = actual.version;
      }

      const pendientesEjecutar = resultados.filter((r) => r.resultado === "no-intentada");
      for (let i = 0; i < pendientesEjecutar.length; i += 1) {
        if (mia !== generacion) return;
        const r = pendientesEjecutar[i];
        const p = r.producto;
        progreso.textContent = `Aplicando ${i + 1} de ${pendientesEjecutar.length}: ${p.nombre}…`;
        const operacion = crypto.randomUUID(); // una operación por modelo (deduplicación en el servidor)
        let respuesta;
        try { respuesta = await cliente.rpc("fn_admin_estado_producto", { p_id: p.id, p_accion: accion.tipo, p_version: r.version, p_operacion: operacion }); } catch { respuesta = { error: { status: 0 } }; }
        if (mia !== generacion) return;
        if (!respuesta.error) {
          const yaEstaba = respuesta.data.estado === "ya_aplicada";
          r.resultado = yaEstaba ? "sin-cambios" : "aplicada";
          if (yaEstaba) r.detalle = "esa operación ya se había aplicado";
          const enCatalogo = catalogo.find((x) => x.id === p.id);
          if (enCatalogo) { enCatalogo.activo = Boolean(respuesta.data.activo); enCatalogo.version = respuesta.data.version; enCatalogo.ultima_operacion = operacion; enCatalogo.retirado_en = respuesta.data.retirado ? (enCatalogo.retirado_en || true) : null; }
          continue;
        }
        const tipoError = tipoErrorEstado(respuesta);
        if (tipoError === "sin-sesion" || tipoError === "sin-permiso") {
          r.motivo = tipoError;
          r.resultado = "fallida";
          r.detalle = tipoError === "sin-sesion" ? "la sesión terminó" : "la cuenta ya no tiene permiso de administración";
          for (const resto of pendientesEjecutar.slice(i + 1)) { resto.resultado = "no-intentada"; resto.detalle = "no se intentó: se perdió la sesión o el permiso antes de llegar a este modelo"; }
          break; // sistémico (sesión o permiso): seguir daría el mismo resultado en todos los demás
        }
        if (tipoError === "red") {
          // Respuesta perdida: se comprueba con el MISMO identificador de operación; nunca se repite la escritura.
          progreso.textContent = `Comprobando ${p.nombre}: se perdió la respuesta del servidor…`;
          let chk;
          try { chk = await cliente.from("productos").select("id,version,ultima_operacion,activo,retirado_en").eq("id", p.id).maybeSingle(); } catch { chk = { error: { status: 0 } }; }
          if (mia !== generacion) return;
          if (!chk.error && chk.data?.ultima_operacion === operacion) {
            r.resultado = "aplicada";
            r.detalle = "comprobado con el identificador de esta operación";
            const enCatalogo = catalogo.find((x) => x.id === p.id);
            if (enCatalogo) { enCatalogo.activo = Boolean(chk.data.activo); enCatalogo.version = chk.data.version; enCatalogo.ultima_operacion = operacion; enCatalogo.retirado_en = chk.data.retirado_en ? true : null; }
          } else if (chk.error || (chk.data && chk.data.version === r.version)) {
            // Aunque también falle la lectura, la escritura podría seguir en camino: se conserva la operación.
            // «Comprobar otra vez» / «Reintentar» usan el MISMO identificador (si ya se aplicó, no se repite).
            r.resultado = "pendiente";
            r.detalle = chk.error ? "se perdió la respuesta y tampoco pudimos comprobar su estado actual. Comprueba o reintenta desde su tarjeta."
              : "se perdió la respuesta del servidor; no se confirmó. Comprueba o reintenta desde su tarjeta.";
            operacionesEstado.set(p.id, { accion: accion.tipo, operacion, version: r.version });
            avisosProducto.set(p.id, { tipo: "aviso", texto: `No se pudo confirmar «${def.boton}» para este modelo (acción por lotes): se perdió la respuesta del servidor.`, acciones: [{ texto: "Comprobar otra vez", accion: "estado-comprobar" }, { texto: "Reintentar", accion: "estado-reintentar" }] });
          } else if (!chk.error && !chk.data) {
            r.resultado = "fallida";
            r.detalle = "ya no existe en el catálogo";
          } else {
            r.resultado = "pendiente";
            r.detalle = "cambió por otra operación mientras tanto; revisa su estado actual antes de repetir la acción";
          }
          continue;
        }
        if (tipoError === "conflicto") {
          // Revalida la elegibilidad con datos frescos; no se reintenta a ciegas con la versión nueva.
          let chk;
          try { chk = await cliente.from("productos").select("id,version,activo,retirado_en").eq("id", p.id).maybeSingle(); } catch { chk = { error: { status: 0 } }; }
          if (mia !== generacion) return;
          const motivoNuevo = !chk.error && chk.data ? motivoNoElegibleModelo(accion.tipo, chk.data) : "";
          r.resultado = chk.error || !chk.data ? "pendiente" : motivoNuevo ? "sin-cambios" : "pendiente";
          r.detalle = chk.error ? "otra edición se guardó antes; tampoco pudimos comprobar su estado actual"
            : !chk.data ? "ya no existe en el catálogo"
            : motivoNuevo ? motivoNuevo
            : "otra edición se guardó antes que esta; actualiza el tablero y vuelve a intentarlo";
          continue;
        }
        if (tipoError === "no-existe") { r.resultado = "fallida"; r.detalle = "ya no existe en el catálogo"; continue; }
        if (tipoError === "datos") {
          // Lo que falta para publicarla (u otro motivo de validación): se informa, sin completar nada.
          r.resultado = "pendiente";
          r.detalle = respuesta.error.message || "no se pudo completar: faltan datos";
          continue;
        }
        r.resultado = "fallida";
        r.detalle = "el servidor no pudo completar la acción";
      }

      cerrarDialogo(true);
      // Las tallas de un modelo ya resuelto (aplicado, o sin cambios porque ya estaba así) salen de la selección;
      // las de un modelo pendiente, fallido o no intentado quedan seleccionadas, por si se quiere corregir y repetir.
      const resueltos = new Set(resultados.filter((r) => r.resultado === "aplicada" || r.resultado === "sin-cambios").map((r) => r.producto.id));
      if (resueltos.size) {
        const restantes = tallasSeleccionadas();
        if (restantes) for (const { producto, tallas: ts } of restantes.grupos) if (resueltos.has(producto.id)) for (const t of ts) seleccion.delete(t.id);
      }
      const sesionPerdida = resultados.some((r) => r.motivo === "sin-sesion");
      const sinPermiso = resultados.some((r) => r.motivo === "sin-permiso");
      const aplicadas = resultados.filter((r) => r.resultado === "aplicada").length;
      if (sesionPerdida) {
        generacion += 1;
        await borrarSesionLocal();
        mostrarIngreso(`Tu sesión terminó durante la operación. Se aplicó a ${aplicadas} de ${resultados.length} ${resultados.length === 1 ? "modelo" : "modelos"}; revisa el historial al volver a ingresar.`);
        return;
      }
      if (sinPermiso) { const otraVez = await comprobarAcceso(); if (!(await aplicarAcceso(otraVez))) return; }

      const avisoId = anunciarResultado({ ...resumenResultadosModelos(accion, resultados), diferir: true });
      marcarOcupado(false);
      await volverAlLugar(accion);
      iniciarCierreResultado(avisoId);
    } finally {
      marcarOcupado(false);
    }
  }

  // Resultado REAL por modelo: aplicados, sin cambios, pendientes y fallidos. Nunca "éxito total" si fue parcial.
  function resumenResultadosModelos(accion, resultados) {
    const def = ACCIONES_MODELOS[accion.tipo];
    const previosExcluidos = accion.excluidos || []; // ya eran inelegibles ANTES de abrir el diálogo: no se intentaron
    const aplicadas = resultados.filter((r) => r.resultado === "aplicada");
    const sinCambios = resultados.filter((r) => r.resultado === "sin-cambios");
    const pendientes = resultados.filter((r) => r.resultado === "pendiente");
    const fallidas = resultados.filter((r) => r.resultado === "fallida");
    const sinIntentar = resultados.filter((r) => r.resultado === "no-intentada");
    const total = resultados.length;
    const completo = pendientes.length === 0 && fallidas.length === 0 && sinIntentar.length === 0;
    let titulo;
    let tipo = "ok";
    if (completo && aplicadas.length === total) titulo = total === 1 ? `Modelo ${def.hecho}` : `${total} modelos ${def.hechas}`;
    else if (completo && !aplicadas.length) titulo = sinCambios.length === 1 ? "El modelo ya estaba así: no había nada que cambiar" : `Los ${sinCambios.length} modelos ya estaban así: no había nada que cambiar`;
    else if (completo) titulo = `${aplicadas.length} de ${total} ${total === 1 ? "modelo" : "modelos"} ${def.hechas}; el resto ya estaba así`;
    else { titulo = `Se aplicó a ${aplicadas.length} de ${total} ${total === 1 ? "modelo" : "modelos"}`; tipo = "aviso"; }
    const lineas = [];
    for (const r of aplicadas) lineas.push(`${r.producto.nombre} (${r.producto.codigo_interno}): ${def.hecho}.`);
    for (const r of sinCambios) lineas.push(`${r.producto.nombre} (${r.producto.codigo_interno}): sin cambios — ${r.detalle}.`);
    for (const r of pendientes) lineas.push(`${r.producto.nombre} (${r.producto.codigo_interno}): pendiente — ${r.detalle}.`);
    for (const r of fallidas) lineas.push(`${r.producto.nombre} (${r.producto.codigo_interno}): no se aplicó — ${r.detalle}.`);
    for (const r of sinIntentar) lineas.push(`${r.producto.nombre} (${r.producto.codigo_interno}): no se intentó — ${r.detalle}.`);
    for (const c of previosExcluidos) lineas.push(`${c.producto.nombre} (${c.producto.codigo_interno}): no incluido — ${c.motivo}.`);
    return { titulo, texto: "", lineas, tipo, detalleDe: "modelo" };
  }

  // ------------------------------------------------------------------- acciones
  const ACCIONES = {
    proveedor: {
      titulo: "Confirmación directa del proveedor",
      boton: "Confirmar disponibilidad",
      hecho: "confirmada por el proveedor",
      hechas: "confirmadas por el proveedor",
      funcion: "fn_confirmar_por_proveedor",
      estadoEsperado: "CONFIRMADA"
    },
    publicacion: {
      titulo: "Nueva publicación del proveedor",
      boton: "Registrar publicación",
      hecho: "confirmada por publicación",
      hechas: "confirmadas por publicación",
      funcion: "fn_confirmar_por_publicacion",
      estadoEsperado: "CONFIRMADA"
    },
    agotada: {
      titulo: "Marcar como agotada",
      boton: "Marcar agotada",
      hecho: "marcada agotada",
      hechas: "marcadas agotadas",
      funcion: "fn_marcar_agotada",
      estadoEsperado: "AGOTADA"
    },
    revisar: {
      titulo: "Dejar por revisar",
      boton: "Dejar por revisar",
      hecho: "dejada por revisar",
      hechas: "dejadas por revisar",
      estadoEsperado: "REVISAR"
    },
    // Etapa 18: activar y desactivar tallas (sin tocar estado ni fechas; una escritura para todas).
    activar: {
      titulo: "Activar tallas",
      boton: "Activar tallas",
      hecho: "activada",
      hechas: "activadas",
      ya: "ya estaba activada",
      activa: true
    },
    desactivar: {
      titulo: "Desactivar tallas",
      boton: "Desactivar tallas",
      hecho: "desactivada",
      hechas: "desactivadas",
      ya: "ya estaba desactivada",
      activa: false
    }
  };
  const esCambioActiva = (tipo) => tipo === "activar" || tipo === "desactivar";

  function campo({ id, etiqueta, ayuda, control }) {
    const caja = nodo("div", "campo");
    const label = nodo("label", "", etiqueta);
    label.htmlFor = id;
    control.id = id;
    caja.append(label, control);
    if (ayuda) {
      const nota = nodo("p", "campo-ayuda", ayuda);
      nota.id = `${id}-ayuda`;
      control.setAttribute("aria-describedby", nota.id);
      caja.append(nota);
    }
    return caja;
  }

  function campoHoras() {
    const control = document.createElement("input");
    control.type = "number";
    control.inputMode = "numeric";
    control.min = "1";
    control.max = "60";
    control.step = "1";
    control.value = String(vigenciaPredeterminada);
    control.required = true;
    return campo({ id: "accion-horas", etiqueta: "Horas de vigencia", ayuda: `De 1 a 60. La predeterminada de la tienda es ${vigenciaPredeterminada} h.`, control });
  }

  // Fecha de hoy en Colombia (para el máximo del selector), sin usar la zona del computador.
  const hoyEnColombia = () => new Date(Date.now() + DESFASE_COLOMBIA_MS).toISOString().slice(0, 10);

  // «AAAA-MM-DD» + «HH:MM» en hora de Colombia → instante ISO con su desfase (−05:00).
  function instanteColombia(dia, hora) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !/^\d{2}:\d{2}$/.test(hora)) return null;
    const iso = `${dia}T${hora}:00-05:00`;
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return null;
    const local = new Date(ms + DESFASE_COLOMBIA_MS); // comprueba que la fecha exista (p. ej. 31 de febrero)
    if (local.toISOString().slice(0, 10) !== dia || local.toISOString().slice(11, 16) !== hora) return null;
    return { iso, ms };
  }

  // Etiqueta de una talla en un mensaje: con su color cuando la selección tiene varios.
  const etiquetaTalla = (t, varios) => (varios ? `${t.talla} de ${t.variante.color}` : t.talla);

  function abrirAccion(tipo, boton = null) {
    if (ocupado || verificacionPendiente) return;
    const elegidas = tallasSeleccionadas();
    if (!elegidas) {
      anunciarResultado({ titulo: "Selecciona al menos una talla", lineas: [], tipo: "aviso" });
      return;
    }
    const def = ACCIONES[tipo];
    const { grupos, total, modelos, colores } = elegidas;
    const tallas = grupos.flatMap(({ producto, variante, tallas: ts }) => ts.map((t) => ({
      id: t.id, talla: t.talla, efectivo: t.efectivo, estado: t.estado, activa: t.activa, actualizado_en: t.actualizado_en,
      producto: { id: producto.id, nombre: producto.nombre, codigo: producto.codigo_interno, activo: producto.activo },
      variante: { id: variante.id, color: variante.color, codigo: variante.codigo_variante, activa: variante.activa }
    })));
    // Etapa 19: dónde estaba la persona y qué pulsó, para volver ahí al terminar o al cancelar.
    accionAbierta = { tipo, tallas, grupos: grupos.length, modelos, total, ancla: capturarAncla(), disparador: boton || document.activeElement, ejecutada: false };
    cerrarMenuTallas();
    if (panelBarra) cerrarPanelBarra(); // la acción elegida lleva a su confirmación: nada queda abierto debajo
    const varios = grupos.length > 1;

    $("#dialogo-titulo").textContent = def.titulo;
    $("#dialogo-confirmar").textContent = def.boton;
    $("#dialogo-error").hidden = true;
    $("#dialogo-progreso").textContent = "";
    const cuerpo = $("#dialogo-cuerpo");
    cuerpo.replaceChildren();

    // Qué se modificará: agrupado por modelo y color, con sus códigos y tallas.
    cuerpo.append(nodo("p", "dialogo-alcance", `${plural(total, "talla", "tallas")} de ${plural(modelos, "modelo", "modelos")} y ${plural(colores, "color", "colores")}:`));
    const lista = nodo("ul", "dialogo-grupos");
    lista.setAttribute("aria-label", "Tallas que se modificarán, por modelo y color");
    for (const { producto, variante, tallas: ts } of grupos) {
      const item = nodo("li", "dialogo-grupo");
      item.append(nodo("strong", "", `${producto.nombre} (${producto.codigo_interno}) · ${variante.color} (${variante.codigo_variante})`),
        nodo("span", "", `${ts.length === 1 ? "Talla" : "Tallas"}: ${ts.map((t) => `${t.talla} (${ESTADOS[t.efectivo].texto})`).join(", ")}`));
      lista.append(item);
    }
    cuerpo.append(lista);

    const efectos = nodo("ul", "dialogo-efectos");
    const efecto = (texto, aviso = false) => efectos.append(nodo("li", aviso ? "es-aviso" : "", texto));
    const inactivas = tallas.filter((t) => !t.activa).map((t) => etiquetaTalla(t, varios));
    if (tipo === "proveedor") {
      efecto("Úsala solo cuando el proveedor te haya confirmado la disponibilidad directamente.");
      efecto("La fecha de confirmación la pone el servidor en el momento de guardar; la vigencia empieza ahí.");
      efecto("La fecha de la publicación original, si la hay, se conserva.");
    } else if (tipo === "publicacion") {
      efecto("Úsala cuando el proveedor volvió a publicar el modelo. La vigencia empieza en la fecha y hora de esa publicación, no ahora.");
      efecto("Escribe la hora tal como aparece en la publicación, en hora de Colombia.");
    } else if (tipo === "agotada") {
      efecto("La talla se mostrará agotada en la tienda hasta que vuelvas a confirmarla. No se borra.");
      efecto("Se retira de los carritos de los clientes que la tengan guardada.");
    } else if (tipo === "revisar") {
      efecto("La talla deja de mostrarse como disponible o agotada y queda por revisar: se podrá consultar, no comprar.");
      efecto("No se inventan fechas ni se confirma nada; las fechas anteriores quedan en el historial.");
    } else if (tipo === "desactivar") {
      efecto("Las tallas desactivadas dejan de ofrecerse en la tienda. Se conservan su registro, su estado, sus fechas y su historial; puedes volver a activarlas.");
    } else {
      efecto("Se conservan su estado y sus fechas: la tienda calcula la disponibilidad con la vigencia actual (si ya venció, quedan por revisar).");
      efecto("Activar no confirma disponibilidad: para eso usa «Confirmó el proveedor» o «Nueva publicación».");
    }
    if (esCambioActiva(tipo)) {
      const ya = tallas.filter((t) => t.activa === def.activa).map((t) => etiquetaTalla(t, varios));
      if (ya.length === tallas.length) efecto(`No hay nada que cambiar: ${ya.length === 1 ? `la talla ${ya[0]} ${def.ya}` : `las ${ya.length} tallas ya estaban ${def.hechas}`}.`, true);
      else if (ya.length) efecto(`${ya.length === 1 ? "La talla" : "Las tallas"} ${ya.join(", ")} ${ya.length === 1 ? def.ya : `ya estaban ${def.hechas}`}: no se tocan.`, true);
    } else if (inactivas.length && (tipo === "proveedor" || tipo === "publicacion")) {
      efecto(`${inactivas.length === 1 ? "La talla" : "Las tallas"} ${inactivas.join(", ")} ${inactivas.length === 1 ? "está desactivada: al confirmarla se reactivará" : "están desactivadas: al confirmarlas se reactivarán"} y volverá a ofrecerse.`, true);
    } else if (inactivas.length) {
      efecto(`${inactivas.length === 1 ? "La talla" : "Las tallas"} ${inactivas.join(", ")} ${inactivas.length === 1 ? "sigue" : "siguen"} desactivada${inactivas.length === 1 ? "" : "s"}.`, true);
    }
    const productosOcultos = [...new Map(grupos.filter((g) => !g.producto.activo).map((g) => [g.producto.id, g.producto.nombre])).values()];
    const coloresOcultos = grupos.filter((g) => g.producto.activo && !g.variante.activa).map((g) => `${g.producto.nombre} · ${g.variante.color}`);
    if (!varios && productosOcultos.length) efecto("El producto está oculto en la tienda y seguirá oculto: este cambio no lo publica.", true);
    else if (!varios && coloresOcultos.length) efecto("Este color está oculto en la tienda y seguirá oculto: este cambio no lo publica.", true);
    else {
      if (productosOcultos.length) efecto(`${productosOcultos.length === 1 ? "El modelo" : "Los modelos"} ${productosOcultos.join(", ")} ${productosOcultos.length === 1 ? "está oculto en la tienda y seguirá oculto" : "están ocultos en la tienda y seguirán ocultos"}: este cambio no los publica.`, true);
      if (coloresOcultos.length) efecto(`${coloresOcultos.length === 1 ? "El color" : "Los colores"} ${coloresOcultos.join(", ")} ${coloresOcultos.length === 1 ? "está oculto y seguirá oculto" : "están ocultos y seguirán ocultos"}: este cambio no los publica.`, true);
    }
    if (tallas.length > 1 && !["revisar", "activar", "desactivar"].includes(tipo)) efecto("Cada talla se guarda por separado: si algo falla verás cuáles se aplicaron y cuáles no.");
    if (tallas.length > 1 && ["revisar", "activar", "desactivar"].includes(tipo)) efecto("Se guarda en una sola operación: se aplica a todas o a ninguna.");
    cuerpo.append(efectos);

    if (tipo === "publicacion") {
      const fila = nodo("div", "campos-fila");
      const dia = document.createElement("input");
      dia.type = "date";
      dia.required = true;
      dia.max = hoyEnColombia();
      const hora = document.createElement("input");
      hora.type = "time";
      hora.required = true;
      fila.append(
        campo({ id: "accion-fecha", etiqueta: "Fecha de la publicación", control: dia }),
        campo({ id: "accion-hora", etiqueta: "Hora (Colombia, UTC−5)", control: hora })
      );
      cuerpo.append(fila);
    }
    if (tipo === "proveedor" || tipo === "publicacion") cuerpo.append(campoHoras());
    if (tipo === "publicacion") {
      const previa = nodo("p", "dialogo-previa");
      previa.id = "accion-previa";
      previa.setAttribute("aria-live", "polite");
      cuerpo.append(previa);
      cuerpo.addEventListener("input", actualizarPrevia);
    }
    if (tipo === "agotada") {
      const nota = document.createElement("textarea");
      nota.maxLength = 500;
      nota.rows = 2;
      cuerpo.append(campo({ id: "accion-nota", etiqueta: "Nota interna (opcional)", ayuda: "Por ejemplo, quién lo confirmó. No se muestra en la tienda.", control: nota }));
    }

    const dialogo = $("#dialogo-accion");
    dialogo.showModal();
    (cuerpo.querySelector("input, textarea") || $("#dialogo-confirmar")).focus();
  }

  function actualizarPrevia() {
    const previa = $("#accion-previa");
    if (!previa) return;
    const instante = instanteColombia($("#accion-fecha")?.value || "", $("#accion-hora")?.value || "");
    const horas = Number($("#accion-horas")?.value);
    if (!instante) { previa.textContent = ""; return; }
    if (instante.ms > Date.now()) { previa.textContent = "Esa fecha es posterior a la hora actual: no se puede registrar una publicación futura."; return; }
    if (!Number.isInteger(horas) || horas < 1 || horas > 60) { previa.textContent = ""; return; }
    const fin = instante.ms + horas * 3600e3;
    previa.textContent = fin <= Date.now()
      ? `La vigencia iría del ${fecha(instante.iso)} al ${fecha(new Date(fin).toISOString())} y ya terminó: las tallas quedarán por revisar en la tienda.`
      : `La vigencia irá del ${fecha(instante.iso)} al ${fecha(new Date(fin).toISOString())} (hora de Colombia).`;
  }

  function errorDialogo(texto, foco) {
    const error = $("#dialogo-error");
    error.textContent = texto;
    error.hidden = false;
    if (foco) $(foco)?.focus();
  }

  function leerParametros(tipo) {
    $("#dialogo-error").hidden = true;
    const parametros = {};
    if (tipo === "proveedor" || tipo === "publicacion") {
      const horas = Number($("#accion-horas").value);
      if (!Number.isInteger(horas) || horas < 1 || horas > 60) { errorDialogo("Las horas de vigencia deben ser un número entero entre 1 y 60.", "#accion-horas"); return null; }
      parametros.horas = horas;
    }
    if (tipo === "publicacion") {
      const dia = $("#accion-fecha").value;
      const hora = $("#accion-hora").value;
      if (!dia || !hora) { errorDialogo("Escribe la fecha y la hora en que el proveedor publicó el modelo.", dia ? "#accion-hora" : "#accion-fecha"); return null; }
      const instante = instanteColombia(dia, hora);
      if (!instante) { errorDialogo("Revisa la fecha y la hora: no son válidas.", "#accion-fecha"); return null; }
      if (instante.ms > Date.now()) { errorDialogo("Esa fecha es posterior a la hora actual. Usa la fecha real de la publicación.", "#accion-fecha"); return null; }
      parametros.publicadoEn = instante.iso;
    }
    if (tipo === "agotada") parametros.nota = $("#accion-nota").value.trim() || null;
    return parametros;
  }

  function cerrarDialogo(forzar = false) {
    if (ocupado && !forzar) return;
    const dialogo = $("#dialogo-accion");
    if (dialogo.open) dialogo.close();
    $("#dialogo-cuerpo").removeEventListener("input", actualizarPrevia);
  }

  // Clasifica el error de una escritura. «red» = no sabemos si llegó: el resultado es incierto.
  function clasificarEscritura(respuesta) {
    const error = respuesta?.error || {};
    const estado = Number(respuesta?.status ?? error.status) || 0;
    const codigo = String(error.code || "");
    const mensaje = String(error.message || "");
    if (estado === 0 && !codigo) return "red";
    if (estado === 401 || /^PGRST30[0-3]$/.test(codigo)) return "sin-sesion";
    if (codigo === "42501" || /Solo un administrador/.test(mensaje)) return "sin-permiso";
    if (["23514", "22007", "22008", "22P02", "23502"].includes(codigo)) return "validacion";
    if (estado >= 500) return "red";
    return "otro";
  }

  function textoError(tipo, respuesta) {
    const mensaje = String(respuesta?.error?.message || "");
    if (tipo === "validacion" && /futura/.test(mensaje)) return "la fecha es posterior a la hora actual del servidor";
    if (tipo === "validacion" && /vigencia_horas/.test(mensaje)) return "la vigencia debe estar entre 1 y 60 horas";
    if (tipo === "validacion") return "el servidor rechazó los datos";
    if (tipo === "sin-permiso") return "la cuenta ya no tiene permiso de administración";
    if (tipo === "sin-sesion") return "la sesión terminó";
    if (/No existe la talla/.test(mensaje)) return "la talla ya no existe";
    return "el servidor no aplicó el cambio";
  }

  // Solo lectura, con las columnas internas (fn_admin_tallas): nunca escribe ni renueva nada. Una sola
  // consulta para todas las variantes implicadas (por páginas, sin truncar).
  async function leerTallasDe(varianteIds) {
    const r = await leerPaginado(() => cliente.rpc("fn_admin_tallas").select(COLUMNAS_TALLA).in("variante_id", varianteIds).order("id"));
    return r.error ? { error: r.error, status: r.status } : { data: r.data };
  }

  function llamarFuncion(tipo, id, parametros) {
    const def = ACCIONES[tipo];
    const args = { p_talla_id: id };
    if (tipo === "proveedor") args.p_vigencia_horas = parametros.horas;
    if (tipo === "publicacion") { args.p_publicado_en = parametros.publicadoEn; args.p_vigencia_horas = parametros.horas; }
    if (tipo === "agotada") args.p_nota = parametros.nota;
    // Solo columnas públicas en la respuesta.
    return cliente.rpc(def.funcion, args).select("id,estado,activa");
  }

  // Una escritura para varias tallas (por revisar, activar, desactivar): todas o ninguna.
  async function escribirJuntas(resultados, cambios, comprobar) {
    let respuesta;
    try {
      respuesta = await cliente.from("tallas").update(cambios).in("id", resultados.map((r) => r.id)).select("id,estado,activa");
    } catch { respuesta = { error: { status: 0 } }; }
    if (respuesta.error) {
      const tipo = clasificarEscritura(respuesta);
      for (const r of resultados) {
        r.resultado = tipo === "red" ? "no-confirmada" : "fallida";
        r.motivo = tipo;
        r.detalle = tipo === "red" ? "se perdió la respuesta del servidor" : textoError(tipo, respuesta);
      }
      return;
    }
    const hechas = new Map((respuesta.data || []).map((f) => [f.id, f]));
    for (const r of resultados) {
      const fila = hechas.get(r.id);
      r.resultado = fila && comprobar(fila) ? "aplicada" : "fallida";
      if (!fila) r.detalle = "no se modificó (sin permiso o ya no existe)";
    }
  }

  async function ejecutarAccion(evento) {
    evento.preventDefault();
    const accion = accionAbierta;
    if (!accion || ocupado) return;
    if (accion.nivel === "modelo") { await ejecutarAccionModelos(accion); return; }
    const parametros = leerParametros(accion.tipo);
    if (!parametros) return;
    accion.ejecutada = true; // al cerrarse el diálogo ya no es una cancelación

    const mia = generacion;
    const def = ACCIONES[accion.tipo];
    const progreso = $("#dialogo-progreso");
    const resultados = accion.tallas.map((t) => ({ ...t, resultado: "no-intentada", detalle: "" }));
    const varianteIds = [...new Set(accion.tallas.map((t) => t.variante.id))];
    const varios = varianteIds.length > 1;
    marcarOcupado(true);
    try {
      progreso.textContent = "Comprobando tu sesión y tu permiso…";
      const acceso = await comprobarAcceso();
      if (mia !== generacion) return;
      if (acceso.estado !== "admin") { cerrarDialogo(true); await aplicarAcceso(acceso); return; }

      // Comprobación previa: el estado actual de TODAS las variantes implicadas, en una lectura.
      progreso.textContent = "Comprobando que la selección sigue vigente…";
      const frescas = await leerTallasDe(varianteIds);
      if (mia !== generacion) return;
      if (frescas.error) {
        errorDialogo("No pudimos comprobar el estado actual de las tallas. No se cambió nada: revisa tu conexión e inténtalo de nuevo.");
        progreso.textContent = "";
        return;
      }
      const actuales = new Map(frescas.data.map((t) => [t.id, t]));
      const cambiadas = accion.tallas.filter((t) => !actuales.has(t.id) || actuales.get(t.id).actualizado_en !== t.actualizado_en);
      if (cambiadas.length) {
        cerrarDialogo(true);
        anunciarResultado({
          titulo: "La disponibilidad cambió mientras revisabas",
          texto: `${cambiadas.map((t) => (varios ? `${t.producto.nombre} · ${t.variante.color} ${t.talla}` : t.talla)).join(", ")}: ${cambiadas.length === 1 ? "cambió" : "cambiaron"} desde que cargaste el panel. No se aplicó nada; revisa los datos actualizados y vuelve a elegir.`,
          lineas: [],
          tipo: "aviso"
        });
        marcarOcupado(false);
        await volverAlLugar(accion);
        return;
      }

      if (accion.tipo === "revisar") {
        progreso.textContent = `Guardando ${resultados.length === 1 ? "la talla" : `las ${resultados.length} tallas`}…`;
        await escribirJuntas(resultados, { estado: "REVISAR" }, (fila) => fila.estado === "REVISAR");
      } else if (esCambioActiva(accion.tipo)) {
        // Las que ya están como se pide no se escriben: se informan aparte.
        const pendientes = [];
        for (const r of resultados) {
          if (actuales.get(r.id).activa === def.activa) { r.resultado = "sin-cambios"; r.detalle = def.ya; }
          else pendientes.push(r);
        }
        if (pendientes.length) {
          progreso.textContent = `Guardando ${pendientes.length === 1 ? "la talla" : `las ${pendientes.length} tallas`}…`;
          await escribirJuntas(pendientes, { activa: def.activa }, (fila) => fila.activa === def.activa);
        }
      } else {
        for (let i = 0; i < resultados.length; i += 1) {
          const r = resultados[i];
          progreso.textContent = `Aplicando ${i + 1} de ${resultados.length}: ${varios ? `${r.producto.nombre} · ${r.variante.color}, ` : ""}talla ${r.talla}…`;
          let respuesta;
          try { respuesta = await llamarFuncion(accion.tipo, r.id, parametros); } catch { respuesta = { error: { status: 0 } }; }
          if (mia !== generacion) return;
          if (respuesta.error) {
            const tipo = clasificarEscritura(respuesta);
            r.motivo = tipo;
            r.resultado = tipo === "red" ? "no-confirmada" : "fallida";
            r.detalle = tipo === "red" ? "se perdió la respuesta del servidor" : textoError(tipo, respuesta);
            // Sin reintentos automáticos: tras un error de red, de sesión, de permiso o de
            // validación no se sigue con las demás (darían el mismo error o un resultado dudoso).
            if (tipo !== "otro") {
              for (const resto of resultados.slice(i + 1)) resto.detalle = "no se intentó";
              break;
            }
            continue;
          }
          const fila = Array.isArray(respuesta.data) ? respuesta.data[0] : respuesta.data;
          if (fila && fila.id === r.id && fila.estado === def.estadoEsperado) r.resultado = "aplicada";
          else { r.resultado = "no-confirmada"; r.detalle = "la respuesta no confirma el cambio"; }
        }
      }

      // Resultado no confirmado. Solo una respuesta válida de la escritura confirma qué hizo esa
      // petición. Releer la talla dice cómo está AHORA, pero no qué operación la dejó así: una
      // marca de actualización distinta puede venir de otra acción u otra cuenta, y una fila sin
      // cambios no prueba que la petición fallara (puede seguir en camino). Por eso la relectura
      // solo se muestra como «estado actual», sin convertirla en éxito ni en fracaso. No se
      // reintenta ni se escribe nada para comprobarlo.
      const sinConfirmar = resultados.filter((r) => r.resultado === "no-confirmada");
      if (sinConfirmar.length) {
        progreso.textContent = "Consultando el estado actual…";
        const despues = await leerTallasDe([...new Set(sinConfirmar.map((r) => r.variante.id))]);
        if (mia !== generacion) return;
        if (despues.error) {
          verificacionPendiente = true;
          for (const r of sinConfirmar) r.actual = { leido: false };
        } else {
          const ahora = new Map(despues.data.map((t) => [t.id, t]));
          for (const r of sinConfirmar) r.actual = { leido: true, fila: ahora.get(r.id) || null };
        }
      }

      cerrarDialogo(true);
      const sesionPerdida = resultados.some((r) => r.motivo === "sin-sesion");
      const sinPermiso = resultados.some((r) => r.motivo === "sin-permiso");
      const aplicadas = resultados.filter((r) => r.resultado === "aplicada").length;
      if (sesionPerdida) {
        generacion += 1;
        await borrarSesionLocal();
        mostrarIngreso(`Tu sesión terminó durante la operación. Se aplicó a ${aplicadas} de ${resultados.length} ${resultados.length === 1 ? "talla" : "tallas"}; revisa el historial al volver a ingresar.`);
        return;
      }
      if (sinPermiso) {
        const otraVez = await comprobarAcceso();
        if (!(await aplicarAcceso(otraVez))) return;
      }
      // El aviso informativo empieza a contar cuando la acción terminó (después de releer el catálogo).
      const avisoId = anunciarResultado({ ...resumenResultados(accion, resultados), diferir: true });
      // Selección después de la acción: con un resultado no confirmado no queda nada preparado para
      // repetir (hay que comprobar y volver a elegir). Si no, quedan seleccionadas SOLO las tallas que
      // no se aplicaron (para corregir y reintentar); las ya aplicadas nunca se repiten.
      seleccion = sinConfirmar.length ? new Set() : new Set(resultados.filter((r) => r.resultado === "fallida" || r.resultado === "no-intentada").map((r) => r.id));
      marcarOcupado(false);
      if (!verificacionPendiente) {
        await volverAlLugar(accion);
        iniciarCierreResultado(avisoId);
      } else {
        // No se pintan los estados anteriores como si siguieran vigentes.
        seleccion = new Set();
        limpiarCatalogoVisible();
        avisoTablero({
          titulo: "Comprueba el resultado antes de seguir",
          texto: "No pudimos confirmar qué se guardó. Cuando vuelva la conexión pulsa «Actualizar» para ver el estado real; hasta entonces las acciones quedan bloqueadas.",
          accion: { texto: "Actualizar", alPulsar: () => cargarCatalogo() },
          rol: "alert"
        });
        // El resultado está en el aviso fijo de abajo: recibe el foco sin mover la página.
        $("#resultado-accion").focus({ preventScroll: true });
      }
    } finally {
      // Siempre se libera, también si la sesión o el permiso se perdieron por el camino.
      marcarOcupado(false);
    }
  }

  function resumenResultados(accion, resultados) {
    const def = ACCIONES[accion.tipo];
    const sinCambios = resultados.filter((r) => r.resultado === "sin-cambios");
    const intentadas = resultados.filter((r) => r.resultado !== "sin-cambios");
    const total = intentadas.length;
    const aplicadas = intentadas.filter((r) => r.resultado === "aplicada").length;
    const sinConfirmar = intentadas.filter((r) => r.resultado === "no-confirmada");
    const sinLeer = sinConfirmar.some((r) => !r.actual?.leido);
    const varios = new Set(resultados.map((r) => r.variante.id)).size > 1;
    const primera = resultados[0];
    const quien = varios
      ? `${plural(resultados.length, "talla", "tallas")} de ${plural(accion.modelos, "modelo", "modelos")} y ${plural(accion.grupos, "color", "colores")}`
      : `${primera.producto.nombre} · ${primera.variante.color}`;
    let titulo;
    if (!total) titulo = sinCambios.length === 1 ? `La talla ${primera.talla} ${def.ya}` : `Las ${sinCambios.length} tallas ya estaban ${def.hechas}`;
    else if (sinConfirmar.length) titulo = "Resultado no confirmado";
    else if (aplicadas === total) titulo = total === 1 ? `Talla ${intentadas[0].talla} ${def.hecho}` : `${total} tallas ${def.hechas}`;
    else if (aplicadas) titulo = `Se aplicó a ${aplicadas} de ${total} tallas`;
    else titulo = "No se aplicó ningún cambio";
    // Cada resultado se identifica por modelo, color, código y talla.
    const lineas = resultados.map((r) => {
      const quienTalla = `${r.producto.nombre} · ${r.variante.color} (${r.variante.codigo}) · talla ${r.talla}`;
      if (r.resultado === "no-confirmada") return `${quienTalla}: resultado no confirmado (${r.detalle}). ${textoEstadoActual(r)}`;
      if (r.resultado === "sin-cambios") return `${quienTalla}: sin cambios (${r.detalle})`;
      const estado = { aplicada: def.hecho, fallida: "no se aplicó", "no-intentada": "no se aplicó" }[r.resultado];
      return `${quienTalla}: ${estado}${r.detalle ? ` (${r.detalle})` : ""}`;
    });
    let texto = quien;
    if (sinCambios.length && total) texto += `. ${sinCambios.length === 1 ? "1 talla ya estaba" : `${sinCambios.length} tallas ya estaban`} ${sinCambios.length === 1 ? def.hecho : def.hechas}: no se tocó.`;
    if (sinConfirmar.length) {
      texto += `. No sabemos si la petición de ${sinConfirmar.length === 1 ? `la talla ${etiquetaTalla(sinConfirmar[0], varios)}` : `las tallas ${sinConfirmar.map((r) => etiquetaTalla(r, varios)).join(", ")}`} se aplicó.`;
      texto += sinLeer
        ? " Tampoco pudimos leer el estado actual: no repitas la acción y pulsa «Actualizar» cuando vuelva la conexión."
        : " El estado actual es el que tiene ahora en el servidor, pero no indica qué operación lo produjo. No repitas la acción sin revisarlo; si hace falta, vuelve a elegir las tallas y confirma de nuevo.";
    }
    const unaOperacion = ["revisar", "activar", "desactivar"].includes(accion.tipo);
    if (aplicadas !== total && total > 1 && !unaOperacion) texto += `${sinConfirmar.length ? "" : "."} Cada talla se guardó por separado; no fue una operación única.`;
    const pendientes = intentadas.filter((r) => r.resultado === "fallida" || r.resultado === "no-intentada").length;
    if (pendientes && !sinConfirmar.length) texto += ` ${pendientes === 1 ? "La talla que no se aplicó sigue seleccionada" : `Las ${pendientes} tallas que no se aplicaron siguen seleccionadas`} para revisarla${pendientes === 1 ? "" : "s"} y reintentar; las aplicadas no se repiten.`;
    return { titulo, texto, lineas, tipo: sinConfirmar.length || aplicadas !== total ? "aviso" : "ok" };
  }

  // Describe la fila releída tal como está, sin atribuirla a la petición sin confirmar.
  function textoEstadoActual(r) {
    if (!r.actual?.leido) return "No pudimos leer su estado actual.";
    const fila = r.actual.fila;
    if (!fila) return "Estado actual: la talla ya no aparece en este color.";
    const datos = [`guardada como ${(GUARDADOS[fila.estado] || fila.estado).toLowerCase()}`];
    if (fila.origen) datos.push(`procedencia: ${ORIGENES[fila.origen] || fila.origen}`);
    if (fila.publicado_en) datos.push(`publicación original: ${fecha(fila.publicado_en)}`);
    if (fila.vigencia_desde) datos.push(`vigencia: ${fecha(fila.vigencia_desde)} → ${fecha(fila.vence_en)}`);
    if (!fila.activa) datos.push("desactivada");
    const cambio = fila.actualizado_en !== r.actualizado_en
      ? "Cambió después de la comprobación previa, pero no sabemos por qué operación."
      : "Sin cambios por ahora; la petición todavía podría aplicarse.";
    return `Estado actual: ${datos.join(" · ")}. ${cambio}`;
  }

  /* Etapa 24: «temporal» (por omisión, los de éxito o sin cambios): se retira solo a los CIERRE_AVISO_MS de terminar
     la acción. «diferir»: quien lo anuncia avisa con iniciarCierreResultado cuando la acción terminó. Devuelve la
     identidad del aviso. Los errores, los parciales y lo no confirmado (tipo «aviso») no se cierran solos. */
  function anunciarResultado({ titulo, texto = "", lineas = [], tipo = "ok", temporal = tipo === "ok", diferir = false, detalleDe = "talla" }) {
    const caja = $("#resultado-accion");
    if (caja.dataset.avisoId) cancelarCierreAviso(caja.dataset.avisoId);
    const id = nuevoIdAviso();
    caja.dataset.avisoId = id;
    caja.dataset.temporal = temporal ? "1" : "";
    caja.className = `resultado-accion es-${tipo}`;
    const cerrar = nodo("button", "boton boton-texto boton-compacto resultado-cerrar", "Cerrar aviso");
    cerrar.type = "button";
    cerrar.dataset.accion = "cerrar-resultado";
    // Etapa 19: el aviso vive fijo abajo; se mantiene compacto. Si todo salió bien, el detalle por
    // talla queda plegado; si algo falló o no se confirmó, se ve entero.
    const cabecera = nodo("div", "resultado-cabecera");
    cabecera.append(nodo("h2", "", titulo), cerrar);
    const partes = [cabecera];
    if (texto) partes.push(nodo("p", "", texto));
    if (lineas.length) {
      const lista = nodo("ul", "resultado-lineas");
      for (const l of lineas) lista.append(nodo("li", "", l));
      if (tipo === "ok") {
        const plegable = nodo("details", "resultado-detalle");
        plegable.append(nodo("summary", "", `Ver detalle por ${detalleDe} (${lineas.length})`), lista);
        partes.push(plegable);
      } else {
        partes.push(lista);
      }
    }
    caja.replaceChildren(...partes);
    caja.hidden = false;
    if (temporal && !diferir) iniciarCierreResultado(id);
    return id;
  }
  // Empieza la cuenta del aviso de resultado si sigue siendo ESE aviso, temporal y a la vista.
  function iniciarCierreResultado(id) {
    const caja = $("#resultado-accion");
    if (!id || !caja || caja.hidden || caja.dataset.avisoId !== id || caja.dataset.temporal !== "1") return;
    programarCierreAviso(id, () => retirarResultado(id));
  }
  // Retira el aviso de resultado (solo su presentación: no toca la selección, el historial ni repite nada).
  function retirarResultado(id = null) {
    const caja = $("#resultado-accion");
    if (!caja || (id !== null && caja.dataset.avisoId !== id)) return;
    if (caja.dataset.avisoId) cancelarCierreAviso(caja.dataset.avisoId);
    const conFoco = caja.contains(document.activeElement);
    caja.hidden = true;
    caja.replaceChildren();
    delete caja.dataset.avisoId;
    // El foco no se pierde: pasa a un control visible de la barra o al catálogo.
    if (conFoco) {
      const visible = (b) => b && b.getClientRects().length > 0 && !b.disabled;
      const objetivo = ["#boton-cambiar-estado", "#boton-ver-seleccion", "#boton-actualizar"].map((s) => $(s)).find(visible);
      objetivo?.focus({ preventScroll: true });
    }
  }

  // ------------------------------------------------------------------ avisos temporales (etapa 24)
  /* Los avisos informativos se retiran solos. Cada aviso tiene su identidad (data-aviso-id) y su temporizador; al
     vencer, quien lo cierra comprueba que sigue siendo ESE aviso (un temporizador antiguo no cierra uno nuevo). La
     cuenta se detiene mientras el aviso tiene el foco, el puntero encima o un detalle abierto, y mientras la pestaña
     está oculta; al terminar, vuelve a empezar. Se cancela al sustituirlo, cerrarlo a mano o terminar la sesión. */
  const CIERRE_AVISO_MS = 5000;
  let avisoSiguiente = 0;
  const avisosTemporales = new Map(); // id → { temporizador, alCerrar }
  const nuevoIdAviso = () => String((avisoSiguiente += 1));
  function avisoEnPantalla(id) { return document.querySelector(`[data-aviso-id="${id}"]`); }
  /* Qué cuenta como «en uso»: solo la interacción REAL, no el estado que el navegador deja atrás.
     - Puntero: solo un ratón o lápiz que se MOVIÓ hasta el aviso. No vale `:hover` (queda pegado tras tocar en
       pantallas táctiles y se activa sin moverse cuando el aviso aparece o se desplaza bajo un puntero quieto).
     - Foco: solo si llegó con el teclado. Tocar o hacer clic en «Ver detalle por talla» deja el foco en el resumen;
       ese foco residual no detiene la cuenta, pero quien recorre el aviso con Tab sí puede leerlo con calma.
     - Un detalle abierto y la pestaña oculta. */
  let punteroEnAviso = null;   // data-aviso-id al que un ratón o lápiz llegó moviéndose
  let ultimoPuntero = null;    // última posición real { x, y } (los eventos por cambios de diseño la repiten)
  let entradaTeclado = false;  // la última interacción fue de teclado (no puntero ni toque)
  function avisoEnUso(el) {
    if (!el) return false;
    if (document.visibilityState === "hidden") return true;
    // (Si el teclado sacó el foco de la página —p. ej., a la barra del navegador—, activeElement sigue apuntando
    // dentro del aviso, pero ya no se está leyendo: document.hasFocus() lo distingue.)
    if (entradaTeclado && document.hasFocus() && el.contains(document.activeElement)) return true;
    if (punteroEnAviso && punteroEnAviso === el.dataset.avisoId) return true;
    return Boolean(el.querySelector("details[open]"));
  }
  const avisoDe = (n) => (n instanceof Element ? n.closest("[data-aviso-id]")?.dataset.avisoId || null : null);
  function anotarPunteroEnAviso(id) {
    if (id === punteroEnAviso) return;
    punteroEnAviso = id;
    revisarAvisosTemporales();
  }
  function anotarEntrada(teclado) {
    if (teclado === entradaTeclado) return;
    entradaTeclado = teclado;
    revisarAvisosTemporales();
  }
  function escucharUsoDeAvisos() {
    // Movimiento real de ratón o lápiz: anota el aviso en el que está (o ninguno).
    document.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      if (ultimoPuntero && ultimoPuntero.x === e.clientX && ultimoPuntero.y === e.clientY) return;
      ultimoPuntero = { x: e.clientX, y: e.clientY };
      anotarPunteroEnAviso(avisoDe(e.target));
    }, { capture: true, passive: true });
    // Cambios por diseño (el aviso aparece, se mueve o se repinta bajo un puntero quieto): pueden QUITAR el uso, nunca darlo.
    document.addEventListener("pointerover", (e) => {
      if (punteroEnAviso && avisoDe(e.target) !== punteroEnAviso) anotarPunteroEnAviso(null);
    }, true);
    document.addEventListener("pointerout", (e) => { if (!e.relatedTarget) anotarPunteroEnAviso(null); }, true);
    // Tocar no deja «puntero encima»; cualquier pulsación (toque, clic) cambia la entrada a puntero.
    document.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") { ultimoPuntero = null; anotarPunteroEnAviso(null); }
      anotarEntrada(false);
    }, true);
    document.addEventListener("keydown", (e) => { if (!e.isComposing) anotarEntrada(true); }, true);
    // Foco, detalle y pestaña.
    for (const tipoEvento of ["focusin", "focusout", "visibilitychange"]) {
      document.addEventListener(tipoEvento, () => setTimeout(revisarAvisosTemporales, 0), true);
    }
    for (const tipoEvento of ["blur", "focus"]) window.addEventListener(tipoEvento, () => setTimeout(revisarAvisosTemporales, 0));
    document.addEventListener("toggle", () => revisarAvisosTemporales(), true); // «toggle» no burbujea: en captura
  }
  function programarCierreAviso(id, alCerrar) {
    cancelarCierreAviso(id);
    avisosTemporales.set(id, { temporizador: 0, alCerrar });
    revisarCierreAviso(id);
  }
  function revisarCierreAviso(id) {
    const t = avisosTemporales.get(id);
    if (!t) return;
    if (avisoEnUso(avisoEnPantalla(id))) {
      // En uso: no cuenta. Al terminar la interacción vuelve a empezar desde el principio.
      if (t.temporizador) { clearTimeout(t.temporizador); t.temporizador = 0; }
      return;
    }
    if (!t.temporizador) t.temporizador = setTimeout(() => cumplirCierreAviso(id), CIERRE_AVISO_MS);
  }
  function cumplirCierreAviso(id) {
    const t = avisosTemporales.get(id);
    if (!t) return;
    t.temporizador = 0;
    // Por si cambió justo ahora (foco, puntero, detalle): se vuelve a mirar antes de cerrar.
    if (avisoEnUso(avisoEnPantalla(id))) return;
    avisosTemporales.delete(id);
    t.alCerrar();
  }
  function cancelarCierreAviso(id) {
    const t = avisosTemporales.get(id);
    if (t?.temporizador) clearTimeout(t.temporizador);
    avisosTemporales.delete(id);
  }
  function cancelarTodosLosAvisos() { for (const id of [...avisosTemporales.keys()]) cancelarCierreAviso(id); }
  function revisarAvisosTemporales() { for (const id of [...avisosTemporales.keys()]) revisarCierreAviso(id); }

  // ------------------------------------------------------------------ historial
  /* Etapa 17: zapatillas, colores y tallas (lo que ya registra public.historial por disparador).
   * Solo lectura y solo para administradores (RLS historial_lectura_admin; además se comprueba
   * el acceso antes de cada página). Paginación por id descendente con cursor; cambiar el filtro
   * reinicia la paginación. Cada petición lleva un número: la respuesta de un filtro anterior, de
   * una sesión cerrada o de un historial ya cerrado se descarta sin pintarse. */
  const HISTORIAL_PAGINA = 25;
  const HISTORIAL_FILTROS = {
    todos: { texto: "Todos", vacio: "Todavía no hay cambios registrados.", tablas: ["productos", "variantes", "tallas"] },
    productos: { texto: "Zapatillas", vacio: "Todavía no hay cambios de zapatillas registrados.", tablas: ["productos"] },
    variantes: { texto: "Colores", vacio: "Todavía no hay cambios de colores registrados.", tablas: ["variantes"] },
    tallas: { texto: "Tallas", vacio: "Todavía no hay cambios de tallas registrados.", tablas: ["tallas"] }
  };
  const TIPO_FILA = { productos: "Zapatilla", variantes: "Color", tallas: "Talla" };
  const PUBLICO_TEXTO = { hombre: "Hombre", dama: "Dama", unisex: "Unisex" };
  const SEGMENTO_TEXTO = { hombre: "hombre", mujer: "mujer" };
  let historialFiltro = "todos";
  let historialPeticion = 0;        // sube con cada petición: solo se pinta la respuesta de la última
  let nombresAdmin = new Map();     // user_id → nombre de la administración (si se puede leer)

  const siNo = (v) => (v ? "sí" : "no");
  const textoPublico = (v) => (v ? PUBLICO_TEXTO[v] || String(v) : "sin clasificar");
  const textoPrecio = (v) => (Number(v) > 0 ? pesos.format(Number(v)) : "por confirmar");
  const textoAnterior = (v) => (Number(v) > 0 ? pesos.format(Number(v)) : "sin precio anterior");
  const textoVacio = (v) => (v === null || v === undefined || v === "" ? "—" : String(v));
  const recortar = (texto, max = 80) => (String(texto).length > max ? `${String(texto).slice(0, max - 1)}…` : String(texto));

  // Campos que se describen con su valor anterior y el nuevo. Los internos (versión, operación,
  // marcas de tiempo, claves inmutables) no se muestran: no son decisiones de la persona.
  const CAMPOS = {
    productos: {
      nombre: ["Modelo", textoVacio], marca: ["Marca", textoVacio], categoria: ["Categoría", textoVacio],
      codigo_interno: ["Código", textoVacio], referencia_proveedor: ["Referencia del proveedor", textoVacio],
      segmento: ["Tabla de la guía de tallas", (v) => SEGMENTO_TEXTO[v] || (v ? String(v) : "sin indicar")],
      publico: ["Público", textoPublico], destacado: ["Destacada", siNo], nuevo_ingreso: ["Nuevo ingreso", siNo],
      orden: ["Orden", textoVacio]
    },
    variantes: {
      color: ["Color", textoVacio], codigo_variante: ["Código del color", textoVacio],
      referencia_variante: ["Referencia del proveedor", textoVacio], precio: ["Precio", textoPrecio],
      precio_anterior: ["Precio anterior", textoAnterior], muestra_color: ["Muestra", (v) => (v ? String(v).toUpperCase() : "sin muestra")],
      orden: ["Orden", textoVacio]
    },
    tallas: {}
  };
  const INTERNOS = new Set(["id", "version", "ultima_operacion", "actualizado_en", "creado_en", "clave_catalogo", "clave_legado", "id_legado",
    "producto_id", "variante_id", "registrado_en", "vence_en", "estado_migrado"]);

  function describirTalla(h, antes, ahora, cambios) {
    if (h.operacion === "INSERT") return [`Talla ${ahora.talla} registrada como ${(GUARDADOS[ahora.estado] || ahora.estado || "").toLowerCase()}${ahora.activa === false ? " (desactivada)" : ""}`];
    const partes = [];
    if (cambios.has("estado")) partes.push(`Estado: ${GUARDADOS[antes.estado] || antes.estado} → ${GUARDADOS[ahora.estado] || ahora.estado}`);
    if (ahora.estado === "CONFIRMADA" && (cambios.has("vigencia_desde") || cambios.has("vigencia_horas"))) {
      partes.push(`Vigencia: desde ${fecha(ahora.vigencia_desde)} por ${ahora.vigencia_horas} h (${ORIGENES[ahora.origen] || ahora.origen})`);
    } else if (cambios.has("vigencia_horas")) partes.push(`Horas de vigencia: ${antes.vigencia_horas} → ${ahora.vigencia_horas}`);
    if (cambios.has("activa")) partes.push(ahora.activa ? "Reactivada" : "Desactivada");
    if (cambios.has("nota")) partes.push(ahora.nota ? `Nota: «${recortar(ahora.nota)}»` : "Nota borrada");
    if (cambios.has("talla")) partes.push(`Etiqueta: ${antes.talla} → ${ahora.talla}`);
    if (cambios.has("publicado_en") && !cambios.has("vigencia_desde")) partes.push(`Publicación original: ${fecha(antes.publicado_en)} → ${fecha(ahora.publicado_en)}`);
    return partes;
  }

  function describirCambio(h) {
    const antes = h.fila_anterior || {};
    const ahora = h.fila_nueva || {};
    const cambios = new Set(h.cambios || []);
    if (h.operacion === "DELETE") return [`${TIPO_FILA[h.tabla] || "Registro"} eliminado por mantenimiento`];
    if (h.tabla === "tallas") {
      const partes = describirTalla(h, antes, ahora, cambios);
      return partes.length ? partes : ["Otros datos internos actualizados"];
    }
    if (h.operacion === "INSERT") {
      if (h.tabla === "productos") {
        return [`Zapatilla creada: ${[ahora.marca, ahora.categoria].filter(Boolean).join(" · ")}`,
          `Público: ${textoPublico(ahora.publico)}`, ahora.activo ? "Publicada en la tienda" : "Oculta en la tienda"];
      }
      return [`Color agregado: ${ahora.color} (${ahora.codigo_variante})`, `Precio: ${textoPrecio(ahora.precio)}`,
        ahora.activa === false ? "Oculto en la tienda" : "Visible en la tienda"];
    }
    const partes = [];
    if (h.tabla === "productos") {
      if (cambios.has("activo")) partes.push(ahora.activo ? "Publicada en la tienda" : "Oculta en la tienda");
      if (cambios.has("retirado_en")) partes.push(ahora.retirado_en ? "Retirada del catálogo" : "Restaurada (sigue oculta)");
      if (cambios.has("descripcion")) partes.push(ahora.descripcion ? "Descripción actualizada" : "Descripción borrada");
    }
    if (h.tabla === "variantes" && cambios.has("activa")) partes.push(ahora.activa ? "Color visible en la tienda" : "Color oculto en la tienda");
    const campos = CAMPOS[h.tabla] || {};
    for (const [clave, [etiqueta, formato]] of Object.entries(campos)) {
      if (cambios.has(clave)) partes.push(`${etiqueta}: ${recortar(formato(antes[clave]))} → ${recortar(formato(ahora[clave]))}`);
    }
    const otros = [...cambios].filter((c) => !INTERNOS.has(c) && !(c in campos) && !["activo", "retirado_en", "descripcion", "activa"].includes(c));
    if (otros.length) partes.push(`Otros datos actualizados (${otros.join(", ")})`);
    if (!partes.length) {
      // Un guardado del panel siempre sube la versión de la zapatilla; si nada más cambió en ella,
      // lo que cambió está en sus colores o tallas (mismo «lote»).
      partes.push(h.tabla === "productos" && cambios.has("version")
        ? "Guardada desde el panel sin cambios en sus datos (lo que cambió está en sus colores o tallas, en la misma operación)"
        : "Datos internos actualizados");
    }
    return partes;
  }

  function autorDe(h) {
    if (!h.autor) return "Sistema o mantenimiento";
    if (usuarioActual && h.autor === usuarioActual.id) return "Tú";
    const nombre = nombresAdmin.get(h.autor);
    return nombre ? `${nombre} (${String(h.autor).slice(0, 8)})` : `Otra cuenta (${String(h.autor).slice(0, 8)})`;
  }

  // Qué zapatilla, color o talla se afectó: primero con el tablero actual; si el registro ya no
  // está en él, con los datos guardados en el propio evento.
  function ubicacionDe(h) {
    const fila = h.fila_nueva || h.fila_anterior || {};
    const zapatilla = (id) => catalogo.find((p) => p.id === id);
    const color = (id) => {
      for (const p of catalogo) { const v = p.variantes.find((x) => x.id === id); if (v) return { p, v }; }
      return null;
    };
    if (h.tabla === "productos") {
      const p = zapatilla(h.fila_id);
      if (p) return `${p.nombre} (${p.codigo_interno})`;
      return `${fila.nombre || "Zapatilla"}${fila.codigo_interno ? ` (${fila.codigo_interno})` : ""} · ya no está en el tablero`;
    }
    if (h.tabla === "variantes") {
      const encontrado = color(h.fila_id);
      if (encontrado) return `${encontrado.p.nombre} · ${encontrado.v.color} (${encontrado.v.codigo_variante})`;
      const p = zapatilla(fila.producto_id);
      return `${p ? `${p.nombre} · ` : ""}${fila.color || "Color"}${fila.codigo_variante ? ` (${fila.codigo_variante})` : ""}${p ? "" : " · ya no está en el tablero"}`;
    }
    for (const p of catalogo) for (const v of p.variantes) {
      const t = v.tallas.find((x) => x.id === h.fila_id);
      if (t) return `${p.nombre} · ${v.color || v.codigo_variante} · talla ${t.talla}`;
    }
    const encontrado = color(fila.variante_id);
    if (encontrado) return `${encontrado.p.nombre} · ${encontrado.v.color} · talla ${fila.talla}`;
    return fila.talla ? `Talla ${fila.talla} · su color ya no está en el tablero` : "Talla que ya no está en el tablero";
  }

  function pintarFiltrosHistorial() {
    document.querySelectorAll("#historial [data-historial-filtro]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.historialFiltro === historialFiltro));
    });
  }

  async function alternarHistorial() {
    const seccion = $("#historial");
    const abrir = seccion.hidden;
    seccion.hidden = !abrir;
    $("#boton-historial").setAttribute("aria-expanded", String(abrir));
    if (abrir) await cargarHistorial(true);
    else historialPeticion += 1; // lo que llegue tarde ya no se pinta
  }

  function elegirFiltroHistorial(id) {
    if (!HISTORIAL_FILTROS[id] || id === historialFiltro) return;
    historialFiltro = id;
    pintarFiltrosHistorial();
    cargarHistorial(true);
  }

  async function leerNombresAdmin() {
    try {
      const r = await cliente.from("administradores").select("user_id,nombre");
      if (!r.error) nombresAdmin = new Map((r.data || []).filter((a) => a.nombre).map((a) => [a.user_id, a.nombre]));
    } catch { /* sin nombres: se muestra el identificador abreviado */ }
  }

  function itemHistorial(h, anterior) {
    const item = nodo("li", "historial-item");
    item.dataset.tabla = h.tabla;
    item.dataset.id = String(h.id);
    if (h.lote) item.dataset.lote = h.lote;
    const mismoLote = Boolean(h.lote) && anterior?.dataset.lote === h.lote;
    if (mismoLote) item.classList.add("historial-mismo-lote");
    const meta = nodo("p", "historial-meta");
    const cuando = nodo("time", "historial-fecha", fecha(h.ocurrido_en));
    cuando.dateTime = h.ocurrido_en;
    meta.append(nodo("span", "historial-tipo", TIPO_FILA[h.tabla] || h.tabla), cuando, nodo("span", "historial-quien", autorDe(h)));
    if (h.lote) {
      const lote = nodo("span", "historial-lote", mismoLote ? "misma operación" : `operación ${String(h.lote).slice(0, 8)}`);
      lote.title = `Identificador de la operación: ${h.lote}`;
      meta.append(lote);
    }
    const cambios = nodo("ul", "historial-cambios");
    for (const texto of describirCambio(h)) cambios.append(nodo("li", "", texto));
    item.append(meta, nodo("strong", "historial-donde", ubicacionDe(h)), cambios);
    return item;
  }

  async function cargarHistorial(reiniciar) {
    const mia = generacion;
    const peticion = ++historialPeticion;
    const filtroPedido = historialFiltro;
    const vigente = () => mia === generacion && peticion === historialPeticion && !$("#historial").hidden;
    const lista = $("#historial-lista");
    const estado = $("#historial-estado");
    const mas = $("#historial-mas");
    if (reiniciar) { lista.replaceChildren(); historialCursor = null; }
    const cursor = historialCursor;
    mas.hidden = true;
    estado.textContent = "Cargando historial…";
    $("#historial").setAttribute("aria-busy", "true");
    try {
      const acceso = await comprobarAcceso();
      if (mia !== generacion) return;
      if (!(await aplicarAcceso(acceso))) return;
      if (!vigente()) return;
      if (reiniciar) await leerNombresAdmin();
      if (!vigente()) return;
      let consulta = cliente.from("historial")
        .select("id,tabla,fila_id,operacion,cambios,fila_anterior,fila_nueva,autor,lote,ocurrido_en")
        .in("tabla", HISTORIAL_FILTROS[filtroPedido].tablas)
        .order("id", { ascending: false }).limit(HISTORIAL_PAGINA);
      if (cursor) consulta = consulta.lt("id", cursor);
      let r;
      try { r = await consulta; } catch { r = { error: { status: 0 } }; }
      if (!vigente()) return;
      if (r.error) {
        if (clasificar(r.error) === "sin-sesion") { await aplicarAcceso({ estado: "sin-sesion" }); return; }
        estado.textContent = "No pudimos cargar el historial. Revisa tu conexión e inténtalo de nuevo.";
        mas.hidden = !cursor; // si ya había páginas, se puede volver a pedir la siguiente
        return;
      }
      const filas = r.data || [];
      for (const h of filas) lista.append(itemHistorial(h, lista.lastElementChild));
      if (filas.length) historialCursor = filas[filas.length - 1].id;
      mas.hidden = filas.length < HISTORIAL_PAGINA;
      const n = lista.children.length;
      const filtro = HISTORIAL_FILTROS[filtroPedido];
      estado.textContent = n
        ? `${n} ${n === 1 ? "cambio" : "cambios"}${filtroPedido === "todos" ? "" : ` (${filtro.texto.toLowerCase()})`}, del más reciente al más antiguo. Hora de Colombia.`
        : filtro.vacio;
    } finally {
      if (peticion === historialPeticion) $("#historial").removeAttribute("aria-busy");
    }
  }

  // ------------------------------------------------------------- exportar (17)
  /* CSV del inventario COMPLETO (también lo oculto y lo retirado): una fila por color y talla; un
   * modelo sin colores o un color sin tallas da una fila con esas columnas vacías. UTF-8 con BOM y
   * punto y coma, para que Excel en español lo abra bien. Se comprueba el acceso y se reutilizan
   * las lecturas paginadas del tablero: si cualquier página falla, no se descarga nada. */
  const ESTADO_ZAPATILLA = (p) => (p.retirado_en ? "Retirada" : p.activo ? "Publicada" : "Oculta");
  const DISPONIBILIDAD_TIENDA = { DISPONIBLE: "Disponible", POR_REVISAR: "Por revisar", AGOTADO: "Agotada", OCULTA: "No visible en la tienda" };
  const COLUMNAS_CSV = [
    "Código zapatilla", "Modelo", "Marca", "Categoría", "Público", "Referencia proveedor", "Estado en la tienda",
    "Código color", "Color", "Referencia proveedor color", "Color visible", "Precio (COP)", "Precio anterior (COP)",
    "Talla EU", "Talla activa", "Disponibilidad guardada", "Disponibilidad en la tienda", "Procedencia",
    "Vigencia desde (hora Colombia)", "Vence (hora Colombia)", "Vigencia (horas)"
  ];
  const formatoFechaCsv = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const fechaCsv = (iso) => (iso ? formatoFechaCsv.format(new Date(iso)).replace(",", "") : "");
  let exportando = false;

  // Una celda de texto: protegida contra fórmulas de hoja de cálculo y escapada.
  function celdaCsv(valor, { numero = false } = {}) {
    let texto = valor === null || valor === undefined ? "" : String(valor);
    if (!numero && /^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
    return /[";\r\n]/.test(texto) || /^\s|\s$/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
  }

  function filasCsv(productos) {
    const filas = [];
    for (const p of productos) {
      const base = [p.codigo_interno, p.nombre, p.marca, p.categoria, p.publico ? PUBLICO_TEXTO[p.publico] || p.publico : "Sin clasificar",
        p.referencia_proveedor || "", ESTADO_ZAPATILLA(p)].map((v) => celdaCsv(v));
      if (!p.variantes.length) { filas.push([...base, ...Array(COLUMNAS_CSV.length - base.length).fill("")]); continue; }
      for (const v of p.variantes) {
        const color = [celdaCsv(v.codigo_variante), celdaCsv(v.color), celdaCsv(v.referencia_variante || ""), celdaCsv(v.activa ? "Sí" : "No"),
          celdaCsv(v.precio ?? 0, { numero: true }), celdaCsv(Number(v.precio_anterior) > 0 ? v.precio_anterior : "", { numero: true })];
        if (!v.tallas.length) { filas.push([...base, ...color, ...Array(COLUMNAS_CSV.length - base.length - color.length).fill("")]); continue; }
        for (const t of v.tallas) {
          filas.push([...base, ...color, celdaCsv(t.talla), celdaCsv(t.activa ? "Sí" : "No"), celdaCsv(GUARDADOS[t.estado] || t.estado),
            celdaCsv(DISPONIBILIDAD_TIENDA[t.efectivo] || t.efectivo), celdaCsv(ORIGENES[t.origen] || t.origen || ""),
            celdaCsv(fechaCsv(t.vigencia_desde)), celdaCsv(fechaCsv(t.vence_en)), celdaCsv(t.vigencia_desde ? t.vigencia_horas : "", { numero: true })]);
        }
      }
    }
    return filas;
  }

  function descargarCsv(nombre, filas) {
    const texto = [COLUMNAS_CSV.map((c) => celdaCsv(c)), ...filas].map((f) => f.join(";")).join("\r\n") + "\r\n";
    const blob = new Blob(["﻿", texto], { type: "text/csv;charset=utf-8" });
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(blob);
    enlace.download = nombre;
    enlace.hidden = true;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 60000);
  }

  async function exportarCatalogo() {
    if (ocupado || exportando) return;
    const mia = generacion;
    const boton = $("#boton-exportar");
    exportando = true;
    boton.disabled = true;
    boton.setAttribute("aria-busy", "true");
    boton.textContent = "Exportando…";
    try {
      const acceso = await comprobarAcceso();
      if (mia !== generacion) return;
      if (!(await aplicarAcceso(acceso))) return;
      const respuestas = await Promise.all([
        leerPaginado(() => cliente.from("productos")
          .select("id,codigo_interno,referencia_proveedor,nombre,marca,categoria,publico,activo,orden,retirado_en," +
                  "variantes(id,codigo_variante,color,referencia_variante,precio,precio_anterior,activa,orden)")
          .order("orden").order("codigo_interno").order("id")),
        leerPaginado(() => cliente.rpc("fn_admin_tallas").select(COLUMNAS_TALLA).order("variante_id").order("id")),
        leerPaginado(() => cliente.from("catalogo_publico").select("codigoInterno,variantes").order("orden").order("codigoInterno"))
      ]);
      if (mia !== generacion) return;
      const fallo = respuestas.find((r) => r.error);
      if (fallo) {
        if (clasificar(fallo.error) === "sin-sesion") { await aplicarAcceso({ estado: "sin-sesion" }); return; }
        anunciarResultado({ titulo: "No se pudo exportar el catálogo", texto: "Falló la lectura de una de las páginas del inventario. No se descargó ningún archivo para no entregar un catálogo incompleto. Revisa tu conexión e inténtalo de nuevo.", tipo: "aviso" });
        return;
      }
      const productos = preparar(respuestas[0].data, respuestas[1].data, respuestas[2].data);
      const filas = filasCsv(productos);
      const nombre = `gama-talla-catalogo-${hoyEnColombia()}.csv`;
      descargarCsv(nombre, filas);
      const colores = productos.reduce((n, p) => n + p.variantes.length, 0);
      const tallas = productos.reduce((n, p) => n + p.variantes.reduce((m, v) => m + v.tallas.length, 0), 0);
      anunciarResultado({
        titulo: "Catálogo exportado",
        texto: `${nombre}: ${filas.length} ${filas.length === 1 ? "fila" : "filas"} con ${productos.length} ${productos.length === 1 ? "zapatilla" : "zapatillas"}, ${colores} ${colores === 1 ? "color" : "colores"} y ${tallas} ${tallas === 1 ? "talla" : "tallas"}, incluidas las ocultas y retiradas.`,
        tipo: "ok"
      });
    } finally {
      exportando = false;
      boton.disabled = ocupado;
      boton.removeAttribute("aria-busy");
      boton.textContent = "Exportar catálogo";
    }
  }

  // ------------------------------------------------------- puente con el editor
  function abrirEditor(productoId, disparador = null) {
    if (!window.GamaTallaEditor) {
      anunciarResultado({ titulo: "El editor no se pudo cargar", texto: "Recarga la página.", tipo: "aviso" });
      return;
    }
    quitarSeleccion();
    window.GamaTallaEditor.abrir(productoId, disparador);
  }

  // Lo mínimo que necesita editor.js; la sesión, el acceso y la recarga siguen siendo de aquí.
  window.GamaTallaPanel = Object.freeze({
    cliente: () => cliente,
    configuracion: () => configuracionPanel,
    // Etapa 20: UUID del administrador con sesión (solo el identificador; nunca el token). El importador
    // separa sus borradores locales por proyecto y usuario.
    usuario: () => (usuarioActual?.id ? { id: usuarioActual.id } : null),
    comprobarAcceso,
    aplicarAcceso,
    generacion: () => generacion,
    ocupado: () => ocupado,
    recargar: () => cargarCatalogo({ conservarPosicion: true }),
    anunciar: anunciarResultado,
    productos: () => catalogo,
    catalogoLeido: () => catalogoLeido,
    vigenciaPredeterminada: () => vigenciaPredeterminada,
    fecha,
    valorTalla
  });

  // ------------------------------------------------------------------- arranque
  async function arrancar() {
    const configuracion = leerConfiguracion();
    if (!configuracion || !window.supabase?.createClient) { mostrar("configuracion"); return; }
    configuracionPanel = configuracion;
    cliente = window.supabase.createClient(configuracion.url, configuracion.clave, {
      auth: { storageKey: CLAVE_SESION, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });

    // Si Auth cierra la sesión (otra pestaña, token revocado), los datos desaparecen. La lógica
    // va fuera del callback: dentro de él no deben esperarse otras llamadas de Auth.
    cliente.auth.onAuthStateChange((evento) => {
      if (evento === "SIGNED_OUT" && !cierreLocal && document.body.dataset.vista !== "ingreso") {
        setTimeout(() => { generacion += 1; mostrarIngreso("Tu sesión terminó. Vuelve a ingresar."); }, 0);
      }
    });

    $("#formulario-ingreso").addEventListener("submit", ingresar);
    $("#boton-ver-clave").addEventListener("click", alternarClave);
    $("#boton-ver-clave").setAttribute("aria-label", "Mostrar contraseña");
    $("#formulario-buscar").addEventListener("submit", (e) => e.preventDefault());
    $("#buscar").addEventListener("input", () => programarBusqueda(120));
    // Etapa 19: una pulsación en curso (puntero abajo, o Espacio, que activa al soltar) retrasa el
    // repintado de la búsqueda hasta soltar; así el control pulsado no se sustituye a mitad del clic.
    document.addEventListener("pointerdown", () => { pulsando = true; }, true);
    for (const tipo of ["pointerup", "pointercancel"]) window.addEventListener(tipo, () => { pulsando = false; }, true);
    document.addEventListener("keydown", (e) => { if (e.key === " " && e.target.closest?.("#lista-productos button")) pulsando = true; }, true);
    window.addEventListener("keyup", (e) => { if (e.key === " ") pulsando = false; }, true);
    window.addEventListener("blur", () => { pulsando = false; });
    $("#formulario-accion").addEventListener("submit", ejecutarAccion);
    // Mientras se aplica un cambio, el diálogo no se cierra con Escape.
    $("#dialogo-accion").addEventListener("cancel", (e) => { if (ocupado) e.preventDefault(); });
    $("#dialogo-accion").addEventListener("close", () => {
      if (ocupado) return;
      const abierta = accionAbierta;
      accionAbierta = null;
      if (abierta && !abierta.ejecutada) alCancelarAccion(abierta);
    });
    // Etapa 19: tocar o pulsar fuera del menú «Seleccionar tallas» lo cierra (sin mover el foco). Con
    // «pointerdown» y no «click»: en Safari de iOS tocar una zona no interactiva no genera «click».
    document.addEventListener("pointerdown", (e) => {
      if (menuTallas && !menuTallas.panel.contains(e.target) && !menuTallas.boton.contains(e.target)) cerrarMenuTallas();
      if (menuModelos && !menuModelos.panel.contains(e.target) && !menuModelos.boton.contains(e.target)) cerrarMenuModelos();
    });
    document.addEventListener("click", (e) => {
      const talla = e.target.closest("#lista-productos .talla[data-talla-id]");
      if (talla) { alternarTalla(talla); return; }
      const abrirMenu = e.target.closest("#lista-productos [data-menu-tallas]");
      if (abrirMenu) {
        if (menuTallas?.boton === abrirMenu) cerrarMenuTallas({ enfocar: true });
        else abrirMenuTallas(abrirMenu);
        return;
      }
      const opcion = e.target.closest(".menu-tallas-panel [data-opcion-tallas]");
      if (opcion) { elegirOpcionTallas(opcion); return; }
      // Etapa 26: «Acciones de modelos» (junto a «Seleccionar tallas visibles»), su propio menú flotante.
      const abrirMenuModelosBoton = e.target.closest("[data-menu-modelos]");
      if (abrirMenuModelosBoton) {
        if (menuModelos?.boton === abrirMenuModelosBoton) cerrarMenuModelos({ enfocar: true });
        else abrirMenuModelos(abrirMenuModelosBoton);
        return;
      }
      const opcionModelos = e.target.closest(".menu-modelos-panel [data-accion-modelos]");
      if (opcionModelos) { elegirAccionModelos(opcionModelos); return; }
      const botonFiltro = e.target.closest("#filtros [data-filtro]");
      if (botonFiltro) { if (!ocupado) { filtro = botonFiltro.dataset.filtro; pintarCatalogo(); } return; }
      const accion = e.target.closest("[data-accion]")?.dataset.accion;
      if (accion === "salir") { if (!ocupado) salir(); }
      else if (accion === "reintentar") entrar();
      else if (accion === "actualizar") { if (!ocupado) cargarCatalogo({ conservarPosicion: true }); }
      else if (accion === "historial") { if (!ocupado) alternarHistorial(); }
      else if (accion === "historial-mas") { if (!ocupado) cargarHistorial(false); }
      else if (accion === "historial-filtro") { if (!ocupado) elegirFiltroHistorial(e.target.closest("[data-historial-filtro]").dataset.historialFiltro); }
      else if (accion === "exportar") { if (!ocupado) exportarCatalogo(); }
      else if (accion === "estado-producto") { const b = e.target.closest("[data-accion]"); if (!b.disabled) ejecutarEstado(b.dataset.productoId); }
      else if (accion === "estado-comprobar") { const b = e.target.closest("[data-accion]"); if (!b.disabled) ejecutarEstado(b.dataset.productoId, "comprobar"); }
      else if (accion === "estado-reintentar") { const b = e.target.closest("[data-accion]"); if (!b.disabled) ejecutarEstado(b.dataset.productoId, "reintentar"); }
      else if (accion === "cerrar-aviso-producto") {
        const id = e.target.closest("[data-accion]").dataset.productoId;
        const previo = avisosProducto.get(id);
        if (previo?.id) cancelarCierreAviso(previo.id);
        avisosProducto.delete(id);
        pintarAvisoEn(id);
        tarjetaEnLista(id)?.querySelector('[data-accion="estado-producto"]:not(:disabled)')?.focus({ preventScroll: true });
      }
      else if (accion in ACCIONES) abrirAccion(accion, e.target.closest("[data-accion]"));
      else if (accion === "deseleccionar") { if (!ocupado) quitarSeleccion(); }
      else if (accion === "seleccionar-visibles") seleccionarVisibles();
      else if (accion === "ver-seleccion") { if (!ocupado) abrirPanelBarra("seleccion"); }
      else if (accion === "cambiar-estado") { if (!ocupado) abrirPanelBarra("acciones"); }
      else if (accion === "cerrar-acciones") cerrarPanelBarra({ enfocar: true });
      else if (accion === "ir-al-color") irAlColor(e.target.closest("[data-variante-id]").dataset.varianteId);
      else if (accion === "cancelar-dialogo") cerrarDialogo();
      else if (accion === "cerrar-resultado") retirarResultado();
      else if (accion === "nuevo-producto") { if (!ocupado) abrirEditor(null, e.target.closest("[data-accion]")); }
      else if (accion === "importar-whatsapp") {
        if (ocupado) return;
        if (!window.GamaTallaImportador) { anunciarResultado({ titulo: "El importador no se pudo cargar", texto: "Recarga la página.", tipo: "aviso" }); return; }
        quitarSeleccion();
        window.GamaTallaImportador.abrir(e.target.closest("[data-accion]"));
      }
      else if (accion === "editar-producto") { const b = e.target.closest("[data-producto-id]"); if (!ocupado) abrirEditor(b.dataset.productoId, b); }
    });
    // Etapa 24: la cuenta de los avisos temporales se detiene con la interacción real (teclado dentro, ratón que se
    // movió hasta el aviso), un detalle abierto o la pestaña oculta. Ver escucharUsoDeAvisos.
    escucharUsoDeAvisos();
    // Etapa 19: teclado del menú por modelo y de los plegables de la barra.
    document.addEventListener("keydown", (e) => {

      const boton = e.target.closest?.("#lista-productos [data-menu-tallas]");
      if (boton && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        abrirMenuTallas(boton, e.key === "ArrowUp" ? "ultima" : "primera");
        return;
      }
      if (menuTallas && menuTallas.panel.contains(e.target)) { teclaMenuTallas(e); return; }
      // Etapa 26: teclado del menú «Acciones de modelos».
      if (e.target.closest?.("[data-menu-modelos]") && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        abrirMenuModelos(e.target.closest("[data-menu-modelos]"));
        return;
      }
      if (menuModelos && menuModelos.panel.contains(e.target)) { teclaMenuModelos(e); return; }
      if (e.key === "Escape" && panelBarra && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        cerrarPanelBarra({ enfocar: true });
      }
    });
    // Si el foco sale del menú (Tab, clic en otro sitio), el menú se cierra.
    document.addEventListener("focusout", (e) => {
      if (!menuTallas || !menuTallas.panel.contains(e.target)) return;
      const hacia = e.relatedTarget;
      if (hacia && (menuTallas.panel.contains(hacia) || menuTallas.boton === hacia)) return;
      if (hacia) cerrarMenuTallas();
    });
    vigilarDock();
    document.addEventListener("visibilitychange", revisarAlVolver);
    window.addEventListener("focus", revisarAlVolver);

    let habiaSesion = false;
    try { habiaSesion = Boolean(localStorage.getItem(CLAVE_SESION)); } catch { /* sin almacenamiento */ }
    let sesion = null;
    try {
      const { data } = await cliente.auth.getSession();
      sesion = data?.session || null;
    } catch { sesion = null; }
    if (!sesion) {
      mostrarIngreso(habiaSesion ? "Tu sesión terminó. Vuelve a ingresar." : "");
      return;
    }
    await entrar();
  }

  /* 16.3: filtros y leyenda plegables solo en celular. Desde 768 px se abren y su resumen se oculta
     (CSS), así el escritorio se ve como antes. En celular empiezan plegados. */
  function prepararPlegables() {
    const escritorio = window.matchMedia("(min-width: 768px)");
    const aplicar = () => document.querySelectorAll("[data-plegable]").forEach((d) => { d.open = escritorio.matches; });
    aplicar();
    escritorio.addEventListener("change", aplicar);
  }

  document.addEventListener("DOMContentLoaded", () => { prepararPlegables(); arrancar(); });
})();
