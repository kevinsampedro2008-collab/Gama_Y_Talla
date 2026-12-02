// @ts-check
/* Etapa 26 · Funciones puras de leer-captura.js (sin OCR ni servidor): limpieza de líneas, referencia, detección del
 * marco y de etiquetas. Se cargan en una página en blanco con el mismo archivo que usa el panel. */
import path from 'node:path';
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('about:blank');
  await page.addScriptTag({ path: path.resolve('admin/leer-captura.js') });
});
const P = (o) => o.map(([texto, confianza]) => ({ texto, confianza }));

test('limpiar líneas: restos de emojis y controles fuera, el texto real se conserva', async ({ page }) => {
  const r = await page.evaluate((casos) => casos.map((c) => window.GamaTallaLeerCaptura.limpiarLinea(c)?.texto ?? null), [
    P([['Precio', 97], ['al', 96], ['por', 96], ['mayor', 96], ['$95,000', 96], ['$', 75], ['6', 86], ['Q', 87]]),
    P([['B', 0], ['Centro', 96], ['Comercial', 96], ['MIAMI', 96], ['local', 96], ['48', 96], ['Y', 66]]),
    P([['Centro', 96], ['Comercial', 96], ['Ficticio', 96], ['local', 96], ['1', 90]]),
    P([['=D', 70]]),
    P([['36', 90]]),
    P([['ONCLOUD', 30], ['DAMA', 30]]),
    P([['40', 95], ['-', 80], ['44', 95], ['©', 60], ['EUR', 95]])
  ]);
  expect(r).toEqual(['Precio al por mayor $95,000', 'Centro Comercial MIAMI local 48', 'Centro Comercial Ficticio local 1', null, '36', null, '40 - 44 EUR']);
});

test('referencia de la foto: solo «Ref» con cifras', async ({ page }) => {
  const r = await page.evaluate(() => ['Ref1495', 'REF 1495', 'Ref.1495', 'ref:2026', 'Referencia', 'Ref', '1495', 'Ref14a5'].map((t) => window.GamaTallaLeerCaptura.referenciaEn(t)));
  expect(r).toEqual(['Ref1495', 'Ref1495', 'Ref1495', 'Ref2026', '', '', '', '']);
});

test('marco de la captura: foto con marco plano, foto a lo ancho y una foto sin marco', async ({ page }) => {
  const r = await page.evaluate(() => {
    const L = window.GamaTallaLeerCaptura;
    const dibujar = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); fn(x, w, h); return x.getImageData(0, 0, w, h); };
    const foto = (x, X, Y, W, H) => { const g = x.createLinearGradient(0, Y, 0, Y + H); g.addColorStop(0, '#d9cfc2'); g.addColorStop(1, '#a89a86'); x.fillStyle = g; x.fillRect(X, Y, W, H); x.fillStyle = '#f2a7c3'; x.fillRect(X + 30, Y + H / 2, W - 60, 20); };
    const texto = (x, y) => { x.fillStyle = '#cfcfcf'; x.font = 'italic 16px Arial'; x.fillText('ONCLOUD DAMA TALLA EUR 36 AL 39', 40, y); };
    const marco = dibujar(400, 520, (x, w, h) => { x.fillStyle = '#161717'; x.fillRect(0, 0, w, h); foto(x, 4, 10, 392, 360); texto(x, 420); texto(x, 460); });
    const ancho = dibujar(400, 520, (x, w, h) => { x.fillStyle = '#161717'; x.fillRect(0, 0, w, h); foto(x, 0, 30, 400, 340); texto(x, 430); });
    const sinMarco = dibujar(400, 400, (x, w, h) => foto(x, 0, 0, w, h));
    const redondo = (d) => (d.encontrada ? { encontrada: true, segura: d.segura, x: Math.round(d.x * 400), y: Math.round(d.y * (d.alto ? 520 : 1)), ancho: Math.round(d.ancho * 400), fondo: d.fondo } : { encontrada: false, motivos: d.motivos });
    return { marco: redondo(L.detectarFoto(marco)), ancho: L.detectarFoto(ancho), sinMarco: L.detectarFoto(sinMarco), rect: L.rectanguloEn(L.detectarFoto(marco), 800, 1040) };
  });
  expect(r.marco).toMatchObject({ encontrada: true, segura: true, x: 4, ancho: 392 });
  expect(r.rect).toEqual({ x: 8, y: 20, ancho: 784, alto: 720 }); // en el original (×2), hacia dentro
  expect(r.ancho.encontrada).toBe(true);
  expect(Math.round(r.ancho.y * 520)).toBe(30);
  expect(Math.round(r.ancho.alto * 520)).toBe(340);
  expect(r.sinMarco).toMatchObject({ encontrada: false });
});

test('etiquetas: una caja clara con texto sí, una zapatilla blanca no', async ({ page }) => {
  const r = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 500; c.height = 400; const x = c.getContext('2d');
    x.fillStyle = '#cdbfae'; x.fillRect(0, 0, 500, 400);
    x.fillStyle = '#f6f6f4'; x.beginPath(); x.ellipse(220, 260, 170, 70, 0, 0, Math.PI * 2); x.fill(); // «zapatilla» blanca
    x.fillStyle = '#ffffff'; x.fillRect(420, 20, 60, 18); x.fillStyle = '#111'; x.font = 'bold 11px Arial'; x.fillText('Ref1495', 426, 33);
    return window.GamaTallaLeerCaptura.detectarEtiquetas(x.getImageData(0, 0, 500, 400));
  });
  expect(r).toHaveLength(1);
  expect(r[0]).toMatchObject({ x0: 420, y0: 20 });
});

test('marco con una foto oscura (zapatillas negras casi del color del marco): la foto se detecta entera', async ({ page }) => {
  const r = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 640; const x = c.getContext('2d');
    x.fillStyle = '#161717'; x.fillRect(0, 0, 400, 640);
    x.fillStyle = '#8a7d72'; x.fillRect(6, 14, 388, 506); // la foto (fondo claro)
    x.fillStyle = '#121313'; x.fillRect(30, 90, 340, 170); x.fillRect(20, 300, 360, 150); // dos zapatillas negras anchas
    x.fillStyle = '#cfcfcf'; x.font = 'bold 16px Arial'; x.fillText('KARL LAGERFELD', 130, 570); x.fillText('(36 A 39 EUR)', 140, 610);
    const d = window.GamaTallaLeerCaptura.detectarFoto(x.getImageData(0, 0, 400, 640));
    return { encontrada: d.encontrada, segura: d.segura, y: Math.round(d.y * 640), alto: Math.round(d.alto * 640), x: Math.round(d.x * 400), ancho: Math.round(d.ancho * 400) };
  });
  expect(r).toMatchObject({ encontrada: true, segura: true, y: 14, alto: 506, x: 6, ancho: 388 });
});

test('adornos: se quitan los emojis (sombreados o planos y altos) y se conserva el texto de cualquier color', async ({ page }) => {
  const r = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 420; c.height = 60; const x = c.getContext('2d');
    x.fillStyle = 'rgb(22,23,23)'; x.fillRect(0, 0, 420, 60);
    // Letras planas de color (azul, rojo, verde) y una blanca con bordes tipo ClearType: todas de la misma altura.
    [['rgb(26,176,255)', 20], ['rgb(255,74,74)', 50], ['rgb(52,209,110)', 80], ['rgb(26,176,255)', 110]].forEach(([col, xx]) => { x.fillStyle = col; x.fillRect(xx, 20, 16, 20); });
    x.fillStyle = 'rgb(200,200,200)'; x.fillRect(140, 20, 14, 20); x.fillStyle = 'rgb(160,110,90)'; x.fillRect(138, 20, 2, 20); x.fillStyle = 'rgb(90,120,170)'; x.fillRect(154, 20, 2, 20);
    // Emoji sombreado (varios tonos dentro): flor rosa con centro amarillo.
    x.fillStyle = 'rgb(240,120,170)'; x.beginPath(); x.arc(200, 30, 12, 0, Math.PI * 2); x.fill(); x.fillStyle = 'rgb(250,210,60)'; x.beginPath(); x.arc(200, 30, 6, 0, Math.PI * 2); x.fill();
    // Emoji plano pero mucho más alto que las letras (como las manos): se quita.
    x.fillStyle = 'rgb(222,170,130)'; x.fillRect(240, 4, 24, 36);
    // Cuadrado plano de color de la altura de las letras: puede ser una letra de color → se conserva.
    x.fillStyle = 'rgb(255,63,201)'; x.fillRect(290, 20, 20, 20);
    return window.GamaTallaLeerCaptura.regionesEmoji(x.getImageData(0, 0, 420, 60), [22, 23, 23]).map((k) => k.x0).sort((a, b) => a - b);
  });
  expect(r).toEqual([188, 240]);
});

test('la caja de una línea es la de las palabras que quedan, sin los restos descartados', async ({ page }) => {
  const r = await page.evaluate(() => window.GamaTallaLeerCaptura.limpiarLinea([
    { texto: 'Y', confianza: 59, caja: { x0: 97, y0: 563, x1: 112, y1: 587 } },
    { texto: 'KARL', confianza: 93, caja: { x0: 120, y0: 567, x1: 164, y1: 580 } },
    { texto: 'LAGERFELD', confianza: 92, caja: { x0: 169, y0: 567, x1: 263, y1: 580 } },
    { texto: 'Y', confianza: 32, caja: { x0: 273, y0: 563, x1: 288, y1: 587 } }
  ]));
  expect(r).toMatchObject({ texto: 'KARL LAGERFELD', caja: { x0: 120, y0: 567, x1: 263, y1: 580 } });
});
