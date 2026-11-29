// @ts-check
/* Etapa 24 · Una sola operación por acción en el editor (corrección de concurrencia).
 * La comprobación de días decimales (fn_plazo_capacidades) introdujo una espera ANTES de reservar la operación: dos
 * activaciones podían pasar la comprobación inicial y enviar dos escrituras. Aquí se comprueba, con peticiones
 * RETENIDAS y liberadas a mano (sin depender de tiempos), que cada acción envía una sola solicitud con una sola
 * operación, que los controles se desactivan mientras dura, que un rechazo no escribe nada y deja corregir, y que una
 * respuesta tardía no toca otro formulario ni libera su reserva.
 * Dos clases de doble activación: el doble clic real y dos activaciones en la MISMA tarea (clic + clic, o clic + envío
 * del formulario), que es como se cuela la segunda cuando la espera es de un solo microtarea (días enteros).
 * SOLO contra el entorno aislado (8770) y el Supabase LOCAL; productos FICTICIOS « P24».
 */
import { test, expect } from '@playwright/test';
import { entorno, servicio } from '../etapa15/ayudas-panel.js';
import { crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, limpiar24, propios } from './ayudas24.js';

test.setTimeout(180000);
test.use({ actionTimeout: 15000 });

let admin;
test.beforeAll(async () => { entorno(); admin = await crearUsuario(`etapa24k-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const FOTO = (p, v) => `http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/${p}/${v}/1763350000000-concur24k.webp`;
async function crear(nombre, { activo = false, dias = null, hasta = null } = {}) {
  const [p] = await servicio('POST', '/rest/v1/productos?select=id,version', [{ nombre, marca: 'NIKE', categoria: 'URBANAS', publico: 'unisex', activo, dias_publicacion: dias,
    publicado_hasta: hasta === null ? null : new Date(hasta).toISOString() }], 'return=representation');
  const [v] = await servicio('POST', '/rest/v1/variantes?select=id', [{ producto_id: p.id, color: 'NEGRO', precio: 150000, orden: 0, activa: true }], 'return=representation');
  await servicio('POST', '/rest/v1/fotos', [{ variante_id: v.id, ruta: FOTO(p.id, v.id), orden: 0 }]);
  await servicio('POST', '/rest/v1/tallas', [{ variante_id: v.id, talla: '40', activa: true, estado: 'CONFIRMADA', vigencia_desde: new Date(Date.now() - 60e3).toISOString() }]);
  return p;
}
const leer = async (id) => (await servicio('GET', `/rest/v1/productos?select=activo,version,dias_publicacion,publicado_hasta,ultima_operacion&id=eq.${id}`))[0];
const variantes = async (id) => servicio('GET', `/rest/v1/variantes?select=precio&producto_id=eq.${id}`);

const RPC_GUARDAR = '**/rest/v1/rpc/fn_admin_guardar_producto';
const RPC_ESTADO = '**/rest/v1/rpc/fn_admin_estado_producto';
const RPC_PLAZO = '**/rest/v1/rpc/fn_admin_plazo_producto';
const RPC_CAPACIDADES = '**/rest/v1/rpc/fn_plazo_capacidades';
// Escrituras enviadas (cada solicitud con su operación), aunque estén retenidas.
function registrar(page) {
  const r = { guardar: [], estado: [], plazo: [] };
  page.on('request', (q) => {
    if (q.method() !== 'POST') return;
    const u = q.url();
    const op = () => { try { return JSON.parse(q.postData() || '{}').p_operacion; } catch { return null; } };
    if (u.includes('/rpc/fn_admin_guardar_producto')) r.guardar.push(op());
    else if (u.includes('/rpc/fn_admin_estado_producto')) r.estado.push(op());
    else if (u.includes('/rpc/fn_admin_plazo_producto')) r.plazo.push(op());
  });
  return r;
}
// Retiene las peticiones a «patron» hasta soltarlas (continuar, 404 de función inexistente o fallo de red).
async function retener(page, patron) {
  const cola = [];
  await page.route(patron, (ruta) => { cola.push(ruta); });
  const soltar = async (ruta, como) => {
    if (como === 'continuar') await ruta.continue();
    else if (como === 'no-existe') await ruta.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST202","message":"Could not find the function"}' });
    else await ruta.abort('failed');
  };
  return {
    cuantas: () => cola.length,
    // Suelta la siguiente retenida (en orden de llegada).
    siguiente: async (como = 'continuar') => { const ruta = cola.shift(); if (ruta) await soltar(ruta, como); },
    todas: async (como = 'continuar') => { while (cola.length) await soltar(cola.shift(), como); },
    // Deja de retener (lo que llegue después pasa directo) y suelta lo retenido.
    terminar: async (como = 'continuar') => { await page.unroute(patron); while (cola.length) await soltar(cola.shift(), como); }
  };
}

const tarjeta = (page, nombre) => page.locator('#lista-productos > li').filter({ has: page.getByRole('heading', { name: nombre, exact: true }) });
async function panel(page) {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.getByLabel('Buscar por código interno, referencia, marca o modelo').fill('P24');
  return problemas;
}
const editor = (page) => page.locator('#editor');
const seccionPlazo = (page) => editor(page).locator('#ed-plazo');
const resultado = (page) => editor(page).locator('#editor-resultado');
const botonGuardar = (page) => editor(page).locator('#editor-guardar');
const botonPublicar = (page) => editor(page).locator('#editor-publicar');
async function abrirEditor(page, nombre) {
  await tarjeta(page, nombre).getByRole('button', { name: /^Editar/ }).click();
  await expect(seccionPlazo(page)).toBeVisible();
}
async function elegirDias(page, n) {
  await seccionPlazo(page).getByRole('radio', { name: /^Ocultar después de/ }).check();
  await seccionPlazo(page).getByRole('textbox', { name: 'Días de publicación' }).fill(String(n));
}
const precio = (page) => editor(page).getByLabel(/^Precio/).first();
// Dos activaciones en la MISMA tarea del navegador (como dos eventos que llegan juntos).
const dosVeces = (page, a, b) => page.evaluate(([x, y]) => { /** @type {HTMLElement} */ (document.querySelector(x)).click(); if (y === 'enviar') /** @type {HTMLFormElement} */ (document.querySelector('#editor-formulario')).requestSubmit(); else /** @type {HTMLElement} */ (document.querySelector(y)).click(); }, [a, b]);
const sinRed = (l) => l.filter((x) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|Failed to load resource|stylesheet because its hash|404/.test(x));

test('guardar con días enteros: clic + clic y clic + envío en la misma tarea envían UNA solicitud con UNA operación', async ({ page }) => {
  const p = await crear('CONCUR ENTERO P24', { dias: 3 });
  const problemas = await panel(page);
  const w = registrar(page);
  await abrirEditor(page, 'CONCUR ENTERO P24');
  await precio(page).fill('151000');
  await dosVeces(page, '#editor-guardar', '#editor-guardar');
  await expect(resultado(page)).toContainText('Guardado.');
  expect(w.guardar).toHaveLength(1);
  // Clic en «Guardar oculta» y envío del formulario (Intro en un campo) juntos.
  await precio(page).fill('152000');
  await dosVeces(page, '#editor-guardar', 'enviar');
  await expect(resultado(page)).toContainText('Guardado.');
  expect(w.guardar).toHaveLength(2);
  expect(new Set(w.guardar).size).toBe(2); // una operación por acción
  // Doble clic real.
  await precio(page).fill('153000');
  await botonGuardar(page).dblclick();
  await expect(resultado(page)).toContainText('Guardado.');
  expect(w.guardar).toHaveLength(3);
  expect((await variantes(p.id)).map((v) => v.precio)).toEqual([153000]);
  expect((await leer(p.id)).dias_publicacion).toBe(3);
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('guardar con días decimales y la comprobación de capacidad RETENIDA: controles desactivados, una solicitud', async ({ page }) => {
  const p = await crear('CONCUR DECIMAL P24');
  const capacidades = await retener(page, RPC_CAPACIDADES); // la de la apertura y la del guardado quedan esperando
  const problemas = await panel(page);
  const w = registrar(page);
  await abrirEditor(page, 'CONCUR DECIMAL P24');
  await elegirDias(page, '2,5');
  await botonGuardar(page).dblclick();
  await expect.poll(() => capacidades.cuantas()).toBeGreaterThanOrEqual(2); // la del guardado también espera
  // Mientras espera: la acción está reservada y los controles, desactivados; no se envió nada.
  await expect(botonGuardar(page)).toBeDisabled();
  await expect(botonPublicar(page)).toBeDisabled();
  await dosVeces(page, '#editor-guardar', 'enviar'); // más activaciones mientras tanto: nada
  expect(w.guardar).toHaveLength(0);
  await capacidades.terminar('continuar');
  await expect(resultado(page)).toContainText('Guardado.');
  await expect(botonGuardar(page)).toBeEnabled();
  expect(w.guardar).toHaveLength(1);
  expect((await leer(p.id)).dias_publicacion).toBe(2.5);
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('nuevo plazo con la comprobación RETENIDA: doble clic y dos activaciones envían UNA solicitud con UNA operación', async ({ page }) => {
  const p = await crear('CONCUR RENOVAR P24', { activo: true, dias: 3, hasta: Date.now() + 50 * 3600e3 });
  const capacidades = await retener(page, RPC_CAPACIDADES);
  const problemas = await panel(page);
  const w = registrar(page);
  await abrirEditor(page, 'CONCUR RENOVAR P24');
  await elegirDias(page, '2,25');
  const nuevo = seccionPlazo(page).getByRole('button', { name: 'Iniciar un nuevo plazo ahora' });
  await nuevo.dblclick();
  await expect.poll(() => capacidades.cuantas()).toBeGreaterThanOrEqual(2);
  await expect(nuevo).toBeDisabled();
  await dosVeces(page, '#ed-plazo-nuevo', '#ed-plazo-nuevo');
  expect(w.plazo).toHaveLength(0);
  await capacidades.terminar('continuar');
  await expect(resultado(page)).toContainText('Se verá hasta el');
  expect(w.plazo).toHaveLength(1);
  const d = await leer(p.id);
  expect(d.dias_publicacion).toBe(2.25);
  expect(d.ultima_operacion).toBe(w.plazo[0]);
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('capacidad rechazada o lectura fallida: cero escrituras, controles recuperados y se puede corregir o reintentar', async ({ page }) => {
  const p = await crear('CONCUR RECHAZO P24');
  const capacidades = await retener(page, RPC_CAPACIDADES);
  const problemas = await panel(page);
  const w = registrar(page);
  await abrirEditor(page, 'CONCUR RECHAZO P24');
  // 1. Lectura fallida: no se envía nada; se puede reintentar.
  await elegirDias(page, '2,5');
  await botonGuardar(page).click();
  await expect.poll(() => capacidades.cuantas()).toBeGreaterThanOrEqual(2);
  await expect(botonGuardar(page)).toBeDisabled();
  await capacidades.todas('fallo');
  await expect(editor(page)).toContainText('No pudimos comprobar si el servidor admite días con decimales');
  await expect(botonGuardar(page)).toBeEnabled();
  await expect(botonPublicar(page)).toBeEnabled();
  expect([w.guardar.length, w.estado.length]).toEqual([0, 0]);
  // 2. Rechazada (servidor sin la migración de decimales): tampoco; se corrige a un entero y se guarda una vez.
  await botonGuardar(page).click();
  await expect.poll(() => capacidades.cuantas()).toBeGreaterThanOrEqual(1);
  await capacidades.todas('no-existe');
  await expect(editor(page)).toContainText('Este servidor todavía solo admite días enteros');
  await expect(botonGuardar(page)).toBeEnabled();
  expect(w.guardar).toHaveLength(0);
  await elegirDias(page, '3');
  await botonGuardar(page).click();
  await expect(resultado(page)).toContainText('Guardado.');
  expect(w.guardar).toHaveLength(1);
  expect((await leer(p.id)).dias_publicacion).toBe(3);
  await capacidades.terminar();
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('guardar y publicar (retenida la comprobación) y publicar sin cambios: una escritura de cada tipo', async ({ page }) => {
  const a = await crear('CONCUR GUARDARPUB P24');
  const b = await crear('CONCUR SOLOPUB P24');
  const capacidades = await retener(page, RPC_CAPACIDADES);
  const problemas = await panel(page);
  const w = registrar(page);
  // Guardar y publicar con 2,5 días: la comprobación espera; dos activaciones; al soltarla, un guardado y una publicación.
  await abrirEditor(page, 'CONCUR GUARDARPUB P24');
  await elegirDias(page, '2,5');
  await botonPublicar(page).dblclick();
  await expect.poll(() => capacidades.cuantas()).toBeGreaterThanOrEqual(2);
  await dosVeces(page, '#editor-publicar', 'enviar');
  await capacidades.terminar('continuar');
  await expect(resultado(page)).toContainText('Se verá hasta el');
  expect([w.guardar.length, w.estado.length]).toEqual([1, 1]);
  const da = await leer(a.id);
  expect([da.activo, da.dias_publicacion]).toEqual([true, 2.5]);
  await editor(page).getByRole('button', { name: 'Cerrar' }).first().click();
  // Publicar sin cambios pendientes: sin guardado; una sola publicación aunque se active dos veces.
  await abrirEditor(page, 'CONCUR SOLOPUB P24');
  await expect(botonPublicar(page)).toHaveText('Publicar');
  await dosVeces(page, '#editor-publicar', '#editor-publicar');
  await expect(resultado(page)).toContainText('Publicad');
  expect([w.guardar.length, w.estado.length]).toEqual([1, 2]);
  expect((await leer(b.id)).activo).toBe(true);
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('respuesta perdida: se comprueba; el reintento (activado dos veces) usa la operación original una sola vez', async ({ page }) => {
  const p = await crear('CONCUR PERDIDA P24');
  const problemas = await panel(page);
  const w = registrar(page);
  await abrirEditor(page, 'CONCUR PERDIDA P24');
  // El guardado llega, pero su respuesta se pierde; la lectura de comprobación también falla una vez.
  await page.route(RPC_GUARDAR, async (r) => { await r.fetch(); await r.abort('failed'); }, { times: 1 });
  const LECTURA = /\/rest\/v1\/productos\?select=id%2Cversion%2Cultima_operacion/;
  await page.route(LECTURA, (r) => r.abort('failed')); // el cliente reintenta una lectura fallida: falla durante este paso
  await precio(page).fill('161000');
  await botonGuardar(page).click();
  await expect(resultado(page)).toContainText('Resultado no confirmado', { timeout: 60000 });
  await page.unroute(LECTURA);
  const reintentar = resultado(page).getByRole('button', { name: 'Reintentar el guardado' });
  await expect(reintentar).toBeEnabled();
  expect(w.guardar).toHaveLength(1);
  await page.evaluate(() => { const b = /** @type {HTMLElement} */ (document.querySelector('#editor-resultado [data-editor="reintentar"]')); b.click(); b.click(); });
  await expect(resultado(page)).toContainText(/Ese guardado ya se había aplicado; no se repitió|Guardado/);
  expect(w.guardar).toHaveLength(2);
  expect(new Set(w.guardar).size).toBe(1); // el reintento usó la operación original
  const d = await leer(p.id);
  expect(d.ultima_operacion).toBe(w.guardar[0]);
  expect((await variantes(p.id)).map((v) => v.precio)).toEqual([161000]);
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('respuesta tardía tras cerrar (sesión perdida) y abrir otro formulario: no lo modifica ni libera su reserva', async ({ page }) => {
  const p1 = await crear('CONCUR TARDIA UNO P24');
  const p2 = await crear('CONCUR TARDIA DOS P24');
  const guardados = await retener(page, RPC_GUARDAR);
  const problemas = await panel(page);
  const w = registrar(page);
  await abrirEditor(page, 'CONCUR TARDIA UNO P24');
  await precio(page).fill('171000');
  await botonGuardar(page).click();
  await expect.poll(() => guardados.cuantas()).toBe(1); // el guardado de UNO está en camino
  // El panel pierde el acceso mientras tanto (como hace admin.js): el formulario se cierra y se conserva aparte.
  await page.evaluate(() => /** @type {any} */ (window).GamaTallaEditor.alPerderAcceso());
  await expect(editor(page)).toBeHidden();
  // Otro formulario: DOS, con su propio guardado (también retenido).
  await abrirEditor(page, 'CONCUR TARDIA DOS P24');
  await precio(page).fill('172000');
  await botonGuardar(page).click();
  await expect.poll(() => guardados.cuantas()).toBe(2);
  await expect(botonGuardar(page)).toBeDisabled();
  // Llega la respuesta tardía de UNO: DOS sigue igual y sigue reservado (sus controles, desactivados).
  await guardados.siguiente('continuar');
  await expect.poll(async () => (await variantes(p1.id)).map((v) => v.precio).join()).toBe('171000');
  await page.waitForTimeout(300);
  await expect(editor(page).locator('#editor-titulo')).toContainText('CONCUR TARDIA DOS P24');
  await expect(precio(page)).toHaveValue(/172[.,]?000/);
  await expect(botonGuardar(page)).toBeDisabled();
  await expect(resultado(page)).toContainText('Guardando los cambios…');
  await expect(resultado(page)).not.toContainText('Guardado.');
  // Llega la de DOS: ahora sí termina.
  await guardados.terminar('continuar');
  await expect(resultado(page)).toContainText('Guardado.');
  await expect(botonGuardar(page)).toBeEnabled();
  expect(w.guardar).toHaveLength(2);
  expect((await variantes(p2.id)).map((v) => v.precio)).toEqual([172000]);
  expect(sinRed(propios(problemas))).toEqual([]);
});
