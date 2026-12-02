// @ts-check
/* Etapa 26 (corrección) · Regresión con la captura REAL de la publicación de Karl Lagerfeld y el OCR REAL.
 * Antes: el texto empezaba por «EX» (la parte de arriba de la foto se leía como mensaje porque la foto, con zapatillas
 * negras casi del color del marco, se detectaba solo desde y≈360), «dama🌸» se leía «damage» y un recorte correcto se
 * rechazaba con «El recorte incluye texto del mensaje» (las «líneas» falsas estaban dentro de la foto). El botón seguía
 * pareciendo disponible y el motivo quedaba lejos de él. Corrección 3: el texto dentro del recorte solo AVISA; impedir
 * aplicar queda para la captura entera y el lado mínimo.
 *  1. Lectura: PROMOCIÓN / KARL LAGERFELD / Numeración dama / (36 A 39 EUR); marca Karl Lagerfeld, Dama, 36–39; sin
 *     modelo, precio ni referencia inventados (quedan vacíos y «Revisar»). Recorte: la foto entera (y≈14…521).
 *  2. Recorte válido aceptado (el del usuario: bordes 4 · 390 · abajo 505) y uno con texto real rechazado: el motivo va
 *     junto a «Usar en esta ficha» (desactivado), con «Ajustar el recorte» y «No añadir la foto». Lo escrito en el texto
 *     reconocido se conserva al ajustar bordes y al mostrar el error.
 *  3. Aplicar: datos y foto (una sola, también con doble clic). Cancelar no cambia la ficha.
 * Celular emulado (390 × 844, táctil) y escritorio (1440 × 900). SOLO 8770 y el Supabase local; la captura real no está
 * en el repositorio (GT_CAPTURA_KARL o la carpeta de revisiones de este equipo).
 */
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  exigirAislado, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, ficha, limpiar26, ventana, campoLeido, abrirLeerCaptura,
  leerCaptura, usarEnFicha, recorteActual, fotosDe, capturarPantalla, fichaAMano, vigilarSalidas
} from './ayudas26.js';

const KARL = process.env.GT_CAPTURA_KARL || 'C:/Users/kevin/Documents/Revisiones_Gama_Talla/adjuntos_guias_ocr/captura-karl-lagerfeld.png';
test.setTimeout(240000);
test.use({ actionTimeout: 20000 });
const MENSAJE = 'Pega aquí el mensaje de WhatsApp';

let admin;
test.beforeAll(async ({}, info) => {
  exigirAislado();
  admin = await crearUsuario(`etapa26k-${info.project.name}-${Date.now().toString(36)}@gamaytalla.test`);
  await hacerAdmin(admin.id);
});
test.afterAll(async () => { await limpiar26().catch(() => null); if (admin) { await quitarAdmin(admin.id).catch(() => null); await borrarUsuario(admin.id); } });

const ponerBorde = async (page, k, valor) => {
  const v = ventana(page);
  if (!(await v.locator('#leer-captura-fino').evaluate((d) => d.open))) await v.locator('#leer-captura-fino > summary').click();
  await v.locator(`#leer-captura-borde-${k}`).fill(String(valor));
};

for (const vista of [{ nombre: '390', viewport: { width: 390, height: 844 }, tactil: true }, { nombre: '1440', viewport: { width: 1440, height: 900 }, tactil: false }]) {
  test.describe(`Karl Lagerfeld · ${vista.nombre} px`, () => {
    test.use({ viewport: vista.viewport, hasTouch: vista.tactil });

    test('lectura limpia, recorte válido aceptado, aviso por texto sin bloqueo y aplicación única', async ({ page, browserName }) => {
      test.skip(!fs.existsSync(KARL), `Falta la captura real (${KARL}); define GT_CAPTURA_KARL.`);
      const fuera = vigilarSalidas(page);
      await entrarAlPanel(page, admin);
      const c0 = await fichaAMano(page);
      await abrirLeerCaptura(c0);
      await leerCaptura(page, KARL);
      const v = ventana(page);
      // 1. El texto reconocido: sin «EX» ni «damage»; los emojis no se leen como letras.
      const texto = await v.locator('#leer-captura-texto').inputValue();
      expect(texto.split('\n')).toEqual(['PROMOCIÓN', 'KARL LAGERFELD', 'Numeración dama', '(36 A 39 EUR)']);
      await expect(campoLeido(page, 'marca').locator('.leer-captura-leido')).toHaveText('KARL LAGERFELD');
      await expect(campoLeido(page, 'publico').locator('.leer-captura-leido')).toHaveText('Dama');
      await expect(campoLeido(page, 'tallas').locator('.leer-captura-leido')).toHaveText('36; 37; 38; 39');
      // Nada inventado: sin modelo, precio ni referencia (y «PROMOCIÓN» no es el nombre).
      for (const k of ['modelo', 'proveedor', 'referencia', 'color']) await expect(campoLeido(page, k).locator('.leer-captura-leido')).toHaveText('—');
      await expect(campoLeido(page, 'modelo')).toContainText('marcado «Revisar»');
      // La foto entera: 7…393 × 14…521 en una captura de 400 × 657 (antes empezaba en y≈360).
      await expect(v.locator('#leer-captura-recorte-estado')).toHaveClass(/es-segura/);
      const p = await recorteActual(page);
      expect(p.arriba).toBeGreaterThanOrEqual(13); expect(p.arriba).toBeLessThanOrEqual(16);
      expect(p.abajo).toBeGreaterThanOrEqual(518); expect(p.abajo).toBeLessThanOrEqual(522);
      expect(p.izquierda).toBeLessThanOrEqual(8); expect(p.derecha).toBeGreaterThanOrEqual(390);
      await expect(v.locator('#leer-captura-pie-motivo')).toHaveCount(0);
      await expect(usarEnFicha(page)).toBeEnabled();
      await capturarPantalla(page, `karl-revision-${vista.nombre}-${browserName}`);
      // 2. Una corrección escrita a mano en el texto reconocido.
      await v.locator('#leer-captura-texto').fill(`${texto}\nColor: NEGRO`);
      await expect(campoLeido(page, 'color').locator('.leer-captura-leido')).toHaveText('NEGRO');
      // El recorte del usuario (bordes 4 · 390, abajo 505): válido.
      await ponerBorde(page, 'izquierda', 4);
      await ponerBorde(page, 'derecha', 390);
      await ponerBorde(page, 'abajo', 505);
      await expect(v.locator('#leer-captura-pie-motivo')).toHaveCount(0);
      await expect(usarEnFicha(page)).toBeEnabled();
      // Hasta el texto real del mensaje: AVISA, pero deja aplicar (corrección 3). Sin motivo en el pie ni botón bloqueado.
      await ponerBorde(page, 'abajo', 600);
      await expect(v.locator('#leer-captura-recorte-nota')).toContainText('El recorte podría incluir texto');
      await expect(v.locator('#leer-captura-recorte-nota')).not.toHaveClass(/campo-error/);
      await expect(v.locator('#leer-captura-pie-motivo')).toHaveCount(0);
      await expect(usarEnFicha(page)).toBeEnabled();
      await capturarPantalla(page, `karl-aviso-texto-${vista.nombre}-${browserName}`);
      // La captura entera sí sigue impidiendo aplicar, con el motivo junto al botón y sus dos alternativas.
      await ponerBorde(page, 'arriba', 0);
      await ponerBorde(page, 'izquierda', 0);
      await ponerBorde(page, 'derecha', 400);
      await ponerBorde(page, 'abajo', 657);
      const motivo = v.locator('#leer-captura-pie-motivo');
      await expect(motivo).toContainText('El recorte ocupa toda la captura');
      await expect(motivo).toContainText('No añadir la foto');
      await expect(motivo).toBeInViewport();
      await expect(usarEnFicha(page)).toBeDisabled();
      await expect(usarEnFicha(page)).toHaveAttribute('aria-describedby', 'leer-captura-pie-motivo');
      await capturarPantalla(page, `karl-bloqueo-${vista.nombre}-${browserName}`);
      // «No añadir la foto» desde el pie: el botón se activa (solo datos); volver a querer la foto lo bloquea otra vez.
      await v.locator('#leer-captura-pie').getByRole('button', { name: 'No añadir la foto' }).click();
      await expect(v.locator('#leer-captura-sinfoto')).toBeChecked();
      await expect(usarEnFicha(page)).toBeEnabled();
      await v.locator('#leer-captura-sinfoto').uncheck();
      await expect(usarEnFicha(page)).toBeDisabled();
      // «Ajustar el recorte»: lleva a los bordes. Se corrige y se vuelve a poder usar.
      await v.locator('#leer-captura-pie').getByRole('button', { name: 'Ajustar el recorte' }).click();
      await expect(v.locator('#leer-captura-borde-abajo')).toBeFocused();
      await ponerBorde(page, 'arriba', p.arriba);
      await ponerBorde(page, 'izquierda', 4);
      await ponerBorde(page, 'derecha', 390);
      await ponerBorde(page, 'abajo', 505);
      await expect(usarEnFicha(page)).toBeEnabled();
      // Lo escrito se conservó durante todo (ajustes de bordes y error mostrado).
      await expect(v.locator('#leer-captura-texto')).toHaveValue(`${texto}\nColor: NEGRO`);
      // 3. Doble clic: una sola aplicación y una sola foto.
      await usarEnFicha(page).dblclick();
      await expect(v).toBeHidden();
      const f0 = ficha(page, 0);
      await expect(f0.getByLabel(/^Marca/)).toHaveValue('KARL LAGERFELD');
      await expect(f0.getByLabel(/^Modelo/)).toHaveValue('');
      await expect(f0.getByRole('group', { name: /^Público en la tienda/ }).getByRole('radio', { name: 'Dama', exact: true })).toBeChecked();
      await expect(c0.getByLabel(/^Tallas EU/)).toHaveValue('36; 37; 38; 39');
      await expect(c0.getByLabel(/^Color/)).toHaveValue('NEGRO');
      await expect(c0.getByLabel(MENSAJE)).toHaveValue(`${texto}\nColor: NEGRO`);
      await expect(c0.getByLabel(/^Precio del proveedor/)).toHaveValue('');
      const [foto] = await fotosDe(c0, 1);
      expect(foto.ancho).toBe(386);
      expect(foto.alto).toBe(505 - p.arriba);
      await page.waitForTimeout(600);
      await expect(c0.locator('.editor-foto')).toHaveCount(1);
      expect(fuera).toEqual([]);
    });

    test('cancelar después de leer no cambia la ficha', async ({ page }) => {
      test.skip(!fs.existsSync(KARL), `Falta la captura real (${KARL}); define GT_CAPTURA_KARL.`);
      await entrarAlPanel(page, admin);
      const c0 = await fichaAMano(page);
      await c0.getByLabel(MENSAJE).fill('NIKE ESCRITA P26\n40 al 42 euro');
      const f0 = ficha(page, 0);
      await expect(f0.getByLabel(/^Modelo/)).toHaveValue('ESCRITA P26');
      await abrirLeerCaptura(c0);
      await leerCaptura(page, KARL);
      await ventana(page).getByRole('button', { name: 'Cancelar' }).click();
      await expect(ventana(page)).toBeHidden();
      await expect(f0.getByLabel(/^Marca/)).toHaveValue('NIKE');
      await expect(f0.getByLabel(/^Modelo/)).toHaveValue('ESCRITA P26');
      await expect(c0.getByLabel(/^Tallas EU/)).toHaveValue('40; 41; 42');
      await expect(c0.getByLabel(MENSAJE)).toHaveValue('NIKE ESCRITA P26\n40 al 42 euro');
      await expect(c0.locator('.editor-foto')).toHaveCount(0);
      await expect(c0.getByRole('button', { name: 'Volver a recortar' })).toHaveCount(0);
    });
  });
}
