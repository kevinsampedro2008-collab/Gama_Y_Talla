// @ts-check
/* Etapa 24 · Tablero: «Cambiar estado» compacto y avisos temporales.
 *  - Barra cerrada (resumen, «Ver selección», «Cambiar estado», «Quitar selección») y acciones abiertas (en celular,
 *    una cabecera mínima con «Volver» y las seis acciones en dos columnas, sin la barra cerrada encima).
 *  - Los avisos informativos se retiran solos a los 5 s de terminar la acción; los errores, parciales y no confirmados
 *    se quedan; la cuenta se detiene con el foco, el puntero, el detalle abierto o la pestaña oculta; un temporizador
 *    antiguo no cierra un aviso nuevo; cerrar un aviso no escribe nada.
 * El tiempo se controla con page.clock (sin esperas reales). SOLO contra 8770 y el Supabase LOCAL; datos « P24».
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { entorno, servicio, revisarDisposicion } from '../etapa15/ayudas-panel.js';
import { crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, limpiar24, propios } from './ayudas24.js';

test.setTimeout(180000);
test.use({ actionTimeout: 15000 });
const CAPTURAS = process.env.CAPTURAS_ESTADOS || path.join(os.tmpdir(), 'gama-talla-24-estados');

let admin;
let cat;
test.beforeAll(async () => { entorno(); admin = await crearUsuario(`etapa24e-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); fs.mkdirSync(CAPTURAS, { recursive: true }); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); cat = await crearCatalogo(); });

const FOTO = 'assets/images/productos/editadas/zapatilla_01.webp';
async function crearCatalogo() {
  const productos = await servicio('POST', '/rest/v1/productos?select=id,nombre', [
    { nombre: 'AVISO UNO P24', marca: 'NIKE', categoria: 'URBANAS', publico: 'unisex', activo: true, orden: 1 },
    { nombre: 'AVISO DOS P24', marca: 'NIKE', categoria: 'URBANAS', publico: 'unisex', activo: false, orden: 2 }
  ], 'return=representation');
  const p = Object.fromEntries(productos.map((x) => [x.nombre, x]));
  const variantes = await servicio('POST', '/rest/v1/variantes?select=id,producto_id', productos.map((x) => ({ producto_id: x.id, color: 'NEGRO', precio: 150000, orden: 0, activa: true })), 'return=representation');
  const v = Object.fromEntries(variantes.map((x) => [x.producto_id, x.id]));
  await servicio('POST', '/rest/v1/fotos', variantes.map((x) => ({ variante_id: x.id, ruta: FOTO, orden: 0 })));
  const hace1h = new Date(Date.now() - 3600e3).toISOString();
  const tallas = await servicio('POST', '/rest/v1/tallas?select=id,talla,variante_id', [
    { variante_id: v[p['AVISO UNO P24'].id], talla: '40', activa: true, estado: 'CONFIRMADA', vigencia_desde: hace1h },
    { variante_id: v[p['AVISO UNO P24'].id], talla: '41', activa: true, estado: 'REVISAR', vigencia_desde: null },
    { variante_id: v[p['AVISO UNO P24'].id], talla: '42', activa: false, estado: 'REVISAR', vigencia_desde: null },
    { variante_id: v[p['AVISO DOS P24'].id], talla: '40', activa: true, estado: 'CONFIRMADA', vigencia_desde: hace1h }
  ], 'return=representation');
  const uno = v[p['AVISO UNO P24'].id];
  return { p, id: (t) => tallas.find((x) => x.variante_id === uno && x.talla === t).id };
}
const leerTallas = () => servicio('GET', `/rest/v1/tallas?select=talla,estado,activa,vigencia_desde&variante_id=in.(${Object.values(cat.p).map((x) => x.id).join(',')})&order=talla`).catch(() => []);
const tallasDeUno = async () => servicio('GET', `/rest/v1/variantes?select=tallas(talla,estado,activa,vigencia_desde,vence_en)&producto_id=eq.${cat.p['AVISO UNO P24'].id}`);

const barra = (page) => page.locator('#barra-acciones');
const accion = (page, nombre) => barra(page).getByRole('button', { name: nombre, exact: true });
const resultado = (page) => page.locator('#resultado-accion');
const dialogo = (page) => page.locator('#dialogo-accion');
const talla = (page, t) => page.locator(`.talla[data-talla-id="${cat.id(t)}"]`);
const tarjeta = (page, nombre) => page.locator('#lista-productos > li').filter({ has: page.getByRole('heading', { name: nombre, exact: true }) });
async function panel(page) {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.getByLabel('Buscar por código interno, referencia, marca o modelo').fill('AVISO');
  await expect(page.locator('#lista-productos > li')).toHaveCount(2);
  return problemas;
}
// Escrituras de disponibilidad (cualquier cambio de tallas o confirmación).
function contarEscrituras(page) {
  const w = { n: 0 };
  page.on('request', (r) => { if (r.method() !== 'GET' && /\/rest\/v1\/(tallas|rpc\/fn_(confirmar|marcar))/.test(r.url())) w.n += 1; });
  return w;
}
// Pausa el reloj de la página en su hora actual (a partir de ahí, el tiempo avanza solo con runFor).
async function pausar(page) { const ahora = await page.evaluate(() => Date.now()); await page.clock.pauseAt(ahora + 300); }
async function activar(page, t, { movil = false, reloj = false } = {}) {
  await talla(page, t).click();
  if (movil) await accion(page, 'Cambiar estado').click();
  await accion(page, 'Activar tallas').click();
  await expect(dialogo(page)).toBeVisible();
  if (reloj) await pausar(page); // desde aquí el tiempo de la página solo avanza con runFor
  await dialogo(page).getByRole('button', { name: 'Activar tallas', exact: true }).click();
  if (!reloj) await expect(dialogo(page)).toBeHidden();
}
/* La cuenta de un aviso empieza cuando la acción TERMINA (p. ej., después de releer el catálogo), no al mostrarse. Para
   medirla sin depender de lo que tarden la red, las capturas o la propia prueba, se anota cada temporizador de 5000 ms
   que arma la página (sobre el reloj de Playwright) y, con el reloj pausado, se avanza de 50 en 50 ms hasta que el
   aviso se ve y su cuenta está armada y SIGUE activa: desde ahí lleva como mucho 50 ms.
   «Activa» importa: el clic que confirma deja el puntero donde luego aparece el aviso y, en WebKit, el paso del puntero
   llega en el mismo instante en que se arma la cuenta y la detiene (por diseño). Solo vale una cuenta no cancelada. */
async function anotarCuentas(page) {
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    const poner = w.setTimeout, quitar = w.clearTimeout;
    w.cuentasAviso = 0;
    w.cuentaActiva = 0;
    w.setTimeout = function (fn, ms, ...resto) {
      if (ms !== 5000) return poner.call(this, fn, ms, ...resto);
      w.cuentasAviso += 1;
      const id = poner.call(this, (...a) => { if (w.cuentaActiva === id) w.cuentaActiva = 0; return fn(...a); }, ms, ...resto);
      w.cuentaActiva = id;
      return id;
    };
    w.clearTimeout = function (id) { if (id && id === w.cuentaActiva) w.cuentaActiva = 0; return quitar.call(this, id); };
  });
}
async function hastaQueCuente(page, loc) {
  await page.evaluate(() => { const w = /** @type {any} */ (window); w.antesAviso = w.cuentasAviso; });
  for (let i = 0; i < 800; i += 1) {
    if (await loc.isVisible()) {
      // El puntero encima detiene la cuenta (por diseño; se prueba aparte): se aparta del aviso.
      if (await loc.evaluate((n) => n.matches(':hover'))) { const r = /** @type {any} */ (await loc.boundingBox()); await page.mouse.move(5, r.y > 80 ? r.y - 40 : r.y + r.height + 40); }
      const lista = () => page.evaluate(() => { const w = /** @type {any} */ (window); return w.cuentasAviso > w.antesAviso && Boolean(w.cuentaActiva); });
      // Se confirma dos veces, con una espera real (el reloj de la página no avanza): un paso tardío del puntero no cuela.
      if (await lista()) { await page.waitForTimeout(150); if ((await lista()) && !(await loc.evaluate((n) => n.matches(':hover')))) return; }
    }
    await page.clock.runFor(50);
  }
  const d = await page.evaluate(() => { const c = document.getElementById('resultado-accion'); const w = /** @type {any} */ (window); return { cuentas: w.cuentasAviso, activa: w.cuentaActiva, oculto: c?.hidden, temporal: c?.dataset.temporal, foco: document.activeElement?.id || document.activeElement?.tagName, dentro: c?.contains(document.activeElement), hover: c?.matches(':hover'), visibilidad: document.visibilityState, dialogo: document.getElementById('dialogo-accion')?.open }; });
  throw new Error(`El aviso no apareció o su cuenta no empezó: ${JSON.stringify(d)}`);
}
/* Llega a un control con el TECLADO de verdad: Mayús+Tab y Tab (no basta un focus() del script, que no es
   interacción de la persona). */
async function alTeclado(page, loc) {
  await loc.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(loc).toBeFocused();
}
/* Abre o pliega un <details> y espera a que la página procese su «toggle» (asíncrono): así el reloj no avanza antes de
   que la cuenta se detenga o se reanude, y lo medido no depende de cuándo llega el evento. */
async function alternarDetalle(page, pulsar, resumen) {
  const antes = await page.evaluate(() => { const w = /** @type {any} */ (window); if (w.togglesAviso === undefined) { w.togglesAviso = 0; document.addEventListener('toggle', () => { w.togglesAviso += 1; }, true); } return w.togglesAviso; });
  await pulsar(resumen);
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).togglesAviso)).toBeGreaterThan(antes);
}
const sinRed = (l) => l.filter((x) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|Failed to load resource|stylesheet because its hash/.test(x));

for (const [ancho, alto] of [[320, 568], [360, 640], [390, 844]]) {
  test(`celular ${ancho}×${alto}: barra cerrada y acciones abiertas sin controles duplicados; Volver, Escape y cancelar conservan la selección`, async ({ page, browserName }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    const problemas = await panel(page);
    const w = contarEscrituras(page);
    await talla(page, '41').click();
    // Barra cerrada: resumen, «Quitar selección», «Ver selección» y «Cambiar estado»; las acciones, plegadas.
    for (const b of ['Quitar selección', 'Ver selección', 'Cambiar estado']) await expect(accion(page, b)).toBeVisible();
    await expect(accion(page, 'Marcar agotada')).toBeHidden();
    await expect(page.locator('#barra-acciones-volver')).toBeHidden();
    let d = await revisarDisposicion(page);
    expect([d.desborde, d.pequenos]).toEqual([0, []]);
    if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, `barra-cerrada-${ancho}x${alto}.png`) });
    // Abiertas: solo la cabecera mínima y las seis acciones, en dos columnas y en orden.
    await accion(page, 'Cambiar estado').click();
    await expect(page.locator('#barra-acciones-volver')).toBeVisible();
    await expect(page.locator('#acciones-resumen')).toHaveText('1 talla seleccionada');
    for (const b of ['Quitar selección', 'Ver selección', 'Cambiar estado']) await expect(accion(page, b)).toBeHidden();
    await expect(page.locator('#seleccion-resumen')).toBeHidden();
    const nombres = ['Confirmó el proveedor', 'Nueva publicación', 'Marcar agotada', 'Dejar por revisar', 'Activar tallas', 'Desactivar tallas'];
    const cajas = [];
    for (const n of nombres) {
      await expect(accion(page, n)).toBeInViewport({ ratio: 1 });
      cajas.push(await accion(page, n).boundingBox());
    }
    for (let i = 0; i < 6; i += 2) {
      expect(Math.round(cajas[i].y), `fila ${i / 2 + 1}`).toBe(Math.round(cajas[i + 1].y));
      expect(cajas[i].x).toBeLessThan(cajas[i + 1].x);
      if (i) expect(cajas[i].y).toBeGreaterThan(cajas[i - 2].y);
    }
    expect(Math.round(cajas[0].x)).toBe(Math.round(cajas[2].x));
    d = await revisarDisposicion(page);
    expect([d.desborde, d.pequenos]).toEqual([0, []]);
    // La barra abierta no ocupa más que la cerrada con las acciones debajo (antes: resumen + 2 filas + 3 filas).
    const alturaAbierta = (await barra(page).boundingBox()).height;
    expect(alturaAbierta, 'barra abierta compacta').toBeLessThan(alto * 0.5);
    if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, `barra-abierta-${ancho}x${alto}.png`) });
    // Volver: la barra cerrada vuelve, con la selección y el foco en un control visible.
    await page.locator('#boton-volver-acciones').click();
    await expect(accion(page, 'Cambiar estado')).toBeVisible();
    await expect(accion(page, 'Cambiar estado')).toBeFocused();
    await expect(talla(page, '41')).toHaveAttribute('aria-pressed', 'true');
    // Escape también cierra (sin diálogo encima).
    await accion(page, 'Cambiar estado').click();
    await page.keyboard.press('Escape');
    await expect(accion(page, 'Cambiar estado')).toBeFocused();
    await expect(talla(page, '41')).toHaveAttribute('aria-pressed', 'true');
    // Elegir una acción y cancelar su confirmación: nada se escribe y la selección se conserva.
    await accion(page, 'Cambiar estado').click();
    await accion(page, 'Marcar agotada').click();
    await expect(dialogo(page)).toBeVisible();
    await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo(page)).toBeHidden();
    await expect(talla(page, '41')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(':focus')).toBeVisible();
    // «Ver selección» sigue en la barra cerrada.
    await accion(page, 'Ver selección').click();
    await expect(page.locator('#seleccion-detalle')).toBeVisible();
    expect(w.n).toBe(0);
    expect(sinRed(propios(problemas))).toEqual([]);
  });
}

test('escritorio: las seis acciones a la vista, sin «Volver» ni «Cambiar estado» redundantes', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const problemas = await panel(page);
  await talla(page, '41').click();
  await expect(accion(page, 'Cambiar estado')).toBeHidden();
  await expect(page.locator('#barra-acciones-volver')).toBeHidden();
  for (const n of ['Confirmó el proveedor', 'Nueva publicación', 'Marcar agotada', 'Dejar por revisar', 'Activar tallas', 'Desactivar tallas']) await expect(accion(page, n)).toBeVisible();
  const d = await revisarDisposicion(page);
  expect(d.desborde).toBe(0);
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'barra-escritorio-1280x800.png') });
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('aviso informativo: visible al terminar, sigue a los 4,9 s y se retira al cumplir los 5 s; cerrarlo no escribe ni cambia tallas', async ({ page, browserName }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 390, height: 844 });
  const problemas = await panel(page);
  const w = contarEscrituras(page);
  await anotarCuentas(page);
  await page.mouse.move(5, 5); // el puntero encima del aviso detiene la cuenta (se comprueba aparte)
  await activar(page, '41', { movil: true, reloj: true }); // ya estaba activada: «sin cambios», informativo
  await hastaQueCuente(page, resultado(page));
  await expect(dialogo(page)).toBeHidden();
  await expect(resultado(page)).toContainText('ya estaba activada');
  // No roba el foco al aparecer.
  expect(await resultado(page).evaluate((n) => n.contains(document.activeElement))).toBe(false);
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'aviso-informativo-390x844.png') });
  await page.clock.runFor(4800); // la cuenta lleva ≤ 4,85 s: antes de cumplir los 5 s
  await expect(resultado(page)).toBeVisible();
  await page.clock.runFor(300); // ≥ 5,1 s
  await expect(resultado(page)).toBeHidden();
  // Otra vez, cerrado a mano: ninguna escritura más y las tallas sin cambios.
  await page.clock.resume();
  const antes = await tallasDeUno();
  await activar(page, '41', { movil: true });
  await expect(resultado(page)).toBeVisible();
  const escriturasAntes = w.n;
  await resultado(page).getByRole('button', { name: 'Cerrar aviso' }).click();
  await expect(resultado(page)).toBeHidden();
  expect(w.n).toBe(escriturasAntes);
  expect(await tallasDeUno()).toEqual(antes);
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true); // el foco no se pierde
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('un aviso nuevo sobrevive al temporizador del anterior; la cuenta se detiene con detalle, puntero, foco y pestaña oculta', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1280, height: 800 });
  const problemas = await panel(page);
  const anunciar = (titulo, extra = {}) => page.evaluate(([t, e]) => /** @type {any} */ (window).GamaTallaPanel.anunciar({ titulo: t, ...e }), [titulo, extra]);
  await pausar(page);
  // 1. A a los 3 s es sustituido por B: B dura sus 5 s completos (el temporizador de A no lo cierra).
  await anunciar('Aviso A');
  await page.clock.runFor(3000);
  await anunciar('Aviso B');
  await page.clock.runFor(2500); // aquí habría vencido A
  await expect(resultado(page)).toContainText('Aviso B');
  await page.clock.runFor(2400); // B lleva 4,9 s
  await expect(resultado(page)).toContainText('Aviso B');
  await page.clock.runFor(200);
  await expect(resultado(page)).toBeHidden();
  // 2. Detalle abierto: no se cierra; al plegarlo vuelve a contar.
  await anunciar('Con detalle', { lineas: ['Talla 41: ya estaba activada'] });
  await resultado(page).getByText('Ver detalle por talla (1)').click();
  await page.clock.runFor(10000);
  await expect(resultado(page)).toBeVisible();
  await resultado(page).getByText('Ver detalle por talla (1)').click();
  // El clic deja el foco en el resumen (residual): no detiene la cuenta. El puntero sí, mientras está encima.
  expect(await resultado(page).evaluate((n) => n.contains(document.activeElement))).toBe(true);
  await page.mouse.move(5, 5);
  await page.clock.runFor(1000);
  await expect(resultado(page)).toBeVisible();
  await page.clock.runFor(4200);
  await expect(resultado(page)).toBeHidden();
  // 3. Puntero encima.
  await anunciar('Con puntero');
  await resultado(page).hover();
  await page.clock.runFor(8000);
  await expect(resultado(page)).toBeVisible();
  await page.mouse.move(5, 5);
  await page.clock.runFor(4900);
  await expect(resultado(page)).toBeVisible();
  await page.clock.runFor(300);
  await expect(resultado(page)).toBeHidden();
  // 4. Foco dentro con el teclado (navegación real: se llega con Tab).
  await anunciar('Con foco');
  await alTeclado(page, resultado(page).getByRole('button', { name: 'Cerrar aviso' }));
  await page.clock.runFor(8000);
  await expect(resultado(page)).toBeVisible();
  await page.locator('#boton-actualizar').focus();
  await page.clock.runFor(4900);
  await expect(resultado(page)).toBeVisible();
  await page.clock.runFor(300);
  await expect(resultado(page)).toBeHidden();
  // 5. Pestaña oculta.
  await anunciar('Pestaña oculta');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.runFor(8000);
  await expect(resultado(page)).toBeVisible();
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.runFor(4900);
  await expect(resultado(page)).toBeVisible();
  await page.clock.runFor(300);
  await expect(resultado(page)).toBeHidden();
  // 6. Los avisos que piden revisión no se cierran solos.
  await anunciar('Algo no se aplicó', { tipo: 'aviso' });
  await page.clock.runFor(20000);
  await expect(resultado(page)).toBeVisible();
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('error y resultado no confirmado se quedan; un aviso nuevo sustituye al anterior sin que su temporizador lo cierre', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 390, height: 844 });
  const problemas = await panel(page);
  // No confirmado: la escritura llega pero la respuesta se pierde.
  await page.route('**/rest/v1/tallas?*', async (r) => { if (r.request().method() === 'PATCH') { await r.fetch(); await r.abort('failed'); } else await r.continue(); }, { times: 1 });
  await talla(page, '42').click();
  await accion(page, 'Cambiar estado').click();
  await accion(page, 'Activar tallas').click();
  await dialogo(page).getByRole('button', { name: 'Activar tallas', exact: true }).click();
  await expect(resultado(page)).toBeVisible({ timeout: 30000 });
  await expect(resultado(page)).toHaveClass(/es-aviso/);
  await pausar(page);
  await page.clock.runFor(20000);
  await expect(resultado(page)).toBeVisible();
  await page.clock.resume();
  expect(sinRed(propios(problemas)).filter((x) => !/Error/.test(x))).toEqual([]);
});

test('aviso de un modelo (publicar desde su tarjeta): se retira solo; cerrarlo a mano no escribe nada', async ({ page, browserName }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 390, height: 844 });
  const problemas = await panel(page);
  const dos = tarjeta(page, 'AVISO DOS P24');
  await anotarCuentas(page);
  await page.mouse.move(5, 5);
  await pausar(page);
  await dos.getByRole('button', { name: /^Publicar / }).click();
  const aviso = dos.locator('.producto-aviso');
  await hastaQueCuente(page, aviso);
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'aviso-modelo-390x844.png') });
  await page.clock.runFor(4800); // la cuenta lleva ≤ 4,85 s: antes de cumplir los 5 s
  await expect(aviso).toBeVisible();
  await page.clock.runFor(300); // ≥ 5,1 s
  await expect(aviso).toBeHidden();
  // Ocultar y cerrar a mano: sin más escrituras.
  await page.clock.resume();
  let escrituras = 0;
  page.on('request', (r) => { if (r.method() === 'POST' && /fn_admin_estado_producto/.test(r.url())) escrituras += 1; });
  await dos.getByRole('button', { name: /^Ocultar / }).click();
  await expect(dos.locator('.producto-aviso')).toBeVisible({ timeout: 30000 });
  await dos.locator('.producto-aviso').getByRole('button', { name: 'Cerrar aviso' }).click();
  await expect(dos.locator('.producto-aviso')).toBeHidden();
  expect(escrituras).toBe(1);
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('con selección, el aviso queda encima de la barra sin solaparla (320, 360, 390 y escritorio)', async ({ page, browserName }) => {
  const problemas = await panel(page);
  for (const [ancho, alto] of [[320, 568], [360, 640], [390, 844], [1280, 800]]) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.evaluate(() => /** @type {any} */ (window).GamaTallaPanel.anunciar({ titulo: 'La talla 41 ya estaba activada', texto: 'AVISO UNO P24 · NEGRO', lineas: ['Talla 41: ya estaba activada'], tipo: 'aviso' }));
    if (!(await talla(page, '40').getAttribute('aria-pressed') === 'true')) await talla(page, '40').click();
    const r = await page.evaluate(() => {
      const a = document.querySelector('#resultado-accion').getBoundingClientRect();
      const b = document.querySelector('#barra-acciones').getBoundingClientRect();
      return { avisoAbajo: Math.round(a.bottom), barraArriba: Math.round(b.top), ancho: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(r.avisoAbajo, `${ancho}px: el aviso no tapa la barra`).toBeLessThanOrEqual(r.barraArriba);
    expect(r.ancho).toBe(0);
    if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, `aviso-con-barra-${ancho}x${alto}.png`) });
  }
  expect(sinRed(propios(problemas))).toEqual([]);
});

/* ------------------------------------------------------------------------------------------------------------------
   Aviso que se quedaba para siempre tras consultar «Ver detalle por talla» (recorrido reportado: acción → abrir el
   detalle → plegarlo → seguir con otra talla). Causas demostradas: (1) el clic o toque deja el foco en el resumen y
   contaba como lectura; (2) `:hover` sin movimiento: el aviso aparece o se desplaza (al abrirse la barra de selección)
   bajo un puntero quieto o bajo el último toque, y queda pegado; (3) cuando ese `:hover` desaparecía por un cambio de
   diseño no llegaba ningún evento y la cuenta no se reanudaba. Ahora solo detiene la cuenta la interacción real:
   teclado dentro, ratón que se movió hasta el aviso, detalle abierto o pestaña oculta.
   Emulación de Playwright (ratón, teclado y pantalla táctil con hasTouch): no son pruebas en dispositivos físicos. */
for (const modo of ['ratón', 'teclado', 'táctil']) {
  test.describe(`aviso tras consultar el detalle (${modo})`, () => {
    if (modo === 'táctil') test.use({ hasTouch: true });
    test(`abrir «Ver detalle por talla», plegarlo y seguir con otra talla: vuelve a contar 5 s (${modo})`, async ({ page }) => {
      await page.clock.install();
      await page.setViewportSize({ width: 390, height: 844 });
      const problemas = await panel(page);
      const w = contarEscrituras(page);
      await anotarCuentas(page);
      const pulsar = async (loc) => {
        if (modo === 'táctil') await loc.tap();
        else if (modo === 'teclado') { await alTeclado(page, loc); await page.keyboard.press('Enter'); }
        else await loc.click();
      };
      await pulsar(talla(page, '41'));
      await pulsar(accion(page, 'Cambiar estado'));
      await pulsar(accion(page, 'Activar tallas'));
      await expect(dialogo(page)).toBeVisible();
      await pausar(page);
      await pulsar(dialogo(page).getByRole('button', { name: 'Activar tallas', exact: true }));
      await hastaQueCuente(page, resultado(page)); // la acción terminó (también la recarga) y la cuenta está armada
      await expect(resultado(page)).toContainText('ya estaba activada');
      const escrituras = w.n;
      const resumen = resultado(page).locator('summary');
      const abierto = resultado(page).locator('details[open]');
      // 1. Con el detalle abierto se queda para poder leerlo.
      await alternarDetalle(page, pulsar, resumen);
      await expect(abierto).toHaveCount(1);
      await page.clock.runFor(10000);
      await expect(resultado(page)).toBeVisible();
      // 2. Se pliega: el foco queda en el resumen.
      await alternarDetalle(page, pulsar, resumen);
      await expect(abierto).toHaveCount(0);
      expect(await resultado(page).evaluate((n) => n.contains(document.activeElement))).toBe(true);
      const seguir = async () => {
        if (await accion(page, 'Volver').isVisible()) await pulsar(accion(page, 'Volver'));
        await pulsar(talla(page, '40'));
        await expect(talla(page, '40')).toHaveAttribute('aria-pressed', 'true');
      };
      if (modo === 'táctil') {
        // Tocar no es leer: ni el foco residual ni el :hover que deja el toque detienen la cuenta (empieza al plegarlo).
        await page.clock.runFor(1000);
        await seguir();
        await page.clock.runFor(3800); // 4,8 s desde que se plegó
      } else {
        // Lectura real: el ratón sigue encima (se movió hasta el resumen) o el teclado está dentro. La cuenta espera
        // y empieza al seguir trabajando fuera del aviso.
        await page.clock.runFor(8000);
        await expect(resultado(page)).toBeVisible();
        await seguir();
        await page.clock.runFor(4800);
      }
      await expect(resultado(page)).toBeVisible();
      await page.clock.runFor(300);
      await expect(resultado(page)).toBeHidden();
      // Retirarlo no toca la selección ni escribe nada.
      await expect(talla(page, '40')).toHaveAttribute('aria-pressed', 'true');
      expect(w.n).toBe(escrituras);
      expect(sinRed(propios(problemas))).toEqual([]);
    });
  });
}

test('foco residual del resumen y aviso que aparece bajo un puntero quieto: no lo retienen; mover el ratón encima sí', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1280, height: 800 });
  const problemas = await panel(page);
  const anunciar = (titulo, extra = {}) => page.evaluate(([t, e]) => /** @type {any} */ (window).GamaTallaPanel.anunciar({ titulo: t, ...e }), [titulo, extra]);
  const sobre = () => resultado(page).evaluate((n) => n.matches(':hover'));
  await pausar(page);
  // a) Clic en el resumen (abrir y plegar) y el puntero se va SIN pulsar nada más: el foco sigue en el resumen.
  await anunciar('Foco residual', { lineas: ['Talla 41: ya estaba activada'] });
  const resumen = resultado(page).locator('summary');
  await alternarDetalle(page, (l) => l.click(), resumen);
  await alternarDetalle(page, (l) => l.click(), resumen);
  await expect(resultado(page).locator('details[open]')).toHaveCount(0);
  await page.mouse.move(5, 5);
  expect(await resultado(page).evaluate((n) => n.contains(document.activeElement))).toBe(true);
  await page.clock.runFor(4800);
  await expect(resultado(page)).toBeVisible();
  await page.clock.runFor(300);
  await expect(resultado(page)).toBeHidden();
  // b) Un aviso nuevo aparece bajo el puntero quieto (quien trabaja con el teclado lo deja ahí): no es lectura.
  await anunciar('Para medir');
  const caja = /** @type {any} */ (await resultado(page).boundingBox());
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await anunciar('Bajo el puntero quieto');
  await page.clock.runFor(100);
  test.info().annotations.push({ type: 'hover sin movimiento', description: String(await sobre()) });
  await page.clock.runFor(4700);
  await expect(resultado(page)).toContainText('Bajo el puntero quieto');
  await page.clock.runFor(300);
  await expect(resultado(page)).toBeHidden();
  // c) Mover el ratón sobre el aviso sí es lectura: espera; al salir, 5 s.
  await anunciar('Con movimiento');
  const c2 = /** @type {any} */ (await resultado(page).boundingBox());
  await page.mouse.move(c2.x + 20, c2.y + 10);
  await page.mouse.move(c2.x + 40, c2.y + 12);
  await page.clock.runFor(8000);
  await expect(resultado(page)).toBeVisible();
  await page.mouse.move(5, 5);
  await page.clock.runFor(4800);
  await expect(resultado(page)).toBeVisible();
  await page.clock.runFor(300);
  await expect(resultado(page)).toBeHidden();
  expect(sinRed(propios(problemas))).toEqual([]);
});

test.describe('táctil: «hover» pegado', () => {
  test.use({ hasTouch: true });
  test('tocar el resumen (abrir y plegar) sin seguir: ni el :hover pegado ni el foco lo retienen', async ({ page }) => {
    await page.clock.install();
    await page.setViewportSize({ width: 390, height: 844 });
    const problemas = await panel(page);
    await pausar(page);
    await page.evaluate(() => /** @type {any} */ (window).GamaTallaPanel.anunciar({ titulo: 'Toque', lineas: ['Talla 41: ya estaba activada'] }));
    const resumen = resultado(page).locator('summary');
    await alternarDetalle(page, (l) => l.tap(), resumen);
    await expect(resultado(page).locator('details[open]')).toHaveCount(1);
    await page.clock.runFor(10000);
    await expect(resultado(page)).toBeVisible();
    await alternarDetalle(page, (l) => l.tap(), resumen);
    await expect(resultado(page).locator('details[open]')).toHaveCount(0);
    test.info().annotations.push({ type: 'hover tras el toque', description: String(await resultado(page).evaluate((n) => n.matches(':hover'))) });
    expect(await resultado(page).evaluate((n) => n.contains(document.activeElement))).toBe(true);
    await page.clock.runFor(4800);
    await expect(resultado(page)).toBeVisible();
    await page.clock.runFor(300);
    await expect(resultado(page)).toBeHidden();
    expect(sinRed(propios(problemas))).toEqual([]);
  });
});

test('teclado dentro del aviso: protege la lectura mientras está dentro; al salir con Tab, 5 s', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 1280, height: 800 });
  const problemas = await panel(page);
  await page.mouse.move(5, 5);
  await pausar(page);
  await page.evaluate(() => /** @type {any} */ (window).GamaTallaPanel.anunciar({ titulo: 'Teclado', lineas: ['Talla 41: ya estaba activada'] }));
  const resumen = resultado(page).locator('summary');
  await alTeclado(page, resumen);
  await alternarDetalle(page, () => page.keyboard.press('Enter'), resumen);
  await expect(resultado(page).locator('details[open]')).toHaveCount(1);
  await alternarDetalle(page, () => page.keyboard.press('Enter'), resumen);
  await expect(resultado(page).locator('details[open]')).toHaveCount(0);
  await page.clock.runFor(10000);
  await expect(resultado(page)).toBeVisible();
  // Sale del aviso con el teclado hacia la página (el resumen es lo último enfocable: Tab iría a la barra del navegador).
  await page.keyboard.press('Shift+Tab'); // «Cerrar aviso»: sigue dentro
  await page.clock.runFor(3000);
  await expect(resultado(page)).toBeVisible();
  await page.keyboard.press('Shift+Tab'); // fuera
  expect(await page.evaluate(() => document.hasFocus())).toBe(true);
  expect(await resultado(page).evaluate((n) => n.contains(document.activeElement))).toBe(false);
  await page.clock.runFor(4800);
  await expect(resultado(page)).toBeVisible();
  await page.clock.runFor(300);
  await expect(resultado(page)).toBeHidden();
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('«Cerrar aviso» lo quita al instante: la recarga tardía del catálogo ni «Actualizar» lo hacen reaparecer; sin escrituras', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const problemas = await panel(page);
  const w = contarEscrituras(page);
  let retener = false;
  let soltar = () => {};
  const retenida = new Promise((r) => { soltar = r; });
  let retenidas = 0;
  await page.route('**/rest/v1/productos?*', async (r) => {
    if (retener && r.request().method() === 'GET') { retenidas += 1; await retenida; }
    await r.continue();
  });
  const releido = () => page.waitForResponse((r) => /\/rest\/v1\/productos\?/.test(r.url()) && r.request().method() === 'GET');
  // 1. Aviso de resultado: se cierra mientras la recarga posterior a la acción sigue en curso.
  await talla(page, '41').click();
  await accion(page, 'Activar tallas').click();
  await expect(dialogo(page)).toBeVisible();
  retener = true;
  await dialogo(page).getByRole('button', { name: 'Activar tallas', exact: true }).click();
  await expect(resultado(page)).toContainText('ya estaba activada', { timeout: 30000 });
  await expect.poll(() => retenidas).toBeGreaterThan(0);
  const escrituras = w.n;
  await resultado(page).getByRole('button', { name: 'Cerrar aviso' }).click();
  await expect(resultado(page)).toBeHidden();
  const recarga = releido();
  retener = false;
  soltar();
  await recarga;
  await expect(page.locator('#lista-productos > li')).toHaveCount(2);
  const otra = releido();
  await page.locator('#boton-actualizar').click();
  await otra;
  await expect(page.locator('#lista-productos > li')).toHaveCount(2);
  await expect(resultado(page)).toBeHidden();
  expect(w.n).toBe(escrituras);
  // 2. Aviso de un modelo: cerrado a mano, «Actualizar» no lo devuelve.
  const dos = tarjeta(page, 'AVISO DOS P24');
  await dos.getByRole('button', { name: /^Publicar / }).click();
  await expect(dos.locator('.producto-aviso')).toBeVisible({ timeout: 30000 });
  await dos.locator('.producto-aviso').getByRole('button', { name: 'Cerrar aviso' }).click();
  await expect(dos.locator('.producto-aviso')).toBeHidden();
  const tercera = releido();
  await page.locator('#boton-actualizar').click();
  await tercera;
  await expect(tarjeta(page, 'AVISO DOS P24')).toBeVisible();
  await expect(tarjeta(page, 'AVISO DOS P24').locator('.producto-aviso')).toBeHidden();
  await expect(resultado(page)).toBeHidden();
  expect(sinRed(propios(problemas))).toEqual([]);
});
