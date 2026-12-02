// @ts-check
/* Etapa 26 (corrección 3) · El texto dentro del recorte AVISA, no impide aplicar. OCR REAL.
 *
 * Antes, «Usar en esta ficha» se desactivaba con «El recorte incluye texto del mensaje». Con unas zapatillas sobre su
 * caja (la publicación de Nike Initiator que motivó el cambio) eso dejaba sin aplicar un recorte correcto: los logos, las
 * etiquetas y las palabras impresas en la zapatilla o en su caja son parte legítima de la foto.
 *  1. Captura FICTICIA con palabras dentro de la foto («NIKE» en la caja, «INITIATOR» en la zapatilla): se aplican datos
 *     y foto. La imagen no se retoca (el recorte mantiene su tamaño exacto) y no aparece ningún motivo en el pie.
 *  2. El mismo recorte bajado hasta el texto real del mensaje: aparece el aviso «El recorte podría incluir texto» y
 *     «Usar en esta ficha» SIGUE aplicando datos y foto, sin confirmación extra ni pasos añadidos.
 *  3. Lo que sí sigue impidiendo aplicar: la captura completa. Su motivo va junto al botón, con las dos alternativas.
 *  4. Cancelar no cambia la ficha; el doble clic aplica una sola vez.
 * Celular emulado (390 × 844) y escritorio (1440 × 900). SOLO 8770 y el Supabase local, con datos ficticios.
 */
import { test, expect } from '@playwright/test';
import {
  exigirAislado, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, ficha, limpiar26, ventana, campoLeido,
  abrirLeerCaptura, leerCaptura, usarEnFicha, recorteActual, fotosDe, capturarPantalla, fichaAMano, vigilarSalidas, prepararCapturaFotoConTexto
} from './ayudas26.js';

test.setTimeout(240000);
test.use({ actionTimeout: 20000 });
const MENSAJE = 'Pega aquí el mensaje de WhatsApp';

let admin; let captura;
test.beforeAll(async ({}, info) => {
  exigirAislado();
  admin = await crearUsuario(`etapa26t-${info.project.name}-${Date.now().toString(36)}@gamaytalla.test`);
  await hacerAdmin(admin.id);
  captura = await prepararCapturaFotoConTexto();
});
test.afterAll(async () => { await limpiar26().catch(() => null); if (admin) { await quitarAdmin(admin.id).catch(() => null); await borrarUsuario(admin.id); } });

const ponerBorde = async (page, k, valor) => {
  const v = ventana(page);
  if (!(await v.locator('#leer-captura-fino').evaluate((d) => d.open))) await v.locator('#leer-captura-fino > summary').click();
  await v.locator(`#leer-captura-borde-${k}`).fill(String(valor));
};

for (const vista of [{ nombre: '390', viewport: { width: 390, height: 844 }, tactil: true }, { nombre: '1440', viewport: { width: 1440, height: 900 }, tactil: false }]) {
  test.describe(`recorte con texto · ${vista.nombre} px`, () => {
    test.use({ viewport: vista.viewport, hasTouch: vista.tactil });

    test('una foto con palabras impresas se aplica, y el texto del mensaje solo avisa', async ({ page, browserName }) => {
      const fuera = vigilarSalidas(page);
      await entrarAlPanel(page, admin);
      const c0 = await fichaAMano(page);
      await abrirLeerCaptura(c0);
      await leerCaptura(page, captura);
      const v = ventana(page);
      // Los datos del mensaje se leen; las palabras de la foto no son el mensaje.
      await expect(campoLeido(page, 'marca').locator('.leer-captura-leido')).toHaveText('NIKE');
      await expect(campoLeido(page, 'publico').locator('.leer-captura-leido')).toHaveText('Hombre');
      await expect(campoLeido(page, 'tallas').locator('.leer-captura-leido')).toHaveText('40; 41; 42; 43; 44');
      // 1. El recorte propuesto contiene el logo de la caja y se puede aplicar sin avisos ni bloqueos.
      const p = await recorteActual(page);
      await expect(v.locator('#leer-captura-pie-motivo')).toHaveCount(0);
      await expect(usarEnFicha(page)).toBeEnabled();
      await capturarPantalla(page, `texto-foto-${vista.nombre}-${browserName}`);

      // 2. Hasta el mensaje: avisa, sin bloquear ni pedir confirmación.
      await ponerBorde(page, 'abajo', 640);
      const nota = v.locator('#leer-captura-recorte-nota');
      await expect(nota).toContainText('El recorte podría incluir texto. Revisa la vista previa antes de usarlo.');
      await expect(nota).not.toHaveClass(/campo-error/);
      await expect(v.locator('#leer-captura-pie-motivo')).toHaveCount(0);
      await expect(usarEnFicha(page)).toBeEnabled();
      await expect(usarEnFicha(page)).not.toHaveAttribute('aria-describedby', 'leer-captura-pie-motivo');
      // No se añadió ningún paso: solo están las acciones de siempre.
      await expect(v.locator('#leer-captura-pie').getByRole('button')).toHaveText(['Cancelar', 'Elegir otra captura', 'Usar en esta ficha']);
      await expect(v.locator('#leer-captura-sinfoto')).not.toBeChecked();
      await capturarPantalla(page, `texto-aviso-${vista.nombre}-${browserName}`);

      // 3. La captura completa sí sigue impidiendo aplicar, con el motivo junto al botón.
      await ponerBorde(page, 'arriba', 0);
      await ponerBorde(page, 'izquierda', 0);
      await ponerBorde(page, 'derecha', 540);
      await ponerBorde(page, 'abajo', 700);
      const motivo = v.locator('#leer-captura-pie-motivo');
      await expect(motivo).toContainText('El recorte ocupa toda la captura');
      await expect(motivo).toBeInViewport();
      await expect(usarEnFicha(page)).toBeDisabled();

      // Se vuelve al recorte con texto y se aplica: datos y foto, con un doble clic (una sola vez).
      await v.getByRole('button', { name: 'Restablecer la propuesta' }).click();
      await ponerBorde(page, 'abajo', 640);
      await expect(usarEnFicha(page)).toBeEnabled();
      await usarEnFicha(page).dblclick();
      await expect(v).toBeHidden();
      const f0 = ficha(page, 0);
      await expect(f0.getByLabel(/^Marca/)).toHaveValue('NIKE');
      await expect(c0.getByLabel(/^Tallas EU/)).toHaveValue('40; 41; 42; 43; 44');
      const [foto] = await fotosDe(c0, 1);
      // La imagen no se retoca: el recorte conserva su tamaño exacto (ancho de la propuesta, alto hasta el borde pedido).
      expect(foto.ancho).toBe(p.derecha - p.izquierda);
      expect(foto.alto).toBe(640 - p.arriba);
      await page.waitForTimeout(600);
      await expect(c0.locator('.editor-foto')).toHaveCount(1);
      expect(fuera).toEqual([]);
    });

    test('cancelar tras el aviso no cambia la ficha', async ({ page }) => {
      await entrarAlPanel(page, admin);
      const c0 = await fichaAMano(page);
      await c0.getByLabel(MENSAJE).fill('ADIDAS ESCRITA P26\n40 al 42 euro');
      const f0 = ficha(page, 0);
      await expect(f0.getByLabel(/^Modelo/)).toHaveValue('ESCRITA P26');
      await abrirLeerCaptura(c0);
      await leerCaptura(page, captura);
      await ponerBorde(page, 'abajo', 640);
      await expect(ventana(page).locator('#leer-captura-recorte-nota')).toContainText('podría incluir texto');
      await ventana(page).getByRole('button', { name: 'Cancelar' }).click();
      await expect(ventana(page)).toBeHidden();
      await expect(f0.getByLabel(/^Marca/)).toHaveValue('ADIDAS');
      await expect(f0.getByLabel(/^Modelo/)).toHaveValue('ESCRITA P26');
      await expect(c0.getByLabel(/^Tallas EU/)).toHaveValue('40; 41; 42');
      await expect(c0.locator('.editor-foto')).toHaveCount(0);
    });
  });
}
