// @ts-check
/* Rediseño de «Agregar zapatilla» e «Importar desde WhatsApp»: apertura arriba, navegación por secciones, acciones
 * contextuales en una sola zona, colores plegados y errores en lo que no está a la vista.
 * SOLO contra el entorno aislado (8770, Supabase LOCAL); aquí no se guarda nada en Supabase. Datos ficticios « P24».
 */
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, fichas, color, limpiar24, prepararJpg, chat, nombreFoto, exportacion,
  seccion, verVista, casilla, cargarChat, avanceChat, contarEscrituras, propios, abrirImportador, recargar, esperarGuardadoLocal, elegirCategoria, MENSAJE
} from './ayudas24.js';

test.setTimeout(300000);
test.use({ actionTimeout: 20000 });

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24r2-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(24); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

// Abre el importador tal cual (sin pasar a «Lote» como hace la ayuda común): aquí se comprueba la apertura.
const abrirTalCual = async (page) => { await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click(); await expect(importador(page)).toBeVisible(); };
const D = '2026-11-23';
const hora = (i) => `11:${String(i).padStart(2, '0')}:00`;
const cuerpo = (page) => importador(page).locator('#importador-cuerpo');
const scrollTop = (page) => cuerpo(page).evaluate((n) => Math.round(n.scrollTop));
const nav = (page, nombre) => importador(page).locator('#importador-nav').getByRole('button', { name: new RegExp(`^${nombre}`) });
const ruido = (l) => propios(l).filter((x) => !/stylesheet because its hash/.test(x));
// Publicaciones «NIKE <modelo> P24 HOMBRE» (precio sin condición), cada una con su color y su foto.
function exportacionColores(nombre, modelo, colores, base = 0) {
  const archivos = {};
  const mensajes = colores.map((c, i) => {
    const f = nombreFoto(9300 + base + i, D, hora(base + i));
    archivos[f] = J[(base + i) % 24];
    return { f: D, h: hora(base + i), t: `NIKE ${modelo} P24 HOMBRE TALLA 40 AL 44\n$${100 + i}.000\nColor: ${c}`, foto: f };
  });
  return exportacion(nombre, chat(mensajes), archivos).zip;
}
async function cerrarConservando(page) {
  await importador(page).locator('[data-imp="cerrar"]').click();
  const conservar = importador(page).getByRole('button', { name: 'Cerrar y conservar el lote' });
  if (await conservar.isVisible().catch(() => false)) await conservar.click();
  await expect(importador(page)).toBeHidden();
}

test('apertura: el inicio arriba con el foco en el título, al entrar y al volver; el lote se conserva', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 360, height: 640 });
  await abrirTalCual(page);
  await expect(importador(page).locator('#importador-titulo')).toBeFocused();
  await page.waitForTimeout(1500); // comprobaciones asíncronas (forma de la muestra, plazo) que vuelven a pintar
  expect(await scrollTop(page)).toBe(0);
  await expect(importador(page).getByRole('button', { name: 'Importar chat exportado' })).toBeInViewport();
  await expect(importador(page).getByRole('button', { name: 'Importar catálogo PDF' })).toBeInViewport();
  await expect(nav(page, 'Importar')).toHaveAttribute('aria-current', 'page');
  // «Escribir una ficha a mano» lleva expresamente a la ficha y a su mensaje.
  await importador(page).getByRole('button', { name: 'Escribir una ficha a mano' }).click();
  await expect(color(ficha(page, 0), 0).getByLabel(MENSAJE)).toBeFocused();
  await color(ficha(page, 0), 0).getByLabel(MENSAJE).fill('NIKE APERTURA P24 HOMBRE $120.000\nTallas 40 al 42');
  await expect(nav(page, 'Lote')).toHaveAttribute('aria-current', 'page');
  await expect(importador(page)).toHaveAttribute('data-vista', 'lote');
  await expect(importador(page).locator('#imp-entrada')).toBeHidden(); // una vista a la vez
  await esperarGuardadoLocal(page);
  // Volver a abrir: otra vez arriba, con el lote intacto.
  await cerrarConservando(page);
  await abrirTalCual(page);
  await expect(importador(page).locator('#importador-titulo')).toBeFocused();
  await page.waitForTimeout(1200);
  expect(await scrollTop(page)).toBe(0);
  await expect(color(ficha(page, 0), 0).getByLabel(MENSAJE)).toHaveValue(/NIKE APERTURA P24/);
  await expect(nav(page, 'Lote')).toContainText('1');
  // Recargar la página y continuar el borrador: también arriba.
  await recargar(page, problemas, browserName);
  await abrirTalCual(page);
  const seguir = importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first();
  if (await seguir.isVisible().catch(() => false)) await seguir.click();
  await page.waitForTimeout(1200);
  expect(await scrollTop(page)).toBe(0);
  await expect(nav(page, 'Importar')).toHaveAttribute('aria-current', 'page');
  await nav(page, 'Lote').click();
  await expect(importador(page).locator('#imp-lote-titulo')).toBeFocused();
  await expect(color(ficha(page, 0), 0).getByLabel(MENSAJE)).toHaveValue(/NIKE APERTURA P24/);
  expect(ruido(problemas)).toEqual([]);
});

test('secciones y acciones contextuales: añadir en la revisión, guardar en el lote; seleccionar no salta y lo escrito no se pierde', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  const e = contarEscrituras(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await abrirTalCual(page);
  await cargarChat(page, exportacionColores('rediseno-secciones', 'SECCION', ['NEGRO', 'BLANCO', 'ROJO']));
  await verVista(page, 'Todas');
  await nav(page, 'Revisar').click();
  await expect(importador(page)).toHaveAttribute('data-seccion', 'revisar');
  // Contenido de trabajo: al menos ~55 % de la altura en 360×640 (con un aviso rutinario).
  const p = await cuerpo(page).evaluate((n) => n.getBoundingClientRect().height / window.innerHeight);
  expect(p).toBeGreaterThanOrEqual(0.55);
  /* Seleccionar no mueve lo que se mira: la casilla sigue en el mismo sitio de la pantalla (encima aparece «Acciones para
     lo elegido» y la vista lo compensa). Se mide la casilla ya a la vista (check() la desplazaría antes del clic). */
  const pub = seccion(page).locator('.importador-chat-grupo').nth(1);
  const sel = casilla(pub, 'Seleccionar');
  await sel.scrollIntoViewIfNeeded();
  const y = () => sel.evaluate((n) => Math.round(n.getBoundingClientRect().top));
  const antes = await y();
  await sel.check();
  await page.waitForTimeout(300);
  expect(Math.abs((await y()) - antes)).toBeLessThanOrEqual(2);
  await sel.uncheck();
  await page.waitForTimeout(300);
  expect(Math.abs((await y()) - antes)).toBeLessThanOrEqual(2);
  // En la revisión lo principal es añadir; guardar queda como secundario (en la misma zona).
  await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
  const anadir = importador(page).locator('#imp-chat-anadir-seleccion');
  const fondo = (loc) => loc.evaluate((n) => getComputedStyle(n).backgroundColor);
  await expect.poll(() => fondo(anadir)).toBe('rgb(20, 20, 20)');
  await expect.poll(() => fondo(importador(page).locator('#importador-guardar'))).toBe('rgb(255, 255, 255)');
  await anadir.click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
  // Añadir al lote no guarda nada en el inventario: se dice y la vista no salta a las fichas.
  await expect(importador(page).locator('#imp-chat-barra')).toContainText('Nada se guardó en Supabase');
  await expect(importador(page)).toHaveAttribute('data-seccion', 'revisar');
  // En «Lote» lo principal es guardar.
  await nav(page, 'Lote').click();
  await expect(importador(page)).toHaveAttribute('data-seccion', 'lote');
  await expect.poll(() => fondo(importador(page).locator('#importador-guardar'))).toBe('rgb(20, 20, 20)');
  // La acción principal de la barra de la revisión (ahora «Añadir al lote (0)») pasa a secundaria.
  // En «Lote» la barra de incorporación del chat no ocupa sitio (vuelve en «Revisar»).
  await expect(importador(page).locator('#importador-chat-barra-hueco')).toBeHidden();
  await expect(importador(page).locator('#imp-lote-resumen')).toContainText('1 ficha con 3 colores');
  await expect(importador(page).locator('#imp-lote-resumen')).toContainText('borrador en este navegador');
  // Lo escrito se conserva al cambiar de sección.
  await ficha(page, 0).getByRole('textbox', { name: /^Modelo/ }).fill('SECCION EDITADA P24');
  await nav(page, 'Importar').click();
  expect(await scrollTop(page)).toBe(0);
  await nav(page, 'Revisar').click();
  await nav(page, 'Lote').click();
  await expect(ficha(page, 0).getByRole('textbox', { name: /^Modelo/ })).toHaveValue('SECCION EDITADA P24');
  expect([e.guardar, e.subir]).toEqual([0, 0]);
  expect(ruido(problemas)).toEqual([]);
});

test('lote: con muchos colores, uno abierto; lo escrito se conserva al cambiar de color y un error abre el color y su campo', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  const e = contarEscrituras(page);
  await abrirTalCual(page);
  await cargarChat(page, exportacionColores('rediseno-colores', 'COLORES', ['NEGRO', 'BLANCO', 'ROJO', 'AZUL', 'VERDE'], 20));
  await verVista(page, 'Todas');
  await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
  await importador(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
  await nav(page, 'Lote').click(); // añadir no navega: las fichas están en la vista «Lote»
  const f = ficha(page, 0);
  await expect(f.locator('.importador-color')).toHaveCount(5);
  await expect(f.locator('.importador-color.es-plegado')).toHaveCount(4);
  await expect(f.locator('.importador-color.es-plegado').first()).toContainText('BLANCO');
  await elegirCategoria(f, 'URBANAS');
  // Venta en los colores 1, 2, 4 y 5 (abriendo cada uno); el 3 queda sin venta.
  for (const n of [0, 1, 3, 4]) {
    if (n) await f.getByRole('button', { name: new RegExp(`^Abrir el color ${n + 1},`) }).click();
    await color(f, n).getByLabel(/^Precio de venta/).fill(String(150000 + n));
  }
  // Lo escrito en el color 1 sigue ahí al volver a abrirlo.
  await f.getByRole('button', { name: /^Abrir el color 1,/ }).click();
  await expect(color(f, 0).getByLabel(/^Precio de venta/)).toHaveValue('150000');
  await page.waitForTimeout(400);
  // Guardar: el error del color 3 (plegado) lo abre y enfoca su campo; nada se envía.
  await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
  await expect(color(f, 2)).not.toHaveClass(/es-plegado/);
  await expect(color(f, 2).getByLabel(/^Precio de venta/)).toBeFocused();
  await expect(color(f, 0)).toHaveClass(/es-plegado/);
  expect([e.guardar, e.subir]).toEqual([0, 0]);
  expect(ruido(problemas)).toEqual([]);
});

test('editor: doce colores sin doce formularios; un error en un color plegado lo abre y enfoca su campo', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  const e = contarEscrituras(page);
  await page.locator('#boton-nuevo').click();
  const editor = page.locator('#editor');
  await editor.locator('#ed-nombre').fill('RETRO DOCE P24');
  await editor.locator('#ed-marca').fill('NIKE');
  await editor.locator('#ed-publico-hombre').check();
  await elegirCategoria(editor, 'URBANAS');
  const variantes = editor.locator('.editor-variante');
  const nombre = (i) => variantes.nth(i).getByLabel(/^Color/).first();
  await nombre(0).fill('NEGRO');
  await editor.locator('#ed-agregar-color').click(); // el 2 queda sin nombre
  await editor.locator('#ed-agregar-color').click();
  await nombre(2).fill('ROJO');
  for (let i = 3; i < 12; i += 1) {
    await editor.locator('#ed-agregar-color').click();
    await nombre(i).fill(`COLOR ${i + 1}`);
  }
  await expect(variantes).toHaveCount(12);
  await expect(editor.locator('.editor-variante.es-plegada')).toHaveCount(11); // solo el último abierto
  // Lo escrito sigue al volver a un color.
  await editor.locator('#ed-colores-selector').getByRole('button', { name: 'Abrir el color ROJO' }).click();
  await expect(editor.locator('#ed-colores-selector')).toContainText('Color 3 de 12 · ROJO');
  await expect(nombre(2)).toHaveValue('ROJO');
  // Guardar: el color 2 (plegado, sin nombre) se abre con su campo enfocado y marcado.
  await editor.locator('#editor-guardar').click();
  await expect(variantes.nth(1)).not.toHaveClass(/es-plegada/);
  await expect(nombre(1)).toBeFocused();
  await expect(nombre(1)).toHaveAttribute('aria-invalid', 'true');
  expect([e.guardar, e.subir]).toEqual([0, 0]);
  expect(ruido(problemas)).toEqual([]);
});

test('«Nuevo lote», «Continuar» y «Volver al lote» desde Borradores: el inicio arriba con el foco en el título; el lote vacío no cuenta', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 360, height: 640 });
  await abrirTalCual(page);
  // Un lote vacío: «Guardar» no cuenta la ficha vacía de trabajo.
  await expect(importador(page).locator('#importador-guardar')).toHaveText('Guardar lote como oculto');
  await importador(page).getByRole('button', { name: 'Escribir una ficha a mano' }).click();
  await color(ficha(page, 0), 0).getByLabel(MENSAJE).fill('NIKE BORRADOR P24 HOMBRE $120.000\nTallas 40 al 42');
  await expect(importador(page).locator('#importador-guardar')).toHaveText('Guardar lote como oculto (1)');
  await esperarGuardadoLocal(page);
  const enInicio = async () => {
    await expect(importador(page).locator('#importador-titulo')).toBeFocused();
    await page.waitForTimeout(800);
    expect(await scrollTop(page)).toBe(0);
    await expect(importador(page)).toHaveAttribute('data-vista', 'importar');
    await expect(importador(page).getByRole('button', { name: 'Importar chat exportado' })).toBeInViewport();
  };
  // Volver al lote abierto.
  await importador(page).locator('#importador-ver-borradores').click();
  await importador(page).getByRole('button', { name: 'Volver al lote abierto' }).click();
  await enInicio();
  // Nuevo lote: el inicio, sin el teclado (ningún cuadro de texto con el foco) y sin la ficha del lote anterior.
  await importador(page).locator('#importador-ver-borradores').click();
  await importador(page).getByRole('button', { name: 'Empezar otro lote' }).click();
  await enInicio();
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('TEXTAREA');
  await expect(importador(page).locator('#importador-guardar')).toHaveText('Guardar lote como oculto');
  // Continuar el borrador anterior: el inicio, y sus datos intactos en «Lote».
  await importador(page).locator('#importador-ver-borradores').click();
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await enInicio();
  await nav(page, 'Lote').click();
  await expect(color(ficha(page, 0), 0).getByLabel(MENSAJE)).toHaveValue(/NIKE BORRADOR P24/);
  expect(ruido(problemas)).toEqual([]);
});

test('celular: barra con la acción principal completa, «Seleccionar todo» a la vista y el resto en «Más acciones»', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.setViewportSize({ width: 360, height: 640 });
  await abrirTalCual(page);
  await cargarChat(page, exportacionColores('rediseno-barra', 'BARRA', ['NEGRO', 'BLANCO', 'ROJO'], 40));
  await verVista(page, 'Todas');
  const barra = importador(page).locator('#imp-chat-barra');
  // Visible «Seleccionar todo»; su nombre dice el alcance (todas las de la vista, también las no pintadas).
  const todo = barra.getByRole('button', { name: 'Seleccionar todo: 3 publicaciones de esta vista' });
  await expect(todo).toBeVisible();
  expect(await todo.evaluate((n) => n.innerText.trim())).toBe('Seleccionar todo');
  await todo.click();
  const anadir = importador(page).locator('#imp-chat-anadir-seleccion');
  await expect(anadir).toHaveAttribute('aria-label', 'Añadir seleccionadas listas (3)');
  expect(await anadir.evaluate((n) => n.innerText.trim())).toBe('Añadir listas (3)');
  expect(await anadir.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true); // sin recortar
  // El resto, en un menú identificado: se abre, lleva el foco a su primera acción y se cierra al usar una.
  const menu = barra.getByRole('button', { name: /^Más acciones/ });
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(barra.getByRole('button', { name: 'Quitar selección' })).toBeHidden();
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await expect(barra.getByRole('button', { name: 'Quitar selección' })).toBeFocused();
  await barra.getByRole('button', { name: 'Quitar selección' }).click();
  await expect(barra).toContainText('0 incluidas en el lote');
  await expect(barra.getByRole('button', { name: /^Más acciones/ })).toHaveCount(0);
  // Sin desbordes horizontales ni botones recortados en la zona de acciones.
  const pie = await page.evaluate(() => [...document.querySelectorAll('#importador .editor-pie .boton')].filter((b) => b.offsetParent).map((b) => b.scrollWidth - b.clientWidth).filter((d) => d > 1));
  expect(pie).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(ruido(problemas)).toEqual([]);
});
