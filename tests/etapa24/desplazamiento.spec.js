// @ts-check
/* Etapa 24 · Desplazamiento rápido (↑/↓ por tramos, «Ir al inicio», «Ir al final») en el importador y en el editor, y
 * colores del editor como tarjetas completas (foto, nombre, precio y tallas a la vista). SOLO contra 8770 y el Supabase
 * LOCAL; datos « P24».
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { servicio } from '../etapa15/ayudas-panel.js';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, limpiar24, prepararJpg, chat, nombreFoto, exportacion,
  verVista, cargarChat, avanceChat, irAVista
} from './ayudas24.js';

test.setTimeout(300000);
test.use({ actionTimeout: 15000, reducedMotion: 'reduce' });

const CAPTURAS = process.env.CAPTURAS_COLORES || path.join(os.tmpdir(), 'gama-talla-24-colores');
let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24d-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(8); fs.mkdirSync(CAPTURAS, { recursive: true }); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const D = '2026-11-28';
function exportacionLarga() {
  const mensajes = [];
  const archivos = {};
  for (let i = 0; i < 8; i += 1) {
    const h = `09:${String(i).padStart(2, '0')}:00`;
    const f = nombreFoto(9800 + i, D, h);
    archivos[f] = J[i];
    mensajes.push({ f: D, h, t: `NIKE LARGA P24 DAMA TALLA EUR 36 AL EUR 40\nPrecio $${140 + i},000\nColor: ${['Negro', 'Blanco', 'Rojo', 'Azul', 'Verde', 'Gris', 'Beige', 'Rosa'][i]}`, foto: f });
  }
  return exportacion('desplazamiento', chat(mensajes), archivos).zip;
}
const cuerpo = (page) => page.locator('#importador-cuerpo');
const barra = (page, de = 'del importador') => page.getByRole('group', { name: `Desplazamiento rápido ${de}` });
const pos = (page, sel = '#importador-cuerpo') => page.evaluate((s) => { const c = document.querySelector(s); return { top: c.scrollTop, alto: c.clientHeight, total: c.scrollHeight, pagina: document.scrollingElement.scrollTop }; }, sel);
// ¿La barra está entera en el margen derecho que la zona le reserva (más allá del borde de su contenido)?
const enSuMargen = (page, zona) => page.evaluate((zona) => {
  const g = [...document.querySelectorAll('.desplazar')].find((n) => !n.hidden && n.getClientRects().length);
  const c = document.querySelector(zona);
  const r = c.getBoundingClientRect();
  const borde = r.right - (c.offsetWidth - c.clientWidth) - parseFloat(getComputedStyle(c).paddingRight);
  return Boolean(g) && g.getBoundingClientRect().left >= borde - 1;
}, zona);
// Rectángulos que se cruzan (con 1 px de tolerancia).
const cruza = (a, b) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
// ¿La barra tapa algo visible del contenido (controles, etiquetas, fotos, textos y mensajes) o del pie? Siempre se mira:
// la barra no se desvanece, ocupa un espacio propio.
const tapados = (page, zona, pie) => page.evaluate(([zona, pie]) => {
  const g = [...document.querySelectorAll('.desplazar')].find((n) => !n.hidden && n.getClientRects().length);
  if (!g) return ['sin barra'];
  const r = g.getBoundingClientRect();
  const c = document.querySelector(zona).getBoundingClientRect();
  const fuera = [];
  for (const n of document.querySelectorAll(`${zona} :is(input, textarea, select, button, img, label, legend, summary, p, h2, h3, h4, li, .importador-chip), ${pie} :is(button, input, p)`)) {
    const e = n.getBoundingClientRect();
    if (!e.width || !e.height) continue;
    // Lo que se ve de él: dentro de la zona (lo que sobresale está recortado por su desplazamiento); el pie, entero.
    const enZona = n.closest(zona);
    const b = enZona ? { x: Math.max(e.x, c.x), right: Math.min(e.right, c.right), y: Math.max(e.y, c.y), bottom: Math.min(e.bottom, c.bottom) } : { x: e.x, right: e.right, y: e.y, bottom: e.bottom };
    if (b.right - b.x < 1 || b.bottom - b.y < 1) continue;
    if (b.x < r.right - 1 && r.x < b.right - 1 && b.y < r.bottom - 1 && r.y < b.bottom - 1) fuera.push(n.id || n.textContent.trim().slice(0, 30) || n.tagName);
  }
  return fuera;
}, [zona, pie]);

for (const [ancho, alto] of [[1366, 900], [390, 844]]) {
  test(`importador ${ancho}px: abre en «Importar» arriba con el foco en el título; ↑/↓, inicio y final mueven solo la zona; conservan lo escrito y el foco; extremos marcados; teclado`, async ({ page, browserName }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
    // Al abrir el importador: vista «Importar», arriba y con el foco en el título (sin saltos).
    await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
    await expect(importador(page)).toBeVisible();
    await expect(importador(page).locator('#importador-titulo')).toBeFocused();
    expect((await pos(page)).top).toBe(0);

    await cargarChat(page, exportacionLarga());
    await verVista(page, 'Todas');
    await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
    await importador(page).locator('#imp-chat-anadir-seleccion').click();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
    await irAVista(page, 'lote');
    await cuerpo(page).evaluate((c) => { c.scrollTop = 0; });
    const b = barra(page);
    await expect(b).toBeVisible();
    const subir = b.getByRole('button', { name: 'Subir' });
    const bajar = b.getByRole('button', { name: 'Bajar' });
    await expect(subir).toHaveAttribute('aria-disabled', 'true');
    await expect(bajar).not.toHaveAttribute('aria-disabled', 'true');
    // Botones táctiles de al menos 44 px.
    for (const x of [subir, bajar, b.getByRole('button', { name: 'Más opciones de desplazamiento' })]) {
      const r = await x.boundingBox();
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
    }
    // Lo escrito, la selección y el foco se conservan al bajar.
    const campo = importador(page).locator('.importador-ficha .importador-color').first().locator('input[id$="-color"]');
    await campo.fill('NEGRO PRUEBA');
    await campo.evaluate((n) => /** @type {HTMLInputElement} */ (n).setSelectionRange(2, 5));
    const antes = await pos(page);
    // También en celular, la barra va entera en el margen derecho reservado (fuera de lo que se lee).
    expect(await enSuMargen(page, '#importador-cuerpo')).toBe(true);
    await bajar.click();
    await expect.poll(async () => (await pos(page)).top).toBeGreaterThan(antes.top + antes.alto * 0.6);
    const despues = await pos(page);
    expect(despues.top - antes.top).toBeLessThanOrEqual(Math.round(antes.alto * 0.85) + 2);
    expect(despues.pagina).toBe(0); // la página de fondo no se mueve
    await expect(campo).toBeFocused();
    await expect(campo).toHaveValue('NEGRO PRUEBA');
    expect(await campo.evaluate((n) => [/** @type {HTMLInputElement} */ (n).selectionStart, /** @type {HTMLInputElement} */ (n).selectionEnd])).toEqual([2, 5]);
    await expect(subir).not.toHaveAttribute('aria-disabled', 'true');
    if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, `desplazamiento-importador-${ancho}x${alto}.png`) });
    // Posiciones intermedias (también a mitad de un desplazamiento suave): nada tapado.
    for (const f of [0.2, 0.45, 0.7]) {
      await cuerpo(page).evaluate((c, f) => { c.scrollTop = Math.round((c.scrollHeight - c.clientHeight) * f); }, f);
      await page.waitForTimeout(120);
      expect(await tapados(page, '#importador-cuerpo', '#importador .editor-pie'), `a ${Math.round(f * 100)} %`).toEqual([]);
    }
    await cuerpo(page).evaluate((c) => c.scrollBy({ top: c.clientHeight * 0.85, behavior: 'smooth' }));
    await page.waitForTimeout(60);
    expect(await tapados(page, '#importador-cuerpo', '#importador .editor-pie'), 'durante el desplazamiento').toEqual([]);
    // «Más» → «Ir al final»: abajo del todo, ↓ y «Ir al final» no disponibles; el menú se cierra.
    await b.getByRole('button', { name: 'Más opciones de desplazamiento' }).click();
    await expect(b.getByRole('button', { name: 'Más opciones de desplazamiento' })).toHaveAttribute('aria-expanded', 'true');
    await b.getByRole('button', { name: 'Ir al final' }).click();
    await expect.poll(async () => { const p = await pos(page); return p.total - p.alto - p.top; }).toBeLessThanOrEqual(1);
    await expect(bajar).toHaveAttribute('aria-disabled', 'true');
    await expect(b.getByRole('button', { name: 'Más opciones de desplazamiento' })).toHaveAttribute('aria-expanded', 'false');
    // Al final, la barra no tapa nada del contenido ni del pie.
    expect(await tapados(page, '#importador-cuerpo', '#importador .editor-pie')).toEqual([]);
    const pie = await page.locator('#importador .editor-pie').boundingBox();
    const caja = await b.boundingBox();
    expect(cruza(caja, pie)).toBe(false);
    // Teclado: Tab llega a los botones, Intro los activa y Escape cierra «Más» devolviendo el foco.
    await b.getByRole('button', { name: 'Más opciones de desplazamiento' }).focus();
    await page.keyboard.press('Enter');
    await expect(b.getByRole('button', { name: 'Ir al inicio' })).toBeVisible();
    if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, `desplazamiento-mas-${ancho}x${alto}.png`) });
    await page.keyboard.press('Escape');
    await expect(b.getByRole('button', { name: 'Ir al inicio' })).toBeHidden();
    await expect(b.getByRole('button', { name: 'Más opciones de desplazamiento' })).toBeFocused();
    await expect(importador(page)).toBeVisible(); // Escape no cerró el importador
    await subir.focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => { const p = await pos(page); return p.total - p.alto - p.top; }).toBeGreaterThan(1);
    await b.getByRole('button', { name: 'Más opciones de desplazamiento' }).click();
    await b.getByRole('button', { name: 'Ir al inicio' }).click();
    await expect.poll(async () => (await pos(page)).top).toBe(0);
    await expect(subir).toHaveAttribute('aria-disabled', 'true');
    // Tampoco arriba del todo (ni en celular ni en escritorio).
    expect(await tapados(page, '#importador-cuerpo', '#importador .editor-pie')).toEqual([]);
    expect(problemas).toEqual([]);
  });
}

test('editor: los colores como tarjetas completas (foto, nombre, precio y tallas a la vista) y desplazamiento rápido propio', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const [p] = await servicio('POST', '/rest/v1/productos?select=id', [{ nombre: 'EDITOR LARGO P24', marca: 'NIKE', categoria: 'URBANAS', publico: 'unisex', activo: false }], 'return=representation');
  const nombres = ['NEGRO', 'BLANCO', 'ROJO', 'AZUL', 'VERDE', 'GRIS'];
  for (const [i, color] of nombres.entries()) {
    const [v] = await servicio('POST', '/rest/v1/variantes?select=id', [{ producto_id: p.id, color, precio: 150000 + i * 1000, orden: i, activa: true }], 'return=representation');
    await servicio('POST', '/rest/v1/fotos', [{ variante_id: v.id, ruta: `http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/${p.id}/${v.id}/1763350000000-largo${i}.webp`, orden: 0 }]);
    await servicio('POST', '/rest/v1/tallas', [{ variante_id: v.id, talla: '40', activa: true, estado: 'CONFIRMADA', vigencia_desde: new Date(Date.now() - 60e3).toISOString() }, { variante_id: v.id, talla: '41', activa: true, estado: 'CONFIRMADA', vigencia_desde: new Date(Date.now() - 60e3).toISOString() }]);
  }
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.locator('#lista-productos > li').filter({ has: page.getByRole('heading', { name: 'EDITOR LARGO P24', exact: true }) }).getByRole('button', { name: /^Editar/ }).click();
  const editor = page.locator('#editor');
  await expect(editor.locator('#ed-variantes')).toBeVisible();
  // Todos los colores montados, cada uno con su resumen (sin elegir miniaturas ni abrir nada).
  await expect(editor.locator('#ed-variantes > li')).toHaveCount(6);
  for (const [i, color] of nombres.entries()) {
    const r = editor.locator('#ed-variantes > li').nth(i).locator('.editor-variante-resumen');
    await expect(r.locator('.importador-color-resumen-nombre')).toHaveText(color);
    await expect(r.locator('.importador-color-resumen-precio')).toHaveText(`$${(150000 + i * 1000).toLocaleString('es-CO')}`);
    await expect(r.locator('.importador-color-resumen-tallas')).toHaveText('Tallas 40 · 41 · 1 foto');
    await expect(r.locator('img')).toHaveCount(1);
  }
  await expect(editor.locator('#ed-colores-selector')).toHaveCount(0);
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'editor-colores-1366x900.png') });
  // El resumen sigue a lo que se escribe.
  await editor.locator('#ed-variantes > li').nth(2).getByLabel(/^Color/).first().fill('ROJO FUEGO');
  await expect(editor.locator('#ed-variantes > li').nth(2).locator('.importador-color-resumen-nombre')).toHaveText('ROJO FUEGO');
  // Desplazamiento propio del editor (no el de la página).
  const b = barra(page, 'del editor');
  await expect(b).toBeVisible();
  await page.locator('#editor-cuerpo').evaluate((c) => { c.scrollTop = 0; });
  await b.getByRole('button', { name: 'Bajar' }).click();
  await expect.poll(async () => (await pos(page, '#editor-cuerpo')).top).toBeGreaterThan(100);
  expect((await pos(page, '#editor-cuerpo')).pagina).toBe(0);
  expect(await tapados(page, '#editor-cuerpo', '#editor .editor-pie')).toEqual([]);
  // Celular: la barra del editor en su margen reservado; nada tapado en ninguna posición.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(b).toBeVisible();
  const zona = page.locator('#editor-cuerpo');
  for (const f of [0, 0.3, 0.6, 1]) {
    await zona.evaluate((c, f) => { c.scrollTop = Math.round((c.scrollHeight - c.clientHeight) * f); }, f);
    await page.waitForTimeout(120);
    expect(await enSuMargen(page, '#editor-cuerpo'), `editor 390 px a ${f * 100} %`).toBe(true);
    expect(await tapados(page, '#editor-cuerpo', '#editor .editor-pie'), `editor 390 px a ${f * 100} %`).toEqual([]);
  }
  for (const x of [b.getByRole('button', { name: 'Subir' }), b.getByRole('button', { name: 'Bajar' })]) {
    const r = /** @type {any} */ (await x.boundingBox());
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
  }
  await zona.evaluate((c) => { c.scrollTop = Math.round((c.scrollHeight - c.clientHeight) * 0.4); });
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'desplazamiento-editor-390x844.png') });
  expect(problemas.filter((x) => !/fotos-catalogo/.test(x))).toEqual([]);
});
