// @ts-check
/* Etapa 24 · Correcciones de la revisión del parche.
 *  1. Miniaturas: al abrir otra exportación sus archivos reutilizan los identificadores (a1, a2…). Una miniatura de la
 *     exportación anterior —ya hecha o terminada tarde— no debe aparecer en la revisión nueva.
 *  2. «Novedades y diferencias»: una publicación del chat con fotos por añadir no actualiza una zapatilla existente
 *     (la ficha pasaría a «guardada» y ya no se podrían completar), igual que no se crea.
 * SOLO contra el Supabase LOCAL y el entorno aislado (8770). Exportaciones y fotos FICTICIAS; modelos « P24».
 */
import { test, expect } from '@playwright/test';
import {
totalFichas, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion, recargar, esperarGuardadoLocal,
  seccion, publicacion, verVista, casilla, anadir, pieChat, cargarChat, marcar, anadirAlLote, avanceChat, contarEscrituras, propios, elegirCategoria,
  novedades, novedad, elegirProveedor, aplicar, abrirImportador, productos24
} from './ayudas24.js';

test.setTimeout(240000);
test.use({ actionTimeout: 15000 });

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24c-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(12); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const A = '2026-11-23';
const B = '2026-11-24';
const GUARDAR = /^Guardar lote como oculto/;
const n = (f, h, k = 1) => nombreFoto(Number(h.replace(/:/g, '')) + k * 1000000, f, h);
const estado = (f) => f.locator('.importador-estado');
async function entrar(page) { const problemas = await entrarAlPanel(page, admin); return { problemas, e: contarEscrituras(page) }; }

// ------------------------------------------------------------------ miniaturas
// J[i] es un fondo liso de otro tono: el color de una miniatura dice de qué foto salió. Se compara con el de la foto
// original medido igual (el mismo punto, tras reducirla), no con un valor fijo.
const rgbDe = (img) => img.evaluate(async (el) => {
  await el.decode();
  const c = document.createElement('canvas');
  c.width = 8; c.height = 8;
  const x = c.getContext('2d');
  x.drawImage(/** @type {HTMLImageElement} */ (el), 0, 0, 8, 8);
  return Array.from(x.getImageData(0, 0, 1, 1).data).slice(0, 3);
});
const rgbOriginal = (page, i) => page.evaluate(async (b64) => {
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))], { type: 'image/jpeg' }));
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 8; c.height = 8;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, 8, 8);
  return Array.from(x.getImageData(0, 0, 1, 1).data).slice(0, 3);
}, J[i].toString('base64'));
const distancia = (u, v) => Math.max(...u.map((k, j) => Math.abs(k - v[j])));
const miniatura = (page, p, i = 0) => publicacion(page, p).locator('.importador-chat-mini img').nth(i);
// Espera una miniatura y comprueba que es la de la foto J[i].
async function esperarTono(page, p, i, k = 0) {
  const ref = await rgbOriginal(page, i);
  await publicacion(page, p).scrollIntoViewIfNeeded(); // las miniaturas se piden solo cuando están a la vista
  await expect(miniatura(page, p, k)).toBeVisible({ timeout: 30000 });
  await expect.poll(async () => distancia(await rgbDe(miniatura(page, p, k)).catch(() => [-999, -999, -999]), ref), { timeout: 15000 }).toBeLessThan(25);
}
const unica = (nombre, modelo, foto) => chat([{ f: A, h: '10:00:00', t: `NIKE ${modelo} HOMBRE $100.000\nEU 40 al 42`, foto }]);
async function revisarNueva(page) {
  await seccion(page).getByRole('button', { name: 'Revisar el chat nuevo' }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await verVista(page, 'Todas');
}

test('dos exportaciones sucesivas con fotos distintas: la revisión nueva no muestra la miniatura de la anterior', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  const mismo = n(A, '10:00:00'); // mismo nombre y mismo primer archivo (a1) en las dos exportaciones
  await cargarChat(page, exportacion('mini-a', unica('a', 'PRIMERA P24', mismo), { [mismo]: J[0] }).zip);
  await verVista(page, 'Todas');
  await esperarTono(page, 1, 0);
  await cargarChat(page, exportacion('mini-b', unica('b', 'SEGUNDA P24', mismo), { [mismo]: J[3] }).zip, { esperar: false });
  await revisarNueva(page);
  await expect(publicacion(page, 1)).toContainText('SEGUNDA P24');
  // Con el código anterior aquí quedaba el tono de la primera (a1 se reutiliza).
  await esperarTono(page, 1, 3);
  // Una tercera, con otro nombre de archivo y otra foto.
  const otro = n(B, '09:00:00');
  await cargarChat(page, exportacion('mini-c', chat([{ f: B, h: '09:00:00', t: 'NIKE TERCERA P24 HOMBRE $100.000\nEU 40 al 42', foto: otro }]), { [otro]: J[5] }).zip, { esperar: false });
  await revisarNueva(page);
  await esperarTono(page, 1, 5);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('una miniatura de la exportación anterior que termina tarde no se inserta en la revisión nueva', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  // Las miniaturas se hacen con createImageBitmap: se retienen para decidir cuándo termina cada una.
  await page.addInitScript(() => {
    const w = /** @type {any} */ (window);
    w.retenidas = [];
    const real = w.createImageBitmap.bind(w);
    w.createImageBitmap = (...a) => new Promise((ok, mal) => { w.retenidas.push(() => real(...a).then(ok, mal)); });
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Catálogo', exact: true })).toBeVisible();
  const retenidas = () => page.evaluate(() => /** @type {any} */ (window).retenidas.length);
  const soltar = (i) => page.evaluate((k) => /** @type {any} */ (window).retenidas[k](), i);
  const mismo = n(A, '10:00:00');
  await cargarChat(page, exportacion('tarde-a', unica('a', 'PRIMERA P24', mismo), { [mismo]: J[0] }).zip);
  await verVista(page, 'Todas');
  await publicacion(page, 1).scrollIntoViewIfNeeded(); // las miniaturas se piden solo cuando están a la vista
  await expect.poll(retenidas).toBe(1); // la miniatura de la primera quedó a medias
  await cargarChat(page, exportacion('tarde-b', unica('b', 'SEGUNDA P24', mismo), { [mismo]: J[3] }).zip, { esperar: false });
  await revisarNueva(page);
  await expect(publicacion(page, 1)).toContainText('SEGUNDA P24');
  await publicacion(page, 1).scrollIntoViewIfNeeded();
  await expect.poll(retenidas).toBe(2); // y la de la segunda también
  // La primera termina ahora: su resultado se descarta, la revisión nueva sigue sin miniatura.
  await soltar(0);
  await page.waitForTimeout(600);
  await expect(miniatura(page, 1)).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelectorAll('#imp-chat .importador-chat-mini img').length)).toBe(0);
  // La segunda sí se muestra, y es la suya.
  await soltar(1);
  await esperarTono(page, 1, 3);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('reconectar la misma exportación conserva decisiones, fichas y fotos ya añadidas, y las miniaturas son las suyas', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  const texto = chat([{ f: A, h: '10:00:00', t: 'NIKE UNO P24 HOMBRE $100.000\nEU 40 al 42', foto: n(A, '10:00:00') },
    { f: A, h: '10:05:00', foto: n(A, '10:05:00') }, { f: A, h: '10:05:05', foto: n(A, '10:05:05') }, { f: A, h: '10:05:30', t: 'PUMA DOS P24 DAMA $90.000\nEU 36 al 39' }]);
  const x = exportacion('reconexion', texto, { [n(A, '10:00:00')]: J[0], [n(A, '10:05:00')]: J[1], [n(A, '10:05:05')]: J[2] });
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  await esperarTono(page, 1, 0);
  await esperarTono(page, 2, 1);
  await marcar(page, 1);
  await anadirAlLote(page);
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(color(ficha(page, 0), 0).locator('.editor-foto')).toHaveCount(1);
  await publicacion(page, 2).getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await publicacion(page, 2).getByRole('button', { name: 'Otro color de la misma zapatilla', exact: true }).click();
  await marcar(page, 2);
  await expect(publicacion(page, 2).locator('.importador-chat-bloqueos')).toHaveCount(0);
  // La misma exportación otra vez, elegida de nuevo.
  await cargarChat(page, x.zip);
  await expect(pieChat(page)).toContainText('Es la misma exportación que estabas revisando');
  await verVista(page, 'Todas');
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(color(ficha(page, 0), 0).locator('.editor-foto')).toHaveCount(1);
  await expect(publicacion(page, 1)).toContainText('En el lote');
  await expect(casilla(publicacion(page, 2), 'Incluir en el lote')).toBeChecked();
  await expect(publicacion(page, 2).locator('.importador-chat-bloqueos')).toHaveCount(0);
  await esperarTono(page, 2, 1);
  // Y se puede seguir: la segunda publicación se añade con sus decisiones.
  await anadirAlLote(page);
  await expect.poll(() => totalFichas(page)).toBe(2);
  // Las dos fotos eran otros colores de la misma zapatilla: dos colores con una foto cada uno.
  await expect(ficha(page, 1).locator('.importador-color')).toHaveCount(2);
  await expect(ficha(page, 1).locator('.editor-foto')).toHaveCount(2);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

// ------------------------------------------------------------------ actualizaciones con fotos pendientes
/* Frena la optimización de las fotos con una compuerta (sin depender de tiempos): las primeras «libres» pasan y las
   demás esperan a soltarFotos(). Así se puede detener, o intentar aplicar, justo a mitad del proceso. */
const frenarFotos = (page, libres = 0) => page.evaluate((k) => {
  const w = /** @type {any} */ (window);
  const F = w.fotosReales || window.GamaTallaFotos;
  w.fotosReales = F;
  const puerta = new Promise((r) => { w.abrirPuerta = r; });
  let n = 0;
  window.GamaTallaFotos = { ...F, preparar: async (a) => { if (n++ >= k) await puerta; return F.preparar(a); } };
}, libres);
const soltarFotos = (page) => page.evaluate(() => { const w = /** @type {any} */ (window); w.abrirPuerta?.(); window.GamaTallaFotos = w.fotosReales; });
async function loteNuevo(page) {
  await importador(page).locator('#importador-ver-borradores').click();
  await importador(page).locator('#imp-borrador-nuevo').click();
  await expect(importador(page).locator('#imp-entrada')).toBeVisible();
}
async function completarFicha(f) {
  await color(f, 0).getByRole('textbox', { name: /^Color/ }).fill('GRIS');
  await elegirCategoria(f, 'URBANAS');
  await color(f, 0).getByLabel(/^Precio de venta/).fill('150000');
}
const HORAS = Array.from({ length: 6 }, (_, i) => `10:00:0${i}`);
/* Existe una zapatilla « P24» con su relación recordada; después, en otro lote, una publicación del chat de la misma
   foto con varias fotos más, que se detiene a mitad: quedan fotografías por añadir. Devuelve con qué se continúa. */
async function prepararPendiente(page) {
  const { problemas, e } = await entrar(page);
  const alta = n(A, '10:00:00');
  await cargarChat(page, exportacion('alta', chat([{ f: A, h: '10:00:00', t: 'NIKE ACTUAL P24 HOMBRE $100.000\nEU 40 al 42', foto: alta }]), { [alta]: J[0] }).zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await anadirAlLote(page);
  const f = ficha(page, 0);
  await completarFicha(f);
  await importador(page).locator('#imp-nov-abrir').click();
  await elegirProveedor(page, 'Proveedor P24');
  await color(f, 0).getByRole('button', { name: 'Confirmar y recordar esta relación' }).click();
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  await expect(estado(f)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  await loteNuevo(page);
  const texto = chat([...HORAS.map((h) => ({ f: B, h, foto: n(B, h) })), { f: B, h: '10:00:40', t: 'NIKE ACTUAL P24 HOMBRE $95.000\nEU 40 al 43' }]);
  const archivos = Object.fromEntries(HORAS.map((h, i) => [n(B, h), J[i]]));
  const x = exportacion('pendiente', texto, archivos);
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  await publicacion(page, 1).getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await publicacion(page, 1).getByRole('button', { name: 'Otra foto del mismo color', exact: true }).click();
  await marcar(page, 1);
  // Las dos primeras fotos se optimizan y la tercera queda a medias: se detiene ahí.
  await frenarFotos(page, 2);
  await anadir(page).click();
  await expect(ficha(page, 0).locator('.editor-foto').nth(1)).toBeVisible();
  await seccion(page).getByRole('button', { name: 'Detener' }).click();
  await soltarFotos(page);
  await expect(avanceChat(page)).toHaveCount(0);
  await expect(color(ficha(page, 0), 0).locator('.importador-chat-nota')).toContainText('por añadir a este color');
  return { problemas, e, x };
}
// Abre «Novedades y diferencias» con la relación ya recordada y elige la talla 43 de la publicación.
async function elegirTalla43(page) {
  if (!(await novedades(page).count())) await importador(page).locator('#imp-nov-abrir').click();
  await elegirProveedor(page, 'Proveedor P24');
  const nov = novedad(page, 1, 'Ficha');
  await expect(nov).toContainText('ACTUAL P24');
  await nov.getByRole('checkbox', { name: /43/ }).check();
  return nov;
}
const tallasDe = async () => (await productos24())[0].variantes[0].tallas.map((t) => t.talla).sort();

test('actualizar con fotos pendientes: no se envía nada, la ficha no pasa a guardada y se completa; después actualiza', async ({ page }) => {
  const { problemas, e } = await prepararPendiente(page);
  const antes = [e.subir, e.guardar];
  expect(antes).toEqual([1, 1]);
  const nov = await elegirTalla43(page);
  await expect(nov).toContainText(/Faltan por añadir \d fotografías del chat/);
  await expect(aplicar(page)).toHaveAttribute('aria-disabled', 'true');
  await aplicar(page).click({ force: true });
  await page.waitForTimeout(800);
  // Cero subidas y cero RPC de esa actualización; la ficha sigue siendo una ficha por completar.
  expect([e.subir, e.guardar]).toEqual(antes);
  expect(await tallasDe()).toEqual(['40', '41', '42']);
  await expect(estado(ficha(page, 0))).not.toContainText('Aplicada a una zapatilla existente');
  await expect(color(ficha(page, 0), 0).locator('.importador-chat-nota')).toContainText('por añadir a este color');
  // Se completan las fotos por el mismo camino de siempre…
  await seccion(page).getByRole('button', { name: /^Completar en el lote/ }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(ficha(page, 0).locator('.editor-foto')).toHaveCount(HORAS.length);
  await expect(color(ficha(page, 0), 0).locator('.importador-chat-nota')).toHaveCount(0);
  // …y la actualización ya se puede aplicar.
  await expect(novedad(page, 1, 'Ficha')).not.toContainText('Faltan por añadir');
  await expect(aplicar(page)).not.toHaveAttribute('aria-disabled', 'true');
  await aplicar(page).click();
  await expect.poll(tallasDe, { timeout: 60000 }).toEqual(['40', '41', '42', '43']);
  expect(e.guardar).toBe(antes[1] + 1);
  expect((await productos24()).length).toBe(1);
  await expect(estado(ficha(page, 0))).toContainText('Aplicada a una zapatilla existente', { timeout: 30000 });
  expect(propios(problemas)).toEqual([]);
});

test('actualizar con fotos pendientes y «Seguir sin esas fotos»: se desbloquea y actualiza sin ellas', async ({ page }) => {
  const { problemas, e } = await prepararPendiente(page);
  const antes = [e.subir, e.guardar];
  const nov = await elegirTalla43(page);
  await expect(nov).toContainText(/Faltan por añadir \d fotografías del chat/);
  await aplicar(page).click({ force: true });
  await page.waitForTimeout(500);
  expect([e.subir, e.guardar]).toEqual(antes);
  const puestas = await ficha(page, 0).locator('.editor-foto').count();
  await color(ficha(page, 0), 0).getByRole('button', { name: 'Seguir sin esas fotos' }).click();
  await expect(color(ficha(page, 0), 0).locator('.importador-chat-nota')).not.toContainText('por añadir a este color');
  await expect(color(ficha(page, 0), 0).getByRole('button', { name: 'Seguir sin esas fotos' })).toHaveCount(0);
  await expect(novedad(page, 1, 'Ficha')).not.toContainText('Faltan por añadir');
  await expect(aplicar(page)).not.toHaveAttribute('aria-disabled', 'true');
  await aplicar(page).click();
  await expect.poll(tallasDe, { timeout: 60000 }).toEqual(['40', '41', '42', '43']);
  expect(e.guardar).toBe(antes[1] + 1);
  await expect(estado(ficha(page, 0))).toContainText('Aplicada a una zapatilla existente', { timeout: 30000 });
  expect(puestas).toBeLessThan(HORAS.length);
  expect(propios(problemas)).toEqual([]);
});

test('actualizar mientras se añaden las fotos del chat: no se envía; al recuperar el borrador el bloqueo sigue', async ({ page, browserName }) => {
  const { problemas, e, x } = await prepararPendiente(page);
  const antes = [e.subir, e.guardar];
  // Durante el procesamiento: se vuelve a añadir (con la primera foto a medias) y se intenta aplicar.
  await frenarFotos(page, 0);
  await seccion(page).getByRole('button', { name: /^Completar en el lote/ }).click();
  await expect(avanceChat(page)).toBeVisible();
  const nov = await elegirTalla43(page);
  await expect(nov).toContainText(/Faltan por añadir|terminen de prepararse/);
  await aplicar(page).click({ force: true });
  await page.waitForTimeout(500);
  expect([e.subir, e.guardar]).toEqual(antes);
  expect(await tallasDe()).toEqual(['40', '41', '42']);
  // Se detiene y se recarga: el borrador conserva las fotos pendientes y, con ellas, el bloqueo.
  await seccion(page).getByRole('button', { name: 'Detener' }).click();
  await soltarFotos(page);
  await expect(avanceChat(page)).toHaveCount(0);
  await page.waitForTimeout(1200); // el borrador se guarda al terminar; la etiqueta anterior ya decía «Guardado»
  await esperarGuardadoLocal(page);
  await recargar(page, problemas, browserName);
  await abrirImportador(page);
  // Hay dos borradores (el de la zapatilla ya guardada y este); se continúa el que no tiene nada guardado.
  await importador(page).locator('.importador-borrador').filter({ hasText: 'Nada guardado en Supabase' }).getByRole('button', { name: /^Continuar el borrador/ }).click();
  await expect(importador(page).locator('#imp-entrada')).toBeVisible();
  await expect(color(ficha(page, 0), 0).locator('.importador-chat-nota')).toContainText('por añadir a este color');
  const nov2 = await elegirTalla43(page);
  await expect(nov2).toContainText(/Faltan por añadir \d fotografías? del chat/);
  await aplicar(page).click({ force: true });
  await page.waitForTimeout(500);
  expect([e.subir, e.guardar]).toEqual(antes);
  expect(await tallasDe()).toEqual(['40', '41', '42']);
  await expect(estado(ficha(page, 0))).not.toContainText('Aplicada a una zapatilla existente');
  // Volver a elegir la exportación permite completarlas y actualizar.
  await cargarChat(page, x.zip);
  await seccion(page).getByRole('button', { name: /^Completar en el lote/ }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(ficha(page, 0).locator('.editor-foto')).toHaveCount(HORAS.length);
  await expect(novedad(page, 1, 'Ficha')).not.toContainText('Faltan por añadir');
  await aplicar(page).click();
  await expect.poll(tallasDe, { timeout: 60000 }).toEqual(['40', '41', '42', '43']);
  expect(propios(problemas).filter((l) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket/.test(l))).toEqual([]);
});
