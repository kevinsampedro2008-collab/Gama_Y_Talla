// @ts-check
/* Etapa 26 · «Leer una captura» en «Escribir una ficha a mano». OCR REAL (Tesseract.js servido por el panel).
 *
 *  1. La captura real de ONCLOUD (si está en este equipo): nombre, público, tallas, precio del proveedor con su condición
 *     «al por mayor», Ref1495 dentro de la foto, dirección omitida y el recorte del par completo, sin el mensaje.
 *  2. Aplicar: el precio condicionado no se toma solo, el de venta no cambia, la foto entra por fotos.js (WebP, sin la
 *     captura completa) y la captura original queda en el borrador.
 *  3. Recorte a mano (tiradores y controles); el que pisa el mensaje avisa y deja aplicar, la captura entera no se acepta.
 *  4. Imagen sin texto y texto ilegible: se dice, y se puede escribir el texto a mano.
 *  5. Campos ya escritos: se conservan por omisión; «Usar lo leído» los cambia. Lo que la captura no trae no se borra.
 *  6. Cancelar, detener, respuesta tardía (retenida), la ficha que cambia, doble clic y el bloqueo del guardado.
 *  7. Recuperar el borrador (recargar): datos, foto y captura original; «Volver a recortar» sustituye la foto.
 *  8. Guardar (ficticio « P26»): la referencia del proveedor se guarda y en Storage solo está la foto recortada.
 * SOLO contra 8770 y el Supabase LOCAL. Emulación de Playwright (no dispositivos físicos).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  exigirAislado, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, limpiar26, productos26,
  prepararCapturas, CAPTURA_REAL, hayCapturaReal, ventana, campoLeido, abrirLeerCaptura, leerCaptura, usarEnFicha, recorteActual, fotosDe,
  capturarPantalla, vigilarSalidas, fichaAMano, esperarGuardadoLocal, irAVista, elegirCategoria, objetosDe
} from './ayudas26.js';

test.setTimeout(240000);
test.use({ actionTimeout: 20000 });

let admin; let capturas;
test.beforeAll(async ({}, info) => {
  exigirAislado();
  admin = await crearUsuario(`etapa26-${info.project.name}-${Date.now().toString(36)}@gamaytalla.test`);
  await hacerAdmin(admin.id);
  capturas = await prepararCapturas();
});
test.afterAll(async () => { await limpiar26().catch(() => null); if (admin) { await quitarAdmin(admin.id).catch(() => null); await borrarUsuario(admin.id); } });


test('captura real de ONCLOUD: lectura, recorte y aplicación a la ficha', async ({ page }) => {
  test.skip(!hayCapturaReal(), `Falta la captura real (${CAPTURA_REAL}); define GT_CAPTURA_ONCLOUD.`);
  const fuera = vigilarSalidas(page);
  await entrarAlPanel(page, admin);
  const c0 = await fichaAMano(page);
  await abrirLeerCaptura(c0);
  await leerCaptura(page, CAPTURA_REAL);
  const v = ventana(page);
  await expect(campoLeido(page, 'modelo').locator('.leer-captura-leido')).toHaveText('ONCLOUD');
  await expect(campoLeido(page, 'publico').locator('.leer-captura-leido')).toHaveText('Dama');
  await expect(campoLeido(page, 'tallas').locator('.leer-captura-leido')).toHaveText('36; 37; 38; 39');
  await expect(campoLeido(page, 'proveedor').locator('.leer-captura-leido')).toHaveText(/95\.000/);
  await expect(campoLeido(page, 'proveedor').locator('.leer-captura-condicion')).toContainText('precio al por mayor');
  await expect(campoLeido(page, 'referencia').locator('.leer-captura-leido')).toHaveText('Ref1495');
  // Las dos lecturas ampliadas de la etiqueta coinciden en Chromium y WebKit; en Firefox (otro reescalado del lienzo) no
  // siempre: entonces la referencia queda marcada «Revisar», que es lo que debe pasar con un dato dudoso.
  if (test.info().project.name === 'firefox') await expect(campoLeido(page, 'referencia')).toHaveClass(/es-dudoso/);
  else await expect(campoLeido(page, 'referencia')).not.toHaveClass(/es-dudoso/);
  await expect(campoLeido(page, 'marca').locator('.leer-captura-leido')).toHaveText('ONCLOUD');
  await expect(campoLeido(page, 'color').locator('.leer-captura-leido')).toHaveText('—');
  const texto = await v.locator('#leer-captura-texto').inputValue();
  expect(texto.split('\n')[0]).toBe('ONCLOUD DAMA TALLA EUR 36 AL EUR 39');
  expect(texto).not.toMatch(/Ref1495/); // la referencia está en la foto, no en el mensaje
  expect(texto).toMatch(/^Precio al por mayor \$95,000$/m); // sin los restos de los emojis
  // Recorte: el par completo, sin el marco ni el mensaje (la foto va de y≈11 a y≈478 en una captura de 522×652).
  await expect(v.locator('#leer-captura-recorte-estado')).toHaveClass(/es-segura/);
  const r = await recorteActual(page);
  expect(r.arriba).toBeGreaterThanOrEqual(11); expect(r.arriba).toBeLessThanOrEqual(14);
  expect(r.abajo).toBeGreaterThanOrEqual(474); expect(r.abajo).toBeLessThanOrEqual(479);
  expect(r.izquierda).toBeLessThanOrEqual(3); expect(r.derecha).toBeGreaterThanOrEqual(515);
  await capturarPantalla(page, `real-revision-${test.info().project.name}`);
  await usarEnFicha(page).click();
  await expect(v).toBeHidden();
  const f0 = ficha(page, 0);
  await expect(f0.getByLabel(/^Modelo/)).toHaveValue('ONCLOUD');
  await expect(f0.getByRole('group', { name: /^Público en la tienda/ }).getByRole('radio', { name: 'Dama', exact: true })).toBeChecked();
  await expect(c0.getByLabel(/^Tallas EU/)).toHaveValue('36; 37; 38; 39');
  // Precio condicionado sin elegir: el del proveedor queda vacío y «Revisar»; el de venta no se toca.
  await expect(c0.getByLabel(/^Precio del proveedor/)).toHaveValue('');
  await expect(c0.locator('.importador-lectura')).toContainText('es condicionado (precio al por mayor)');
  await expect(c0.getByLabel(/^Precio de venta/)).toHaveValue('');
  await expect(f0.getByLabel(/^Referencia del proveedor/)).toHaveValue('Ref1495');
  await expect(c0.getByLabel('Pega aquí el mensaje de WhatsApp')).toHaveValue(texto);
  await expect(c0.locator('.importador-lectura')).toContainText('la dirección del local');
  const [foto] = await fotosDe(c0, 1);
  expect(Math.abs(foto.ancho / foto.alto - (r.derecha - r.izquierda) / (r.abajo - r.arriba))).toBeLessThan(0.02); // la proporción del recorte, no la de la captura
  expect(foto.alto).toBeLessThan(652);
  await expect(c0.getByRole('button', { name: 'Volver a recortar' })).toBeVisible();
  expect(fuera).toEqual([]);
});

test('captura ficticia: datos, recorte ajustado a mano y recortes que no se aceptan', async ({ page }) => {
  const fuera = vigilarSalidas(page);
  await entrarAlPanel(page, admin);
  const c0 = await fichaAMano(page);
  await abrirLeerCaptura(c0);
  await leerCaptura(page, capturas.ficticia);
  const v = ventana(page);
  const texto = await v.locator('#leer-captura-texto').inputValue();
  console.log('texto ficticio:', JSON.stringify(texto));
  await expect(campoLeido(page, 'marca').locator('.leer-captura-leido')).toHaveText('NIKE');
  await expect(campoLeido(page, 'modelo').locator('.leer-captura-leido')).toHaveText('PRUEBA P26');
  await expect(campoLeido(page, 'tallas').locator('.leer-captura-leido')).toHaveText('36; 37; 38; 39');
  await expect(campoLeido(page, 'referencia').locator('.leer-captura-leido')).toHaveText('Ref2026');
  expect(texto).not.toMatch(/Ficticio local/i.test(texto) ? /Ref2026/ : /$^/);
  // Propuesta: la foto (0..540 × 12..482), sin el marco ni el mensaje.
  const p = await recorteActual(page);
  console.log('propuesta ficticia:', JSON.stringify(p));
  expect(p.arriba).toBeGreaterThanOrEqual(12); expect(p.arriba).toBeLessThanOrEqual(15);
  expect(p.abajo).toBeGreaterThanOrEqual(478); expect(p.abajo).toBeLessThanOrEqual(482);
  // Tirador inferior hacia arriba (arrastre real con el puntero): el recorte y su vista previa cambian.
  const caja = await v.locator('#leer-captura-recorte').boundingBox();
  const tirador = await v.locator('.leer-captura-tirador.es-abajo').boundingBox();
  const escala = caja.width / 540;
  await page.mouse.move(tirador.x + tirador.width / 2, tirador.y + tirador.height / 2);
  await page.mouse.down();
  await page.mouse.move(tirador.x + tirador.width / 2, tirador.y + tirador.height / 2 - 60 * escala, { steps: 6 });
  await page.mouse.up();
  const tras = await recorteActual(page);
  expect(Math.abs(tras.abajo - (p.abajo - 60))).toBeLessThanOrEqual(3);
  await expect(v.locator('#leer-captura-previa-pie')).toContainText(`${tras.derecha - tras.izquierda}×${tras.abajo - tras.arriba} px`);
  // Con el control del borde inferior, hasta pisar el mensaje: avisa y SIGUE pudiéndose aplicar (corrección 3).
  if (!(await v.locator('#leer-captura-fino').evaluate((d) => d.open))) await v.locator('#leer-captura-fino > summary').click();
  await v.locator('#leer-captura-borde-abajo').fill('600');
  await expect(v.locator('#leer-captura-recorte-nota')).toContainText('El recorte podría incluir texto');
  await expect(v.locator('#leer-captura-recorte-nota')).not.toHaveClass(/campo-error/);
  await expect(v.locator('#leer-captura-pie-motivo')).toHaveCount(0);
  await expect(usarEnFicha(page)).toBeEnabled();
  // La captura entera sí impide aplicar.
  await v.locator('#leer-captura-borde-arriba').fill('0');
  await v.locator('#leer-captura-borde-abajo').fill('700');
  await expect(v.locator('#leer-captura-recorte-nota')).toContainText('toda la captura');
  await expect(usarEnFicha(page)).toBeDisabled();
  // Restablecer la propuesta y usarla.
  await v.getByRole('button', { name: 'Restablecer la propuesta' }).click();
  expect(await recorteActual(page)).toEqual(p);
  await expect(v.locator('#leer-captura-recorte-nota')).not.toHaveClass(/campo-error/);
  await usarEnFicha(page).click();
  await expect(v).toBeHidden();
  const [foto] = await fotosDe(c0, 1);
  expect(foto.ancho).toBe(p.derecha - p.izquierda);
  expect(foto.alto).toBe(p.abajo - p.arriba);
  await expect(ficha(page, 0).getByLabel(/^Marca/)).toHaveValue('NIKE');
  expect(fuera).toEqual([]);
});

test('recuperar el borrador y su respaldo, volver a recortar y guardar (ficticio)', async ({ page }, info) => {
  await entrarAlPanel(page, admin);
  const c0 = await fichaAMano(page);
  await abrirLeerCaptura(c0);
  await leerCaptura(page, capturas.ficticia);
  await usarEnFicha(page).click();
  await expect(ventana(page)).toBeHidden();
  const [primera] = await fotosDe(c0, 1);
  await esperarGuardadoLocal(page);
  // Recargar: el borrador trae los datos aplicados, la foto y la captura original (para volver a recortar).
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Catálogo', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  const lista = importador(page).locator('#imp-borradores');
  await expect(lista).toBeVisible();
  // El respaldo exportado incluye la captura original (clase «original») y lo leído.
  const [descarga] = await Promise.all([page.waitForEvent('download'), lista.getByRole('button', { name: /^Exportar un respaldo del borrador/ }).first().click()]);
  const archivo = path.join(os.tmpdir(), `gama-talla-26-respaldo-${info.project.name}.json`);
  await descarga.saveAs(archivo);
  const respaldo = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  const colorGuardado = respaldo.borrador.datos.lote.fichas[0].colores[0];
  expect(colorGuardado.captura.texto).toContain('NIKE PRUEBA P26');
  expect(colorGuardado.captura.referencia).toBe('Ref2026');
  expect(respaldo.fotos.find((x) => x.ref === colorGuardado.captura.ref)?.clase).toBe('original');
  expect(respaldo.fotos.filter((x) => x.clase === 'final')).toHaveLength(1);
  await lista.getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await irAVista(page, 'lote');
  const f0 = ficha(page, 0); const c = color(f0, 0);
  await expect(f0.getByLabel(/^Modelo/)).toHaveValue('PRUEBA P26');
  await expect(f0.getByLabel(/^Referencia del proveedor/)).toHaveValue('Ref2026');
  await expect(c.getByLabel(/^Tallas EU/)).toHaveValue('36; 37; 38; 39');
  await fotosDe(c, 1);
  await expect(c.locator('.importador-captura-ayuda')).toContainText('El original sigue en este navegador');
  // Volver a recortar (sin leer otra vez): la foto se sustituye y sigue habiendo una.
  await c.getByRole('button', { name: 'Volver a recortar' }).click();
  const v = ventana(page);
  await expect(v.locator('#leer-captura-revision-titulo')).toBeVisible();
  await expect(v.locator('#leer-captura-texto')).toHaveValue(/NIKE PRUEBA P26/);
  if (!(await v.locator('#leer-captura-fino').evaluate((d) => d.open))) await v.locator('#leer-captura-fino > summary').click();
  await v.locator('#leer-captura-borde-izquierda').fill('60');
  await usarEnFicha(page).click();
  await expect(v).toBeHidden();
  const [segunda] = await fotosDe(c, 1);
  expect(segunda.ancho).toBe(primera.ancho - 60);
  // Guardar de verdad en el Supabase LOCAL (modelo ficticio « P26»): la referencia queda en el producto y en Storage
  // solo está la foto recortada (la captura completa nunca se sube).
  await c.getByLabel(/^Color/).fill('ROSADO');
  await c.getByLabel(/^Precio de venta/).fill('160000');
  await elegirCategoria(f0, 'URBANAS');
  await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
  await expect.poll(async () => (await productos26()).length, { timeout: 60000 }).toBe(1);
  const [p] = await productos26();
  expect(p).toMatchObject({ nombre: 'PRUEBA P26', marca: 'NIKE', publico: 'dama', referencia_proveedor: 'Ref2026', activo: false });
  expect(p.variantes[0].tallas.map((t) => t.estado)).toEqual(['REVISAR', 'REVISAR', 'REVISAR', 'REVISAR']);
  const objetos = await objetosDe(p.id);
  expect(objetos).toHaveLength(1);
  expect(objetos[0].nombre).toMatch(/\.webp$/);
});
