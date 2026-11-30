// @ts-check
/* Etapa 24 · «Cómo mostrar los colores» en «Ajustes para varias fichas».
 * Se aplica a todos los colores de las fichas editables elegidas en «Fichas que recibirán los ajustes» (también los
 * no abiertos y los de otras páginas); «Sin cambiar» conserva lo de cada color; cada color usa su propia foto principal.
 * Recorridos explícitos: las vistas y los controles se abren a mano (sin la ayuda que sigue las vistas).
 * SOLO contra el entorno aislado (8770) y el Supabase LOCAL. Datos y fotos FICTICIOS « P24».
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { servicio } from '../etapa15/ayudas-panel.js';
import {
  irAFicha, seguirLasVistas, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, limpiar24, prepararJpg, chat, nombreFoto, exportacion,
  verVista, cargarChat, avanceChat, irAVista, esperarGuardadoLocal, recargar, propios, DIR24, MENSAJE, capturar24, elegirCategoria
} from './ayudas24.js';

test.setTimeout(420000);
test.use({ actionTimeout: 15000 });

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24f-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(20); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const D = '2026-11-25';
const hora = (i) => `10:${String(i).padStart(2, '0')}:00`;
const COLORES = ['Rojo', 'Azul', 'Verde', 'Gris'];
// Cuatro publicaciones del mismo modelo (una ficha con 4 colores) y 13 de modelos distintos: 14 fichas, dos páginas.
function exportacionForma() {
  const mensajes = [];
  const archivos = {};
  for (let i = 0; i < 17; i += 1) {
    const f = nombreFoto(9300 + i, D, hora(i));
    archivos[f] = J[i % 20];
    const modelo = i < 4 ? 'NIKE MULTI FORMA P24' : `NIKE FORMA${i} P24`;
    mensajes.push({ f: D, h: hora(i), t: `${modelo} DAMA Y CABALLERO TALLA EUR 36 AL EUR 44\nPrecio $${100 + i},000\nColor: ${i < 4 ? COLORES[i] : 'Negro'}`, foto: f });
  }
  return exportacion('forma-lote', chat(mensajes), archivos).zip;
}
const ajustes = (page) => importador(page).locator('#imp-ajustes');
async function abrirAjustes(page) {
  await irAVista(page, 'lote');
  if (!(await ajustes(page).evaluate((d) => /** @type {HTMLDetailsElement} */ (d).open))) await ajustes(page).locator('summary.importador-ajustes-resumen').click();
  await expect(ajustes(page).getByRole('group', { name: 'Cómo mostrar los colores' })).toBeVisible();
}
const formaLote = (page, nombre) => ajustes(page).getByRole('group', { name: 'Cómo mostrar los colores' }).getByRole('radio', { name: nombre, exact: true });
const aplicar = (page) => ajustes(page).getByRole('button', { name: /^Aplicar ajustes/ });
const estado = (page) => ajustes(page).locator('#imp-ajustes-estado');
const destino = (page, n) => ajustes(page).getByRole('checkbox', { name: new RegExp(`^Ficha ${n} ·`) });
const fichaPorModelo = (page, modelo) => importador(page).locator('.importador-ficha').filter({ has: page.getByRole('heading', { name: new RegExp(`^Ficha \\d+ · NIKE ${modelo}`) }) });
// El campo «Cómo mostrar este color» de un color (abierto) y su radio elegido.
const formaColor = (c) => c.getByRole('group', { name: 'Cómo mostrar este color' });

test('se aplica a todos los colores de las fichas elegidas (no abiertos y de otra página); el resto, el tono y las fotos no cambian; forma_muestra se guarda', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await cargarChat(page, exportacionForma());
  await verVista(page, 'Todas');
  await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
  await importador(page).locator('#imp-chat-anadir-seleccion').click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 180000 });
  await irAVista(page, 'lote');
  const multi = fichaPorModelo(page, 'MULTI FORMA P24');
  await expect(multi.locator('.importador-color')).toHaveCount(4);
  // Un tono elegido a mano en el color 1 (círculo): debe conservarse aunque se elija la foto.
  const c1 = color(multi, 0);
  await c1.locator('[data-tono-texto]').fill('#112233');
  await c1.locator('[data-tono-texto]').press('Tab');
  // Al principio todo es «Círculo de color».
  await expect(formaColor(c1).getByRole('radio', { name: 'Círculo de color' })).toBeChecked();

  await abrirAjustes(page);
  await expect(formaLote(page, 'Sin cambiar')).toBeChecked();
  await expect(ajustes(page).locator('#imp-lote-forma-ayuda')).toContainText('Cada color usará su propia foto principal');
  // Destinos: solo la ficha de 4 colores y la última (la 14, en la página 2). Independiente de «Incluir en el guardado».
  await ajustes(page).getByRole('button', { name: 'Quitar selección' }).click();
  await destino(page, 1).check();
  await destino(page, 14).check();
  await formaLote(page, 'Foto de la zapatilla').check();
  await aplicar(page).click();
  await expect(estado(page)).toContainText('2 fichas actualizadas: presentación de los colores «Foto de la zapatilla» en 5 colores de 2 fichas.');
  await expect(estado(page)).not.toContainText('sin foto principal');
  if (browserName === 'chromium') {
    await page.setViewportSize({ width: 1366, height: 900 });
    await ajustes(page).getByRole('group', { name: 'Cómo mostrar los colores' }).scrollIntoViewIfNeeded();
    await capturar24(page, '20-forma-lote-escritorio.png', '#imp-lote-forma');
    await page.setViewportSize({ width: 390, height: 844 });
    await ajustes(page).getByRole('group', { name: 'Cómo mostrar los colores' }).scrollIntoViewIfNeeded();
    await capturar24(page, '21-forma-lote-celular.png', '#imp-lote-forma');
    await page.setViewportSize({ width: 1280, height: 800 });
  }

  // Colores de la ficha 1: todos a la vista (etapa 24).
  await expect(formaColor(c1).getByRole('radio', { name: 'Foto de la zapatilla' })).toBeChecked();
  await expect(formaColor(color(multi, 3)).getByRole('radio', { name: 'Foto de la zapatilla' })).toBeChecked();
  // Cada color usa SU foto principal (la miniatura de la presentación es la de su galería).
  const srcPrincipal = await color(multi, 3).locator('.editor-foto img').first().getAttribute('src');
  await expect(formaColor(color(multi, 3)).locator('.editor-forma-vista.es-foto img')).toHaveAttribute('src', srcPrincipal || '');
  // Una ficha no elegida (la 2) sigue en círculo.
  const otra = fichaPorModelo(page, 'FORMA4 P24');
  await irAFicha(page, /NIKE FORMA4 P24/); // etapa 24: una ficha activa a la vez
  await expect(formaColor(color(otra, 0)).getByRole('radio', { name: 'Círculo de color' })).toBeChecked();
  // La ficha 14 (etapa 24: se activa al buscarla).
  const ultima = fichaPorModelo(page, 'FORMA16 P24');
  await irAFicha(page, /NIKE FORMA16 P24/);
  await expect(ultima).toBeVisible();
  await expect(formaColor(color(ultima, 0)).getByRole('radio', { name: 'Foto de la zapatilla' })).toBeChecked();
  await irAFicha(page, /NIKE FORMA15 P24/);
  await expect(formaColor(color(fichaPorModelo(page, 'FORMA15 P24'), 0)).getByRole('radio', { name: 'Círculo de color' })).toBeChecked();

  // Guardar todo como oculto (categoría y precio de venta para todas, desde los ajustes; la presentación «Sin cambiar»).
  await abrirAjustes(page);

  await ajustes(page).getByRole('button', { name: 'Elegir todas' }).click();
  await formaLote(page, 'Sin cambiar').check();
  await elegirCategoria(ajustes(page), 'URBANAS');
  await ajustes(page).getByLabel('Sumar al precio del proveedor (COP)').fill('0');
  await aplicar(page).click();
  await expect(estado(page)).toContainText('14 fichas actualizadas');
  await expect(estado(page)).not.toContainText('presentación de los colores');
  await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
  await expect(importador(page).locator('#importador-resultado')).toContainText('Se guardaron 14 de 14 fichas como ocultas.', { timeout: 240000 });
  const filas = await servicio('GET', `/rest/v1/productos?select=nombre,activo,variantes(color,forma_muestra,muestra_color,fotos(ruta))&nombre=like.*FORMA*P24&order=nombre`);
  expect(filas).toHaveLength(14);
  const formas = Object.fromEntries(filas.map((p) => [p.nombre, p.variantes.map((v) => v.forma_muestra).sort()]));
  expect(formas['NIKE MULTI FORMA P24'] ?? formas['MULTI FORMA P24']).toEqual(['foto', 'foto', 'foto', 'foto']);
  expect(formas['NIKE FORMA16 P24'] ?? formas['FORMA16 P24']).toEqual(['foto']);
  expect(Object.entries(formas).filter(([n]) => !/MULTI|FORMA16/.test(n)).every(([, f]) => f.join() === 'circulo')).toBe(true);
  const multiDb = filas.find((p) => /MULTI/.test(p.nombre));
  expect(multiDb.variantes.find((v) => v.color === 'ROJO').muestra_color).toBe('#112233'); // el tono se conservó
  expect(multiDb.variantes.every((v) => v.fotos.length === 1)).toBe(true); // las fotos, intactas
  expect(filas.every((p) => p.activo === false)).toBe(true);
  expect(propios(problemas).filter((l) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|stylesheet because its hash/.test(l))).toEqual([]);
});

test('«Sin cambiar» conserva la mezcla; aplicar solo la presentación; repetir sin acumular; sin foto: círculo hasta añadirla y la miniatura sigue a la principal; borrador, respaldo y documento anterior', async ({ page, browserName }) => {
  const problemas = await entrarAlPanel(page, admin, { seguirVistas: false });
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  await expect(importador(page)).toBeVisible();
  await irAVista(page, 'importar');
  await importador(page).getByRole('button', { name: 'Escribir una ficha a mano' }).click();
  await expect(importador(page)).toHaveAttribute('data-vista', 'lote');
  seguirLasVistas(page); // etapa 24: con dos fichas, la que se usa pasa a ser la activa
  await color(ficha(page, 0), 0).getByLabel(MENSAJE).fill('NIKE MANO UNO P24 HOMBRE $100.000\nEU 40 al 42\nColor: Blanco');

  await importador(page).getByRole('button', { name: 'Añadir otra publicación' }).click();
  await color(ficha(page, 1), 0).getByLabel(MENSAJE).fill('NIKE MANO DOS P24 HOMBRE $100.000\nEU 40 al 42\nColor: Negro');
  const [f1, f2] = [ficha(page, 0), ficha(page, 1)];
  // Mezcla individual: la ficha 1 con foto (aún sin foto: muestra el círculo y lo dice), la 2 con círculo.
  await formaColor(color(f1, 0)).getByRole('radio', { name: 'Foto de la zapatilla' }).check();
  await expect(formaColor(color(f2, 0)).getByRole('radio', { name: 'Círculo de color' })).toBeChecked();

  // Otro ajuste con la presentación «Sin cambiar»: la mezcla se conserva.
  await abrirAjustes(page);
  await ajustes(page).getByRole('group', { name: 'Público en la tienda' }).getByRole('radio', { name: 'Dama' }).check();
  await aplicar(page).click();
  await expect(estado(page)).toContainText('2 fichas actualizadas: público Dama.');
  await expect(formaColor(color(f1, 0)).getByRole('radio', { name: 'Foto de la zapatilla' })).toBeChecked();
  await expect(formaColor(color(f2, 0)).getByRole('radio', { name: 'Círculo de color' })).toBeChecked();

  // Nada elegido: se pide al menos un ajuste (la presentación cuenta como uno).
  await ajustes(page).getByRole('group', { name: 'Público en la tienda' }).getByRole('radio', { name: 'Sin cambiar' }).check();
  await aplicar(page).click();
  await expect(estado(page)).toContainText('Elige al menos un ajuste: público, categoría, guía de tallas, importe a sumar al precio del proveedor, cómo mostrar los colores o duración de la publicación.');

  // Solo la presentación: círculo para las dos.
  await formaLote(page, 'Círculo de color').check();
  await aplicar(page).click();
  await expect(estado(page)).toContainText('2 fichas actualizadas: presentación de los colores «Círculo de color» en 2 colores de 2 fichas.');
  await expect(formaColor(color(f1, 0)).getByRole('radio', { name: 'Círculo de color' })).toBeChecked();

  // Foto para las dos, dos veces: el mismo resultado (no acumula ni duplica nada).
  await formaLote(page, 'Foto de la zapatilla').check();
  for (let vez = 0; vez < 2; vez += 1) {
    await aplicar(page).click();
    await expect(estado(page)).toHaveText('2 fichas actualizadas: presentación de los colores «Foto de la zapatilla» en 2 colores de 2 fichas. 2 colores siguen sin foto principal: muestran el círculo hasta que se les añada una. Actualizadas: fichas 1 y 2. Se guardan con «Guardar lote como oculto».');
  }
  const c = color(f1, 0);
  await expect(formaColor(c).getByRole('radio', { name: 'Foto de la zapatilla' })).toBeChecked();
  await expect(formaColor(c).locator('.editor-forma-vista.es-foto')).toContainText('Sin foto');
  // Al añadir la foto, la presentación la usa; al cambiar la principal, la sigue.
  const fotos = [J[0], J[1]].map((buf, i) => { const r = path.join(DIR24, `forma-mano-${browserName}-${i}.jpg`); fs.writeFileSync(r, buf); return r; });
  await c.locator('input[type=file][data-archivos]').setInputFiles([fotos[0]]);
  await expect(c.locator('.editor-foto.es-lista')).toHaveCount(1, { timeout: 30000 });
  const primera = await c.locator('.editor-foto img').first().getAttribute('src');
  await expect(formaColor(c).locator('.editor-forma-vista.es-foto img')).toHaveAttribute('src', primera || '');
  await c.locator('input[type=file][data-archivos]').setInputFiles([fotos[1]]);
  await expect(c.locator('.editor-foto.es-lista')).toHaveCount(2, { timeout: 30000 });
  await c.locator('.editor-foto').nth(1).getByRole('button', { name: 'Hacer principal' }).click();
  const segunda = await c.locator('.editor-foto img').first().getAttribute('src');
  expect(segunda).not.toBe(primera);
  await expect(formaColor(c).locator('.editor-forma-vista.es-foto img')).toHaveAttribute('src', segunda || '');
  // La foto y el resto del color no cambiaron por aplicar la presentación.
  await expect(c.locator('.editor-foto')).toHaveCount(2);

  // Borrador: la elección del lote y la presentación de cada color se conservan al recargar.
  await esperarGuardadoLocal(page);
  await page.waitForTimeout(600);
  await recargar(page, problemas, browserName);
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(importador(page).locator('#importador-resultado')).toContainText('Borrador recuperado'); // cargado: se abre en su inicio
  await expect(importador(page)).toHaveAttribute('data-vista', 'importar');
  await abrirAjustes(page);
  await expect(formaLote(page, 'Foto de la zapatilla')).toBeChecked();
  await expect(formaColor(color(ficha(page, 1), 0)).getByRole('radio', { name: 'Foto de la zapatilla' })).toBeChecked();

  // Respaldo: lleva la elección; un documento anterior (sin ella) abre en «Sin cambiar» sin tocar los colores.
  await importador(page).getByRole('button', { name: /^Borradores/ }).click();
  const borradores = importador(page).locator('#imp-borradores');
  const [descarga] = await Promise.all([page.waitForEvent('download'), borradores.getByRole('button', { name: /^Exportar un respaldo del borrador/ }).click()]);
  const archivo = path.join(DIR24, `forma-respaldo-${browserName}.json`);
  await descarga.saveAs(archivo);
  const respaldo = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  const loteRespaldo = respaldo.borrador.datos.lote;
  expect(loteRespaldo.forma).toBe('foto');
  expect(loteRespaldo.fichas.map((f) => f.colores.map((x) => x.forma))).toEqual([['foto'], ['foto']]);
  delete loteRespaldo.forma;
  const anterior = path.join(DIR24, `forma-respaldo-anterior-${browserName}.json`);
  fs.writeFileSync(anterior, JSON.stringify(respaldo));
  // Otro lote, y se elimina el anterior de este navegador (como en la prueba de respaldos de la etapa 20).
  await borradores.getByRole('button', { name: 'Empezar otro lote' }).click();
  await importador(page).getByRole('button', { name: /^Borradores/ }).click();
  await borradores.getByRole('button', { name: /^Eliminar el borrador/ }).first().click();
  await borradores.getByRole('button', { name: 'Eliminar el borrador', exact: true }).click();
  await expect(borradores.locator('.importador-borrador')).toHaveCount(0);
  await borradores.locator('#imp-respaldo-archivo').setInputFiles(anterior);
  await expect(borradores.locator('#imp-borradores-aviso')).toContainText('Respaldo importado');
  await borradores.getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(importador(page).locator('#importador-resultado')).toContainText('Borrador recuperado');
  await expect(importador(page)).toHaveAttribute('data-vista', 'importar');
  await abrirAjustes(page);
  await expect(formaLote(page, 'Sin cambiar')).toBeChecked();
  await expect(formaColor(color(ficha(page, 0), 0)).getByRole('radio', { name: 'Foto de la zapatilla' })).toBeChecked();
  expect(propios(problemas).filter((l) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket|stylesheet because its hash/.test(l))).toEqual([]);
});
