// @ts-check
/* Etapa 24 · Respaldo de las equivalencias cuando NO se pueden leer las de este navegador.
 * Una lectura fallida no es «cero equivalencias»: ni se exporta un respaldo incompleto anunciado como correcto, ni se
 * importa comparando con una lista vacía o anterior (eso sustituía reglas locales sin ofrecer conservarlas).
 * El fallo se simula sustituyendo leerModelos() del almacén local; guardarMemoria() y guardarModelos() se cuentan.
 * SOLO contra el entorno aislado (8770, Supabase LOCAL); aquí no se guarda nada en Supabase. Datos ficticios « P24».
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, limpiar24, DIR24, propios, novedades, abrirLoteNuevo, recargar
} from './ayudas24.js';

test.setTimeout(180000);
test.use({ actionTimeout: 20000 });

let admin;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24f-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });

const PROV = 'prov:11111111-1111-4111-8111-111111111111';
const PROVEEDOR = { id: PROV, nombre: 'Proveedor Uno P24', creado: '2026-11-20T10:00:00.000Z' };
const nombre = (modelo, publico = 'hombre') => ({ marca: 'Nike', modelo, publico });
// Una regla y otras versiones con el MISMO identificador (otro nombre principal).
const LOCAL = { id: 'm-1', proveedor: PROV, principal: nombre('JORDAN RETRO 1 P24'), alternativas: [nombre('RETRO 1 P24')], creado: '2026-11-20T10:00:00.000Z', revisado: '2026-11-20T10:00:00.000Z' };
const LOCAL2 = { ...LOCAL, principal: nombre('AIR JORDAN 1 P24'), alternativas: [nombre('RETRO 1 P24')], revisado: '2026-11-21T10:00:00.000Z' };
const ARCHIVO = { ...LOCAL, principal: nombre('RETRO 1 P24'), alternativas: [nombre('JORDAN RETRO 1 P24')], revisado: '2026-11-22T10:00:00.000Z' };
const RELACION = { id: 'x', proveedor: PROV, tipo: 'archivo', exacta: 'a'.repeat(64), estado: 'por-vincular', etiqueta: { marca: 'NIKE', modelo: 'RETRO P24' }, origen: {}, creado: '2026-11-20T10:00:00.000Z', actualizado: '2026-11-20T10:00:00.000Z' };
const PIE = '#importador-resultado';

const ambito = (page) => page.evaluate(() => ({ proyecto: window.GamaTallaPanel.configuracion().url, usuario: window.GamaTallaPanel.usuario().id }));
// Escribe en el almacén local REAL (no avisa a la página: lo que tenga en memoria no se entera).
const sembrar = (page, { memoria = null, modelos = null, quitar = [] }) => page.evaluate(async ([m, md, q]) => {
  const B = /** @type {any} */ (window).borradoresReales || window.GamaTallaBorradores;
  const a = `${window.GamaTallaPanel.configuracion().url}|${window.GamaTallaPanel.usuario().id}`;
  if (m) await B.guardarMemoria(a, m);
  if (md || q.length) await B.guardarModelos(a, { poner: md || [], quitar: q });
}, [memoria, modelos, quitar]);
const modelosIdb = (page) => page.evaluate(async () => {
  const B = /** @type {any} */ (window).borradoresReales || window.GamaTallaBorradores;
  const a = `${window.GamaTallaPanel.configuracion().url}|${window.GamaTallaPanel.usuario().id}`;
  return (await B.leerModelos(a)).map((e) => ({ id: e.id, principal: e.principal.modelo }));
});
// La lectura de equivalencias falla; las escrituras de la memoria y de las equivalencias se cuentan.
const romperLectura = (page) => page.evaluate(() => {
  const w = /** @type {any} */ (window);
  w.borradoresReales = w.borradoresReales || window.GamaTallaBorradores;
  const R = w.borradoresReales;
  w.escrituras = w.escrituras || { memoria: 0, modelos: 0 };
  w.leer = { falla: true };
  window.GamaTallaBorradores = { ...R,
    leerModelos: async (...a) => { if (w.leer.falla) throw new DOMException('Lectura simulada fallida', 'UnknownError'); return R.leerModelos(...a); },
    guardarMemoria: async (...a) => { w.escrituras.memoria += 1; return R.guardarMemoria(...a); },
    guardarModelos: async (...a) => { w.escrituras.modelos += 1; return R.guardarModelos(...a); } };
});
const repararLectura = (page) => page.evaluate(() => { /** @type {any} */ (window).leer.falla = false; });
const escrituras = (page) => page.evaluate(() => /** @type {any} */ (window).escrituras || { memoria: 0, modelos: 0 });
// Memoria de inventario (archivo) del mismo proyecto y usuario.
async function archivoMemoria(page, nombreArchivo, extra) {
  const a = await ambito(page);
  const ruta = path.join(DIR24, nombreArchivo);
  fs.mkdirSync(DIR24, { recursive: true });
  fs.writeFileSync(ruta, JSON.stringify({ formato: 'gama-talla/memoria-inventario', version: 1, exportado: '2026-11-22T10:00:00.000Z', ambito: a, proveedores: [PROVEEDOR], asociaciones: [], historial: [], ...extra }));
  return ruta;
}
async function abrirMemoria(page) {
  await abrirLoteNuevo(page);
  await importador(page).locator('#imp-nov-abrir').click();
  const caja = novedades(page).locator('#imp-memoria');
  await caja.locator('summary').click();
  await expect(caja.getByRole('button', { name: 'Exportar memoria' })).toBeVisible();
  return caja;
}
function contarDescargas(page) {
  const d = { n: 0, ultima: null };
  page.on('download', (x) => { d.n += 1; d.ultima = x; });
  return d;
}
const ruido = (l) => propios(l).filter((x) => !/stylesheet because its hash/.test(x));
const IMPORTAR = { name: 'Importar', exact: true };

test('exportar con la lectura fallida y la caché VACÍA: ni descarga ni aviso de éxito; al recuperarla, el respaldo lleva la regla', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin);
  // La memoria tiene una relación (se puede exportar) y todavía ninguna equivalencia.
  await sembrar(page, { memoria: { proveedores: [PROVEEDOR], asociaciones: [RELACION] } });
  await recargar(page, problemas, browserName);
  const caja = await abrirMemoria(page);
  // El almacén tiene una equivalencia que la página no ha leído; la lectura falla.
  await sembrar(page, { modelos: [LOCAL] });
  await romperLectura(page);
  const d = contarDescargas(page);
  await caja.getByRole('button', { name: 'Exportar memoria' }).click();
  await expect(importador(page).locator(PIE)).toContainText('No se exportó la memoria: no pudimos leer las equivalencias de nombres de modelos de este navegador');
  await expect(importador(page).locator(PIE)).not.toContainText('Memoria exportada');
  await expect(caja.locator('#imp-memoria-modelos-fallo')).toBeVisible();
  await page.waitForTimeout(800);
  expect(d.n).toBe(0);
  // Recuperada la lectura: se exporta con la regla.
  await repararLectura(page);
  const [descarga] = await Promise.all([page.waitForEvent('download'), caja.getByRole('button', { name: 'Exportar memoria' }).click()]);
  const json = JSON.parse(fs.readFileSync(await descarga.path(), 'utf8'));
  expect(json.modelos.map((e) => [e.id, e.principal.modelo])).toEqual([['m-1', 'JORDAN RETRO 1 P24']]);
  await expect(importador(page).locator(PIE)).toContainText('Memoria exportada (relaciones, historial y 1 equivalencia de nombres');
  await expect(caja.locator('#imp-memoria-modelos-fallo')).toHaveCount(0);
  expect(ruido(problemas)).toEqual([]);
});

test('exportar con la lectura fallida y una caché ANTERIOR: no se descarga la lista vieja', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin);
  await sembrar(page, { memoria: { proveedores: [PROVEEDOR], asociaciones: [RELACION] }, modelos: [LOCAL] });
  await recargar(page, problemas, browserName);
  const caja = await abrirMemoria(page); // la página ya tiene leída la versión 1
  await sembrar(page, { modelos: [LOCAL2] }); // ahora el almacén tiene la versión 2
  await romperLectura(page);
  const d = contarDescargas(page);
  await caja.getByRole('button', { name: 'Exportar memoria' }).click();
  await expect(importador(page).locator(PIE)).toContainText('No se exportó la memoria');
  await page.waitForTimeout(800);
  expect(d.n).toBe(0);
  await repararLectura(page);
  const [descarga] = await Promise.all([page.waitForEvent('download'), caja.getByRole('button', { name: 'Exportar memoria' }).click()]);
  const json = JSON.parse(fs.readFileSync(await descarga.path(), 'utf8'));
  expect(json.modelos.map((e) => e.principal.modelo)).toEqual(['AIR JORDAN 1 P24']);
  expect(ruido(problemas)).toEqual([]);
});

test('importar con la lectura fallida y la caché VACÍA: ninguna escritura; al recuperarla aparece el conflicto, se conserva por defecto y solo se sustituye eligiéndolo', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin);
  await sembrar(page, { memoria: { proveedores: [PROVEEDOR] } });
  await recargar(page, problemas, browserName);
  const caja = await abrirMemoria(page);
  await sembrar(page, { modelos: [LOCAL] }); // existe, pero la página no lo sabe
  await romperLectura(page);
  const archivo = await archivoMemoria(page, 'memoria-version-distinta.json', { modelos: [ARCHIVO] });
  await caja.locator('#imp-memoria-archivo').setInputFiles(archivo);
  const revision = caja.locator('#imp-memoria-importada');
  await expect(revision.locator('#imp-memoria-modelos')).toHaveText('El archivo trae 1 equivalencia de nombres de modelos, pero no pudimos leer las equivalencias de nombres de modelos de este navegador: no se pueden comparar. No se importa nada hasta comprobarlas; el archivo sigue elegido.');
  await expect(revision).not.toContainText('1 nuevas');
  await expect(revision.getByRole('button', IMPORTAR)).toHaveAttribute('aria-disabled', 'true');
  await revision.getByRole('button', IMPORTAR).click({ force: true }); // desactivado: no hace nada
  // Sigue fallando: se conserva el archivo, sin escribir nada.
  await revision.getByRole('button', { name: 'Volver a comprobar' }).click();
  await expect(importador(page).locator(PIE)).toContainText('Sigue sin poderse comprobar');
  await expect(revision).toBeVisible();
  expect(await escrituras(page)).toEqual({ memoria: 0, modelos: 0 });
  expect(await modelosIdb(page)).toEqual([{ id: 'm-1', principal: 'JORDAN RETRO 1 P24' }]);
  // Se recupera: aparece el conflicto REAL; por defecto se conserva la regla local.
  await repararLectura(page);
  await revision.getByRole('button', { name: 'Volver a comprobar' }).click();
  await expect(revision.locator('#imp-memoria-modelos')).toContainText('0 nuevas · 0 ya están · 1 en conflicto · 0 contradictorias');
  await expect(revision).toContainText('En este navegador: «NIKE JORDAN RETRO 1 P24 · Hombre» = «NIKE RETRO 1 P24 · Hombre». En el archivo: «NIKE RETRO 1 P24 · Hombre» = «NIKE JORDAN RETRO 1 P24 · Hombre»');
  await expect(revision.getByRole('button', { name: 'Conservar la de este navegador' })).toHaveAttribute('aria-pressed', 'true');
  await revision.getByRole('button', IMPORTAR).click();
  await expect(importador(page).locator(PIE)).toContainText('Memoria importada');
  expect((await escrituras(page)).modelos).toBe(0);
  expect(await modelosIdb(page)).toEqual([{ id: 'm-1', principal: 'JORDAN RETRO 1 P24' }]);
  // Solo eligiéndolo expresamente se sustituye.
  await caja.locator('#imp-memoria-archivo').setInputFiles(archivo);
  await revision.getByRole('button', { name: 'Usar la del archivo' }).click();
  await expect(revision.getByRole('button', { name: 'Usar la del archivo' })).toHaveAttribute('aria-pressed', 'true');
  await revision.getByRole('button', IMPORTAR).click();
  await expect.poll(() => modelosIdb(page)).toEqual([{ id: 'm-1', principal: 'RETRO 1 P24' }]);
  expect(ruido(problemas)).toEqual([]);
});

test('importar con la lectura fallida y una caché ANTERIOR, o si falla después de la revisión: ninguna escritura; se compara con lo de ahora', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin);
  await sembrar(page, { memoria: { proveedores: [PROVEEDOR] }, modelos: [LOCAL] });
  await recargar(page, problemas, browserName);
  const caja = await abrirMemoria(page); // caché: versión 1
  await sembrar(page, { modelos: [LOCAL2] }); // almacén: versión 2
  await romperLectura(page);
  const archivo = await archivoMemoria(page, 'memoria-cache-anterior.json', { modelos: [ARCHIVO] });
  await caja.locator('#imp-memoria-archivo').setInputFiles(archivo);
  const revision = caja.locator('#imp-memoria-importada');
  await expect(revision.locator('#imp-memoria-modelos')).toContainText('no se pueden comparar');
  await expect(revision).not.toContainText('JORDAN RETRO 1 P24 · Hombre» = «NIKE RETRO 1 P24'); // nada de la versión 1 en caché
  expect(await escrituras(page)).toEqual({ memoria: 0, modelos: 0 });
  // Recuperada: el conflicto es con la versión 2 (la real).
  await repararLectura(page);
  await revision.getByRole('button', { name: 'Volver a comprobar' }).click();
  await expect(revision).toContainText('En este navegador: «NIKE AIR JORDAN 1 P24 · Hombre»');
  await revision.getByRole('button', { name: 'Usar la del archivo' }).click();
  // La lectura vuelve a fallar ENTRE la revisión y «Importar»: se detiene antes de escribir y conserva la elección.
  await page.evaluate(() => { /** @type {any} */ (window).leer.falla = true; });
  await revision.getByRole('button', IMPORTAR).click();
  await expect(importador(page).locator(PIE)).toContainText('No se importó nada: no pudimos leer las equivalencias de nombres de modelos de este navegador');
  expect(await escrituras(page)).toEqual({ memoria: 0, modelos: 0 });
  expect(await modelosIdb(page)).toEqual([{ id: 'm-1', principal: 'AIR JORDAN 1 P24' }]);
  // Y si cambian las de este navegador después de la revisión: se vuelve a presentar, sin importar.
  await repararLectura(page);
  await revision.getByRole('button', { name: 'Volver a comprobar' }).click();
  await expect(revision.getByRole('button', { name: 'Usar la del archivo' })).toHaveAttribute('aria-pressed', 'true');
  await sembrar(page, { modelos: [{ ...LOCAL, revisado: '2026-11-23T10:00:00.000Z' }] });
  await revision.getByRole('button', IMPORTAR).click();
  await expect(importador(page).locator(PIE)).toContainText('las equivalencias de este navegador no son las de la revisión');
  await expect(revision).toContainText('En este navegador: «NIKE JORDAN RETRO 1 P24 · Hombre»');
  await expect(revision.getByRole('button', { name: 'Conservar la de este navegador' })).toHaveAttribute('aria-pressed', 'true');
  expect(await escrituras(page)).toEqual({ memoria: 0, modelos: 0 });
  expect(ruido(problemas)).toEqual([]);
});

test('compatibilidad: lectura correcta y VACÍA (navegador limpio) y memoria anterior sin «modelos», también con la lectura fallida', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin);
  const caja = await abrirMemoria(page);
  // Navegador limpio: la lectura devuelve una lista vacía sin error → una regla del archivo es nueva y se importa.
  const nueva = await archivoMemoria(page, 'memoria-nueva.json', { modelos: [LOCAL] });
  await caja.locator('#imp-memoria-archivo').setInputFiles(nueva);
  await expect(caja.locator('#imp-memoria-modelos')).toContainText('1 nuevas · 0 ya están · 0 en conflicto');
  await caja.getByRole('button', IMPORTAR).click();
  await expect(importador(page).locator(PIE)).toContainText('y 1 equivalencia de nombres. El catálogo no cambió.');
  expect(await modelosIdb(page)).toEqual([{ id: 'm-1', principal: 'JORDAN RETRO 1 P24' }]);
  // Memoria anterior (sin «modelos»): se importa igual, aunque la lectura de equivalencias falle (no hay nada que comparar).
  await romperLectura(page);
  const anterior = await archivoMemoria(page, 'memoria-anterior.json', { asociaciones: [RELACION] });
  await caja.locator('#imp-memoria-archivo').setInputFiles(anterior);
  await expect(caja.locator('#imp-memoria-importada')).toContainText('El archivo no trae equivalencias de nombres de modelos');
  await caja.getByRole('button', IMPORTAR).click();
  await expect(importador(page).locator(PIE)).toContainText('Memoria importada: 1 relación');
  expect(await escrituras(page)).toEqual({ memoria: 1, modelos: 0 });
  expect(await modelosIdb(page)).toEqual([{ id: 'm-1', principal: 'JORDAN RETRO 1 P24' }]);
  expect(ruido(problemas)).toEqual([]);
});
