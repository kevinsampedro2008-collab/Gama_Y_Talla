// @ts-check
/* Etapa 24 · «Sugerir colores» del lote. Chat exportado FICTICIO con fotos SINTÉTICAS (una forma de color sobre un fondo
 * liso): prueban el comportamiento (procedencia, revisión, aplicar, memoria, respuestas tardías), NO la precisión con
 * fotos reales. SOLO contra 8770 y el Supabase LOCAL; datos « P24».
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, chromium } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, limpiar24, chat, nombreFoto, exportacion,
  verVista, cargarChat, avanceChat, irAVista, elegirProveedor, productos24
} from './ayudas24.js';

test.setTimeout(300000);
test.use({ actionTimeout: 15000 });

const CAPTURAS = process.env.CAPTURAS_COLORES || path.join(os.tmpdir(), 'gama-talla-24-colores');
let admin;
/** @type {Record<string, Buffer>} */
let F;
// Fondo y forma («zapatilla») de cada foto; el número final cambia los bytes (otra huella) sin cambiar el color.
const FOTOS = {
  rojo: ['#9a9a9a', ['#c0262d'], 1], rojo2: ['#9a9a9a', ['#c0262d'], 2], negro1: ['#9a9a9a', ['#141414'], 3], negro2: ['#a4a4a4', ['#151515'], 4],
  blanca: ['#f6f6f6', ['#fbfbfb'], 5], azulBlanco: ['#9a9a9a', ['#1f4fbf', '#f8f8f8'], 6], verde: ['#9a9a9a', ['#1f8a3a'], 7]
};
async function prepararFotos() {
  const navegador = await chromium.launch();
  try {
    const p = await navegador.newPage();
    /** @type {Record<string, Buffer>} */
    const salida = {};
    for (const [k, [fondo, forma, marca]] of Object.entries(FOTOS)) {
      const bytes = await p.evaluate(async ([fondo, forma, marca]) => {
        const c = document.createElement('canvas');
        c.width = 480; c.height = 640;
        const x = c.getContext('2d');
        x.fillStyle = fondo; x.fillRect(0, 0, 480, 640);
        // Una «zapatilla»: elipse centrada; con dos colores, la parte de arriba de uno y la de abajo del otro.
        x.save(); x.beginPath(); x.ellipse(240, 330, 170, 120, 0, 0, Math.PI * 2); x.clip();
        x.fillStyle = forma[0]; x.fillRect(0, 0, 480, 640);
        if (forma[1]) { x.fillStyle = forma[1]; x.fillRect(0, 330, 480, 310); }
        x.restore();
        x.fillStyle = fondo === '#f6f6f6' ? '#f2f2f2' : '#8f8f8f'; x.fillRect(4 + marca * 3, 4, 2, 2);
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      }, [fondo, forma, marca]);
      salida[k] = Buffer.from(bytes);
    }
    return salida;
  } finally { await navegador.close(); }
}
test.beforeAll(async () => { admin = await crearUsuario(`etapa24s-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); F = await prepararFotos(); fs.mkdirSync(CAPTURAS, { recursive: true }); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const D = '2026-11-27';
// Ficha 1 (6 colores del mismo modelo) y ficha 2 (otro modelo). Solo la primera publicación escribe su color.
function exportacionColores(nombre, { otra = true } = {}) {
  const pubs = [
    ['ZAPA SUG P24', 'Color: Verde', 'rojo'], ['ZAPA SUG P24', '', 'rojo2'], ['ZAPA SUG P24', '', 'negro1'],
    ['ZAPA SUG P24', '', 'negro2'], ['ZAPA SUG P24', '', 'blanca'], ['ZAPA SUG P24', '', 'azulBlanco'],
    ...(otra ? [['OTRA SUG P24', '', 'verde']] : [])
  ];
  const mensajes = [];
  const archivos = {};
  pubs.forEach(([modelo, color, foto], i) => {
    const h = `10:${String(i).padStart(2, '0')}:00`;
    const f = nombreFoto(9700 + i, D, h);
    archivos[f] = F[foto];
    mensajes.push({ f: D, h, t: `NIKE ${modelo} DAMA TALLA EUR 36 AL EUR 40\nPrecio $${150 + i},000${color ? `\n${color}` : ''}`, foto: f });
  });
  return exportacion(nombre, chat(mensajes), archivos).zip;
}
const asistente = (page) => importador(page).locator('#imp-sugerir');
const fila = (page, n) => asistente(page).locator('.importador-sugerir-fila').nth(n);
const nombre = (page, n) => fila(page, n).getByLabel('Nombre propuesto');
const elegir = (page, n) => fila(page, n).getByRole('checkbox', { name: 'Elegir' });
const colorFicha = (page, n) => importador(page).locator('.importador-ficha .importador-color').nth(n).locator('input[id$="-color"]');
const aviso = (page) => asistente(page).locator('#imp-sugerir-aviso');
async function cargar(page, zip) {
  await cargarChat(page, zip);
  await verVista(page, 'Todas');
  await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
  await importador(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
  await irAVista(page, 'lote');
}
async function abrirAsistente(page) {
  const d = asistente(page);
  if (!(await d.evaluate((n) => /** @type {HTMLDetailsElement} */ (n).open))) await d.locator('summary').click();
  await expect(d.getByRole('group', { name: '¿Dónde buscar?' })).toBeVisible();
}
async function buscar(page) {
  await asistente(page).getByRole('button', { name: /^Buscar sugerencias/ }).click();
  await expect(aviso(page)).toContainText('Búsqueda terminada', { timeout: 60000 });
}
const ambito = (page) => page.evaluate(() => `${window.GamaTallaPanel.configuracion().url}|${window.GamaTallaPanel.usuario().id}`);
const coloresIdb = (page) => page.evaluate(async () => {
  const B = /** @type {any} */ (window).borradoresReales || window.GamaTallaBorradores;
  return (await B.leerColores(`${window.GamaTallaPanel.configuracion().url}|${window.GamaTallaPanel.usuario().id}`)).map((r) => ({ nombre: r.nombre, proveedor: r.proveedor, exacta: r.exacta, tono: r.tono }));
});

test('procedencia, revisión y aplicación: mensaje, análisis local y «Por revisar»; nada preseleccionado de la foto; corrección a mano conservada; dos «NEGRO» independientes', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargar(page, exportacionColores('sugerir-1'));
  await abrirAsistente(page);
  // El alcance se explica: la ficha actual (con su nombre y colores) o las que se elijan.
  await expect(asistente(page).getByRole('radio', { name: /^Solo la ficha actual \(Ficha 1 · NIKE ZAPA SUG P24 · Dama · 6 colores\)$/ })).toBeChecked();
  await expect(asistente(page)).toContainText('Con el Perfil general no se usan ni se guardan nombres confirmados');
  await buscar(page);
  await expect(asistente(page).locator('.importador-sugerir-fila')).toHaveCount(6);
  // 1: del mensaje (ya estaba en la ficha). No es reconocimiento visual.
  await expect(fila(page, 0)).toContainText('Escrito en el mensaje del proveedor');
  await expect(nombre(page, 0)).toHaveValue('VERDE');
  await expect(fila(page, 0)).toContainText('Ya está en la ficha: aplicarlo lo confirma.');
  // 2-4 y 6: análisis local de la foto, presentado como aproximado y NUNCA preseleccionado.
  for (const [n, esperado] of [[1, /^ROJO$/], [2, /^NEGRO$/], [3, /^NEGRO$/], [5, /^(AZUL \/ BLANCO|BLANCO \/ AZUL)$/]]) {
    await expect(fila(page, n)).toContainText('Análisis de la foto en este navegador (aproximado)');
    await expect(fila(page, n).locator('.importador-chip')).toHaveText('Sugerencia');
    await expect(nombre(page, n)).toHaveValue(/** @type {RegExp} */ (esperado));
    await expect(elegir(page, n)).not.toBeChecked();
  }
  // 5: zapatilla blanca sobre fondo blanco: no se propone nada.
  await expect(fila(page, 4).locator('.importador-chip')).toHaveText('Por revisar');
  await expect(nombre(page, 4)).toHaveValue('');
  await expect(elegir(page, 4)).toBeDisabled();
  await expect(fila(page, 4)).toContainText('Escribe el nombre si lo sabes.');
  await expect(asistente(page).locator('#imp-sugerir-aplicar')).toHaveText('Aplicar elegidas (0)');
  if (browserName === 'chromium') { await asistente(page).evaluate((n) => n.scrollIntoView({ block: 'start' })); await page.screenshot({ path: path.join(CAPTURAS, 'sugerir-colores-1366x900.png') }); }

  // Se elige todo y se corrige un nombre. Mientras tanto, el color 3 se corrige A MANO en la ficha.
  // El asistente ya no ofrece «Usar también el tono…»: aplicar solo cambia nombres.
  await expect(asistente(page).getByText(/Usar también el tono/)).toHaveCount(0);
  await asistente(page).getByRole('button', { name: 'Elegir todas las sugerencias' }).click();
  await nombre(page, 5).fill('Blanco / azul');
  await colorFicha(page, 2).fill('CARBÓN');
  await expect(asistente(page).locator('#imp-sugerir-aplicar')).toHaveText('Aplicar elegidas (5)');
  await asistente(page).locator('#imp-sugerir-aplicar').click();
  await expect(aviso(page)).toContainText('Nombres aplicados a 4 colores del borrador. El inventario no cambia hasta guardar el lote.');
  await expect(aviso(page)).toContainText('«CARBÓN» se corrigió a mano');
  await expect(aviso(page)).toContainText('Con el Perfil general no se recuerdan');
  // La ficha: lo aplicado, la corrección a mano intacta, el color dudoso sin nombre y los dos «NEGRO» como dos colores.
  const nombres = [];
  for (let i = 0; i < 6; i += 1) nombres.push(await colorFicha(page, i).inputValue());
  expect(nombres).toEqual(['VERDE', 'ROJO', 'CARBÓN', 'NEGRO', '', 'BLANCO / AZUL']);
  await expect(importador(page).locator('.importador-ficha .importador-color')).toHaveCount(6);
  // Ningún tono del círculo cambia (aunque el análisis estimara uno); «Círculo / Foto» sin cambios.
  const color2 = importador(page).locator('.importador-ficha .importador-color').nth(1);
  for (let i = 0; i < 6; i += 1) await expect(importador(page).locator('.importador-ficha .importador-color').nth(i).locator('input[id$="-muestra"]')).toHaveValue('');
  await expect(color2.locator('input[id$="-forma-circulo"]')).toBeChecked();
  // Las filas aplicadas quedan «Confirmado» y no se vuelven a elegir.
  await expect(fila(page, 1).locator('.importador-chip')).toHaveText('Confirmado');
  await expect(fila(page, 2).locator('.importador-chip')).toHaveText('Confirmado');
  // Nada llegó al inventario.
  expect(await productos24()).toHaveLength(0);

  // Volver a buscar no sustituye lo confirmado (a mano o aplicado).
  await buscar(page);
  await expect(fila(page, 2)).toContainText('«CARBÓN»');
  await expect(fila(page, 2).locator('.importador-chip')).toHaveText('Confirmado');
  expect(problemas).toEqual([]);
});

test('alcance: fichas elegidas expresamente; las propuestas se conservan al cambiar de ficha y de vista', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargar(page, exportacionColores('sugerir-2'));
  await abrirAsistente(page);
  await asistente(page).getByRole('radio', { name: 'Las fichas que elijas' }).check();
  await expect(asistente(page).getByRole('button', { name: 'Buscar sugerencias' })).toBeVisible();
  await expect(asistente(page)).toContainText('0 fichas elegidas');
  await asistente(page).getByRole('checkbox', { name: /^Ficha 2 · NIKE OTRA SUG P24/ }).check();
  await expect(asistente(page)).toContainText('1 ficha elegida. Solo se busca en ellas; las demás no se tocan.');
  await buscar(page);
  if (browserName === 'chromium') { await asistente(page).evaluate((n) => n.scrollIntoView({ block: 'start' })); await page.screenshot({ path: path.join(CAPTURAS, 'sugerir-colores-elegidas-390x844.png') }); }
  // Solo la ficha 2 (aunque la activa es la 1), con su enlace para ir a ella.
  await expect(asistente(page).locator('.importador-sugerir-grupo')).toHaveCount(1);
  await expect(asistente(page).getByRole('heading', { name: 'Ficha 2 · NIKE OTRA SUG P24 · Dama' })).toBeVisible();
  await expect(nombre(page, 0)).toHaveValue('VERDE');
  await nombre(page, 0).fill('VERDE OLIVA');
  // Cambiar de ficha y de vista conserva la propuesta escrita.
  await asistente(page).getByRole('button', { name: 'Ir a la ficha 2' }).click();
  await expect(importador(page).locator('.importador-ficha')).toHaveAttribute('data-numero', '2');
  await irAVista(page, 'importar');
  await irAVista(page, 'lote');
  await expect(nombre(page, 0)).toHaveValue('VERDE OLIVA');
  await expect(elegir(page, 0)).toBeChecked();
  // Sin desbordes a 390 px.
  const desborde = await page.evaluate(() => { const c = document.getElementById('importador-cuerpo'); return c.scrollWidth - c.clientWidth; });
  expect(desborde).toBeLessThanOrEqual(0);
  expect(problemas).toEqual([]);
});

test('memoria: con proveedor se recuerda la foto exacta; otro lote la reconoce sin analizarla; conflicto sin elegir; lectura fallida ≠ vacía; exportación', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargar(page, exportacionColores('sugerir-3', { otra: false }));
  await elegirProveedor(page, 'Proveedor Colores P24');
  await irAVista(page, 'lote');
  await abrirAsistente(page);
  await expect(asistente(page)).toContainText('con Proveedor Colores P24 para las mismas fotos');
  await buscar(page);
  await elegir(page, 1).check();
  await nombre(page, 2).fill('NEGRO MATE');
  await asistente(page).locator('#imp-sugerir-aplicar').click();
  await expect(aviso(page)).toContainText('Se recuerdan para estas fotos con Proveedor Colores P24.');
  let mem = await coloresIdb(page);
  expect(mem.map((r) => r.nombre).sort()).toEqual(['NEGRO MATE', 'ROJO']);
  expect(new Set(mem.map((r) => r.proveedor)).size).toBe(1);

  // Los nombres se vacían a mano (sin nombre confirmado): al buscar, las MISMAS fotos se reconocen por la memoria, se
  // dice que es eso (no un análisis) y su foto no se analiza.
  for (let i = 0; i < 6; i += 1) await colorFicha(page, i).fill('');
  await page.evaluate(() => {
    const S = /** @type {any} */ (window).GamaTallaSugerirColores;
    const w = /** @type {any} */ (window);
    w.analizadas = 0;
    const real = S.ajustes.analizar;
    S.ajustes.analizar = async (b) => { w.analizadas += 1; return real(b); };
  });
  await buscar(page);
  await expect(fila(page, 0)).toContainText('Escrito en el mensaje del proveedor');
  for (const [n, esperado] of [[1, 'ROJO'], [2, 'NEGRO MATE']]) {
    await expect(fila(page, n)).toContainText('Confirmado antes con Proveedor Colores P24 para esta misma foto');
    await expect(fila(page, n)).not.toContainText('Análisis de la foto');
    await expect(nombre(page, n)).toHaveValue(/** @type {string} */ (esperado));
    await expect(elegir(page, n)).toBeChecked();
  }
  expect(await page.evaluate(() => /** @type {any} */ (window).analizadas)).toBe(3); // colores 4, 5 y 6

  // Conflicto: otro nombre para la MISMA foto (como si viniera de una memoria importada) → ninguno se elige solo.
  const a = await ambito(page);
  const exacta = mem.find((r) => r.nombre === 'ROJO')?.exacta;
  const prov = mem[0].proveedor;
  await page.evaluate(async ([a, prov, exacta]) => {
    const S = /** @type {any} */ (window).GamaTallaSugerirColores;
    await window.GamaTallaBorradores.guardarColores(a, { poner: [S.recuerdoLimpio({ proveedor: prov, exacta, nombre: 'CORAL' })], reemplazar: false });
  }, [a, prov, exacta]);
  mem = await coloresIdb(page);
  expect(mem.filter((r) => r.exacta === exacta).map((r) => r.nombre).sort()).toEqual(['CORAL', 'ROJO']);
  await buscar(page);
  await expect(fila(page, 1).locator('.importador-chip')).toHaveText('Por revisar');
  await expect(fila(page, 1)).toContainText('Para esta misma foto confirmaste nombres distintos');
  await expect(elegir(page, 1)).not.toBeChecked();
  // Elegir uno lo confirma y retira el otro (la persona decidió).
  await fila(page, 1).getByRole('button', { name: 'Usar «CORAL»' }).click();
  await expect(nombre(page, 1)).toHaveValue('CORAL');
  await expect(elegir(page, 1)).toBeChecked();
  await asistente(page).getByRole('button', { name: 'Quitar la elección' }).click();
  await elegir(page, 1).check();
  await asistente(page).locator('#imp-sugerir-aplicar').click();
  await expect(aviso(page)).toContainText('Nombre aplicado a 1 color del borrador.');
  mem = await coloresIdb(page);
  expect(mem.filter((r) => r.exacta === exacta).map((r) => r.nombre)).toEqual(['CORAL']);
  // Vuelve a haber dos para exportar el conflicto por un archivo (se comprueba en la exportación).
  await page.evaluate(async ([a, prov, exacta]) => {
    const S = /** @type {any} */ (window).GamaTallaSugerirColores;
    await window.GamaTallaBorradores.guardarColores(a, { poner: [S.recuerdoLimpio({ proveedor: prov, exacta, nombre: 'ROJO' })], reemplazar: false });
  }, [a, prov, exacta]);

  // Exportar la memoria incluye los nombres de color.
  const descarga = page.waitForEvent('download');
  await irAVista(page, 'novedades');
  const memoria = importador(page).locator('#imp-memoria');
  if (!(await memoria.evaluate((n) => /** @type {HTMLDetailsElement} */ (n).open))) await memoria.locator('summary').click();
  await memoria.getByRole('button', { name: 'Exportar memoria' }).click();
  const archivo = await (await descarga).path();
  const json = JSON.parse(fs.readFileSync(/** @type {string} */ (archivo), 'utf8'));
  expect(json.colores.map((r) => r.nombre).sort()).toEqual(['CORAL', 'NEGRO MATE', 'ROJO']);

  // Lectura fallida: la exportación se detiene (no un respaldo incompleto) y la búsqueda lo dice.
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    w.borradoresReales = w.borradoresReales || window.GamaTallaBorradores;
    const R = w.borradoresReales;
    window.GamaTallaBorradores = { ...R, leerColores: async () => { throw new DOMException('Lectura simulada fallida', 'UnknownError'); } };
  });
  await memoria.getByRole('button', { name: 'Exportar memoria' }).click();
  await expect(importador(page).locator('#importador-resultado')).toContainText('No se exportó la memoria: no pudimos leer los nombres de color confirmados');
  await irAVista(page, 'lote');
  await buscar(page);
  await expect(aviso(page)).toContainText('No pudimos leer los nombres confirmados de este navegador: no se usaron (no es lo mismo que no tener ninguno).');
  expect(problemas).toEqual([]);
});

test('panel real: al cambiar de proveedor en «Novedades», lo buscado con el anterior se ve como tal en el lote y no se aplica', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargar(page, exportacionColores('sugerir-5', { otra: false }));
  await elegirProveedor(page, 'Proveedor A P24');
  await irAVista(page, 'lote');
  await abrirAsistente(page);
  await buscar(page);
  await expect(elegir(page, 0)).not.toBeChecked(); // «VERDE» ya está en la ficha
  await nombre(page, 1).fill('ROJO VINO');
  await expect(asistente(page).locator('#imp-sugerir-aplicar')).toHaveText('Aplicar elegidas (1)');
  await elegirProveedor(page, 'Proveedor B P24');
  await irAVista(page, 'lote');
  await expect(fila(page, 1)).toContainText('Se buscó con Proveedor A P24; ahora es Proveedor B P24.');
  await expect(nombre(page, 1)).toHaveValue('ROJO VINO'); // lo escrito se conserva
  await expect(elegir(page, 1)).toBeDisabled();
  await expect(asistente(page).locator('#imp-sugerir-aplicar')).toHaveText('Aplicar elegidas (0)');
  await expect(asistente(page).locator('#imp-sugerir-caducas')).toContainText('Vuelve a buscar con Proveedor B P24.');
  if (test.info().project.name === 'chromium') { await fila(page, 1).evaluate((n) => n.scrollIntoView({ block: 'center' })); await page.screenshot({ path: path.join(CAPTURAS, 'sugerir-colores-otro-proveedor-390x844.png') }); }
  // Al volver a buscar con B, la corrección escrita sigue y ya se puede aplicar (y recordar) con B.
  await buscar(page);
  await expect(nombre(page, 1)).toHaveValue('ROJO VINO');
  await expect(fila(page, 1)).toContainText('Tu nombre se conserva y ahora se comprueba con Proveedor B P24.');
  await expect(asistente(page).locator('#imp-sugerir-aplicar')).toHaveText('Aplicar elegidas (1)');
  await asistente(page).locator('#imp-sugerir-aplicar').click();
  await expect(aviso(page)).toContainText('Se recuerdan para estas fotos con Proveedor B P24.');
  const mem = await coloresIdb(page);
  expect(mem.map((r) => r.nombre)).toEqual(['ROJO VINO']);
  expect(await colorFicha(page, 1).inputValue()).toBe('ROJO VINO');
  expect(problemas).toEqual([]);
});

test('respuesta tardía y detener: una foto cambiada no recibe la propuesta; detener conserva lo hecho; un solo trabajo a la vez', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargar(page, exportacionColores('sugerir-4', { otra: false }));
  await abrirAsistente(page);
  // Analizador lento y controlado desde la prueba (la ventana debe seguir respondiendo).
  await page.evaluate(() => {
    const S = /** @type {any} */ (window).GamaTallaSugerirColores;
    const w = /** @type {any} */ (window);
    w.llamadas = 0;
    w.soltar = [];
    const real = S.ajustes.analizar;
    S.ajustes.analizar = (b) => { w.llamadas += 1; return new Promise((r) => w.soltar.push(() => r(real(b)))); };
  });
  await asistente(page).getByRole('button', { name: /^Buscar sugerencias/ }).click();
  await expect(asistente(page).locator('#imp-sugerir-estado')).toContainText('Analizando fotos: 0 de 5.');
  // Concurrencia limitada (2) y sin trabajos duplicados.
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).llamadas)).toBe(2);
  await expect(asistente(page).getByRole('button', { name: /^Buscar sugerencias/ })).toHaveCount(0);
  // Mientras se analiza la foto del color 2, se escribe a mano su nombre: la respuesta tardía no lo cambia.
  await colorFicha(page, 1).fill('GRANATE');
  await page.evaluate(() => { const w = /** @type {any} */ (window); w.soltar.splice(0).forEach((f) => f()); });
  await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).llamadas)).toBe(4);
  await expect(fila(page, 1).locator('.importador-chip')).toHaveText('Confirmado');
  await expect(colorFicha(page, 1)).toHaveValue('GRANATE');
  await expect(nombre(page, 2)).toHaveValue('NEGRO');
  // Detener: lo pendiente queda «Por revisar» y lo ya sugerido se conserva.
  await asistente(page).getByRole('button', { name: 'Detener' }).click();
  await expect(aviso(page)).toContainText('Análisis detenido: 2 de 5 fotos analizadas.');
  await page.evaluate(() => { const w = /** @type {any} */ (window); w.soltar.splice(0).forEach((f) => f()); });
  await expect(fila(page, 4)).toContainText('Detenido antes de analizar esta foto.');
  await expect(fila(page, 4).locator('.importador-chip')).toHaveText('Por revisar');
  await expect(fila(page, 2).locator('.importador-chip')).toHaveText('Sugerencia');
  // La edición manual sigue funcionando con el analizador detenido o fallando.
  await page.evaluate(() => { /** @type {any} */ (window).GamaTallaSugerirColores.ajustes.analizar = async () => { throw new Error('falla'); }; });
  await buscar(page);
  await expect(fila(page, 4)).toContainText('No se pudo analizar la foto.');
  await colorFicha(page, 4).fill('BLANCO');
  await expect(colorFicha(page, 4)).toHaveValue('BLANCO');
  expect(problemas).toEqual([]);
});

test('unidad: identidad de un nombre confirmado (proveedor estable + huella exacta + nombre normalizado)', async ({ page }) => {
  await entrarAlPanel(page, admin, { seguirVistas: false });
  const ids = await page.evaluate(() => {
    const S = /** @type {any} */ (window).GamaTallaSugerirColores;
    return [S.recuerdoLimpio({ proveedor: 'perfil:p1', exacta: 'A'.repeat(64), nombre: ' blanco/azul ' }), S.recuerdoLimpio({ proveedor: 'perfil:p1', exacta: 'a'.repeat(64), nombre: 'BLANCO / AZUL' }),
      S.recuerdoLimpio({ proveedor: 'general', exacta: 'a'.repeat(64), nombre: 'X' }), S.recuerdoLimpio({ proveedor: 'perfil:p1', exacta: 'corta', nombre: 'X' })];
  });
  expect(ids[0].id).toBe(ids[1].id);
  expect(ids[0].exacta).toBe('a'.repeat(64));
  expect(ids[2]).toBeNull();
  expect(ids[3]).toBeNull();
});
