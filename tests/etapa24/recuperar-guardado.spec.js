// @ts-check
/* Etapa 24 · «Continuar el borrador» y después «Guardar lote como oculto»: un envío por ficha.
 * Causa comprobada del doble envío: el botón «Guardar lote como oculto» es de tipo «submit»; su clic llama a guardarLote()
 * y, si el botón sigue activo al terminar el clic, el formulario envía «submit», que también lo llama. Tras recuperar un
 * borrador, guardarLote() esperaba las capacidades del servidor ANTES de marcarse como en curso: la segunda llamada
 * entraba en paralelo y cada ficha salía dos veces (con otra operación: el servidor respondía 409 o 422).
 * SOLO contra el entorno aislado (8770) y el Supabase LOCAL; datos ficticios « P24». Las etiquetas aceptan también las de
 * la entrega anterior para poder ejecutar la contraprueba contra ella (SITIO de esa copia).
 */
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, limpiar24, prepararJpg, chat, nombreFoto, exportacion, recargar,
  verVista, cargarChat, publicacion, anadirAlLote, abrirImportador, esperarGuardadoLocal, elegirCategoria, productos24, fallarBorrador, restaurarBorrador, propios
} from './ayudas24.js';

test.setTimeout(240000);
test.use({ actionTimeout: 15000 });
let admin; let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24g-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(12); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const A = '2026-11-23';
const GUARDAR = /^Guardar lote como oculto/;
const estado = (page, i) => ficha(page, i).locator('.importador-estado');
const sinRed = (l) => propios(l).filter((x) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|Cross-Origin Request Blocked|CORS request|stylesheet because its hash/.test(x));
// Cada envío de creación: nombre, operación y respuesta del servidor.
function vigilar(page) {
  const envios = [];
  page.on('request', (r) => { if (/rpc\/fn_admin_guardar_producto$/.test(r.url()) && r.method() === 'POST') { const q = JSON.parse(r.postData() || '{}'); envios.push({ nombre: q.p_datos?.nombre, operacion: q.p_operacion, version: q.p_version, estado: null, r }); } });
  page.on('response', (res) => { const e = envios.find((x) => x.r === res.request()); if (e) e.estado = res.status(); });
  page.on('requestfailed', (req) => { const e = envios.find((x) => x.r === req); if (e) e.estado = 'falló'; });
  return envios;
}
const resumen = (envios) => envios.map((e) => `${e.nombre}:${String(e.operacion).slice(0, 8)}:${e.estado}`).join(' · ');

/* Dos fichas nuevas listas para guardar, desde una exportación del chat; después se recarga la página y se continúa el
   borrador (con «abrir» y «cerrar» el importador antes, varias veces). */
async function prepararYRecuperar(page, problemas, browserName, { aperturas = 1 } = {}) {
  const t = chat([{ f: A, h: '10:00:00', t: 'NIKE UNO RECUPERA P24 HOMBRE $100.000\nEU 40 al 42', foto: nombreFoto(1, A, '10:00:00') },
    { f: A, h: '11:00:00', t: 'NIKE DOS RECUPERA P24 HOMBRE $100.000\nEU 40 al 42', foto: nombreFoto(2, A, '11:00:00') }]);
  await cargarChat(page, exportacion('recupera', t, { [nombreFoto(1, A, '10:00:00')]: J[0], [nombreFoto(2, A, '11:00:00')]: J[1] }).zip);
  await verVista(page, 'Todas');
  for (const k of [1, 2]) await publicacion(page, k).getByRole('checkbox', { name: /^(Incluir en el lote|Añadir al lote)$/ }).check();
  await anadirAlLote(page);
  for (const [i, c] of [[0, 'GRIS'], [1, 'NEGRO']]) {
    const f = ficha(page, i);
    await color(f, 0).getByRole('textbox', { name: /^Color/ }).fill(c);
    await elegirCategoria(f, 'URBANAS');
    await color(f, 0).getByLabel(/^Precio de venta/).fill('150000');
  }
  await esperarGuardadoLocal(page);
  await page.waitForTimeout(600);
  await recargar(page, problemas, browserName);
  for (let i = 0; i < aperturas; i += 1) {
    await abrirImportador(page);
    // La primera vez hay que elegir el borrador; al volver a abrir, el lote conservado se abre directamente.
    await expect(importador(page).locator('#imp-borradores, #imp-entrada').first()).toBeVisible();
    const seguir = importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first();
    if (await seguir.count()) await seguir.click();
    await expect(ficha(page, 1)).toBeVisible();
    if (i < aperturas - 1) {
      await importador(page).getByRole('button', { name: 'Cerrar el importador' }).click();
      await importador(page).getByRole('button', { name: 'Cerrar y conservar el lote' }).click();
      await expect(importador(page)).toBeHidden();
    }
  }
}

for (const aperturas of [1, 3]) test(`recuperar el borrador (${aperturas === 1 ? 'una vez' : 'abriéndolo 3 veces'}) y guardar con un clic: un único envío por ficha, sin conflictos`, async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin);
  await prepararYRecuperar(page, problemas, browserName, { aperturas });
  const envios = vigilar(page);
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  for (const i of [0, 1]) await expect(estado(page, i)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  await page.waitForTimeout(1500);
  expect(envios.length, resumen(envios)).toBe(2);
  expect(new Set(envios.map((e) => e.nombre)), resumen(envios)).toEqual(new Set(['UNO RECUPERA P24', 'DOS RECUPERA P24']));
  expect(envios.every((e) => e.estado === 200), resumen(envios)).toBe(true);
  expect(await productos24()).toHaveLength(2);
  expect(sinRed(problemas)).toEqual([]);
});

test('doble clic en «Guardar lote como oculto» tras recuperar: un único envío por ficha', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin);
  await prepararYRecuperar(page, problemas, browserName);
  const envios = vigilar(page);
  await importador(page).getByRole('button', { name: GUARDAR }).dblclick();
  for (const i of [0, 1]) await expect(estado(page, i)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  await page.waitForTimeout(1500);
  expect(envios.length, resumen(envios)).toBe(2);
  expect(envios.every((e) => e.estado === 200), resumen(envios)).toBe(true);
  expect(await productos24()).toHaveLength(2);
  expect(sinRed(problemas)).toEqual([]);
});

test('respuesta perdida tras recuperar: se comprueba antes de repetir; la misma operación, nunca otra alta', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin);
  await prepararYRecuperar(page, problemas, browserName);
  const envios = vigilar(page);
  // La primera creación llega al servidor, pero su respuesta se pierde.
  let perdida = false;
  await page.route('**/rest/v1/rpc/fn_admin_guardar_producto', async (r) => {
    if (!perdida) { perdida = true; await r.fetch(); await r.abort('failed'); return; }
    await r.continue();
  });
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  await expect(estado(page, 1)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  // Si la primera quedó sin confirmar, «Guardar» la comprueba (solo lectura) y no crea otra.
  if (!(await estado(page, 0).textContent()).match(/Guardada oculta/)) {
    await importador(page).getByRole('button', { name: GUARDAR }).click();
    await expect(estado(page, 0)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  }
  await page.waitForTimeout(1500);
  const uno = envios.filter((e) => e.nombre === 'UNO RECUPERA P24');
  expect(new Set(uno.map((e) => e.operacion)).size, resumen(envios)).toBe(1); // reintentos legítimos: MISMA operación
  expect(envios.filter((e) => e.nombre === 'DOS RECUPERA P24'), resumen(envios)).toHaveLength(1);
  expect(envios.some((e) => e.estado === 409 || e.estado === 422), resumen(envios)).toBe(false);
  expect(await productos24()).toHaveLength(2);
  expect(sinRed(problemas)).toEqual([]);
});

test('fallo local después de crear, tras recuperar: al volver no hay otra alta', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin);
  await prepararYRecuperar(page, problemas, browserName);
  const envios = vigilar(page);
  // Falla SOLO el guardado local que ya anota las dos fichas como guardadas (el previo a cada alta sí pasa).
  await fallarBorrador(page, '"estado":"guardada"[\s\S]*"estado":"guardada"');
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  for (const i of [0, 1]) await expect(estado(page, i)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  await restaurarBorrador(page);
  await page.waitForTimeout(800);
  // El borrador quedó como estaba antes de confirmar: al recuperarlo se comprueba con su operación.
  await recargar(page, problemas, browserName);
  await abrirImportador(page);
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  for (const i of [0, 1]) await expect(estado(page, i)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  await page.waitForTimeout(1500);
  for (const n of ['UNO RECUPERA P24', 'DOS RECUPERA P24']) expect(new Set(envios.filter((e) => e.nombre === n).map((e) => e.operacion)).size, resumen(envios)).toBe(1);
  expect(envios.some((e) => e.estado === 409 || e.estado === 422), resumen(envios)).toBe(false);
  expect(await productos24()).toHaveLength(2);
  expect(sinRed(problemas)).toEqual([]);
});
