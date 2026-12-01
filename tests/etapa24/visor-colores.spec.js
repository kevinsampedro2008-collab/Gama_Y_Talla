// @ts-check
/* Etapa 24 · «Sugerir colores»: visor de la foto de cada fila y retirada de «Usar también el tono…».
 *  1. La miniatura abre SU foto (la correcta, con la mejor resolución disponible), completa y sin deformar.
 *  2. Zoom con botones, teclado, rueda y arrastre; «Ajustar imagen»; Escape y «Cerrar» cierran solo el visor.
 *  3. Escribir un nombre → abrir → cerrar: se conservan nombre, selección, posición de lectura y foco.
 *  4. Ambos alcances, en «Una ficha» y en «Todas las fichas».
 *  5. Sin foto, carga fallida y respuesta tardía de una foto anterior; solo se liberan las URL del visor.
 *  6. Al cerrar el visor el importador sigue abierto y el fondo bloqueado; cerrar sesión cierra ambos.
 *  7. Durante un guardado retenido el visor funciona y la edición del asistente sigue bloqueada.
 *  8. Recuerdos antiguos con tono: aplicar cambia solo el nombre (ni muestra ni «Círculo / Foto»).
 *  9. Usar el visor no escribe nada ni lanza análisis.
 * Fotos SINTÉTICAS (formas de color) y datos FICTICIOS « P24». SOLO contra 8770 y el Supabase LOCAL.
 * Celular = emulación de Playwright (viewport y toque emulados; el pellizco se simula con eventos de puntero):
 * NO es una prueba en un dispositivo físico.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, chromium } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, limpiar24, chat, nombreFoto, exportacion,
  verVista, cargarChat, avanceChat, irAVista, elegirCategoria, productos24
} from './ayudas24.js';

test.setTimeout(300000);
test.use({ actionTimeout: 15000 });

const CAPTURAS = process.env.CAPTURAS_VISOR || path.join(os.tmpdir(), 'gama-talla-24-visor');
let admin;
/** @type {Record<string, Buffer>} */
let F;
// [ancho, alto, fondo, forma]: dos verticales y dos horizontales, cada una con su color en el centro.
const FOTOS = { rojo: [600, 1000, '#9a9a9a', '#c0262d'], azul: [1200, 700, '#9a9a9a', '#1f4fbf'], negro: [600, 1000, '#a4a4a4', '#141414'], verde: [1200, 700, '#9a9a9a', '#1f8a3a'] };
async function prepararFotos() {
  const navegador = await chromium.launch();
  try {
    const p = await navegador.newPage();
    /** @type {Record<string, Buffer>} */
    const salida = {};
    for (const [k, [w, h, fondo, forma]] of Object.entries(FOTOS)) {
      const bytes = await p.evaluate(async ([w, h, fondo, forma]) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        x.fillStyle = fondo; x.fillRect(0, 0, w, h);
        x.fillStyle = forma; x.beginPath(); x.ellipse(w / 2, h / 2, w * 0.36, h * 0.3, 0, 0, Math.PI * 2); x.fill();
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      }, [w, h, fondo, forma]);
      salida[k] = Buffer.from(bytes);
    }
    return salida;
  } finally { await navegador.close(); }
}
test.beforeAll(async () => { admin = await crearUsuario(`etapa24v-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); F = await prepararFotos(); fs.mkdirSync(CAPTURAS, { recursive: true }); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

// Ficha 1: tres colores (rojo vertical con su color escrito, azul horizontal, negro vertical). Ficha 2: verde horizontal.
const D = '2026-11-28';
// Con conColor, cada publicación escribe su color (fichas válidas para guardar; las filas siguen siendo sugerencias).
function exportacionVisor(nombre, { conColor = false } = {}) {
  const pubs = [['ZAPA VISOR P24', 'Color: Rojo', 'rojo'], ['ZAPA VISOR P24', conColor ? 'Color: Azul' : '', 'azul'], ['ZAPA VISOR P24', conColor ? 'Color: Negro' : '', 'negro'], ['OTRA VISOR P24', conColor ? 'Color: Verde' : '', 'verde']];
  const mensajes = [];
  const archivos = {};
  pubs.forEach(([modelo, color, foto], i) => {
    const h = `11:${String(i).padStart(2, '0')}:00`;
    const f = nombreFoto(9800 + i, D, h);
    archivos[f] = F[foto];
    mensajes.push({ f: D, h, t: `NIKE ${modelo} DAMA TALLA EUR 36 AL EUR 40\nPrecio $${180 + i},000${color ? `\n${color}` : ''}`, foto: f });
  });
  return exportacion(nombre, chat(mensajes), archivos).zip;
}
async function cargar(page, zip) {
  await cargarChat(page, zip);
  await verVista(page, 'Todas');
  await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
  await importador(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
  await irAVista(page, 'lote');
}

const asistente = (page) => importador(page).locator('#imp-sugerir');
const filas = (page) => asistente(page).locator('.importador-sugerir-fila');
const fila = (page, n) => filas(page).nth(n);
const nombre = (page, n) => fila(page, n).getByLabel('Nombre propuesto');
const elegir = (page, n) => fila(page, n).getByRole('checkbox', { name: 'Elegir' });
const miniatura = (page, n) => fila(page, n).getByRole('button', { name: /^Ampliar la foto del color/ });
const aviso = (page) => asistente(page).locator('#imp-sugerir-aviso');
const visor = (page) => page.locator('#visor-foto');
const cuerpo = (page) => importador(page).locator('#importador-cuerpo');
const nivel = (page) => visor(page).locator('.visor-foto-nivel');
const botonVisor = (page, nombre) => visor(page).getByRole('button', { name: nombre, exact: true });
async function abrirAsistente(page) {
  const d = asistente(page);
  if (!(await d.evaluate((n) => /** @type {HTMLDetailsElement} */ (n).open))) await d.locator('summary').click();
  await expect(d.getByRole('group', { name: '¿Dónde buscar?' })).toBeVisible();
}
async function buscar(page) {
  await asistente(page).getByRole('button', { name: /^Buscar sugerencias/ }).click();
  await expect(aviso(page)).toContainText('Búsqueda terminada', { timeout: 60000 });
}
async function alcance(page, valor) {
  await asistente(page).locator(`#imp-sugerir-alcance-${valor}`).check();
  if (valor === 'elegidas') await asistente(page).getByRole('button', { name: 'Elegir todas', exact: true }).click();
}
async function verModo(page, modo) {
  await importador(page).locator(`#imp-fichas-modo-${modo}`).click();
  await expect(importador(page).locator(`#imp-fichas-modo-${modo}`)).toHaveAttribute('aria-pressed', 'true');
}
/* Escrituras en Supabase (todo lo que no sea lectura) salvo la renovación de la sesión y las consultas de solo lectura
   que van por POST. Y cada análisis de foto (el analizador real, envuelto para contarlo). */
function contarEscrituras(page) {
  const e = { lista: [] };
  page.on('request', (r) => {
    if (!/127\.0\.0\.1:54321/.test(r.url()) || ['GET', 'HEAD', 'OPTIONS'].includes(r.method())) return;
    if (!/\/auth\/v1\/token|\/rpc\/fn_\w*capacidad|\/rpc\/(fn_es_administrador|fn_admin_tallas|fn_hora_servidor)\b/.test(r.url())) e.lista.push(`${r.method()} ${r.url()}`);
  });
  return e;
}
const contarAnalisis = (page) => page.evaluate(() => {
  const w = /** @type {any} */ (window);
  const S = w.GamaTallaSugerirColores;
  w.__analisis = 0;
  const real = S.ajustes.analizar;
  S.ajustes.analizar = (...x) => { w.__analisis += 1; return real(...x); };
});
const analisis = (page) => page.evaluate(() => /** @type {any} */ (window).__analisis);
// Lo que muestra el visor: abierto, título, nivel, tamaño natural, cajas de la foto y del escenario y color del centro.
const estadoVisor = (page) => page.evaluate(async () => {
  const d = /** @type {HTMLDialogElement|null} */ (document.getElementById('visor-foto'));
  if (!d?.open) return { abierto: false };
  // Se mide con la entrada ya terminada (en computador el recuadro entra con una escala breve).
  await Promise.all(d.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null)));
  const img = /** @type {HTMLImageElement|null} */ (d.querySelector('.visor-foto-imagen:not([hidden])'));
  const esc = /** @type {HTMLElement} */ (d.querySelector('.visor-foto-escenario'));
  const caja = (n) => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  let centro = '';
  if (img?.naturalWidth) {
    const c = document.createElement('canvas');
    c.width = 1; c.height = 1;
    const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    x.drawImage(img, img.naturalWidth / 2 - 2, img.naturalHeight / 2 - 2, 4, 4, 0, 0, 1, 1);
    const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
    centro = Math.max(r, g, b) < 60 ? 'negro' : r > g + 60 && r > b + 60 ? 'rojo' : b > r + 60 && b > g + 30 ? 'azul' : g > r + 40 && g > b + 20 ? 'verde' : `otro(${r},${g},${b})`;
  }
  const estado = /** @type {HTMLElement} */ (d.querySelector('.visor-foto-estado'));
  return {
    abierto: true, titulo: d.querySelector('.visor-foto-titulo')?.textContent || '', nivel: d.querySelector('.visor-foto-nivel')?.textContent || '',
    nw: img?.naturalWidth || 0, nh: img?.naturalHeight || 0, img: img ? caja(img) : null, esc: caja(esc), dialogo: caja(d), centro,
    estado: estado.hidden ? '' : estado.textContent, src: img?.currentSrc || img?.src || ''
  };
});
/* La foto se ve completa: dentro del escenario, centrada y con sus proporciones. */
function comprobarAjustada(v, contexto) {
  expect(v.img, contexto).not.toBeNull();
  const { img, esc } = v;
  expect(img.x, contexto).toBeGreaterThanOrEqual(esc.x - 1);
  expect(img.y, contexto).toBeGreaterThanOrEqual(esc.y - 1);
  expect(img.x + img.w, contexto).toBeLessThanOrEqual(esc.x + esc.w + 1);
  expect(img.y + img.h, contexto).toBeLessThanOrEqual(esc.y + esc.h + 1);
  expect(Math.abs((img.x - esc.x) - (esc.x + esc.w - img.x - img.w)), `${contexto}: centrada en horizontal`).toBeLessThan(2);
  expect(Math.abs((img.y - esc.y) - (esc.y + esc.h - img.y - img.h)), `${contexto}: centrada en vertical`).toBeLessThan(2);
  expect(Math.abs(img.w / img.h - v.nw / v.nh), `${contexto}: proporciones`).toBeLessThan(0.02);
  // Ocupa el escenario por uno de sus lados (o se ve a su tamaño real, si es más pequeña).
  const llena = Math.abs(img.w - esc.w) < 2 || Math.abs(img.h - esc.h) < 2 || Math.abs(img.w - v.nw) < 2;
  expect(llena, `${contexto}: aprovecha el espacio`).toBe(true);
}
const fondoBloqueado = (page) => page.evaluate(() => document.documentElement.classList.contains('con-dialogo') && Boolean(/** @type {HTMLDialogElement} */ (document.getElementById('importador')).open));
/* Presentación de la tarjeta: foto completa sin nada encima, «Ampliar foto» debajo (fuera de la imagen) y campos a todo el ancho. */
const medidasFila = (page, n) => fila(page, n).evaluate((li) => {
  li.scrollIntoView({ block: 'center' }); // elementFromPoint solo ve lo que está en pantalla
  const caja = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const marco = li.querySelector('.importador-sugerir-marco');
  const img = li.querySelector('.importador-sugerir-marco img');
  const ley = li.querySelector('.importador-sugerir-leyenda');
  const m = marco ? caja(marco) : null;
  // Qué hay encima de las esquinas y del centro de la foto: debe ser la propia foto.
  const encima = img ? [[3, 3], [m.w - 3, 3], [3, m.h - 3], [m.w - 3, m.h - 3], [m.w / 2, m.h / 2]].map(([dx, dy]) => document.elementFromPoint(m.x + dx, m.y + dy)).every((e) => e === img) : null;
  const entrada = li.querySelector('input[data-sug="nombre"]');
  const casilla = li.querySelector('input[type=checkbox]')?.closest('label');
  return {
    lupas: li.querySelectorAll('.importador-sugerir-lupa, svg').length, marco: m, foto: img ? caja(img) : null, ley: ley ? { ...caja(ley), texto: ley.textContent } : null,
    nw: /** @type {HTMLImageElement|null} */ (img)?.naturalWidth || 0, nh: /** @type {HTMLImageElement|null} */ (img)?.naturalHeight || 0, encima,
    fila: caja(li), nombre: entrada ? caja(entrada) : null, elegir: casilla ? caja(casilla) : null, desborda: li.scrollWidth > li.clientWidth + 1,
    objectFit: img ? getComputedStyle(img).objectFit : ''
  };
});
const enfocado = (page) => page.evaluate(() => document.activeElement?.id || '');

test('1 · computador, «Una ficha»: cada miniatura abre su foto; zoom, teclado, rueda y arrastre; cerrar conserva nombre, selección, posición y foco; ambos alcances; sin escrituras ni análisis', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e)));
  await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargar(page, exportacionVisor('visor-1'));
  await abrirAsistente(page);
  await buscar(page);
  await expect(filas(page)).toHaveCount(3);
  // Sin el bloque del tono: ni su casilla ni su texto.
  await expect(asistente(page).getByText(/Usar también el tono/)).toHaveCount(0);
  await expect(asistente(page).locator('[id$="-tono"]')).toHaveCount(0);
  for (let i = 0; i < 3; i += 1) {
    await expect(miniatura(page, i)).toHaveAttribute('type', 'button');
    await expect(miniatura(page, i)).toHaveAccessibleName(new RegExp(`^Ampliar la foto del color ${i + 1}.* de la ficha 1$`));
    await expect(miniatura(page, i).locator('.importador-sugerir-lupa')).toHaveCount(0);
    await expect(miniatura(page, i).locator('svg')).toHaveCount(0);
    await expect(miniatura(page, i).locator('.importador-sugerir-leyenda')).toHaveText('Ampliar foto');
    const mf = await medidasFila(page, i);
    expect(mf.lupas, 'sin lupa ni iconos').toBe(0);
    expect(mf.encima, 'nada encima de la foto').toBe(true);
    expect(mf.objectFit).toBe('contain');
    expect(Math.abs(mf.marco.w - 136), 'computador: 8,5 rem').toBeLessThan(1.5);
    expect(mf.ley.y, '«Ampliar foto» debajo de la imagen, fuera de ella').toBeGreaterThanOrEqual(mf.marco.y + mf.marco.h - 0.5);
    expect(Math.abs(mf.foto.w / mf.foto.h - 1), 'el marco no deforma').toBeLessThan(0.02);
    expect(mf.desborda).toBe(false);
    const caja = await miniatura(page, i).boundingBox();
    expect(Math.min(caja?.width || 0, caja?.height || 0), 'área táctil').toBeGreaterThanOrEqual(43.9);
  }
  if (browserName === 'chromium') { await asistente(page).evaluate((n) => n.scrollIntoView({ block: 'start' })); await page.screenshot({ path: path.join(CAPTURAS, 'asistente-sin-tono-1366x900.png') }); }

  const escrituras = contarEscrituras(page);
  await contarAnalisis(page);
  // Se escribe un nombre (queda elegido) y se marca la posición de lectura.
  await nombre(page, 1).fill('AZUL CIELO');
  await expect(elegir(page, 1)).toBeChecked();
  await miniatura(page, 1).scrollIntoViewIfNeeded();
  const posicion = await cuerpo(page).evaluate((n) => n.scrollTop);
  const idMini = await miniatura(page, 1).getAttribute('id');
  await miniatura(page, 1).click();
  await expect(visor(page)).toBeVisible();
  await expect(page.getByRole('dialog', { name: /^Ficha 1 · Color 2/ })).toBeVisible();
  await expect.poll(async () => (await estadoVisor(page)).centro).toBe('azul');
  let v = await estadoVisor(page);
  expect(v.nw).toBeGreaterThan(v.nh); // la horizontal
  // La misma foto que la miniatura, con su resolución completa (no la miniatura reducida).
  const natMini = await miniatura(page, 1).locator('img').evaluate((n) => /** @type {HTMLImageElement} */ (n).naturalWidth);
  expect(v.nw).toBe(natMini);
  expect(v.nw).toBeGreaterThan(600);
  comprobarAjustada(v, 'horizontal, 1366');
  await expect(nivel(page)).toHaveText('100 %');
  await expect(botonVisor(page, 'Ajustar imagen')).toHaveAttribute('aria-disabled', 'true');
  await expect(botonVisor(page, 'Alejar')).toHaveAttribute('aria-disabled', 'true');
  await expect(botonVisor(page, 'Cerrar la foto')).toBeFocused();
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'visor-computador-horizontal-1366x900.png') });

  // Botones.
  await botonVisor(page, 'Acercar').click();
  await expect(nivel(page)).toHaveText('150 %');
  const ancho150 = (await estadoVisor(page)).img.w;
  expect(Math.abs(ancho150 / v.img.w - 1.5)).toBeLessThan(0.02);
  await botonVisor(page, 'Alejar').click();
  await expect(nivel(page)).toHaveText('100 %');
  // Teclado: Tab pasa de «Cerrar» a la foto; + y − acercan y alejan; las flechas mueven; 0 ajusta.
  await botonVisor(page, 'Cerrar la foto').focus();
  await page.keyboard.press('Tab');
  await expect(visor(page).locator('.visor-foto-escenario')).toBeFocused();
  await page.keyboard.press('+');
  await page.keyboard.press('+');
  await expect(nivel(page)).toHaveText('225 %');
  const antes = (await estadoVisor(page)).img;
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const despues = (await estadoVisor(page)).img;
  expect(despues.x).toBeLessThan(antes.x);
  expect(despues.y).toBeLessThan(antes.y);
  await page.keyboard.press('-');
  await expect(nivel(page)).toHaveText('150 %');
  await page.keyboard.press('0');
  await expect(nivel(page)).toHaveText('100 %');
  comprobarAjustada(await estadoVisor(page), 'tras «0»');
  // Rueda (sin Ctrl): acerca en el visor; la página no se mueve.
  const esc = (await estadoVisor(page)).esc;
  await page.mouse.move(esc.x + esc.w / 2, esc.y + esc.h / 2);
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => parseInt((await estadoVisor(page)).nivel, 10)).toBeGreaterThan(100);
  // Arrastrar con la foto ampliada la mueve.
  const a = (await estadoVisor(page)).img;
  await page.mouse.down();
  await page.mouse.move(esc.x + esc.w / 2 - 120, esc.y + esc.h / 2 - 60, { steps: 6 });
  await page.mouse.up();
  const b = (await estadoVisor(page)).img;
  expect(Math.abs(b.x - a.x) + Math.abs(b.y - a.y)).toBeGreaterThan(20);
  await botonVisor(page, 'Ajustar imagen').click();
  await expect(nivel(page)).toHaveText('100 %');
  comprobarAjustada(await estadoVisor(page), 'tras «Ajustar imagen»');
  // Doble clic acerca en ese punto; otro doble clic vuelve a ajustar.
  await page.mouse.dblclick(esc.x + esc.w / 2, esc.y + esc.h / 2);
  await expect(nivel(page)).toHaveText('250 %');
  await page.mouse.dblclick(esc.x + esc.w / 2, esc.y + esc.h / 2);
  await expect(nivel(page)).toHaveText('100 %');

  // Escape cierra SOLO el visor: el importador sigue abierto, el fondo bloqueado, todo como estaba.
  await page.keyboard.press('Escape');
  await expect(visor(page)).toBeHidden();
  await expect(importador(page)).toBeVisible();
  expect(await fondoBloqueado(page)).toBe(true);
  await expect.poll(() => enfocado(page), { message: 'el foco vuelve a la miniatura' }).toBe(idMini);
  await expect(nombre(page, 1)).toHaveValue('AZUL CIELO');
  await expect(elegir(page, 1)).toBeChecked();
  expect(Math.abs((await cuerpo(page).evaluate((n) => n.scrollTop)) - posicion)).toBeLessThanOrEqual(1);
  // Otra miniatura: la vertical roja. «Cerrar» devuelve el foco a ella.
  await miniatura(page, 0).click();
  await expect(page.getByRole('dialog', { name: /^Ficha 1 · Color 1/ })).toBeVisible();
  await expect.poll(async () => (await estadoVisor(page)).centro).toBe('rojo');
  v = await estadoVisor(page);
  expect(v.nh).toBeGreaterThan(v.nw);
  comprobarAjustada(v, 'vertical, 1366');
  if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'visor-computador-vertical-1366x900.png') });
  await botonVisor(page, 'Cerrar la foto').click();
  await expect(visor(page)).toBeHidden();
  await expect.poll(() => enfocado(page), { message: 'el foco vuelve a la miniatura' }).toBe(await miniatura(page, 0).getAttribute('id'));
  expect(await fondoBloqueado(page)).toBe(true);
  // Un clic en el fondo oscuro, fuera del recuadro, también cierra solo el visor.
  await miniatura(page, 2).click();
  await expect.poll(async () => (await estadoVisor(page)).centro).toBe('negro');
  await page.mouse.click(10, 10);
  await expect(visor(page)).toBeHidden();
  await expect(importador(page)).toBeVisible();

  // «Las fichas que elijas» (ambas): la foto de la ficha 2.
  await alcance(page, 'elegidas');
  const analisisAntes = await analisis(page);
  await buscar(page);
  const nuevos = (await analisis(page)) - analisisAntes; // los de esta búsqueda (no del visor)
  await expect(filas(page)).toHaveCount(4);
  await contarAnalisis(page);
  await expect(nombre(page, 1)).toHaveValue('AZUL CIELO'); // lo escrito sigue
  await miniatura(page, 3).click();
  await expect(page.getByRole('dialog', { name: /^Ficha 2 · Color 1/ })).toBeVisible();
  await expect.poll(async () => (await estadoVisor(page)).centro).toBe('verde');
  await page.keyboard.press('Escape');
  await expect(visor(page)).toBeHidden();
  await expect.poll(() => enfocado(page), { message: 'el foco vuelve a la miniatura' }).toBe(await miniatura(page, 3).getAttribute('id'));

  // Nada se escribió ni se analizó por usar el visor; el borrador conserva los nombres de las fichas.
  expect(await analisis(page)).toBe(0);
  expect(nuevos).toBeGreaterThanOrEqual(0);
  expect(escrituras.lista).toEqual([]);
  expect(await productos24()).toHaveLength(0);
  expect(errores).toEqual([]);
});

test.describe('celular (emulación táctil)', () => {
  test.use({ hasTouch: true });

  test('2 · 390/360/320 y horizontal, «Todas las fichas»: pantalla completa, «Cerrar» siempre a la vista, pellizco y doble toque; ambos alcances', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    await entrarAlPanel(page, admin, { seguirVistas: false });
    await cargar(page, exportacionVisor('visor-2'));
    await verModo(page, 'todas');
    await abrirAsistente(page);
    await buscar(page);
    await expect(filas(page)).toHaveCount(3);
    await expect(asistente(page).getByText(/Usar también el tono/)).toHaveCount(0);
    // La fila en celular: sin desbordar a lo ancho.
    expect(await asistente(page).evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
    for (const [w, h] of [[390, 844], [360, 740], [320, 640]]) {
      await page.setViewportSize({ width: w, height: h });
      for (let i = 0; i < 3; i += 1) {
        await fila(page, i).scrollIntoViewIfNeeded();
        const mf = await medidasFila(page, i);
        const ctx = `${w} px · fila ${i + 1}`;
        expect(mf.lupas, `${ctx}: sin lupa ni iconos`).toBe(0);
        expect(mf.encima, `${ctx}: nada encima de la foto`).toBe(true);
        expect(mf.marco.w, `${ctx}: miniatura de 96 a 112 px`).toBeGreaterThanOrEqual(95.5);
        expect(mf.marco.w, `${ctx}: miniatura de 96 a 112 px`).toBeLessThanOrEqual(112.5);
        expect(Math.abs(mf.marco.w - mf.marco.h), `${ctx}: marco cuadrado`).toBeLessThan(1);
        expect(Math.abs(mf.foto.w / mf.foto.h - 1), `${ctx}: la imagen del marco no se deforma`).toBeLessThan(0.02);
        expect(mf.ley.texto).toBe('Ampliar foto');
        expect(mf.ley.y, `${ctx}: «Ampliar foto» debajo de la imagen`).toBeGreaterThanOrEqual(mf.marco.y + mf.marco.h - 0.5);
        expect(mf.nombre.w, `${ctx}: el nombre aprovecha el ancho de la tarjeta`).toBeGreaterThan(mf.fila.w * 0.8);
        expect(mf.nombre.y, `${ctx}: «Elegir» y el nombre quedan debajo de la foto`).toBeGreaterThanOrEqual(mf.ley.y + mf.ley.h - 0.5);
        expect(mf.elegir.h, `${ctx}: «Elegir» ≥ 44 px`).toBeGreaterThanOrEqual(43.9);
        expect(mf.desborda, `${ctx}: sin desbordes`).toBe(false);
        const t = await miniatura(page, i).boundingBox();
        expect(Math.min(t.width, t.height), `${ctx}: área táctil`).toBeGreaterThanOrEqual(43.9);
      }
      expect(await asistente(page).evaluate((n) => n.scrollWidth <= n.clientWidth + 1), `${w}: el asistente no desborda`).toBe(true);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    if (browserName === 'chromium') {
      await fila(page, 1).evaluate((n) => n.scrollIntoView({ block: 'start' }));
      await page.screenshot({ path: path.join(CAPTURAS, 'asistente-sin-tono-390x844.png') });
    }
    const escrituras = contarEscrituras(page);
    await contarAnalisis(page);
    await nombre(page, 0).fill('ROJO VINO');
    await miniatura(page, 0).scrollIntoViewIfNeeded();
    const posicion = await cuerpo(page).evaluate((n) => n.scrollTop);
    await miniatura(page, 0).click();
    await expect.poll(async () => (await estadoVisor(page)).centro).toBe('rojo');

    // Pantalla completa a cada ancho; «Cerrar» y los controles dentro de la pantalla y con área táctil suficiente.
    const medidas = [[390, 844], [360, 740], [320, 640], [844, 390]];
    for (const [w, h] of medidas) {
      await page.setViewportSize({ width: w, height: h });
      await expect.poll(async () => { const x = await estadoVisor(page); return Math.round(x.dialogo.w) === w && Math.round(x.dialogo.h) === h; }, { message: `${w}×${h}: pantalla completa` }).toBe(true);
      // El visor se reajusta solo al cambiar el tamaño (ResizeObserver: llega en el siguiente fotograma, de ahí la espera).
      await expect.poll(async () => {
        const { img, esc } = await estadoVisor(page);
        return Boolean(img) && img.x >= esc.x - 1 && img.y >= esc.y - 1 && img.x + img.w <= esc.x + esc.w + 1 && img.y + img.h <= esc.y + esc.h + 1;
      }, { message: `${w}×${h}: la foto se reajusta sola al nuevo tamaño` }).toBe(true);
      await botonVisor(page, 'Ajustar imagen').evaluate((n) => /** @type {HTMLElement} */ (n).click());
      const v = await estadoVisor(page);
      comprobarAjustada(v, `vertical ${w}×${h}`);
      for (const nombreB of ['Cerrar la foto', 'Acercar', 'Alejar', 'Ajustar imagen']) {
        const caja = await botonVisor(page, nombreB).boundingBox();
        expect(caja, nombreB).not.toBeNull();
        expect(caja.x, `${nombreB} ${w}`).toBeGreaterThanOrEqual(0);
        expect(caja.y, `${nombreB} ${w}`).toBeGreaterThanOrEqual(0);
        expect(caja.x + caja.width, `${nombreB} ${w}`).toBeLessThanOrEqual(w + 0.5);
        expect(caja.y + caja.height, `${nombreB} ${w}`).toBeLessThanOrEqual(h + 0.5);
        expect(Math.min(caja.width, caja.height), `${nombreB}: área táctil (44 px)`).toBeGreaterThanOrEqual(43.9);
      }
      expect(await visor(page).evaluate((n) => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight), `${w}: sin desbordes`).toBe(true);
      if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, `visor-celular-vertical-${w}x${h}.png`) });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await botonVisor(page, 'Ajustar imagen').evaluate((n) => /** @type {HTMLElement} */ (n).click());

    // Pellizco (dos punteros táctiles simulados): de 80 px a 240 px de separación → 300 %.
    await page.evaluate(() => {
      const e = /** @type {HTMLElement} */ (document.querySelector('#visor-foto .visor-foto-escenario'));
      const r = e.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const ev = (tipo, id, x) => e.dispatchEvent(new PointerEvent(tipo, { pointerId: id, pointerType: 'touch', isPrimary: id === 11, clientX: x, clientY: cy, bubbles: true, cancelable: true }));
      ev('pointerdown', 11, cx - 40); ev('pointerdown', 12, cx + 40);
      for (let i = 1; i <= 8; i += 1) { ev('pointermove', 11, cx - 40 - i * 10); ev('pointermove', 12, cx + 40 + i * 10); }
      ev('pointerup', 11, cx - 120); ev('pointerup', 12, cx + 120);
    });
    await expect(nivel(page)).toHaveText('300 %');
    // Arrastrar con un dedo mueve la foto ampliada.
    const antes = (await estadoVisor(page)).img;
    await page.evaluate(() => {
      const e = /** @type {HTMLElement} */ (document.querySelector('#visor-foto .visor-foto-escenario'));
      const r = e.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const ev = (tipo, x, y) => e.dispatchEvent(new PointerEvent(tipo, { pointerId: 21, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      ev('pointerdown', cx, cy);
      for (let i = 1; i <= 6; i += 1) ev('pointermove', cx + i * 15, cy + i * 10);
      ev('pointerup', cx + 90, cy + 60);
    });
    const despues = (await estadoVisor(page)).img;
    expect(despues.x).toBeGreaterThan(antes.x);
    // Doble toque (toques emulados de Playwright): ajusta y vuelve a acercar.
    const esc = (await estadoVisor(page)).esc;
    await page.touchscreen.tap(esc.x + esc.w / 2, esc.y + esc.h / 2);
    await page.touchscreen.tap(esc.x + esc.w / 2, esc.y + esc.h / 2);
    await expect(nivel(page)).toHaveText('100 %');
    await page.touchscreen.tap(esc.x + esc.w / 2, esc.y + esc.h / 2);
    await page.touchscreen.tap(esc.x + esc.w / 2, esc.y + esc.h / 2);
    await expect(nivel(page)).toHaveText('250 %');
    if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'visor-celular-ampliado-390x844.png') });
    // «Cerrar» con un toque.
    const cerrar = await botonVisor(page, 'Cerrar la foto').boundingBox();
    await page.touchscreen.tap((cerrar?.x || 0) + (cerrar?.width || 0) / 2, (cerrar?.y || 0) + (cerrar?.height || 0) / 2);
    await expect(visor(page)).toBeHidden();
    expect(await fondoBloqueado(page)).toBe(true);
    await expect(nombre(page, 0)).toHaveValue('ROJO VINO');
    await expect(elegir(page, 0)).toBeChecked();
    expect(Math.abs((await cuerpo(page).evaluate((n) => n.scrollTop)) - posicion)).toBeLessThanOrEqual(1);
    await expect.poll(() => enfocado(page), { message: 'el foco vuelve a la miniatura' }).toBe(await miniatura(page, 0).getAttribute('id'));

    // La horizontal en celular: completa, ajustada al ancho.
    await miniatura(page, 1).click();
    await expect.poll(async () => (await estadoVisor(page)).centro).toBe('azul');
    comprobarAjustada(await estadoVisor(page), 'horizontal 390');
    if (browserName === 'chromium') await page.screenshot({ path: path.join(CAPTURAS, 'visor-celular-horizontal-390x844.png') });
    await page.keyboard.press('Escape');
    await expect(visor(page)).toBeHidden();

    // «Las fichas que elijas», también en «Todas»: la foto de la ficha 2.
    await alcance(page, 'elegidas');
    await buscar(page);
    await contarAnalisis(page);
    await expect(filas(page)).toHaveCount(4);
    await miniatura(page, 3).click();
    await expect(page.getByRole('dialog', { name: /^Ficha 2 · Color 1/ })).toBeVisible();
    await expect.poll(async () => (await estadoVisor(page)).centro).toBe('verde');
    await botonVisor(page, 'Cerrar la foto').click();
    await expect(visor(page)).toBeHidden();
    await expect(nombre(page, 0)).toHaveValue('ROJO VINO');
    expect(await analisis(page)).toBe(0);
    expect(escrituras.lista).toEqual([]);
    expect(errores).toEqual([]);
  });
});

test('3 · sin foto, carga fallida, respuesta tardía de una foto anterior; solo se liberan las URL del visor; cerrar sesión cierra el visor', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargar(page, exportacionVisor('visor-3'));
  await abrirAsistente(page);
  await buscar(page);
  await expect(filas(page)).toHaveCount(3);
  // Las URL que se liberen desde ahora (para comprobar que las de las miniaturas siguen vivas).
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    w.__liberadas = [];
    const real = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (u) => { w.__liberadas.push(u); real(u); };
  });

  // Carga fallida: se dice dentro del visor; cerrar no afecta al asistente.
  await page.evaluate(() => { const w = /** @type {any} */ (window); w.__cargarReal = w.GamaTallaVisorFoto.ajustes.cargar; w.GamaTallaVisorFoto.ajustes.cargar = () => Promise.reject(new Error('prueba')); });
  await miniatura(page, 1).click();
  await expect(visor(page).locator('.visor-foto-estado')).toHaveText('No pudimos abrir esta foto. Cierra el visor y vuelve a intentarlo: nada del asistente cambió.');
  await expect(botonVisor(page, 'Acercar')).toHaveAttribute('aria-disabled', 'true');
  await botonVisor(page, 'Acercar').click({ force: true }); // no hace nada (aria-disabled)
  await expect(nivel(page)).toHaveText('100 %');
  await botonVisor(page, 'Cerrar la foto').click();
  await expect(visor(page)).toBeHidden();
  await expect(importador(page)).toBeVisible();
  await expect(filas(page)).toHaveCount(3);

  // Respuesta tardía: la foto 1 (roja) se retiene; se cierra y se abre la 2 (azul); al llegar la roja, se descarta.
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    const V = w.GamaTallaVisorFoto;
    w.__retenidas = [];
    let n = 0;
    V.ajustes.cargar = (url) => {
      n += 1;
      const p = w.__cargarReal(url);
      if (n > 1) return p;
      return new Promise((ok, mal) => w.__retenidas.push(() => p.then(ok, mal)));
    };
  });
  await miniatura(page, 0).click();
  await expect(visor(page).locator('.visor-foto-estado')).toHaveText('Cargando la foto…');
  await page.keyboard.press('Escape');
  await expect(visor(page)).toBeHidden();
  await miniatura(page, 1).click();
  await expect.poll(async () => (await estadoVisor(page)).centro).toBe('azul');
  const azul = await estadoVisor(page);
  await page.evaluate(() => Promise.all(/** @type {any} */ (window).__retenidas.map((f) => f())));
  await page.waitForTimeout(300);
  const tras = await estadoVisor(page);
  expect(tras.centro).toBe('azul');
  expect([tras.nw, tras.nh, tras.src]).toEqual([azul.nw, azul.nh, azul.src]);
  await expect(page.getByRole('dialog', { name: /^Ficha 1 · Color 2/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const w = /** @type {any} */ (window); w.GamaTallaVisorFoto.ajustes.cargar = w.__cargarReal; });

  // Solo se liberaron URL creadas por el visor: las miniaturas siguen cargando (también al repintar).
  const miniaturas = await asistente(page).locator('.importador-sugerir-ampliar img').evaluateAll((l) => l.map((n) => /** @type {HTMLImageElement} */ (n).src));
  const liberadas = await page.evaluate(() => /** @type {any} */ (window).__liberadas);
  expect(liberadas.length).toBeGreaterThan(0);
  expect(liberadas.filter((u) => miniaturas.includes(u))).toEqual([]);
  await asistente(page).locator('summary').click();
  await asistente(page).locator('summary').click();
  await expect(filas(page)).toHaveCount(3);
  // Las miniaturas cargan al acercarse a la pantalla (loading=lazy): se recorren para esperar a todas.
  await expect.poll(() => asistente(page).locator('.importador-sugerir-ampliar img').evaluateAll((l) => l.every((n) => { n.scrollIntoView({ block: 'center' }); return /** @type {HTMLImageElement} */ (n).complete && /** @type {HTMLImageElement} */ (n).naturalWidth > 0; }))).toBe(true);

  // Sin foto: la fila lo dice y no ofrece ampliar.
  const color3 = importador(page).locator('.importador-ficha .importador-color').nth(2);
  await color3.getByRole('button', { name: /^Quitar la foto 1 de/ }).click();
  await asistente(page).locator('summary').click();
  await asistente(page).locator('summary').click();
  await expect(fila(page, 2).locator('.importador-color-sinfoto')).toHaveText('Sin foto');
  await expect(fila(page, 2).getByRole('button', { name: /^Ampliar/ })).toHaveCount(0);
  await expect(miniatura(page, 0)).toBeVisible();

  // Perder la sesión (o cerrar el importador) con el visor abierto: se cierran los dos y el fondo se libera.
  await miniatura(page, 0).click();
  await expect.poll(async () => (await estadoVisor(page)).centro).toBe('rojo');
  await page.evaluate(() => window.GamaTallaImportador.alPerderAcceso());
  await expect(visor(page)).toBeHidden();
  await expect(importador(page)).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.classList.contains('con-dialogo'))).toBe(false);
});

test('4 · durante un guardado retenido: el visor funciona (abrir, acercar, cerrar) y la edición del asistente sigue bloqueada, también en lo que se repinta', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  // La comprobación de capacidad (solo lectura) se consulta al cargar y el guardado la espera: se retiene desde el inicio.
  const retenida = { pendientes: [], activo: true };
  await page.route(/\/rest\/v1\/rpc\/fn_plazo_capacidades/, (route) => { if (!retenida.activo) return route.continue(); retenida.pendientes.push(route); });
  await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargar(page, exportacionVisor('visor-4', { conColor: true }));
  // Categoría y precio de venta para todas: el guardado llega al servidor.
  await importador(page).locator('#imp-ajustes summary.importador-ajustes-resumen').click();
  await elegirCategoria(importador(page).locator('#imp-ajustes'), 'URBANAS');
  await importador(page).locator('#imp-ajustes').getByLabel('Sumar al precio del proveedor (COP)').fill('20000');
  await importador(page).locator('#imp-ajustes').getByRole('button', { name: /^Aplicar ajustes/ }).click();
  await expect(importador(page).locator('#imp-ajustes-estado')).toContainText('2 fichas actualizadas');
  await importador(page).locator('#imp-ajustes summary.importador-ajustes-resumen').click();
  await abrirAsistente(page);
  await buscar(page);
  await nombre(page, 1).fill('AZUL REY');

  const escrituras = contarEscrituras(page);
  await contarAnalisis(page);
  await importador(page).locator('#importador-guardar').click();
  await expect(importador(page).locator('#importador-guardar')).toBeDisabled();
  await expect.poll(() => retenida.pendientes.length).toBeGreaterThan(0);

  // Edición bloqueada (y marcada); la miniatura, no.
  await expect(nombre(page, 1)).toBeDisabled();
  await expect(nombre(page, 1)).toHaveAttribute('data-bloqueo-guardado', '1');
  await expect(elegir(page, 1)).toBeDisabled();
  await expect(asistente(page).locator('#imp-sugerir-aplicar')).toBeDisabled();
  await expect(asistente(page).getByRole('button', { name: /^Buscar sugerencias/ })).toBeDisabled();
  await expect(asistente(page).locator('#imp-sugerir-alcance-elegidas')).toBeDisabled();
  await expect(miniatura(page, 1)).toBeEnabled();
  await expect(miniatura(page, 1)).not.toHaveAttribute('data-bloqueo-guardado', /.*/);
  await miniatura(page, 1).click();
  await expect.poll(async () => (await estadoVisor(page)).centro).toBe('azul');
  await botonVisor(page, 'Acercar').click();
  await expect(nivel(page)).toHaveText('150 %');
  await botonVisor(page, 'Ajustar imagen').click();
  await expect(nivel(page)).toHaveText('100 %');
  await page.keyboard.press('Escape');
  await expect(visor(page)).toBeHidden();
  await expect.poll(() => enfocado(page), { message: 'el foco vuelve a la miniatura' }).toBe(await miniatura(page, 1).getAttribute('id'));
  await expect(importador(page).locator('#importador-guardar')).toBeDisabled(); // sigue guardando

  // Repintar el asistente mientras se guarda: lo nuevo nace bloqueado (antes de cualquier tarea), la miniatura no.
  const alNacer = await page.evaluate(() => new Promise((ok) => {
    const d = /** @type {HTMLDetailsElement} */ (document.getElementById('imp-sugerir'));
    d.addEventListener('toggle', () => {
      d.addEventListener('toggle', () => {
        const n = /** @type {HTMLInputElement} */ (document.querySelector('#imp-sugerir input[data-sug="nombre"]'));
        const m = /** @type {HTMLButtonElement} */ (document.querySelector('#imp-sugerir [data-imp="sug-ampliar"]'));
        ok({ nombre: [n.disabled, n.dataset.bloqueoGuardado || ''], miniatura: [m.disabled, m.dataset.bloqueoGuardado || ''], otro: n !== null });
      }, { once: true });
      d.open = true;
    }, { once: true });
    d.open = false;
  }));
  expect(alNacer).toEqual({ nombre: [true, '1'], miniatura: [false, ''], otro: true });
  await miniatura(page, 0).click();
  await expect.poll(async () => (await estadoVisor(page)).centro).toBe('rojo');
  await botonVisor(page, 'Cerrar la foto').click();
  expect(escrituras.lista).toEqual([]);
  expect(await analisis(page)).toBe(0);

  // Al terminar, la edición vuelve donde corresponde y no queda ninguna marca del guardado.
  retenida.activo = false;
  for (const r of retenida.pendientes.splice(0)) await r.continue();
  await expect(importador(page).locator('#importador-resultado')).toContainText('Se guardaron 2 de 2 fichas como ocultas.', { timeout: 120000 });
  await expect(importador(page).locator('[data-bloqueo-guardado]')).toHaveCount(0);
  expect(await productos24()).toHaveLength(2);
});

/* El asistente real con un contexto de importador simulado (como en sugerir-colores-correcciones.spec.js), para fijar
   recuerdos ANTIGUOS con tono en la memoria real (IndexedDB) y comprobar qué cambia al aplicar. */
test('5 · recuerdos antiguos con tono: aplicar cambia solo el nombre; muestra y «Círculo / Foto» no cambian; los recuerdos siguen siendo válidos', async ({ page }) => {
  await entrarAlPanel(page, admin, { seguirVistas: false });
  const r = await page.evaluate(async () => {
    const w = /** @type {any} */ (window);
    const S = w.GamaTallaSugerirColores;
    const real = w.GamaTallaBorradores;
    const H = ['a', 'b', 'c'].map((x) => x.repeat(64));
    const P = 'perfil:proveedor-a';
    const ambito = `prueba-visor|${Math.random().toString(36).slice(2)}`;
    const nodo = (e, c, t) => { const n = document.createElement(e); if (c) n.className = c; if (t !== undefined && t !== null) n.textContent = t; return n; };
    const boton = (t, a, c, datos = {}) => { const b = nodo('button', c, t); b.type = 'button'; b.dataset.imp = a; Object.assign(b.dataset, datos); return b; };
    // Tres colores: sin tono (círculo), con tono elegido por la persona (foto) y sin tono (foto).
    const colores = [['', 'circulo'], ['#112233', 'foto'], ['', 'foto']].map(([muestra, forma], j) => ({
      clave: `v1c${j + 1}`, color: '', texto: '', mensaje: '', muestra, forma, editados: new Set(), revisar: new Set(['color']),
      fotos: [{ clave: `fv-${j}`, estado: 'lista', identidad: { exacta: H[j] }, vistaPrevia: '', blob: null }]
    }));
    const lote = { fichas: [{ clave: 'v1', etiqueta: 'MODELO VISOR', estado: 'pendiente', colores }] };
    const ctx = {
      $: (s) => document.querySelector(s), nodo, boton, mayus: (t) => String(t).toUpperCase(), pestana: 'prueba',
      lote: () => lote, fichaActiva: () => lote.fichas[0], numero: () => 1, etiquetaFicha: (f) => f.etiqueta, editable: () => true,
      colorDe: (k) => { for (const f of lote.fichas) for (const c of f.colores) if (c.clave === k) return { ficha: f, color: c }; return null; },
      colorDelMensaje: () => '', proveedor: () => P, nombreProveedor: () => 'Proveedor A',
      almacen: () => real, almacenOk: () => true, ambito: () => ambito, repintarFicha: () => {}, programarGuardado: () => {}, alRecordar: () => {}
    };
    // Recuerdos ANTIGUOS, con tono (como los de una memoria exportada antes de este cambio).
    const antiguos = [[H[0], 'MORADO', '#c9b9e7'], [H[1], 'GRIS', '#808080'], [H[2], 'BEIGE', '#e8dcc8']].map(([exacta, nombre, tono]) => S.recuerdoLimpio({ proveedor: P, exacta, nombre, tono, cuando: '2026-11-01T10:00:00.000Z' }));
    await real.guardarColores(ambito, { poner: antiguos });
    const sug = S.crear(ctx);
    const caja = nodo('div');
    caja.addEventListener('click', (e) => { const b = /** @type {HTMLElement} */ (e.target).closest('[data-imp]'); if (b?.dataset.imp.startsWith('sug-')) sug.alClic(b.dataset.imp, b); });
    caja.addEventListener('input', (e) => sug.alEscribir(e.target));
    caja.addEventListener('change', (e) => sug.alEscribir(e.target));
    document.body.append(caja);
    caja.append(sug.pintar());
    sug.alAlternar({ id: 'imp-sugerir', open: true });
    const clic = (a) => { const b = document.createElement('button'); sug.alClic(a, b); };
    clic('sug-buscar');
    const esperar = async (re) => { for (let i = 0; i < 100; i += 1) { if (re.test(document.getElementById('imp-sugerir-aviso')?.textContent || '')) return; await new Promise((x) => setTimeout(x, 50)); } throw new Error('sin aviso'); };
    await esperar(/Búsqueda terminada/);
    const sec = /** @type {HTMLElement} */ (document.getElementById('imp-sugerir'));
    const vista = {
      tono: /Usar también el tono/.test(sec.textContent || ''),
      casillas: [...sec.querySelectorAll('.importador-sugerir-fila input[type="checkbox"]')].map((k) => k.closest('label')?.textContent?.trim()),
      nombres: [...sec.querySelectorAll('.importador-sugerir-fila input[data-sug="nombre"]')].map((n) => /** @type {HTMLInputElement} */ (n).value),
      sinFoto: sec.querySelectorAll('.importador-sugerir-fila .importador-color-sinfoto').length,
      ampliar: sec.querySelectorAll('[data-imp="sug-ampliar"]').length
    };
    clic('sug-aplicar');
    await esperar(/Nombres aplicados/);
    const memoria = (await real.leerColores(ambito)).map((x) => `${x.exacta.slice(0, 1)}:${x.nombre}`).sort();
    caja.remove();
    return {
      vista, memoria,
      despues: colores.map((c) => [c.color, c.muestra, c.forma]),
      // Un respaldo antiguo con tono se sigue leyendo igual (el tono se conserva en el registro, en mayúsculas).
      compatible: S.recuerdoLimpio({ proveedor: P, exacta: H[0], nombre: 'Morado', tono: '#c9b9e7' })?.tono
    };
  });
  expect(r.vista).toEqual({ tono: false, casillas: ['Elegir', 'Elegir', 'Elegir'], nombres: ['MORADO', 'GRIS', 'BEIGE'], sinFoto: 3, ampliar: 0 });
  expect(r.despues).toEqual([['MORADO', '', 'circulo'], ['GRIS', '#112233', 'foto'], ['BEIGE', '', 'foto']]);
  expect(r.memoria).toEqual(['a:MORADO', 'b:GRIS', 'c:BEIGE']);
  expect(r.compatible).toBe('#C9B9E7');
});
