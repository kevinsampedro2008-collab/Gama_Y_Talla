// @ts-check
/* Etapa 24 · Revisión cómoda de un chat largo: conservar el lugar al seleccionar o añadir, solo zapatillas
 * («Excluidos»), eliminar de la revisión con «Deshacer», barra de acciones en el pie y «Añadir esta publicación».
 * Exportación FICTICIA de ~200 publicaciones (varias tandas de «Mostrar más»). SOLO contra el entorno aislado
 * (8770, Supabase LOCAL); aquí no se guarda nada en Supabase.
 */
import { test, expect } from '@playwright/test';
import {
totalFichas, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion, recargar,
  seccion, publicacion, verVista, vista, casilla, anadir, cargarChat, avanceChat, contarEscrituras, propios, abrirImportador, esperarGuardadoLocal, capturar24, irAVista
} from './ayudas24.js';

test.setTimeout(300000);
test.use({ actionTimeout: 15000 });

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24rc-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(12); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const A = '2026-11-23';
const TOTAL = 200;
const hora = (i) => { const m = 8 * 60 + i; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`; };
/* 200 publicaciones con descripción y foto (exactas). Algunas no son zapatillas (bolsos reales del chat: «TOTE
   DIOR», «TULA LV»; y un reloj), una no se sabe («DIOR» sin más) y dos fotos sin texto con una descripción después. */
function grande() {
  const mensajes = [];
  const archivos = {};
  for (let i = 1; i <= TOTAL; i += 1) {
    const h = hora(i);
    const foto = nombreFoto(i, A, h);
    const t = i === 50 ? 'TOTE DIOR P24\n$180.000' : i === 51 ? 'TULA LV P24\n$150.000' : i === 52 ? 'RELOJ CASIO P24 $90.000' : i === 53 ? 'DIOR P24 $200.000'
      : `NIKE MODELO${i} P24 HOMBRE $100.000\nEU 40 al 42`;
    if (i === 54) { mensajes.push({ f: A, h, foto }, { f: A, h: h.replace(/:00$/, ':05'), foto: nombreFoto(1000 + i, A, h.replace(/:00$/, ':05')) }, { f: A, h: h.replace(/:00$/, ':30'), t: 'BOLSO GUCCI P24 $210.000' }); archivos[nombreFoto(1000 + i, A, h.replace(/:00$/, ':05'))] = J[(i + 1) % 12]; }
    else mensajes.push({ f: A, h, t, foto });
    archivos[foto] = J[i % 12];
  }
  return { texto: chat(mensajes), archivos };
}
async function entrar(page) { const problemas = await entrarAlPanel(page, admin); return { problemas, e: contarEscrituras(page) }; }
const cuerpo = (page) => importador(page).locator('#importador-cuerpo');
const barra = (page) => importador(page).locator('#imp-chat-barra');
// Distancia de una publicación al borde superior del área que se desplaza (lo que la persona ve).
const lugar = (page, n) => publicacion(page, n).evaluate((li) => Math.round(li.getBoundingClientRect().top - document.getElementById('importador-cuerpo').getBoundingClientRect().top));
// Coloca una publicación a la altura indicada del área visible (sin tocar la ventana).
async function situar(page, n, y = 120) {
  await publicacion(page, n).evaluate((li, alto) => { const c = document.getElementById('importador-cuerpo'); c.scrollTop += li.getBoundingClientRect().top - c.getBoundingClientRect().top - alto; }, y);
  await page.waitForTimeout(250);
}
async function mostrarHasta(page, n) {
  await irAVista(page, 'revisar'); // rediseño: la revisión está en «Revisar» (y `count` no cambia de vista)
  while
 (!(await publicacion(page, n).count())) await seccion(page).getByRole('button', { name: /^Mostrar \d+ más/ }).click();
}
async function cargarGrande(page) {
  const x = grande();
  await cargarChat(page, exportacion('grande', x.texto, x.archivos).zip);
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
  await verVista(page, 'Todas');
  return x;
}
const sinAvisoDeCierre = async (page) => { await expect(importador(page).locator('#importador-salida')).toBeHidden(); };

test('seleccionar, incluir y añadir lejos del inicio no mueven la publicación; miniaturas y contadores sin saltos; sin aviso de cierre', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  await cargarGrande(page);
  await mostrarHasta(page, 120);
  await casilla(publicacion(page, 20), 'Incluir en el lote').check();
  await casilla(publicacion(page, 30), 'Incluir en el lote').check();
  await situar(page, 110);
  const antes = await lugar(page, 110);
  // «Seleccionar» y «Incluir en el lote» (repintan la revisión): la publicación queda donde estaba.
  await casilla(publicacion(page, 110), 'Seleccionar').check();
  expect(Math.abs((await lugar(page, 110)) - antes)).toBeLessThanOrEqual(2);
  await casilla(publicacion(page, 110), 'Incluir en el lote').check();
  expect(Math.abs((await lugar(page, 110)) - antes)).toBeLessThanOrEqual(2);
  // Con selección, la barra cuenta la selección (y su acción es añadirla); sin ella, lo incluido.
  await expect(barra(page)).toContainText('1 seleccionada · 1 lista · 0 pendientes · 0 ya incorporadas');
  // Las miniaturas que llegan después tampoco la mueven.
  await page.waitForTimeout(1500);
  expect(Math.abs((await lugar(page, 110)) - antes)).toBeLessThanOrEqual(2);
  await sinAvisoDeCierre(page);
  // «Añadir esta publicación al lote»: SOLO la 110; las incluidas (20 y 30) siguen incluidas; no se navega a las fichas.
  const una = publicacion(page, 110).getByRole('button', { name: 'Añadir esta publicación al lote' });
  await una.scrollIntoViewIfNeeded(); // como haría la persona: el botón está al final de la publicación
  const antesDeAnadir = await lugar(page, 110);
  await una.click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(publicacion(page, 110)).toContainText('En el lote');
  expect(Math.abs((await lugar(page, 110)) - antesDeAnadir)).toBeLessThanOrEqual(2);
  await expect(casilla(publicacion(page, 20), 'Incluir en el lote')).toBeChecked();
  await expect(casilla(publicacion(page, 30), 'Incluir en el lote')).toBeChecked();
  await expect(barra(page)).toContainText('Se añadió 1 zapatilla al lote');
  await sinAvisoDeCierre(page);
  // «Añadir al lote (2)» desde la barra, sin bajar al final ni ir a las fichas.
  await barra(page).getByRole('button', { name: 'Quitar selección' }).click();
  await expect(barra(page)).toContainText('2 incluidas en el lote');
  await expect(anadir(page)).toHaveText('Añadir al lote (2)');
  await anadir(page).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect.poll(() => totalFichas(page)).toBe(3);
  expect(Math.abs((await lugar(page, 110)) - antesDeAnadir)).toBeLessThanOrEqual(2);
  await sinAvisoDeCierre(page);
  // «Ver en el lote» es la navegación expresa.
  await barra(page).getByRole('button', { name: 'Ver en el lote' }).click();
  await expect(ficha(page, 1)).toBeInViewport();
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('seleccionar todo abarca lo no pintado de la vista; eliminar en bloque y una sola, deshacer y recuperar el borrador', async ({ page, browserName }) => {
  const { problemas, e } = await entrar(page);
  const x = await cargarGrande(page);
  await verVista(page, 'Calzado');
  const calzado = Number((await vista(page, 'Calzado').textContent()).match(/\((\d+)\)/)[1]);
  expect(calzado).toBe(TOTAL - 5); // sin los 3 bolsos (uno por su descripción propuesta), el reloj ni el «DIOR» sin señales
  await expect(seccion(page).locator('.importador-chat-grupo')).toHaveCount(30);
  await casilla(publicacion(page, 3), 'Incluir en el lote').check();
  // Una ya añadida al lote: al eliminarla de la revisión su ficha se queda.
  await publicacion(page, 4).getByRole('button', { name: 'Añadir esta publicación al lote' }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect.poll(() => totalFichas(page)).toBe(1);
  // Una sola: eliminar y deshacer.
  await publicacion(page, 5).getByRole('button', { name: 'Eliminar la publicación 5 de esta revisión' }).click();
  await expect(publicacion(page, 5)).toHaveCount(0);
  await expect(barra(page)).toContainText('Publicación 5 eliminada de esta revisión');
  await barra(page).getByRole('button', { name: 'Deshacer la eliminación' }).click();
  await expect(publicacion(page, 5)).toHaveCount(1);
  // Todo lo de la vista (también lo que aún no se pinta).
  await barra(page).getByRole('button', { name: `Seleccionar todo: ${calzado} publicaciones de esta vista` }).click();
  await expect(barra(page)).toContainText(`${calzado} seleccionadas`);
  await expect(publicacion(page, 3).getByRole('checkbox', { name: 'Seleccionar', exact: true })).toBeChecked();
  // Cambiar de vista no arrastra la selección a otro apartado.
  await verVista(page, 'Por revisar');
  await expect(barra(page)).not.toContainText('seleccionada');
  await verVista(page, 'Calzado');
  await barra(page).getByRole('button', { name: `Seleccionar todo: ${calzado} publicaciones de esta vista` }).click();
  await barra(page).getByRole('button', { name: `Eliminar seleccionadas (${calzado})` }).click();
  await expect(seccion(page).locator('.importador-chat-grupo')).toHaveCount(0);
  await expect(barra(page)).toContainText(`${calzado} publicaciones eliminadas de esta revisión. Una ya estaba en el lote: sus fichas y fotos se quedan en el lote`);
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(vista(page, 'Por revisar')).toContainText('(1)');
  // Se conserva al recargar y recuperar el mismo borrador.
  await esperarGuardadoLocal(page);
  await page.waitForTimeout(600);
  await recargar(page, problemas, browserName);
  await abrirImportador(page);
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await cargarChat(page, exportacion('grande', x.texto, x.archivos).zip);
  await verVista(page, 'Calzado');
  await expect(seccion(page).locator('.importador-chat-grupo')).toHaveCount(0);
  await expect.poll(() => totalFichas(page)).toBe(1);
  // Deshacer devuelve las publicaciones con sus decisiones («Incluir» de la 3).
  await barra(page).getByRole('button', { name: 'Deshacer la eliminación' }).click();
  await expect(vista(page, 'Calzado')).toContainText(`(${calzado})`);
  await expect(casilla(publicacion(page, 3), 'Incluir en el lote')).toBeChecked();
  await expect(publicacion(page, 4)).toContainText('En el lote');
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas).filter((l) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket/.test(l))).toEqual([]);
});

test('solo zapatillas: bolsos y reloj en «Excluidos», lo dudoso espera, la propuesta orienta sin confirmarse y se puede restaurar o excluir', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  await cargarGrande(page);
  const s = seccion(page);
  // Excluidos: «TOTE DIOR», «TULA LV», el reloj y las dos fotos propuestas a «BOLSO GUCCI».
  await expect(s.locator('#imp-chat-excluidos summary')).toContainText('Excluidos (4): no son zapatillas');
  await s.locator('#imp-chat-excluidos summary').click();
  for (const t of ['TOTE DIOR', 'TULA LV', 'RELOJ CASIO']) await expect(s.locator('#imp-chat-excluidos')).toContainText(t);
  await expect(s.locator('#imp-chat-excluidos')).toContainText('Según la descripción propuesta, todavía sin confirmar');
  // La propuesta sigue sin confirmar (no se convirtió en asociación para clasificarla).
  await expect(s.locator('#imp-chat-excluidos')).toContainText('BOLSO GUCCI');
  // «Incluir las de calzado sin dudas» y «Seleccionar todo» no tocan las excluidas.
  await s.getByRole('button', { name: /^Incluir las de calzado sin dudas/ }).click();
  await expect(barra(page)).toContainText(`${TOTAL - 5} incluidas en el lote`);
  // Lo dudoso («DIOR» a secas) está en «Por revisar» y no se añade sin decir que es una zapatilla.
  await verVista(page, 'Por revisar');
  await publicacion(page, 53).getByRole('button', { name: 'Añadir esta publicación al lote' }).click();
  await expect(publicacion(page, 53).locator('.importador-chat-bloqueos')).toContainText('Confirma que es una zapatilla');
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(importador(page).locator('.importador-ficha .importador-color')).toHaveCount(1); // solo la ficha vacía de siempre
  // Excluir a mano y restaurar.
  await publicacion(page, 53).getByRole('button', { name: 'Excluir la publicación 53: no es una zapatilla' }).click();
  await expect(publicacion(page, 53)).toHaveCount(0);
  await expect(s.locator('#imp-chat-excluidos summary')).toContainText('Excluidos (5)');
  await expect(s.locator('#imp-chat-excluidos')).toHaveAttribute('open', ''); // sigue abierto: repintar conserva lo desplegado
  await s.getByRole('button', { name: 'Restaurar la publicación 50: es una zapatilla' }).click();
  await expect(s.locator('#imp-chat-excluidos summary')).toContainText('Excluidos (4)');
  await verVista(page, 'Calzado');
  await mostrarHasta(page, 50);
  await expect(publicacion(page, 50).getByRole('radio', { name: 'Calzado' })).toBeChecked();
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('celular y escritorio: la barra está en el pie, no tapa la revisión ni desborda; capturas lejos del inicio', async ({ page, browserName }) => {
  const { problemas } = await entrar(page);
  await cargarGrande(page);
  await mostrarHasta(page, 70);
  for (const [ancho, alto] of [[1366, 900], [390, 844], [360, 640]]) {
    await page.setViewportSize({ width: ancho, height: alto });
    await situar(page, 65, 40);
    await casilla(publicacion(page, 65), 'Incluir en el lote').check();
    const m = await page.evaluate(() => {
      const c = document.getElementById('importador-cuerpo').getBoundingClientRect();
      const b = document.getElementById('imp-chat-barra').getBoundingClientRect();
      const pie = document.querySelector('#importador .editor-pie').getBoundingClientRect();
      return { barraFueraDelArea: b.top >= c.bottom - 1, dentroDelPie: b.top >= pie.top - 1 && b.bottom <= pie.bottom + 1, visible: b.bottom <= innerHeight + 1,
        desborde: document.getElementById('importador-cuerpo').scrollWidth - document.getElementById('importador-cuerpo').clientWidth, anchoBarra: Math.round(b.right) <= document.documentElement.clientWidth, area: Math.round(c.height) };
    });
    expect(m, `${ancho}×${alto}`).toMatchObject({ barraFueraDelArea: true, dentroDelPie: true, visible: true, desborde: 0, anchoBarra: true });
    expect(m.area, `${ancho}×${alto}: queda sitio para revisar`).toBeGreaterThan(alto < 700 ? 140 : 300);
    await expect(anadir(page)).toBeInViewport();
    if (browserName === 'chromium') await capturar24(page, `08-barra-${ancho}x${alto}.png`);
    await casilla(publicacion(page, 65), 'Incluir en el lote').uncheck();
  }
  // Con el teclado: la barra se alcanza y «Añadir al lote» no se activa si no hay nada listo.
  await anadir(page).focus();
  await expect(anadir(page)).toBeFocused();
  await expect(anadir(page)).toHaveAttribute('aria-disabled', 'true');
  await sinAvisoDeCierre(page);
  expect(propios(problemas).filter((x) => !/stylesheet because its hash/.test(x))).toEqual([]);
});
