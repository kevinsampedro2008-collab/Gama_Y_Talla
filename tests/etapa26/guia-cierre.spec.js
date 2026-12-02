// @ts-check
/* Etapa 26 (corrección 3) · La «X» de la guía de tallas sigue visible y pulsable al ir a las guías del proveedor.
 *
 * Antes: los títulos ocultos de las tablas (`caption.sr-only`, absolutos) se referían a `.modal-caja`, no al cuerpo
 * desplazable. El panel entero desbordaba (medido: 8712 px a 390 px y 7552 px a 1440 px) y «Ver también las guías del
 * proveedor» desplazaba también la cabecera: la «X» quedaba en y = −87 (celular) y y = −46 (escritorio), fuera de la
 * pantalla y sin recibir el clic. `.guia-cuerpo` lleva ahora `position: relative`.
 *
 * Se comprueba con un catálogo FICTICIO de cinco marcas con guía (varias tablas, el caso del fallo):
 *  - la «X» dentro de la pantalla y recibiendo el clic en su centro ANTES de que Playwright la desplace;
 *  - el panel sin desbordamiento propio y el cuerpo desplazándose solo;
 *  - ampliar una guía, cerrar la ampliación y después cerrar la guía con esa misma «X»;
 *  - reapertura y devolución del foco;
 *  - los textos accesibles de las tablas siguen ahí.
 * Solo lectura de la tienda del entorno aislado 8770; el catálogo ficticio se borra al terminar.
 */
import { test, expect } from '@playwright/test';
import { exigirAislado, crearCatalogoGuia, limpiarCatalogoGuia, capturarPantalla, MARCAS_GUIA } from './ayudas26.js';
import { nuevaPagina, irATienda } from '../etapa9/ayudas.js';

test.setTimeout(180000);
const VISTAS = [
  { nombre: '390', ancho: 390, alto: 844, tactil: true },
  { nombre: '1440', ancho: 1440, alto: 900, tactil: false }
];

test.beforeAll(async () => { exigirAislado(); await crearCatalogoGuia(); });
test.afterAll(async () => { await limpiarCatalogoGuia().catch(() => null); });

/* Estado real de la «X» sin tocar la página: posición, si cabe entera en la pantalla y si el punto central le llega
   (elementFromPoint). No vale toBeVisible(): Playwright desplazaría el elemento antes de mirarlo. */
const estadoX = (pagina) => pagina.evaluate(() => {
  const boton = document.querySelector('#guia-tallas .guia-cabecera .boton-cerrar');
  const r = boton.getBoundingClientRect();
  const caja = document.querySelector('#guia-tallas .modal-caja');
  const cuerpo = document.querySelector('#guia-tallas .guia-cuerpo');
  const encima = document.elementFromPoint(Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2));
  return {
    y: Math.round(r.y), abajo: Math.round(r.bottom), alto: Math.round(r.height),
    dentro: r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth,
    recibeClic: Boolean(encima && (boton === encima || boton.contains(encima))),
    desbordePanel: Math.round(caja.scrollHeight - caja.clientHeight),
    desplazamientoPanel: Math.round(caja.scrollTop),
    desplazamientoCuerpo: Math.round(cuerpo.scrollTop)
  };
});

/* La hoja del celular entra con una animación (hoja-entrar, 360 ms): se espera a que la X deje de moverse antes de medir,
   igual que haría alguien que mira la pantalla. */
async function xQuieta(pagina) {
  await expect.poll(async () => {
    const a = (await estadoX(pagina)).y;
    await pagina.waitForTimeout(120);
    return Math.abs((await estadoX(pagina)).y - a);
  }, { timeout: 10000 }).toBeLessThan(0.5);
  return estadoX(pagina);
}

for (const vista of VISTAS) {
  test(`la X sigue visible y pulsable al abrir las guías del proveedor (${vista.nombre} px)`, async ({ browser, browserName }) => {
    const { contexto, pagina, problemas } = await nuevaPagina(browser, browserName, vista);
    try {
      await irATienda(pagina);
      await pagina.locator('footer [data-abrir-guia]').click();
      const guia = pagina.locator('#guia-tallas');
      await expect(guia).toHaveJSProperty('open', true);
      // Varias marcas con tabla: el escenario del fallo.
      // Al menos las cinco del catálogo ficticio (puede haber más si quedan modelos de otras pruebas).
      expect(await guia.locator('#guia-marcas .guia-marca').count()).toBeGreaterThanOrEqual(MARCAS_GUIA.length);
      await expect(guia.locator('#guia-marcas table')).not.toHaveCount(0);
      const titulos = await guia.locator('#guia-marcas caption.sr-only').allTextContents();
      expect(titulos.length, 'los títulos accesibles de las tablas siguen').toBeGreaterThanOrEqual(MARCAS_GUIA.length);
      expect(titulos.every((t) => t.trim().length > 0)).toBe(true);

      const antes = await xQuieta(pagina);
      expect(antes.dentro, 'la X se ve al abrir la guía').toBe(true);
      expect(antes.desbordePanel, 'el panel no desborda por su cuenta').toBe(0);

      // El salto a las guías del proveedor: lo que sacaba la cabecera de la pantalla.
      await guia.getByRole('button', { name: /Ver también las guías del proveedor/ }).click();
      await expect(guia.locator('#guia-proveedor')).toBeInViewport();
      await pagina.waitForTimeout(800); // el desplazamiento suave termina
      const despues = await xQuieta(pagina);
      expect(despues.dentro, `la X sigue dentro de la pantalla (y=${despues.y})`).toBe(true);
      expect(despues.recibeClic, 'el centro de la X recibe el clic').toBe(true);
      expect(despues.desbordePanel, 'el panel sigue sin desbordar').toBe(0);
      expect(despues.desplazamientoPanel, 'el panel no se desplaza: lo hace su cuerpo').toBe(0);
      expect(despues.desplazamientoCuerpo, 'el cuerpo sí se desplazó hasta las guías').toBeGreaterThan(0);
      await capturarPantalla(pagina, `guia-x-${vista.nombre}-${browserName}`);

      // Ampliar una guía, cerrar la ampliación y después cerrar la guía con esa misma X.
      const ampliar = guia.getByRole('button', { name: 'Ampliar guía de hombre' });
      await ampliar.click();
      const zoom = pagina.locator('#guia-zoom');
      await expect(zoom).toHaveJSProperty('open', true);
      await zoom.getByRole('button', { name: 'Cerrar ampliación' }).click();
      await expect(zoom).toHaveJSProperty('open', false);
      await expect(guia).toHaveJSProperty('open', true);
      await expect(ampliar).toBeFocused();
      const trasZoom = await xQuieta(pagina);
      expect(trasZoom.dentro, 'la X sigue dentro tras cerrar la ampliación').toBe(true);
      expect(trasZoom.recibeClic).toBe(true);

      // Se cierra con un clic normal en la X (sin que Playwright tenga que desplazarla).
      await guia.locator('.guia-cabecera .boton-cerrar').click();
      await expect(guia).toHaveJSProperty('open', false);
      await expect(pagina.locator('footer [data-abrir-guia]')).toBeFocused();

      // Reapertura: todo vuelve arriba y la X se ve otra vez.
      await pagina.locator('footer [data-abrir-guia]').click();
      await expect(guia).toHaveJSProperty('open', true);
      const reabierta = await xQuieta(pagina);
      expect(reabierta.dentro).toBe(true);
      expect(reabierta.recibeClic).toBe(true);
      expect(reabierta.desplazamientoCuerpo, 'la guía vuelve a empezar arriba').toBe(0);
      await pagina.keyboard.press('Escape');
      await expect(guia).toHaveJSProperty('open', false);
      expect(problemas).toEqual([]);
    } finally {
      await contexto.close().catch((e) => { if (!/removeBrowserContext|_maybeDontRestoreTabs/.test(String(e?.message))) throw e; });
    }
  });
}
