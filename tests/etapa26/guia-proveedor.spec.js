// @ts-check
/* Etapa 26 · Guías del proveedor (Hombre y Dama) dentro de la guía de tallas de la tienda.
 *  - Se piden al abrir la guía (no antes); en pantallas estrechas solo la que se ve.
 *  - Celular: pestañas Hombre · Dama (clic y teclado). Escritorio: las dos, una junto a otra.
 *  - Completas y en su proporción (720 × 1280), sin nada encima; rotuladas como del proveedor y no oficiales.
 *  - Ampliar: imagen completa ajustada, acercar y alejar, «Cerrar» visible; Escape y el foco vuelve a su botón.
 *  - Transcripción exacta (con «40/41»), las tablas verificadas siguen y los cuatro accesos (cabecera, portada,
 *    detalle y pie) abren la misma guía.
 * Solo lectura (tienda del entorno aislado 8770, catálogo local de data/productos.json). Emulación de Playwright.
 */
import { exigirAislado, capturarPantalla } from './ayudas26.js';
import { test, expect } from '@playwright/test';
import { nuevaPagina, irATienda, abrirDetalle } from '../etapa9/ayudas.js';

test.setTimeout(120000);
const VISTAS26 = [
  { nombre: '320', ancho: 320, alto: 640, tactil: true },
  { nombre: '360', ancho: 360, alto: 780, tactil: true },
  { nombre: '390', ancho: 390, alto: 844, tactil: true },
  { nombre: '1440', ancho: 1440, alto: 900, tactil: false }
];
const TABLAS = {
  hombre: [
    ['Nike', ['37', '38', '39', '40/41', '42'], ['7', '8', '8.5', '9.5', '10'], ['40', '41', '42', '43', '44'], ['25', '26', '26.5', '27.5', '28']],
    ['Adidas', ['37', '38', '39', '40/41', '42'], ['7', '8', '8.5', '9.5', '10'], ['40', '41', '42', '43', '44'], ['25', '26', '26.5', '27.5', '28']],
    ['Reebok', ['37', '38', '39', '40/41', '42'], ['7.5', '8.5', '9', '10', '10.5'], ['40', '41', '42', '43', '44'], ['25', '26', '26.5', '27.5', '28']]
  ],
  dama: [
    ['Nike', ['35', '36', '37', '38'], ['5.5', '6.5', '7', '8'], ['36', '37', '38', '39'], ['22.5', '23.5', '24', '24.5']],
    ['Adidas', ['35', '36', '37', '38'], ['5', '6', '6.5', '7.5'], ['36', '37', '38', '39'], ['22.5', '23.5', '24', '24.5']],
    ['Puma, Reebok y Le Coq Sportif', ['35', '36', '37', '38'], ['6', '7', '7.5', '8.5'], ['36', '37', '38', '39'], ['22.5', '23.5', '24', '24.5']]
  ]
};
test.beforeAll(() => exigirAislado());
/* Firefox de Playwright falla a veces AL CERRAR el contexto («Browser.removeBrowserContext … _maybeDontRestoreTabs»), ya
   terminadas todas las comprobaciones: es un error interno del navegador de pruebas, no de la página. Solo ese se tolera. */
async function cerrarContexto(contexto) {
  await contexto.close().catch((e) => { if (!/removeBrowserContext|_maybeDontRestoreTabs/.test(String(e?.message))) throw e; });
}

// ¿La imagen se ve completa, en su proporción y sin ningún elemento encima?
async function revisarImagen(pagina, figura) {
  const img = figura.locator('img');
  await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBe(720);
  // A la vista y quieta (la guía pudo estar desplazándose con suavidad).
  await img.scrollIntoViewIfNeeded();
  await expect.poll(async () => { const a = (await img.boundingBox()).y; await pagina.waitForTimeout(120); return Math.abs((await img.boundingBox()).y - a); }).toBeLessThan(0.5);
  const r = await img.evaluate((i) => {
    const b = i.getBoundingClientRect();
    const marco = i.closest('.guia-proveedor-marco').getBoundingClientRect();
    // Puntos de la imagen dentro de la parte visible del panel (lo que queda fuera se ve al desplazarse).
    const zona = i.closest('.guia-cuerpo').getBoundingClientRect();
    const puntos = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.2, 0.75], [0.8, 0.9], [0.5, 0.15]]
      .map(([x, y]) => [b.left + b.width * x, b.top + b.height * y]).filter(([, y]) => y > zona.top + 2 && y < zona.bottom - 2);
    const encima = puntos.map(([x, y]) => document.elementFromPoint(x, y)).filter((n) => n && n !== i);
    return { vistos: puntos.length, ancho: b.width, alto: b.height, natural: [i.naturalWidth, i.naturalHeight], dentro: b.left >= marco.left - 0.5 && b.right <= marco.right + 0.5 && b.top >= marco.top - 0.5 && b.bottom <= marco.bottom + 0.5, encima: encima.map((n) => n.className || n.tagName) };
  });
  expect(r.natural).toEqual([720, 1280]);
  expect(Math.abs(r.alto / r.ancho - 1280 / 720)).toBeLessThan(0.01);
  expect(r.dentro).toBe(true);
  expect(r.vistos).toBeGreaterThan(0);
  expect(r.encima, 'nada tapa la imagen').toEqual([]);
  return r;
}

for (const vista of VISTAS26) {
  test.describe(`guías del proveedor · ${vista.nombre} px`, () => {
    test('carga al abrir, composición, legibilidad, ampliación y transcripción', async ({ browser, browserName }) => {
      const { contexto, pagina, problemas } = await nuevaPagina(browser, browserName, vista);
      try {
        const pedidas = [];
        pagina.on('request', (r) => { if (/\/assets\/images\/guias\//.test(r.url())) pedidas.push(r.url().replace(/^.*\//, '')); });
        await irATienda(pagina);
        expect(pedidas, 'nada se pide antes de abrir la guía').toEqual([]);
        await pagina.locator('footer [data-abrir-guia]').click();
        const guia = pagina.locator('#guia-tallas');
        await expect(guia).toBeVisible();
        // Las tablas verificadas de siempre siguen ahí, antes de las del proveedor.
        await expect(guia.locator('#guia-marcas .guia-marca').first()).toBeVisible();
        await guia.getByRole('button', { name: /Ver también las guías del proveedor/ }).click();
        const seccion = guia.locator('#guia-proveedor');
        await expect(seccion).toBeInViewport();
        await expect(seccion.getByRole('heading', { name: 'Guías del proveedor' })).toBeVisible();
        await expect(seccion).toContainText('No oficial');
        await expect(seccion).toContainText('no son equivalencias oficiales de las marcas y no cambian las tallas disponibles');
        const hombre = seccion.locator('#guia-prov-hombre');
        const dama = seccion.locator('#guia-prov-dama');
        const escritorio = vista.ancho >= 960;
        if (escritorio) {
          await expect(seccion.getByRole('tablist')).toBeHidden();
          await expect(hombre).toBeVisible(); await expect(dama).toBeVisible();
          const [a, b] = [await revisarImagen(pagina, hombre), await revisarImagen(pagina, dama)];
          expect(a.ancho).toBeGreaterThanOrEqual(380); // legible: más de la mitad de su tamaño real
          expect(Math.abs(a.ancho - b.ancho)).toBeLessThan(1);
          // Una junto a otra (medidas en el mismo instante: la guía puede seguir desplazándose).
          const [ch, cd] = await seccion.locator('.guia-proveedor-marco').evaluateAll((ms) => ms.map((m) => m.getBoundingClientRect().toJSON()));
          expect(Math.abs(ch.y - cd.y)).toBeLessThan(1);
          expect(cd.x).toBeGreaterThan(ch.x + ch.width);
          expect(pedidas.sort()).toEqual(['proveedor-dama.webp', 'proveedor-hombre.webp']);
        } else {
          const tabs = seccion.getByRole('tab');
          await expect(tabs).toHaveCount(2);
          await expect(seccion.getByRole('tab', { name: 'Hombre' })).toHaveAttribute('aria-selected', 'true');
          await expect(hombre).toBeVisible(); await expect(dama).toBeHidden();
          const a = await revisarImagen(pagina, hombre);
          expect(a.ancho).toBeGreaterThanOrEqual(vista.ancho - 40);
          expect(pedidas, 'solo la que se ve').toEqual(['proveedor-hombre.webp']);
          await seccion.getByRole('tab', { name: 'Dama' }).click();
          await expect(dama).toBeVisible(); await expect(hombre).toBeHidden();
          await expect(dama).toHaveAttribute('role', 'tabpanel');
          await revisarImagen(pagina, dama);
          await pagina.keyboard.press('ArrowLeft');
          await expect(seccion.getByRole('tab', { name: 'Hombre' })).toBeFocused();
          await expect(hombre).toBeVisible();
        }
        // Nada se desborda a lo ancho dentro de la guía.
        expect(await guia.locator('.guia-cuerpo').evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0);
        await hombre.scrollIntoViewIfNeeded();
        await capturarPantalla(pagina, `guia-proveedor-${vista.nombre}-${browserName}`);
        // Transcripción exacta (con «40/41»): para lectores de pantalla, dentro de un desplegable.
        for (const [id, figura] of [['hombre', hombre], ['dama', dama]]) {
          if (!escritorio && id === 'dama') await seccion.getByRole('tab', { name: 'Dama' }).click();
          await figura.locator('summary').click();
          const tablas = await figura.locator('table').evaluateAll((ts) => ts.map((t) => [t.caption.textContent, ...[...t.rows].map((f) => [...f.cells].slice(1).map((c) => c.textContent))]));
          expect(tablas).toEqual(TABLAS[id].map(([marca, ...filas]) => [`${marca} · ${id} (según el proveedor)`, ...filas]));
          await figura.locator('summary').click();
        }
        if (!escritorio) await seccion.getByRole('tab', { name: 'Hombre' }).click();
        // Ampliar: la imagen completa a la vista, «Cerrar» visible y sin tapar la imagen.
        const ampliar = hombre.getByRole('button', { name: 'Ampliar guía de hombre' });
        await ampliar.click();
        const zoom = pagina.locator('#guia-zoom');
        await expect(zoom).toBeVisible();
        await expect(zoom.getByRole('heading', { name: 'Guía del proveedor · Hombre' })).toBeVisible();
        const cerrar = zoom.getByRole('button', { name: 'Cerrar ampliación' });
        await expect(cerrar).toBeInViewport({ ratio: 1 });
        const imagen = zoom.locator('.zoom-guia-imagen');
        await expect.poll(() => imagen.evaluate((i) => i.complete && i.naturalWidth)).toBe(720);
        const ajustada = await imagen.boundingBox();
        const vistaZoom = await zoom.locator('[data-zoom-vista]').boundingBox();
        expect(ajustada.x).toBeGreaterThanOrEqual(vistaZoom.x - 0.5);
        expect(ajustada.y + ajustada.height).toBeLessThanOrEqual(vistaZoom.y + vistaZoom.height + 0.5); // entera al abrir
        const barra = await zoom.locator('.zoom-guia-barra').boundingBox();
        expect(barra.y + barra.height).toBeLessThanOrEqual(ajustada.y + 0.5); // la barra no tapa la imagen
        await expect(zoom.locator('[data-zoom-vista]')).toBeFocused();
        await zoom.getByRole('button', { name: 'Acercar' }).click();
        await expect(zoom.locator('#guia-zoom-nivel')).toHaveText('1,5×');
        await pagina.keyboard.press('+');
        await expect(zoom.locator('#guia-zoom-nivel')).toHaveText('2×');
        expect((await imagen.boundingBox()).width).toBeGreaterThan(ajustada.width * 1.9);
        await capturarPantalla(pagina, `guia-zoom-${vista.nombre}-${browserName}`);
        await zoom.getByRole('button', { name: 'Alejar' }).click();
        await pagina.keyboard.press('0');
        await expect(zoom.locator('#guia-zoom-nivel')).toHaveText('Ajustada');
        await expect(zoom.getByRole('button', { name: 'Alejar' })).toBeDisabled();
        await pagina.keyboard.press('Escape');
        await expect(zoom).toBeHidden();
        await expect(guia).toBeVisible();
        await expect(ampliar).toBeFocused();
        // Ampliar con la propia imagen y cerrar con el botón.
        await hombre.getByRole('button', { name: 'Ampliar la guía del proveedor de hombre' }).click();
        await expect(zoom).toBeVisible();
        await cerrar.click();
        await expect(zoom).toBeHidden();
        await expect(hombre.getByRole('button', { name: 'Ampliar la guía del proveedor de hombre' })).toBeFocused();
        await pagina.keyboard.press('Escape');
        await expect(guia).toBeHidden();
        expect(problemas).toEqual([]);
      } finally { await cerrarContexto(contexto); }
    });

    test('los cuatro accesos abren la misma guía con las del proveedor', async ({ browser, browserName }) => {
      const { contexto, pagina, problemas } = await nuevaPagina(browser, browserName, vista);
      try {
        await irATienda(pagina);
        const guia = pagina.locator('#guia-tallas');
        const accesos = [
          ['cabecera', () => pagina.locator('.cabecera-acciones [data-abrir-guia]').click()],
          ['portada', async () => { const b = pagina.locator('#selector-talla [data-abrir-guia]'); await b.scrollIntoViewIfNeeded(); await b.click(); }],
          ['pie', async () => { const b = pagina.locator('footer [data-abrir-guia]'); await b.scrollIntoViewIfNeeded(); await b.click(); }]
        ];
        for (const [nombre, abrir] of accesos) {
          await abrir();
          await expect(guia, nombre).toBeVisible();
          await expect(guia.locator('#guia-proveedor img').first()).toHaveAttribute('src', /proveedor-hombre\.webp$/);
          await pagina.keyboard.press('Escape');
          await expect(guia).toBeHidden();
        }
        // Desde el detalle de un producto: se abre encima y, al cerrarla, el detalle sigue.
        const detalle = await abrirDetalle(pagina, 'SAMBA');
        await detalle.locator('.detalle-guia').click();
        await expect(guia).toBeVisible();
        await expect(guia.locator('#guia-proveedor')).toBeAttached();
        await pagina.keyboard.press('Escape');
        await expect(guia).toBeHidden();
        await expect(detalle).toBeVisible();
        await expect(detalle.locator('.detalle-guia')).toBeFocused();
        expect(problemas).toEqual([]);
      } finally { await cerrarContexto(contexto); }
    });
  });
}
