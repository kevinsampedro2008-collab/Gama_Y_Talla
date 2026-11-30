// @ts-check
/* Etapa 24 · «Importar chat exportado» en el importador: lectura, periodo, asociaciones, correcciones y «Añadir al lote».
 * SOLO contra el Supabase LOCAL y el entorno aislado. Exportaciones y fotos FICTICIAS; modelos « P24».
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
totalFichas, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion, crearZip, crearPdf, porPaginas, DIR24,
  seccion, publicacion, vista, verVista, casilla, anadir, pieChat, abrirChat, cargarChat, marcar, anadirAlLote, avanceChat, contarEscrituras, propios, capturar24, radioPublico, mensajesGuardados, seccionPdf
} from './ayudas24.js';

test.setTimeout(240000);
test.use({ actionTimeout: 15000 });

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(12); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });

const A = '2026-11-23';
const B = '2026-11-24';
const C = '2026-11-25';
const n = (f, h, k = 1) => nombreFoto(Number(h.replace(/:/g, '')) + k * 1000000, f, h);
/* Publicaciones esperadas: 1 Lacoste (exacta) · 2 dos fotos + texto Nike (propuesta) · 3 foto sin texto propuesta a la 4 ·
   4 Puma (exacta) · 5 y 6 Hugo Boss con el mismo texto · 7 reloj · 8 foto del 23 con descripción del 24 · 9 Valentino
   omitida · 10 Vans sin archivo · 11 Fila con dos archivos del mismo nombre. */
function base() {
  const texto = chat([
    { f: A, h: '10:00:00', t: 'LACOSTE ELITE P24\nHombre $120.000\n40 al 42 Euro', foto: n(A, '10:00:00') },
    { f: A, h: '10:05:00', foto: n(A, '10:05:00') }, { f: A, h: '10:05:05', foto: n(A, '10:05:05') }, { f: A, h: '10:05:30', t: 'NIKE WINFLO P24 HOMBRE $100.000\nTallas EU 40 al 42' },
    { f: A, h: '10:20:00', foto: n(A, '10:20:00') }, { f: A, h: '10:20:10', t: 'PUMA SUEDE P24 DAMA $90.000\nEU 36 al 39', foto: n(A, '10:20:10') },
    { f: A, h: '11:00:00', t: 'HUGO BOSS $125.000\nEU 40 al 44', foto: n(A, '11:00:00') }, { f: A, h: '11:00:10', t: 'HUGO BOSS $125.000\nEU 40 al 44', foto: n(A, '11:00:10') },
    { f: A, h: '11:30:00', de: 'Cliente Ficticio', t: 'Buenos días a todos' },
    { f: A, h: '12:00:00', t: 'RELOJ BOSS $90.000', foto: n(A, '12:00:00') },
    { f: A, h: '23:59:30', foto: n(A, '23:59:30') }, { f: B, h: '00:00:20', t: 'ADIDAS SAMBA P24 UNISEX $80.000\nEU 38 al 42' },
    { f: B, h: '21:57:56', t: 'VALENTINO PLATAFORMA P24\n$115.000\nTallas EU 36 al 39\nPor caja $105.000', omitida: true },
    { f: B, h: '22:10:00', t: 'VANS OLD P24 HOMBRE $70.000\nEU 40 al 42', foto: n(B, '22:10:00') },
    { f: B, h: '22:30:00', t: 'FILA DISRUPTOR P24 DAMA $60.000\nEU 36 al 38', foto: n(B, '22:30:00') },
    { f: C, h: '08:00:00', archivo: '00009001-CATALOGO.pdf' }, { f: C, h: '08:01:00', archivo: '00009002-VIDEO-2026-11-25-08-01-00.mp4' }
  ]);
  const archivos = { [n(A, '10:00:00')]: J[0], [n(A, '10:05:00')]: J[1], [n(A, '10:05:05')]: J[2], [n(A, '10:20:00')]: J[3], [n(A, '10:20:10')]: J[4], [n(A, '11:00:00')]: J[5], [n(A, '11:00:10')]: J[6], [n(A, '12:00:00')]: J[7], [n(A, '23:59:30')]: J[8],
    '00009001-CATALOGO.pdf': crearPdf({ titulo: 'Catálogo P24', cabecera: 'CATÁLOGO', paginas: porPaginas([{ foto: 5, lineas: ['NIKE P24 HOMBRE', 'EU 40 AL 42'], destacado: '$134.900' }]) }), '00009002-VIDEO-2026-11-25-08-01-00.mp4': Buffer.from('vídeo ficticio') };
  const extra = [{ ruta: `uno/${n(B, '22:30:00')}`, datos: J[9] }, { ruta: `dos/${n(B, '22:30:00')}`, datos: J[10] }, { ruta: 'sin-referencia.jpg', datos: J[11] }, { ruta: 'nota.docx', datos: 'x' }, { ruta: '__MACOSX/._x.jpg', datos: 'x' }, { ruta: '../fuera.jpg', datos: 'x' }];
  return { texto, archivos, extra };
}
async function entrar(page) {
  const problemas = await entrarAlPanel(page, admin);
  return { problemas, e: contarEscrituras(page) };
}

test('lectura del ZIP: recuentos separados, archivos, PDF, otros artículos y avisos; nada viene marcado', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  const b = base();
  const x = exportacion('lectura', b.texto, b.archivos, { extra: b.extra, carpeta: 'WhatsApp Chat/' });
  await cargarChat(page, x.zip);
  const s = seccion(page);
  await expect(s.locator('#imp-chat-resumen')).toContainText('11 fotografías referenciadas: 9 con su archivo, 1 sin archivo, 1 con varios archivos posibles');
  await expect(s.locator('#imp-chat-resumen')).toContainText('1 imagen omitida · 1 PDF adjunto · 1 otro adjunto');
  await expect(s.locator('#imp-chat-periodo')).toContainText('11 publicaciones o grupos por revisar');
  await expect(s.locator('#imp-chat-periodo')).toContainText('Una fotografía no es una zapatilla');
  await expect(s.locator('#imp-chat-formato summary')).toContainText('Fechas: día/mes/año · Colombia (UTC−5)');
  // Nada marcado; las vistas separan calzado de otros artículos y de lo pendiente.
  await verVista(page, 'Todas');
  await expect(s.getByRole('checkbox', { name: 'Incluir en el lote', checked: true })).toHaveCount(0);
  await expect(anadir(page)).toHaveAttribute('aria-disabled', 'true');
  // Etapa 24 (solo zapatillas): el reloj no está en ninguna vista; está en «Excluidos», con su motivo.
  await expect(publicacion(page, 7)).toHaveCount(0);
  await expect(s.locator('#imp-chat-excluidos summary')).toContainText('Excluidos (1): no son zapatillas');
  await s.locator('#imp-chat-excluidos summary').click();
  await expect(s.locator('#imp-chat-excluidos')).toContainText('RELOJ BOSS');
  await expect(s.locator('#imp-chat-excluidos')).toContainText('Otro artículo: «reloj»');
  await verVista(page, 'Archivos o asociaciones pendientes');
  await expect(publicacion(page, 9).getByText('Imagen omitida: no está en la exportación').first()).toBeVisible();
  await expect(publicacion(page, 10).getByText('Referenciada, pero el archivo no está').first()).toBeVisible();
  await expect(publicacion(page, 11)).toContainText('2 archivos con este nombre: elige cuál');
  await expect(publicacion(page, 1)).toHaveCount(0);
  // En bloque solo se marca lo que no tiene nada por decidir ni fotos que falten.
  await verVista(page, 'Todas');
  await s.getByRole('button', { name: 'Incluir las de calzado sin dudas (4)' }).click();
  for (const k of [1, 4, 5, 6]) await expect(casilla(publicacion(page, k), 'Incluir en el lote')).toBeChecked();
  await expect(s.getByRole('checkbox', { name: 'Incluir en el lote', checked: true })).toHaveCount(4);
  await s.getByRole('button', { name: 'Quitar «Incluir» en esta vista' }).click();
  await expect(s.getByRole('checkbox', { name: 'Incluir en el lote', checked: true })).toHaveCount(0);
  // Los saludos y avisos no son publicaciones, pero siguen a la vista.
  await s.locator('#imp-chat-resto summary').click();
  await expect(s.locator('#imp-chat-resto')).toContainText('Buenos días a todos');
  await expect(s.locator('#imp-chat-resto')).toContainText('cifrados de extremo a extremo');
  // Archivos: sin referencia, rechazados, otros adjuntos y el PDF, que se lleva con una acción expresa.
  const d = s.locator('#imp-chat-detalle-archivos');
  await d.locator('summary').click();
  await expect(d).toContainText('Archivos sin referencia en el texto (2)');
  await expect(d).toContainText('sin-referencia.jpg');
  await expect(d).toContainText('../fuera.jpg: ruta que sale de su carpeta');
  await expect(d).toContainText('Otros adjuntos (1)');
  await expect(seccionPdf(page)).toHaveCount(0);
  await d.getByRole('button', { name: 'Llevar 00009001-CATALOGO.pdf a Importar catálogo PDF' }).click();
  await expect(seccionPdf(page).locator('.importador-pdf-doc')).toContainText('00009001-CATALOGO.pdf', { timeout: 60000 });
  await expect(seccionPdf(page).getByRole('group', { name: /Papel de este documento/ })).toBeVisible();
  // Mensaje original para consultarlo.
  await verVista(page, 'Calzado');
  await publicacion(page, 1).locator('summary', { hasText: 'Mensajes originales' }).click();
  await expect(publicacion(page, 1)).toContainText(`<adjunto: ${n(A, '10:00:00')}>`);
  // «Recibida» no es «preparada» ni «confirmada».
  const guardados = await mensajesGuardados(page);
  expect(guardados.length).toBe(14);
  expect(guardados.every((m) => !m.preparada.length && !m.confirmada.length && m.exportaciones.length === 1)).toBe(true);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('periodo y remitentes: los días son los del mensaje, y lo que cruza la medianoche se decide antes de incorporarlo', async ({ page }) => {
  const { problemas } = await entrar(page);
  const b = base();
  await cargarChat(page, exportacion('periodo', b.texto, b.archivos, { extra: b.extra }).zip);
  const s = seccion(page);
  await verVista(page, 'Todas');
  await s.getByRole('button', { name: /^24 .*nov.* · 2 fotos, 1 omitida$/ }).click();
  // Del 24: la descripción de Adidas (con su foto del 23), Valentino, Vans y Fila.
  await expect(s.locator('.importador-chat-grupo')).toHaveCount(4);
  await expect(s.locator('#imp-chat-periodo')).toContainText('4 mensajes · 2 fotografías · 1 imagen omitida');
  const g = publicacion(page, 8);
  await expect(g.locator('#imp-chat-g8-fuera')).toContainText('1 mensaje de este grupo está fuera del periodo elegido');
  await expect(g).toContainText('Cruza la medianoche.');
  await g.getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await marcar(page, 8);
  await expect(publicacion(page, 8).locator('.importador-chat-bloqueos')).toContainText('fuera del periodo elegido');
  await expect(anadir(page)).toHaveAttribute('aria-disabled', 'true');
  await anadir(page).click({ force: true });
  await expect(pieChat(page)).toContainText('Publicación 8: Decide qué hacer con lo que está fuera del periodo elegido.');
  await expect.poll(() => totalFichas(page)).toBe(1);
  // Solo lo del periodo: la descripción, sin la foto del 23.
  await publicacion(page, 8).getByRole('button', { name: 'Usar solo lo del periodo' }).click();
  await expect(s.locator('#imp-chat-elegidas')).toContainText('Se añadirá 1 zapatilla con 1 color y 0 fotografías');
  await publicacion(page, 8).getByRole('button', { name: 'Incluir también lo de fuera' }).click();
  await expect(s.locator('#imp-chat-elegidas')).toContainText('Se añadirá 1 zapatilla con 1 color y 1 fotografía');
  // Rango escrito y remitentes.
  await s.getByLabel('Desde').fill(C);
  await s.getByLabel('Hasta').fill(C);
  await expect(s.locator('.importador-chat-grupo')).toHaveCount(0);
  await s.getByRole('button', { name: 'Todos los días' }).click();
  await expect(s.locator('.importador-chat-grupo')).toHaveCount(10); // 11 en el periodo, 1 excluida (el reloj)
  await s.locator('#imp-chat-remitentes summary').click();
  await s.getByRole('checkbox', { name: /^Proveedor Ficticio/ }).uncheck();
  await expect(s.locator('.importador-chat-grupo')).toHaveCount(0);
  expect(propios(problemas)).toEqual([]);
});

test('propuesta confirmada: varias vistas son UN color; doble clic y volver a añadir no duplican', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  const b = base();
  await cargarChat(page, exportacion('vistas', b.texto, b.archivos, { extra: b.extra }).zip);
  await verVista(page, 'Todas');
  const g = publicacion(page, 2);
  await expect(g.locator('#imp-chat-g2-propuesta')).toContainText('2 fotos sin texto del mismo remitente justo antes de esta descripción');
  await marcar(page, 2);
  await expect(g.locator('.importador-chat-bloqueos')).toContainText('Decide si la descripción propuesta corresponde');
  await g.getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  // Dos fotos: no son dos zapatillas ni dos colores por sí solas.
  await expect(g.locator('.importador-chat-bloqueos')).toContainText('sin clasificar (1)');
  await g.getByRole('button', { name: 'Otra foto del mismo color', exact: true }).click();
  await expect(seccion(page).locator('#imp-chat-elegidas')).toContainText('Se añadirá 1 zapatilla con 1 color y 2 fotografías');
  await anadir(page).dblclick();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect.poll(() => totalFichas(page)).toBe(1);
  const f = ficha(page, 0);
  await expect(f.getByRole('textbox', { name: /^Modelo/ })).toHaveValue('WINFLO P24');
  await expect(f.locator('.importador-color')).toHaveCount(1);
  await expect(color(f, 0).locator('.editor-foto')).toHaveCount(2);
  await expect(color(f, 0).getByLabel(/^Tallas EU/)).toHaveValue('40; 41; 42');
  await expect(color(f, 0).getByLabel(/^Precio del proveedor/)).toHaveValue('100000');
  await expect(radioPublico(f, 'Hombre')).toBeChecked();
  await expect(color(f, 0).locator('.importador-encabezado').first()).toContainText('[23/11/2026, 10:05 a. m.] Proveedor Ficticio');
  await expect(color(f, 0).getByRole('button', { name: /^Hacer principal/ })).toHaveCount(1);
  await expect(publicacion(page, 2)).toContainText('En el lote');
  await expect(publicacion(page, 2)).toContainText('Preparada en este lote: ficha 1.');
  await expect(casilla(publicacion(page, 2), 'Incluir en el lote')).toHaveCount(0);
  // La misma exportación otra vez: se reconoce y no añade nada.
  await cargarChat(page, path.join(DIR24, 'vistas.zip'));
  await expect(pieChat(page)).toContainText('Es la misma exportación que estabas revisando');
  await expect.poll(() => totalFichas(page)).toBe(1);
  const m = (await mensajesGuardados(page)).filter((x) => x.preparada.length);
  expect([m.length, m.every((x) => !x.confirmada.length)]).toEqual([3, true]);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('una descripción para varios colores; foto con descripción que propone las anteriores; rechazar no pierde nada', async ({ page }) => {
  const { problemas } = await entrar(page);
  const b = base();
  await cargarChat(page, exportacion('colores', b.texto, b.archivos, { extra: b.extra }).zip);
  await verVista(page, 'Todas');
  // Un mensaje que cubre dos colores: datos propuestos para ambos.
  await publicacion(page, 2).getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await publicacion(page, 2).getByRole('button', { name: 'Otro color de la misma zapatilla', exact: true }).click();
  await marcar(page, 2);
  // La foto con descripción conserva la suya; la anterior es solo propuesta.
  const tres = publicacion(page, 3);
  await expect(tres.locator('#imp-chat-g3-propuesta')).toContainText('La foto con descripción (publicación 4) conserva la suya');
  await expect(publicacion(page, 4).locator('.importador-chat-foto')).toHaveCount(1);
  await tres.getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await expect(publicacion(page, 3)).toHaveCount(0);
  await expect(publicacion(page, 4).locator('.importador-chat-foto')).toHaveCount(2);
  await publicacion(page, 4).getByRole('group', { name: 'La foto 2 es' }).getByRole('radio', { name: 'Otra zapatilla' }).check();
  await marcar(page, 4);
  // Rechazar: las fotos y la descripción siguen, cada una por su lado.
  await publicacion(page, 8).getByRole('button', { name: 'No corresponden' }).click();
  await expect(seccion(page).locator('.importador-chat-grupo')).toHaveCount(10); // sin el reloj, que está en «Excluidos»
  await expect(publicacion(page, 12)).toContainText('ADIDAS SAMBA P24');
  await expect(publicacion(page, 12)).toContainText('Descripción sin fotografías');
  await expect(seccion(page).locator('#imp-chat-elegidas')).toContainText('Se añadirán 3 zapatillas con 4 colores y 4 fotografías');
  await anadirAlLote(page);
  await expect.poll(() => totalFichas(page)).toBe(3);
  const nike = ficha(page, 0);
  await expect(nike.locator('.importador-color')).toHaveCount(2);
  await expect(color(nike, 1).getByLabel(/^Tallas EU/)).toHaveValue('40; 41; 42');
  await expect(color(nike, 1).getByLabel(/^Precio del proveedor/)).toHaveValue('100000');
  await expect(color(nike, 1).getByRole('textbox', { name: /^Color/ })).toHaveValue('');
  await expect(color(nike, 1).locator('.editor-foto')).toHaveCount(1);
  // «Otra zapatilla»: una ficha independiente, con los datos del mensaje propuestos.
  for (const i of [1, 2]) await expect(ficha(page, i).getByRole('textbox', { name: /^Modelo/ })).toHaveValue('SUEDE P24');
  await expect(ficha(page, 2).locator('.editor-foto')).toHaveCount(1);
  // Una corrección a mano no se pisa al volver a repintar o añadir más.
  await color(nike, 1).getByLabel(/^Precio de venta/).fill('180000');
  await nike.getByRole('textbox', { name: /^Modelo/ }).fill('WINFLO CORREGIDO P24');
  await marcar(page, 1);
  await anadirAlLote(page);
  await expect.poll(() => totalFichas(page)).toBe(4);
  await expect(ficha(page, 0).getByRole('textbox', { name: /^Modelo/ })).toHaveValue('WINFLO CORREGIDO P24');
  await expect(color(ficha(page, 0), 1).getByLabel(/^Precio de venta/)).toHaveValue('180000');
  expect(propios(problemas)).toEqual([]);
});

test('mismo texto y misma marca no se funden: se decide color u otra foto por número; la marca sola deja el modelo pendiente', async ({ page }) => {
  const { problemas } = await entrar(page);
  const b = base();
  await cargarChat(page, exportacion('mismotexto', b.texto, b.archivos, { extra: b.extra }).zip);
  await verVista(page, 'Todas');
  await marcar(page, 5);
  await marcar(page, 6);
  await expect(seccion(page).locator('#imp-chat-elegidas')).toContainText('Se añadirán 2 zapatillas con 2 colores y 2 fotografías');
  const seis = publicacion(page, 6).getByRole('group', { name: 'Esta publicación es' });
  await seis.getByRole('radio', { name: /^Otro color de la misma zapatilla/ }).check();
  await expect(publicacion(page, 6).locator('.importador-chat-bloqueos')).toContainText('Escribe el número de la publicación');
  await publicacion(page, 6).getByLabel('Número de la publicación').fill('6');
  await expect(publicacion(page, 6)).toContainText('no puede ser ella misma');
  await publicacion(page, 6).getByLabel('Número de la publicación').fill('5');
  await expect(seccion(page).locator('#imp-chat-elegidas')).toContainText('Se añadirá 1 zapatilla con 2 colores y 2 fotografías');
  await anadirAlLote(page);
  await expect.poll(() => totalFichas(page)).toBe(1);
  const f = ficha(page, 0);
  await expect(f.locator('.importador-color')).toHaveCount(2);
  await expect(f.getByLabel(/^Marca/)).toHaveValue('HUGO BOSS');
  await expect(f.getByRole('textbox', { name: /^Modelo/ })).toHaveValue('');
  // La 4, como otra foto del color ya añadido en la 5: a su galería, sin variante nueva.
  await marcar(page, 4);
  await publicacion(page, 4).getByRole('group', { name: 'Esta publicación es' }).getByRole('radio', { name: /^Otras fotos del mismo color/ }).check();
  await publicacion(page, 4).getByLabel('Número de la publicación').fill('5');
  await expect(seccion(page).locator('#imp-chat-elegidas')).toContainText('Se añadirán 0 zapatillas con 0 colores y 1 fotografía');
  await anadirAlLote(page);
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(f.locator('.importador-color')).toHaveCount(2);
  await expect(color(f, 0).locator('.editor-foto')).toHaveCount(2);
  await expect(color(f, 0).getByLabel(/^Precio del proveedor/)).toHaveValue('125000');
  expect(propios(problemas)).toEqual([]);
});

test('públicos distintos son zapatillas independientes; un rango 36–39 no decide el público; precio condicionado sin elegir', async ({ page }) => {
  const { problemas } = await entrar(page);
  const texto = chat([
    { f: A, h: '10:00:00', t: 'NIKE CAMARAS P24 DAMA $100.000\nEU 36 al 39', foto: n(A, '10:00:00') }, { f: A, h: '10:05:00', t: 'NIKE CAMARAS P24 HOMBRE $100.000\nEU 40 al 43', foto: n(A, '10:05:00') },
    { f: B, h: '21:57:56', t: 'VALENTINO PLATAFORMA P24\n$115.000\nTallas EU 36 al 39\nPor caja $105.000', omitida: true }, { f: B, h: '21:59:00', t: 'DIESEL SOLO P24 HOMBRE\nEU 40 al 42\nPor caja $75.000', omitida: true }
  ]);
  await cargarChat(page, exportacion('publicos', texto, { [n(A, '10:00:00')]: J[0], [n(A, '10:05:00')]: J[1] }).zip);
  await verVista(page, 'Todas');
  for (const k of [1, 2, 3, 4]) await marcar(page, k);
  await expect(seccion(page).locator('#imp-chat-elegidas')).toContainText('2 se añaden sin todas sus fotos');
  await anadirAlLote(page);
  await expect.poll(() => totalFichas(page)).toBe(4);
  await expect(radioPublico(ficha(page, 0), 'Dama')).toBeChecked();
  await expect(radioPublico(ficha(page, 1), 'Hombre')).toBeChecked();
  await expect(ficha(page, 0)).toContainText('Se guardarán como zapatillas independientes');
  const v = ficha(page, 2);
  for (const p of ['Hombre', 'Dama', 'Unisex']) await expect(radioPublico(v, p)).not.toBeChecked();
  await expect(color(v, 0).getByLabel(/^Precio del proveedor/)).toHaveValue('');
  const precios = v.getByRole('group', { name: /^Precios del mensaje/ });
  await expect(precios).toContainText(/115\.000/);
  await expect(precios).toContainText('por caja (condicionado)');
  await expect(precios.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(color(v, 0)).toContainText('1 fotografía de este mensaje no estaba en la exportación');
  await expect(color(v, 0).locator('.editor-foto')).toHaveCount(0);
  // Un único importe, condicionado: no se toma como el ordinario sin confirmarlo.
  await expect(color(ficha(page, 3), 0)).toContainText(/El único precio del mensaje, .*75\.000, es condicionado \(por caja\): escríbelo si es el del proveedor/);
  await expect(color(ficha(page, 3), 0).getByLabel(/^Precio del proveedor/)).toHaveValue('');
  expect(propios(problemas)).toEqual([]);
});

test('corregir varias fotos a la vez: separar, mover, unir, quitar, cambiar la descripción y la clasificación', async ({ page }) => {
  const { problemas } = await entrar(page);
  const b = base();
  await cargarChat(page, exportacion('correcciones', b.texto, b.archivos, { extra: b.extra }).zip);
  await verVista(page, 'Todas');
  const s = seccion(page);
  // Separar una foto de una propuesta confirmada.
  await publicacion(page, 2).getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await casilla(publicacion(page, 2), 'Foto 2').check();
  await s.locator('#imp-chat-seleccion').getByRole('button', { name: 'Separar en un grupo nuevo' }).click();
  await expect(publicacion(page, 2).locator('.importador-chat-foto')).toHaveCount(1);
  await expect(publicacion(page, 12).locator('#imp-chat-g12-propuesta')).toContainText('venían de la publicación 2');
  // Moverla a otra y marcar varias como «No corresponde».
  await casilla(publicacion(page, 12), 'Foto 1').check();
  await casilla(publicacion(page, 3), 'Foto 1').check();
  await s.getByLabel('Mover a la publicación n.º').fill('1');
  await s.locator('#imp-chat-seleccion').getByRole('button', { name: 'Mover', exact: true }).click();
  await expect(publicacion(page, 12)).toHaveCount(0);
  await expect(publicacion(page, 1).locator('.importador-chat-foto')).toHaveCount(3);
  for (const k of [2, 3]) await casilla(publicacion(page, 1), `Foto ${k}`).check();
  await s.locator('#imp-chat-seleccion').getByRole('button', { name: 'No corresponde' }).click();
  await expect(publicacion(page, 1).getByText('No corresponde: no se añade.')).toHaveCount(2);
  // Unir dos publicaciones elegidas: cada foto conserva su descripción.
  await casilla(publicacion(page, 5), 'Seleccionar').check();
  await casilla(publicacion(page, 4), 'Seleccionar').check();
  await s.locator('#imp-chat-seleccion').getByRole('button', { name: 'Unir en una' }).click();
  await expect(publicacion(page, 5)).toHaveCount(0);
  await expect(publicacion(page, 4).locator('.importador-chat-foto')).toHaveCount(2);
  await expect(publicacion(page, 4)).toContainText('Su descripción: HUGO BOSS $125.000');
  await publicacion(page, 4).getByRole('group', { name: 'La foto 2 es' }).getByRole('radio', { name: 'Otro color de la misma zapatilla' }).check();
  // Cambiar la descripción de una y la clasificación de otra.
  await publicacion(page, 6).locator('summary', { hasText: 'Cambiar la descripción asociada' }).click();
  await publicacion(page, 6).getByRole('radio', { name: /PUMA SUEDE P24 DAMA/ }).check();
  await expect(publicacion(page, 6).locator('.importador-fragmento-texto').first()).toContainText('PUMA SUEDE P24');
  // La clasificación incorrecta se restaura desde «Excluidos».
  await s.locator('#imp-chat-excluidos summary').click();
  await s.getByRole('button', { name: 'Restaurar la publicación 7: es una zapatilla' }).click();
  await expect(s.locator('#imp-chat-excluidos')).toBeHidden();
  await expect(publicacion(page, 7).getByRole('group', { name: 'Clasificación' }).getByRole('radio', { name: 'Calzado' })).toBeChecked();
  // Se añade: la ficha de la 4 tiene dos colores, cada uno con SU precio y sus tallas.
  await marcar(page, 1);
  await marcar(page, 4);
  await expect(s.locator('#imp-chat-elegidas')).toContainText('Se añadirán 2 zapatillas con 3 colores y 3 fotografías');
  await anadirAlLote(page);
  const f = ficha(page, 1);
  await expect(color(f, 0).getByLabel(/^Precio del proveedor/)).toHaveValue('90000');
  await expect(color(f, 1).getByLabel(/^Precio del proveedor/)).toHaveValue('125000');
  await expect(color(f, 1).getByLabel(/^Tallas EU/)).toHaveValue('40; 41; 42; 43; 44');
  await expect(ficha(page, 0).locator('.editor-foto')).toHaveCount(1);
  expect(propios(problemas)).toEqual([]);
});

test('archivos: nombres repetidos se eligen, uno que no es imagen se dice, TXT con archivos sueltos, carpeta y varios TXT', async ({ page, browserName }) => {
  const { problemas } = await entrar(page);
  const b = base();
  const malo = { ...b.archivos, [n(A, '10:00:00')]: Buffer.from('esto no es una foto') };
  const x = exportacion('archivos', b.texto, malo, { extra: b.extra });
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  await expect(publicacion(page, 1).getByText('No es una foto JPEG, PNG o WebP').first()).toBeVisible();
  await marcar(page, 11);
  await expect(publicacion(page, 11).locator('.importador-chat-bloqueos')).toContainText('1 foto tiene varios archivos posibles');
  await publicacion(page, 11).getByRole('radio', { name: new RegExp(`^dos/`) }).check();
  await expect(seccion(page).locator('#imp-chat-elegidas')).toContainText('1 fotografía');
  await anadirAlLote(page);
  await expect(ficha(page, 0).locator('.editor-foto-info')).toContainText(/Lista/);
  // TXT y archivos sueltos (selección múltiple), en otro lote.
  await importador(page).locator('#importador-ver-borradores').click();
  await importador(page).locator('#imp-borrador-nuevo').click();
  const y = exportacion('sueltos', b.texto, b.archivos);
  await cargarChat(page, [...y.archivos.reverse(), y.txt]);
  await expect(seccion(page).locator('#imp-chat-resumen')).toContainText('11 fotografías referenciadas: 9 con su archivo');
  await verVista(page, 'Todas');
  await expect(publicacion(page, 1).locator('.importador-chat-foto.es-lista')).toHaveCount(1);
  // Solo archivos, sin TXT: lo que faltaba se completa en la misma revisión.
  const vans = path.join(DIR24, n(B, '22:10:00'));
  fs.writeFileSync(vans, J[9]);
  await cargarChat(page, vans);
  await expect(seccion(page).locator('#imp-chat-resumen')).toContainText('10 con su archivo');
  await expect(publicacion(page, 10).locator('.importador-chat-foto.es-lista')).toHaveCount(1);
  // Carpeta, donde el navegador lo permite.
  await importador(page).locator('#importador-ver-borradores').click();
  await importador(page).locator('#imp-borrador-nuevo').click();
  await abrirChat(page);
  const carpeta = seccion(page).locator('#imp-chat-carpeta');
  if (await carpeta.count()) {
    await carpeta.setInputFiles(y.dir);
    await expect(seccion(page).locator('#imp-chat-resumen')).toContainText('9 con su archivo', { timeout: 30000 });
    await expect(seccion(page).getByRole('heading', { name: '_chat.txt · carpeta «sueltos»' })).toBeVisible();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
    await importador(page).locator('#importador-ver-borradores').click();
    await importador(page).locator('#imp-borrador-nuevo').click();
  } else console.log(`${browserName}: sin selección de carpeta en este navegador`);
  // Varios TXT con mensajes: se pregunta; uno sin formato se explica.
  const otro = path.join(DIR24, 'otro-chat.zip');
  fs.writeFileSync(otro, crearZip([{ ruta: 'a/_chat.txt', datos: b.texto }, { ruta: 'b/_chat.txt', datos: chat([{ f: C, h: '10:00:00', t: 'OTRO CHAT $1.000' }]) }, { ruta: 'notas.txt', datos: 'nada que ver' }]));
  await cargarChat(page, otro, { esperar: false });
  const q = seccion(page).locator('#imp-chat-pregunta');
  await expect(q).toContainText('Hay varios TXT con mensajes de WhatsApp');
  await expect(q.getByRole('button', { name: /^(a|b)\/_chat\.txt/ })).toHaveCount(2);
  await q.getByRole('button', { name: /^b\/_chat\.txt/ }).click();
  await expect(seccion(page).locator('#imp-chat-resumen')).toContainText('2 mensajes');
  // Otro chat con una revisión abierta: se decide; y un archivo que no es un chat no cambia nada.
  const notas = path.join(DIR24, 'notas.txt');
  fs.writeFileSync(notas, 'nada que ver');
  await seccion(page).locator('#imp-chat-archivos').setInputFiles(notas);
  await expect(pieChat(page)).toContainText('No había nada nuevo entre los archivos elegidos');
  await expect(seccion(page).locator('#imp-chat-resumen')).toContainText('2 mensajes');
  await seccion(page).locator('#imp-chat-archivos').setInputFiles(y.txt);
  await expect(q).toContainText('no es el chat que estás revisando');
  await q.getByRole('button', { name: 'Cancelar' }).click();
  await expect(seccion(page).locator('#imp-chat-resumen')).toContainText('2 mensajes');
  expect(propios(problemas)).toEqual([]);
});

test('fechas ambiguas: no se añade nada hasta confirmar el orden', async ({ page }) => {
  const { problemas } = await entrar(page);
  const texto = chat([{ f: '2026-11-05', h: '10:00:00', t: 'NIKE AMBIGUA P24 HOMBRE $100.000\nEU 40 al 42', foto: 'foto-sin-fecha.jpg' }]);
  await cargarChat(page, exportacion('ambigua', texto, { 'foto-sin-fecha.jpg': J[0] }).zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await expect(publicacion(page, 1).locator('.importador-chat-bloqueos')).toContainText('Confirma primero el orden de las fechas');
  await expect(publicacion(page, 1)).toContainText('5 de nov');
  await seccion(page).getByRole('radio', { name: 'mes/día/año' }).check();
  await expect(publicacion(page, 1)).toContainText(/11 de may/);
  await verVista(page, 'Todas');
  await seccion(page).locator('#imp-chat-formato').evaluate((d) => { /** @type {HTMLDetailsElement} */ (d).open = true; });
  await seccion(page).getByRole('radio', { name: 'día/mes/año' }).check();
  await expect(seccion(page).locator('#imp-chat-formato summary')).toContainText('confirmado');
  if (!(await casilla(publicacion(page, 1), 'Incluir en el lote').isChecked())) await marcar(page, 1);
  await anadirAlLote(page);
  await expect(color(ficha(page, 0), 0)).toContainText('[05/11/2026, 10:00 a. m.]');
  expect(propios(problemas)).toEqual([]);
});

test('detener y continuar: la ficha no se guarda sin sus fotos hasta completarlas o decidirlo', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  const horas = Array.from({ length: 8 }, (_, i) => `10:00:0${i}`);
  const texto = chat([...horas.map((h) => ({ f: A, h, foto: n(A, h) })), { f: A, h: '10:00:40', t: 'NIKE MUCHAS P24 HOMBRE $100.000\nEU 40 al 42' }]);
  await cargarChat(page, exportacion('detener', texto, Object.fromEntries(horas.map((h, i) => [n(A, h), J[i]]))).zip);
  await verVista(page, 'Todas');
  await publicacion(page, 1).getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await publicacion(page, 1).getByRole('button', { name: 'Otra foto del mismo color', exact: true }).click();
  await marcar(page, 1);
  // La optimización se frena a propósito para poder detener a mitad.
  await page.evaluate(() => {
    const F = window.GamaTallaFotos;
    /** @type {any} */ (window).fotosReales = F;
    window.GamaTallaFotos = { ...F, preparar: async (a) => { await new Promise((r) => setTimeout(r, 350)); return F.preparar(a); } };
  });
  await anadir(page).click();
  await expect(ficha(page, 0).locator('.editor-foto').nth(1)).toBeVisible();
  await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
  await expect(pieChat(page)).toContainText('Espera a que terminen de añadirse las fotos del chat');
  await seccion(page).getByRole('button', { name: 'Detener' }).click();
  await expect(avanceChat(page)).toHaveCount(0);
  await expect(pieChat(page)).toContainText(/Quedan \d fotografías por añadir/);
  const puestas = await ficha(page, 0).locator('.editor-foto').count();
  expect(puestas).toBeLessThan(8);
  await expect(color(ficha(page, 0), 0).locator('.importador-chat-nota')).toContainText('por añadir a este color');
  await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
  await expect(ficha(page, 0).locator('.importador-errores')).toContainText(/Faltan por añadir \d fotografías del chat/);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  await page.evaluate(() => { window.GamaTallaFotos = /** @type {any} */ (window).fotosReales; });
  await seccion(page).getByRole('button', { name: /^Completar en el lote/ }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(ficha(page, 0).locator('.editor-foto')).toHaveCount(8);
  await expect(color(ficha(page, 0), 0).locator('.importador-chat-nota')).toHaveCount(0);
  await expect.poll(() => totalFichas(page)).toBe(1);
  expect(propios(problemas)).toEqual([]);
});

test('celular: sin desbordes, con foco y capturas con datos ficticios', async ({ page, browserName }) => {
  const { problemas } = await entrar(page);
  const b = base();
  await cargarChat(page, exportacion('celular', b.texto, b.archivos, { extra: b.extra }).zip);
  await verVista(page, 'Todas');
  // Las miniaturas se preparan al acercarse a ellas.
  await publicacion(page, 1).scrollIntoViewIfNeeded();
  await expect(publicacion(page, 1).locator('.importador-chat-mini img')).toBeVisible();
  if (browserName === 'chromium') {
    await page.setViewportSize({ width: 1366, height: 900 });
    await capturar24(page, '01-resumen-escritorio.png', '#imp-chat');
    await capturar24(page, '02-exacta-y-propuesta-escritorio.png', '#imp-chat-g1');
    await publicacion(page, 2).getByRole('button', { name: 'Sí, van con esta descripción' }).click();
    await casilla(publicacion(page, 2), 'Foto 2').check();
    await capturar24(page, '03-decidir-fotos-escritorio.png', '#imp-chat-g2');
    await capturar24(page, '04-medianoche-y-omitida-escritorio.png', '#imp-chat-g8');
    await capturar24(page, '05-nombres-repetidos-escritorio.png', '#imp-chat-g11');
  }
  for (const ancho of [390, 360]) {
    await page.setViewportSize({ width: ancho, height: 780 });
    const medidas = await page.evaluate(() => {
      const c = document.getElementById('importador-cuerpo');
      document.querySelectorAll('#imp-chat details').forEach((d) => { /** @type {HTMLDetailsElement} */ (d).open = true; });
      const anchoMax = document.documentElement.clientWidth;
      const fuera = [...document.querySelectorAll('#imp-chat *')].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 1 && !x.closest('.solo-lectores') && (r.right > anchoMax + 1 || r.left < -1); }).map((x) => x.className || x.tagName);
      return { desborde: c.scrollWidth - c.clientWidth, fuera: fuera.slice(0, 5) };
    });
    expect(medidas, `${ancho} px`).toEqual({ desborde: 0, fuera: [] });
  }
  if (browserName === 'chromium') {
    await page.setViewportSize({ width: 390, height: 844 });
    await capturar24(page, '06-resumen-celular.png', '#imp-chat');
    await capturar24(page, '07-publicacion-celular.png', '#imp-chat-g2');
  }
  // Teclado: Intro en un campo no envía el lote; el foco vuelve a su botón al cerrar.
  await marcar(page, 5);
  await publicacion(page, 5).getByRole('radio', { name: /^Otro color/ }).check();
  await publicacion(page, 5).getByLabel('Número de la publicación').press('Enter');
  await expect(pieChat(page)).not.toContainText('datos por corregir');
  await seccion(page).getByRole('button', { name: 'Cerrar la importación' }).click();
  await seccion(page).getByRole('button', { name: 'Cerrar la importación' }).click();
  await expect(seccion(page)).toHaveCount(0);
  await expect(importador(page).locator('#imp-chat-abrir')).toBeFocused();
  expect(propios(problemas).filter((x) => !/stylesheet because its hash/.test(x))).toEqual([]);
});
