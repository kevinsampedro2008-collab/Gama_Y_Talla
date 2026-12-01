// @ts-check
/* Etapa 24 (correcciones) · Bloqueo de la edición mientras se guarda el lote, en TODOS los caminos de pintado.
 * Antes, una ficha montada durante el guardado (desplegar una tarjeta en «Todas», cambiar de modo, «Ver sola» o, ya
 * desde la base 4be7cb8, ir a otra ficha en «Una ficha») aparecía editable y lo escrito se descartaba en silencio.
 * Con peticiones RETENIDAS (la comprobación de capacidad, el alta de una ficha, la comprobación de la sesión):
 *  1. guardado detenido en la comprobación inicial de capacidad; 2. desplegar una tarjeta pendiente mientras otra se
 *  guarda; 3. plegar y volver a desplegar; 4. «Una ficha» / «Todas»; 5. ir a otra ficha con los accesos del pie y
 *  «Más fichas»; 6. textos, precios, casillas, opciones, categoría y selección de archivos bloqueados (estado visible y
 *  accesible), con las acciones de presentación disponibles; 7. recuperación al terminar, al fallar (sesión sin
 *  respuesta) y al rechazarse una comprobación (sin la duración en el servidor), respetando los bloqueos propios;
 *  8. una edición posterior se conserva al plegar, cambiar de modo y recuperar el borrador. Las acciones de
 *  presentación no escriben nada; el guardado no reenvía ni duplica.
 * Lotes FICTICIOS « P24». SOLO contra 8770 y el Supabase LOCAL. Emulación de Playwright (no dispositivos físicos).
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, limpiar24, pegarVarias, totalFichas,
  esperarGuardadoLocal, recargar, propios, elegirCategoria, productos24
} from './ayudas24.js';

test.setTimeout(300000);
test.use({ actionTimeout: 15000 });
const CAPTURAS = process.env.CAPTURAS_BLOQUEO || path.join(os.tmpdir(), 'gama-talla-24-bloqueo');

let admin;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24b-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); fs.mkdirSync(CAPTURAS, { recursive: true }); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const ruido = (l) => propios(l).filter((x) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|stylesheet because its hash|fonts\.gstatic/.test(x));
/* Escrituras en Supabase (cualquier método que no sea de lectura), salvo la renovación de la sesión y las consultas de
   solo lectura que van por POST (capacidades, la comprobación de administración, las tallas y la hora del servidor al
   cargar o recargar el catálogo). */
function contarEscrituras(page) {
  const e = { lista: [], altas: [] };
  page.on('request', (r) => {
    if (!/127\.0\.0\.1:54321/.test(r.url()) || ['GET', 'HEAD', 'OPTIONS'].includes(r.method())) return;
    if (/\/rpc\/fn_admin_guardar_producto/.test(r.url())) e.altas.push(JSON.parse(r.postData() || '{}').p_operacion);
    if (!/\/auth\/v1\/token|\/rpc\/fn_\w*capacidad|\/rpc\/(fn_es_administrador|fn_admin_tallas|fn_hora_servidor)\b/.test(r.url())) e.lista.push(`${r.method()} ${r.url()}`);
  });
  return e;
}
/* Retiene las peticiones que coinciden hasta soltarlas: continuar, abortar (sin red) o responder. */
async function retener(page, patron, { activo = true } = {}) {
  const r = { pendientes: [], activo, vistas: 0 };
  await page.route(patron, (route) => { if (!r.activo) return route.continue(); r.vistas += 1; r.pendientes.push(route); });
  r.soltar = async (modo = 'continuar') => {
    r.activo = false;
    for (const x of r.pendientes.splice(0)) {
      if (modo === 'continuar') await x.continue();
      else if (modo === 'abortar') await x.abort('internetdisconnected');
      else await x.fulfill(modo);
    }
  };
  return r;
}
const CAPACIDAD = /\/rest\/v1\/rpc\/fn_plazo_capacidades/; // ¿días con decimales? (solo lectura; al abrir y al guardar)
const PLAZO = /\/rest\/v1\/productos\?select=dias_publicacion&limit=1$/; // ¿el servidor guarda la duración? (solo lectura)
const ALTA = /\/rest\/v1\/rpc\/fn_admin_guardar_producto/;
const SESION = /\/rest\/v1\/rpc\/fn_es_administrador/;

const mensajes = (n) => Array.from({ length: n }, (_, i) => `Nike Modelo${i + 1} P24\nHombre $${100 + i}.000\n40 al 42 Euro\nColor: NEGRO`).join('\n\n');
async function prepararLote(page, n) {
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  await expect(importador(page)).toBeVisible();
  const s = await pegarVarias(page, mensajes(n));
  await s.getByRole('button', { name: `Crear ${n} publicaciones` }).click();
  await expect.poll(() => totalFichas(page), { timeout: 60000 }).toBe(n);
  await importador(page).locator('#importador-nav').getByRole('button', { name: /^Lote/ }).click();
  // Categoría y precio de venta para todas: así cada ficha es válida y el guardado llega al servidor.
  await importador(page).locator('#imp-ajustes summary.importador-ajustes-resumen').click();
  await elegirCategoria(importador(page).locator('#imp-ajustes'), 'URBANAS');
  await importador(page).locator('#imp-ajustes').getByLabel('Sumar al precio del proveedor (COP)').fill('20000');
  await importador(page).locator('#imp-ajustes').getByRole('button', { name: /^Aplicar ajustes/ }).click();
  await expect(importador(page).locator('#imp-ajustes-estado')).toContainText(`${n} fichas actualizadas`);
  await importador(page).locator('#imp-ajustes summary.importador-ajustes-resumen').click();
}
const guardar = (page) => importador(page).locator('#importador-guardar');
const resultado = (page) => importador(page).locator('#importador-resultado');
const navFichas = (page) => importador(page).locator('#importador-fichas-nav');
const selector = (page, modo) => importador(page).locator(`#imp-fichas-modo-${modo}`);
const activa = (page) => importador(page).locator('#imp-fichas > .importador-ficha');
const tarjeta = (page, n) => importador(page).locator(`#imp-fichas > .importador-tarjeta[data-numero="${n}"]`);
const desplegar = (page, n) => tarjeta(page, n).locator('.importador-tarjeta-desplegar');
const colorDe = (raiz) => raiz.getByRole('textbox', { name: /^Color/ }).first();
async function verModo(page, modo) {
  await selector(page, modo).click();
  await expect(selector(page, modo)).toHaveAttribute('aria-pressed', 'true');
}
async function irAFichaN(page, n) {
  const b = navFichas(page).getByRole('button', { name: new RegExp(`^Ficha ${n} · `) });
  if (await b.isVisible().catch(() => false)) await b.click();
  else {
    await navFichas(page).locator('#importador-fichas-mas').click();
    await navFichas(page).locator('#importador-fichas-lista').getByRole('button', { name: new RegExp(`^Ficha ${n} · `) }).click();
  }
  await expect(activa(page)).toHaveAttribute('data-numero', String(n));
}
async function plegarYDesplegar(page, n) {
  await desplegar(page, n).click();
  await expect(desplegar(page, n)).toHaveAttribute('aria-expanded', 'false');
  await desplegar(page, n).click();
  await expect(desplegar(page, n)).toHaveAttribute('aria-expanded', 'true');
}
/* Una ficha montada mientras se guarda: cada tipo de control desactivado (y anunciado así), con la marca del guardado;
   la categoría no se abre; la zona de fotos no abre el selector de archivos. */
async function comprobarBloqueada(page, raiz, contexto) {
  const color = colorDe(raiz);
  await expect(color, contexto).toBeVisible();
  await expect(color, contexto).toBeDisabled();
  await expect(color, contexto).toHaveAttribute('data-bloqueo-guardado', '1');
  await expect(raiz.getByLabel(/^Precio de venta/).first(), contexto).toBeDisabled();
  await expect(raiz.getByRole('textbox', { name: /^Pega aquí el mensaje/ }).first(), contexto).toBeDisabled();
  await expect(raiz.getByRole('checkbox', { name: 'Incluir en el guardado' }), contexto).toBeDisabled();
  await expect(raiz.getByRole('radio', { name: 'Dama' }).first(), contexto).toBeDisabled();
  await expect(raiz.getByRole('radio', { name: /^Ocultar después de/ }).first(), contexto).toBeDisabled();
  await expect(raiz.locator('input[type="file"]').first(), contexto).toBeDisabled();
  await expect(raiz.getByRole('button', { name: /^Quitar la ficha/ }), contexto).toBeDisabled();
  const menu = raiz.locator('.selector-categoria').first();
  await expect(menu.locator('> summary'), contexto).toHaveAttribute('aria-disabled', 'true');
  await menu.locator('> summary').click({ force: true });
  await expect(menu, contexto).not.toHaveAttribute('open', '');
  const elegir = page.waitForEvent('filechooser', { timeout: 1500 }).then(() => true, () => false);
  await raiz.locator('.importador-soltar').first().click({ force: true });
  expect(await elegir, `${contexto}: la zona de fotos no abre el selector`).toBe(false);
  // Lo que se ve: el campo atenuado, sin cursor de escribir.
  expect(await color.evaluate((n) => [getComputedStyle(n).cursor, Number(getComputedStyle(n).opacity) < 1]), contexto).toEqual(['not-allowed', true]);
}
async function comprobarEditable(raiz, contexto) {
  await expect(colorDe(raiz), contexto).toBeEnabled();
  await expect(colorDe(raiz), contexto).not.toHaveAttribute('data-bloqueo-guardado', /.*/);
  await expect(raiz.getByLabel(/^Precio de venta/).first(), contexto).toBeEnabled();
  await expect(raiz.getByRole('checkbox', { name: 'Incluir en el guardado' }), contexto).toBeEnabled();
  await expect(raiz.getByRole('radio', { name: 'Dama' }).first(), contexto).toBeEnabled();
  await expect(raiz.locator('input[type="file"]').first(), contexto).toBeEnabled();
  await expect(raiz.locator('.selector-categoria > summary').first(), contexto).not.toHaveAttribute('aria-disabled', /.*/);
}
async function capturar(page, browserName, nombre) {
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, nombre) });
}

test('comprobación de capacidad detenida: desplegar, plegar, cambiar de modo e ir a otra ficha montan los campos bloqueados; al terminar se recupera la edición y se conserva', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const capacidad = await retener(page, CAPACIDAD);
  const e = contarEscrituras(page);
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await prepararLote(page, 6);
  // La 6 queda fuera del guardado: sigue editable cuando termine.
  await irAFichaN(page, 6);
  await activa(page).getByRole('checkbox', { name: 'Incluir en el guardado' }).uncheck();
  await expect(guardar(page)).toContainText('(5)');
  await verModo(page, 'todas');
  e.lista.length = 0;

  // 1. Guardar: se detiene en la comprobación inicial de capacidad (al abrir ya quedó otra retenida).
  const vistasAntes = capacidad.vistas;
  await guardar(page).click();
  await expect(guardar(page)).toBeDisabled();
  await expect.poll(() => capacidad.vistas).toBeGreaterThan(vistasAntes);

  // 2-3 y 6. Desplegar una pendiente incluida (3) y la que queda fuera (6): nacen bloqueadas; plegar y desplegar, igual.
  await desplegar(page, 3).click();
  await comprobarBloqueada(page, tarjeta(page, 3), 'tarjeta 3 desplegada durante el guardado');
  await desplegar(page, 6).click();
  await comprobarBloqueada(page, tarjeta(page, 6), 'tarjeta 6 desplegada durante el guardado');
  await plegarYDesplegar(page, 3);
  await comprobarBloqueada(page, tarjeta(page, 3), 'tarjeta 3 plegada y desplegada otra vez');
  await tarjeta(page, 3).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  await capturar(page, browserName, 'bloqueo-todas-guardando-1366x900.png');
  // Las acciones de presentación siguen disponibles.
  for (const b of [desplegar(page, 3), tarjeta(page, 3).getByRole('button', { name: /^Ver sola/ }), selector(page, 'una'), selector(page, 'todas'),
    importador(page).locator('#importador-cabecera-alternar'), importador(page).locator('[data-imp="cerrar"]'),
    importador(page).locator('#importador-formulario [data-desplazar]').first()]) await expect(b).toBeEnabled();
  await importador(page).locator('#importador-cabecera-alternar').click();
  await expect(importador(page).locator('#importador-cabecera-alternar')).toHaveAttribute('aria-expanded', 'false');
  await importador(page).locator('#importador-cabecera-alternar').click();

  // 4. Cambiar de modo: la ficha actual (la 3, la última desplegada) en «Una ficha», bloqueada; y de vuelta a «Todas».
  await verModo(page, 'una');
  await expect(activa(page)).toHaveAttribute('data-numero', '3');
  await comprobarBloqueada(page, activa(page), '«Una ficha» durante el guardado');
  // 5. Ir a otra ficha con los accesos del pie y con «Más fichas»: montadas bloqueadas (el hueco ya existía en la base).
  await irAFichaN(page, 5);
  await comprobarBloqueada(page, activa(page), 'ficha 5 desde el pie durante el guardado');
  await irAFichaN(page, 2);
  await comprobarBloqueada(page, activa(page), 'ficha 2 desde «Más fichas» durante el guardado');
  await navFichas(page).locator('#importador-fichas-mas').click();
  await navFichas(page).getByRole('button', { name: 'Ver todas como tarjetas' }).click();
  await expect(selector(page, 'todas')).toHaveAttribute('aria-pressed', 'true');
  await comprobarBloqueada(page, tarjeta(page, 6), 'tarjeta 6 al volver a «Todas»');
  // «Ver sola» también monta la ficha bloqueada.
  await tarjeta(page, 3).getByRole('button', { name: /^Ver sola/ }).click();
  await expect(activa(page)).toHaveAttribute('data-numero', '3');
  await comprobarBloqueada(page, activa(page), '«Ver sola» durante el guardado');
  await verModo(page, 'todas');
  // Nada de lo anterior escribe en Supabase (el guardado sigue detenido antes de enviar nada).
  expect(e.lista).toEqual([]);
  expect(e.altas).toEqual([]);

  // 7. Termina: se guardan las 5 incluidas (una vez cada una) y lo que sigue editable recupera la edición.
  await capacidad.soltar();
  await expect(resultado(page)).toContainText('Se guardaron 5 de 5 fichas como ocultas.', { timeout: 120000 });
  await expect(guardar(page)).toBeEnabled();
  await expect(importador(page).locator('[data-bloqueo-guardado]')).toHaveCount(0);
  await expect(tarjeta(page, 3)).toContainText('Guardada');
  if (!(await desplegar(page, 6).getAttribute('aria-expanded') === 'true')) await desplegar(page, 6).click();
  await comprobarEditable(tarjeta(page, 6), 'la 6 (fuera del guardado) al terminar');
  // La guardada mantiene su propio bloqueo: no se reactiva.
  if (await desplegar(page, 3).getAttribute('aria-expanded') !== 'true') await desplegar(page, 3).click();
  await expect(tarjeta(page, 3).getByRole('textbox', { name: /^Color/ })).toHaveCount(0);
  const productos = await productos24();
  expect(productos).toHaveLength(5);
  expect(e.altas).toHaveLength(5); // sin reenvíos
  expect(new Set(e.altas).size).toBe(5); // una operación distinta por ficha, sin duplicados
  expect(new Set(productos.map((p) => p.ultima_operacion)).size).toBe(5);

  // 8. Una edición después del desbloqueo se conserva al plegar, al cambiar de modo y al recuperar el borrador.
  await colorDe(tarjeta(page, 6)).fill('ROJO DE REVISION');
  await page.waitForTimeout(500);
  await plegarYDesplegar(page, 6);
  await expect(colorDe(tarjeta(page, 6))).toHaveValue('ROJO DE REVISION');
  await verModo(page, 'una');
  await expect(activa(page)).toHaveAttribute('data-numero', '6');
  await expect(colorDe(activa(page))).toHaveValue('ROJO DE REVISION');
  await verModo(page, 'todas');
  await esperarGuardadoLocal(page);
  await page.waitForTimeout(600);
  await recargar(page, problemas, browserName);
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await importador(page).locator('#importador-nav').getByRole('button', { name: /^Lote/ }).click();
  await irAFichaN(page, 6);
  await expect(colorDe(activa(page))).toHaveValue('ROJO DE REVISION');
  await comprobarEditable(activa(page), 'la 6 tras recuperar el borrador');
  expect((await productos24()).length).toBe(5);
  expect(ruido(problemas)).toEqual([]);
});

test('otra ficha guardándose: desplegar una pendiente e ir a otra ficha montan los campos bloqueados; nada se reenvía (celular)', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const alta = await retener(page, ALTA, { activo: false });
  const e = contarEscrituras(page);
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await prepararLote(page, 4);
  await verModo(page, 'todas');
  alta.activo = true;
  await guardar(page).click();
  // La ficha 1 se está guardando (su alta, retenida); las demás esperan.
  await expect.poll(() => alta.vistas, { timeout: 30000 }).toBe(1);
  await expect(guardar(page)).toBeDisabled();
  await desplegar(page, 3).click();
  await comprobarBloqueada(page, tarjeta(page, 3), 'tarjeta 3 desplegada mientras la 1 se guarda');
  await plegarYDesplegar(page, 3);
  await comprobarBloqueada(page, tarjeta(page, 3), 'tarjeta 3 plegada y desplegada mientras la 1 se guarda');
  await tarjeta(page, 3).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  await capturar(page, browserName, 'bloqueo-todas-guardando-390x844.png');
  await verModo(page, 'una');
  await irAFichaN(page, 4);
  await comprobarBloqueada(page, activa(page), 'ficha 4 mientras la 1 se guarda');
  await verModo(page, 'todas');
  expect(e.altas).toHaveLength(1); // solo la retenida
  await alta.soltar();
  await expect(resultado(page)).toContainText('Se guardaron 4 de 4 fichas como ocultas.', { timeout: 120000 });
  await expect(importador(page).locator('[data-bloqueo-guardado]')).toHaveCount(0);
  expect(e.altas).toHaveLength(4);
  expect(new Set(e.altas).size).toBe(4);
  expect(await productos24()).toHaveLength(4);
  expect(ruido(problemas)).toEqual([]);
});

test('al fallar (la comprobación de la sesión se queda sin red) se recupera la edición y lo escrito después se conserva', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const plazo = await retener(page, PLAZO); // al abrir el importador y al guardar
  const e = contarEscrituras(page);
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await prepararLote(page, 3);
  await verModo(page, 'todas');

  // Fallo: la comprobación de la sesión se queda sin red. Antes, la de capacidad se deja pasar.
  const sesion = await retener(page, SESION);
  await plazo.soltar();
  await guardar(page).click();
  await expect.poll(() => sesion.vistas, { timeout: 30000 }).toBeGreaterThan(0);
  await desplegar(page, 2).click();
  await comprobarBloqueada(page, tarjeta(page, 2), 'tarjeta 2 durante la comprobación de la sesión');
  await sesion.soltar('abortar');
  await expect(resultado(page)).toContainText('No pudimos comprobar tu sesión', { timeout: 30000 });
  await expect(guardar(page)).toBeEnabled();
  await expect(importador(page).locator('[data-bloqueo-guardado]')).toHaveCount(0);
  await comprobarEditable(tarjeta(page, 2), 'tarjeta 2 tras el fallo');
  await colorDe(tarjeta(page, 2)).fill('AZUL TRAS EL FALLO');
  await page.waitForTimeout(400);
  await plegarYDesplegar(page, 2);
  await expect(colorDe(tarjeta(page, 2))).toHaveValue('AZUL TRAS EL FALLO');
  expect(e.altas).toEqual([]);
  expect(await productos24()).toHaveLength(0);
  expect(ruido(problemas)).toEqual([]);
});

test('rechazo de una comprobación: el servidor no guarda la duración; se dice, no se envía nada y la duración queda con su bloqueo propio', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const plazo = await retener(page, PLAZO); // la de al abrir queda pendiente: al guardar se vuelve a preguntar
  const e = contarEscrituras(page);
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await prepararLote(page, 3);
  // La ficha 2 pide días de publicación.
  await irAFichaN(page, 2);
  await activa(page).getByRole('radio', { name: /^Ocultar después de/ }).check();
  await activa(page).getByRole('textbox', { name: 'Días de publicación' }).fill('3');
  await verModo(page, 'todas');
  const vistasAntes = plazo.vistas;
  await guardar(page).click();
  await expect.poll(() => plazo.vistas, { timeout: 30000 }).toBeGreaterThan(vistasAntes);
  await desplegar(page, 3).click();
  await comprobarBloqueada(page, tarjeta(page, 3), 'tarjeta 3 durante la comprobación de la duración');
  // Respuesta del servidor sin la migración de la duración (columna inexistente).
  await plazo.soltar({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: '42703', details: null, hint: null, message: 'column productos.dias_publicacion does not exist' }) });
  await expect(resultado(page)).toContainText('todavía no admite la duración de la publicación', { timeout: 30000 });
  await expect(resultado(page)).toContainText('No se guardó nada.');
  await expect(guardar(page)).toBeEnabled();
  await expect(importador(page).locator('[data-bloqueo-guardado]')).toHaveCount(0);
  // Recupera la edición… salvo la duración, que queda con su propio bloqueo (data-bloqueado) y NO se reactiva.
  for (const n of [2, 3]) {
    if (await desplegar(page, n).getAttribute('aria-expanded') !== 'true') await desplegar(page, n).click();
    const t = tarjeta(page, n);
    await expect(colorDe(t)).toBeEnabled();
    await expect(t.getByRole('checkbox', { name: 'Incluir en el guardado' })).toBeEnabled();
    await expect(t.getByRole('radio', { name: /^Ocultar después de/ })).toBeDisabled();
    await expect(t.getByRole('radio', { name: /^Ocultar después de/ })).toHaveAttribute('data-bloqueado', '1');
    await expect(t.getByRole('textbox', { name: 'Días de publicación' })).toBeDisabled();
  }
  await colorDe(tarjeta(page, 3)).fill('VERDE TRAS EL RECHAZO');
  await page.waitForTimeout(400);
  await verModo(page, 'una');
  await verModo(page, 'todas');
  await expect(colorDe(tarjeta(page, 3))).toHaveValue('VERDE TRAS EL RECHAZO');
  expect(e.altas).toEqual([]);
  expect(e.lista).toEqual([]);
  expect(await productos24()).toHaveLength(0);
  expect(ruido(problemas)).toEqual([]);
});
