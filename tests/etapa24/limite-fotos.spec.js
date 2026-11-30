// @ts-check
/* Etapa 24 · Límite de fotografías por color al usar «Completar en el lote» (y al añadir desde la revisión).
 * El límite es el compartido (GamaTallaFotos.LIMITES.fotosPorColor, 12): las fotos del chat que ya esperan entrar cuentan
 * como espacio ocupado, el espacio se comprueba otra vez antes de insertar cada foto, y las que no caben siguen anotadas
 * y a la vista (no se dan por añadidas ni se descartan).
 * SOLO contra el Supabase LOCAL y el entorno aislado (8770). Exportaciones y fotos FICTICIAS; modelos « P24».
 */
import { test, expect } from '@playwright/test';
import path from 'node:path';
import {
totalFichas, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion, DIR24, recargar, esperarGuardadoLocal,
  seccion, publicacion, verVista, anadir, pieChat, cargarChat, marcar, anadirAlLote, avanceChat, contarEscrituras, propios, abrirImportador
} from './ayudas24.js';

test.setTimeout(240000);
test.use({ actionTimeout: 15000 });

let admin;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24l-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); await prepararJpg(16); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const A = '2026-11-23';
const GUARDAR = /^Guardar lote como oculto/;
const MAXIMO = 12;
const rutaJ = (i) => path.join(DIR24, 'jpg', `f${String(i + 1).padStart(2, '0')}.jpg`);
const fotosDe = (page, f = 0) => color(ficha(page, f), 0).locator('.editor-foto');
const completar = (page) => seccion(page).getByRole('button', { name: /^Completar en el lote/ });
const notaColor = (page, f = 0) => color(ficha(page, f), 0).locator('.importador-chat-nota');
async function entrar(page) { const problemas = await entrarAlPanel(page, admin); return { problemas, e: contarEscrituras(page) }; }

/* Frena la optimización de las fotos con una compuerta: las primeras «libres» pasan y las demás esperan a soltarFotos(). */
const frenarFotos = (page, libres = 0) => page.evaluate((k) => {
  const w = /** @type {any} */ (window);
  const F = w.fotosReales || window.GamaTallaFotos;
  w.fotosReales = F;
  const puerta = new Promise((r) => { w.abrirPuerta = r; });
  let n = 0;
  window.GamaTallaFotos = { ...F, preparar: async (a) => { if (n++ >= k) await puerta; return F.preparar(a); } };
}, libres);
const soltarFotos = (page) => page.evaluate(() => { const w = /** @type {any} */ (window); w.abrirPuerta?.(); window.GamaTallaFotos = w.fotosReales; });

/* Una exportación con «publicaciones» publicaciones de seis fotos cada una (descripción al final). Se añaden al lote y se
   detiene a mitad: la primera ficha queda con 3 fotos y 3 del chat por añadir (con su archivo a la mano); las demás, con
   todas por añadir. Devuelve la exportación para volver a elegirla. */
async function prepararParcial(page, publicaciones = 1) {
  const mensajes = [];
  const archivos = {};
  for (let p = 0; p < publicaciones; p += 1) {
    const hora = (i) => `${10 + p}:00:0${i}`;
    for (let i = 0; i < 6; i += 1) { const nombre = nombreFoto(p * 100 + i + 1, A, hora(i)); mensajes.push({ f: A, h: hora(i), foto: nombre }); archivos[nombre] = i + 6 * p; }
    mensajes.push({ f: A, h: `${10 + p}:00:40`, t: `NIKE LIMITE${p + 1} P24 HOMBRE $100.000\nEU 40 al 42` });
  }
  const fs = await import('node:fs');
  const x = exportacion(`limite${publicaciones}`, chat(mensajes), Object.fromEntries(Object.entries(archivos).map(([n, i]) => [n, fs.readFileSync(rutaJ(i))])));
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  for (let p = 1; p <= publicaciones; p += 1) {
    await publicacion(page, p).getByRole('button', { name: 'Sí, van con esta descripción' }).click();
    await publicacion(page, p).getByRole('button', { name: 'Otra foto del mismo color', exact: true }).click();
    await marcar(page, p);
  }
  // Las dos primeras fotos se optimizan y la tercera queda a medias: se detiene ahí (queda con 3 y 3 por añadir).
  await frenarFotos(page, 2);
  await anadir(page).click();
  await expect(fotosDe(page).nth(1)).toBeVisible();
  await seccion(page).getByRole('button', { name: 'Detener' }).click();
  await soltarFotos(page);
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(fotosDe(page)).toHaveCount(3);
  await expect(notaColor(page)).toContainText('3 fotografías del chat están por añadir a este color');
  return x;
}
// Fotos puestas a mano en la ficha (otras que las del chat), hasta que el color tenga «total».
async function completarA(page, total, f = 0, desde = 6) {
  const faltan = total - (await fotosDe(page, f).count());
  await color(ficha(page, f), 0).locator('input[type=file][data-archivos]').setInputFiles(Array.from({ length: faltan }, (_, i) => rutaJ(desde + i)));
  await expect(color(ficha(page, f), 0).locator('.editor-foto.es-lista')).toHaveCount(total, { timeout: 60000 });
}
async function intentarGuardar(page) {
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  await expect(ficha(page, 0).locator('.importador-errores')).toContainText(/Faltan por añadir \d fotografías? del chat/);
}

test('11 fotos y tres recuperables: solo cabe una; las demás siguen pendientes y el reintento no duplica', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  await prepararParcial(page);
  await completarA(page, 11);
  // Antes: encolaba las tres y el color acababa con 14. Ahora solo ofrece lo que cabe y dice qué queda fuera.
  await expect(completar(page)).toHaveText('Completar en el lote (1 fotografía)');
  await expect(seccion(page).locator('#imp-chat-limite')).toContainText('2 fotografías recuperables no caben');
  await completar(page).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(fotosDe(page)).toHaveCount(MAXIMO);
  await expect(notaColor(page)).toContainText('2 fotografías del chat están por añadir');
  await expect(notaColor(page)).toContainText('no caben');
  await expect(pieChat(page)).toContainText(`Se alcanzó el máximo de ${MAXIMO} fotos por color`);
  await expect(pieChat(page)).not.toContainText('Fotos añadidas');
  // Nada de colores o zapatillas nuevas para acomodarlas, y nada que ofrecer mientras no haya espacio.
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(color(ficha(page, 0), 0)).toBeVisible();
  await expect(ficha(page, 0).locator('.importador-color')).toHaveCount(1);
  await expect(completar(page)).toHaveCount(0);
  // Las dos que quedaron fuera siguen bloqueando: no se guarda ni se envía nada.
  await intentarGuardar(page);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  // Se quitan dos fotos de las puestas a mano y se reintenta: entran las dos que faltaban, sin duplicar ninguna.
  for (let i = 0; i < 2; i += 1) {
    await color(ficha(page, 0), 0).getByRole('button', { name: /^Quitar la foto 4 de esta publicación/ }).click();
    await expect(fotosDe(page)).toHaveCount(MAXIMO - 1 - i);
  }
  await expect(completar(page)).toHaveText('Completar en el lote (2 fotografías)');
  await completar(page).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(fotosDe(page)).toHaveCount(MAXIMO);
  await expect(notaColor(page)).toHaveCount(0);
  await expect(completar(page)).toHaveCount(0);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('galería llena con archivos pendientes: no entra ninguna, se explica, y el bloqueo sobrevive a recargar hasta decidirlo', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  const x = await prepararParcial(page);
  await completarA(page, MAXIMO);
  await expect(completar(page)).toHaveCount(0);
  await expect(seccion(page).locator('#imp-chat-limite')).toContainText('3 fotografías recuperables no caben');
  await expect(notaColor(page)).toContainText(`El color tiene ${MAXIMO} de ${MAXIMO} fotos: 3 fotografías del chat no caben`);
  await intentarGuardar(page);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  // Recargar y volver a elegir la exportación no las cuela: siguen pendientes, el color sigue en 12.
  await esperarGuardadoLocal(page);
  await page.waitForTimeout(800);
  await recargar(page, problemas, 'chromium');
  await abrirImportador(page);
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(importador(page).locator('#imp-entrada')).toBeVisible();
  await expect(fotosDe(page)).toHaveCount(MAXIMO);
  await expect(notaColor(page)).toContainText('3 fotografías del chat están por añadir');
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  await expect(completar(page)).toHaveCount(0);
  await expect(fotosDe(page)).toHaveCount(MAXIMO);
  await intentarGuardar(page);
  // Salida explícita: seguir sin ellas desbloquea esa condición (lo demás de la ficha sigue por completar).
  await color(ficha(page, 0), 0).getByRole('button', { name: 'Seguir sin esas fotos' }).click();
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  await expect(ficha(page, 0).locator('.importador-errores')).not.toContainText('Faltan por añadir');
  await expect(fotosDe(page)).toHaveCount(MAXIMO);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
});

test('el espacio es de cada color: uno lleno deja fuera lo suyo y el otro recibe todas las suyas', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  await prepararParcial(page, 2);
  await expect.poll(() => totalFichas(page)).toBe(2);
  await completarA(page, 11);
  await expect(fotosDe(page, 1)).toHaveCount(0);
  // 1 del primer color (11 + 1 = 12) y las 6 del segundo (0 + 6): el límite no se comparte.
  await expect(completar(page)).toHaveText('Completar en el lote (7 fotografías)');
  await expect(seccion(page).locator('#imp-chat-limite')).toContainText('2 fotografías recuperables no caben');
  await completar(page).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 90000 });
  await expect(fotosDe(page, 0)).toHaveCount(MAXIMO);
  await expect(fotosDe(page, 1)).toHaveCount(6);
  await expect(notaColor(page, 0)).toContainText('2 fotografías del chat están por añadir');
  await expect(notaColor(page, 1)).toHaveCount(0);
  await expect.poll(() => totalFichas(page)).toBe(2);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('el espacio se vuelve a comprobar al insertar: si el color se llena mientras se añaden, la foto queda pendiente', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  await prepararParcial(page);
  await completarA(page, 9);
  await expect(completar(page)).toHaveText('Completar en el lote (3 fotografías)'); // 9 + 3 = 12: caben las tres
  // La primera del chat entra; la segunda queda a medias, y mientras tanto se pone una foto a mano.
  await frenarFotos(page, 1);
  await completar(page).click();
  // Etapa 24: la ficha se repinta agrupada (cada 150 ms) y ya muestra la segunda, que se está optimizando.
  await expect(fotosDe(page)).toHaveCount(11);
  await expect(fotosDe(page).last()).toHaveClass(/es-procesando/);
  await color(ficha(page, 0), 0).locator('input[type=file][data-archivos]').setInputFiles([rutaJ(14)]);
  await soltarFotos(page);
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(fotosDe(page)).toHaveCount(MAXIMO);
  await expect(notaColor(page)).toContainText('1 fotografía del chat está por añadir');
  await expect(pieChat(page)).toContainText(`Se alcanzó el máximo de ${MAXIMO} fotos por color`);
  await intentarGuardar(page);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('al añadir desde la revisión también cuenta lo que el color ya espera: la foto que no cabe queda anotada y se completa después', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  // Una publicación más (una foto con su texto) para sumarla al color de la primera.
  const fs = await import('node:fs');
  const mensajes = [];
  const archivos = {};
  for (let i = 0; i < 6; i += 1) { const nombre = nombreFoto(i + 1, A, `10:00:0${i}`); mensajes.push({ f: A, h: `10:00:0${i}`, foto: nombre }); archivos[nombre] = fs.readFileSync(rutaJ(i)); }
  mensajes.push({ f: A, h: '10:00:40', t: 'NIKE LIMITE1 P24 HOMBRE $100.000\nEU 40 al 42' });
  const suelta = nombreFoto(50, A, '10:30:00');
  mensajes.push({ f: A, h: '10:30:00', t: 'NIKE OTRA P24 HOMBRE $100.000\nEU 40 al 42', foto: suelta });
  archivos[suelta] = fs.readFileSync(rutaJ(15));
  await cargarChat(page, exportacion('limite-revision', chat(mensajes), archivos).zip);
  await verVista(page, 'Todas');
  await publicacion(page, 1).getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await publicacion(page, 1).getByRole('button', { name: 'Otra foto del mismo color', exact: true }).click();
  await marcar(page, 1);
  await frenarFotos(page, 2);
  await anadir(page).click();
  await expect(fotosDe(page).nth(1)).toBeVisible();
  await seccion(page).getByRole('button', { name: 'Detener' }).click();
  await soltarFotos(page);
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(fotosDe(page)).toHaveCount(3);
  await completarA(page, 9); // 9 + 3 por añadir = 12: no queda espacio libre
  // La foto de la publicación 2 se suma a ese color: el espacio ya está reservado para las tres pendientes.
  await marcar(page, 2);
  const dos = publicacion(page, 2);
  await dos.getByRole('group', { name: 'Esta publicación es' }).getByRole('radio', { name: /^Otras fotos del mismo color/ }).check();
  await dos.getByLabel('Número de la publicación').fill('1');
  await anadirAlLote(page);
  await expect(fotosDe(page)).toHaveCount(9);
  await expect(pieChat(page)).toContainText(`Se alcanzó el máximo de ${MAXIMO} fotos por color`);
  await expect(notaColor(page)).toContainText('1 fotografía del chat tiene su archivo pero no cabe');
  // Las tres pendientes siguen siendo las primeras; la que no cabía se completa después, sin repetir ninguna.
  await expect(completar(page)).toHaveText('Completar en el lote (3 fotografías)');
  await completar(page).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(fotosDe(page)).toHaveCount(MAXIMO);
  await expect(notaColor(page)).toContainText('1 fotografía del chat tiene su archivo pero no cabe');
  await expect(notaColor(page)).not.toContainText('por añadir');
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});
