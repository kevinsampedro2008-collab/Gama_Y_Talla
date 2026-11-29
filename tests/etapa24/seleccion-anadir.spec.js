// @ts-check
/* Etapa 24 · «Seleccionar todo» → «Añadir seleccionadas listas (N)».
 * Recorrido reportado por Kevin con una exportación real (el ZIP se leía, pero la selección general no se podía
 * incorporar sin marcar una a una «Incluir en el lote»). Aquí, con una exportación FICTICIA de ~200 publicaciones:
 * la selección (también lo no pintado por «Mostrar más») se analiza como un conjunto y se añade lo que está listo; lo
 * pendiente se conserva seleccionado con su motivo; lo ya incorporado no se repite; las marcas ajenas no se tocan.
 * SOLO contra el entorno aislado (8770, Supabase LOCAL); aquí no se guarda nada en Supabase.
 */
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion,
  seccion, verVista, casilla, cargarChat, avanceChat, contarEscrituras, propios, capturar24, totalFichas, irAFicha, irAVista
} from './ayudas24.js';

test.setTimeout(1800000); // ~200 fotos se optimizan de una en una (en WebKit, con repintados lentos: ver el límite en LEEME)
test.use({ actionTimeout: 20000 });

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24s-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(12); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const A = '2026-11-23';
const B = '2026-11-24';
const TOTAL = 200;
const hora = (i) => { const m = 8 * 60 + i; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`; };
/* Día A: 200 publicaciones exactas («NIKE MODELOi P24»), salvo dos bolsos (excluidos) y un «DIOR» sin señales (por
   revisar); antes, dos fotos sin texto con una descripción propuesta (pendiente de confirmar). Día B: tres más. */
function exportacionGrande() {
  const mensajes = [];
  const archivos = {};
  const foto = (n, f, h, j) => { const nombre = nombreFoto(n, f, h); archivos[nombre] = J[j % 12]; return nombre; };
  mensajes.push({ f: A, h: '07:00:00', foto: foto(5000, A, '07:00:00', 1) }, { f: A, h: '07:00:05', foto: foto(5001, A, '07:00:05', 2) }, { f: A, h: '07:00:30', t: 'NIKE PROPUESTA P24 HOMBRE $100.000\nEU 40 al 42' });
  for (let i = 1; i <= TOTAL; i += 1) {
    const t = i === 50 ? 'TOTE DIOR P24\n$180.000' : i === 51 ? 'TULA LV P24\n$150.000' : i === 53 ? 'DIOR P24 $200.000' : `NIKE MODELO${i} P24 HOMBRE $100.000\nEU 40 al 42`;
    mensajes.push({ f: A, h: hora(i), t, foto: foto(i, A, hora(i), i) });
  }
  for (let i = 1; i <= 3; i += 1) mensajes.push({ f: B, h: `09:0${i}:00`, t: `NIKE OTRODIA${i} P24 HOMBRE $100.000\nEU 40 al 42`, foto: foto(9000 + i, B, `09:0${i}:00`, i) });
  return { texto: chat(mensajes), archivos };
}
async function entrar(page) { const problemas = await entrarAlPanel(page, admin); return { problemas, e: contarEscrituras(page) }; }
const barra = (page) => importador(page).locator('#imp-chat-barra');
const anadirSel = (page) => importador(page).locator('#imp-chat-anadir-seleccion');
// Una publicación por su texto (los números de publicación dependen del agrupado).
// Por su título («Publicación N · NIKE MODELO5 P24»): el texto de otras aparece en «Cambiar la descripción asociada».
const pub = (page, texto) => seccion(page).locator('.importador-chat-grupo').filter({ has: page.getByRole('heading', { level: 4, name: new RegExp(`^Publicación \\d+ · [^·]*\\b${texto}\\b[^·]*$`) }) });
const numero = async (page, texto) => Number((await pub(page, texto).locator('h4').first().textContent()).match(/Publicación (\d+)/)[1]);
const lugar = (loc) => loc.evaluate((li) => Math.round(li.getBoundingClientRect().top - document.getElementById('importador-cuerpo').getBoundingClientRect().top));
async function mostrarHasta(page, texto) {
  await irAVista(page, 'revisar'); // rediseño: la revisión está en «Revisar» (y `count` no cambia de vista)
  while
 (!(await pub(page, texto).count())) await seccion(page).getByRole('button', { name: /^Mostrar \d+ más/ }).click();
}
const sinAvisoDeCierre = async (page) => { await expect(importador(page).locator('#importador-salida')).toBeHidden(); };

test('seleccionar todo y añadir las seleccionadas: listas, pendientes, ya incorporadas, dependencias, marcas ajenas, periodo y continuar después', async ({ page, browserName }) => {
  const { problemas, e } = await entrar(page);
  const x = exportacionGrande();
  await cargarChat(page, exportacion('seleccion-anadir', x.texto, x.archivos).zip);
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
  await verVista(page, 'Todas');
  // Una ya incorporada (de forma individual) y una marca ajena en el otro día.
  await pub(page, 'MODELO5 P24').getByRole('button', { name: 'Añadir esta publicación al lote' }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await seccion(page).getByRole('button', { name: /^24 de nov/ }).click();
  await casilla(pub(page, 'OTRODIA2 P24'), 'Incluir en el lote').check();
  // Una relación: la 150 es otro color de la zapatilla de la 10 (para editarla hay que incluirla).
  await seccion(page).getByRole('button', { name: /^23 de nov/ }).click();
  const n10 = await numero(page, 'MODELO10 P24');
  await mostrarHasta(page, 'MODELO150 P24');
  await casilla(pub(page, 'MODELO150 P24'), 'Incluir en el lote').check();
  await pub(page, 'MODELO150 P24').getByRole('group', { name: 'Esta publicación es' }).getByRole('radio', { name: /^Otro color de la misma zapatilla/ }).check();
  await pub(page, 'MODELO150 P24').getByLabel('Número de la publicación').fill(String(n10));
  await page.waitForTimeout(700);
  // Seleccionar todo (día A, vista «Todas»: sin los bolsos excluidos; incluye lo no pintado) y quitar la 10.
  await importador(page).getByRole('button', { name: /^Seleccionar todo: 199 publicaciones de esta vista$/ }).click();
  await expect(barra(page)).toContainText('199 seleccionadas · 196 listas · 2 pendientes · 1 ya incorporada');
  await casilla(pub(page, 'MODELO10 P24'), 'Seleccionar').uncheck();
  await expect(barra(page)).toContainText('198 seleccionadas · 194 listas · 3 pendientes · 1 ya incorporada');
  await expect(pub(page, 'MODELO150 P24').locator('.importador-chat-bloqueos')).toContainText(`Va con la publicación ${n10}, que no está seleccionada ni en el lote`);
  await expect(anadirSel(page)).toHaveText('Añadir seleccionadas listas (194)');
  // Lejos del inicio: la publicación a la vista no se mueve al añadir; no se navega a las fichas.
  await mostrarHasta(page, 'MODELO120 P24');
  await pub(page, 'MODELO120 P24').evaluate((li) => { const c = document.getElementById('importador-cuerpo'); c.scrollTop += li.getBoundingClientRect().top - c.getBoundingClientRect().top - 140; });
  await page.waitForTimeout(300);
  const antes = await lugar(pub(page, 'MODELO120 P24'));
  if (browserName === 'chromium') await capturar24(page, '11-seleccion-anadir-escritorio.png');
  // Doble clic: un solo proceso, sin duplicados. Etapa 24: el lote se pinta por páginas (antes, ~95 s de bloqueo en WebKit).
  await anadirSel(page).dblclick({ timeout: 60000 });
  const t0 = Date.now();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 1500000 });
  console.log(`${browserName}: 194 publicaciones con sus fotos añadidas en ${Math.round((Date.now() - t0) / 1000)} s`);
  expect(Math.abs((await lugar(pub(page, 'MODELO120 P24'))) - antes)).toBeLessThanOrEqual(2);
  // El lote se pinta por páginas: el total lo dice su índice.
  await expect.poll(() => totalFichas(page)).toBe(1 + 194);
  await expect(fichas(page)).toHaveCount(12);
  await expect(barra(page)).toContainText('Se añadieron 194 zapatillas al lote');
  await expect(barra(page)).toContainText('3 siguen pendientes y seleccionadas');
  await expect(barra(page)).toContainText('1 ya estaba en el lote: no se repitió');
  await expect(barra(page).getByRole('button', { name: 'Ver en el lote' })).toBeVisible();
  await sinAvisoDeCierre(page);
  // Las pendientes siguen seleccionadas; la marca ajena (otro día) sigue puesta y no se añadió.
  await expect(barra(page)).toContainText('Ver pendientes (3)');
  await seccion(page).getByRole('button', { name: 'Todos los días' }).click();
  await expect(barra(page)).toContainText('4 seleccionadas · 0 listas · 3 pendientes · 1 ya incorporada');
  await mostrarHasta(page, 'OTRODIA2 P24');
  await expect(casilla(pub(page, 'OTRODIA2 P24'), 'Incluir en el lote')).toBeChecked();
  // Sin listas: el botón explica los motivos y «Ver pendientes» lleva a ellas.
  await anadirSel(page).click({ force: true });
  await expect(barra(page)).toContainText('Ninguna seleccionada se puede añadir todavía: 3 pendientes');
  await barra(page).getByRole('button', { name: /^Ver pendientes/ }).click();
  await expect(seccion(page).locator('.importador-chat-grupo h4:focus')).toHaveCount(1);
  // Se resuelven y se continúa: propuesta confirmada, «DIOR» es calzado y se selecciona la 10.
  const prop = pub(page, 'NIKE PROPUESTA P24');
  await prop.getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await prop.getByRole('button', { name: 'Otra foto del mismo color', exact: true }).click();
  await pub(page, 'DIOR P24').getByRole('group', { name: 'Clasificación' }).getByRole('radio', { name: 'Calzado' }).check();
  await casilla(pub(page, 'MODELO10 P24'), 'Seleccionar').check();
  await expect(barra(page)).toContainText('5 seleccionadas · 4 listas · 0 pendientes · 1 ya incorporada');
  await anadirSel(page).click({ timeout: 60000 });
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 600000 });
  // 10, propuesta y DIOR son zapatillas nuevas; la 150, otro color de la zapatilla de la 10.
  await expect.poll(() => totalFichas(page)).toBe(1 + 194 + 3);
  await irAFicha(page, /MODELO10 P24/);
  const colores = await page.evaluate(() => [...document.querySelectorAll('#importador .importador-ficha')]
    .filter((f) => [...f.querySelectorAll('input')].some((i) => i.value === 'MODELO10 P24' || i.value === 'MODELO150 P24'))
    .map((f) => f.querySelectorAll('.importador-color').length));
  expect(colores).toEqual([2]); // una sola ficha con los dos colores
  // Lo único pendiente que queda es la marca ajena (otro día), que nunca se tocó.
  await mostrarHasta(page, 'OTRODIA2 P24');
  await expect(casilla(pub(page, 'OTRODIA2 P24'), 'Incluir en el lote')).toBeChecked();
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas).filter((l) => !/stylesheet because its hash/.test(l))).toEqual([]);
});

test('celular: con selección la barra ofrece «Añadir seleccionadas listas» sin crecer de más ni desbordar', async ({ page, browserName }) => {
  const { problemas } = await entrar(page);
  const x = exportacionGrande();
  await cargarChat(page, exportacion('seleccion-celular', x.texto, x.archivos).zip);
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
  await verVista(page, 'Calzado');
  for (const [ancho, alto] of [[390, 844], [360, 640]]) {
    await page.setViewportSize({ width: ancho, height: alto });
    await importador(page).getByRole('button', { name: /^Seleccionar todo: \d+ publicaciones de esta vista$/ }).click();
    await expect(anadirSel(page)).toBeInViewport();
    const m = await page.evaluate(() => {
      const b = document.getElementById('imp-chat-barra').getBoundingClientRect();
      const c = document.getElementById('importador-cuerpo');
      return { alto: Math.round(b.height), desborde: c.scrollWidth - c.clientWidth, dentro: Math.round(b.right) <= document.documentElement.clientWidth, area: Math.round(c.getBoundingClientRect().height) };
    });
    expect(m.desborde, `${ancho}px`).toBe(0);
    expect(m.dentro, `${ancho}px`).toBe(true);
    expect(m.alto, `${ancho}px: la barra no ocupa media pantalla`).toBeLessThan(alto * 0.3);
    expect(m.area, `${ancho}px: queda sitio para revisar`).toBeGreaterThan(alto < 700 ? 120 : 300);
    if (browserName === 'chromium') await capturar24(page, `12-seleccion-anadir-${ancho}x${alto}.png`);
    // Rediseño: en pantallas estrechas, quitar la selección está en el menú «Más acciones».
    const mas = importador(page).getByRole('button', { name: /^Más acciones/ });
    if (await mas.isVisible()) await mas.click();
    await importador(page).getByRole('button', { name: 'Quitar selección' }).click();

  }
  expect(propios(problemas).filter((l) => !/stylesheet because its hash/.test(l))).toEqual([]);
});
