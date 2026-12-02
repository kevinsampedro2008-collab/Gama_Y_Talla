import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, abrirLoteNuevo, importador, ficha, irAFicha,
  irAVista, totalFichas, chat, nombreFoto, crearZip, prepararJpg, cargarChat, seccion, casilla, avanceChat,
  verVista, esperarGuardadoLocal, recargar, contarEscrituras, activarFicha
} from '../etapa24/ayudas24.js';

test.setTimeout(150000);
test.use({ actionTimeout: 15000, serviceWorkers: 'block' });
let admin, jpg;
test.beforeAll(async () => {
  const sitio = process.env.SITIO || 'http://127.0.0.1:8770';
  if (new URL(sitio).origin !== 'http://127.0.0.1:8770') throw new Error('Usa el entorno aislado 8770.');
  admin = await crearUsuario(`etapa28-${Date.now()}@gamaytalla.test`);
  await hacerAdmin(admin.id);
  jpg = await prepararJpg(12);
});
test.afterAll(async () => { if (admin) { await quitarAdmin(admin.id); await borrarUsuario(admin.id); } });
test.beforeEach(async ({ context }) => {
  await context.route('**/*', (r) => {
    const url = new URL(r.request().url());
    return url.hostname === '127.0.0.1' || ['blob:', 'data:'].includes(url.protocol) ? r.fallback() : r.abort();
  });
});

const fecha = '2026-11-26';

const inputFotos = (g) => g.locator('input[data-archivos]:not([data-reemplazar])').first();
const archivo = (name, buffer) => ({ name, buffer, mimeType: 'image/jpeg' });

async function forzarAlternativaWebp(page) {
  await page.addInitScript(() => {
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (fin, tipo, calidad) {
      toBlob.call(this, fin, tipo === 'image/webp' ? 'image/png' : tipo, calidad);
    };
    window.FotoPrueba = { fallo: true, retener: false };
    window.Worker = class extends window.Worker {
      constructor(url, opciones) {
        const webp = String(url).endsWith('fotos-webp.worker.mjs');
        if (webp && window.FotoPrueba.fallo) throw new Error('Worker no disponible en esta prueba');
        super(url, opciones);
        this.webp = webp;
      }
      postMessage(...args) {
        if (this.webp && window.FotoPrueba.retener) window.FotoPrueba.liberar = () => super.postMessage(...args);
        else super.postMessage(...args);
      }
    };
  });
}

test('el editor reintenta la conversión y envía el WebP real una sola vez', async ({ page }) => {
  await forzarAlternativaWebp(page);
  await page.addInitScript(() => {
    const enviar = XMLHttpRequest.prototype.send;
    window.FotosEnviadas = [];
    XMLHttpRequest.prototype.send = function (archivo) {
      // WebKit no expone el cuerpo Blob en route.request().postDataBuffer().
      if (archivo instanceof Blob) window.FotosEnviadas.push(archivo);
      enviar.call(this, archivo);
    };
  });
  await entrarAlPanel(page, admin, { seguirVistas: false });
  const tipos = [];
  await page.route('**/storage/v1/object/fotos-catalogo/**', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    tipos.push(r.request().headers()['content-type']);
    await r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.getByRole('button', { name: 'Agregar zapatilla' }).first().click();
  const editor = page.locator('#editor');
  await inputFotos(editor).setInputFiles(archivo('editor-webp.jpg', jpg[0]));
  const foto = editor.locator('.editor-foto');
  await expect(foto).toHaveClass(/es-error/);
  expect(tipos).toHaveLength(0);
  await page.evaluate(() => { window.FotoPrueba.fallo = false; });
  await foto.getByRole('button', { name: 'Reintentar foto' }).click();
  await expect(foto).toHaveClass(/es-subida/);
  expect(tipos).toEqual(['image/webp']);
  const firmas = await page.evaluate(() => Promise.all(window.FotosEnviadas.map((blob) => GamaTallaFotos.firma(blob))));
  expect(firmas).toEqual(['webp']);
});

test('permite recuperar fotos fallidas y descarta respuestas tardías a fotos quitadas', async ({ page, browserName }, testInfo) => {
  await forzarAlternativaWebp(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  const escrituras = contarEscrituras(page);
  await abrirLoteNuevo(page);
  await irAVista(page, 'lote');
  await inputFotos(ficha(page, 0)).setInputFiles([archivo('se-conserva.jpg', jpg[0]), archivo('borrador-anterior.jpg', jpg[1])]);
  await expect(ficha(page, 0).locator('.editor-foto.es-error')).toHaveCount(2);
  await esperarGuardadoLocal(page);

  await retirarOriginales(page, 'borrador-anterior.jpg');
  await recargar(page, problemas, browserName);
  await page.locator('#boton-importar').click();
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(importador(page).locator('#imp-entrada')).toBeVisible();
  await irAVista(page, 'lote');
  const fotos = ficha(page, 0).locator('.editor-foto');
  const claves = await fotos.evaluateAll((els) => els.map((e) => e.dataset.foto));
  await expect(fotos.nth(0).getByRole('button', { name: 'Reintentar foto' })).toBeVisible();
  await expect(fotos.nth(1).getByRole('button', { name: 'Reintentar foto' })).toHaveCount(0);
  await expect(fotos.nth(1)).toContainText('El archivo original ya no está disponible');
  await fotos.nth(0).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('foto-reintento-390.png') });
  await page.evaluate(() => { window.FotoPrueba.fallo = false; });
  await fotos.nth(0).getByRole('button', { name: 'Reintentar foto' }).click();
  await expect(fotos.nth(0)).toHaveClass(/es-lista/);
  await fotos.nth(1).locator('input[data-reemplazar]').setInputFiles(archivo('borrador-anterior.jpg', jpg[1]));
  await expect(fotos.nth(1)).toHaveClass(/es-lista/);
  expect(await fotos.evaluateAll((els) => els.map((e) => e.dataset.foto))).toEqual(claves);
  await expect(fotos.nth(0).locator('img')).toHaveJSProperty('naturalWidth', 640);
  await expect(fotos.nth(1).locator('img')).toHaveJSProperty('naturalWidth', 640);
  await page.screenshot({ path: testInfo.outputPath('foto-recuperada-390.png') });

  await page.evaluate(() => { window.FotoPrueba.retener = true; });
  await inputFotos(ficha(page, 0)).setInputFiles(archivo('tardia.jpg', jpg[2]));
  await expect.poll(() => page.evaluate(() => typeof window.FotoPrueba.liberar)).toBe('function');
  await importador(page).locator('[data-imp="agregar-ficha"]').click();
  await expect.poll(() => totalFichas(page)).toBe(2);
  await expect(ficha(page, 1).locator('.editor-foto')).toHaveCount(0);
  await activarFicha(page, 1);
  await fotos.last().getByRole('button', { name: /Quitar la foto 3/ }).click();
  await activarFicha(page, 2);
  await page.evaluate(() => { window.FotoPrueba.retener = false; window.FotoPrueba.liberar(); });
  await expect(ficha(page, 1).locator('.editor-foto')).toHaveCount(0);
  await activarFicha(page, 1);
  await expect(fotos).toHaveCount(2);

  await activarFicha(page, 2);
  await page.evaluate(() => {
    window.FotoPrueba.liberar = null;
    window.FotoPrueba.retener = true;
  });
  await inputFotos(ficha(page, 1)).setInputFiles(archivo('termina-al-cerrar.jpg', jpg[3]));
  await expect.poll(() => page.evaluate(() => typeof window.FotoPrueba.liberar)).toBe('function');
  await importador(page).getByRole('button', { name: 'Cerrar el importador' }).click();
  await importador(page).getByRole('button', { name: 'Cerrar y conservar el lote' }).click();
  await expect(importador(page)).toBeHidden();
  await page.evaluate(() => { window.FotoPrueba.retener = false; window.FotoPrueba.liberar(); });
  await page.locator('#boton-importar').click();
  await expect(importador(page).locator('#importador-nav-lote')).toBeVisible();
  await activarFicha(page, 2);
  await expect(ficha(page, 1).locator('.editor-foto.es-lista')).toHaveCount(1);
  expect([escrituras.subir, escrituras.guardar]).toEqual([0, 0]);
});

// Reproduce el formato de los borradores previos al cambio, que podían conservar el error sin guardar el original.
async function retirarOriginales(page, nombre) {
  await page.evaluate(async (nombre) => {
    const db = await window.GamaTallaBorradores.abrirBase();
    const tx = db.transaction('fotos', 'readwrite');
    const fotos = tx.objectStore('fotos');
    const r = fotos.getAll();
    r.onsuccess = () => {
      for (const original of r.result) {
        if (original.clase === 'original' && (!nombre || original.nombre === nombre)) fotos.delete(original.clave);
      }
    };
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = reject; });
  }, nombre);
}

const galeria = 'Otra foto del mismo color';
const otroColor = 'Otro color de la misma zapatilla';
const barra = (page) => importador(page).locator('#imp-chat-barra');
const pub = (page, titulo) => seccion(page).locator('.importador-chat-grupo').filter({
  has: page.getByRole('heading', { level: 4, name: new RegExp(`^Publicación \\d+ · .*\\b${titulo}\\b`) })
});
const rol = (g, foto, opcion) => g.getByRole('group', { name: `La foto ${foto} es` }).getByRole('radio', { name: opcion, exact: true });

function exportacion(modelos) {
  const entradas = [];
  const mensajes = modelos.map(({ titulo, n, dia = fecha }, i) => {
    const minuto = i % 60;
    const hora = `${String(1 + Math.floor(i / 60)).padStart(2, '0')}:${String(minuto).padStart(2, '0')}:00`;
    const fotos = Array.from({ length: n }, (_, j) => {
      const nombre = nombreFoto((i + 1) * 10 + j, dia, hora);
      entradas.push({ ruta: nombre, datos: jpg[(i * 3 + j) % jpg.length], guardar: true });
      return nombre;
    });
    return { f: dia, h: hora, t: `${titulo} HOMBRE $100.000\nEU 40 al 42`, foto: fotos };
  });
  return {
    name: 'chat-ficticio.zip', mimeType: 'application/zip',
    buffer: crearZip([{ ruta: '_chat.txt', datos: chat(mensajes) }, ...entradas])
  };
}

test('recupera el original de una foto fallida al reconectar la misma exportación', async ({ page, browserName }) => {
  await forzarAlternativaWebp(page);
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  const datos = exportacion([{ titulo: 'NIKE CUMBRE P28', n: 1 }]);
  await cargarChat(page, datos);
  await pub(page, 'CUMBRE P28').getByRole('button', { name: 'Añadir esta publicación al lote' }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 30000 });
  await irAVista(page, 'lote');
  const foto = ficha(page, 0).locator('.editor-foto');
  await expect(foto).toHaveClass(/es-error/);
  const clave = await foto.getAttribute('data-foto');
  await esperarGuardadoLocal(page);
  await retirarOriginales(page, null);
  await recargar(page, problemas, browserName);
  await page.locator('#boton-importar').click();
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(importador(page).locator('#imp-entrada')).toBeVisible();
  await irAVista(page, 'lote');
  await expect(foto.getByRole('button', { name: 'Reintentar foto' })).toHaveCount(0);
  await cargarChat(page, datos);
  await irAVista(page, 'lote');
  await page.evaluate(() => { window.FotoPrueba.fallo = false; });
  await foto.getByRole('button', { name: 'Reintentar foto' }).click();
  await expect(foto).toHaveClass(/es-lista/);
  await expect(foto).toHaveAttribute('data-foto', clave);
  await expect(foto.locator('img')).toHaveJSProperty('naturalWidth', 640);
  await expect.poll(() => totalFichas(page)).toBe(1);
});

async function abrirMas(page) {
  const menu = barra(page).getByRole('button', { name: /Más acciones para las publicaciones seleccionadas/ });
  if (await menu.isVisible() && (await menu.getAttribute('aria-expanded')) === 'false') await menu.click();
}
const clasificador = (page, etiqueta) => barra(page).getByRole('button', { name: `${etiqueta} en cada publicación seleccionada` });
async function clasificar(page, etiqueta) {
  await abrirMas(page);
  await clasificador(page, etiqueta).click();
}

test('clasifica cada publicación por separado, conserva decisiones y llena los colores y galerías correctos', async ({ page, browserName }, testInfo) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  const escrituras = contarEscrituras(page);
  const datos = exportacion([
    { titulo: 'NIKE VIENTO P28', n: 2 }, { titulo: 'ADIDAS BRISA P28', n: 3 },
    { titulo: 'SKECHERS RUTA P28', n: 3 }, { titulo: 'PUMA NUBE P28', n: 1 },
    { titulo: 'VANS CAMINO P28', n: 2 }
  ]);
  await cargarChat(page, datos);
  await verVista(page, 'Todas');
  const nike = pub(page, 'VIENTO P28'), adidas = pub(page, 'BRISA P28'), skechers = pub(page, 'RUTA P28');
  const vans = pub(page, 'CAMINO P28');
  await nike.getByRole('button', { name: galeria, exact: true }).click();
  await nike.getByRole('button', { name: 'Añadir esta publicación al lote' }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 30000 });
  await expect(nike.locator('h4')).toBeVisible();
  await expect(nike.locator('.importador-pdf-estado').first()).toHaveText('En el lote');
  await rol(adidas, 3, 'No corresponde').click();
  for (const g of [nike, adidas, skechers, pub(page, 'NUBE P28')]) await casilla(g, 'Seleccionar').check();
  await clasificar(page, otroColor);
  await expect(barra(page)).toContainText('2 publicaciones actualizadas · 3 fotos modificadas.');
  await expect(barra(page)).toContainText('1 ya en el lote, 1 sin fotos adicionales');
  await expect(rol(adidas, 2, otroColor)).toBeChecked();
  await expect(adidas.locator('.importador-chat-principal')).toHaveCount(1);
  await expect(adidas.locator('.importador-chat-foto.es-fuera')).toHaveCount(1);
  await expect(rol(skechers, 3, otroColor)).toBeChecked();
  await expect(rol(vans, 2, otroColor)).not.toBeChecked();
  await expect(rol(nike, 2, galeria)).toBeChecked();

  for (const g of [nike, adidas, pub(page, 'NUBE P28')]) await casilla(g, 'Seleccionar').uncheck();
  await clasificar(page, galeria);
  await expect(barra(page)).toContainText('1 publicación actualizada · 2 fotos modificadas.');
  await esperarGuardadoLocal(page);
  await recargar(page, problemas, browserName);
  await page.locator('#boton-importar').click();
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(importador(page).locator('#imp-entrada')).toBeVisible();
  await irAVista(page, 'revisar');
  await expect(rol(adidas, 2, otroColor)).toBeChecked();
  await expect(rol(skechers, 2, galeria)).toBeChecked();
  await cargarChat(page, datos);
  for (const g of [adidas, skechers]) await casilla(g, 'Seleccionar').check();
  await barra(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 30000 });
  await expect.poll(() => totalFichas(page)).toBe(3);
  await irAFicha(page, /BRISA P28/);
  await expect(ficha(page, 1).locator('.importador-color')).toHaveCount(2);
  await expect(ficha(page, 1).locator('.editor-foto.es-lista')).toHaveCount(2);
  await irAFicha(page, /RUTA P28/);
  await expect(ficha(page, 2).locator('.importador-color')).toHaveCount(1);
  await expect(ficha(page, 2).locator('.editor-foto.es-lista')).toHaveCount(3);
  expect([escrituras.subir, escrituras.guardar]).toEqual([0, 0]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('lote-galeria-390.png') });
});

test('Seleccionar todo incluye 995 publicaciones y las acciones caben en móvil y escritorio', async ({ page, browserName }, testInfo) => {
  await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargarChat(page, exportacion(Array.from({ length: 995 }, (_, i) => ({
    titulo: `NIKE MODELO${i + 1} P28`, n: [0, 39, 994].includes(i) ? 3 : 0
  }))));
  await verVista(page, 'Todas');
  await expect(pub(page, 'MODELO40 P28')).toHaveCount(0);
  await barra(page).getByRole('button', { name: 'Seleccionar todo: 995 publicaciones de esta vista' }).click();
  for (const [width, height] of [[320, 568], [360, 740], [390, 844], [430, 932], [768, 1024], [844, 390], [1366, 800]]) {
    await page.setViewportSize({ width, height });
    await expect(barra(page).locator('#imp-chat-anadir-seleccion')).toBeInViewport();
    await abrirMas(page);
    for (const etiqueta of [galeria, otroColor]) {
      const b = clasificador(page, etiqueta);
      await b.scrollIntoViewIfNeeded();
      await expect(b).toBeInViewport();
      const rect = await b.boundingBox();
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width + 1);
      // Firefox puede redondear un alto CSS de 44 px a 43.99997 al medirlo.
      expect(Math.round(rect.height * 100) / 100).toBeGreaterThanOrEqual(44);
    }
    expect(await page.locator('#importador-cuerpo').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    if ([320, 390, 1366].includes(width)) await page.screenshot({ path: testInfo.outputPath(`revisar-mas-acciones-${width}.png`) });
  }
  const t0 = Date.now();
  await clasificar(page, otroColor);
  await expect(barra(page)).toContainText('3 publicaciones actualizadas · 6 fotos modificadas.');
  await expect(barra(page)).toContainText('992 sin fotos adicionales');
  console.log(`${browserName}: clasificación de 995 publicaciones y repintado en ${Date.now() - t0} ms.`);
  await seccion(page).getByRole('button', { name: /^Mostrar \d+ más/ }).click();
  await expect(rol(pub(page, 'MODELO40 P28'), 2, otroColor)).toBeChecked();
  await page.setViewportSize({ width: 390, height: 844 });
  await clasificar(page, galeria);
  await expect(barra(page)).toContainText('3 publicaciones actualizadas · 6 fotos modificadas.');
  await expect(rol(pub(page, 'MODELO40 P28'), 2, galeria)).toBeChecked();
  expect(await totalFichas(page)).toBe(1);
  await page.screenshot({ path: testInfo.outputPath('revisar-resumen-390.png') });
});
