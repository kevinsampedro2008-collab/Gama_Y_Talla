// @ts-check
/* Etapa 26 · El paquete conjunto (presentación con vídeo + guías del proveedor + «Leer una captura»).
 * Ejecuta el MISMO comando de Netlify (node scripts/preparar-publicacion.mjs) con variables FICTICIAS, como la etapa
 * 17.5, y comprueba sobre «dist» servido desde una carpeta temporal:
 *  - que están el lector (leer-captura.js), Tesseract.js (librería, trabajador, los tres núcleos LSTM y el modelo
 *    español) con sus licencias y notas, las dos guías, los MP4 y pósteres versionados; y nada de pruebas ni trabajo;
 *  - que el OCR funciona con esos archivos y la CSP del panel publicado (sin pedir nada fuera del sitio);
 *  - que la guía del proveedor carga y se amplía, y que la presentación en modo vídeo se reproduce desde «dist».
 * Supabase real bloqueado en Node (sin-red-supabase.cjs) y en el navegador (ruta general). Solo lectura.
 */
import { intentosSupabase } from '../etapa17/sin-red-supabase.cjs';
import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { prepararCapturas } from './ayudas26.js';

test.setTimeout(180000);
const RAIZ = process.cwd();
const ENTORNO = { SUPABASE_URL: 'https://mwhiusocfdwzxnzenfsz.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_FICTICIA_paquete_26', WHATSAPP_COMERCIAL: '+57 300 123 4567' };
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.gz': 'application/gzip' };
const OCR = [
  'admin/leer-captura.js',
  'admin/vendor/tesseract.js-7.0.0/tesseract.min.js', 'admin/vendor/tesseract.js-7.0.0/worker.min.js', 'admin/vendor/tesseract.js-7.0.0/LICENSE.md',
  'admin/vendor/tesseract.js-7.0.0/tesseract.min.js.LICENSE.txt', 'admin/vendor/tesseract.js-7.0.0/worker.min.js.LICENSE.txt', 'admin/vendor/tesseract.js-7.0.0/LEEME.txt',
  'admin/vendor/tesseract.js-core-7.0.0/tesseract-core-lstm.wasm.js', 'admin/vendor/tesseract.js-core-7.0.0/tesseract-core-simd-lstm.wasm.js',
  'admin/vendor/tesseract.js-core-7.0.0/tesseract-core-relaxedsimd-lstm.wasm.js', 'admin/vendor/tesseract.js-core-7.0.0/LICENSE', 'admin/vendor/tesseract.js-core-7.0.0/LEEME.txt',
  'admin/vendor/tessdata-spa-4.0.0_best_int/spa.traineddata.gz', 'admin/vendor/tessdata-spa-4.0.0_best_int/LICENSE', 'admin/vendor/tessdata-spa-4.0.0_best_int/LEEME.txt'
];
const GUIAS = ['assets/images/guias/proveedor-hombre.webp', 'assets/images/guias/proveedor-dama.webp'];

let temporal; let dist; let servidor; let base;
test.beforeAll(async () => {
  temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-paquete26-'));
  dist = path.join(temporal, 'dist');
  const r = spawnSync(process.execPath, [path.join(RAIZ, 'scripts', 'preparar-publicacion.mjs'), '--salida', dist],
    { cwd: RAIZ, env: { ...process.env, ...ENTORNO }, encoding: 'utf8' });
  expect(r.status, r.stderr).toBe(0);
  servidor = http.createServer((req, res) => {
    let ruta = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (ruta.endsWith('/')) ruta += 'index.html';
    const archivo = path.join(dist, ruta);
    if (!archivo.startsWith(dist) || !fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) { res.writeHead(404); return res.end('no existe'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(archivo)] || 'application/octet-stream', 'Content-Length': fs.statSync(archivo).size });
    fs.createReadStream(archivo).pipe(res);
  });
  await new Promise((f) => servidor.listen(0, '127.0.0.1', f));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
test.afterAll(async () => {
  await new Promise((f) => servidor?.close(f));
  if (temporal) fs.rmSync(temporal, { recursive: true, force: true });
});
let intentosAntes = 0;
test.beforeEach(() => { intentosAntes = intentosSupabase().length; });
test.afterEach(() => expect(intentosSupabase().slice(intentosAntes), 'Node no intentó conectar con Supabase').toEqual([]));

// Contexto sin Supabase real (todo se aborta) que registra lo que se pide fuera del sitio servido.
async function contexto(browser, opciones = {}) {
  const c = await browser.newContext({ locale: 'es-CO', serviceWorkers: 'block', ...opciones });
  const fuera = [];
  await c.route(/^https:\/\/[a-z0-9-]+\.supabase\.co\//, (r) => r.abort());
  c.on('request', (r) => { const u = new URL(r.url()); if (!['127.0.0.1'].includes(u.hostname) && !/^(data|blob):/.test(r.url()) && !/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname) && !/supabase\.co$/.test(u.hostname)) fuera.push(r.url()); });
  return { c, fuera };
}
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

test('contenido: lector OCR con licencias, guías, vídeos y pósteres; nada de trabajo ni pruebas', () => {
  for (const f of [...OCR, ...GUIAS]) {
    expect(fs.existsSync(path.join(dist, f)), f).toBe(true);
    expect(sha(path.join(dist, f)), `${f} sin modificar`).toBe(sha(path.join(RAIZ, f)));
  }
  const intro = fs.readdirSync(path.join(dist, 'assets/images/intro'));
  for (const r of [/^presentacion-vertical\.[0-9a-f]{10}\.mp4$/, /^presentacion-amplia\.[0-9a-f]{10}\.mp4$/, /^poster-amplio\.[0-9a-f]{10}\.webp$/, /^poster-compacto\.[0-9a-f]{10}\.webp$/]) expect(intro.some((x) => r.test(x)), String(r)).toBe(true);
  const todos = [];
  const listar = (d) => { for (const x of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, x.name); if (x.isDirectory()) listar(p); else todos.push(path.relative(dist, p).replace(/\\/g, '/')); } };
  listar(dist);
  expect(todos.filter((f) => /\.map$|\.py$|scratchpad|adjuntos|captura-oncloud|tests\/|test-results|\.spec\.js$/.test(f))).toEqual([]);
  expect(todos.filter((f) => f.startsWith('admin/vendor/tess')).length).toBe(OCR.length - 1);
  const peso = (lista) => lista.reduce((a, f) => a + fs.statSync(path.join(dist, f)).size, 0);
  console.log(`Peso añadido al paquete: OCR ${(peso(OCR) / 1048576).toFixed(2)} MB (${OCR.length} archivos) · guías ${(peso(GUIAS) / 1024).toFixed(0)} KB`);
});

test('el OCR funciona desde «dist» con la CSP del panel publicado, sin pedir nada fuera', async ({ browser }) => {
  const { ficticia } = await prepararCapturas();
  const { c, fuera } = await contexto(browser);
  try {
    const pagina = await c.newPage();
    const errores = [];
    pagina.on('pageerror', (e) => errores.push(e.message));
    await pagina.goto(`${base}/admin/`);
    expect(await pagina.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')).toContain("worker-src 'self'");
    const bytes = fs.readFileSync(ficticia).toString('base64');
    const r = await pagina.evaluate(async (b64) => {
      const L = window.GamaTallaLeerCaptura;
      await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = L.RUTAS.libreria; s.onload = ok; s.onerror = mal; document.head.append(s); });
      const abs = (r) => new URL(r, document.baseURI).href;
      const t = await window.Tesseract.createWorker('spa', 1, { workerPath: abs(L.RUTAS.trabajador), corePath: abs(L.RUTAS.nucleo), langPath: abs(L.RUTAS.idiomas), workerBlobURL: false, cacheMethod: 'none' });
      const mapa = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))]));
      const lienzo = document.createElement('canvas'); lienzo.width = mapa.width * 2; lienzo.height = 200 * 2;
      // Texto claro sobre fondo oscuro: se invierte a mano (WebKit no admite ctx.filter).
      const g = lienzo.getContext('2d'); g.drawImage(mapa, 0, 500, mapa.width, 200, 0, 0, lienzo.width, lienzo.height);
      const d = g.getImageData(0, 0, lienzo.width, lienzo.height);
      for (let i = 0; i < d.data.length; i += 4) { const l = 255 - (0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2]); d.data[i] = d.data[i + 1] = d.data[i + 2] = l; }
      g.putImageData(d, 0, 0);
      const { data } = await t.recognize(lienzo);
      await t.terminate();
      return data.text;
    }, bytes);
    expect(r).toContain('NIKE PRUEBA P26');
    expect(r).toMatch(/95[.,]000/);
    expect(errores).toEqual([]);
    expect(fuera).toEqual([]);
  } finally { await c.close(); }
});

test('desde «dist»: la guía del proveedor carga y se amplía; la presentación en vídeo se reproduce', async ({ browser, browserName }) => {
  const { c, fuera } = await contexto(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: browserName !== 'firefox' });
  try {
    const pagina = await c.newPage();
    await pagina.goto(`${base}/?intro=no`);
    await pagina.locator('footer [data-abrir-guia]').click();
    const guia = pagina.locator('#guia-tallas');
    await expect(guia).toBeVisible();
    const img = guia.locator('#guia-prov-hombre img');
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBe(720);
    await guia.getByRole('button', { name: 'Ampliar guía de hombre' }).click();
    await expect(pagina.locator('#guia-zoom .zoom-guia-imagen')).toBeVisible();
    await pagina.keyboard.press('Escape');
    await pagina.keyboard.press('Escape');
    await expect(guia).toBeHidden();
    // Presentación en modo vídeo (forzado), servida desde «dist» con su nombre versionado.
    const videos = [];
    pagina.on('request', (r) => { if (/\.mp4(\?|$)/.test(r.url())) videos.push(path.basename(new URL(r.url()).pathname)); });
    await pagina.goto(`${base}/?intro-depurar&intro-nivel=video`);
    await expect(pagina.locator('#intro-catalogo')).toHaveJSProperty('open', true);
    await expect.poll(() => pagina.evaluate(() => document.querySelector('[data-intro-video] video')?.currentTime || 0), { timeout: 30000 }).toBeGreaterThan(0.5);
    // WebKit no informa de las peticiones de medios: el archivo se lee del propio vídeo.
    const fuente = await pagina.evaluate(() => document.querySelector('[data-intro-video] video')?.currentSrc || '');
    expect(path.basename(new URL(fuente).pathname)).toMatch(/^presentacion-vertical\.[0-9a-f]{10}\.mp4$/);
    if (browserName !== 'webkit') expect(videos[0]).toMatch(/^presentacion-vertical\.[0-9a-f]{10}\.mp4$/);
    expect(fuera).toEqual([]);
  } finally { await c.close(); }
});
