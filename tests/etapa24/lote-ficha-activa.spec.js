// @ts-check
/* Etapa 24 · Una ficha activa con todos sus colores a la vista y navegación entre fichas desde el pie.
 * Lote de 15 fichas (una de 13 colores) desde un chat exportado FICTICIO. Recorridos explícitos (sin la ayuda que
 * sigue las vistas). SOLO contra 8770 y el Supabase LOCAL; datos « P24».
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { servicio } from '../etapa15/ayudas-panel.js';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, limpiar24, prepararJpg, chat, nombreFoto, exportacion,
  verVista, cargarChat, avanceChat, irAVista, esperarGuardadoLocal, recargar, propios, elegirCategoria
} from './ayudas24.js';

test.setTimeout(480000);
test.use({ actionTimeout: 15000 });
const CAPTURAS = process.env.CAPTURAS_LOTE || path.join(os.tmpdir(), 'gama-talla-24-lote');

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24l-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(27); fs.mkdirSync(CAPTURAS, { recursive: true }); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const D = '2026-11-26';
const COLORES = ['Negro', 'Blanco', 'Rojo', 'Azul', 'Verde', 'Gris', 'Beige', 'Rosa', 'Morado', 'Naranja', 'Amarillo', 'Cafe', 'Vinotinto'];
// 13 publicaciones del mismo modelo (una ficha con 13 colores) y 14 de modelos distintos: 15 fichas.
function exportacionLote() {
  const mensajes = [];
  const archivos = {};
  for (let i = 0; i < 27; i += 1) {
    const h = `11:${String(i).padStart(2, '0')}:00`;
    const f = nombreFoto(9500 + i, D, h);
    archivos[f] = J[i];
    const modelo = i < 13 ? 'NIKE TRECE P24' : `NIKE LOTE${i - 12} P24`;
    mensajes.push({ f: D, h, t: `${modelo} DAMA Y CABALLERO TALLA EUR 36 AL EUR 44\nPrecio $${120 + i},000\nColor: ${i < 13 ? COLORES[i] : 'Negro'}`, foto: f });
  }
  return exportacion('lote-ficha-activa', chat(mensajes), archivos).zip;
}
const cuerpo = (page) => importador(page).locator('#importador-cuerpo');
const nav = (page) => importador(page).locator('#importador-fichas-nav');
const activa = (page) => importador(page).locator('.importador-ficha');
const acceso = (page, n) => nav(page).getByRole('button', { name: new RegExp(`^Ficha ${n} · `) });
const guardar = (page) => importador(page).locator('#importador-guardar');
async function irAFichaN(page, n) {
  const b = acceso(page, n);
  if (await b.isVisible().catch(() => false)) await b.click();
  else {
    await nav(page).getByRole('button', { name: /^Más fichas/ }).click();
    await nav(page).locator('#importador-fichas-lista').getByRole('button', { name: new RegExp(`^Ficha ${n} · `) }).click();
  }
  await expect(activa(page)).toHaveAttribute('data-numero', String(n));
}
async function cargarLote(page) {
  await cargarChat(page, exportacionLote());
  await verVista(page, 'Todas');
  await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
  await importador(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 240000 });
  await irAVista(page, 'lote');
}
const desborde = (page) => page.evaluate(() => {
  const c = document.getElementById('importador-cuerpo');
  const pie = document.querySelector('#importador .editor-pie');
  return { cuerpo: c.scrollWidth - c.clientWidth, pie: pie.scrollWidth - pie.clientWidth, pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});

test('15 fichas (una de 13 colores): una ficha activa con todas sus fotos a la vista, navegación del pie, lista completa y valores conservados', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargarLote(page);
  // Una sola ficha montada (la activa), con sus 13 colores uno debajo de otro y la foto de cada uno a la vista.
  await expect(activa(page)).toHaveCount(1);
  await expect(activa(page)).toHaveAttribute('data-numero', '1');
  const trece = activa(page);
  await expect(trece.locator('.importador-color')).toHaveCount(13);
  await expect(trece.locator('.importador-color-resumen img')).toHaveCount(13);
  for (let i = 0; i < 13; i += 1) {
    const r = trece.locator('.importador-color').nth(i).locator('.importador-color-resumen');
    await expect(r).toContainText(COLORES[i].toUpperCase());
    await expect(r).toContainText('Tallas 36');
  }
  await expect(importador(page).locator('.importador-colores-selector')).toHaveCount(0); // sin miniaturas que pulsar
  // El pie: la actual destacada, accesos cercanos, «Más fichas» y «Guardar lote» con el recuento de TODO el lote.
  await expect(nav(page)).toBeVisible();
  await expect(acceso(page, 1)).toHaveAttribute('aria-current', 'page');
  await expect(acceso(page, 5)).toBeVisible();
  await expect(guardar(page)).toContainText('(15)');
  expect(await desborde(page)).toEqual({ cuerpo: 0, pie: 0, pagina: 0 });
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'lote-13-colores-1366x900.png') });

  // Escribir en el color 9, leer más abajo, ir a otra ficha y volver: lo escrito y la posición se conservan.
  const campo = trece.locator('.importador-color').nth(8).getByRole('textbox', { name: /^Color/ });
  await campo.fill('MORADO OSCURO');
  await page.waitForTimeout(500);
  await campo.scrollIntoViewIfNeeded();
  const posicion = await cuerpo(page).evaluate((c) => c.scrollTop);
  expect(posicion).toBeGreaterThan(500);
  await irAFichaN(page, 3);
  await expect(activa(page)).toContainText('NIKE LOTE2 P24');
  await irAFichaN(page, 1);
  expect(Math.abs((await cuerpo(page).evaluate((c) => c.scrollTop)) - posicion)).toBeLessThanOrEqual(4);
  await expect(activa(page).locator('.importador-color').nth(8).getByRole('textbox', { name: /^Color/ })).toHaveValue('MORADO OSCURO');
  await expect(activa(page).locator('.importador-color').nth(8).locator('.importador-color-resumen')).toContainText('MORADO OSCURO');

  // «Más fichas»: las 15 con número, nombre y estado; ir a la última; Escape cierra la lista sin cerrar el importador.
  await nav(page).getByRole('button', { name: /^Más fichas/ }).click();
  const lista = nav(page).locator('#importador-fichas-lista');
  // Etapa 24: la cabecera de la lista lleva además «Ver todas como tarjetas» (cambia de modo; no es una ficha).
  await expect(lista.getByRole('button', { name: /^Ficha \d+ · / })).toHaveCount(15);
  await expect(lista.getByRole('button', { name: 'Ver todas como tarjetas' })).toHaveCount(1);
  await expect(lista.getByRole('button', { name: /^Ficha \d+ · / }).first()).toContainText('Ficha 1 · NIKE TRECE P24 · Unisex · 13 colores');
  await page.keyboard.press('Escape');
  await expect(lista).toBeHidden();
  await expect(importador(page)).toBeVisible();
  await irAFichaN(page, 15);
  await expect(acceso(page, 15)).toHaveAttribute('aria-current', 'page');
  // Volver desde otra vista conserva la ficha activa.
  await irAVista(page, 'importar');
  await irAVista(page, 'lote');
  await expect(activa(page)).toHaveAttribute('data-numero', '15');
  // Quitar la activa (la última): pasa a serlo la anterior. Quitar una del medio: la siguiente ocupa su número.
  await activa(page).getByRole('button', { name: /^Quitar la ficha 15/ }).click();
  await expect(activa(page)).toHaveAttribute('data-numero', '14');
  await expect(guardar(page)).toContainText('(14)');
  await irAFichaN(page, 3);
  await expect(activa(page)).toContainText('NIKE LOTE2 P24');
  await activa(page).getByRole('button', { name: /^Quitar la ficha 3/ }).click();
  await expect(activa(page)).toHaveAttribute('data-numero', '3');
  await expect(activa(page)).toContainText('NIKE LOTE3 P24');

  // Validar y guardar: cuentan TODAS las fichas, también las no visibles. Sin categoría, el error lleva a su campo.
  await guardar(page).click();
  await expect(importador(page).locator('#importador-resultado')).toContainText(/datos por corregir|Corrige/, { timeout: 30000 });
  await expect(page.locator(':focus')).toHaveAttribute('id', /-categoria/);
  const enfocada = await page.evaluate(() => document.activeElement.closest('.importador-ficha')?.dataset.numero);
  expect(enfocada).toBeTruthy();
  // Categoría y precio para todas con los ajustes en bloque; después, «Guardar lote» guarda las 13.
  await importador(page).locator('#imp-ajustes summary.importador-ajustes-resumen').click();
  await elegirCategoria(importador(page).locator('#imp-ajustes'), 'URBANAS');
  await importador(page).locator('#imp-ajustes').getByLabel('Sumar al precio del proveedor (COP)').fill('0');
  await importador(page).locator('#imp-ajustes').getByRole('button', { name: /^Aplicar ajustes/ }).click();
  await expect(importador(page).locator('#imp-ajustes-estado')).toContainText('13 fichas actualizadas');
  // Borrador: lo escrito en una ficha no visible se recupera al recargar.
  await esperarGuardadoLocal(page);
  await page.waitForTimeout(600);
  await recargar(page, problemas, browserName);
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(importador(page).locator('#importador-resultado')).toContainText('Borrador recuperado');
  await irAVista(page, 'lote');
  await irAFichaN(page, 1);
  await expect(activa(page).locator('.importador-color').nth(8).getByRole('textbox', { name: /^Color/ })).toHaveValue('MORADO OSCURO');
  await guardar(page).click();
  await expect(importador(page).locator('#importador-resultado')).toContainText('Se guardaron 13 de 13 fichas como ocultas.', { timeout: 300000 });
  const productos = await servicio('GET', `/rest/v1/productos?select=nombre,activo,variantes(color)&nombre=like.*P24&marca=eq.NIKE&order=nombre`);
  expect(productos).toHaveLength(13);
  const conTrece = productos.find((p) => p.nombre === 'TRECE P24');
  expect(conTrece.variantes).toHaveLength(13);
  expect(conTrece.variantes.map((v) => v.color)).toContain('MORADO OSCURO');
  expect(productos.every((p) => p.activo === false)).toBe(true);
  expect(propios(problemas).filter((l) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|stylesheet because its hash/.test(l))).toEqual([]);
});

test('celular y computador: el pie con la ficha actual, «Más fichas» y «Guardar lote» sin desbordes ni botones diminutos', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargarLote(page);
  for (const [ancho, alto] of [[320, 568], [360, 640], [390, 844], [430, 932], [768, 1024], [1366, 900]]) {
    await page.setViewportSize({ width: ancho, height: alto });
    await expect(nav(page)).toBeVisible();
    await expect(guardar(page)).toBeVisible();
    await expect(nav(page).getByRole('button', { name: /^Más fichas/ })).toBeVisible();
    await expect(acceso(page, 1)).toBeVisible();
    const medir = () => page.evaluate(() => {
      const visibles = [...document.querySelectorAll('#importador .editor-pie button')].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
      const r = (b) => b.getBoundingClientRect();
      const pequenos = visibles.filter((b) => r(b).height < 44 || r(b).width < 44).map((b) => b.textContent.trim());
      const fuera = visibles.filter((b) => r(b).left < 0 || r(b).right > document.documentElement.clientWidth + 1).map((b) => b.textContent.trim());
      // Amontonados: dos botones del pie que se pisan.
      const pisados = [];
      visibles.forEach((x, i) => visibles.slice(i + 1).forEach((y) => { const a = r(x), b = r(y); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) pisados.push(`${x.textContent.trim()} / ${y.textContent.trim()}`); }));
      const accesos = [...document.querySelectorAll('#importador-fichas-nav .importador-ficha-acceso')].filter((b) => b.getClientRects().length).map((b) => Number(/^Ficha (\d+)/.exec(b.getAttribute('aria-label'))[1]));
      return { pequenos, fuera, pisados, accesos };
    });
    // Con la activa al principio, en medio y al final: la actual, la anterior y la siguiente que existan.
    for (const n of [1, 8, 15]) {
      await irAFichaN(page, n);
      const medidas = await medir();
      const contexto = `${ancho}px, ficha ${n}`;
      expect(medidas.pequenos, contexto).toEqual([]);
      expect(medidas.fuera, contexto).toEqual([]);
      expect(medidas.pisados, contexto).toEqual([]);
      expect(await desborde(page), contexto).toEqual({ cuerpo: 0, pie: 0, pagina: 0 });
      await expect(guardar(page)).toBeVisible();
      expect(medidas.accesos, contexto).toContain(n);
      // Siempre la anterior y la siguiente que existan (nunca una ficha inexistente; la anterior no cede su sitio).
      if (n > 1) expect(medidas.accesos, contexto).toContain(n - 1);
      if (n < 15) expect(medidas.accesos, contexto).toContain(n + 1);
      expect(medidas.accesos.every((k) => k >= 1 && k <= 15), contexto).toBe(true);
      // En celular y tableta (etapa 24, pie compacto: la navegación comparte fila con el guardado): exactamente la
      // anterior, la actual y la siguiente. En el computador, además, las cercanas que caben.
      if (ancho < 900) expect(medidas.accesos, contexto).toEqual(n === 1 ? [1, 2] : n === 15 ? [14, 15] : [n - 1, n, n + 1]);
      if (ancho >= 1366 && n === 8) expect(medidas.accesos.length, contexto).toBeGreaterThan(3);
    }
    // Cambiar directamente a la vecina desde el pie (sin abrir «Más fichas»).
    await acceso(page, 14).click();
    await expect(activa(page)).toHaveAttribute('data-numero', '14');
    await irAFichaN(page, 1);
    await cuerpo(page).evaluate((c) => { const f = c.querySelector('.importador-ficha'); c.scrollTop = f.offsetTop - 8; });
    if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, `lote-pie-${ancho}x${alto}.png`) });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await nav(page).getByRole('button', { name: /^Más fichas/ }).click();
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'lote-mas-fichas-390x844.png') });
  expect(propios(problemas).filter((l) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|stylesheet because its hash/.test(l))).toEqual([]);
});
