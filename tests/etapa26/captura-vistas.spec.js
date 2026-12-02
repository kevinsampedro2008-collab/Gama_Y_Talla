// @ts-check
/* Etapa 26 · «Leer una captura» en 320, 360, 390 px (táctil) y escritorio: sin desbordes, controles de 44 px, acciones a
 * la vista y el recorte ajustable con el dedo (tiradores) y con los controles de cada borde. Capturas de pantalla como
 * evidencia (CAPTURAS26). OCR REAL. SOLO contra 8770 y el Supabase LOCAL. Emulación de Playwright: no son dispositivos
 * físicos (ni Safari de iPhone ni Chrome de Android reales).
 */
import { test, expect } from '@playwright/test';
import {
  exigirAislado, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, limpiar26, prepararCapturas, CAPTURA_REAL, hayCapturaReal,
  ventana, abrirLeerCaptura, leerCaptura, usarEnFicha, recorteActual, fotosDe, capturarPantalla, fichaAMano
} from './ayudas26.js';

test.setTimeout(240000);
const VISTAS = [
  { nombre: '320', viewport: { width: 320, height: 640 }, tactil: true },
  { nombre: '360', viewport: { width: 360, height: 780 }, tactil: true },
  { nombre: '390', viewport: { width: 390, height: 844 }, tactil: true },
  { nombre: '1440', viewport: { width: 1440, height: 900 }, tactil: false }
];

let admin; let capturas;
test.beforeAll(async ({}, info) => {
  exigirAislado();
  admin = await crearUsuario(`etapa26v-${info.project.name}-${Date.now().toString(36)}@gamaytalla.test`);
  await hacerAdmin(admin.id);
  capturas = await prepararCapturas();
});
test.afterAll(async () => { await limpiar26().catch(() => null); if (admin) { await quitarAdmin(admin.id).catch(() => null); await borrarUsuario(admin.id); } });

// Desborde horizontal de la ventana y controles visibles de menos de 44 px de alto (zona táctil).
const revisarVentana = (page) => page.locator('dialog#leer-captura').evaluate((d) => {
  const pequenos = [...d.querySelectorAll('button, input[type="checkbox"], input[type="radio"], input[type="range"], summary, label.boton')]
    .filter((n) => n.offsetParent !== null && n.getClientRects().length)
    .map((n) => { const caja = (n.closest('.casilla') || n).getBoundingClientRect(); return { n: n.textContent?.trim() || n.id || n.tagName, alto: caja.height }; })
    .filter((x) => x.alto < 43.5);
  return { desborde: Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth), pequenos };
});

for (const vista of VISTAS) {
  test.describe(`vista ${vista.nombre}`, () => {
    test.use({ viewport: vista.viewport, hasTouch: vista.tactil });
    test(`leer, ajustar y usar una captura (${vista.nombre} px)`, async ({ page, browserName }) => {
      await entrarAlPanel(page, admin);
      const c0 = await fichaAMano(page);
      await abrirLeerCaptura(c0);
      const v = ventana(page);
      let r = await revisarVentana(page);
      expect(r.desborde).toBeLessThanOrEqual(0);
      expect(r.pequenos).toEqual([]);
      await page.waitForTimeout(350); // fin de la entrada de la ventana (200 ms) antes de la captura de pantalla
      await capturarPantalla(page, `captura-elegir-${vista.nombre}-${browserName}`);
      const ruta = hayCapturaReal() ? CAPTURA_REAL : capturas.ficticia;
      await leerCaptura(page, ruta);
      r = await revisarVentana(page);
      expect(r.desborde).toBeLessThanOrEqual(0);
      expect(r.pequenos).toEqual([]);
      // Las acciones siempre a la vista (pie fijo) y la imagen del recorte entera dentro de la ventana.
      await expect(usarEnFicha(page)).toBeInViewport({ ratio: 1 });
      await expect(v.getByRole('button', { name: 'Cancelar' })).toBeInViewport({ ratio: 1 });
      const recorte = await v.locator('#leer-captura-recorte').boundingBox();
      expect(recorte.x).toBeGreaterThanOrEqual(0);
      expect(recorte.x + recorte.width).toBeLessThanOrEqual(vista.viewport.width);
      await capturarPantalla(page, `captura-revision-${vista.nombre}-${browserName}`);
      // Tirador derecho con el puntero (también en las vistas táctiles): 40 px de la captura hacia dentro.
      const antes = await recorteActual(page);
      await v.locator('#leer-captura-recorte').scrollIntoViewIfNeeded();
      const caja = await v.locator('#leer-captura-recorte').boundingBox();
      const t = await v.locator('.leer-captura-tirador.es-derecha').boundingBox();
      const escala = caja.width / (hayCapturaReal() ? 522 : 540);
      expect(t.width).toBeGreaterThanOrEqual(44); // zona táctil del tirador
      await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2);
      await page.mouse.down();
      await page.mouse.move(t.x + t.width / 2 - 40 * escala, t.y + t.height / 2, { steps: 5 });
      await page.mouse.up();
      const tras = await recorteActual(page);
      expect(Math.abs(tras.derecha - (antes.derecha - 40))).toBeLessThanOrEqual(Math.ceil(1 / escala) + 1);
      // Y con el control del borde (accesible): vuelve a la propuesta con «Restablecer».
      if (!(await v.locator('#leer-captura-fino').evaluate((d) => d.open))) await v.locator('#leer-captura-fino > summary').click();
      await v.locator('#leer-captura-borde-izquierda').fill('30');
      expect((await recorteActual(page)).izquierda).toBe(30);
      await v.locator('#leer-captura-fino').getByRole('button', { name: 'Restablecer la propuesta' }).click();
      expect(await recorteActual(page)).toEqual(antes);
      await v.locator('#leer-captura-datos-titulo').scrollIntoViewIfNeeded();
      await capturarPantalla(page, `captura-datos-${vista.nombre}-${browserName}`);
      await usarEnFicha(page).click();
      await expect(v).toBeHidden();
      await fotosDe(c0, 1);
      await c0.locator('.importador-captura').scrollIntoViewIfNeeded();
      await capturarPantalla(page, `captura-ficha-${vista.nombre}-${browserName}`);
    });
  });
}
