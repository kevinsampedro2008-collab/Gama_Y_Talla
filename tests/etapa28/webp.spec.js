import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const raiz = process.env.GT_PAQUETE_28 || path.resolve(__dirname, '../..');
const trabajador = '/admin/fotos-webp.worker.mjs';
const wasm = '/admin/vendor/jsquash-webp-1.5.0/codec/enc/webp_enc.wasm';
let servidor, base, intentos, trabajadores, fallos;

test.beforeAll(async () => {
  const { CSP_TRABAJADOR_WEBP } = await import('../../scripts/preparar-publicacion.mjs');
  const html = fs.readFileSync(path.join(raiz, 'admin/index.html'), 'utf8');
  const cspPanel = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  expect(cspPanel).not.toContain('wasm-unsafe-eval');
  let cspTrabajador = CSP_TRABAJADOR_WEBP;
  if (process.env.GT_PAQUETE_28) {
    const headers = fs.readFileSync(path.join(raiz, '_headers'), 'utf8');
    const regla = (ruta, nombre) => headers.split('\n')
      .slice(headers.split('\n').indexOf(ruta) + 1)
      .find((linea) => linea.startsWith(`  ${nombre}: `))
      ?.slice(nombre.length + 4);
    cspTrabajador = regla(trabajador, 'Content-Security-Policy');
    expect(cspTrabajador).toBe(CSP_TRABAJADOR_WEBP);
    expect(regla(wasm, 'Content-Type')).toBe('application/wasm');
  }
  servidor = http.createServer((req, res) => {
    const ruta = new URL(req.url, 'http://127.0.0.1').pathname;
    if (ruta === '/admin/') {
      res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': cspPanel });
      return res.end('<!doctype html><title>Fotos ficticias</title><script src="fotos.js" defer></script>');
    }
    if (ruta !== '/admin/fotos.js' && ruta !== trabajador && !ruta.startsWith('/admin/vendor/jsquash-webp-1.5.0/')) {
      return res.writeHead(404).end();
    }
    if (ruta === trabajador) trabajadores += 1;
    if (ruta === wasm) {
      intentos += 1;
      if (fallos > 0) { fallos -= 1; return res.writeHead(503).end(); }
    }
    const fichero = path.join(raiz, ruta);
    if (!fs.existsSync(fichero)) return res.writeHead(404).end();
    const cabeceras = { 'Content-Type': ruta.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', 'Cache-Control': 'no-store' };
    if (ruta === trabajador) cabeceras['Content-Security-Policy'] = cspTrabajador;
    res.writeHead(200, cabeceras);
    fs.createReadStream(fichero).pipe(res);
  });
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${servidor.address().port}/admin/`;
});
test.afterAll(async () => { await new Promise((resolve) => servidor.close(resolve)); });
test.beforeEach(() => { intentos = 0; trabajadores = 0; fallos = 0; });

async function simularFalloNativo(page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, tipo, calidad) {
      original.call(this, callback, tipo === 'image/webp' ? 'image/png' : tipo, calidad);
    };
  });
}

test('WASM real convierte JPEG con EXIF y PNG con alfa, conserva un WebP y cede el hilo', async ({ page, browserName }) => {
  await simularFalloNativo(page);
  await page.goto(base);
  const salida = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 1800; c.height = 1200;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#b21724';
    ctx.fillRect(0, 0, 900, 1200);
    ctx.fillStyle = '#057442';
    ctx.fillRect(900, 600, 900, 600);
    const blob = (tipo) => new Promise((resolve) => c.toBlob(resolve, tipo));
    const previo = await blob('image/webp');
    const firmaPrevia = await GamaTallaFotos.firma(previo);
    const jpeg = await blob('image/jpeg');
    const exif6 = Uint8Array.of(255, 225, 0, 34, 69, 120, 105, 102, 0, 0, 73, 73, 42, 0,
      8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0);
    const girada = new Blob([jpeg.slice(0, 2), exif6, jpeg.slice(2)], { type: 'image/jpeg' });
    const png = await blob('image/png');
    let intervalos = 0;
    const reloj = setInterval(() => intervalos += 1, 10);
    const inicio = performance.now();
    const resultados = await Promise.all([girada, png, jpeg, png, jpeg, png].map((archivo) => GamaTallaFotos.preparar(archivo)));
    clearInterval(reloj);
    const tiempo = performance.now() - inicio;
    const vista = await createImageBitmap(resultados[1].blob);
    const pixel = document.createElement('canvas');
    pixel.width = pixel.height = 1;
    const p = pixel.getContext('2d');
    p.drawImage(vista, 1200, 10, 1, 1, 0, 0, 1, 1);
    vista.close();
    const alfa = p.getImageData(0, 0, 1, 1).data[3];
    const yaWebp = await GamaTallaFotos.preparar(resultados[0].blob);
    return {
      firmaPrevia, tiempo, intervalos, alfa,
      mismas: yaWebp.blob === resultados[0].blob && !yaWebp.recomprimida,
      fotos: await Promise.all(resultados.map(async ({ blob, ancho, alto, pesoFinal }) => ({
        firma: await GamaTallaFotos.firma(blob), ancho, alto, pesoFinal
      })))
    };
  });
  expect(salida.firmaPrevia).toBe('png');
  expect(salida.fotos.map((f) => [f.ancho, f.alto])).toEqual([[1067,1600], ...Array(5).fill([1600,1067])]);
  for (const foto of salida.fotos) {
    expect(foto.firma).toBe('webp');
    expect(foto.pesoFinal).toBeLessThanOrEqual(600 * 1024);
  }
  expect(salida.alfa).toBe(0);
  expect(salida.mismas).toBe(true);
  expect(salida.intervalos).toBeGreaterThan(0);
  expect(intentos).toBe(1);
  console.log(`${browserName}: 6 fotos con WASM en ${Math.round(salida.tiempo)} ms, ${salida.intervalos} intervalos de 10 ms ejecutados.`);
});

test('si el WASM no carga, la misma foto se puede reintentar', async ({ page }) => {
  fallos = 1;
  await simularFalloNativo(page);
  await page.goto(base);
  const salida = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 600; c.height = 400;
    const archivo = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    const error = await GamaTallaFotos.preparar(archivo).then(() => '', (e) => e.message);
    const resultado = await GamaTallaFotos.preparar(archivo);
    return { error, firma: await GamaTallaFotos.firma(resultado.blob) };
  });
  expect(salida.error).toContain('Puedes reintentar');
  expect(salida.firma).toBe('webp');
  expect(intentos).toBe(2);
});

test('la vía nativa no carga la alternativa cuando el navegador devuelve WebP', async ({ page }) => {
  await page.goto(base);
  const salida = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 480; c.height = 640;
    const blob = (tipo) => new Promise((resolve) => c.toBlob(resolve, tipo));
    const firma = await GamaTallaFotos.firma(await blob('image/webp'));
    const final = await GamaTallaFotos.preparar(await blob('image/png'));
    return { nativo: firma === 'webp', tipo: await GamaTallaFotos.firma(final.blob) };
  });
  expect(salida.tipo).toBe('webp');
  expect(intentos).toBe(salida.nativo ? 0 : 1);
  expect(trabajadores).toBe(salida.nativo ? 0 : 1);
});
