// @ts-check
/* Etapa 24 · Duración de la publicación con días decimales (migración 20261128010000_plazo_decimal).
 * Coma o punto («2,5» = «2.5» = 60 horas), hasta dos decimales, de 1 a 365; sin redondeos. El plazo empieza con la
 * confirmación del servidor y usa su hora. Un servidor que solo admite enteros se simula respondiendo 404 a
 * fn_plazo_capacidades (como un servidor con 20261126010000 pero sin 20261128010000).
 * Recorridos explícitos. SOLO contra el entorno aislado (8770) y el Supabase LOCAL; productos FICTICIOS « P24».
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { entorno, servicio } from '../etapa15/ayudas-panel.js';
import {
seguirLasVistas, totalFichas, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion, recargar,
  verVista, cargarChat, marcar, anadirAlLote, contarEscrituras, propios, esperarGuardadoLocal, elegirCategoria, irAVista, capturar24, DIR24
} from './ayudas24.js';

test.setTimeout(300000);
test.use({ actionTimeout: 15000 });

let admin;
let J;
test.beforeAll(async () => { entorno(); admin = await crearUsuario(`etapa24d-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(4); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const FOTO = (p, v) => `http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/${p}/${v}/1763350000000-plazo24d24.webp`;
async function crear(nombre, { activo = true, hasta = null, dias = null } = {}) {
  const [p] = await servicio('POST', '/rest/v1/productos?select=id,clave_catalogo,version', [{ nombre, marca: 'NIKE', categoria: 'URBANAS', publico: 'unisex', activo,
    publicado_hasta: hasta === null ? null : new Date(hasta).toISOString(), dias_publicacion: dias }], 'return=representation');
  const [v] = await servicio('POST', '/rest/v1/variantes?select=id', [{ producto_id: p.id, color: 'NEGRO', precio: 150000, orden: 0, activa: true }], 'return=representation');
  await servicio('POST', '/rest/v1/fotos', [{ variante_id: v.id, ruta: FOTO(p.id, v.id), orden: 0 }]);
  await servicio('POST', '/rest/v1/tallas', [{ variante_id: v.id, talla: '40', activa: true, estado: 'CONFIRMADA', vigencia_desde: new Date(Date.now() - 60e3).toISOString() }]);
  return { ...p, variante: v.id };
}
const leer = async (id) => (await servicio('GET', `/rest/v1/productos?select=activo,version,dias_publicacion,publicado_hasta,nombre&id=eq.${id}`))[0];
const horaServidor = async () => { const e = entorno(); const r = await fetch(`${e.api}/rest/v1/rpc/fn_hora_servidor`, { method: 'POST', headers: { apikey: e.publicable, 'Content-Type': 'application/json' }, body: '{}' }); return Date.parse(await r.json()); };
const HORA = 3600e3;
const cerca = (a, b, margen = 90e3) => Math.abs(a - b) <= margen;
async function visibleEnTienda(clave) {
  const e = entorno();
  const r = await fetch(`${e.api}/rest/v1/catalogo_publico?select=id&id=eq.${clave}`, { headers: { apikey: e.publicable } });
  return (await r.json()).length === 1;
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
async function abrirEditor(page, nombre) {
  await tarjeta(page, nombre).getByRole('button', { name: /^Editar/ }).click();
  await expect(seccionPlazo(page)).toBeVisible();
}
const diasCampo = (ambito) => ambito.getByRole('textbox', { name: 'Días de publicación' });
async function elegirDias(ambito, n) {
  await ambito.getByRole('radio', { name: /^Ocultar después de/ }).check();
  await diasCampo(ambito).fill(String(n));
}
const sinRed = (l) => l.filter((x) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|Failed to load resource|stylesheet because its hash|404/.test(x));

test('editor: coma y punto, 60 y 54 horas exactas, límites, entradas no válidas, guardar oculta, publicar, editar sin renovar y nuevo plazo con respuesta perdida', async ({ page, browserName }) => {
  const p = await crear('DECIMAL EDITOR P24', { activo: false });
  const problemas = await panel(page);
  const e = contarEscrituras(page);
  await abrirEditor(page, 'DECIMAL EDITOR P24');
  // Entradas no válidas: mensajes claros y nada se envía (ni se redondea «2,555» a «2,56»).
  for (const [malo, texto] of [['2,555', 'como mucho dos decimales'], ['0,5', 'entre 1 y 365'], ['365,01', 'entre 1 y 365'], ['0', 'entre 1 y 365'],
    ['366', 'entre 1 y 365'], ['2,', 'número de días'], ['-2,5', 'número de días'], ['2,5 días', 'número de días'], ['9999', 'número de días'], ['siete', 'número de días']]) {
    await elegirDias(seccionPlazo(page), malo);
    await editor(page).locator('#editor-guardar').click();
    await expect(editor(page)).toContainText(texto);
    expect(e.guardar, `«${malo}» no se envía`).toBe(0);
  }
  // Coma: 2,5 días equivalen a 60 horas (se dice al escribir).
  await elegirDias(seccionPlazo(page), '2,5');
  await expect(seccionPlazo(page).locator('#ed-plazo-eleccion-equivalencia')).toHaveText('Equivale a 60 horas.');
  // Punto: el mismo valor. Se guarda oculta: el plazo no corre.
  await diasCampo(seccionPlazo(page)).fill('2.5');
  await expect(seccionPlazo(page).locator('#ed-plazo-eleccion-equivalencia')).toHaveText('Equivale a 60 horas.');
  await editor(page).locator('#editor-guardar').click();
  await expect(resultado(page)).toContainText('Guardado.');
  await expect(resultado(page)).not.toContainText('Atención');
  let d = await leer(p.id);
  expect([d.activo, d.dias_publicacion, d.publicado_hasta]).toEqual([false, 2.5, null]);
  expect(e.cuerpos.at(-1).p_datos.dias_publicacion).toBe(2.5); // un número inequívoco, no el texto escrito
  if (browserName === 'chromium') {
    await page.setViewportSize({ width: 1366, height: 900 });
    await seccionPlazo(page).scrollIntoViewIfNeeded();
    await capturar24(page, '22-plazo-decimal-editor-escritorio.png', '#ed-plazo');
    await page.setViewportSize({ width: 390, height: 844 });
    await seccionPlazo(page).scrollIntoViewIfNeeded();
    await capturar24(page, '23-plazo-decimal-editor-celular.png', '#ed-plazo');
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  // Publicar: 2,5 días = 60 h desde la hora del servidor.
  await editor(page).locator('#editor-publicar').click();
  await expect(resultado(page)).toContainText('Se verá hasta el');
  d = await leer(p.id);
  expect(d.activo).toBe(true);
  expect(cerca(Date.parse(d.publicado_hasta), (await horaServidor()) + 60 * HORA)).toBe(true);
  const hasta = d.publicado_hasta;
  // Releído: el campo muestra «2,5» y su equivalencia (sin avisos de migración).
  await editor(page).getByRole('button', { name: 'Cerrar' }).first().click();
  await abrirEditor(page, 'DECIMAL EDITOR P24');
  await expect(diasCampo(seccionPlazo(page))).toHaveValue('2,5');
  await expect(seccionPlazo(page).locator('#ed-plazo-eleccion-equivalencia')).toHaveText('Equivale a 60 horas.');
  await expect(seccionPlazo(page)).not.toContainText('falta aplicar la migración');
  // Editar (precio) no renueva el plazo.
  await editor(page).getByLabel(/^Precio/).first().fill('160000');
  await editor(page).locator('#editor-guardar').click();
  await expect(resultado(page)).toContainText('Guardado.');
  await expect(resultado(page)).not.toContainText('Atención');
  expect((await leer(p.id)).publicado_hasta).toBe(hasta);
  // Nuevo plazo de 2,25 días (54 h) con la respuesta perdida: se comprueba con su operación, sin repetirla ni extenderla.
  let llamadas = 0;
  await page.route('**/rest/v1/rpc/fn_admin_plazo_producto', async (ruta) => { llamadas += 1; await ruta.fetch(); await ruta.abort('failed'); });
  await elegirDias(seccionPlazo(page), '2,25');
  await expect(seccionPlazo(page).locator('#ed-plazo-eleccion-equivalencia')).toHaveText('Equivale a 54 horas.');
  await seccionPlazo(page).getByRole('button', { name: 'Iniciar un nuevo plazo ahora' }).click();
  await expect(resultado(page)).toContainText('Comprobado con el identificador de esta operación');
  await page.unroute('**/rest/v1/rpc/fn_admin_plazo_producto');
  d = await leer(p.id);
  expect(llamadas).toBe(1);
  expect(d.dias_publicacion).toBe(2.25);
  const srv = await horaServidor();
  expect(cerca(Date.parse(d.publicado_hasta), srv + 54 * HORA)).toBe(true);
  const hasta54 = d.publicado_hasta;
  await expect(resultado(page)).not.toContainText('falta aplicar la migración');
  // Límites: 1 y 365 (enteros) se guardan; el plazo en curso no cambia al guardar.
  for (const limite of ['1', '365']) {
    await elegirDias(seccionPlazo(page), limite);
    await editor(page).locator('#editor-guardar').click();
    await expect(resultado(page)).toContainText('Guardado.');
    d = await leer(p.id);
    expect([d.dias_publicacion, d.publicado_hasta]).toEqual([Number(limite), hasta54]);
  }
  // Ocultación al llegar a la fecha límite (la evalúa el servidor): se ve mientras está vigente y deja de verse al vencer.
  expect(await visibleEnTienda(p.clave_catalogo)).toBe(true);
  await servicio('PATCH', `/rest/v1/productos?id=eq.${p.id}`, { publicado_hasta: new Date((await horaServidor()) - 1000).toISOString() });
  expect(await visibleEnTienda(p.clave_catalogo)).toBe(false);
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('respuesta perdida al guardar un plazo decimal: la lectura confirma sin falsos avisos de migración', async ({ page }) => {
  const p = await crear('DECIMAL CONFIRMA P24', { activo: false, dias: 8 });
  const problemas = await panel(page);
  await abrirEditor(page, 'DECIMAL CONFIRMA P24');
  await expect(diasCampo(seccionPlazo(page))).toHaveValue('8'); // un plazo entero anterior se lee igual
  await page.route('**/rest/v1/rpc/fn_admin_guardar_producto', async (r) => { await r.fetch(); await r.abort('failed'); }, { times: 1 });
  await elegirDias(seccionPlazo(page), '2,25');
  await editor(page).locator('#editor-guardar').click();
  await expect(resultado(page)).toContainText('Guardado (comprobado con el identificador de esta operación).');
  await expect(resultado(page)).not.toContainText('Atención');
  await expect(resultado(page)).not.toContainText('falta aplicar la migración');
  const d = await leer(p.id);
  expect([d.dias_publicacion, d.publicado_hasta, d.activo]).toEqual([2.25, null, false]);
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('servidor que solo admite enteros: lo dice, no envía una fracción como entero y acepta enteros', async ({ page }) => {
  const oculta = await crear('ENTERO OCULTA P24', { activo: false });
  const publicada = await crear('ENTERO PUBLICADA P24', { activo: true, dias: 3, hasta: Date.now() + 50 * HORA });
  // Como un servidor con 20261126010000 pero sin 20261128010000: la comprobación de solo lectura no existe.
  await page.route('**/rest/v1/rpc/fn_plazo_capacidades', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST202","message":"Could not find the function public.fn_plazo_capacidades"}' }));
  let plazoRpc = 0;
  await page.route('**/rest/v1/rpc/fn_admin_plazo_producto', async (r) => { plazoRpc += 1; await r.continue(); });
  const problemas = await panel(page);
  const e = contarEscrituras(page);
  await abrirEditor(page, 'ENTERO OCULTA P24');
  await expect(seccionPlazo(page).locator('.plazo-solo-enteros')).toContainText('solo admite días enteros (falta la migración 20261128010000_plazo_decimal)');
  await elegirDias(seccionPlazo(page), '2,5');
  await editor(page).locator('#editor-guardar').click();
  await expect(editor(page)).toContainText('Este servidor todavía solo admite días enteros: falta aplicar la migración 20261128010000_plazo_decimal.');
  expect(e.guardar).toBe(0);
  await elegirDias(seccionPlazo(page), '3');
  await editor(page).locator('#editor-guardar').click();
  await expect(resultado(page)).toContainText('Guardado.');
  expect((await leer(oculta.id)).dias_publicacion).toBe(3);
  await editor(page).getByRole('button', { name: 'Cerrar' }).first().click();
  // Nuevo plazo con fracción en una publicada: no se envía; su fecha límite no cambia.
  const antes = await leer(publicada.id);
  await abrirEditor(page, 'ENTERO PUBLICADA P24');
  await elegirDias(seccionPlazo(page), '1,5');
  await seccionPlazo(page).getByRole('button', { name: 'Iniciar un nuevo plazo ahora' }).click();
  await expect(resultado(page)).toContainText('solo admite días enteros');
  expect(plazoRpc).toBe(0);
  expect((await leer(publicada.id)).publicado_hasta).toBe(antes.publicado_hasta);
  expect(sinRed(propios(problemas))).toEqual([]);
});

const A = '2026-11-25';
async function completar(f, nombreColor) {
  await color(f, 0).getByRole('textbox', { name: /^Color/ }).fill(nombreColor);
  await elegirCategoria(f, 'URBANAS');
  await color(f, 0).getByLabel(/^Precio de venta/).fill('150000');
}
async function dosFichas(page) {
  const t = chat([{ f: A, h: '10:00:00', t: 'NIKE UNO DECIMAL P24 HOMBRE $100.000\nEU 40 al 42', foto: nombreFoto(1, A, '10:00:00') }, { f: A, h: '11:00:00', t: 'NIKE DOS DECIMAL P24 HOMBRE $100.000\nEU 40 al 42', foto: nombreFoto(2, A, '11:00:00') }]);
  const x = exportacion('plazo-decimal-importador', t, { [nombreFoto(1, A, '10:00:00')]: J[0], [nombreFoto(2, A, '11:00:00')]: J[1] });
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await marcar(page, 2);
  await anadirAlLote(page);
  await irAVista(page, 'lote');
  await expect.poll(() => totalFichas(page)).toBe(2);
  seguirLasVistas(page); // etapa 24: con dos fichas, la que se usa pasa a ser la activa
  await completar(ficha(page, 0), 'GRIS');

  await completar(ficha(page, 1), 'NEGRO');
}

test('importador: días decimales por ficha y en los ajustes (sin tocar lo escrito a mano), borrador y guardado oculto', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await dosFichas(page);
  const [f1, f2] = [ficha(page, 0), ficha(page, 1)];
  await elegirDias(f1, '2,5');
  await expect(f1.getByText('Equivale a 60 horas.')).toBeVisible();
  const ajustes = importador(page).locator('#imp-ajustes');
  await ajustes.locator('summary.importador-ajustes-resumen').click();
  await elegirDias(ajustes, '2,555');
  await ajustes.getByRole('button', { name: /^Aplicar ajustes/ }).click();
  await expect(ajustes).toContainText('como mucho dos decimales');
  await elegirDias(ajustes, '2.25');
  await ajustes.getByRole('button', { name: /^Aplicar ajustes/ }).click();
  await expect(ajustes.locator('#imp-ajustes-estado')).toContainText('duración de la publicación «2,25 días» en 1 ficha');
  await expect(ajustes.locator('#imp-ajustes-estado')).toContainText('1 ficha conserva la duración elegida a mano');
  // Repetir: el mismo resultado, sin acumular.
  await ajustes.getByRole('button', { name: /^Aplicar ajustes/ }).click();
  await expect(ajustes.locator('#imp-ajustes-estado')).toContainText('duración de la publicación «2,25 días» en 1 ficha');
  await expect(diasCampo(f1)).toHaveValue('2,5');
  await expect(diasCampo(f2)).toHaveValue('2,25');
  if (browserName === 'chromium') await capturar24(page, '24-plazo-decimal-ajustes.png', '#imp-lote-plazo');
  // Borrador: lo escrito se conserva tal cual.
  await esperarGuardadoLocal(page);
  await page.waitForTimeout(600);
  await recargar(page, problemas, browserName);
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(importador(page).locator('#importador-resultado')).toContainText('Borrador recuperado');
  await irAVista(page, 'lote');
  await expect(diasCampo(ficha(page, 0))).toHaveValue('2,5');
  await expect(diasCampo(ficha(page, 1))).toHaveValue('2,25');
  // Respaldo: lleva lo escrito tal cual (y el ajuste del lote).
  await importador(page).getByRole('button', { name: /^Borradores/ }).click();
  const borradores = importador(page).locator('#imp-borradores');
  const [descarga] = await Promise.all([page.waitForEvent('download'), borradores.getByRole('button', { name: /^Exportar un respaldo del borrador/ }).click()]);
  const archivo = path.join(DIR24, `plazo-decimal-respaldo-${browserName}.json`);
  await descarga.saveAs(archivo);
  const loteRespaldo = JSON.parse(fs.readFileSync(archivo, 'utf8')).borrador.datos.lote;
  expect(loteRespaldo.fichas.map((f) => f.plazo)).toEqual([{ modo: 'dias', dias: '2,5' }, { modo: 'dias', dias: '2,25' }]);
  expect(loteRespaldo.plazo).toEqual({ modo: 'dias', dias: '2.25' });
  await borradores.getByRole('button', { name: 'Volver al lote abierto' }).click();
  await irAVista(page, 'lote');
  // Guardar como oculto: duración exacta, plazo sin empezar.
  await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
  await expect(ficha(page, 1).locator('.importador-estado')).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  const filas = await servicio('GET', `/rest/v1/productos?select=nombre,activo,dias_publicacion,publicado_hasta&nombre=like.*DECIMAL P24&order=nombre`);
  expect(filas.map((r) => [r.nombre, r.activo, r.dias_publicacion, r.publicado_hasta])).toEqual([['DOS DECIMAL P24', false, 2.25, null], ['UNO DECIMAL P24', false, 2.5, null]]);
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('importador con un servidor que solo admite enteros: una ficha con fracción no se envía', async ({ page }) => {
  await page.route('**/rest/v1/rpc/fn_plazo_capacidades', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST202"}' }));
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  const e = contarEscrituras(page);
  await dosFichas(page);
  await elegirDias(ficha(page, 0), '2,5');
  await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
  // La ficha con fracción queda marcada con la explicación y no se envía; la otra (sin duración) sí se guarda.
  await expect(importador(page).locator('#importador-resultado')).toContainText('1 tenía datos por corregir y no se envió', { timeout: 60000 });
  await expect(ficha(page, 0)).toContainText('Este servidor todavía solo admite días enteros: falta aplicar la migración 20261128010000_plazo_decimal.');
  expect(e.cuerpos.map((c) => c.p_datos?.nombre)).toEqual(['DOS DECIMAL P24']);
  expect(e.cuerpos.every((c) => !('dias_publicacion' in c.p_datos))).toBe(true); // ninguna fracción enviada como entero
  expect(sinRed(propios(problemas))).toEqual([]);
});

test('productos existentes: su plazo entero y su fecha límite no cambian al abrirlos, editarlos o guardarlos', async ({ page }) => {
  const hasta = Date.now() + 50 * HORA;
  const p = await crear('EXISTENTE ENTERO P24', { activo: true, dias: 3, hasta });
  const antes = await leer(p.id);
  const problemas = await panel(page);
  await expect(tarjeta(page, 'EXISTENTE ENTERO P24').locator('.producto-plazo')).toContainText('quedan 2 días');
  await abrirEditor(page, 'EXISTENTE ENTERO P24');
  await expect(diasCampo(seccionPlazo(page))).toHaveValue('3');
  await expect(seccionPlazo(page).locator('#ed-plazo-eleccion-equivalencia')).toHaveText('');
  await editor(page).getByLabel(/^Precio/).first().fill('155000');
  await editor(page).locator('#editor-guardar').click();
  await expect(resultado(page)).toContainText('Guardado.');
  const d = await leer(p.id);
  expect([d.dias_publicacion, d.publicado_hasta, d.activo]).toEqual([3, antes.publicado_hasta, true]);
  expect(sinRed(propios(problemas))).toEqual([]);
});
