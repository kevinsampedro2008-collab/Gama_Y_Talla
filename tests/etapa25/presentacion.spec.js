// @ts-check
/* Etapa 25 · Presentación de bienvenida: 3D, vídeo de respaldo e imagen estática, sobre el PAQUETE construido
 * (node scripts/preparar-publicacion.mjs con variables FICTICIAS), servido desde una carpeta temporal con un servidor
 * local que admite rangos y puede simular una red lenta o un corte a mitad del vídeo.
 *
 * AISLAMIENTO (igual que la etapa 17.5): la barrera de Node se importa PRIMERO; en el navegador, una ruta general
 * bloquea toda petición y WebSocket a *.supabase.co y solo se simulan el catálogo, las fotos y la hora del servidor.
 * No se modifica inventario ni se abre WhatsApp (window.open queda registrado).
 *
 * Qué es cada entorno (no se mezclan):
 *   · «GPU de este equipo»: Chromium lanzado con aceleración (ANGLE/Direct3D 11 sobre la GPU real del PC).
 *   · «por software»: Chromium sin GPU (SwiftShader), como un navegador con la aceleración desactivada.
 *   · «sin WebGL (emulado)»: getContext("webgl…") devuelve null en Chromium, Firefox y WebKit.
 *   · Rechazo de reproducción automática: play() emulado para rechazar sin un gesto del usuario.
 * Nada de esto es un dispositivo físico.
 *
 *   npx playwright test tests/etapa25/presentacion.spec.js
 */
import { intentosSupabase } from '../etapa17/sin-red-supabase.cjs';
import { test, expect, chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const RAIZ = process.cwd();
const PROYECTO = 'https://mwhiusocfdwzxnzenfsz.supabase.co';
const ENTORNO = { SUPABASE_URL: PROYECTO, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_FICTICIA_presentacion_25', WHATSAPP_COMERCIAL: '+57 300 123 4567' };
const CAPTURAS = process.env.GT_CAPTURAS_25 || path.join(os.tmpdir(), 'gama-talla-25-capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });
const INICIO_VIDEO = 2.2; // segundo del guion en el que empieza el vídeo

const V360 = { n: '360x640', w: 360, h: 640, movil: true };
const V390 = { n: '390x844', w: 390, h: 844, movil: true };
const V844 = { n: '844x390', w: 844, h: 390, movil: true };
const V1440 = { n: '1440x900', w: 1440, h: 900, movil: false };

// ------------------------------------------------------------------ paquete y servidor
let temporal; let dist; let servidor; let base;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.wasm': 'application/wasm' };
const pausados = new Set();
// Simulación de red para los .mp4, en el propio servidor (las rutas de Playwright no interceptan la carga de vídeo en
// WebKit). Cada proceso de prueba tiene su servidor y ejecuta sus pruebas de una en una: no hay mezcla entre pruebas.
// null | "404" | "danado" | "lento:<bytes/s>" y/o "pausa:<fracción>:<ms>:<id>".
let redVideo = null;
// Rutas pedidas al servidor (las cargas de vídeo de WebKit no aparecen en los eventos «request» de la página).
const pedidas = [];
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Envía [ini, fin] por partes, con la simulación de red de «redVideo» si es un .mp4 (una pausa por id).
async function enviar(req, res, archivo, ini, fin, total) {
  const modo = archivo.endsWith('.mp4') ? String(redVideo || '') : '';
  const lento = /lento:(\d+)/.exec(modo);
  const pausa = /pausa:([\d.]+):(\d+):(\w+)/.exec(modo);
  let cerrado = false;
  res.on('close', () => { cerrado = true; });
  const fd = fs.openSync(archivo, 'r');
  try {
    const trozo = 32768;
    for (let pos = ini; pos <= fin && !cerrado;) {
      if (pausa && !pausados.has(pausa[3]) && pos >= total * Number(pausa[1])) { pausados.add(pausa[3]); await esperar(Number(pausa[2])); }
      const n = Math.min(trozo, fin - pos + 1);
      const buf = Buffer.alloc(n);
      fs.readSync(fd, buf, 0, n, pos);
      pos += n;
      if (!res.write(buf)) await new Promise((ok) => { res.once('drain', ok); res.once('close', ok); });
      if (lento) await esperar((n / Number(lento[1])) * 1000);
    }
  } finally { fs.closeSync(fd); }
  if (!cerrado) res.end();
}

test.beforeAll(async () => {
  temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-presentacion-'));
  dist = path.join(temporal, 'dist');
  const limpio = { ...process.env, SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', WHATSAPP_COMERCIAL: '', ...ENTORNO };
  const r = spawnSync(process.execPath, [path.join(RAIZ, 'scripts', 'preparar-publicacion.mjs'), '--salida', dist], { cwd: RAIZ, env: limpio, encoding: 'utf8' });
  expect(r.status, r.stderr).toBe(0);
  servidor = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let ruta = decodeURIComponent(url.pathname);
    if (ruta.endsWith('/')) ruta += 'index.html';
    pedidas.push(ruta);
    const archivo = path.join(dist, ruta);
    if (!archivo.startsWith(dist) || !fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) { res.writeHead(404); return res.end('no existe'); }
    if (archivo.endsWith('.mp4') && redVideo === '404') { res.writeHead(404); return res.end('no existe'); }
    if (archivo.endsWith('.mp4') && redVideo === 'danado') { res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': 40000 }); return res.end(Buffer.alloc(40000, 7)); }
    const total = fs.statSync(archivo).size;
    const tipo = TIPOS[path.extname(archivo)] || 'application/octet-stream';
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m) {
      const ini = m[1] === '' ? Math.max(0, total - Number(m[2])) : Number(m[1]);
      const fin = m[1] !== '' && m[2] !== '' ? Math.min(total - 1, Number(m[2])) : total - 1;
      res.writeHead(206, { 'Content-Type': tipo, 'Content-Range': `bytes ${ini}-${fin}/${total}`, 'Content-Length': fin - ini + 1, 'Accept-Ranges': 'bytes' });
      return void enviar(req, res, archivo, ini, fin, total);
    }
    res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': total, 'Accept-Ranges': 'bytes' });
    return void enviar(req, res, archivo, 0, total - 1, total);
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
test.afterAll(async () => {
  servidor?.closeAllConnections?.();
  await new Promise((ok) => servidor?.close(ok));
  if (temporal) fs.rmSync(temporal, { recursive: true, force: true });
});

// Las pruebas de vídeo esperan la reproducción real (hasta ~17 s por presentación).
test.describe.configure({ timeout: 60000 });

const SIN_SIMULAR = [];
let intentosNodeAntes = 0;
test.beforeEach(() => { SIN_SIMULAR.length = 0; intentosNodeAntes = intentosSupabase().length; redVideo = null; });
test.afterEach(() => {
  redVideo = null;
  expect(SIN_SIMULAR, 'el navegador no pidió a Supabase nada sin simular').toEqual([]);
  expect(intentosSupabase().slice(intentosNodeAntes), 'Node no intentó conectar con Supabase').toEqual([]);
});

const SUPABASE_CUALQUIERA = /^(?:https?|wss?):\/\/([^/]+\.)?supabase\.(?:co|com|in)(?::\d+)?(?:\/|$)/i;
async function aislar(contexto) {
  await contexto.route(SUPABASE_CUALQUIERA, (r) => { SIN_SIMULAR.push(`${r.request().method()} ${r.request().url()}`); return r.abort('blockedbyclient'); });
  await contexto.routeWebSocket(SUPABASE_CUALQUIERA, (ws) => { SIN_SIMULAR.push(`WS ${ws.url()}`); ws.close(); });
  await contexto.route(`${PROYECTO}/rest/v1/catalogo_publico**`, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await contexto.route(`${PROYECTO}/rest/v1/rpc/fn_hora_servidor`, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(new Date().toISOString()) }));
}

// Emulaciones (antes de cargar la página).
const SIN_WEBGL = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(tipo, ...resto) { return /webgl/i.test(String(tipo)) ? null : original.call(this, tipo, ...resto); };
};
const AHORRO_DE_DATOS = () => { Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ saveData: true, effectiveType: '4g', downlink: 10 }) }); };
// play() sin gesto del usuario se rechaza como lo hace un navegador que bloquea la reproducción automática.
const SIN_REPRODUCCION_AUTOMATICA = () => {
  const reproducir = HTMLMediaElement.prototype.play;
  window.__rechazos = 0;
  HTMLMediaElement.prototype.play = function play() {
    if (!window.__gesto) { window.__rechazos += 1; return Promise.reject(new DOMException('La reproducción necesita un gesto del usuario.', 'NotAllowedError')); }
    return reproducir.call(this);
  };
  for (const tipo of ['pointerdown', 'keydown']) addEventListener(tipo, (e) => { if (e.isTrusted) { window.__gesto = true; setTimeout(() => { window.__gesto = false; }, 1000); } }, true);
};

async function abrir(navegador, vista, { ruta = '/?intro-depurar', reducido = false, iniciales = [], video = null } = {}) {
  redVideo = video;
  pedidas.length = 0;
  const nombre = navegador.browserType().name();
  const contexto = await navegador.newContext({ viewport: { width: vista.w, height: vista.h }, deviceScaleFactor: 1, isMobile: vista.movil && nombre !== 'firefox', hasTouch: vista.movil, locale: 'es-CO', serviceWorkers: 'block', reducedMotion: reducido ? 'reduce' : 'no-preference' });
  await aislar(contexto);
  const pagina = await contexto.newPage();
  const peticiones = []; const problemas = [];
  pagina.on('request', (r) => peticiones.push(r.url()));
  pagina.on('pageerror', (e) => problemas.push(`EXCEPCIÓN: ${e.message}`));
  await pagina.addInitScript(() => { window.__abiertas = []; window.open = (e) => { window.__abiertas.push(String(e)); return {}; }; });
  for (const script of iniciales) await pagina.addInitScript(script);
  await pagina.goto(`${base}${ruta}`);
  const archivos = (patron) => [...new Set(pedidas.filter((r) => patron.test(r)).map((r) => path.basename(r)))];
  return { contexto, pagina, peticiones, problemas, archivos };
}

const diagnostico = (pagina) => pagina.evaluate(() => window.GamaTallaBienvenida.diagnostico());
const estadoDepuracion = (pagina) => pagina.evaluate(() => window.__introDepuracion.estado());
const visibles = (pagina) => pagina.evaluate(() => [...document.querySelectorAll('#intro-catalogo [data-intro-paso][data-visible]')].map((n) => n.dataset.introPaso));

// Un cuadro del <video> en pantalla, reducido a 48 px de ancho: brillo medio, máximo y los valores (para comparar).
const cuadroVideo = (pagina) => pagina.evaluate(() => {
  const v = document.querySelector('#intro-catalogo video[data-visible]');
  if (!v || v.readyState < 2 || !v.videoWidth) return null;
  const c = document.createElement('canvas');
  c.width = 48; c.height = Math.round((48 * v.videoHeight) / v.videoWidth);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(v, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const gris = [];
  for (let i = 0; i < d.length; i += 4) gris.push(Math.round((d[i] + d[i + 1] + d[i + 2]) / 3));
  return { tiempo: v.currentTime, media: gris.reduce((a, b) => a + b, 0) / gris.length, maximo: Math.max(...gris), gris };
});
const diferencia = (a, b) => a.gris.reduce((s, g, i) => s + Math.abs(g - b.gris[i]), 0) / a.gris.length;

// El vídeo decodifica, avanza y muestra imágenes distintas (no basta con que se haya pedido el MP4).
async function comprobarVideoEnMarcha(pagina) {
  await expect.poll(async () => (await diagnostico(pagina)).video?.estado, { timeout: 20000 }).toBe('reproduciendo');
  await expect.poll(async () => (await cuadroVideo(pagina))?.tiempo ?? 0, { timeout: 15000 }).toBeGreaterThan(3.4); // guion ≥ 5,6 s
  const a = await cuadroVideo(pagina);
  const d1 = await diagnostico(pagina);
  // Avance de al menos 1,2 s de vídeo (en tiempo real tarda 1,2 s; con el equipo cargado, algo más).
  await expect.poll(async () => (await cuadroVideo(pagina))?.tiempo ?? 0, { timeout: 15000 }).toBeGreaterThan(a.tiempo + 1.2);
  const b = await cuadroVideo(pagina);
  const d2 = await diagnostico(pagina);
  expect(a && b, 'hay cuadros decodificados').toBeTruthy();
  expect(b.tiempo - a.tiempo, 'el tiempo del vídeo avanza').toBeGreaterThan(1.2);
  expect(a.maximo, 'la zapatilla (clara) se ve en el cuadro').toBeGreaterThan(150);
  expect(diferencia(a, b), 'la imagen cambia entre dos instantes').toBeGreaterThan(2);
  // WebKit para Windows informa 0 en getVideoPlaybackQuality aunque decodifica (lo prueban los píxeles de arriba).
  if (d2.video.cuadros) expect(d2.video.cuadros - d1.video.cuadros, 'cuadros decodificados').toBeGreaterThan(20);
  return { a, b, diagnostico: d2 };
}

// Muestras por cuadro: tiempo de la secuencia, tiempo del vídeo y textos visibles.
async function grabarMuestras(pagina) {
  await pagina.evaluate(() => {
    window.__muestras = [];
    const tomar = () => {
      const e = window.__introDepuracion?.estado();
      if (!e?.activa) return;
      window.__muestras.push({ t: e.t, listo: Boolean(e.video?.listo), video: e.video?.tiempo ?? null, carga: e.cargaVisible, pasos: [...document.querySelectorAll('#intro-catalogo [data-intro-paso][data-visible]')].map((n) => n.dataset.introPaso) });
      requestAnimationFrame(tomar);
    };
    requestAnimationFrame(tomar);
  });
}
// Los textos y el cierre nunca se adelantan al vídeo; mientras no reproduce, la secuencia no pasa de la apertura.
function comprobarSincronia(muestras) {
  const DESDE = { 'frase-1': 5.2, 'frase-2': 7.8, 'frase-3': 9.8, 'frase-4': 11.9, cierre: 14.0 };
  let errores = 0;
  for (const m of muestras) {
    for (const p of m.pasos) {
      if (!(p in DESDE)) continue;
      if (!m.listo) errores += 1; // un texto del guion sin vídeo en marcha
      else if (INICIO_VIDEO + m.video < DESDE[p] - 0.08) errores += 1;
    }
    if (m.listo && Math.abs(m.t - (INICIO_VIDEO + m.video)) > 0.12) errores += 1;
  }
  return errores;
}

// ------------------------------------------------------------------ selección automática
test.describe('Selección automática del modo', () => {
  test('GPU de este equipo: escena 3D renderizada y secuencia con cambios visibles; no pide vídeo', async ({ browserName }) => {
    test.skip(browserName !== 'chromium', 'Chromium con aceleración por hardware de este equipo');
    const navegador = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    try {
      // Sin la adaptación por rendimiento: con varias pruebas en paralelo la GPU integrada puede bajar de 27 cuadros/s
      // y entonces el paso correcto sería el vídeo (se prueba aparte).
      const { pagina, archivos, problemas } = await abrir(navegador, V1440, { ruta: '/?intro-depurar&intro-adaptar=no' });
      const d = await diagnostico(pagina);
      test.skip(!d.senales.grafica?.webgl || d.senales.grafica.software, `este equipo no ofrece WebGL por hardware (${d.senales.grafica?.motor})`);
      expect(d.modo).toBe('3d');
      await expect.poll(async () => (await estadoDepuracion(pagina)).escena, { timeout: 30000 }).toBe(true);
      // Se espera a cada texto (consulta cada 100 ms) y en ese momento se exporta el lienzo.
      await expect.poll(() => visibles(pagina), { timeout: 20000, intervals: [100] }).toContain('frase-1');
      const imagenA = await pagina.evaluate(() => window.__introDepuracion.exportarLienzo());
      await expect.poll(() => visibles(pagina), { timeout: 20000, intervals: [100] }).toContain('frase-2');
      const imagenB = await pagina.evaluate(() => window.__introDepuracion.exportarLienzo());
      const comparacion = await pagina.evaluate(async ([x, y]) => {
        const leer = async (url) => { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; const r = []; for (let k = 0; k < d.length; k += 4) r.push(d[k + 3] ? (d[k] + d[k + 1] + d[k + 2]) / 3 : 0); return r; };
        const a = await leer(x); const b = await leer(y);
        return { maximoA: Math.max(...a), diferencia: a.reduce((s, v, k) => s + Math.abs(v - b[k]), 0) / a.length };
      }, [imagenA, imagenB]);
      expect(comparacion.maximoA, 'la zapatilla se ve en el lienzo').toBeGreaterThan(150);
      expect(comparacion.diferencia, 'el lienzo cambia (perfil → silueta)').toBeGreaterThan(8);
      expect(archivos(/\.glb$/)).toHaveLength(1);
      expect(archivos(/\.mp4$/), 'en 3D no se descarga el vídeo').toEqual([]);
      expect(problemas).toEqual([]);
    } finally { await navegador.close(); }
  });

  test('WebGL por software (sin GPU): vídeo vertical decodificado, avanzando y sin modelo', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'el Chromium de Playwright sin GPU usa SwiftShader');
    const { contexto, pagina, archivos, problemas } = await abrir(browser, V390);
    try {
      const d = await diagnostico(pagina);
      expect(d.senales.grafica.software, `motor: ${d.senales.grafica.motor}`).toBe(true);
      expect(d.modo).toBe('video');
      expect(d.motivo).toBe('WebGL sin aceleración por hardware');
      const r = await comprobarVideoEnMarcha(pagina);
      expect(r.diagnostico.video).toMatchObject({ formato: 'vertical', dimensiones: '720×1440', ajuste: 'cubrir' });
      expect(archivos(/\.mp4$/)).toEqual([expect.stringMatching(/^presentacion-vertical\.[0-9a-f]{10}\.mp4$/)]);
      expect(archivos(/\.glb$/), 'no se descarga el modelo').toEqual([]);
      expect((await visibles(pagina)).filter((p) => p.startsWith('frase-'))).toHaveLength(1);
      expect(problemas).toEqual([]);
    } finally { await contexto.close(); }
  });

  test('WebGL desactivado en el navegador: vídeo amplio', async ({ browserName }) => {
    test.skip(browserName !== 'chromium', 'Chromium con --disable-webgl');
    const navegador = await chromium.launch({ args: ['--disable-webgl', '--disable-3d-apis'] });
    try {
      const { pagina, archivos } = await abrir(navegador, V1440);
      const d = await diagnostico(pagina);
      expect([d.modo, d.motivo, d.senales.grafica.webgl]).toEqual(['video', 'sin WebGL', false]);
      const r = await comprobarVideoEnMarcha(pagina);
      expect(r.diagnostico.video).toMatchObject({ formato: 'amplio', dimensiones: '1920×1080' });
      expect(archivos(/\.mp4$/)).toEqual([expect.stringMatching(/^presentacion-amplia\.[0-9a-f]{10}\.mp4$/)]);
    } finally { await navegador.close(); }
  });

  test('sin WebGL (emulado): el vídeo se decodifica y avanza en este motor', async ({ browser }) => {
    const { contexto, pagina, archivos, problemas } = await abrir(browser, V1440, { iniciales: [SIN_WEBGL] });
    try {
      const d = await diagnostico(pagina);
      expect([d.modo, d.motivo]).toEqual(['video', 'sin WebGL']);
      await comprobarVideoEnMarcha(pagina);
      expect(archivos(/\.mp4$/)).toHaveLength(1);
      expect(archivos(/\.glb$/)).toEqual([]);
      expect(problemas).toEqual([]);
    } finally { await contexto.close(); }
  });

  for (const [nombre, opciones, motivo] of [
    ['movimiento reducido', { reducido: true }, 'movimiento reducido'],
    ['ahorro de datos', { iniciales: [AHORRO_DE_DATOS, SIN_WEBGL] }, 'ahorro de datos']
  ]) {
    test(`${nombre}: imagen estática, sin descargar modelo ni vídeo`, async ({ browser }) => {
      const { contexto, pagina, archivos } = await abrir(browser, V390, opciones);
      try {
        const d = await diagnostico(pagina);
        expect([d.modo, d.motivo]).toEqual(['estatico', motivo]);
        await expect(pagina.locator('#intro-catalogo [data-intro-paso="poster"] img')).toHaveAttribute('src', /poster-compacto\.[0-9a-f]{10}\.webp$/);
        await expect.poll(() => visibles(pagina), { timeout: 15000 }).toContain('cierre');
        await pagina.waitForTimeout(500);
        expect(archivos(/\.(glb|mp4)$/)).toEqual([]);
        await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', false, { timeout: 8000 });
      } finally { await contexto.close(); }
    });
  }
});

// ------------------------------------------------------------------ respaldos del vídeo
test.describe('Respaldos del vídeo', () => {
  test('el modelo 3D falla: continúa con el vídeo en el mismo guion, sin pantalla de error', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'nivel 3D forzado con el modelo inaccesible');
    const { contexto, pagina, archivos } = await abrir(browser, V1440, { ruta: '/?intro-depurar&intro-nivel=alto' });
    await contexto.route('**/*.glb', (r) => r.fulfill({ status: 404, body: 'no existe' }));
    try {
      await pagina.reload();
      await expect.poll(async () => (await diagnostico(pagina)).modo, { timeout: 15000 }).toBe('video');
      const d = await diagnostico(pagina);
      expect(d.fallos.map((f) => `${f.modo}: ${f.motivo}`)).toEqual(['3d: el modelo no se pudo cargar o preparar']);
      expect(d.motivo).toBe('el modelo no se pudo cargar o preparar → vídeo');
      await comprobarVideoEnMarcha(pagina);
      expect(archivos(/\.mp4$/)).toEqual([expect.stringMatching(/^presentacion-amplia\./)]);
    } finally { await contexto.close(); }
  });

  test('la escena 3D no sostiene los cuadros: continúa con el vídeo en el mismo segundo del guion', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', '3D forzado sobre WebGL por software, con la CPU ralentizada (CDP)');
    test.setTimeout(90000);
    const { contexto, pagina, archivos } = await abrir(browser, V1440, { ruta: '/?intro-depurar&intro-nivel=alto' });
    try {
      const cdp = await contexto.newCDPSession(pagina);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      await expect.poll(async () => (await diagnostico(pagina)).modo, { timeout: 60000 }).toBe('video');
      const d = await diagnostico(pagina);
      expect(d.fallos.map((f) => `${f.modo}: ${f.motivo}`)).toEqual(['3d: rendimiento insuficiente']);
      expect(d.adaptaciones.at(-1).paso).toBe('video');
      expect(d.motivo).toBe('rendimiento insuficiente → vídeo');
      expect(d.video.desde, 'continúa donde iba la escena').toBeGreaterThan(INICIO_VIDEO);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await expect.poll(async () => (await diagnostico(pagina)).video?.estado, { timeout: 20000 }).toBe('reproduciendo');
      const v = await cuadroVideo(pagina);
      expect(v.tiempo, 'el vídeo empezó en el segundo de la escena, no desde el principio').toBeGreaterThanOrEqual(d.video.desde - INICIO_VIDEO - 0.2);
      await expect.poll(async () => (await diagnostico(pagina)).escena, { timeout: 5000 }).toBe(null); // escena liberada
      expect(archivos(/\.mp4$/)).toHaveLength(1);
      // En esta visita, «Volver a ver» ya no intenta el 3D.
      await pagina.getByRole('button', { name: 'Saltar presentación' }).click();
      await pagina.locator('#repetir-presentacion').click();
      const r = await diagnostico(pagina);
      expect([r.modo, r.motivo]).toEqual(['video', 'la escena 3D no tuvo rendimiento suficiente en esta visita']);
    } finally { await contexto.close(); }
  });

  for (const [nombre, video] of [['no existe (404)', '404'], ['dañado (no se puede decodificar)', 'danado']]) {
    test(`vídeo ${nombre}: imagen estática sin pantalla de error`, async ({ browser }) => {
      const { contexto, pagina } = await abrir(browser, V1440, { iniciales: [SIN_WEBGL], video });
      try {
        await expect.poll(async () => (await diagnostico(pagina)).modo, { timeout: 15000 }).toBe('estatico');
        const d = await diagnostico(pagina);
        expect(d.fallos.map((f) => f.modo)).toEqual(['video']);
        expect(d.motivo).toMatch(/vídeo/);
        await expect(pagina.locator('#intro-catalogo video')).toHaveCount(0);
        await expect(pagina.locator('#intro-catalogo [data-intro-paso="poster"] img')).toHaveAttribute('src', /poster-amplio/);
        await expect.poll(() => visibles(pagina), { timeout: 6000 }).toContain('cierre');
        await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', false, { timeout: 8000 });
      } finally { await contexto.close(); }
    });
  }

  test('reproducción automática rechazada: póster, «Ver presentación» y la secuencia espera', async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, V390, { iniciales: [SIN_WEBGL, SIN_REPRODUCCION_AUTOMATICA] });
    try {
      const boton = pagina.getByRole('button', { name: 'Ver presentación' });
      await expect.poll(async () => { const d = await diagnostico(pagina); return `${d.modo} · ${d.video?.estado} · ${d.motivo}`; }, { timeout: 15000 }).toMatch(/^video · bloqueado/);
      await expect(boton).toBeVisible();
      expect(await pagina.evaluate(() => window.__rechazos)).toBeGreaterThan(0);
      await expect(pagina.locator('#intro-catalogo [data-intro-paso="poster"]')).toHaveAttribute('data-visible', '');
      await expect(pagina.locator('#intro-catalogo')).toHaveAttribute('data-video', 'bloqueado');
      await pagina.screenshot({ path: path.join(CAPTURAS, `bloqueada-${browser.browserType().name()}-390.png`) });
      await pagina.waitForTimeout(3000);
      const e = await estadoDepuracion(pagina);
      expect([e.activa, e.t, e.video.estado], 'no avanza ni se cierra sola').toEqual([true, INICIO_VIDEO, 'bloqueado']);
      expect(await visibles(pagina)).not.toContain('cierre');
      await expect(pagina.getByRole('button', { name: 'Saltar presentación' })).toBeVisible();
      await boton.click();
      await expect(boton).toBeHidden();
      await comprobarVideoEnMarcha(pagina);
      expect((await diagnostico(pagina)).fallos.map((f) => f.motivo)).toEqual(['reproducción automática rechazada']);
    } finally { await contexto.close(); }
  });

  test('carga lenta: la secuencia espera en la apertura y los textos siguen el tiempo real del vídeo', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'red simulada por el servidor local; una sola vez basta');
    test.setTimeout(90000);
    const { contexto, pagina } = await abrir(browser, V390, { video: `pausa:0:4000:inicio${Date.now()};lento:90000` }); // 4 s sin datos y después ~90 KB/s
    try {
      await grabarMuestras(pagina);
      await expect.poll(async () => (await estadoDepuracion(pagina)).cargaVisible, { timeout: 8000 }).toBe(true);
      await expect(pagina.locator('[data-intro-carga-texto]')).toHaveText('Cargando la presentación');
      expect((await estadoDepuracion(pagina)).t).toBe(INICIO_VIDEO);
      await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', false, { timeout: 60000 });
      const muestras = await pagina.evaluate(() => window.__muestras);
      expect(muestras.filter((m) => m.carga).length, 'hubo espera visible').toBeGreaterThan(10);
      expect(muestras.some((m) => m.pasos.includes('cierre')), 'llegó al cierre').toBe(true);
      expect(comprobarSincronia(muestras), 'ningún texto se adelanta al vídeo').toBe(0);
      expect((await diagnostico(pagina)).ultimoFinal).toBe('completa');
    } finally { await contexto.close(); }
  });

  test('corte de red a mitad del vídeo: el tiempo y los textos se detienen y continúan sincronizados', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'red simulada por el servidor local');
    test.setTimeout(90000);
    // ~85 KB/s (poco más que lo que consume la reproducción) y, a mitad del archivo, 5 s sin datos.
    const { contexto, pagina } = await abrir(browser, V390, { video: `lento:85000;pausa:0.5:5000:corte${Date.now()}` });
    try {
      await grabarMuestras(pagina);
      await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', false, { timeout: 70000 });
      const muestras = await pagina.evaluate(() => window.__muestras);
      expect(comprobarSincronia(muestras), 'ningún texto se adelanta al vídeo').toBe(0);
      expect(muestras.some((m) => m.pasos.includes('cierre'))).toBe(true);
      // Hubo una espera con el vídeo ya en marcha: el tiempo de la secuencia quedó quieto ≥ 1 s.
      let quieto = 0; let mayor = 0;
      for (let i = 1; i < muestras.length; i += 1) {
        if (muestras[i].listo && muestras[i].t === muestras[i - 1].t) quieto += 1; else quieto = 0;
        mayor = Math.max(mayor, quieto);
      }
      const esperas = (await diagnostico(pagina)).video?.esperas;
      console.log(`Corte simulado: ${mayor} cuadros seguidos con la secuencia detenida; esperas registradas: ${esperas}`);
      expect(mayor, 'la secuencia se detuvo con el vídeo').toBeGreaterThan(30);
      expect(esperas).toBeGreaterThan(0);
    } finally { await contexto.close(); }
  });
});

// ------------------------------------------------------------------ controles
test.describe('Controles durante el vídeo', () => {
  test('saltar pausa y libera; eventos tardíos no reabren; «Volver a ver» reinicia desde el principio', async ({ browser }) => {
    const { contexto, pagina } = await abrir(browser, V390, { iniciales: [SIN_WEBGL] });
    try {
      await expect.poll(async () => (await estadoDepuracion(pagina)).video?.listo, { timeout: 20000 }).toBe(true);
      await expect.poll(async () => (await estadoDepuracion(pagina)).t, { timeout: 10000 }).toBeGreaterThan(4);
      await pagina.evaluate(() => { window.__viejo = document.querySelector('#intro-catalogo video'); });
      await pagina.getByRole('button', { name: 'Saltar presentación' }).click();
      await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', false);
      expect(await pagina.evaluate(() => ({ enPagina: document.contains(window.__viejo), pausado: window.__viejo.paused, fuente: window.__viejo.getAttribute('src') })))
        .toEqual({ enPagina: false, pausado: true, fuente: null });
      // Eventos tardíos del elemento anterior: no reabren nada.
      await pagina.evaluate(() => { for (const tipo of ['playing', 'ended', 'error', 'loadedmetadata', 'seeked']) window.__viejo.dispatchEvent(new Event(tipo)); });
      await pagina.waitForTimeout(800);
      await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', false);
      expect((await diagnostico(pagina)).ultimoFinal).toBe('saltada');

      await pagina.locator('#repetir-presentacion').click();
      await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', true);
      const inicio = await estadoDepuracion(pagina);
      expect(inicio.t).toBeLessThan(1);
      expect(await visibles(pagina)).not.toContain('frase-1');
      await expect.poll(async () => (await estadoDepuracion(pagina)).video?.listo, { timeout: 20000 }).toBe(true);
      expect((await cuadroVideo(pagina))?.tiempo ?? 99, 'el vídeo nuevo empieza desde el principio').toBeLessThan(1.5);
      // Eventos del elemento anterior durante la nueva reproducción: tampoco la tocan.
      await pagina.evaluate(() => { for (const tipo of ['ended', 'error']) window.__viejo.dispatchEvent(new Event(tipo)); });
      await pagina.waitForTimeout(500);
      const d = await diagnostico(pagina);
      expect([d.activa, d.modo, d.reproduccionesEnEstaCarga]).toEqual([true, 'video', 2]);
      expect(await pagina.locator('#intro-catalogo video').count()).toBe(1);
      await pagina.keyboard.press('Escape');
      await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', false);
      await expect(pagina.locator('#intro-catalogo video')).toHaveCount(0);
    } finally { await contexto.close(); }
  });

  test('respuesta tardía de play() de una reproducción saltada: no muestra «Ver presentación» ni reabre', async ({ browser }) => {
    // play() responde (rechazo) 5 s después; se salta antes de que llegue la respuesta.
    const PLAY_LENTO = () => {
      HTMLMediaElement.prototype.play = function play() { return new Promise((_, rechazar) => setTimeout(() => rechazar(new DOMException('tarde', 'NotAllowedError')), 5000)); };
    };
    const { contexto, pagina } = await abrir(browser, V390, { iniciales: [SIN_WEBGL, PLAY_LENTO] });
    try {
      await expect.poll(async () => (await estadoDepuracion(pagina)).t, { timeout: 10000 }).toBe(INICIO_VIDEO);
      await pagina.getByRole('button', { name: 'Saltar presentación' }).click();
      await pagina.waitForTimeout(5500); // ya llegó la respuesta tardía
      await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', false);
      await expect(pagina.locator('[data-intro-bloqueo]')).toBeHidden();
      expect((await diagnostico(pagina)).fallos).toEqual([]);
    } finally { await contexto.close(); }
  });

  test('girar la pantalla: cambia al vídeo del formato y continúa en el mismo segundo, sin desbordes', async ({ browser, browserName }) => {
    test.skip(browserName === 'firefox', 'Firefox no emula isMobile; el cambio de tamaño se prueba en Chromium y WebKit');
    const { contexto, pagina, archivos } = await abrir(browser, V390, { iniciales: [SIN_WEBGL] });
    try {
      await expect.poll(async () => (await estadoDepuracion(pagina)).t, { timeout: 20000 }).toBeGreaterThan(5);
      const antes = (await estadoDepuracion(pagina)).t;
      await pagina.setViewportSize({ width: V844.w, height: V844.h });
      await expect.poll(async () => (await diagnostico(pagina)).video?.formato, { timeout: 5000 }).toBe('amplio');
      await expect.poll(async () => (await diagnostico(pagina)).video?.estado, { timeout: 15000 }).toBe('reproduciendo');
      const despues = await diagnostico(pagina);
      expect(despues.formato).toBe('horizontal');
      expect(despues.video.ajuste).toBe('alto');
      expect(despues.video.desde, 'continúa donde iba (no reinicia)').toBeGreaterThanOrEqual(antes - 0.01);
      expect(archivos(/\.mp4$/).map((f) => f.split('.')[0]).sort()).toEqual(['presentacion-amplia', 'presentacion-vertical']);
      // El anterior queda quieto bajo el nuevo un instante (sin hueco negro) y después se retira.
      await expect(pagina.locator('#intro-catalogo video'), 'solo queda el vídeo nuevo').toHaveCount(1, { timeout: 2000 });
      const ancho = await pagina.evaluate(() => ({ doc: document.documentElement.scrollWidth, capa: document.getElementById('intro-catalogo').scrollWidth, vista: innerWidth }));
      expect(ancho.doc).toBeLessThanOrEqual(ancho.vista);
      expect(ancho.capa).toBeLessThanOrEqual(ancho.vista);
      await pagina.setViewportSize({ width: V390.w, height: V390.h });
      await expect.poll(async () => (await diagnostico(pagina)).video?.formato, { timeout: 5000 }).toBe('vertical');
      await expect.poll(async () => (await diagnostico(pagina)).video?.estado, { timeout: 15000 }).toBe('reproduciendo');
    } finally { await contexto.close(); }
  });
});

// ------------------------------------------------------------------ composición
test.describe('Composición del vídeo y del póster', () => {
  for (const vista of [V360, V390, V844, V1440]) {
    test(`vídeo en ${vista.n}: llena la pantalla o se funde, sin desbordes; capturas`, async ({ browser, browserName }) => {
      test.skip(browserName !== 'chromium', 'capturas comparables en un solo motor');
      const { contexto, pagina } = await abrir(browser, vista);
      try {
        await expect.poll(async () => (await estadoDepuracion(pagina)).video?.listo, { timeout: 20000 }).toBe(true);
        for (const t of [5.6, 8.6, 12.6, 15.4]) {
          await pagina.evaluate((x) => window.__introDepuracion.fijarTiempo(x), t);
          await expect.poll(async () => (await estadoDepuracion(pagina)).video.buscando, { timeout: 5000 }).toBe(false);
          await pagina.waitForTimeout(1300);
          await pagina.screenshot({ path: path.join(CAPTURAS, `video-${vista.n}-t${t}.png`) });
        }
        const caja = await pagina.evaluate(() => { const r = document.querySelector('#intro-catalogo video').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, ajuste: document.querySelector('#intro-catalogo video').dataset.ajuste, vw: innerWidth, vh: innerHeight, desborde: document.documentElement.scrollWidth > innerWidth }; });
        expect(caja.desborde).toBe(false);
        if (caja.ajuste === 'cubrir') {
          expect(caja.x).toBeLessThanOrEqual(0.5); expect(caja.y).toBeLessThanOrEqual(0.5);
          expect(caja.x + caja.w).toBeGreaterThanOrEqual(caja.vw - 0.5); expect(caja.y + caja.h).toBeGreaterThanOrEqual(caja.vh - 0.5);
        } else {
          expect(caja.h).toBeCloseTo(caja.vh, 0);
        }
        expect(vista === V844 ? caja.ajuste : 'cubrir').toBe(caja.ajuste);
      } finally { await contexto.close(); }
    });
  }

  test('póster recortado: la zapatilla ocupa la zona libre y no toca el cierre', async ({ browser }) => {
    for (const vista of [V360, V390, V844, V1440]) {
      const { contexto, pagina } = await abrir(browser, vista, { reducido: true });
      try {
        await expect.poll(() => visibles(pagina), { timeout: 5000 }).toContain('cierre');
        await pagina.waitForTimeout(1200);
        const r = await pagina.evaluate(() => {
          const img = document.querySelector('#intro-catalogo [data-intro-paso="poster"] img');
          const caja = img.getBoundingClientRect();
          // Zona dibujada de la imagen dentro de su caja (object-fit: contain).
          const escala = Math.min(caja.width / img.naturalWidth, caja.height / img.naturalHeight);
          const w = img.naturalWidth * escala; const h = img.naturalHeight * escala;
          const dibujo = { x: caja.x + (caja.width - w) / 2, y: caja.y + (caja.height - h) / 2, w, h };
          const cierre = document.querySelector('#intro-catalogo .intro-cierre').getBoundingClientRect();
          const textos = [...document.querySelectorAll('#intro-catalogo .intro-cierre > *')].map((n) => n.getBoundingClientRect());
          const barra = document.querySelector('#intro-catalogo .intro-barra').getBoundingClientRect();
          return { dibujo, cierreArriba: Math.min(...textos.map((t) => t.top)), cierreDerecha: Math.max(...textos.map((t) => t.right)), cierre: { x: cierre.x }, barraAbajo: barra.bottom, vw: innerWidth, vh: innerHeight };
        });
        await pagina.screenshot({ path: path.join(CAPTURAS, `poster-${browser.browserType().name()}-${vista.n}.png`) });
        const { dibujo } = r;
        expect(dibujo.y, `${vista.n}: debajo de la barra`).toBeGreaterThanOrEqual(r.barraAbajo);
        if (vista === V844) {
          expect(dibujo.x, `${vista.n}: a la derecha de los textos`).toBeGreaterThanOrEqual(r.cierreDerecha);
          expect(dibujo.w / r.vw).toBeGreaterThan(0.45);
        } else {
          expect(dibujo.y + dibujo.h, `${vista.n}: encima del cierre`).toBeLessThanOrEqual(r.cierreArriba);
          expect(dibujo.w / r.vw, `${vista.n}: ancho de la zapatilla`).toBeGreaterThan(vista.movil ? 0.8 : 0.4);
        }
      } finally { await contexto.close(); }
    }
  });
});
