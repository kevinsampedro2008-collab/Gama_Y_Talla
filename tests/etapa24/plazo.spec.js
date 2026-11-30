// @ts-check
/* Etapa 24 · Duración de la publicación y ocultación al vencer (migración 20261126010000).
 * SOLO contra el entorno aislado (8770) y el Supabase LOCAL; productos FICTICIOS « P24». No se esperan días: las
 * fechas límite se fijan unos segundos hacia delante o hacia atrás (con la clave de servicio LOCAL), y la regla la
 * evalúa el servidor con su propia hora. Las reglas SQL completas están en supabase/pruebas/94_plazo_publicacion.sql.
 */
import { test, expect } from '@playwright/test';
import { entorno, servicio } from '../etapa15/ayudas-panel.js';
import {
totalFichas, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion, recargar,
  seccion, publicacion, verVista, cargarChat, marcar, anadirAlLote, contarEscrituras, propios, abrirImportador, esperarGuardadoLocal, elegirCategoria, capturar24
} from './ayudas24.js';
import { abrirDetalle } from '../etapa9/ayudas.js';

test.setTimeout(240000);
test.use({ actionTimeout: 15000 });
const SITIO = process.env.SITIO || 'http://127.0.0.1:8770';

let admin;
let J;
test.beforeAll(async () => { entorno(); admin = await crearUsuario(`etapa24p-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(12); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

// ---------------------------------------------------------------- datos ficticios
const FOTO = (p, v) => `http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/${p}/${v}/1763350000000-plazo24p24.webp`;
/* Zapatilla completa (un color con foto y una talla disponible). hasta: ms o null; dias: entero o null. */
async function crear(nombre, { activo = true, hasta = null, dias = null } = {}) {
  const [p] = await servicio('POST', '/rest/v1/productos?select=id,clave_catalogo,version', [{ nombre, marca: 'NIKE', categoria: 'URBANAS', publico: 'unisex', activo,
    publicado_hasta: hasta === null ? null : new Date(hasta).toISOString(), dias_publicacion: dias }], 'return=representation');
  const [v] = await servicio('POST', '/rest/v1/variantes?select=id', [{ producto_id: p.id, color: 'NEGRO', precio: 150000, orden: 0, activa: true }], 'return=representation');
  await servicio('POST', '/rest/v1/fotos', [{ variante_id: v.id, ruta: FOTO(p.id, v.id), orden: 0 }]);
  await servicio('POST', '/rest/v1/tallas', [{ variante_id: v.id, talla: '40', activa: true, estado: 'CONFIRMADA', vigencia_desde: new Date(Date.now() - 60e3).toISOString() }]);
  return { ...p, variante: v.id };
}
const leer = async (id) => (await servicio('GET', `/rest/v1/productos?select=activo,version,dias_publicacion,publicado_hasta,nombre&id=eq.${id}`))[0];
const tallas = (v) => servicio('GET', `/rest/v1/tallas?select=talla,estado,activa,vigencia_desde,vence_en,confirmado_en&variante_id=eq.${v}&order=talla`);
// La hora del servidor, como la pide la tienda (clave publicable; la función no es de la clave de servicio).
const horaServidor = async () => { const e = entorno(); const r = await fetch(`${e.api}/rest/v1/rpc/fn_hora_servidor`, { method: 'POST', headers: { apikey: e.publicable, 'Content-Type': 'application/json' }, body: '{}' }); return Date.parse(await r.json()); };
const HORA = 3600e3;
// Lo que ve un visitante (clave publicable local, sin sesión).
async function publico(ruta) {
  const e = entorno();
  const r = await fetch(`${e.api}${ruta}`, { headers: { apikey: e.publicable } });
  return { status: r.status, datos: await r.json().catch(() => null) };
}

// ---------------------------------------------------------------- panel
const tarjeta = (page, nombre) => page.locator('#lista-productos > li').filter({ has: page.getByRole('heading', { name: nombre, exact: true }) });
async function panel(page) {
  const problemas = await entrarAlPanel(page, admin);
  await page.getByLabel('Buscar por código interno, referencia, marca o modelo').fill('P24');
  return problemas;
}
const editor = (page) => page.locator('#editor');
const seccionPlazo = (page) => editor(page).locator('#ed-plazo');
async function abrirEditor(page, nombre) {
  await tarjeta(page, nombre).getByRole('button', { name: /^Editar/ }).click();
  await expect(seccionPlazo(page)).toBeVisible();
}
async function elegirDias(ambito, n) {
  await ambito.getByRole('radio', { name: /^Ocultar después de/ }).check();
  await ambito.getByRole('textbox', { name: 'Días de publicación' }).fill(String(n));
}
const cerca = (a, b, margen = 90e3) => Math.abs(a - b) <= margen;

test('editor: días validados, guardar oculta no consume plazo, publicar con la hora del servidor, editar no renueva, nuevo plazo con respuesta perdida y conflicto', async ({ page }) => {
  const p = await crear('PLAZO EDITOR P24', { activo: false });
  const problemas = await panel(page);
  const e = contarEscrituras(page);
  await abrirEditor(page, 'PLAZO EDITOR P24');
  await expect(seccionPlazo(page).getByRole('radio', { name: 'Sin vencimiento' })).toBeChecked();
  await expect(seccionPlazo(page)).toContainText('el plazo no empieza hasta que la publiques');
  // Cero, negativos, más de dos decimales, desbordamientos y texto: no se envía nada. (Desde 20261128010000 se admiten
  // hasta dos decimales: «2,5» y «2.5» son válidos; ver plazo-decimal.spec.js.)
  for (const [malo, texto] of [['0', 'entre 1 y 365'], ['-3', 'número de días'], ['2.555', 'como mucho dos decimales'], ['366', 'entre 1 y 365'], ['9999', 'número de días'], ['siete', 'número de días']]) {
    await elegirDias(seccionPlazo(page), malo);
    await editor(page).locator('#editor-guardar').click();
    await expect(editor(page)).toContainText(texto);
    expect(e.guardar, `«${malo}» no se envía`).toBe(0);
  }
  await elegirDias(seccionPlazo(page), 3);
  await editor(page).locator('#editor-guardar').click();
  await expect(editor(page).locator('#editor-resultado')).toContainText('Guardado.');
  let d = await leer(p.id);
  expect([d.activo, d.dias_publicacion, d.publicado_hasta]).toEqual([false, 3, null]);
  // Publicar: el plazo empieza con la confirmación del servidor (3 × 24 h desde SU hora).
  await editor(page).locator('#editor-publicar').click();
  await expect(editor(page).locator('#editor-resultado')).toContainText('Se verá hasta el');
  d = await leer(p.id);
  const srv = await horaServidor();
  expect(d.activo).toBe(true);
  expect(cerca(Date.parse(d.publicado_hasta), srv + 72 * HORA)).toBe(true);
  const hasta = d.publicado_hasta;
  await expect(seccionPlazo(page).locator('#ed-plazo-estado')).toContainText('Hasta el');
  await expect(seccionPlazo(page).locator('#ed-plazo-estado')).toContainText('(hora de Colombia)');
  // Editar el precio y guardar no renueva el plazo.
  await editor(page).getByLabel(/^Precio/).first().fill('160000');
  await editor(page).locator('#editor-guardar').click();
  await expect(editor(page).locator('#editor-resultado')).toContainText('Guardado.');
  expect((await leer(p.id)).publicado_hasta).toBe(hasta);
  // Nuevo plazo de 5 días con la respuesta perdida: se comprueba con el identificador de la operación, sin repetirla.
  let llamadas = 0;
  await page.route('**/rest/v1/rpc/fn_admin_plazo_producto', async (ruta) => { llamadas += 1; await ruta.fetch(); await ruta.abort('failed'); });
  await elegirDias(seccionPlazo(page), 5);
  await seccionPlazo(page).getByRole('button', { name: 'Iniciar un nuevo plazo ahora' }).click();
  await expect(editor(page).locator('#editor-resultado')).toContainText('Comprobado con el identificador de esta operación');
  await page.unroute('**/rest/v1/rpc/fn_admin_plazo_producto');
  d = await leer(p.id);
  expect(llamadas).toBe(1);
  expect(d.dias_publicacion).toBe(5);
  expect(cerca(Date.parse(d.publicado_hasta), (await horaServidor()) + 120 * HORA)).toBe(true);
  // Conflicto de versión: otra edición se guardó antes; no cambia nada.
  const antes = await leer(p.id);
  await servicio('PATCH', `/rest/v1/productos?id=eq.${p.id}`, { orden: 7, version: antes.version + 1 }); // como haría otra edición guardada
  await seccionPlazo(page).getByRole('button', { name: 'Iniciar un nuevo plazo ahora' }).click();
  await expect(editor(page).locator('#editor-resultado')).toContainText('Otra edición de esta zapatilla se guardó antes');
  expect((await leer(p.id)).publicado_hasta).toBe(antes.publicado_hasta);
  // Las tallas, su disponibilidad y sus fechas no cambiaron en todo el recorrido.
  const t = await tallas(p.variante);
  expect(t.map((x) => [x.talla, x.estado, x.activa])).toEqual([['40', 'CONFIRMADA', true]]);
  await capturar24(page, '09-plazo-editor.png', '#ed-plazo');
  expect(propios(problemas).filter((x) => !/Failed to load resource|net::ERR|NetworkError|Load failed|access control|Failed to fetch|ERR_FAILED|Cross-Origin Request Blocked|CORS request|stylesheet because its hash/.test(x))).toEqual([]);
});

test('tablero: vigente, sin vencimiento, vencida «Oculto por vencimiento», volver a publicar expresamente, ocultar al instante y repintar al vencer', async ({ page }) => {
  const ahora = await horaServidor();
  const a = await crear('PLAZO VIGENTE P24', { hasta: ahora + 50.5 * HORA, dias: 2 });
  const b = await crear('PLAZO VENCIDO P24', { hasta: ahora - HORA, dias: 2 });
  await crear('PLAZO ANTIGUO P24');
  const c = await crear('PLAZO PRONTO P24', { hasta: ahora + 12e3, dias: 1 });
  const problemas = await panel(page);
  await expect(tarjeta(page, 'PLAZO VIGENTE P24').locator('.producto-estado')).toHaveText('Publicado en la tienda');
  await expect(tarjeta(page, 'PLAZO VIGENTE P24').locator('.producto-plazo')).toContainText('quedan 2 días y 2 h');
  await expect(tarjeta(page, 'PLAZO ANTIGUO P24').locator('.producto-estado')).toHaveText('Publicado en la tienda');
  await expect(tarjeta(page, 'PLAZO ANTIGUO P24').locator('.producto-plazo')).toHaveText('Sin vencimiento.');
  await expect(tarjeta(page, 'PLAZO VENCIDO P24').locator('.producto-estado')).toHaveText('Oculto por vencimiento');
  await expect(tarjeta(page, 'PLAZO VENCIDO P24').locator('.producto-plazo')).toContainText('Su publicación terminó el');
  // La tienda no la devuelve (sin el panel: la regla es del servidor).
  const vista = await publico(`/rest/v1/catalogo_publico?select=id&id=in.(${a.clave_catalogo},${b.clave_catalogo})`);
  expect(vista.datos.map((x) => x.id)).toEqual([a.clave_catalogo]);
  expect((await publico(`/rest/v1/productos?select=id&id=eq.${b.id}`)).datos).toEqual([]);
  // Filtro «Con elementos ocultos» la incluye.
  await page.getByRole('button', { name: /^Con elementos ocultos/ }).click();
  await expect(tarjeta(page, 'PLAZO VENCIDO P24')).toBeVisible();
  await page.getByRole('button', { name: /^Todas/ }).click();
  // Volver a publicar: abre su ficha en la duración; elegir «Sin vencimiento» y confirmarlo.
  await tarjeta(page, 'PLAZO VENCIDO P24').evaluate((n) => window.scrollTo(0, window.scrollY + n.getBoundingClientRect().top - 120));
  await capturar24(page, '10-plazo-tablero.png');
  await tarjeta(page, 'PLAZO VENCIDO P24').getByRole('button', { name: /^Volver a publicar PLAZO VENCIDO P24/ }).click();
  await expect(editor(page).locator('#ed-plazo-titulo')).toBeFocused();
  await expect(editor(page).locator('#editor-estado')).toHaveText('Oculta por vencimiento');
  await seccionPlazo(page).getByRole('radio', { name: 'Sin vencimiento' }).check();
  await seccionPlazo(page).getByRole('button', { name: 'Volver a publicar con este plazo' }).click();
  await expect(editor(page).locator('#editor-resultado')).toContainText('Nuevo plazo iniciado');
  expect(await leer(b.id)).toMatchObject({ activo: true, dias_publicacion: null, publicado_hasta: null });
  await editor(page).getByRole('button', { name: 'Cerrar' }).first().click();
  await expect(tarjeta(page, 'PLAZO VENCIDO P24').locator('.producto-plazo')).toHaveText('Sin vencimiento.');
  // Ocultar a mano: inmediato.
  await tarjeta(page, 'PLAZO VIGENTE P24').getByRole('button', { name: /^Ocultar PLAZO VIGENTE P24/ }).click();
  await expect(tarjeta(page, 'PLAZO VIGENTE P24').locator('.producto-estado')).toHaveText('Oculto en la tienda');
  expect((await leer(a.id)).activo).toBe(false);
  expect((await publico(`/rest/v1/catalogo_publico?select=id&id=eq.${a.clave_catalogo}`)).datos).toEqual([]);
  // La que vence en unos segundos pasa sola a «Oculto por vencimiento» (sin recargar a mano).
  await expect(tarjeta(page, 'PLAZO PRONTO P24').locator('.producto-estado')).toHaveText('Oculto por vencimiento', { timeout: 30000 });
  expect((await leer(c.id)).activo).toBe(true); // nada se tocó: solo dejó de verse
  expect(propios(problemas).filter((x) => !/stylesheet because its hash/.test(x))).toEqual([]); // WebKit lo avisa al capturar la pantalla
});

test('tienda: una pestaña abierta deja de mostrarla al vencer, la caché antigua tampoco la presenta y el carrito avisa sin perder la línea', async ({ page }) => {
  const ahora = await horaServidor();
  const p = await crear('PLAZO TIENDA P24', { hasta: ahora + 15e3, dias: 1 });
  const otra = await crear('SIN PLAZO TIENDA P24');
  let consultas = 0;
  page.on('request', (r) => { if (/catalogo_publico/.test(r.url())) consultas += 1; });
  await page.goto(`${SITIO}/?intro=no`);
  await expect(page.locator('#grilla-productos')).toHaveAttribute('aria-busy', 'false', { timeout: 20000 });
  const tarjetaTienda = (prod) => page.locator(`#grilla-productos article.tarjeta[data-id="${prod.clave_catalogo}"]`);
  await expect(tarjetaTienda(p)).toBeVisible();
  // Al carrito antes de vencer.
  const detalle = await abrirDetalle(page, 'PLAZO TIENDA P24');
  await detalle.locator('.talla[data-talla="40"]').click();
  await detalle.locator('.detalle-acciones [data-accion="agregar"]').click();
  await expect(page.locator('#confirmacion-carrito')).toHaveJSProperty('open', true);
  await page.keyboard.press('Escape');
  const cacheAntes = await page.evaluate(() => localStorage.getItem('gama-talla-catalogo-v2'));
  expect(cacheAntes).toContain(p.clave_catalogo);
  const consultasAntes = consultas;
  // Vence: la pestaña vuelve a consultar al servidor y la retira; la otra sigue.
  await expect(tarjetaTienda(p)).toHaveCount(0, { timeout: 40000 });
  expect(consultas).toBeGreaterThan(consultasAntes);
  await expect(tarjetaTienda(otra)).toBeVisible();
  // El carrito no la da por comprable y lo dice (con las comprobaciones de siempre, y sin llamarla «agotada»).
  expect(await page.evaluate(() => lineasComprables().length)).toBe(0);
  await page.evaluate(() => abrirCarrito(document.querySelector('#boton-carrito')));
  await expect(page.locator('#carrito')).toContainText('ya no están publicados en la tienda: Nike PLAZO TIENDA P24 · NEGRO (EU 40)');
  await page.keyboard.press('Escape');
  // Sin conexión y con la caché de ANTES del vencimiento: tampoco la presenta como vigente.
  await page.route('**/rest/v1/**', (r) => r.abort('internetdisconnected'));
  await page.addInitScript((c) => localStorage.setItem('gama-talla-catalogo-v2', c), cacheAntes);
  await page.reload();
  await expect(page.locator('#grilla-productos')).toHaveAttribute('aria-busy', 'false', { timeout: 20000 });
  await expect(tarjetaTienda(otra)).toBeVisible();
  await expect(tarjetaTienda(p)).toHaveCount(0);
  expect(await page.evaluate(() => estado.respaldo?.motivo)).toBe('cache');
});

test('sin permiso: el visitante no cambia plazos ni republica', async () => {
  const p = await crear('PLAZO ANON P24', { activo: false, dias: 3 });
  const e = entorno();
  const r = await fetch(`${e.api}/rest/v1/rpc/fn_admin_plazo_producto`, { method: 'POST', headers: { apikey: e.publicable, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_id: p.id, p_dias: 30, p_version: p.version, p_operacion: crypto.randomUUID() }) });
  expect([401, 403, 404]).toContain(r.status);
  const r2 = await fetch(`${e.api}/rest/v1/productos?id=eq.${p.id}`, { method: 'PATCH', headers: { apikey: e.publicable, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ publicado_hasta: null, activo: true }) });
  expect(r2.status === 401 || r2.status === 403 || (await r2.json()).length === 0).toBe(true);
  expect(await leer(p.id)).toMatchObject({ activo: false, dias_publicacion: 3, publicado_hasta: null });
});

test('sin la migración: el panel lo dice y no presenta nada como programado', async ({ page }) => {
  await crear('PLAZO ANTERIOR P24', { activo: false });
  // Simula un servidor anterior: las columnas nuevas no existen.
  await page.route(/\/rest\/v1\/productos\?.*(dias_publicacion|publicado_hasta)/, (r) => r.fulfill({ status: 400, contentType: 'application/json',
    body: JSON.stringify({ code: '42703', message: 'column productos.dias_publicacion does not exist' }) }));
  await page.route('**/rest/v1/rpc/fn_hora_servidor', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST202"}' }));
  const problemas = await panel(page);
  await expect(tarjeta(page, 'PLAZO ANTERIOR P24').locator('.producto-estado')).toHaveText('Oculto en la tienda');
  await expect(tarjeta(page, 'PLAZO ANTERIOR P24').locator('.producto-plazo')).toHaveCount(0);
  await abrirEditor(page, 'PLAZO ANTERIOR P24');
  await expect(seccionPlazo(page)).toContainText('falta aplicar la migración 20261126010000_plazo_publicacion');
  await expect(seccionPlazo(page).getByRole('radio', { name: /^Ocultar después de/ })).toBeDisabled();
  expect(propios(problemas).filter((x) => !/400|404|Failed to load resource/.test(x))).toEqual([]);
});

// ---------------------------------------------------------------- importador
const A = '2026-11-23';
async function completar(f, nombreColor) {
  await color(f, 0).getByRole('textbox', { name: /^Color/ }).fill(nombreColor);
  await elegirCategoria(f, 'URBANAS');
  await color(f, 0).getByLabel(/^Precio de venta/).fill('150000');
}
test('importador: duración por ficha, ajustes para varias (Sin cambiar / días) que respetan lo escrito a mano, borrador y guardado oculto sin consumir plazo', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin);
  const e = contarEscrituras(page);
  const t = chat([{ f: A, h: '10:00:00', t: 'NIKE UNO PLAZO P24 HOMBRE $100.000\nEU 40 al 42', foto: nombreFoto(1, A, '10:00:00') }, { f: A, h: '11:00:00', t: 'NIKE DOS PLAZO P24 HOMBRE $100.000\nEU 40 al 42', foto: nombreFoto(2, A, '11:00:00') }]);
  const x = exportacion('plazo-importador', t, { [nombreFoto(1, A, '10:00:00')]: J[0], [nombreFoto(2, A, '11:00:00')]: J[1] });
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await marcar(page, 2);
  await anadirAlLote(page);
  await expect.poll(() => totalFichas(page)).toBe(2);
  const [f1, f2] = [ficha(page, 0), ficha(page, 1)];
  await completar(f1, 'GRIS');
  await completar(f2, 'NEGRO');
  await expect(f1.getByRole('radio', { name: 'Sin vencimiento' })).toBeChecked();
  await elegirDias(f1, 7);
  // Ajustes: un valor no válido no cambia nada; después, 10 días para las dos fichas.
  const ajustes = importador(page).locator('#imp-ajustes');
  await ajustes.locator('summary.importador-ajustes-resumen').click();
  await elegirDias(ajustes, 0);
  await ajustes.getByRole('button', { name: /^Aplicar ajustes/ }).click();
  await expect(ajustes).toContainText('entre 1 y 365');
  await elegirDias(ajustes, 10);
  await ajustes.getByRole('button', { name: /^Aplicar ajustes/ }).click();
  await expect(ajustes.locator('#imp-ajustes-estado')).toContainText('duración de la publicación «10 días» en 1 ficha');
  await expect(ajustes.locator('#imp-ajustes-estado')).toContainText('1 ficha conserva la duración elegida a mano');
  await expect(f1.getByRole('textbox', { name: 'Días de publicación' })).toHaveValue('7');
  await expect(f2.getByRole('textbox', { name: 'Días de publicación' })).toHaveValue('10');
  // Se conserva en el borrador.
  await esperarGuardadoLocal(page);
  await page.waitForTimeout(600);
  await recargar(page, problemas, browserName);
  await abrirImportador(page);
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(ficha(page, 0).getByRole('textbox', { name: 'Días de publicación' })).toHaveValue('7');
  await expect(ficha(page, 1).getByRole('textbox', { name: 'Días de publicación' })).toHaveValue('10');
  // Guardar como oculto: la duración queda guardada; el plazo no corre.
  await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
  await expect(ficha(page, 1).locator('.importador-estado')).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  const filas = await servicio('GET', `/rest/v1/productos?select=nombre,activo,dias_publicacion,publicado_hasta&nombre=like.*PLAZO P24&order=nombre`);
  expect(filas.map((r) => [r.nombre, r.activo, r.dias_publicacion, r.publicado_hasta])).toEqual([['DOS PLAZO P24', false, 10, null], ['UNO PLAZO P24', false, 7, null]]);
  // Exactamente dos zapatillas (arriba). Nota: tras recargar y continuar un borrador, «Guardar lote» puede enviar una ficha
  // dos veces; ya ocurría antes de este encargo y el servidor lo rechaza sin duplicar (hallazgo pendiente, ver el informe).
  expect(e.cuerpos.every((c) => ['UNO PLAZO P24', 'DOS PLAZO P24'].includes(c.p_datos?.nombre))).toBe(true);
  expect(propios(problemas).filter((l) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket/.test(l))).toEqual([]);
});

/* Confirmar un guardado con duración: la prueba de que quedó guardada es el registro leído, no una bandera que una
   respuesta reconstruida (al comprobar una respuesta perdida) no trae. */
test('editor: la duración se confirma con lo leído (normal, respuesta perdida, lectura fallida, valor distinto, base sin migración; días y «Sin vencimiento»)', async ({ page }) => {
  const p = await crear('PLAZO CONFIRMA P24', { activo: false, dias: 8 });
  const problemas = await panel(page);
  await abrirEditor(page, 'PLAZO CONFIRMA P24');
  const resultado = editor(page).locator('#editor-resultado');
  const guardar = async () => editor(page).locator('#editor-guardar').click();
  const RPC = '**/rest/v1/rpc/fn_admin_guardar_producto';
  const perder = () => page.route(RPC, async (r) => { await r.fetch(); await r.abort('failed'); }, { times: 1 });
  const bloqueado = () => seccionPlazo(page).getByRole('radio', { name: /^Ocultar después de/ }).isDisabled();
  // 1. Respuesta normal (días).
  await elegirDias(seccionPlazo(page), 3);
  await guardar();
  await expect(resultado).toContainText('Guardado.');
  await expect(resultado).not.toContainText('Atención');
  expect((await leer(p.id)).dias_publicacion).toBe(3);
  // 2. Respuesta perdida y comprobación correcta, eligiendo «Sin vencimiento».
  await perder();
  await seccionPlazo(page).getByRole('radio', { name: 'Sin vencimiento' }).check();
  await guardar();
  await expect(resultado).toContainText('Guardado (comprobado con el identificador de esta operación).');
  await expect(resultado).not.toContainText('falta aplicar la migración');
  expect((await leer(p.id)).dias_publicacion).toBe(null);
  expect(await bloqueado()).toBe(false);
  // 3. Respuesta perdida con días: la bandera no viene, el valor leído confirma.
  await perder();
  await elegirDias(seccionPlazo(page), 4);
  await guardar();
  await expect(resultado).toContainText('Guardado (comprobado con el identificador de esta operación).');
  await expect(resultado).not.toContainText('Atención');
  expect((await leer(p.id)).dias_publicacion).toBe(4);
  expect(await bloqueado()).toBe(false);
  // 4. Respuesta perdida y la lectura posterior también falla: no se afirma nada ni se da por falta de migración.
  await perder();
  // El cliente reintenta solo una lectura fallida: aquí falla de forma persistente durante este paso.
  const LECTURA = /\/rest\/v1\/productos\?select=id%2Ccodigo_interno.*variantes/;
  await page.route(LECTURA, (r) => r.abort('failed'));
  await elegirDias(seccionPlazo(page), 5);
  await guardar();
  await expect(resultado).toContainText('No pudimos leer la zapatilla para comprobar la duración', { timeout: 60000 }); // el cliente reintenta antes de rendirse
  await expect(resultado).not.toContainText('falta aplicar la migración');
  expect((await leer(p.id)).dias_publicacion).toBe(5);
  await page.unroute(LECTURA);
  await editor(page).getByRole('button', { name: 'Cerrar' }).first().click();
  await abrirEditor(page, 'PLAZO CONFIRMA P24');
  expect(await bloqueado()).toBe(false);
  // 5. Valor distinto: otra edición cambia la duración entre el guardado y la lectura.
  await page.route(RPC, async (r) => { const res = await r.fetch(); await servicio('PATCH', `/rest/v1/productos?id=eq.${p.id}`, { dias_publicacion: 9 }); await r.fulfill({ response: res }); }, { times: 1 });
  await elegirDias(seccionPlazo(page), 6);
  await guardar();
  await expect(resultado).toContainText('la duración que quedó guardada es «9 días», no la que pediste («6 días»)');
  await expect(resultado).not.toContainText('falta aplicar la migración');
  expect(await bloqueado()).toBe(false);
  // 6. Base que de verdad no tiene la migración (simulada: la respuesta no trae la bandera y la columna no existe).
  await editor(page).getByRole('button', { name: 'Cerrar' }).first().click();
  await abrirEditor(page, 'PLAZO CONFIRMA P24');
  await page.route(RPC, async (r) => { const res = await r.fetch(); const datos = await res.json(); delete datos.plazo_publicacion; delete datos.dias_publicacion; await r.fulfill({ response: res, json: datos }); }, { times: 1 });
  await page.route(/\/rest\/v1\/productos\?.*dias_publicacion/, (r) => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: '42703', message: 'column productos.dias_publicacion does not exist' }) }));
  await elegirDias(seccionPlazo(page), 2);
  await guardar();
  await expect(resultado).toContainText('falta aplicar la migración 20261126010000');
  await expect(seccionPlazo(page).getByRole('radio', { name: /^Ocultar después de/ })).toBeDisabled();
  expect(propios(problemas).filter((x) => !/Failed to load resource|net::ERR|NetworkError|Load failed|access control|Failed to fetch|ERR_FAILED|Cross-Origin Request Blocked|CORS request|stylesheet because its hash|400/.test(x))).toEqual([]);
});

test('volver a publicar una vencida exige lo mismo que «Publicar»: sin talla activa se rechaza y no cambia nada', async ({ page }) => {
  const ahora = await horaServidor();
  const p = await crear('PLAZO INCOMPLETA P24', { hasta: ahora - HORA, dias: 2 });
  await servicio('PATCH', `/rest/v1/tallas?variante_id=eq.${p.variante}`, { activa: false });
  const antes = await leer(p.id);
  const tallasAntes = await tallas(p.variante);
  const problemas = await panel(page);
  await tarjeta(page, 'PLAZO INCOMPLETA P24').getByRole('button', { name: /^Volver a publicar PLAZO INCOMPLETA P24/ }).click();
  await seccionPlazo(page).getByRole('button', { name: 'Volver a publicar con este plazo' }).click();
  await expect(editor(page).locator('#editor-resultado')).toContainText('Para publicarla falta: una talla activa en un color visible');
  await expect(editor(page).locator('#editor-resultado')).toContainText('El plazo no cambió.');
  expect(await leer(p.id)).toEqual(antes);
  expect(await tallas(p.variante)).toEqual(tallasAntes); // no se activó ni se confirmó nada
  await expect(editor(page).locator('#editor-estado')).toHaveText('Oculta por vencimiento');
  expect(propios(problemas).filter((x) => !/400|Failed to load resource/.test(x))).toEqual([]);
});
