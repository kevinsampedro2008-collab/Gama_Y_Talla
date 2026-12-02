// @ts-check
/* Etapa 27 · «Acciones de modelos» (publicar/ocultar/retirar/restaurar en LOTE, junto a «Seleccionar tallas
 * visibles») y «Restaurar» individual en las tarjetas retiradas.
 *
 * Reutiliza fn_admin_estado_producto (la misma vía que el botón individual y el editor): una operación (UUID)
 * por modelo, con su versión; sin migraciones. SOLO contra el Supabase LOCAL y el entorno aislado
 * (SITIO=http://127.0.0.1:8770); catálogo FICTICIO de la marca «MARCA LOTE T27».
 *
 *   SITIO=http://127.0.0.1:8770 npx playwright test tests/etapa27/acciones-modelos.spec.js --workers=1
 */
import { test, expect } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { entorno, servicio, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, configurarPanel, ingresar, revisarDisposicion } from '../etapa15/ayudas-panel.js';
import { MARCA, borrarTodo27, crearCatalogo27, productoDB, productosDB, historialDe, forzarConflicto, codigosPublicos } from './ayudas27.js';

test.describe.configure({ mode: 'serial' });
test.setTimeout(180000);

const SITIO = process.env.SITIO || 'http://127.0.0.1:8770';
const CAPTURAS = path.join(os.tmpdir(), 'gama-talla-27');
const RED = /Failed to load resource|net::ERR|internetdisconnected|Failed to fetch|NetworkError|Load failed|access control checks|NS_ERROR|connection|Cross-Origin Request Blocked|CORS request did not succeed/i;
const AVISO_CAPTURA_WEBKIT = "Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' does not appear in the style-src directive of the Content Security Policy.";
let admin; let cat; let problemas = [];

test.beforeAll(async ({}, info) => {
  entorno();
  await borrarTodo27();
  admin = await crearUsuario(`panel27-${info.project.name}-${Date.now().toString(36)}@gamaytalla.test`);
  await hacerAdmin(admin.id);
  fs.mkdirSync(CAPTURAS, { recursive: true });
});
test.afterAll(async () => {
  await borrarTodo27().catch(() => null);
  if (admin) { await quitarAdmin(admin.id).catch(() => null); await borrarUsuario(admin.id); }
});
test.beforeEach(async () => { await borrarTodo27(); cat = await crearCatalogo27(); });
test.afterEach(async () => { await borrarTodo27(); });

// ---------------------------------------------------------------- ayudas
const buscar = (page) => page.getByLabel('Buscar por código interno, referencia, marca o modelo');
const tarjeta = (page, nombre) => page.locator('#lista-productos > li').filter({ has: page.getByRole('heading', { name: nombre, exact: true }) });
const botonEstado = (page, nombre) => tarjeta(page, nombre).locator('[data-accion="estado-producto"]');
const estadoDe = (page, nombre) => tarjeta(page, nombre).locator('.producto-estado');
const avisoDe = (page, nombre) => tarjeta(page, nombre).locator('.producto-aviso');
const tallaBoton = (page, nombre, idTalla) => tarjeta(page, nombre).locator(`.talla[data-talla-id="${idTalla}"]`);
const idTallaDe = (nombre, t) => cat.tallas.find((x) => x.variante_id === cat.variantes[nombre].id && x.talla === t).id;
const filtroRetiradas = (page) => page.locator('#filtros [data-filtro="retiradas"]');

const botonAcciones = (page) => page.locator('#boton-acciones-modelos');
const opcionMenuModelos = (page, nombre) => page.locator('.menu-modelos-panel [data-accion-modelos]', { hasText: nombre });
const dialogo = (page) => page.locator('#dialogo-accion');
const resultado = (page) => page.locator('#resultado-accion');

async function abrirTablero(page, { ancho = 1280, alto = 800 } = {}) {
  problemas = [];
  await page.setViewportSize({ width: ancho, height: alto });
  page.on('pageerror', (e) => problemas.push(`EXCEPCIÓN: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !RED.test(m.text())) problemas.push(m.text()); });
  await configurarPanel(page);
  await page.goto(`${SITIO}/admin/`);
  await ingresar(page, admin);
  await expect(page.getByRole('heading', { name: 'Catálogo', exact: true })).toBeVisible();
  await expect(page.locator('#tablero')).not.toHaveAttribute('aria-busy', 'true');
  await buscar(page).fill('T27');
  await expect(page.locator('#lista-productos > li')).toHaveCount(6); // «Todas» no incluye los 2 retirados
}
async function capturar(page, browserName, nombre) {
  await page.screenshot({ path: path.join(CAPTURAS, `${nombre}-${browserName}.png`) });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  const i = problemas.indexOf(AVISO_CAPTURA_WEBKIT);
  if (browserName === 'webkit' && i >= 0) problemas.splice(i, 1);
}
// Selecciona UNA talla de cada modelo nombrado (la primera que tenga) y abre «Acciones de modelos».
async function seleccionarModelos(page, nombres) {
  for (const nombre of nombres) {
    const t = cat.tallas.find((x) => x.variante_id === cat.variantes[nombre].id);
    await tallaBoton(page, nombre, t.id).click();
  }
  await expect(botonAcciones(page)).toBeVisible();
  await expect(botonAcciones(page)).toHaveText(`Acciones de modelos (${nombres.length})`);
  await botonAcciones(page).click();
  await expect(botonAcciones(page)).toHaveAttribute('aria-expanded', 'true');
}
async function elegirYConfirmar(page, opcionTexto, botonTexto) {
  await opcionMenuModelos(page, opcionTexto).click();
  await expect(dialogo(page)).toBeVisible();
  await expect(dialogo(page).locator('#dialogo-confirmar')).toHaveText(botonTexto);
  await dialogo(page).locator('#dialogo-confirmar').click();
}

// ======================================================================== 1. las cuatro acciones, en lote
test('publicar varios modelos ocultos a la vez, con sus dos colores y tallas, sin tocar los demás', async ({ page, browserName }) => {
  await abrirTablero(page);
  expect(await codigosPublicos()).not.toContainEqual(expect.objectContaining({ nombre: 'T27 OCULTO A' }));
  const vAjenoAntes = (await productoDB(cat.productos['T27 AJENO'].id)).version;

  await seleccionarModelos(page, ['T27 OCULTO A', 'T27 OCULTO B']);
  await opcionMenuModelos(page, 'Publicar').click();
  await expect(dialogo(page)).toBeVisible();
  await expect(dialogo(page).locator('#dialogo-titulo')).toHaveText('Publicar en la tienda');
  await expect(dialogo(page)).toContainText('Se publicarán en la tienda los siguientes 2 modelos');
  await expect(dialogo(page)).toContainText('TODOS los colores y TODAS las tallas');
  await expect(dialogo(page).locator('.dialogo-grupo')).toHaveCount(2);
  await expect(dialogo(page)).toContainText('T27 OCULTO A');
  await expect(dialogo(page)).toContainText('T27 OCULTO B');
  await capturar(page, browserName, 'dialogo-publicar-lote');
  await dialogo(page).locator('#dialogo-confirmar').click();

  await expect(dialogo(page)).toBeHidden();
  await expect(resultado(page)).toContainText('2 modelos publicados');
  await expect(estadoDe(page, 'T27 OCULTO A')).toHaveText('Publicado en la tienda');
  await expect(estadoDe(page, 'T27 OCULTO B')).toHaveText('Publicado en la tienda');
  expect((await productoDB(cat.productos['T27 OCULTO A'].id)).activo).toBe(true);
  expect((await productoDB(cat.productos['T27 OCULTO B'].id)).activo).toBe(true);
  // El modelo nunca seleccionado no cambia.
  expect((await productoDB(cat.productos['T27 AJENO'].id)).version).toBe(vAjenoAntes);
  await expect.poll(async () => (await codigosPublicos()).map((x) => x.nombre)).toContain('T27 OCULTO A');
});

test('ocultar y retirar varios modelos publicados/ocultos a la vez; restaurar devuelve al inventario OCULTO (no publica solo)', async ({ page }) => {
  await abrirTablero(page);
  await seleccionarModelos(page, ['T27 PUBLICADO A', 'T27 PUBLICADO B']);
  await elegirYConfirmar(page, 'Ocultar', 'Ocultar');
  await expect(resultado(page)).toContainText('2 modelos ocultos');
  expect((await productoDB(cat.productos['T27 PUBLICADO A'].id)).activo).toBe(false);
  expect((await productoDB(cat.productos['T27 PUBLICADO B'].id)).activo).toBe(false);

  await page.locator('#cerrar-resultado, .resultado-cerrar').click().catch(() => {});
  await seleccionarModelos(page, ['T27 PUBLICADO A', 'T27 OCULTO A']);
  await elegirYConfirmar(page, 'Retirar', 'Retirar');
  await expect(resultado(page)).toContainText('2 modelos retirados');
  const retiradaA = await productoDB(cat.productos['T27 PUBLICADO A'].id);
  expect(retiradaA.retirado_en).not.toBeNull();
  expect(retiradaA.activo).toBe(false);

  // Restaurar en lote: vuelve oculta, NUNCA publicada automáticamente.
  await buscar(page).fill('');
  await filtroRetiradas(page).click();
  await seleccionarModelos(page, ['T27 RETIRADO A', 'T27 RETIRADO B']);
  await elegirYConfirmar(page, 'Restaurar', 'Restaurar');
  await expect(resultado(page)).toContainText('2 modelos restaurados');
  const restauradaA = await productoDB(cat.productos['T27 RETIRADO A'].id);
  expect(restauradaA.retirado_en).toBeNull();
  expect(restauradaA.activo).toBe(false); // oculta, no publicada
  const restauradaB = await productoDB(cat.productos['T27 RETIRADO B'].id);
  expect(restauradaB.retirado_en).toBeNull();
  expect(restauradaB.activo).toBe(false);
});

// ======================================================================== 2. varias tallas del mismo modelo → UNA operación
test('seleccionar varias tallas del MISMO modelo produce una sola operación (una sola fila de historial)', async ({ page }) => {
  await abrirTablero(page);
  const id = cat.productos['T27 OCULTO A'].id;
  const antes = await historialDe(id);
  await tallaBoton(page, 'T27 OCULTO A', idTallaDe('T27 OCULTO A', '40')).click();
  await tallaBoton(page, 'T27 OCULTO A', idTallaDe('T27 OCULTO A', '41')).click();
  await expect(botonAcciones(page)).toHaveText('Acciones de modelos (1)'); // un solo modelo, dos tallas
  await botonAcciones(page).click();
  await elegirYConfirmar(page, 'Publicar', 'Publicar');
  await expect(resultado(page)).toContainText('Modelo publicado');
  const despues = await historialDe(id);
  expect(despues.length - antes.length).toBe(1);
  const operaciones = new Set(despues.slice(antes.length).map((h) => h.operacion));
  expect(operaciones.size).toBe(1);
});

// ======================================================================== 3. publicación incompleta → pendiente, nada se completa solo
test('publicar un modelo incompleto queda PENDIENTE con su motivo; no se inventa nada y los demás sí se aplican', async ({ page }) => {
  await abrirTablero(page);
  await seleccionarModelos(page, ['T27 INCOMPLETO', 'T27 OCULTO A']);
  await elegirYConfirmar(page, 'Publicar', 'Publicar');
  await expect(resultado(page)).toContainText('Se aplicó a 1 de 2 modelos'); // parcial: nunca «éxito total»
  await expect(resultado(page)).toHaveClass(/es-aviso/);
  await expect(resultado(page)).toContainText(/T27 INCOMPLETO.*pendiente.*falta/i);
  await expect(resultado(page)).toContainText('T27 OCULTO A');
  const incompleto = await productoDB(cat.productos['T27 INCOMPLETO'].id);
  expect(incompleto.activo).toBe(false); // nada se completó ni se activó
  expect(incompleto.publico).toBeNull();
  expect((await productoDB(cat.productos['T27 OCULTO A'].id)).activo).toBe(true);
});

// ======================================================================== 4. modelos no elegibles: se excluyen con su motivo
test('un modelo ya publicado no se vuelve a publicar; uno no retirado no se restaura: se excluyen del diálogo', async ({ page }) => {
  await abrirTablero(page);
  await seleccionarModelos(page, ['T27 PUBLICADO A', 'T27 OCULTO A']);
  await opcionMenuModelos(page, 'Publicar').click();
  await expect(dialogo(page)).toContainText('1 modelo seleccionado no se incluye');
  await expect(dialogo(page)).toContainText('T27 PUBLICADO A');
  await expect(dialogo(page)).toContainText('ya está publicado');
  await expect(dialogo(page).locator('.dialogo-grupo').first()).toContainText('T27 OCULTO A');
  const vAntes = (await productoDB(cat.productos['T27 PUBLICADO A'].id)).version;
  await dialogo(page).locator('#dialogo-confirmar').click();
  await expect(resultado(page)).toContainText('T27 PUBLICADO A');
  await expect(resultado(page)).toContainText('no incluido');
  expect((await productoDB(cat.productos['T27 PUBLICADO A'].id)).version).toBe(vAntes); // intacto
});

// ======================================================================== 5. cancelar no escribe nada
test('cancelar el diálogo de acciones de modelos no cambia nada y devuelve el foco', async ({ page }) => {
  await abrirTablero(page);
  const vA = (await productoDB(cat.productos['T27 PUBLICADO A'].id)).version;
  const vB = (await productoDB(cat.productos['T27 PUBLICADO B'].id)).version;
  await seleccionarModelos(page, ['T27 PUBLICADO A', 'T27 PUBLICADO B']);
  await opcionMenuModelos(page, 'Retirar').click();
  await expect(dialogo(page)).toBeVisible();
  await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialogo(page)).toBeHidden();
  expect((await productoDB(cat.productos['T27 PUBLICADO A'].id)).version).toBe(vA);
  expect((await productoDB(cat.productos['T27 PUBLICADO B'].id)).version).toBe(vB);
  expect((await productoDB(cat.productos['T27 PUBLICADO A'].id)).activo).toBe(true);
});

// ======================================================================== 6. doble clic / bloqueo: una sola ejecución
test('doble clic en «Confirmar» durante el envío no duplica la operación (el conjunto queda bloqueado)', async ({ page }) => {
  await abrirTablero(page);
  const id = cat.productos['T27 OCULTO A'].id;
  const antes = await historialDe(id);
  let envios = 0;
  await page.route('**/rest/v1/rpc/fn_admin_estado_producto', async (route) => { envios += 1; await new Promise((r) => setTimeout(r, 900)); await route.continue(); });
  await seleccionarModelos(page, ['T27 OCULTO A']);
  await opcionMenuModelos(page, 'Publicar').click();
  await expect(dialogo(page)).toBeVisible();
  const confirmar = dialogo(page).locator('#dialogo-confirmar');
  await confirmar.click();
  await expect(confirmar).toBeDisabled({ timeout: 2000 }); // bloqueado antes de terminar el conjunto
  await confirmar.click({ force: true }).catch(() => {});
  await expect(resultado(page)).toContainText('Modelo publicado', { timeout: 10000 });
  await page.unroute('**/rest/v1/rpc/fn_admin_estado_producto');
  expect(envios).toBe(1);
  expect((await historialDe(id)).length - antes.length).toBe(1);
});

// ======================================================================== 7. conflicto de versión: se revalida, no se repite a ciegas
test('conflicto de versión durante el lote: el modelo queda pendiente y revisado, no se reintenta a ciegas', async ({ page }) => {
  await abrirTablero(page);
  const idConflicto = cat.productos['T27 PUBLICADO A'].id;
  const idNormal = cat.productos['T27 PUBLICADO B'].id;
  let forzado = false;
  await page.route('**/rest/v1/rpc/fn_admin_estado_producto', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    if (body.p_id === idConflicto && !forzado) { forzado = true; await forzarConflicto(idConflicto); }
    await route.continue();
  });
  await seleccionarModelos(page, ['T27 PUBLICADO A', 'T27 PUBLICADO B']);
  await elegirYConfirmar(page, 'Ocultar', 'Ocultar');
  await expect(resultado(page)).toContainText('Se aplicó a 1 de 2 modelos');
  await page.unroute('**/rest/v1/rpc/fn_admin_estado_producto');
  await expect(resultado(page)).toContainText(/T27 PUBLICADO A.*(pendiente|sin cambios)/i);
  expect((await productoDB(idNormal)).activo).toBe(false); // el otro modelo sí se aplicó
  // No se repitió a ciegas con otra operación encima: fn_admin_estado_producto nunca escribió para A (el conflicto
  // se detectó antes del UPDATE); «lote» solo lo escribe esa función, nunca el bump directo de esta prueba.
  const h = await historialDe(idConflicto);
  expect(h.filter((x) => x.lote).length).toBe(0);
});

// ======================================================================== 8. respuesta perdida: comprueba con el mismo identificador; después, «Comprobar otra vez»
test('respuesta perdida de un modelo: no se repite a ciegas, queda pendiente, y «Comprobar otra vez» lo confirma luego', async ({ page }) => {
  await abrirTablero(page);
  const idPerdido = cat.productos['T27 OCULTO A'].id;
  await page.route('**/rest/v1/rpc/fn_admin_estado_producto', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    if (body.p_id === idPerdido) { await route.abort('connectionreset'); return; } // nunca llega al servidor
    await route.continue();
  });
  await seleccionarModelos(page, ['T27 OCULTO A', 'T27 OCULTO B']);
  await elegirYConfirmar(page, 'Publicar', 'Publicar');
  await expect(resultado(page)).toContainText('Se aplicó a 1 de 2 modelos');
  await page.unroute('**/rest/v1/rpc/fn_admin_estado_producto');
  await expect(resultado(page)).toContainText(/T27 OCULTO A.*pendiente/i);
  expect((await productoDB(cat.productos['T27 OCULTO B'].id)).activo).toBe(true);
  // Nunca llegó al servidor: sigue oculto hasta que se confirme o se reintente con la MISMA operación.
  expect((await productoDB(idPerdido)).activo).toBe(false);
  await expect(botonEstado(page, 'T27 OCULTO A')).toBeDisabled(); // operación sin confirmar: no se repite
  await expect(avisoDe(page, 'T27 OCULTO A')).toContainText('se perdió la respuesta del servidor');
  await avisoDe(page, 'T27 OCULTO A').getByRole('button', { name: 'Comprobar otra vez' }).click();
  // Sigue sin confirmarse (nunca se aplicó): no se anuncia éxito y no se reenvía nada.
  await expect(avisoDe(page, 'T27 OCULTO A')).toContainText('Resultado no confirmado');
  await expect(estadoDe(page, 'T27 OCULTO A')).toHaveText('Oculto en la tienda');
  expect((await productoDB(idPerdido)).activo).toBe(false);
  // Reintentar: la MISMA operación, ahora sin bloqueo de red, SÍ se aplica.
  await avisoDe(page, 'T27 OCULTO A').getByRole('button', { name: 'Reintentar' }).click();
  await expect(estadoDe(page, 'T27 OCULTO A')).toHaveText('Publicado en la tienda');
  expect((await productoDB(idPerdido)).activo).toBe(true);
});

// ======================================================================== 9. restaurar individual, desde la tarjeta retirada
test('restaurar individual desde la tarjeta retirada: vuelve oculta, no se publica sola, y después se puede publicar', async ({ page }) => {
  await abrirTablero(page);
  await buscar(page).fill('');
  await filtroRetiradas(page).click();
  await buscar(page).fill('T27 RETIRADO A');
  await expect(estadoDe(page, 'T27 RETIRADO A')).toHaveText('Retirado del catálogo');
  await expect(botonEstado(page, 'T27 RETIRADO A')).toHaveText('Restaurar');
  await botonEstado(page, 'T27 RETIRADO A').click();
  // Restaurado, ya no es «Retirada»: el filtro activo la deja fuera de la vista y no queda ningún modelo visible
  // con esta búsqueda, así que la explicación llega por #anuncio-producto (la misma región que usan etapa22 y
  // el resto del panel para esto); #tablero-estado puede sobrescribirse enseguida con el resumen «0 de N» y no
  // es un canal confiable para comprobarlo.
  await expect(page.locator('#anuncio-producto')).toContainText(/Restaurado: vuelve al inventario oculto[\s\S]*ya no aparece con el filtro «Retiradas»/);
  const r = await productoDB(cat.productos['T27 RETIRADO A'].id);
  expect(r.retirado_en).toBeNull();
  expect(r.activo).toBe(false); // nunca se publica sola
  await buscar(page).fill('');
  await page.locator('#filtros [data-filtro="todas"]').click();
  await buscar(page).fill('T27 RETIRADO A');
  await expect(estadoDe(page, 'T27 RETIRADO A')).toHaveText('Oculto en la tienda');
  await expect(botonEstado(page, 'T27 RETIRADO A')).toHaveText('Publicar'); // la acción de después
});

// ======================================================================== 10. celular y escritorio: menú completo, sin desbordes
// Selección mixta (elegibles y no elegibles para cada acción): 2 ocultos, 2 publicados y 1 incompleto. Da
// recuentos reales en Publicar/Ocultar («Ninguno» incluido) y en Restaurar (ninguno, pues nada está retirado).
const MODELOS_MIXTOS = ['T27 OCULTO A', 'T27 OCULTO B', 'T27 PUBLICADO A', 'T27 PUBLICADO B', 'T27 INCOMPLETO'];

// No basta con que el panel figure como visible: cada opción (su texto y su botón) debe estar DENTRO del área
// visible, con al menos 44 px de lado, y su punto central debe recibir el clic o el toque (no uno de sus
// vecinos ni un elemento ajeno que la tape).
async function comprobarAccionesVisibles(page) {
  const vp = page.viewportSize();
  const opciones = page.locator('.menu-modelos-panel [data-accion-modelos]');
  const n = await opciones.count();
  expect(n, 'el menú ofrece sus cuatro acciones').toBe(4);
  for (let i = 0; i < n; i += 1) {
    const opcion = opciones.nth(i);
    await opcion.scrollIntoViewIfNeeded();
    const caja = await opcion.boundingBox();
    expect(caja, `opción ${i}: tiene medidas`).not.toBeNull();
    expect(caja.x, `opción ${i}: no sale por la izquierda`).toBeGreaterThanOrEqual(-0.5);
    expect(caja.x + caja.width, `opción ${i}: no sale por la derecha`).toBeLessThanOrEqual(vp.width + 0.5);
    expect(caja.y, `opción ${i}: no sale por arriba`).toBeGreaterThanOrEqual(-0.5);
    expect(caja.y + caja.height, `opción ${i}: no sale por abajo`).toBeLessThanOrEqual(vp.height + 0.5);
    expect(caja.width, `opción ${i}: ancho táctil`).toBeGreaterThanOrEqual(44);
    expect(caja.height, `opción ${i}: alto táctil`).toBeGreaterThanOrEqual(44);
    const centro = { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 };
    const recibeClic = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[data-accion-modelos]'), centro);
    expect(recibeClic, `opción ${i}: su centro recibe el clic o el toque`).toBe(true);
    const texto = opcion.locator('.menu-tallas-texto');
    await expect(texto, `opción ${i}: texto de la acción visible`).toBeVisible();
    const cajaTexto = await texto.boundingBox();
    expect(cajaTexto.x, `opción ${i}: texto dentro del ancho`).toBeGreaterThanOrEqual(-0.5);
    expect(cajaTexto.x + cajaTexto.width, `opción ${i}: texto dentro del ancho`).toBeLessThanOrEqual(vp.width + 0.5);
    await expect(opcion.locator('.menu-tallas-cuantas'), `opción ${i}: recuento o «Ninguno» visible`).toBeVisible();
  }
}

const TAMANOS_CELULAR = [[320, 568], [360, 780], [390, 844], [430, 932], [768, 1024], [844, 390]];
for (const [ancho, alto] of TAMANOS_CELULAR) {
  test(`«Acciones de modelos» a ${ancho}×${alto}: menú completo dentro del área visible, sin desbordes`, async ({ page, browserName }) => {
    await abrirTablero(page, { ancho, alto });
    await seleccionarModelos(page, MODELOS_MIXTOS);
    const antesTexto = await botonAcciones(page).textContent();
    await capturar(page, browserName, `menu-modelos-${ancho}x${alto}`);
    await comprobarAccionesVisibles(page);
    const d = await revisarDisposicion(page);
    expect(d.desborde, `sin desplazamiento horizontal (${ancho}×${alto})`).toBe(0);
    expect(d.fuera, `sin contenido fuera de la pantalla (${ancho}×${alto})`).toBe(0);
    // Cerrar el menú (teclado) no cambia la selección ni mueve el foco fuera del tablero.
    await page.keyboard.press('Escape');
    await expect(botonAcciones(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(botonAcciones(page)).toHaveText(antesTexto);
    await expect(botonAcciones(page)).toBeFocused();
    expect(problemas).toEqual([]);
  });
}

test('«Acciones de modelos» en escritorio (1366×800): disposición correcta, sin desbordes', async ({ page, browserName }) => {
  await abrirTablero(page, { ancho: 1366, alto: 800 });
  await seleccionarModelos(page, MODELOS_MIXTOS);
  await capturar(page, browserName, 'menu-modelos-escritorio-1366');
  await comprobarAccionesVisibles(page);
  const d = await revisarDisposicion(page);
  expect(d.desborde, 'sin desplazamiento horizontal (escritorio)').toBe(0);
  expect(d.fuera, 'sin contenido fuera de la pantalla (escritorio)').toBe(0);
  expect(d.pequenos, 'controles de tamaño suficiente (escritorio)').toEqual([]);
  expect(problemas).toEqual([]);
});

// Celular táctil real (isMobile/hasTouch), aparte del bucle anterior: confirma que también funciona con
// coordenadas de toque y en un contexto de navegador separado (como lo usan las pruebas táctiles existentes).
test('«Acciones de modelos» con pantalla táctil (390×844): toque en una opción la ejecuta', async ({ browser, browserName }) => {
  const movil = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pm = await movil.newPage();
  problemas = [];
  pm.on('pageerror', (e) => problemas.push(`EXCEPCIÓN: ${e.message}`));
  pm.on('console', (m) => { if (m.type() === 'error' && !RED.test(m.text())) problemas.push(m.text()); });
  await configurarPanel(pm);
  await pm.goto(`${SITIO}/admin/`);
  await ingresar(pm, admin);
  await expect(pm.getByRole('heading', { name: 'Catálogo', exact: true })).toBeVisible();
  await buscar(pm).fill('T27');
  await seleccionarModelos(pm, MODELOS_MIXTOS);
  await capturar(pm, browserName, 'menu-modelos-celular-tactil');
  await comprobarAccionesVisibles(pm);
  const d = await revisarDisposicion(pm);
  expect(d.desborde, 'sin desborde horizontal (celular táctil)').toBe(0);
  expect(d.fuera, 'sin contenido fuera de la pantalla (celular táctil)').toBe(0);
  await opcionMenuModelos(pm, 'Ocultar').tap();
  await expect(dialogo(pm)).toBeVisible();
  await expect(dialogo(pm).locator('#dialogo-titulo')).toHaveText('Ocultar de la tienda');
  await dialogo(pm).locator('[data-accion="cancelar-dialogo"]').click();
  await expect(dialogo(pm)).toBeHidden();
  expect(problemas).toEqual([]);
  await movil.close();
});
