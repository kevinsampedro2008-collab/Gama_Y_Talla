/* Gama & Talla · Paquete estático para Netlify (y cualquier hosting estático).
 *
 *   node scripts/preparar-publicacion.mjs [--salida dist] [--raiz .]
 *
 * Lee TRES variables del entorno de compilación (nunca se imprimen sus valores):
 *   SUPABASE_URL              https://<referencia>.supabase.co del proyecto aprobado
 *   SUPABASE_PUBLISHABLE_KEY  clave publicable (sb_publishable_…); jamás una secreta
 *   WHATSAPP_COMERCIAL        número comercial con prefijo de país (p. ej. 57…); no el provisional
 *
 * Qué hace
 *   1. Valida las variables. Si falta o es inválida alguna, nombra la variable a corregir y termina
 *      con código 1 sin escribir nada.
 *   2. Copia, con una LISTA EXPLÍCITA, solo lo necesario de «/» y «/admin/». Quedan fuera los
 *      ejemplos (data/productos.json, data/pruebas, fotos de ejemplo salvo las tres de la portada),
 *      las pruebas, los respaldos, las migraciones, los .env y las configuraciones locales.
 *   3. Genera dist/config.js y dist/admin/config.js con los objetos que ya usan la tienda y el panel
 *      (en producción: sin catálogo de demostración, sin «?datos-prueba»).
 *   4. Da nombres con HASH DE CONTENIDO a los tres .glb optimizados de la intro, a los dos pósteres
 *      WebP y a los dos vídeos MP4 de respaldo, y actualiza la referencia en assets/js/catalog-intro.js.
 *      Mismos bytes → misma URL; bytes distintos → URL nueva. Los vídeos ya vienen generados
 *      (scripts/generar-video-intro.mjs, en local): aquí solo se copian; no se renderiza ni se usa FFmpeg.
 *   5. Genera dist/_headers: «immutable» de un año SOLO para esos archivos versionados, revalidación
 *      del HTML y «no-store» para los config.js generados; y dist/_redirects (/admin → /admin/).
 *   6. Verifica el paquete: toda ruta assets/… que cargan el HTML, el CSS y el JS existe (salvo las
 *      de ejemplo, que en producción no se piden), cada archivo versionado de _headers existe y los
 *      vídeos son MP4 con el índice al principio (reproducción progresiva) y sin pista de audio.
 *
 * Sin dependencias: solo Node.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MARCA = '.gama-talla-dist';
const NUMERO_PROVISIONAL = '573000000000';
const PROYECTO_APROBADO = process.env.GT_PROYECTO_PERMITIDO || 'mwhiusocfdwzxnzenfsz'; // gama-talla-dev
const INMUTABLE = 'public, max-age=31536000, immutable';

// ---------------------------------------------------------------- lista explícita de archivos
const ARCHIVOS = [
  'index.html', 'styles.css', 'app.js', 'favicon.svg', 'assets/js/precios.js', 'assets/js/resumen-pedido.js',
  'pedido/index.html', 'pedido/pedido.css', 'pedido/pedido.js',
  'data/guias-tallas.json',
  'privacidad/index.html', 'privacidad/privacidad.css',
  'assets/css/catalog-intro.css',
  'assets/js/catalog-intro.js', 'assets/js/catalog-intro-escena.js',
  'assets/images/branding/placeholder.svg',
  'assets/images/pagos/nequi-icono.png', 'assets/images/pagos/bancolombia-icono.svg',
  // Fotos de la portada (las tres que usa index.html y la de la vista previa al compartir).
  'assets/images/productos/editadas/zapatilla_48.webp', 'assets/images/productos/editadas/zapatilla_24.webp', 'assets/images/productos/editadas/zapatilla_11.webp',
  // Etapa 26: guías de tallas del proveedor (Hombre y Dama), dentro de la guía de tallas; se piden al abrirla.
  'assets/images/guias/proveedor-hombre.webp', 'assets/images/guias/proveedor-dama.webp',
  'admin/index.html', 'admin/admin.css', 'admin/admin.js', 'admin/editor.js', 'admin/fotos.js',
  // Etapa 18: lectura de las publicaciones del proveedor e importador por lotes.
  'admin/texto-proveedor.js', 'admin/importador.js',
  // Etapa 20: separar varias publicaciones y borradores/perfiles locales del importador.
  'admin/separar-publicaciones.js', 'admin/borradores.js', 'admin/categorias.js',
  // Etapa 21: lectura de catálogos PDF del proveedor (PDF.js se carga solo al usarla).
  'admin/catalogo-pdf.js',
  // Etapa 23: reconocer el inventario y comparar entregas.
  'admin/inventario.js', 'admin/novedades.js',
  // Etapa 24: exportación de WhatsApp (ZIP, carpeta o TXT con sus archivos). Sin dependencias.
  'admin/leer-zip.js', 'admin/exportacion-chat.js', 'admin/importar-chat.js', 'admin/plazo.js',
  // Etapa 24: desplazamiento rápido de las ventanas largas y «Sugerir colores» del lote.
  'admin/desplazamiento.js', 'admin/sugerir-colores.js', 'admin/visor-foto.js',
  // Etapa 26: «Leer una captura» (OCR en el navegador con Tesseract.js, que se carga solo al usarla).
  'admin/leer-captura.js', 'admin/fotos-webp.worker.mjs'
];
// Carpetas completas: el SDK del panel y three.js (con Draco), que la escena importa por import map.
// Etapa 21: PDF.js fijado (pdf.min.mjs, su worker, licencia y nota de origen).
// Etapa 26: Tesseract.js fijado (librería y trabajador, núcleo WebAssembly solo LSTM y el modelo español), con sus
// licencias y nota de origen: nada se descarga de un CDN.
const CARPETAS = ['admin/vendor/supabase-js-2.118.0', 'admin/vendor/pdfjs-dist-6.4.299', 'assets/vendor/three-0.165.0',
  'admin/vendor/tesseract.js-7.0.0', 'admin/vendor/tesseract.js-core-7.0.0', 'admin/vendor/tessdata-spa-4.0.0_best_int', 'admin/vendor/jsquash-webp-1.5.0'];
export const RUTA_TRABAJADOR_WEBP = '/admin/fotos-webp.worker.mjs';
export const CSP_TRABAJADOR_WEBP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'";
// Recursos versionados por contenido: [origen, plantilla del destino con {h}, referencia a reescribir].
const VERSIONADOS = [
  ['assets/images/models/optimized/af1-model-high.glb', 'assets/images/models/optimized/af1-model-high.{h}.glb'],
  ['assets/images/models/optimized/af1-model-medium.glb', 'assets/images/models/optimized/af1-model-medium.{h}.glb'],
  ['assets/images/models/optimized/af1-model-low.glb', 'assets/images/models/optimized/af1-model-low.{h}.glb'],
  ['assets/images/intro/poster-amplio.webp', 'assets/images/intro/poster-amplio.{h}.webp'],
  ['assets/images/intro/poster-compacto.webp', 'assets/images/intro/poster-compacto.{h}.webp'],
  ['assets/images/intro/presentacion-amplia.mp4', 'assets/images/intro/presentacion-amplia.{h}.mp4'],
  ['assets/images/intro/presentacion-vertical.mp4', 'assets/images/intro/presentacion-vertical.{h}.mp4']
];
const DONDE_SE_REFERENCIAN = 'assets/js/catalog-intro.js';
// Rutas que el código nombra pero que en producción NO se piden: ejemplos y depuración.
const AUSENTES_PERMITIDAS = [/^assets\/images\/productos\/editadas\//, /^assets\/images\/models\/af1-model\.glb$/];

class ErrorPublicacion extends Error {}
const fallar = (m) => { throw new ErrorPublicacion(m); };

// ---------------------------------------------------------------- variables de entorno
export function validarEntorno(env = process.env) {
  const problemas = [];
  const url = String(env.SUPABASE_URL ?? '').trim();
  const clave = String(env.SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  const whats = String(env.WHATSAPP_COMERCIAL ?? '').trim();
  let origen = '';
  if (!url) problemas.push('SUPABASE_URL: falta. Escribe la URL del proyecto, p. ej. https://<referencia>.supabase.co.');
  else {
    try {
      const u = new URL(url);
      const ok = u.protocol === 'https:' && /^[a-z0-9]{20}\.supabase\.co$/.test(u.hostname) && u.hostname === `${PROYECTO_APROBADO}.supabase.co` && (u.pathname === '/' || u.pathname === '') && !u.search && !u.hash && !u.username;
      if (!ok) problemas.push('SUPABASE_URL: no es la URL HTTPS del proyecto aprobado (https://<referencia>.supabase.co, sin ruta).');
      else origen = u.origin;
    } catch { problemas.push('SUPABASE_URL: no es una URL válida.'); }
  }
  if (!clave) problemas.push('SUPABASE_PUBLISHABLE_KEY: falta. Usa la clave publicable (sb_publishable_…) del proyecto.');
  else if (/^sb_secret_/i.test(clave) || /^eyJ/.test(clave)) problemas.push('SUPABASE_PUBLISHABLE_KEY: no es una clave publicable. Una clave secreta o un JWT NUNCA deben ir al navegador: revócala y usa la publicable.');
  else if (!/^sb_publishable_[A-Za-z0-9_-]{8,}$/.test(clave)) problemas.push('SUPABASE_PUBLISHABLE_KEY: no tiene el formato sb_publishable_….');
  let numero = '';
  if (!whats) problemas.push('WHATSAPP_COMERCIAL: falta. Escribe el número comercial con prefijo de país, p. ej. 57 y diez dígitos.');
  else {
    let digitos = whats.replace(/[\s().-]/g, '').replace(/^\+/, '');
    if (!/^\d+$/.test(digitos)) problemas.push('WHATSAPP_COMERCIAL: solo admite dígitos (con + inicial, espacios o guiones opcionales).');
    else {
      if (/^3\d{9}$/.test(digitos)) digitos = `57${digitos}`; // móvil colombiano sin prefijo
      if (digitos === NUMERO_PROVISIONAL) problemas.push('WHATSAPP_COMERCIAL: es el número provisional; escribe el número comercial real.');
      else if (!/^\d{10,15}$/.test(digitos) || (digitos.startsWith('57') && !/^573\d{9}$/.test(digitos))) problemas.push('WHATSAPP_COMERCIAL: no es un número válido (para Colombia: 57 + 3 + nueve dígitos).');
      else numero = digitos;
    }
  }
  return { problemas, url: origen, clave, numero };
}

// ---------------------------------------------------------------- utilidades
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
function copiar(raiz, salida, relativa) {
  const origen = path.join(raiz, relativa);
  if (!fs.existsSync(origen)) fallar(`Falta el archivo del paquete: ${relativa}`);
  const destino = path.join(salida, relativa);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.copyFileSync(origen, destino);
}
function listar(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listar(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).split(path.sep).join('/')]));
}

export function construir({ raiz = RAIZ_REPO, salida, env = process.env } = {}) {
  const v = validarEntorno(env);
  if (v.problemas.length) fallar(`No se generó el paquete. Corrige estas variables de entorno:\n  - ${v.problemas.join('\n  - ')}`);
  const destino = path.resolve(salida);
  if (destino === path.resolve(raiz) || path.resolve(raiz).startsWith(destino + path.sep) || destino === path.parse(destino).root) fallar(`Salida no permitida: ${destino}`);
  // Solo se vacía una carpeta que este mismo script creó (lleva su marca) o que no existe/está vacía.
  if (fs.existsSync(destino)) {
    const contenido = fs.readdirSync(destino);
    if (contenido.length && !contenido.includes(MARCA)) fallar(`La salida ${destino} existe, no está vacía y no la creó este script (falta ${MARCA}). No se borra.`);
    fs.rmSync(destino, { recursive: true, force: true });
  }
  fs.mkdirSync(destino, { recursive: true });
  fs.writeFileSync(path.join(destino, MARCA), 'Paquete generado por scripts/preparar-publicacion.mjs. Se puede borrar y regenerar.\n');

  for (const a of ARCHIVOS) copiar(raiz, destino, a);
  for (const c of CARPETAS) {
    const base = path.join(raiz, c);
    if (!fs.existsSync(base)) fallar(`Falta la carpeta del paquete: ${c}`);
    for (const f of listar(base)) copiar(raiz, destino, `${c}/${f}`);
  }

  // Versionado por contenido + reescritura de la referencia.
  const rutaJs = path.join(destino, DONDE_SE_REFERENCIAN);
  let js = fs.readFileSync(rutaJs, 'utf8');
  const versionados = [];
  for (const [origen, plantilla] of VERSIONADOS) {
    const bytes = fs.readFileSync(path.join(raiz, origen));
    const h = sha(bytes).slice(0, 10);
    const nuevo = plantilla.replace('{h}', h);
    // En el JS las rutas de los modelos se componen con RUTA_MODELOS; se reescribe el tramo final.
    const buscado = origen.startsWith('assets/images/models/') ? origen.slice('assets/images/models/'.length) : origen;
    const reemplazo = origen.startsWith('assets/images/models/') ? nuevo.slice('assets/images/models/'.length) : nuevo;
    const apariciones = js.split(`"${buscado}"`).length - 1;
    if (apariciones !== 1) fallar(`La referencia a ${buscado} aparece ${apariciones} veces en ${DONDE_SE_REFERENCIAN} (se esperaba 1): el nombre con hash no se puede aplicar.`);
    js = js.replace(`"${buscado}"`, `"${reemplazo}"`);
    fs.mkdirSync(path.dirname(path.join(destino, nuevo)), { recursive: true });
    fs.writeFileSync(path.join(destino, nuevo), bytes);
    versionados.push({ origen, ruta: nuevo, bytes: bytes.length, hash: h });
  }
  fs.writeFileSync(rutaJs, js);

  // Configuraciones generadas (solo valores ya validados; la clave es la PUBLICABLE).
  const tienda = { supabaseUrl: v.url, clavePublicable: v.clave, whatsapp: v.numero, produccion: true, fuenteLocal: false };
  fs.writeFileSync(path.join(destino, 'config.js'), `/* Generado en la compilación (scripts/preparar-publicacion.mjs). No se versiona. */\nwindow.GAMA_TALLA_CONFIG = ${JSON.stringify(tienda, null, 2)};\n`);
  const panel = { supabaseUrl: v.url, clavePublicable: v.clave };
  fs.writeFileSync(path.join(destino, 'admin', 'config.js'), `/* Generado en la compilación (scripts/preparar-publicacion.mjs). No se versiona. */\nwindow.GAMA_TALLA_ADMIN_CONFIG = ${JSON.stringify(panel, null, 2)};\n`);

  // Encabezados y redirecciones de Netlify.
  const cabeceras = [
    '# Generado por scripts/preparar-publicacion.mjs',
    '/', '  Cache-Control: public, max-age=0, must-revalidate', '/index.html', '  Cache-Control: public, max-age=0, must-revalidate',
    '/config.js', '  Cache-Control: no-store',
    '/admin/config.js', '  Cache-Control: no-store',
    '/pedido/*', '  X-Robots-Tag: noindex, nofollow', '  Referrer-Policy: no-referrer', '  Cache-Control: no-store',
    '/admin/*', '  X-Robots-Tag: noindex, nofollow', '  Referrer-Policy: no-referrer',
    RUTA_TRABAJADOR_WEBP, `  Content-Security-Policy: ${CSP_TRABAJADOR_WEBP}`,
    '/admin/vendor/jsquash-webp-1.5.0/codec/enc/webp_enc.wasm', '  Content-Type: application/wasm',
    ...versionados.flatMap((x) => [`/${x.ruta}`, `  Cache-Control: ${INMUTABLE}`])
  ];
  fs.writeFileSync(path.join(destino, '_headers'), `${cabeceras.join('\n')}\n`);
  fs.writeFileSync(path.join(destino, '_redirects'), '/admin  /admin/  301\n');

  const problemas = verificarPaquete(destino, versionados);
  if (problemas.length) fallar(`El paquete no pasó la verificación:\n  - ${problemas.join('\n  - ')}`);
  // La política de privacidad es un BORRADOR con marcadores [COMPLETAR: …]: se avisa (sin detener la compilación)
  // para que no se publique sin llenar. Con PRIVACIDAD_ESTRICTA=1 la compilación se detiene.
  const pendientes = (fs.readFileSync(path.join(destino, 'privacidad/index.html'), 'utf8').match(/\[COMPLETAR:/g) || []).length;
  if (pendientes && env.PRIVACIDAD_ESTRICTA === '1') fallar(`La política de privacidad tiene ${pendientes} marcadores [COMPLETAR: …] sin llenar (PRIVACIDAD_ESTRICTA=1).`);
  return { destino, versionados, archivos: listar(destino).length, privacidadPendiente: pendientes };
}

// Toda ruta assets/… nombrada por el HTML, el CSS y los JS existe (salvo ejemplos/depuración), y los
// archivos versionados de _headers existen y son los únicos «immutable».
export function verificarPaquete(destino, versionados) {
  const problemas = [];
  const fuentes = ['index.html', 'styles.css', 'app.js', 'assets/js/precios.js', 'assets/js/resumen-pedido.js', 'pedido/index.html', 'pedido/pedido.css', 'pedido/pedido.js', 'assets/js/catalog-intro.js', 'assets/js/catalog-intro-escena.js', 'assets/css/catalog-intro.css', 'admin/index.html', 'admin/admin.js', 'admin/editor.js', 'admin/fotos.js', 'admin/admin.css', 'admin/texto-proveedor.js', 'admin/importador.js', 'admin/separar-publicaciones.js', 'admin/borradores.js', 'admin/categorias.js', 'admin/catalogo-pdf.js', 'admin/inventario.js', 'admin/novedades.js', 'admin/leer-zip.js', 'admin/exportacion-chat.js', 'admin/importar-chat.js', 'admin/plazo.js', 'admin/desplazamiento.js', 'admin/sugerir-colores.js', 'admin/visor-foto.js', 'admin/leer-captura.js']
    .filter((f) => fs.existsSync(path.join(destino, f)));
  const trabajadorWebp = path.join(destino, RUTA_TRABAJADOR_WEBP);
  if (!fs.existsSync(trabajadorWebp)) problemas.push(`Falta ${RUTA_TRABAJADOR_WEBP} en el paquete.`);
  else {
    for (const [, ruta] of fs.readFileSync(trabajadorWebp, 'utf8').matchAll(/"([.][/]vendor[/][^"]+)"/g)) {
      if (!fs.existsSync(path.resolve(path.dirname(trabajadorWebp), ruta))) problemas.push(`El trabajador WebP carga ${ruta} y no está en el paquete.`);
    }
  }
  // Etapa 21: catalogo-pdf.js carga PDF.js por import() desde su carpeta de vendor: debe estar en el paquete.
  const lectorPdf = path.join(destino, 'admin/catalogo-pdf.js');
  if (fs.existsSync(lectorPdf)) {
    const version = /VERSION_PDFJS = "([0-9.]+)"/.exec(fs.readFileSync(lectorPdf, 'utf8'))?.[1];
    for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
      if (!version || !fs.existsSync(path.join(destino, `admin/vendor/pdfjs-dist-${version}/${f}`))) problemas.push(`admin/catalogo-pdf.js carga vendor/pdfjs-dist-${version}/${f} y no está en el paquete.`);
    }
  }
  // Etapa 26: leer-captura.js carga Tesseract.js, su trabajador, el núcleo y el idioma desde vendor (RUTAS): deben estar.
  const lectorCapturas = path.join(destino, 'admin/leer-captura.js');
  if (fs.existsSync(lectorCapturas)) {
    const codigo = fs.readFileSync(lectorCapturas, 'utf8');
    const ruta = (k) => new RegExp(`${k}: "([^"]+)"`).exec(codigo)?.[1];
    const necesarios = [ruta('libreria'), ruta('trabajador'),
      ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'].map((f) => ruta('nucleo') && `${ruta('nucleo')}${f}`),
      ruta('idiomas') && `${ruta('idiomas')}/spa.traineddata.gz`];
    for (const f of necesarios) if (!f || !fs.existsSync(path.join(destino, 'admin', f))) problemas.push(`admin/leer-captura.js carga ${f || 'una ruta sin declarar'} y no está en el paquete.`);
  }
  // 18: todo <script src> y <link href> local de las dos páginas existe en el paquete (un archivo
  // nuevo que se olvida en la lista de copia rompería el panel sin que nada más lo detecte).
  for (const pagina of ['index.html', 'admin/index.html', 'pedido/index.html']) {
    if (!fs.existsSync(path.join(destino, pagina))) continue;
    const html = fs.readFileSync(path.join(destino, pagina), 'utf8');
    for (const m of html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="([^"#?]+)"/g)) {
      if (/^(?:[a-z]+:)?\/\//i.test(m[1]) || m[1].startsWith('data:')) continue;
      const ruta = path.posix.normalize(path.posix.join(path.posix.dirname(pagina), m[1]));
      if (!fs.existsSync(path.join(destino, ruta))) problemas.push(`${pagina} carga ${m[1]} y no está en el paquete.`);
    }
  }
  const vistas = new Set();
  for (const f of fuentes) {
    const texto = fs.readFileSync(path.join(destino, f), 'utf8');
    for (const m of texto.matchAll(/assets\/[A-Za-z0-9_./-]+\.(?:svg|webp|png|jpe?g|glb|mp4|js|css|json)/g)) vistas.add(m[0]);
  }
  // Las rutas de modelos se componen en el JS con RUTA_MODELOS: se comprueban aparte.
  const modelos = fs.readFileSync(path.join(destino, 'assets/js/catalog-intro.js'), 'utf8').matchAll(/"((?:optimized\/)?af1-model[A-Za-z0-9.-]*\.glb)"/g);
  for (const m of modelos) vistas.add(`assets/images/models/${m[1]}`);
  for (const ruta of vistas) {
    if (!fs.existsSync(path.join(destino, ruta)) && !AUSENTES_PERMITIDAS.some((r) => r.test(ruta))) problemas.push(`El código nombra ${ruta} y no está en el paquete.`);
  }
  const cabeceras = fs.readFileSync(path.join(destino, '_headers'), 'utf8').split('\n');
  const inmutables = cabeceras.map((l, i) => (cabeceras[i + 1]?.includes('immutable') && l.startsWith('/') ? l.slice(1) : null)).filter(Boolean);
  for (const r of inmutables) if (!fs.existsSync(path.join(destino, r))) problemas.push(`_headers marca como inmutable ${r} y no existe.`);
  // Vídeos: MP4 reproducible mientras se descarga («moov» antes de «mdat») y sin pista de audio.
  for (const x of versionados.filter((v) => v.ruta.endsWith('.mp4'))) {
    const problema = revisarMp4(fs.readFileSync(path.join(destino, x.ruta)));
    if (problema) problemas.push(`${x.ruta}: ${problema}`);
  }
  const esperados = versionados.map((x) => x.ruta).sort();
  if (JSON.stringify([...inmutables].sort()) !== JSON.stringify(esperados)) problemas.push('Los archivos «immutable» de _headers no coinciden con los versionados.');
  for (const prohibido of ['data/productos.json', 'data/pruebas', 'config.ejemplo.js', 'admin/config.ejemplo.js', 'tests', 'respaldo', 'supabase', '.env', 'scripts', 'node_modules']) {
    if (fs.existsSync(path.join(destino, prohibido))) problemas.push(`El paquete incluye ${prohibido}, que no debe publicarse.`);
  }
  return problemas;
}

// Lectura mínima de las cajas de un MP4: «ftyp» primero, «moov» antes de «mdat» y ninguna pista de sonido.
export function revisarMp4(bytes) {
  const cajas = [];
  for (let i = 0; i + 8 <= bytes.length;) {
    let tam = bytes.readUInt32BE(i);
    const tipo = bytes.toString('latin1', i + 4, i + 8);
    if (tam === 1) tam = Number(bytes.readBigUInt64BE(i + 8));
    else if (tam === 0) tam = bytes.length - i;
    if (tam < 8) return 'estructura MP4 no válida';
    cajas.push({ tipo, i, tam });
    i += tam;
  }
  const orden = cajas.map((c) => c.tipo);
  if (orden[0] !== 'ftyp') return 'no empieza por «ftyp» (no es un MP4)';
  if (!orden.includes('moov') || !orden.includes('mdat')) return 'faltan «moov» o «mdat»';
  if (orden.indexOf('moov') > orden.indexOf('mdat')) return 'el índice («moov») va al final: no se reproduce mientras se descarga (usa -movflags +faststart)';
  const moov = cajas.find((c) => c.tipo === 'moov');
  const contenido = bytes.subarray(moov.i, moov.i + moov.tam);
  if (contenido.includes(Buffer.from('soun'))) return 'tiene pista de audio (el vídeo debe ser silencioso)';
  if (!contenido.includes(Buffer.from('avc1'))) return 'no es H.264 (avc1)';
  return null;
}

// ---------------------------------------------------------------- línea de comandos
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const valor = (n, p) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : p; };
    const raiz = path.resolve(valor('--raiz', RAIZ_REPO));
    const r = construir({ raiz, salida: path.resolve(raiz, valor('--salida', 'dist')) });
    const mb = (b) => `${(b / 1048576).toFixed(2)} MB`;
    console.log(`Paquete listo en ${path.relative(process.cwd(), r.destino) || '.'} (${r.archivos} archivos).`);
    if (r.privacidadPendiente) console.warn(`AVISO: privacidad/index.html tiene ${r.privacidadPendiente} marcadores [COMPLETAR: …] sin llenar. Complétalos antes de publicar.`);
    for (const x of r.versionados) console.log(`  ${x.ruta}  ${/\.(glb|mp4)$/.test(x.origen) ? mb(x.bytes) : `${(x.bytes / 1024).toFixed(0)} KB`}`);
  } catch (e) {
    console.error(e instanceof ErrorPublicacion ? e.message : e);
    process.exit(1);
  }
}
