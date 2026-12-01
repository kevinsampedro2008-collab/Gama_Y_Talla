// @ts-check
/* Etapa 24 · Pie compacto en el celular y vista «Todas las fichas».
 *  - Pie: la navegación entre fichas y «Guardar (N)» comparten fila cuando caben de verdad y bajan a dos filas
 *    llenas cuando no; el aviso rutinario es una franja de una línea con «Ver aviso» (antes «Ver todo»); sin aviso no
 *    hay fila de aviso; los avisos que piden actuar se ven enteros; la confirmación de cierre sigue en el pie.
 *    Botones de 44 px, sin solapes ni desbordes, de 320 px a computador. Mide el alto del pie y del área útil.
 *  - «Todas las fichas»: selector «Una ficha / Todas las fichas (N)» encima de la lista; tarjetas ligeras (sin
 *    formularios hasta desplegar), varias desplegadas a la vez con cambios independientes; cambiar de modo conserva
 *    datos, posición y la ficha actual; el modo se conserva al cambiar de vista y con la cabecera recogida; un error
 *    abre su ficha y su campo sin salir del modo; validar y guardar cuentan las no visibles; ajustes en bloque y
 *    borrador; «Sugerir colores» con «Solo la ficha actual» sigue siendo UNA ficha; lote de 200 fichas y una ficha de 13
 *    colores sin volver a los bloqueos. Los controles de presentación no escriben nada.
 * Lotes FICTICIOS (pegados o de un chat ficticio). SOLO contra 8770 y el Supabase LOCAL. Emulación de Playwright (no
 * dispositivos físicos).
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, limpiar24, pegarVarias, totalFichas,
  esperarGuardadoLocal, recargar, propios, elegirCategoria, productos24, prepararJpg, chat, nombreFoto, exportacion,
  verVista, cargarChat, avanceChat, irAVista
} from './ayudas24.js';

test.setTimeout(600000);
test.use({ actionTimeout: 15000 });
const CAPTURAS = process.env.CAPTURAS_PIE || path.join(os.tmpdir(), 'gama-talla-24-pie');

let admin;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24p-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); fs.mkdirSync(CAPTURAS, { recursive: true }); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

async function capturar(page, browserName, nombre) {
  if (browserName !== 'chromium') return;
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {}))));
  await page.screenshot({ path: path.join(CAPTURAS, nombre) });
}
const ruido = (l) => propios(l).filter((x) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|stylesheet because its hash/.test(x));
/* Escrituras en Supabase (cualquier método que no sea de lectura), salvo la renovación de la sesión y las consultas de
   capacidades (van por POST pero solo leen). */
function contarEscrituras(page) {
  const e = { lista: [] };
  page.on('request', (r) => { if (/127\.0\.0\.1:54321/.test(r.url()) && !['GET', 'HEAD', 'OPTIONS'].includes(r.method()) && !/\/auth\/v1\/token|\/rpc\/fn_\w*capacidad/.test(r.url())) e.lista.push(`${r.method()} ${r.url()}`); });
  return e;
}
const cuerpo = (page) => importador(page).locator('#importador-cuerpo');
const navFichas = (page) => importador(page).locator('#importador-fichas-nav');
const guardar = (page) => importador(page).locator('#importador-guardar');
const verAviso = (page) => importador(page).locator('#importador-resultado-mas');
const resultado = (page) => importador(page).locator('#importador-resultado');
const selector = (page, modo) => importador(page).locator(`#imp-fichas-modo-${modo}`);
const tarjetas = (page) => importador(page).locator('#imp-fichas > .importador-tarjeta');
const tarjeta = (page, n) => importador(page).locator(`#imp-fichas > .importador-tarjeta[data-numero="${n}"]`);
const desplegar = (page, n) => tarjeta(page, n).locator('.importador-tarjeta-desplegar');
const activa = (page) => importador(page).locator('#imp-fichas > .importador-ficha');
const abrir = async (page) => { await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click(); await expect(importador(page)).toBeVisible(); };
async function cerrarConservando(page) {
  await importador(page).locator('[data-imp="cerrar"]').click();
  const conservar = importador(page).getByRole('button', { name: 'Cerrar y conservar el lote' });
  if (await conservar.isVisible().catch(() => false)) await conservar.click();
  await expect(importador(page)).toBeHidden();
}
const mensajes = (n, desde = 0) => Array.from({ length: n }, (_, k) => { const i = desde + k; return `Nike Modelo${i + 1} P24\nHombre $${100 + (i % 800)}.000\n40 al 42 Euro\nColor: NEGRO`; }).join('\n\n');
// Pegar admite 120 publicaciones de una vez: un lote más grande se crea en tandas.
async function crearFichas(page, n) {
  for (let desde = 0; desde < n; desde += 120) {
    const k = Math.min(120, n - desde);
    const s = await pegarVarias(page, mensajes(k, desde));
    await s.getByRole('button', { name: `Crear ${k} publicaciones` }).click();
    await expect.poll(() => totalFichas(page), { timeout: 180000 }).toBe(desde + k);
  }
}
async function irAFichaN(page, n) {
  const b = navFichas(page).getByRole('button', { name: new RegExp(`^Ficha ${n} · `) });
  if (await b.isVisible().catch(() => false)) await b.click();
  else {
    await navFichas(page).locator('#importador-fichas-mas').click();
    await navFichas(page).locator('#importador-fichas-lista').getByRole('button', { name: new RegExp(`^Ficha ${n} · `) }).click();
  }
  await expect(activa(page)).toHaveAttribute('data-numero', String(n));
}
async function verModo(page, modo) {
  await selector(page, modo).click();
  await expect(selector(page, modo)).toHaveAttribute('aria-pressed', 'true');
}
/* El pie: alto, área útil, filas de botones (navegación y guardado), si cada fila llena su ancho (hasta 819 px), botones
   de menos de 44 px, solapes, botones fuera de la pantalla y desbordes. */
const medirPie = (page) => page.evaluate(() => {
  const pie = document.querySelector('#importador .editor-pie');
  const cs = getComputedStyle(pie);
  const caja = pie.getBoundingClientRect();
  const izq = caja.left + parseFloat(cs.paddingLeft);
  const der = caja.right - parseFloat(cs.paddingRight);
  const r = (b) => b.getBoundingClientRect();
  const visibles = [...pie.querySelectorAll('button')].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden' && !b.closest('#importador-fichas-lista'));
  const pequenos = visibles.filter((b) => r(b).height < 44 || r(b).width < 44).map((b) => b.textContent.trim());
  const pisados = [];
  visibles.forEach((x, i) => visibles.slice(i + 1).forEach((y) => { const a = r(x), b = r(y); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) pisados.push(`${x.textContent.trim()} / ${y.textContent.trim()}`); }));
  const fuera = visibles.filter((b) => r(b).left < -1 || r(b).right > document.documentElement.clientWidth + 1 || r(b).bottom > innerHeight + 1).map((b) => b.textContent.trim());
  const acciones = visibles.filter((b) => b.closest('#importador-fichas-nav, #importador-botones'));
  const filas = new Map();
  for (const b of acciones) { const k = Math.round(r(b).top / 8); if (!filas.has(k)) filas.set(k, []); filas.get(k).push(b); }
  const llenas = [...filas.values()].every((f) => Math.min(...f.map((b) => r(b).left)) <= izq + 2 && Math.max(...f.map((b) => r(b).right)) >= der - 2);
  return {
    alto: Math.round(caja.height), cuerpo: Math.round(document.getElementById('importador-cuerpo').getBoundingClientRect().height),
    filas: filas.size, llenas, pequenos, pisados, fuera, bajoElPie: Math.round(innerHeight - caja.bottom),
    desborde: pie.scrollWidth - pie.clientWidth, pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
});
const ANCHOS = [[320, 568], [360, 640], [390, 844], [430, 932], [768, 1024], [1366, 900]];
function comprobarPie(m, contexto) {
  expect(m.pequenos, contexto).toEqual([]);
  expect(m.pisados, contexto).toEqual([]);
  expect(m.fuera, contexto).toEqual([]);
  expect([m.desborde, m.pagina], contexto).toEqual([0, 0]);
}

test('pie compacto: con aviso («Ver aviso»), con un aviso que pide actuar, sin aviso y con la confirmación de cierre; una fila cuando cabe, dos llenas cuando no', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 390, height: 844 });
  const e = contarEscrituras(page);
  await abrir(page);
  await crearFichas(page, 15);
  await irAFichaN(page, 9);
  await expect(resultado(page)).toContainText('Se crearon 15 publicaciones');
  const medidas = {};
  // 1. Con el aviso rutinario de la creación: una franja con «Ver aviso» (celular); navegación y guardado en una fila desde 360 px.
  for (const [ancho, alto] of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: alto });
    const m = await medirPie(page);
    const contexto = `con aviso, ${ancho}px`;
    medidas[`con aviso ${ancho}x${alto}`] = m;
    comprobarPie(m, contexto);
    expect(m.bajoElPie, contexto).toBe(ancho < 600 ? 0 : m.bajoElPie); // en el celular, pegado al borde inferior
    if (ancho < 820) expect(m.llenas, contexto).toBe(true); // sin huecos grandes
    if (ancho >= 390 && ancho < 600) expect(m.filas, contexto).toBe(1);
    if (ancho < 600) {
      await expect(verAviso(page), contexto).toBeVisible();
      await expect(verAviso(page), contexto).toHaveText('Ver aviso');
      await expect(verAviso(page), contexto).toHaveAttribute('type', 'button');
      expect(m.alto, contexto).toBeLessThanOrEqual(m.filas === 1 ? 110 : 160);
    }
    await expect(guardar(page), contexto).toContainText('(15)');
    await expect(guardar(page), contexto).toHaveAccessibleName('Guardar lote como oculto (15)');
    for (const n of [8, 9, 10]) await expect(navFichas(page).getByRole('button', { name: new RegExp(`^Ficha ${n} · NIKE MODELO${n} P24`) }), contexto).toBeVisible();
    await expect(navFichas(page).locator('#importador-fichas-mas'), contexto).toBeVisible();
    await capturar(page, browserName, `pie-despues-con-aviso-${ancho}x${alto}.png`);
  }
  // «Ver aviso» despliega el texto entero y «Plegar aviso» lo vuelve a la franja.
  await page.setViewportSize({ width: 390, height: 844 });
  await verAviso(page).click();
  await expect(verAviso(page)).toHaveText('Plegar aviso');
  await expect(verAviso(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(resultado(page)).not.toHaveClass(/es-plegado/);
  await capturar(page, browserName, 'pie-despues-aviso-desplegado-390x844.png');
  await verAviso(page).click();
  await expect(verAviso(page)).toHaveText('Ver aviso');
  await expect(resultado(page)).toHaveClass(/es-plegado/);

  // 2. Un aviso que pide actuar (guardar con datos por corregir): entero, sin «Ver aviso»; el foco va al campo.
  await guardar(page).click();
  await expect(resultado(page)).toContainText('datos por corregir. No se guardó nada.');
  await expect(verAviso(page)).toBeHidden();
  await expect(page.locator(':focus')).toHaveAttribute('id', /-categoria/);
  for (const [ancho, alto] of ANCHOS.slice(0, 4)) {
    await page.setViewportSize({ width: ancho, height: alto });
    const m = await medirPie(page);
    comprobarPie(m, `aviso que pide actuar, ${ancho}px`);
    expect(await resultado(page).evaluate((n) => n.scrollWidth <= n.clientWidth + 1 && getComputedStyle(n.querySelector('p')).whiteSpace !== 'nowrap'), `${ancho}px`).toBe(true);
    await capturar(page, browserName, `pie-despues-aviso-actuar-${ancho}x${alto}.png`);
  }

  // 3. La confirmación de cierre sigue en el pie, con sus tres acciones, sin solapes; «Seguir editando» la quita.
  await page.setViewportSize({ width: 360, height: 640 });
  await importador(page).locator('[data-imp="cerrar"]').click();
  const salida = importador(page).locator('#importador-salida');
  await expect(salida).toBeVisible();
  comprobarPie(await medirPie(page), 'confirmación de cierre');
  await capturar(page, browserName, 'pie-despues-confirmar-cierre-360x640.png');
  await salida.getByRole('button', { name: 'Seguir editando' }).click();
  await expect(salida).toBeHidden();
  await expect(guardar(page)).toBeVisible();

  // 4. Sin aviso (al volver a abrir, el pie empieza sin aviso): sin fila de aviso; una sola fila desde 360 px.
  await cerrarConservando(page);
  await abrir(page);
  await importador(page).locator('#importador-nav').getByRole('button', { name: /^Lote/ }).click();
  await expect(resultado(page)).toBeEmpty();
  await expect(importador(page).locator('.editor-mensajes')).toBeHidden();
  for (const [ancho, alto] of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: alto });
    const m = await medirPie(page);
    const contexto = `sin aviso, ${ancho}px`;
    medidas[`sin aviso ${ancho}x${alto}`] = m;
    comprobarPie(m, contexto);
    if (ancho < 820) expect(m.llenas, contexto).toBe(true);
    if (ancho >= 360 && ancho < 600) { expect(m.filas, contexto).toBe(1); expect(m.alto, contexto).toBeLessThanOrEqual(62); }
    await capturar(page, browserName, `pie-despues-sin-aviso-${ancho}x${alto}.png`);
  }
  if (browserName === 'chromium') fs.writeFileSync(path.join(CAPTURAS, `medidas-pie-${browserName}.json`), JSON.stringify(medidas, null, 1));
  expect(e.lista).toEqual([]);
  expect(ruido(problemas)).toEqual([]);
});

test('una ficha y todas: tarjetas ligeras, varias desplegadas con cambios independientes; el modo, la ficha actual, los datos y la posición se conservan; sin escrituras', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 390, height: 844 });
  const e = contarEscrituras(page);
  await abrir(page);
  await crearFichas(page, 15);
  await irAFichaN(page, 9);
  // En «Una ficha»: escribir en la 9 y leer más abajo.
  const precio9 = activa(page).getByLabel(/^Precio de venta/).first();
  await precio9.fill('189000');
  // El lugar de lectura al cambiar de modo (el selector está encima de la ficha: se lleva al centro para pulsarlo).
  await selector(page, 'todas').evaluate((n) => n.scrollIntoView({ block: 'center' }));
  const lugarUna = await cuerpo(page).evaluate((c) => Math.round(c.scrollTop));
  expect(lugarUna).toBeGreaterThan(0);
  // El selector: dos botones de tipo «button» con el estado pulsado.
  for (const m of ['una', 'todas']) await expect(selector(page, m)).toHaveAttribute('type', 'button');
  await expect(selector(page, 'una')).toHaveAttribute('aria-pressed', 'true');
  await expect(selector(page, 'todas')).toHaveText('Todas las fichas (15)');

  // «Todas las fichas»: 15 tarjetas reales, ninguna con formularios montados; la 9 es la actual.
  await verModo(page, 'todas');
  await expect(selector(page, 'todas')).toBeFocused();
  await expect(tarjetas(page)).toHaveCount(15);
  await expect(importador(page).locator('#imp-fichas .importador-ficha-articulo')).toHaveCount(0);
  await expect(tarjeta(page, 9)).toHaveClass(/es-actual/);
  await expect(tarjeta(page, 9)).toContainText('Ficha actual');
  await expect(tarjeta(page, 9).getByRole('heading', { name: 'Ficha 9 · NIKE MODELO9 P24 · Hombre' })).toBeVisible();
  await expect(tarjeta(page, 9)).toContainText('1 color');
  await expect(tarjeta(page, 9).locator('.importador-tarjeta-foto')).toBeVisible();
  await expect(desplegar(page, 9)).toHaveAccessibleName('Configurar la ficha 9 · NIKE MODELO9 P24 · Hombre');
  // El pie en «Todas»: sin anterior/actual/siguiente; «Una ficha» y «Guardar» con su recuento.
  await expect(navFichas(page).locator('.importador-ficha-acceso')).toHaveCount(0);
  await expect(navFichas(page).getByRole('button', { name: /^Una ficha/ })).toBeVisible();
  await expect(guardar(page)).toContainText('(15)');
  comprobarPie(await medirPie(page), 'pie en «Todas»');

  // Varias desplegadas a la vez, cada una con su configuración completa y cambios independientes. Con el teclado, el
  // foco se queda en el botón (con el ratón, Safari/WebKit no enfoca botones al pulsarlos).
  await desplegar(page, 2).focus();
  await page.keyboard.press('Enter');
  await expect(desplegar(page, 2)).toHaveAttribute('aria-expanded', 'true');
  await expect(desplegar(page, 2)).toBeFocused();
  await desplegar(page, 5).click();
  await expect(desplegar(page, 2)).toHaveAttribute('aria-expanded', 'true'); // la otra sigue desplegada
  await expect(importador(page).locator('#imp-fichas .importador-ficha-articulo')).toHaveCount(2);
  await expect(tarjeta(page, 5)).toHaveClass(/es-actual/);
  await expect(tarjeta(page, 9)).not.toHaveClass(/es-actual/);
  await expect(tarjeta(page, 2).getByRole('checkbox', { name: 'Incluir en el guardado' })).toBeChecked();
  await expect(tarjeta(page, 2).getByRole('button', { name: /^Quitar la ficha 2/ })).toBeVisible();
  await tarjeta(page, 2).getByLabel(/^Precio de venta/).first().fill('150000');
  await tarjeta(page, 5).getByRole('textbox', { name: /^Color/ }).first().fill('AZUL REY');
  await page.waitForTimeout(700); // los repintados diferidos de escribir
  await expect(tarjeta(page, 2).getByLabel(/^Precio de venta/).first()).toHaveValue(/150[.,]?000/);
  await expect(tarjeta(page, 5).getByRole('textbox', { name: /^Color/ }).first()).toHaveValue('AZUL REY');
  await expect(tarjeta(page, 5)).toHaveClass(/es-actual/); // donde se trabaja
  await tarjeta(page, 2).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  await capturar(page, browserName, 'todas-dos-desplegadas-390x844.png');
  if (browserName === 'chromium') {
    // Solo capturas: el final de la 2 desplegada, la 3 y la 4 plegadas y el comienzo de la 5 desplegada, a la vez.
    for (const [ancho, alto] of [[390, 844], [1366, 900]]) {
      await page.setViewportSize({ width: ancho, height: alto });
      await tarjeta(page, 3).evaluate((n) => n.scrollIntoView({ block: 'start' }));
      await cuerpo(page).evaluate((c, d) => { c.scrollTop -= d; }, ancho < 600 ? 150 : 220);
      await capturar(page, browserName, `todas-2-y-5-desplegadas-${ancho}x${alto}.png`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
  }
  // Plegar la 2 no toca la 5; volver a desplegar la 2 conserva lo escrito.
  await desplegar(page, 2).click();
  await expect(desplegar(page, 2)).toHaveAttribute('aria-expanded', 'false');
  await expect(tarjeta(page, 5).getByRole('textbox', { name: /^Color/ }).first()).toHaveValue('AZUL REY');
  await desplegar(page, 2).click();
  await expect(tarjeta(page, 2).getByLabel(/^Precio de venta/).first()).toHaveValue(/150[.,]?000/);

  // Cambiar de vista y volver, y recoger la cabecera: sigue en «Todas», con las mismas desplegadas; el selector se alcanza.
  await importador(page).locator('#importador-nav').getByRole('button', { name: 'Importar' }).click();
  await importador(page).locator('#importador-nav').getByRole('button', { name: /^Lote/ }).click();
  await expect(selector(page, 'todas')).toHaveAttribute('aria-pressed', 'true');
  await expect(importador(page).locator('#imp-fichas .importador-ficha-articulo')).toHaveCount(2);
  await importador(page).locator('#importador-cabecera-alternar').click();
  await expect(importador(page)).toHaveAttribute('data-cabecera', 'recogida');
  await selector(page, 'una').scrollIntoViewIfNeeded();
  await expect(selector(page, 'una')).toBeVisible();
  await importador(page).locator('#importador-cabecera-alternar').click();

  // La ficha actual es la última desplegada o en la que se trabaja: escribir en la 5 la hace la actual.
  await tarjeta(page, 5).getByRole('textbox', { name: /^Color/ }).first().focus();
  await expect(tarjeta(page, 5)).toHaveClass(/es-actual/);
  await expect(tarjeta(page, 2)).not.toHaveClass(/es-actual/);
  // Posición en «Todas»; «Una ficha» desde el pie (siempre a mano, sin desplazar): la actual (la 5) con lo escrito.
  await tarjeta(page, 12).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  const lugarTodas = await cuerpo(page).evaluate((c) => Math.round(c.scrollTop));
  await navFichas(page).getByRole('button', { name: /^Una ficha/ }).click();
  await expect(selector(page, 'una')).toHaveAttribute('aria-pressed', 'true');
  await expect(activa(page)).toHaveCount(1);
  await expect(activa(page)).toHaveAttribute('data-numero', '5');
  await expect(activa(page).getByRole('textbox', { name: /^Color/ }).first()).toHaveValue('AZUL REY');
  await expect(page.locator(':focus')).toHaveAttribute('id', /-titulo$/);
  // Desde «Más» del pie se vuelve a «Todas», donde estaba.
  await navFichas(page).locator('#importador-fichas-mas').click();
  await navFichas(page).getByRole('button', { name: 'Ver todas como tarjetas' }).click();
  await expect(selector(page, 'todas')).toHaveAttribute('aria-pressed', 'true');
  expect(Math.abs((await cuerpo(page).evaluate((c) => Math.round(c.scrollTop))) - lugarTodas)).toBeLessThanOrEqual(4);
  // «Ver sola» en la 9: «Una ficha» con la 9, lo escrito y su lugar de lectura.
  await tarjeta(page, 9).getByRole('button', { name: /^Ver sola la ficha 9/ }).click();
  await expect(selector(page, 'una')).toHaveAttribute('aria-pressed', 'true');
  await expect(activa(page)).toHaveAttribute('data-numero', '9');
  await expect(activa(page).getByLabel(/^Precio de venta/).first()).toHaveValue(/189[.,]?000/);
  expect(Math.abs((await cuerpo(page).evaluate((c) => Math.round(c.scrollTop))) - lugarUna)).toBeLessThanOrEqual(4);
  await expect(page.locator(':focus')).toHaveAttribute('id', /-titulo$/);
  // El pie vuelve a «‹ 8 · Ficha 9 · 10 ›».
  await expect(navFichas(page).getByRole('button', { name: /^Ficha 8 · / })).toBeVisible();
  await expect(navFichas(page).getByRole('button', { name: /^Ficha 10 · / })).toBeVisible();
  // Nada de esto escribe en Supabase; el desplazamiento rápido sigue.
  await expect(importador(page).locator('#importador-formulario .desplazar')).toHaveCount(1);
  expect(e.lista).toEqual([]);

  // Borrador: lo escrito en «Todas» se recupera al recargar y continuar el borrador.
  await esperarGuardadoLocal(page);
  await page.waitForTimeout(600);
  await recargar(page, problemas, browserName);
  await abrir(page);
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await importador(page).locator('#importador-nav').getByRole('button', { name: /^Lote/ }).click();
  // Al recargar, el panel hace sus consultas de siempre (algunas por POST, de solo lectura): se cuenta desde aquí.
  e.lista.length = 0;
  await verModo(page, 'todas');
  await desplegar(page, 2).click();
  await desplegar(page, 5).click();
  await expect(tarjeta(page, 2).getByLabel(/^Precio de venta/).first()).toHaveValue(/150[.,]?000/);
  await expect(tarjeta(page, 5).getByRole('textbox', { name: /^Color/ }).first()).toHaveValue('AZUL REY');
  expect(e.lista).toEqual([]);
  expect(ruido(problemas)).toEqual([]);
});

test('en «Todas»: un error abre su ficha y su campo sin salir del modo; «Sugerir colores» sigue con la ficha actual; ajustes en bloque y guardado de las no visibles', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 1366, height: 900 });
  await abrir(page);
  await crearFichas(page, 15);
  await verModo(page, 'todas');
  // Una ficha fuera del guardado: se dice en su tarjeta.
  await desplegar(page, 1).click();
  await tarjeta(page, 1).getByRole('checkbox', { name: 'Incluir en el guardado' }).uncheck();
  await desplegar(page, 1).click();
  await expect(tarjeta(page, 1)).toContainText('Fuera del guardado');
  await expect(guardar(page)).toContainText('(14)');
  // Todas plegadas y lejos: guardar valida las 14 incluidas; el error lleva a la primera (la 2), desplegada, y a su campo.
  await tarjeta(page, 15).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  await guardar(page).click();
  await expect(resultado(page)).toContainText('datos por corregir. No se guardó nada.');
  await expect(selector(page, 'todas')).toHaveAttribute('aria-pressed', 'true');
  await expect(desplegar(page, 2)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator(':focus')).toHaveAttribute('id', /-categoria/);
  expect(await page.evaluate(() => document.activeElement.closest('.importador-tarjeta')?.dataset.numero)).toBe('2');
  await expect(page.locator(':focus')).toBeInViewport();
  await expect(tarjeta(page, 7)).toContainText(/\d errores?/);
  await expect(tarjeta(page, 7).locator('.importador-tarjeta-desplegar')).toHaveAttribute('aria-expanded', 'false');
  await capturar(page, browserName, 'todas-error-campo-1366x900.png');

  // «Sugerir colores»: «Solo la ficha actual» nombra la actual y cuenta solo sus colores, en ambos modos.
  const sugerir = importador(page).locator('#imp-sugerir');
  await sugerir.locator('summary').click();
  await expect(sugerir).toContainText('Solo la ficha actual (Ficha 2 · NIKE MODELO2 P24');
  await expect(sugerir.getByRole('button', { name: /^Buscar sugerencias/ })).toHaveText('Buscar sugerencias (1 color)');
  await desplegar(page, 7).click();
  await expect(sugerir).toContainText('Solo la ficha actual (Ficha 7 · NIKE MODELO7 P24');
  await tarjeta(page, 2).getByRole('textbox', { name: /^Color/ }).first().focus();
  await expect(sugerir).toContainText('Solo la ficha actual (Ficha 2 · NIKE MODELO2 P24');
  await expect(sugerir.getByRole('button', { name: /^Buscar sugerencias/ })).toHaveText('Buscar sugerencias (1 color)');
  await verModo(page, 'una');
  await expect(activa(page)).toHaveAttribute('data-numero', '2');
  await expect(sugerir).toContainText('Solo la ficha actual (Ficha 2 · NIKE MODELO2 P24');
  await verModo(page, 'todas');
  await sugerir.locator('summary').click();

  // Ajustes en bloque (categoría y precio) para las editables: después, «Guardar» guarda las 14 incluidas, también las plegadas.
  await importador(page).locator('#imp-ajustes summary.importador-ajustes-resumen').click();
  await elegirCategoria(importador(page).locator('#imp-ajustes'), 'URBANAS');
  await importador(page).locator('#imp-ajustes').getByLabel('Sumar al precio del proveedor (COP)').fill('20000');
  await importador(page).locator('#imp-ajustes').getByRole('button', { name: /^Aplicar ajustes/ }).click();
  await expect(importador(page).locator('#imp-ajustes-estado')).toContainText('15 fichas actualizadas');
  await expect(tarjeta(page, 9).locator('.importador-tarjeta-colores')).toContainText('128.000');
  await importador(page).locator('#imp-ajustes summary.importador-ajustes-resumen').click();
  await guardar(page).click();
  await expect(resultado(page)).toContainText('Se guardaron 14 de 14 fichas como ocultas.', { timeout: 300000 });
  await expect(tarjeta(page, 15)).toContainText('Guardada');
  await expect(tarjeta(page, 1)).not.toContainText('Guardada');
  const productos = await productos24();
  expect(productos).toHaveLength(14);
  expect(productos.every((p) => p.activo === false)).toBe(true);
  await tarjeta(page, 3).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  await capturar(page, browserName, 'todas-guardadas-1366x900.png');
  expect(ruido(problemas)).toEqual([]);
});

const D = '2026-11-28';
const COLORES = ['Negro', 'Blanco', 'Rojo', 'Azul', 'Verde', 'Gris', 'Beige', 'Rosa', 'Morado', 'Naranja', 'Amarillo', 'Cafe', 'Vinotinto'];
test('lote grande (200 fichas) y una ficha de 13 colores: tarjetas ligeras, formularios al desplegar, sin reconstruir el lote al escribir', async ({ page, browserName }) => {
  test.setTimeout(900000);
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 1366, height: 900 });
  await abrir(page);
  await crearFichas(page, 200);
  const e = contarEscrituras(page);
  // Pasar a «Todas» con 200 fichas: lo que tarda el clic (JavaScript + diseño), sin formularios montados.
  const tiempos = {};
  tiempos.todas200 = await page.evaluate(() => {
    const b = document.getElementById('imp-fichas-modo-todas');
    const t0 = performance.now();
    b.click();
    document.body.getBoundingClientRect(); void document.body.offsetHeight; // fuerza el diseño
    return Math.round(performance.now() - t0);
  });
  await expect(tarjetas(page)).toHaveCount(200);
  await expect(importador(page).locator('#imp-fichas .importador-ficha-articulo')).toHaveCount(0);
  // Desplegar una del final y escribir: las demás tarjetas NO se reconstruyen (el mismo nodo) y lo escrito se conserva.
  await tarjetas(page).nth(2).evaluate((n) => { /** @type {any} */ (n).__marca = 'sin-reconstruir'; });
  await tarjeta(page, 150).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  tiempos.desplegar = await page.evaluate(() => {
    const t0 = performance.now();
    document.querySelector('#imp-fichas > .importador-tarjeta[data-numero="150"] .importador-tarjeta-desplegar').click();
    void document.body.offsetHeight;
    return Math.round(performance.now() - t0);
  });
  const modelo = tarjeta(page, 150).getByLabel(/^Modelo/).first();
  await modelo.click();
  await modelo.press('End');
  await modelo.pressSequentially(' X', { delay: 60 });
  await page.waitForTimeout(800);
  await expect(modelo).toBeFocused();
  await expect(modelo).toHaveValue(/ X$/);
  expect(await tarjetas(page).nth(2).evaluate((n) => /** @type {any} */ (n).__marca)).toBe('sin-reconstruir');
  // La última se alcanza recorriendo la lista continua.
  await tarjeta(page, 200).scrollIntoViewIfNeeded();
  await expect(tarjeta(page, 200)).toBeInViewport();
  // En el celular: la lista sigue siendo continua y el pie, compacto.
  await page.setViewportSize({ width: 360, height: 640 });
  comprobarPie(await medirPie(page), '200 fichas en «Todas», 360px');
  tiempos.volverUna = await page.evaluate(() => {
    const b = document.getElementById('imp-fichas-modo-una');
    const t0 = performance.now();
    b.click();
    void document.body.offsetHeight;
    return Math.round(performance.now() - t0);
  });
  await expect(activa(page)).toHaveAttribute('data-numero', '150');
  expect(e.lista).toEqual([]);
  // Umbrales generosos (emulación en un portátil): lo que importa es no volver a los bloqueos de varios segundos.
  expect(tiempos.todas200, JSON.stringify(tiempos)).toBeLessThan(2500);
  expect(tiempos.desplegar, JSON.stringify(tiempos)).toBeLessThan(1500);
  if (browserName === 'chromium') fs.writeFileSync(path.join(CAPTURAS, `tiempos-${browserName}.json`), JSON.stringify(tiempos));
  console.log(`[${browserName}] tiempos ${JSON.stringify(tiempos)}`);

  // Una ficha de 13 colores (chat ficticio): su tarjeta dice 13 colores y, desplegada, los 13 uno debajo de otro.
  await page.setViewportSize({ width: 1366, height: 900 });
  await importador(page).locator('[data-imp="cerrar"]').click();
  const descartar = importador(page).getByRole('button', { name: 'Descartar el lote' });
  if (await descartar.isVisible().catch(() => false)) await descartar.click();
  await expect(importador(page)).toBeHidden();
  await abrir(page);
  const nuevo = importador(page).getByRole('button', { name: /^Empezar un lote nuevo|^Nuevo lote/ }).first();
  if (await nuevo.isVisible().catch(() => false)) await nuevo.click();
  const J = await prepararJpg(15);
  const lista = [];
  const archivos = {};
  for (let i = 0; i < 15; i += 1) {
    const h = `12:${String(i).padStart(2, '0')}:00`;
    const f = nombreFoto(9700 + i, D, h);
    archivos[f] = J[i];
    const modeloChat = i < 13 ? 'NIKE TRECE P24' : `NIKE OTRA${i - 12} P24`;
    lista.push({ f: D, h, t: `${modeloChat} DAMA Y CABALLERO TALLA EUR 36 AL EUR 44\nPrecio $${120 + i},000\nColor: ${i < 13 ? COLORES[i] : 'Negro'}`, foto: f });
  }
  await cargarChat(page, exportacion('pie-todas-13', chat(lista), archivos).zip);
  await verVista(page, 'Todas');
  await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
  await importador(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 240000 });
  await irAVista(page, 'lote');
  await verModo(page, 'todas');
  await expect(tarjetas(page)).toHaveCount(3);
  await expect(tarjeta(page, 1)).toContainText('13 colores');
  await expect(tarjeta(page, 1).locator('.importador-tarjeta-colores')).toContainText('y 9 más');
  await expect(tarjeta(page, 1).locator('.importador-tarjeta-foto img')).toHaveCount(1);
  await desplegar(page, 1).click();
  await expect(tarjeta(page, 1).locator('.importador-color')).toHaveCount(13);
  await desplegar(page, 3).click();
  await expect(tarjeta(page, 1).locator('.importador-color')).toHaveCount(13); // la otra sigue desplegada
  await tarjeta(page, 1).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  await capturar(page, browserName, 'todas-13-colores-1366x900.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await tarjeta(page, 1).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  await capturar(page, browserName, 'todas-13-colores-390x844.png');
  expect(ruido(problemas)).toEqual([]);
});

test('todas en el celular y en el computador (320, 360, 390, 430, tableta y computador): tarjetas sin desbordes, botones de 44 px', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 1366, height: 900 });
  await abrir(page);
  await crearFichas(page, 120);
  await verModo(page, 'todas');
  await desplegar(page, 110).click();
  await desplegar(page, 112).click();
  for (const [ancho, alto] of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: alto });
    await tarjeta(page, 109).evaluate((n) => n.scrollIntoView({ block: 'start' }));
    const m = await page.evaluate(() => {
      const r = (b) => b.getBoundingClientRect();
      const ids = ['109', '110', '111', '112'];
      const botones = ids.flatMap((n) => [...document.querySelectorAll(`#imp-fichas > .importador-tarjeta[data-numero="${n}"] .importador-tarjeta-acciones button`)]).filter((b) => b.getClientRects().length);
      const pequenos = botones.filter((b) => r(b).height < 44 || r(b).width < 44).map((b) => b.textContent.trim());
      const c = document.getElementById('importador-cuerpo');
      const anchas = ids.map((n) => document.querySelector(`#imp-fichas > .importador-tarjeta[data-numero="${n}"]`)).filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.dataset.numero);
      return { pequenos, anchas, cuerpo: c.scrollWidth - c.clientWidth, pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    const contexto = `${ancho}px`;
    expect(m.pequenos, contexto).toEqual([]);
    expect(m.anchas, contexto).toEqual([]);
    expect([m.cuerpo, m.pagina], contexto).toEqual([0, 0]);
    comprobarPie(await medirPie(page), `pie en «Todas», ${contexto}`);
    await expect(guardar(page), contexto).toContainText('(120)');
    await capturar(page, browserName, `todas-120-${ancho}x${alto}.png`);
  }
  expect(ruido(problemas)).toEqual([]);
});
