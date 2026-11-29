// @ts-check
/* Etapa 24 · Capturas de «Agregar zapatilla» e «Importar desde WhatsApp» (antes y después del rediseño) y medida de la
 * altura útil del área de trabajo en celular. No comprueba resultados: deja las imágenes en CAPTURAS (por defecto, la
 * carpeta temporal «gama-talla-24-rediseno/<ETIQUETA>») y las medidas en la consola («MEDIDA {…}»).
 * SOLO contra el entorno aislado (8770, Supabase LOCAL); aquí no se guarda nada en Supabase. Datos ficticios « P24».
 */
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, limpiar24, prepararJpg, chat, nombreFoto, exportacion,
  verVista, cargarChat, avanceChat, abrirImportador
} from './ayudas24.js';

test.setTimeout(600000);
const ETIQUETA = process.env.ETIQUETA || 'despues';
const DIR = process.env.CAPTURAS || path.join(os.tmpdir(), 'gama-talla-24-rediseno', ETIQUETA);
const TAMANOS = [[320, 568], [360, 640], [390, 844], [768, 1024], [1366, 768]];

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24c-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(24); fs.mkdirSync(DIR, { recursive: true }); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });

// Abre el importador tal cual (sin pasar a «Lote» como hace la ayuda común): aquí se comprueba la apertura.
const abrirTalCual = async (page) => { await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click(); await expect(importador(page)).toBeVisible(); };
const D = '2026-11-23';
const hora = (i) => { const m = 9 * 60 + i; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`; };
function exportacionCapturas(n = 30) {
  const mensajes = [];
  const archivos = {};
  for (let i = 0; i < n; i += 1) {
    const f = nombreFoto(9100 + i, D, hora(i));
    archivos[f] = J[i % 24];
    const modelo = i < 8 ? 'NIKE RETRO 1 P24' : `NIKE MODELO${i} P24`;
    mensajes.push({ f: D, h: hora(i), t: `${modelo} DAMA Y CABALLERO TALLA EUR 36 AL EUR 44\nPrecio $${100 + i},000\n${i % 3 ? '' : 'Color: Negro con blanco'}`, foto: f });
  }
  return { texto: chat(mensajes), archivos };
}
const captura = async (page, nombre) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(DIR, nombre) });
};
// Proporción de la altura de la ventana que ocupa el área que se desplaza (el contenido de trabajo).
const proporcion = (page, selector) => page.evaluate((s) => {
  const caja = document.querySelector(s);
  const r = caja.getBoundingClientRect();
  return { cuerpo: Math.round(r.height), ventana: window.innerHeight, proporcion: Math.round((r.height / window.innerHeight) * 100) };
}, selector);
const medir = (datos) => console.log(`MEDIDA ${JSON.stringify({ etiqueta: ETIQUETA, ...datos })}`);

test('importador: apertura, revisión del chat y lote', async ({ page }) => {
  await entrarAlPanel(page, admin, { seguirVistas: false });
  for (const [w, h] of TAMANOS) {
    await page.setViewportSize({ width: w, height: h });
    await abrirTalCual(page);
    await captura(page, `importador-apertura-${w}x${h}.png`);
    const scroll = await page.evaluate(() => document.getElementById('importador-cuerpo').scrollTop);
    medir({ caso: 'apertura', w, h, scroll, ...(await proporcion(page, '#importador-cuerpo')) });
    await importador(page).locator('[data-imp="cerrar"]').click();
    const salir = importador(page).getByRole('button', { name: 'Cerrar y conservar el lote' });
    if (await salir.isVisible().catch(() => false)) await salir.click();
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await abrirTalCual(page);
  const x = exportacionCapturas();
  await cargarChat(page, exportacion('capturas-rediseno', x.texto, x.archivos).zip);
  await verVista(page, 'Todas');
  await page.waitForTimeout(1500);
  for (const [w, h] of TAMANOS) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => document.getElementById('imp-chat-modelos')?.scrollIntoView({ block: 'start' }));
    await captura(page, `importador-revision-modelos-${w}x${h}.png`);
    await page.evaluate(() => document.querySelector('#imp-chat .importador-chat-grupo')?.scrollIntoView({ block: 'start' }));
    await captura(page, `importador-revision-${w}x${h}.png`);
    medir({ caso: 'revision', w, h, ...(await proporcion(page, '#importador-cuerpo')) });
  }
  // Selección y añadir: el lote.
  await page.setViewportSize({ width: 1366, height: 768 });
  await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
  await page.setViewportSize({ width: 360, height: 640 });
  await captura(page, 'importador-seleccion-360x640.png');
  medir({ caso: 'seleccion', w: 360, h: 640, ...(await proporcion(page, '#importador-cuerpo')) });
  await importador(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 180000 });
  await importador(page).locator('#importador-nav-lote').click();
  for (const [w, h] of TAMANOS) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => document.querySelector('#importador .importador-ficha')?.scrollIntoView({ block: 'start' }));
    await captura(page, `importador-lote-${w}x${h}.png`);
    medir({ caso: 'lote', w, h, ...(await proporcion(page, '#importador-cuerpo')) });
  }
});

test('editor: zapatilla nueva y con doce colores', async ({ page }) => {
  await entrarAlPanel(page, admin, { seguirVistas: false });
  for (const [w, h] of TAMANOS) {
    await page.setViewportSize({ width: w, height: h });
    await page.locator('#boton-nuevo').click();
    await expect(page.locator('#editor')).toBeVisible();
    await captura(page, `editor-nuevo-${w}x${h}.png`);
    medir({ caso: 'editor', w, h, ...(await proporcion(page, '#editor-cuerpo')) });
    await page.locator('#editor [data-editor="cerrar"]').click();
    const descartar = page.locator('#editor [data-editor="descartar"]');
    if (await descartar.isVisible().catch(() => false)) await descartar.click();
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.locator('#boton-nuevo').click();
  await page.locator('#ed-nombre').fill('RETRO DOCE P24');
  await page.locator('#ed-marca').fill('NIKE');
  const nombres = ['NEGRO', 'BLANCO', 'ROJO', 'AZUL', 'VERDE', 'GRIS', 'BEIGE', 'ROSA', 'MORADO', 'NARANJA', 'AMARILLO', 'CAFE'];
  for (let i = 1; i < 12; i += 1) await page.locator('#ed-agregar-color').click();
  const colores = page.locator('#editor .editor-variante');
  await expect(colores).toHaveCount(12);
  for (let i = 0; i < 12; i += 1) {
    const v = colores.nth(i);
    if (!(await v.locator('input[id$="-color"]').first().isVisible())) await page.locator('#ed-colores-selector .importador-color-chip').nth(i).click();
    await v.locator('input[id$="-color"]').first().fill(nombres[i]);
  }
  for (const [w, h] of TAMANOS) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => document.getElementById('ed-colores-titulo')?.scrollIntoView({ block: 'start' }));
    await captura(page, `editor-doce-colores-${w}x${h}.png`);
  }
  // Zoom del 200 % (equivale a la mitad del ancho CSS) y contenido largo.
  await page.setViewportSize({ width: 683, height: 384 });
  await page.evaluate(() => document.getElementById('ed-colores-titulo')?.scrollIntoView({ block: 'start' }));
  await captura(page, 'editor-doce-colores-zoom200.png');
  const desborde = await page.evaluate(() => document.getElementById('editor-cuerpo').scrollWidth - document.getElementById('editor-cuerpo').clientWidth);
  medir({ caso: 'zoom200-editor', desborde });
});
