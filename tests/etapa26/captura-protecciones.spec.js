// @ts-check
/* Etapa 26 · «Leer una captura»: lo que nunca se pierde ni se aplica de más. OCR REAL (Tesseract.js del panel).
 *  - Imagen sin texto e imagen con texto ilegible: se dice; el texto se puede escribir a mano y se aplica.
 *  - Campos ya escritos: se conservan por omisión; «Usar lo leído» y el precio condicionado son decisiones expresas.
 *  - Cancelar y Escape: la ficha no cambia y el foco vuelve al botón.
 *  - Detener y una respuesta que llega tarde (retenida): se descarta; también si la ficha se quitó mientras tanto.
 *  - La ficha cambia mientras se revisa: no se aplica sin volver a revisar.
 *  - Doble clic en «Usar en esta ficha»: una sola foto y un solo cambio.
 *  - Bloqueo del guardado: mientras se guarda el lote, «Usar en esta ficha» no aplica nada.
 * Modelos FICTICIOS « P26». SOLO contra 8770 y el Supabase LOCAL. Emulación de Playwright (no dispositivos físicos).
 */
import { test, expect } from '@playwright/test';
import {
  exigirAislado, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, limpiar26, productos26,
  prepararCapturas, ventana, campoLeido, abrirLeerCaptura, leerCaptura, usarEnFicha, fotosDe, vigilarSalidas, fichaAMano,
  retenerLectura, soltarLectura, elegirCategoria
} from './ayudas26.js';

test.setTimeout(240000);
test.use({ actionTimeout: 20000 });

let admin; let capturas;
test.beforeAll(async ({}, info) => {
  exigirAislado();
  admin = await crearUsuario(`etapa26p-${info.project.name}-${Date.now().toString(36)}@gamaytalla.test`);
  await hacerAdmin(admin.id);
  capturas = await prepararCapturas();
});
test.afterAll(async () => { await limpiar26().catch(() => null); if (admin) { await quitarAdmin(admin.id).catch(() => null); await borrarUsuario(admin.id); } });

const MENSAJE = 'Pega aquí el mensaje de WhatsApp';
// Estado visible de la ficha (para comparar antes y después).
async function estadoFicha(page, n = 0) {
  const f = ficha(page, n); const c = color(f, 0);
  return {
    marca: await f.getByLabel(/^Marca/).inputValue(), modelo: await f.getByLabel(/^Modelo/).inputValue(),
    publico: await f.getByRole('group', { name: /^Público en la tienda/ }).locator('input:checked').count(),
    mensaje: await c.getByLabel(MENSAJE).inputValue(), color: await c.getByLabel(/^Color/).inputValue(), tallas: await c.getByLabel(/^Tallas EU/).inputValue(),
    proveedor: await c.getByLabel(/^Precio del proveedor/).inputValue(), venta: await c.getByLabel(/^Precio de venta/).inputValue(),
    fotos: await c.locator('.editor-foto').count(), referencia: await f.getByLabel(/^Referencia del proveedor/).count()
  };
}

test('imagen sin texto: se dice, el texto se escribe a mano y se aplica', async ({ page }) => {
  const fuera = vigilarSalidas(page);
  await entrarAlPanel(page, admin);
  const c0 = await fichaAMano(page);
  await abrirLeerCaptura(c0);
  await leerCaptura(page, capturas.sinTexto);
  const v = ventana(page);
  console.log('sin texto:', JSON.stringify(await v.locator('#leer-captura-texto').inputValue()));
  await expect(v.locator('.leer-captura-aviso').first()).toContainText('No encontramos texto');
  await expect(v.locator('#leer-captura-texto')).toHaveValue('');
  await expect(v.locator('#leer-captura-recorte-estado')).toHaveClass(/es-dudosa/);
  for (const k of ['marca', 'modelo', 'tallas', 'proveedor']) await expect(campoLeido(page, k).locator('.leer-captura-leido')).toHaveText('—');
  // Escrito a mano en la ventana: los datos se vuelven a leer con el lector de siempre.
  await v.locator('#leer-captura-texto').fill('ADIDAS SAMBA P26\nHombre $100.000\n40 al 44 euro');
  await expect(campoLeido(page, 'marca').locator('.leer-captura-leido')).toHaveText('ADIDAS');
  await expect(campoLeido(page, 'tallas').locator('.leer-captura-leido')).toHaveText('40; 41; 42; 43; 44');
  await expect(campoLeido(page, 'proveedor').locator('.leer-captura-leido')).toHaveText(/100\.000/);
  await usarEnFicha(page).click();
  await expect(v).toBeHidden();
  const f0 = ficha(page, 0);
  await expect(f0.getByLabel(/^Modelo/)).toHaveValue('SAMBA P26');
  await expect(c0.getByLabel(/^Precio del proveedor/)).toHaveValue('100000'); // un precio sin condición sí se completa
  await expect(c0.getByLabel(/^Precio de venta/)).toHaveValue(''); // el de venta nunca sale del proveedor por esta vía
  const [foto] = await fotosDe(c0, 1);
  expect(foto.ancho).toBeLessThan(540); // un recorte con margen: nunca la captura completa
  expect(fuera).toEqual([]);
});

test('texto ilegible: no se inventa nada y cancelar deja la ficha igual', async ({ page }) => {
  await entrarAlPanel(page, admin);
  const c0 = await fichaAMano(page);
  const antes = await estadoFicha(page);
  await abrirLeerCaptura(c0);
  await leerCaptura(page, capturas.ilegible);
  const v = ventana(page);
  const texto = await v.locator('#leer-captura-texto').inputValue();
  console.log('ilegible:', JSON.stringify(texto));
  await expect(v.locator('.leer-captura-aviso').first()).toContainText(/No encontramos texto|no se pudo leer con seguridad/);
  for (const k of ['marca', 'modelo', 'tallas', 'proveedor']) await expect(campoLeido(page, k).locator('.leer-captura-leido')).toHaveText('—');
  await expect(v.locator('#leer-captura-recorte-estado')).toHaveClass(/es-segura/); // el marco sí se reconoce
  await v.getByRole('button', { name: 'Cancelar' }).click();
  await expect(v).toBeHidden();
  await expect(c0.getByRole('button', { name: 'Leer una captura' })).toBeFocused();
  expect(await estadoFicha(page)).toEqual(antes);
  // Escape también cancela, durante la lectura.
  await abrirLeerCaptura(c0);
  await leerCaptura(page, capturas.ficticia, { esperar: false });
  await page.keyboard.press('Escape');
  await expect(v).toBeHidden();
  expect(await estadoFicha(page)).toEqual(antes);
});

test('lo que ya tiene la ficha se conserva salvo elección expresa', async ({ page }) => {
  await entrarAlPanel(page, admin);
  const c0 = await fichaAMano(page);
  const f0 = ficha(page, 0);
  await c0.getByLabel(MENSAJE).fill('ON CLOUD ANTERIOR P26\n40 al 41 euro');
  await expect(f0.getByLabel(/^Modelo/)).toHaveValue('CLOUD ANTERIOR P26');
  await c0.getByLabel(/^Color/).fill('BLANCO');
  await f0.getByLabel(/^Marca/).fill('ON');
  await abrirLeerCaptura(c0);
  await leerCaptura(page, capturas.ficticia);
  const v = ventana(page);
  // Diferencias a la vista y «Conservar» elegido por omisión.
  for (const k of ['marca', 'modelo', 'tallas']) {
    await expect(campoLeido(page, k)).toHaveClass(/es-conflicto/);
    await expect(v.locator(`#leer-captura-${k}-conservar`)).toBeChecked();
  }
  await expect(campoLeido(page, 'marca').locator('.leer-captura-actual')).toHaveText('ON');
  await expect(campoLeido(page, 'marca').locator('.leer-captura-leido')).toHaveText('NIKE');
  await expect(campoLeido(page, 'color')).toContainText('No se leyó: se conserva el de la ficha.');
  await expect(v.locator('#leer-captura-mensaje-conservar')).toBeChecked();
  await expect(v.locator('#leer-captura-usar-condicionado')).not.toBeChecked();
  await usarEnFicha(page).click();
  await expect(v).toBeHidden();
  await expect(f0.getByLabel(/^Marca/)).toHaveValue('ON');
  await expect(f0.getByLabel(/^Modelo/)).toHaveValue('CLOUD ANTERIOR P26');
  await expect(c0.getByLabel(/^Tallas EU/)).toHaveValue('40; 41');
  await expect(c0.getByLabel(/^Color/)).toHaveValue('BLANCO');
  await expect(c0.getByLabel(MENSAJE)).toHaveValue('ON CLOUD ANTERIOR P26\n40 al 41 euro');
  await expect(f0.getByRole('group', { name: /^Público en la tienda/ }).getByRole('radio', { name: 'Dama', exact: true })).toBeChecked(); // vacío → se completa
  await expect(f0.getByLabel(/^Referencia del proveedor/)).toHaveValue('Ref2026');
  await expect(c0.getByLabel(/^Precio del proveedor/)).toHaveValue('');
  await fotosDe(c0, 1);
  // Segunda vez: «Usar lo leído» en el modelo y el precio condicionado elegido. La foto se sustituye (sigue una).
  await abrirLeerCaptura(c0);
  await leerCaptura(page, capturas.ficticia);
  await v.locator('#leer-captura-modelo-usar').check();
  await v.locator('#leer-captura-usar-condicionado').check();
  await usarEnFicha(page).click();
  await expect(v).toBeHidden();
  await expect(f0.getByLabel(/^Modelo/)).toHaveValue('PRUEBA P26');
  await expect(f0.getByLabel(/^Marca/)).toHaveValue('ON');
  await expect(c0.getByLabel(/^Precio del proveedor/)).toHaveValue('95000');
  await expect(c0.getByLabel(/^Precio de venta/)).toHaveValue('');
  await fotosDe(c0, 1); // la misma captura (misma huella): su foto se sustituye
  // Otra captura distinta: añade su propia foto y no cambia los datos ya escritos (no trae texto).
  await abrirLeerCaptura(c0);
  await leerCaptura(page, capturas.ilegible);
  await usarEnFicha(page).click();
  await expect(v).toBeHidden();
  await fotosDe(c0, 2);
  await expect(f0.getByLabel(/^Modelo/)).toHaveValue('PRUEBA P26');
  await expect(c0.getByLabel(/^Precio del proveedor/)).toHaveValue('95000');
});

test('detener y respuestas tardías: se descartan, también si la ficha ya no está', async ({ page }) => {
  await entrarAlPanel(page, admin);
  const c0 = await fichaAMano(page);
  const v = ventana(page);
  await page.evaluate(() => window.GamaTallaLeerCaptura);
  // 1. Detener con la respuesta retenida: la lectura no entrega nada al soltarla.
  await abrirLeerCaptura(c0);
  await retenerLectura(page);
  await leerCaptura(page, capturas.ficticia, { esperar: false });
  await page.waitForFunction(() => window.__lecturas > 0, null, { timeout: 120000 });
  await v.getByRole('button', { name: 'Detener' }).click();
  await expect(v.locator('.leer-captura-aviso').first()).toContainText('Lectura detenida');
  await soltarLectura(page);
  await page.waitForTimeout(400);
  await expect(v.locator('#leer-captura-texto')).toHaveValue('');
  await v.getByRole('button', { name: 'Cancelar' }).click();
  // 2. Cerrar con la respuesta retenida: nada se abre ni se aplica después.
  const antes = await estadoFicha(page);
  await abrirLeerCaptura(c0);
  await retenerLectura(page);
  await leerCaptura(page, capturas.ficticia, { esperar: false });
  await page.waitForFunction(() => window.__lecturas > 0, null, { timeout: 120000 });
  await v.getByRole('button', { name: 'Cerrar' }).first().click();
  await expect(v).toBeHidden();
  await soltarLectura(page);
  await page.waitForTimeout(400);
  await expect(v).toBeHidden();
  expect(await estadoFicha(page)).toEqual(antes);
  // 3. La ficha se quita mientras se lee (segunda ficha): la respuesta tardía no se aplica a nada.
  await importador(page).getByRole('button', { name: 'Añadir otra publicación' }).first().click();
  const c1 = color(ficha(page, 1), 0);
  await abrirLeerCaptura(c1);
  await retenerLectura(page);
  await leerCaptura(page, capturas.ficticia, { esperar: false });
  await page.waitForFunction(() => window.__lecturas > 0, null, { timeout: 120000 });
  const quitada = await page.evaluate(() => { const b = document.querySelector('#importador .importador-ficha[data-numero="2"] [data-imp="quitar-ficha"]'); b?.click(); return Boolean(b); });
  expect(quitada).toBe(true);
  await soltarLectura(page);
  await expect(v.locator('.leer-captura-revision-titulo ~ .campo-error')).toContainText('ya no están');
  await expect(usarEnFicha(page)).toBeDisabled();
  await v.getByRole('button', { name: 'Cancelar' }).click();
  expect(await estadoFicha(page)).toEqual(antes);
});

test('la ficha cambia mientras se revisa y el doble clic aplica una sola vez', async ({ page }) => {
  await entrarAlPanel(page, admin);
  const c0 = await fichaAMano(page);
  await abrirLeerCaptura(c0);
  await leerCaptura(page, capturas.ficticia);
  const v = ventana(page);
  // Otro camino cambia el mensaje de la ficha (bajo la ventana): «Usar» no aplica sin volver a revisar.
  await page.evaluate(() => {
    const area = document.querySelector('#importador textarea[data-ccampo="texto"]');
    area.value = 'MENSAJE CAMBIADO P26';
    area.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(500);
  await usarEnFicha(page).click();
  await expect(v.locator('.leer-captura-aviso.es-cambio')).toContainText('La ficha cambió mientras revisabas');
  await expect(v.locator('#leer-captura-mensaje-conservar')).toBeChecked();
  await expect(campoLeido(page, 'modelo').locator('.leer-captura-actual')).toHaveText('MENSAJE CAMBIADO P26');
  // Doble clic: un solo cambio y una sola foto.
  await usarEnFicha(page).dblclick();
  await expect(v).toBeHidden();
  await expect(c0.getByLabel(MENSAJE)).toHaveValue('MENSAJE CAMBIADO P26');
  await fotosDe(c0, 1);
  await page.waitForTimeout(800);
  await expect(c0.locator('.editor-foto')).toHaveCount(1);
});

test('bloqueo del guardado: mientras se guarda, «Usar en esta ficha» no aplica', async ({ page }) => {
  await entrarAlPanel(page, admin);
  const c0 = await fichaAMano(page);
  const f0 = ficha(page, 0);
  // Ficha 1 completa (se guarda de verdad en el Supabase local: modelo ficticio « P26»).
  await c0.getByLabel(MENSAJE).fill('NIKE GUARDADO P26\nDama $100.000\n36 al 39 euro');
  await expect(f0.getByLabel(/^Modelo/)).toHaveValue('GUARDADO P26');
  await c0.getByLabel(/^Color/).fill('BLANCO');
  await c0.getByLabel(/^Precio de venta/).fill('150000');
  await elegirCategoria(f0, 'URBANAS');
  await importador(page).getByRole('button', { name: 'Añadir otra publicación' }).first().click();
  const c1 = color(ficha(page, 1), 0);
  await abrirLeerCaptura(c1);
  await leerCaptura(page, capturas.ficticia);
  const v = ventana(page);
  // Se retiene el alta en el servidor y se empieza a guardar (bajo la ventana).
  const retenidas = [];
  await page.route(/\/rest\/v1\/rpc\/fn_admin_guardar_producto/, (route) => { retenidas.push(route); });
  await page.evaluate(() => document.querySelector('#importador [data-imp="guardar"]').click());
  await expect.poll(() => retenidas.length, { timeout: 30000 }).toBe(1);
  await expect(usarEnFicha(page)).toBeDisabled();
  // El motivo va junto al botón (pie), enlazado a él.
  await expect(ventana(page).locator('#leer-captura-pie-motivo')).toContainText('Se está guardando el lote');
  await expect(usarEnFicha(page)).toHaveAttribute('aria-describedby', 'leer-captura-pie-motivo');
  const antes = await estadoFicha(page, 1).catch(() => null);
  await page.unroute(/\/rest\/v1\/rpc\/fn_admin_guardar_producto/);
  await retenidas[0].continue();
  await expect(usarEnFicha(page)).toBeEnabled({ timeout: 30000 });
  await usarEnFicha(page).click();
  await expect(v).toBeHidden();
  await expect(ficha(page, 1).getByLabel(/^Modelo/)).toHaveValue('PRUEBA P26');
  expect(antes === null || antes.modelo === '').toBeTruthy();
  const guardados = await productos26();
  expect(guardados.map((p) => p.nombre)).toEqual(['GUARDADO P26']);
});
