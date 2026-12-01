// @ts-check
/* Etapa 24 · Cabecera del importador que se recoge y se amplía, y navegación del pie con la ficha ANTERIOR y la
 * SIGUIENTE junto a la actual («‹ 8 · Ficha 9 · 10 › · Más»).
 *  - Cabecera: al abrir, ampliada, en «Importar», arriba y con el foco en el título. Recogida: título breve con la vista,
 *    estado del guardado resumido (un error se ve entero), «Cerrar» y «Ampliar»; las vistas y «Borradores» no se ven
 *    ni se alcanzan con Tab. La elección se conserva al cambiar de vista, de ficha y al repintar; no mueve lo que se lee,
 *    no pierde nada y no escribe nada. La barra de desplazamiento se recoloca con la nueva altura.
 *  - Pie: anterior y siguiente que existan (primera, última, una sola ficha y números de tres cifras), 44 px, sin
 *    solaparse ni desbordar, con «Guardar (N)» a la vista (celular); ir a la anterior y volver conserva lo escrito y el lugar.
 * Lotes FICTICIOS creados pegando publicaciones (nada se guarda en Supabase). SOLO contra 8770 y el Supabase LOCAL.
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, limpiar24, pegarVarias, totalFichas,
  esperarGuardadoLocal, estadoLocal, fallarBorrador, restaurarBorrador, propios
} from './ayudas24.js';

test.setTimeout(480000);
test.use({ actionTimeout: 15000 });
const CAPTURAS = process.env.CAPTURAS_CABECERA || path.join(os.tmpdir(), 'gama-talla-24-cabecera');

let admin;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24c-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); fs.mkdirSync(CAPTURAS, { recursive: true }); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

// Captura sin transiciones a medias (la flecha del botón gira 160 ms); las animaciones infinitas no se esperan.
async function capturar(page, nombre) {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
    .map((a) => a.finished.catch(() => {}))));
  await page.screenshot({ path: path.join(CAPTURAS, nombre) });
}

const alternar = (page) => importador(page).locator('#importador-cabecera-alternar');
const cabecera = (page) => importador(page).locator('.editor-cabecera');
const cuerpo = (page) => importador(page).locator('#importador-cuerpo');
const vistas = (page) => importador(page).locator('#importador-nav');
const breve = (page) => importador(page).locator('#importador-cabecera-breve');
const borradores = (page) => importador(page).locator('#importador-ver-borradores');
const navFichas = (page) => importador(page).locator('#importador-fichas-nav');
const activa = (page) => importador(page).locator('.importador-ficha');
const guardar = (page) => importador(page).locator('#importador-guardar');
const acceso = (page, n) => navFichas(page).getByRole('button', { name: new RegExp(`^Ficha ${n} · `) });
const ruido = (l) => propios(l).filter((x) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|stylesheet because its hash/.test(x));
const abrir = async (page) => { await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click(); await expect(importador(page)).toBeVisible(); };
async function cerrarConservando(page) {
  await importador(page).locator('[data-imp="cerrar"]').click();
  const conservar = importador(page).getByRole('button', { name: 'Cerrar y conservar el lote' });
  if (await conservar.isVisible().catch(() => false)) await conservar.click();
  await expect(importador(page)).toBeHidden();
}
/* Escrituras en Supabase (cualquier método que no sea de lectura). Se exceptúan la renovación de la sesión y las
   consultas de capacidades (fn_plazo_capacidades, …), que van por POST pero solo leen. */
function contarEscrituras(page) {
  const e = { n: 0, lista: [] };
  page.on('request', (r) => { if (/127\.0\.0\.1:54321/.test(r.url()) && !['GET', 'HEAD', 'OPTIONS'].includes(r.method()) && !/\/auth\/v1\/token|\/rpc\/fn_\w*capacidad/.test(r.url())) { e.n += 1; e.lista.push(`${r.method()} ${r.url()}`); } });
  return e;
}
const mensajes = (n) => Array.from({ length: n }, (_, i) => `Nike Modelo${i + 1} P24\nHombre $${100 + (i % 800)}.000\n40 al 42 Euro\nColor: NEGRO`).join('\n\n');
async function crearFichas(page, n) {
  const s = await pegarVarias(page, mensajes(n));
  await s.getByRole('button', { name: n === 1 ? 'Crear 1 publicación' : `Crear ${n} publicaciones` }).click();
  await expect.poll(() => totalFichas(page), { timeout: 120000 }).toBe(n);
}
async function irAFichaN(page, n) {
  const b = acceso(page, n);
  if (await b.isVisible().catch(() => false)) await b.click();
  else {
    await navFichas(page).locator('#importador-fichas-mas').click();
    await navFichas(page).locator('#importador-fichas-lista').getByRole('button', { name: new RegExp(`^Ficha ${n} · `) }).click();
  }
  await expect(activa(page)).toHaveAttribute('data-numero', String(n));
}
// Una referencia del contenido (el título de la ficha activa o de la vista) y su distancia al borde superior del área.
const lectura = (page) => cuerpo(page).evaluate((c) => {
  const ref = c.querySelector('.importador-ficha .importador-color') || c.querySelector('[id$="-titulo"]');
  return { scrollTop: Math.round(c.scrollTop), desde: Math.round(ref.getBoundingClientRect().top - c.getBoundingClientRect().top) };
});
/* La barra de desplazamiento, entera dentro del área que se desplaza (ni sobre la cabecera ni sobre el pie). Se recoloca
   en el siguiente fotograma tras un cambio de alto: las pruebas esperan a que se asiente (expect.poll). */
const barraEnSuSitio = (page) => page.evaluate(() => {
  const g = document.querySelector('#importador-formulario .desplazar');
  if (!g || g.hidden) return 'sin barra';
  const a = document.getElementById('importador-cuerpo').getBoundingClientRect();
  const b = g.getBoundingClientRect();
  return b.top >= a.top - 1 && b.bottom <= a.bottom + 1 ? 'ok' : `fuera: barra ${Math.round(b.top)}–${Math.round(b.bottom)}, área ${Math.round(a.top)}–${Math.round(a.bottom)}`;
});

test('cabecera: abre ampliada; recogida se conserva al cambiar de vista y de ficha; no mueve la lectura, no oculta errores ni escribe', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 390, height: 844 });
  const e = contarEscrituras(page);
  await abrir(page);
  // 1. Apertura: ampliada, «Importar», arriba y con el foco en el título.
  await expect(alternar(page)).toHaveAttribute('type', 'button');
  await expect(alternar(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(alternar(page)).toHaveAccessibleName('Recoger cabecera');
  expect((await alternar(page).getAttribute('aria-controls')).split(' ')).toEqual(['importador-nav', 'importador-local']);
  await expect(importador(page)).toHaveAttribute('data-vista', 'importar');
  await expect(importador(page).locator('#importador-titulo')).toBeFocused();
  expect(await cuerpo(page).evaluate((c) => c.scrollTop)).toBe(0);
  await expect(vistas(page)).toBeVisible();
  const caja = await alternar(page).boundingBox();
  expect(caja.width).toBeGreaterThanOrEqual(44);
  expect(caja.height).toBeGreaterThanOrEqual(44);
  // Debajo de la navegación de vistas (donde se pidió).
  expect(caja.y).toBeGreaterThanOrEqual(/** @type {any} */ (await vistas(page).boundingBox()).y + 40);
  const altoAmpliada = /** @type {any} */ (await cabecera(page).boundingBox()).height;

  // 2. Recoger en «Importar» (con el teclado: el foco se queda en el botón; con el ratón, Safari/WebKit no enfoca
  // botones al pulsarlos): franja compacta; vistas y «Borradores» fuera (tampoco con Tab); «Cerrar» y el estado, a la vista.
  await alternar(page).focus();
  await page.keyboard.press('Enter');
  await expect(alternar(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(alternar(page)).toHaveAccessibleName('Ampliar cabecera');
  await expect(alternar(page)).toBeFocused();
  await expect(vistas(page)).toBeHidden();
  await expect(importador(page).locator('[data-imp="cerrar"]')).toBeVisible();
  await expect(breve(page)).toHaveText('Importador · Importar');
  expect(/** @type {any} */ (await cabecera(page).boundingBox()).height).toBeLessThan(altoAmpliada - 40);
  await importador(page).locator('[data-imp="cerrar"]').focus();
  await page.keyboard.press('Tab');
  await expect(alternar(page)).toBeFocused(); // nada oculto en medio
  if (browserName === 'chromium') await capturar(page, 'cabecera-recogida-importar-390x844.png');

  // 3. Cambiar de vista con la cabecera recogida (pegar lleva a «Revisar»; crear las fichas, a «Lote»): sigue recogida.
  await importador(page).getByRole('button', { name: 'Pegar varias publicaciones' }).click();
  await expect(importador(page)).toHaveAttribute('data-vista', 'revisar');
  await expect(importador(page)).toHaveAttribute('data-cabecera', 'recogida');
  await expect(breve(page)).toHaveText('Importador · Revisar');
  const s = importador(page).locator('#imp-pegado');
  await s.getByLabel('Pega aquí los mensajes de WhatsApp').fill(mensajes(15));
  await s.getByRole('button', { name: 'Revisar la separación' }).click();
  await s.getByRole('button', { name: 'Crear 15 publicaciones' }).click();
  await expect.poll(() => totalFichas(page), { timeout: 120000 }).toBe(15);
  await expect(importador(page)).toHaveAttribute('data-vista', 'lote');
  await expect(importador(page)).toHaveAttribute('data-cabecera', 'recogida');
  await expect(breve(page)).toHaveText('Importador · Lote');
  await esperarGuardadoLocal(page);
  // El estado del guardado, resumido («Guardado · hora»), sin desbordar.
  await expect(estadoLocal(page)).toBeVisible();
  expect(await estadoLocal(page).evaluate((n) => n.innerText)).toMatch(/^Guardado · /);
  await expect(borradores(page)).toBeHidden();

  // 4. Cambiar de ficha (repinta la ficha y el pie): sigue recogida.
  await irAFichaN(page, 9);
  await expect(importador(page)).toHaveAttribute('data-cabecera', 'recogida');
  await expect.poll(() => barraEnSuSitio(page)).toBe('ok');

  // 5. Lo que se lee no se mueve: misma posición y el mismo contenido en el borde superior del área.
  await cuerpo(page).evaluate((c) => { c.scrollTop = 260; });
  const antes = await lectura(page);
  await alternar(page).click(); // ampliar
  await expect(vistas(page)).toBeVisible();
  await expect(borradores(page)).toBeVisible();
  await expect(vistas(page).getByRole('button', { name: /^Lote/ })).toHaveAttribute('aria-current', 'page');
  expect(await lectura(page)).toEqual(antes);
  await expect.poll(() => barraEnSuSitio(page)).toBe('ok');
  if (browserName === 'chromium') await capturar(page, 'cabecera-ampliada-lote-390x844.png');
  await alternar(page).click(); // recoger
  expect(await lectura(page)).toEqual(antes);
  await expect.poll(() => barraEnSuSitio(page)).toBe('ok');
  if (browserName === 'chromium') await capturar(page, 'cabecera-recogida-lote-390x844.png');

  // 6. Un error del guardado se ve entero también recogida (con «Exportar respaldo»); «Borradores» sigue fuera.
  await fallarBorrador(page, '.');
  await activa(page).getByLabel('Pega aquí el mensaje de WhatsApp').first().fill('Nike Modelo9 P24\nHombre $108.000\n40 al 42 Euro\nColor: NEGRO MATE');
  await expect(estadoLocal(page)).toContainText('No se pudo guardar en este navegador', { timeout: 15000 });
  expect(await estadoLocal(page).evaluate((n) => n.scrollWidth <= n.clientWidth + 1 && getComputedStyle(n).whiteSpace !== 'nowrap')).toBe(true);
  await expect(importador(page).getByRole('button', { name: 'Exportar respaldo' }).first()).toBeVisible();
  await expect(borradores(page)).toBeHidden();
  if (browserName === 'chromium') await capturar(page, 'cabecera-recogida-error-390x844.png');
  await restaurarBorrador(page);
  await activa(page).getByLabel('Pega aquí el mensaje de WhatsApp').first().fill('Nike Modelo9 P24\nHombre $108.000\n40 al 42 Euro\nColor: NEGRO');
  await esperarGuardadoLocal(page);

  // 7. Movimiento reducido: sin transiciones.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await alternar(page).evaluate((b) => [getComputedStyle(b).transitionDuration, getComputedStyle(b.querySelector('.importador-cabecera-flecha')).transitionDuration])).toEqual(['0s', '0s']);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // 8. Cerrar y volver a abrir: otra vez ampliada, en «Importar», arriba y con el foco en el título; el lote intacto.
  await cerrarConservando(page);
  await abrir(page);
  await expect(alternar(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(importador(page)).not.toHaveAttribute('data-cabecera', 'recogida');
  await expect(importador(page)).toHaveAttribute('data-vista', 'importar');
  await expect(importador(page).locator('#importador-titulo')).toBeFocused();
  expect(await cuerpo(page).evaluate((c) => c.scrollTop)).toBe(0);
  expect(await totalFichas(page)).toBe(15);
  // Nada de esto escribe en Supabase.
  expect(e.lista).toEqual([]);
  expect(ruido(problemas)).toEqual([]);
});

test('cabecera en computador y celular estrecho: recogida y ampliada sin desbordes; botones de 44 px', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 1366, height: 900 });
  await abrir(page);
  await crearFichas(page, 15);
  await irAFichaN(page, 9);
  for (const [ancho, alto] of [[320, 568], [360, 640], [390, 844], [768, 1024], [1366, 900]]) {
    await page.setViewportSize({ width: ancho, height: alto });
    for (const recogida of [false, true]) {
      if ((await alternar(page).getAttribute('aria-expanded')) === String(recogida)) await alternar(page).click();
      const m = await page.evaluate(() => {
        const cab = document.querySelector('#importador .editor-cabecera');
        const visibles = [...cab.querySelectorAll('button')].filter((b) => b.getClientRects().length);
        const r = (b) => b.getBoundingClientRect();
        const pequenos = visibles.filter((b) => r(b).height < 44 || r(b).width < 44).map((b) => b.textContent.trim());
        const pisados = [];
        visibles.forEach((x, i) => visibles.slice(i + 1).forEach((y) => { const a = r(x), b = r(y); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) pisados.push(`${x.textContent.trim()} / ${y.textContent.trim()}`); }));
        const fuera = visibles.filter((b) => r(b).left < 0 || r(b).right > document.documentElement.clientWidth + 1).map((b) => b.textContent.trim());
        return { pequenos, pisados, fuera, desborde: cab.scrollWidth - cab.clientWidth, pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      const contexto = `${ancho}px, ${recogida ? 'recogida' : 'ampliada'}`;
      expect(m.pequenos.filter((t) => !/^(Importar|Revisar|Lote|Novedades)/.test(t)), contexto).toEqual([]); // las vistas ya eran de 44 px de alto
      expect(m.pisados, contexto).toEqual([]);
      expect(m.fuera, contexto).toEqual([]);
      expect([m.desborde, m.pagina], contexto).toEqual([0, 0]);
      await expect.poll(() => barraEnSuSitio(page), { message: contexto }).toBe('ok');
      await expect(importador(page).locator('[data-imp="cerrar"]'), contexto).toBeVisible();
      await expect(alternar(page), contexto).toBeVisible();
      if (browserName === 'chromium') await capturar(page, `cabecera-${recogida ? 'recogida' : 'ampliada'}-${ancho}x${alto}.png`);
    }
  }
  expect(ruido(problemas)).toEqual([]);
});

test('pie: anterior, actual y siguiente (ficha 9 de 15, primera, última y una sola); volver conserva lo escrito y el lugar; sin escrituras', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 390, height: 844 });
  const e = contarEscrituras(page);
  await abrir(page);
  await crearFichas(page, 15);
  // Ficha 9 de 15: «‹ 8 · Ficha 9 · 10 › · Más», con número y nombre de la zapatilla en el nombre accesible.
  await irAFichaN(page, 9);
  await expect(acceso(page, 8)).toBeVisible();
  await expect(acceso(page, 10)).toBeVisible();
  await expect(acceso(page, 8)).toHaveAccessibleName(/^Ficha 8 · NIKE MODELO8 P24/);
  await expect(acceso(page, 10)).toHaveAccessibleName(/^Ficha 10 · NIKE MODELO10 P24/);
  await expect(acceso(page, 9)).toHaveAttribute('aria-current', 'page');
  expect(await acceso(page, 8).innerText()).toMatch(/^‹\s*8$/);
  expect(await acceso(page, 10).innerText()).toMatch(/^10\s*›$/);
  for (const b of [acceso(page, 8), acceso(page, 9), acceso(page, 10), navFichas(page).locator('#importador-fichas-mas')]) await expect(b).toHaveAttribute('type', 'button');
  await expect(guardar(page)).toBeVisible();
  await expect(guardar(page)).toContainText('(15)');
  if (browserName === 'chromium') await capturar(page, 'pie-ficha-9-de-15-390x844.png');
  // Lo escrito y el lugar de lectura: ir a la anterior y volver.
  const precio = activa(page).getByLabel(/^Precio de venta/).first();
  await precio.fill('189000');
  await precio.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await cuerpo(page).evaluate((c) => { c.scrollTop -= 40; });
  const lugar = await cuerpo(page).evaluate((c) => Math.round(c.scrollTop));
  await acceso(page, 8).click();
  await expect(activa(page)).toHaveAttribute('data-numero', '8');
  await expect(acceso(page, 7)).toBeVisible();
  await expect(acceso(page, 9)).toBeVisible();
  await acceso(page, 9).click();
  await expect(activa(page)).toHaveAttribute('data-numero', '9');
  await expect(activa(page).getByLabel(/^Precio de venta/).first()).toHaveValue(/189[.,]?000/);
  expect(Math.abs((await cuerpo(page).evaluate((c) => Math.round(c.scrollTop))) - lugar)).toBeLessThanOrEqual(2);
  // Primera: sin anterior. Última: sin siguiente.
  await irAFichaN(page, 1);
  await expect(acceso(page, 2)).toBeVisible();
  await expect(navFichas(page).locator('.importador-ficha-acceso.es-anterior')).toHaveCount(0);
  await irAFichaN(page, 15);
  await expect(acceso(page, 14)).toBeVisible();
  await expect(navFichas(page).locator('.importador-ficha-acceso.es-siguiente')).toHaveCount(0);
  // «Más» conserva la lista completa.
  await navFichas(page).locator('#importador-fichas-mas').click();
  await expect(navFichas(page).locator('#importador-fichas-lista').getByRole('button', { name: /^Ficha \d+ · / })).toHaveCount(15);
  await navFichas(page).locator('#importador-fichas-mas').click();
  expect(e.lista).toEqual([]);
  // Una sola ficha: sin navegación entre fichas; «Guardar lote» con su recuento.
  await importador(page).locator('[data-imp="cerrar"]').click();
  const descartar = importador(page).getByRole('button', { name: 'Descartar el lote' });
  if (await descartar.isVisible().catch(() => false)) await descartar.click();
  await expect(importador(page)).toBeHidden();
  await abrir(page);
  const nuevo = importador(page).getByRole('button', { name: /^Empezar un lote nuevo|^Nuevo lote/ }).first();
  if (await nuevo.isVisible().catch(() => false)) await nuevo.click();
  await crearFichas(page, 1);
  await expect(navFichas(page)).toBeHidden();
  await expect(guardar(page)).toBeVisible();
  await expect(guardar(page)).toContainText('(1)');
  expect(e.lista).toEqual([]);
  expect(ruido(problemas)).toEqual([]);
});

test('pie con números de tres cifras (120 fichas) y a 320, 360, 390, 430, 768 px y computador: sin solapes, 44 px, sin desbordes', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 1366, height: 900 });
  await abrir(page);
  await crearFichas(page, 120);
  const medir = () => page.evaluate(() => {
    const visibles = [...document.querySelectorAll('#importador .editor-pie button')].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
    const r = (b) => b.getBoundingClientRect();
    const pequenos = visibles.filter((b) => r(b).height < 44 || r(b).width < 44).map((b) => b.textContent.trim());
    const fuera = visibles.filter((b) => r(b).left < 0 || r(b).right > document.documentElement.clientWidth + 1).map((b) => b.textContent.trim());
    const pisados = [];
    visibles.forEach((x, i) => visibles.slice(i + 1).forEach((y) => { const a = r(x), b = r(y); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) pisados.push(`${x.textContent.trim()} / ${y.textContent.trim()}`); }));
    const accesos = [...document.querySelectorAll('#importador-fichas-nav .importador-ficha-acceso')].filter((b) => b.getClientRects().length).map((b) => Number(/^Ficha (\d+)/.exec(b.getAttribute('aria-label'))[1]));
    const pie = document.querySelector('#importador .editor-pie');
    return { pequenos, fuera, pisados, accesos, desborde: pie.scrollWidth - pie.clientWidth, pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  for (const n of [100, 110, 120, 1]) {
    await irAFichaN(page, n);
    for (const [ancho, alto] of [[320, 568], [360, 640], [390, 844], [430, 932], [768, 1024], [1366, 900]]) {
      await page.setViewportSize({ width: ancho, height: alto });
      const m = await medir();
      const contexto = `${ancho}px, ficha ${n} de 120`;
      expect(m.pequenos, contexto).toEqual([]);
      expect(m.fuera, contexto).toEqual([]);
      expect(m.pisados, contexto).toEqual([]);
      expect([m.desborde, m.pagina], contexto).toEqual([0, 0]);
      const esperadas = [n - 1, n, n + 1].filter((k) => k >= 1 && k <= 120);
      if (ancho < 600) expect(m.accesos, contexto).toEqual(esperadas);
      else for (const k of esperadas) expect(m.accesos, contexto).toContain(k);
      expect(m.accesos.every((k) => k >= 1 && k <= 120), contexto).toBe(true);
      await expect(guardar(page), contexto).toBeVisible();
      await expect(guardar(page), contexto).toContainText('(120)');
      if (browserName === 'chromium' && n === 110) await capturar(page, `pie-ficha-110-de-120-${ancho}x${alto}.png`);
    }
    await page.setViewportSize({ width: 1366, height: 900 });
  }
  expect(ruido(problemas)).toEqual([]);
});
