// @ts-check
/* Etapa 24 · Públicos incompatibles en la agrupación por modelo y respaldo de las equivalencias de nombres.
 *  - Una publicación SIN público no puede servir de puente para juntar Hombre, Dama o Unisex (ni al proponer, ni al
 *    ejecutar una propuesta pintada antes, ni con decisiones o equivalencias antiguas).
 *  - Las equivalencias viajan en la exportación de la memoria y se recuperan en un navegador limpio, por proveedor.
 * SOLO contra el entorno aislado (8770, Supabase LOCAL); aquí no se guarda nada en Supabase. Datos ficticios « P24».
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
totalFichas, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion, DIR24,
  seccion, verVista, casilla, cargarChat, avanceChat, contarEscrituras, propios, elegirProveedor, novedades, abrirLoteNuevo, memoria, radioPublico
} from './ayudas24.js';

test.setTimeout(300000);
test.use({ actionTimeout: 20000 });

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24p-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(24); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const D = '2026-11-23';
const hora = (i) => `10:${String(i).padStart(2, '0')}:00`;
const NOMBRE = { HOMBRE: 'Hombre', DAMA: 'Dama', UNISEX: 'Unisex' };
// Publicaciones «NIKE RETRO 1 P24 <público>» (vacío = sin público), cada una con su foto.
function exportacionPublicos(nombre, publicos, base = 0) {
  const archivos = {};
  const mensajes = publicos.map((p, i) => {
    const f = nombreFoto(7500 + base + i, D, hora(base + i));
    archivos[f] = J[(base + i) % 24];
    return { f: D, h: hora(base + i), t: `NIKE RETRO 1 P24${p ? ` ${p}` : ''}\nTALLA 40 AL 44\n$100.000`, foto: f };
  });
  return exportacion(nombre, chat(mensajes), archivos).zip;
}
const modelos = (page) => seccion(page).locator('#imp-chat-modelos');
const modelo = (page, nombre) => modelos(page).locator('.importador-chat-modelo').filter({ has: page.getByRole('heading', { level: 5, name: nombre, exact: true }) });
const propuestas = (page) => modelos(page).locator('.importador-chat-modelo').filter({ has: page.getByRole('heading', { level: 5, name: /^¿Mismo modelo\?/ }) });
const propuestaCon = (page, texto) => propuestas(page).filter({ hasText: texto });
const barra = (page) => importador(page).locator('#imp-chat-barra');
const pub = (page, n) => seccion(page).locator('.importador-chat-grupo').filter({ has: page.getByRole('heading', { level: 4, name: new RegExp(`^Publicación ${n} ·`) }) });
const nombre = (p) => `NIKE · RETRO 1 P24${p ? ` · ${NOMBRE[p]}` : ''}`;
// Un botón de una propuesta pintada ANTES (el estado cambió después): se pulsa tal cual llegaría desde la página.
const pulsarPropuestaAntigua = (page, id) => page.evaluate((x) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.imp = 'chat-modelo-unir';
  b.dataset.propuesta = x;
  document.getElementById('imp-chat').append(b);
  b.click();
  b.remove();
}, id);
const ruido = (l) => propios(l).filter((x) => !/stylesheet because its hash/.test(x));

for (const [x, y] of [['HOMBRE', 'DAMA'], ['HOMBRE', 'UNISEX'], ['DAMA', 'UNISEX']]) {
  test(`una publicación sin público no junta ${NOMBRE[x]} y ${NOMBRE[y]}: ni se propone ni se ejecuta una propuesta antigua`, async ({ page }) => {
    const problemas = await entrarAlPanel(page, admin);
    await cargarChat(page, exportacionPublicos(`publicos-${x}-${y}`, ['', x, y]));
    await verVista(page, 'Todas');
    // Al principio: la sin público se propone con cada una; las de público conocido distinto, nunca entre sí.
    await expect(propuestas(page)).toHaveCount(2);
    await expect(propuestaCon(page, `«${nombre(x)}» (1 publicación) y «${nombre(y)}»`)).toHaveCount(0);
    // Se une la sin público con la primera: el nombre principal solo puede ser el del público que ya se sabe.
    const p12 = propuestaCon(page, `«${nombre(x)}»`);
    await expect.soft(p12.getByRole('radio')).toHaveCount(1);
    // Se elige expresamente el nombre con público (el caso reportado: aun así, después se proponía juntar con el otro).
    await p12.getByRole('radio', { name: nombre(x) }).check();
    await p12.getByRole('button', { name: 'Unir: es el mismo modelo' }).click();
    await expect(modelo(page, nombre(x)).locator('.importador-chat-modelo-cuenta')).toHaveText('2 publicaciones → 1 ficha con 2 colores propuestos · 2 fotos');
    // El grupo ya es de un público: no se propone juntarlo con el otro (aunque su primera publicación no lo diga).
    await expect(propuestas(page)).toHaveCount(0);
    await expect(pub(page, 3)).not.toContainText('Agrupada por modelo');
    // Y una propuesta pintada antes (la 1 con la 3) ya no se ejecuta.
    await pulsarPropuestaAntigua(page, 'g1~g3');
    await expect(barra(page)).toContainText('Esa propuesta ya no está disponible');
    await expect(modelo(page, nombre(x)).locator('.importador-chat-modelo-cuenta')).toHaveText('2 publicaciones → 1 ficha con 2 colores propuestos · 2 fotos');
    // Al añadir: dos zapatillas, cada una con su público.
    await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
    await importador(page).locator('#imp-chat-anadir-seleccion').click();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
    await expect.poll(() => totalFichas(page)).toBe(2);
    await expect(ficha(page, 0).locator('.importador-color')).toHaveCount(2);
    await expect(radioPublico(ficha(page, 0), NOMBRE[x])).toBeChecked();
    await expect(radioPublico(ficha(page, 1), NOMBRE[y])).toBeChecked();
    expect(ruido(problemas)).toEqual([]);
  });
}

test('una unión válida con el público al principio desconocido: una ficha de Hombre, sin imponerlo a otras publicaciones', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin);
  await cargarChat(page, exportacionPublicos('publicos-valida', ['', 'HOMBRE', '']));
  await verVista(page, 'Todas');
  await propuestaCon(page, '(1 publicación) y «NIKE · RETRO 1 P24 · Hombre»').first().getByRole('button', { name: 'Unir: es el mismo modelo' }).click();
  // La tercera (sin público) se sigue proponiendo con el grupo de Hombre: se confirma, no se impone.
  await expect(propuestas(page)).toHaveCount(1);
  await propuestas(page).getByRole('button', { name: 'Unir: es el mismo modelo' }).click();
  await expect(modelo(page, nombre('HOMBRE')).locator('.importador-chat-modelo-cuenta')).toHaveText('3 publicaciones → 1 ficha con 3 colores propuestos · 3 fotos');
  await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
  await importador(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(ficha(page, 0).locator('.importador-color')).toHaveCount(3);
  await expect(radioPublico(ficha(page, 0), 'Hombre')).toBeChecked();
  expect(ruido(problemas)).toEqual([]);
});

test('decisiones antiguas contradictorias: una unión recuperada de un respaldo no se aplica y se revisa; las fichas no cambian', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin);
  const zip = exportacionPublicos('publicos-antiguas', ['', 'HOMBRE', 'DAMA'], 10);
  await cargarChat(page, zip);
  await verVista(page, 'Todas');
  await propuestaCon(page, '«NIKE · RETRO 1 P24 · Hombre»').getByRole('button', { name: 'Unir: es el mismo modelo' }).click();
  // La 1 se añade sola (su ficha queda en el lote tal cual).
  await casilla(pub(page, 1), 'Seleccionar').check();
  await importador(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect.poll(() => totalFichas(page)).toBe(1);
  await page.waitForTimeout(800);
  // Respaldo con una unión antigua que junta las tres (Hombre y Dama).
  await importador(page).locator('#importador-ver-borradores').click();
  const [descarga] = await Promise.all([page.waitForEvent('download'), importador(page).getByRole('button', { name: /^Exportar un respaldo del borrador/ }).first().click()]);
  const json = JSON.parse(fs.readFileSync(await descarga.path(), 'utf8'));
  const cambiar = (o) => {
    if (typeof o === 'string' && o.includes('"uniones"')) { const v = JSON.parse(o); cambiar(v); return JSON.stringify(v); }
    if (o && typeof o === 'object') for (const k of Object.keys(o)) {
      if (k === 'agrupacion' && o[k] && Array.isArray(o[k].uniones)) o[k].uniones = [...o[k].uniones, { ids: ['g1', 'g2', 'g3'], principal: { marca: 'Nike', modelo: 'RETRO 1 P24', publico: 'dama' }, motivo: 'antigua' }];
      else o[k] = cambiar(o[k]);
    }
    return o;
  };
  cambiar(json);
  expect(JSON.stringify(json)).toContain('antigua');
  json.borrador.id = '77777777-7777-4777-8777-777777777777';
  const archivo = path.join(DIR24, 'respaldo-union-antigua.json');
  fs.writeFileSync(archivo, JSON.stringify(json));
  await page.waitForTimeout(500);
  await importador(page).locator('#imp-respaldo-archivo').setInputFiles(archivo);
  await expect(importador(page).locator('#imp-borradores-aviso')).toContainText('Respaldo importado');
  await importador(page).locator('[data-borrador="77777777-7777-4777-8777-777777777777"]').getByRole('button', { name: /^Continuar/ }).click();
  await cargarChat(page, zip);
  await verVista(page, 'Todas');
  const aviso = modelos(page).locator('#imp-chat-contradicciones');
  await expect(aviso).toContainText('No se aplica una unión confirmada antes (publicaciones 1, 2, 3): juntaría públicos distintos (Hombre y Dama)');
  // La unión válida (1 + 2, Hombre) sigue; la 3 (Dama) queda aparte.
  await expect(modelo(page, nombre('HOMBRE')).locator('.importador-chat-modelo-cuenta')).toContainText('2 publicaciones → 1 ficha');
  await expect(pub(page, 3)).not.toContainText('Agrupada por modelo');
  // La ficha ya creada no se toca para «repararla».
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(radioPublico(ficha(page, 0), 'Hombre')).toBeChecked();
  await aviso.getByRole('button', { name: 'Quitar esa unión' }).click();
  await expect(modelos(page).locator('#imp-chat-contradicciones')).toHaveCount(0);
  expect(ruido(problemas)).toEqual([]);
});

test('equivalencias contradictorias o con nombres sin público: se señalan y no se aplican solas', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin);
  await abrirLoteNuevo(page);
  await importador(page).locator('#imp-nov-abrir').click();
  await elegirProveedor(page, 'Proveedor Tres P24');
  // Reglas antiguas escritas directamente en este navegador (como las dejaría una versión anterior).
  await page.evaluate(async () => {
    const B = window.GamaTallaBorradores;
    const db = await B.abrirBase();
    const prov = await new Promise((ok) => { const r = db.transaction('proveedores').objectStore('proveedores').getAll(); r.onsuccess = () => ok(r.result.map((x) => x.dato).find((p) => p.nombre === 'Proveedor Tres P24')); });
    const ambito = `${window.GamaTallaPanel.configuracion().url}|${window.GamaTallaPanel.usuario().id}`;
    await B.guardarModelos(ambito, { poner: [
      { id: 'm-contra', proveedor: prov.id, principal: { marca: 'Nike', modelo: 'RETRO 1 P24', publico: 'hombre' }, alternativas: [{ marca: 'Nike', modelo: 'RETRO 1 P24', publico: 'dama' }] },
      { id: 'm-sinpub', proveedor: prov.id, principal: { marca: 'Nike', modelo: 'JORDAN RETRO 1 P24', publico: 'hombre' }, alternativas: [{ marca: 'Nike', modelo: 'RETRO 1 P24', publico: '' }] }
    ] });
  });
  await cargarChat(page, exportacionPublicos('publicos-reglas', ['HOMBRE', 'DAMA', ''], 20));
  await verVista(page, 'Todas');
  // Hombre y Dama siguen aparte (la regla contradictoria no se aplica); la sin público no pasa sola a Hombre.
  await expect(modelos(page).locator('.importador-chat-modelo-cuenta')).toHaveCount(0);
  await expect(propuestas(page)).toHaveCount(2);
  const panel = modelos(page).locator('#imp-chat-equivalencias');
  await panel.locator('summary').click();
  await expect(panel).toContainText('Mezcla públicos distintos (Hombre y Dama): no se aplica.');
  await expect(panel).toContainText('«NIKE · RETRO 1 P24» no dice el público: no se usa para agrupar solo');
  expect(ruido(problemas)).toEqual([]);
});

// ------------------------------------------------------------------ respaldo de las equivalencias con la memoria
test('las equivalencias se exportan con la memoria y se recuperan en un navegador limpio, solo para su proveedor', async ({ page, browser }) => {
  const problemas = await entrarAlPanel(page, admin);
  const e1 = contarEscrituras(page);
  const parecidos = (nombre, base) => {
    const archivos = {};
    const mensajes = [['NIKE RETRO 1 P24 HOMBRE', '100.000'], ['NIKE JORDAN RETRO 1 P24 HOMBRE', '95.000']].map(([m, p], i) => {
      const f = nombreFoto(7600 + base + i, D, hora(30 + base + i));
      archivos[f] = J[(base + i) % 24];
      return { f: D, h: hora(30 + base + i), t: `${m}\nTALLA 40 AL 44\n$${p}`, foto: f };
    });
    return exportacion(nombre, chat(mensajes), archivos).zip;
  };
  await abrirLoteNuevo(page);
  await importador(page).locator('#imp-nov-abrir').click();
  await elegirProveedor(page, 'Proveedor Dos P24');
  await elegirProveedor(page, 'Proveedor Uno P24');
  await cargarChat(page, parecidos('memoria-eq-1', 0));
  await verVista(page, 'Todas');
  await propuestas(page).getByRole('radio', { name: 'NIKE · JORDAN RETRO 1 P24 · Hombre' }).check();
  await propuestas(page).getByRole('button', { name: 'Unir: es el mismo modelo' }).click();
  await expect(barra(page)).toContainText('Equivalencia recordada para «Proveedor Uno P24»');
  // Exportar la memoria: lleva la equivalencia con su proveedor estable.
  const caja = novedades(page).locator('#imp-memoria');
  await caja.locator('summary').click();
  const [descarga] = await Promise.all([page.waitForEvent('download'), caja.getByRole('button', { name: 'Exportar memoria' }).click()]);
  const archivo = path.join(DIR24, 'memoria-equivalencias.json');
  await descarga.saveAs(archivo);
  const json = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  const uno = json.proveedores.find((p) => p.nombre === 'Proveedor Uno P24');
  expect(json.modelos).toHaveLength(1);
  expect(json.modelos[0]).toMatchObject({ proveedor: uno.id, principal: { modelo: 'JORDAN RETRO 1 P24', publico: 'hombre' }, alternativas: [{ modelo: 'RETRO 1 P24', publico: 'hombre' }] });
  expect([e1.guardar, e1.subir]).toEqual([0, 0]);

  // Navegador LIMPIO (otro contexto: sin IndexedDB): mismo usuario y proyecto.
  const contexto = await browser.newContext();
  const limpia = await contexto.newPage();
  const problemas2 = await entrarAlPanel(limpia, admin);
  const e2 = contarEscrituras(limpia);
  expect((await memoria(limpia)).proveedores).toHaveLength(0);
  await abrirLoteNuevo(limpia);
  await importador(limpia).locator('#imp-nov-abrir').click();
  const caja2 = novedades(limpia).locator('#imp-memoria');
  await caja2.locator('summary').click();
  // Una memoria ANTERIOR (sin «modelos») se sigue importando, sin equivalencias.
  const anterior = path.join(DIR24, 'memoria-sin-equivalencias.json');
  const { modelos: _sin, ...sinModelos } = json;
  fs.writeFileSync(anterior, JSON.stringify(sinModelos));
  await caja2.locator('#imp-memoria-archivo').setInputFiles(anterior);
  await expect(caja2.locator('#imp-memoria-importada')).toContainText('El archivo no trae equivalencias de nombres de modelos');
  await caja2.getByRole('button', { name: 'Cancelar' }).click();
  // La memoria con equivalencias: se revisa antes de importar (1 nueva, de su proveedor).
  await caja2.locator('#imp-memoria-archivo').setInputFiles(archivo);
  await expect(caja2.locator('#imp-memoria-modelos')).toHaveText('Equivalencias de nombres de modelos: 1 nuevas · 0 ya están · 0 en conflicto · 0 contradictorias (no se importan). Cada una es de su proveedor; no cambian el catálogo, las fichas ni las relaciones de fotos.');
  await expect(caja2.locator('#imp-memoria-importada')).toContainText('Nueva · Proveedor Uno P24: «NIKE JORDAN RETRO 1 P24 · Hombre» = «NIKE RETRO 1 P24 · Hombre»');
  await caja2.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(importador(limpia).locator('#importador-resultado')).toContainText('y 1 equivalencia de nombres. El catálogo no cambió.');
  const tras = await memoria(limpia);
  expect([tras.asociaciones.length, tras.historial.length]).toEqual([0, 0]);
  // Funciona para su proveedor: se agrupa sola (B) en una revisión nueva…
  await elegirProveedor(limpia, 'Proveedor Uno P24');
  await cargarChat(limpia, parecidos('memoria-eq-2', 4));
  await verVista(limpia, 'Todas');
  await expect(modelo(limpia, 'NIKE · JORDAN RETRO 1 P24 · Hombre')).toContainText('Equivalencia confirmada para este proveedor');
  await expect(propuestas(limpia)).toHaveCount(0);
  // …y no para otro proveedor, aunque se llame parecido.
  await elegirProveedor(limpia, 'Proveedor Dos P24');
  await expect(propuestas(limpia)).toHaveCount(1);
  await expect(modelos(limpia).locator('.importador-chat-modelo-cuenta')).toHaveCount(0);

  // Otro archivo con una regla distinta para los mismos nombres: conflicto explícito (por defecto se conserva la local).
  const otro = path.join(DIR24, 'memoria-conflicto.json');
  fs.writeFileSync(otro, JSON.stringify({ ...json, modelos: [
    { ...json.modelos[0], id: 'm-archivo', principal: { marca: 'Nike', modelo: 'RETRO 1 P24', publico: 'hombre' }, alternativas: [{ marca: 'Nike', modelo: 'JORDAN RETRO 1 P24', publico: 'hombre' }] },
    { ...json.modelos[0], id: 'm-mala', principal: { marca: 'Nike', modelo: 'CORTEZ P24', publico: 'hombre' }, alternativas: [{ marca: 'Nike', modelo: 'CORTEZ P24', publico: 'dama' }] }
  ] }));
  await caja2.locator('#imp-memoria-archivo').setInputFiles(otro);
  await expect(caja2.locator('#imp-memoria-modelos')).toContainText('0 nuevas · 0 ya están · 1 en conflicto · 1 contradictorias');
  await expect(caja2.getByRole('button', { name: 'Conservar la de este navegador' })).toHaveAttribute('aria-pressed', 'true');
  await caja2.getByRole('button', { name: 'Importar', exact: true }).click();
  const modelosIdb = () => limpia.evaluate(async () => { const db = await window.GamaTallaBorradores.abrirBase(); return new Promise((ok) => { const r = db.transaction('modelos').objectStore('modelos').getAll(); r.onsuccess = () => ok(r.result.map((x) => x.dato)); }); });
  await expect(importador(limpia).locator('#importador-resultado')).toContainText('Memoria importada');
  expect((await modelosIdb()).map((x) => x.principal.modelo)).toEqual(['JORDAN RETRO 1 P24']);
  // Elegir la del archivo la sustituye (expresamente).
  await caja2.locator('#imp-memoria-archivo').setInputFiles(otro);
  await caja2.getByRole('button', { name: 'Usar la del archivo' }).click();
  await expect(caja2.getByRole('button', { name: 'Usar la del archivo' })).toHaveAttribute('aria-pressed', 'true');
  await caja2.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect.poll(async () => (await modelosIdb()).map((x) => [x.id, x.principal.modelo])).toEqual([['m-archivo', 'RETRO 1 P24']]);
  expect([e2.guardar, e2.subir]).toEqual([0, 0]);
  expect(ruido(problemas2)).toEqual([]);
  await contexto.close();
  expect(ruido(problemas)).toEqual([]);
});

test('la base local se actualiza desde la versión 3 sin perder nada y con el almacén de equivalencias', async ({ page }) => {
  await page.goto(`${process.env.SITIO || 'http://127.0.0.1:8770'}/admin/fotos.js`);
  await page.evaluate(() => new Promise((ok, mal) => {
    const b = indexedDB.deleteDatabase('gama-talla-panel');
    b.onsuccess = () => {
      const p = indexedDB.open('gama-talla-panel', 3);
      p.onupgradeneeded = () => { for (const x of ['perfiles', 'borradores', 'fotos', 'proveedores', 'asociaciones', 'historial', 'mensajes']) { const s = p.result.createObjectStore(x, { keyPath: 'clave' }); s.createIndex(x === 'fotos' ? 'borrador' : 'ambito', x === 'fotos' ? 'borrador' : 'ambito'); } };
      p.onsuccess = () => { const db = p.result; const t = db.transaction(['asociaciones', 'mensajes'], 'readwrite'); t.objectStore('asociaciones').put({ clave: 'x|2', ambito: 'x', dato: { id: '2' } }); t.objectStore('mensajes').put({ clave: 'x|m', ambito: 'x', dato: { id: 'm', n: 1 } }); t.oncomplete = () => { db.close(); ok(null); }; };
      p.onerror = () => mal(p.error);
    };
    b.onerror = () => mal(b.error);
  }));
  await page.goto(`${process.env.SITIO || 'http://127.0.0.1:8770'}/admin/`);
  const r = await page.evaluate(async () => {
    const B = window.GamaTallaBorradores;
    const db = await B.abrirBase();
    await B.guardarModelos('x', { poner: [{ id: 'm-1', proveedor: 'perfil:p' }] });
    return { version: db.version, asociaciones: (await B.leerMemoria('x')).asociaciones, mensajes: await B.leerMensajes('x'), modelos: await B.leerModelos('x'), otro: await B.leerModelos('y') };
  });
  expect(r).toEqual({ version: 5, asociaciones: [{ id: '2' }], mensajes: [{ id: 'm', n: 1 }], modelos: [{ id: 'm-1', proveedor: 'perfil:p' }], otro: [] });
});
