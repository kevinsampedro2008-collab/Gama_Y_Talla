// @ts-check
/* Etapa 24 · Conservación del trabajo, reimportaciones, guardado local fallido y continuidad con las etapas 20–23.
 * SOLO contra el Supabase LOCAL y el entorno aislado. Exportaciones y fotos FICTICIAS; modelos « P24».
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
totalFichas, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, color, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion, crearZip, DIR24, recargar, esperarGuardadoLocal,
  seccion, publicacion, verVista, casilla, anadir, pieChat, abrirChat, cargarChat, marcar, anadirAlLote, avanceChat, contarEscrituras, propios, radioPublico, mensajesGuardados, productos24, elegirCategoria,
  fallarBorrador, restaurarBorrador, intentos, novedades, novedad, elegirProveedor, memoria, aplicar, abrirLoteNuevo, abrirImportador, estadoLocal, objetosDe, ver
} from './ayudas24.js';

test.setTimeout(240000);
test.use({ actionTimeout: 15000 });

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24b-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(12); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const A = '2026-11-23';
const B = '2026-11-24';
const GUARDAR = /^Guardar lote como oculto/;
const n = (f, h, k = 1) => nombreFoto(Number(h.replace(/:/g, '')) + k * 1000000, f, h);
const sinRed = (l) => propios(l).filter((x) => !/127\.0\.0\.1:54321|ERR_|NetworkError|Load failed|access control|Failed to fetch|WebSocket/.test(x));
const estado = (f) => f.locator('.importador-estado');
async function entrar(page) { const problemas = await entrarAlPanel(page, admin); return { problemas, e: contarEscrituras(page) }; }
async function continuar(page) {
  await abrirImportador(page);
  const b = importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first();
  await expect(importador(page).locator('#imp-borradores, #imp-entrada').first()).toBeVisible();
  if (await b.count()) await b.click();
  await expect(importador(page).locator('#imp-entrada')).toBeVisible();
}
async function loteNuevo(page) {
  await importador(page).locator('#importador-ver-borradores').click();
  await importador(page).locator('#imp-borrador-nuevo').click();
  await expect(importador(page).locator('#imp-entrada')).toBeVisible();
}
async function completarFicha(f, { nombreColor = 'GRIS', venta = '150000', modelo = '' } = {}) {
  if (modelo) await f.getByRole('textbox', { name: /^Modelo/ }).fill(modelo);
  await color(f, 0).getByRole('textbox', { name: /^Color/ }).fill(nombreColor);
  await elegirCategoria(f, 'URBANAS');
  await color(f, 0).getByLabel(/^Precio de venta/).fill(venta);
}
const simple = (modelo, mas = {}) => chat([{ f: A, h: '10:00:00', t: `NIKE ${modelo} HOMBRE $100.000\nEU 40 al 42`, foto: n(A, '10:00:00'), ...mas }]);

test('recargar conserva periodo, grupos y decisiones; las fotos se vuelven a elegir y se comprueba que sean las mismas', async ({ page, browserName }) => {
  const { problemas } = await entrar(page);
  const texto = chat([{ f: A, h: '10:00:00', t: 'NIKE UNO P24 HOMBRE $100.000\nEU 40 al 42', foto: n(A, '10:00:00') }, { f: A, h: '10:05:00', foto: n(A, '10:05:00') }, { f: A, h: '10:05:05', foto: n(A, '10:05:05') }, { f: A, h: '10:05:30', t: 'PUMA DOS P24 DAMA $90.000\nEU 36 al 39' },
    { f: B, h: '09:00:00', t: 'VANS TRES P24 $80.000\nEU 40 al 42', foto: n(B, '09:00:00') }]);
  const archivos = { [n(A, '10:00:00')]: J[0], [n(A, '10:05:00')]: J[1], [n(A, '10:05:05')]: J[2], [n(B, '09:00:00')]: J[3] };
  const x = exportacion('recarga', texto, archivos);
  await cargarChat(page, x.zip);
  await seccion(page).getByRole('button', { name: /^23 .*2 fotos|^23 .*3 fotos/ }).click();
  await verVista(page, 'Todas');
  await publicacion(page, 2).getByRole('button', { name: 'Sí, van con esta descripción' }).click();
  await publicacion(page, 2).getByRole('button', { name: 'Otro color de la misma zapatilla', exact: true }).click();
  await marcar(page, 1);
  await marcar(page, 2);
  await esperarGuardadoLocal(page);
  // El borrador guarda el TXT una vez y ninguna imagen del ZIP.
  const guardado = await page.evaluate(async () => {
    const db = await window.GamaTallaBorradores.abrirBase();
    const leer = (nombre) => new Promise((ok) => { const r = db.transaction(nombre).objectStore(nombre).getAll(); r.onsuccess = () => ok(r.result); });
    return { version: db.version, fotos: (await leer('fotos')).map((f) => [f.clase, f.bytes.byteLength]), borradores: (await leer('borradores')).length };
  });
  expect([guardado.version, guardado.fotos, guardado.borradores]).toEqual([5, [['chat', Buffer.byteLength(texto)]], 1]); // etapa 24: versión 5 (se añaden «modelos» y «colores»)
  await recargar(page, problemas, browserName);
  await abrirImportador(page);
  await expect(importador(page).locator('.importador-borrador-meta').first()).toContainText('la revisión de un chat exportado');
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(seccion(page).locator('#imp-chat-resumen')).toBeVisible();
  await expect(seccion(page).locator('.importador-chat-reelegir')).toContainText('pero no las fotos de la exportación (4 fotos)');
  await expect(seccion(page).locator('.importador-chat-grupo')).toHaveCount(2);
  await expect(casilla(publicacion(page, 1), 'Incluir en el lote')).toBeChecked();
  await expect(publicacion(page, 2).getByRole('group', { name: 'La foto 2 es' }).getByRole('radio', { name: 'Otro color de la misma zapatilla' })).toBeChecked();
  await expect(publicacion(page, 1).locator('.importador-chat-bloqueos')).toContainText('Vuelve a elegir la exportación');
  await expect(anadir(page)).toHaveAttribute('aria-disabled', 'true');
  // Una foto con el mismo nombre y OTRO contenido no se usa en silencio; mismo tamaño y distinto contenido, tampoco.
  const falso = Buffer.from(J[0]); falso[falso.length - 20] ^= 0xff;
  fs.writeFileSync(path.join(DIR24, 'cambiado.zip'), crearZip([{ ruta: '_chat.txt', datos: texto }, { ruta: n(A, '10:00:00'), datos: J[5], guardar: true }, ...[n(A, '10:05:00'), n(A, '10:05:05')].map((k) => ({ ruta: k, datos: archivos[k], guardar: true }))]));
  await cargarChat(page, path.join(DIR24, 'cambiado.zip'));
  await expect(pieChat(page)).toContainText('Con el mismo nombre y otro contenido que el revisado');
  await expect(publicacion(page, 1)).toContainText('2 archivos con este nombre: elige cuál');
  const suelto = path.join(DIR24, 'mismo-tamano', n(A, '10:00:00'));
  fs.mkdirSync(path.dirname(suelto), { recursive: true });
  fs.writeFileSync(suelto, falso);
  // El original, con la carpeta descomprimida en vez del ZIP: se reconoce por nombre y tamaño y se verifica por su huella.
  await cargarChat(page, [x.txt, ...x.archivos]);
  await expect(pieChat(page)).toContainText('Es la misma exportación que estabas revisando');
  const una = publicacion(page, 1).getByRole('radio', { name: new RegExp(`\\(${Math.max(1, Math.round(J[0].length / 1024))} KB\\)`) });
  await una.first().check();
  await expect(seccion(page).locator('#imp-chat-elegidas')).toContainText('Se añadirán 2 zapatillas con 3 colores y 3 fotografías');
  await anadirAlLote(page);
  await expect.poll(() => totalFichas(page)).toBe(2);
  await expect(ficha(page, 1).locator('.importador-color')).toHaveCount(2);
  // Lo añadido sí queda con sus fotos: tras recargar otra vez no hace falta el ZIP.
  await esperarGuardadoLocal(page);
  await recargar(page, problemas, browserName);
  await continuar(page);
  await expect.poll(() => totalFichas(page)).toBe(2);
  await expect(ficha(page, 0).locator('.editor-foto.es-lista')).toHaveCount(1);
  await expect(ficha(page, 1).locator('.editor-foto.es-lista')).toHaveCount(2);
  expect(propios(problemas)).toEqual([]);
});

test('un archivo con el mismo nombre y tamaño pero otro contenido no se usa al volver a elegirlo', async ({ page, browserName }) => {
  const { problemas } = await entrar(page);
  const x = exportacion('huella', simple('HUELLA P24'), { [n(A, '10:00:00')]: J[0] });
  await cargarChat(page, [x.txt, ...x.archivos]);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await esperarGuardadoLocal(page);
  await recargar(page, problemas, browserName);
  await continuar(page);
  const falso = Buffer.from(J[0]); falso[falso.length - 20] ^= 0xff;
  fs.writeFileSync(x.archivos[0], falso);
  await cargarChat(page, [x.txt, ...x.archivos]);
  await anadir(page).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect(publicacion(page, 1).getByText('No es el mismo archivo que revisaste (cambió su contenido): no se usa.').first()).toBeVisible();
  await expect(ficha(page, 0).locator('.editor-foto')).toHaveCount(0);
  expect(propios(problemas)).toEqual([]);
});

test('omitida → otra exportación con la foto: completa el mismo color sin duplicar; recibir no es preparar', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  const t = 'VALENTINO PLATAFORMA P24\n$115.000\nTallas EU 36 al 39\nPor caja $105.000';
  const sin = exportacion('sinfoto', chat([{ f: B, h: '21:57:56', t, omitida: true }, { f: B, h: '22:00:00', foto: n(B, '22:00:00') }]), { [n(B, '22:00:00')]: J[1] });
  await cargarChat(page, sin.zip);
  await verVista(page, 'Todas');
  // La foto siguiente no ocupa el lugar de la omitida.
  await expect(publicacion(page, 1).locator('.importador-chat-foto')).toHaveCount(1);
  await expect(publicacion(page, 1).locator('.importador-chat-foto.es-omitida')).toHaveCount(1);
  await marcar(page, 1);
  await anadirAlLote(page);
  await expect(ficha(page, 0).locator('.editor-foto')).toHaveCount(0);
  await color(ficha(page, 0), 0).getByRole('textbox', { name: /^Color/ }).fill('NEGRO A MANO');
  // Otra exportación del mismo chat, con otros prefijos, mensajes anteriores y la foto. Se revisa en lugar de la primera.
  const foto = nombreFoto(77, B, '21:57:56');
  const con = exportacion('confoto', chat([{ f: A, h: '08:00:00', t: 'Hola a todos' }, { f: B, h: '21:57:56', t, foto }, { f: B, h: '22:00:00', omitida: true }]), { [foto]: J[0] });
  await cargarChat(page, con.zip, { esperar: false });
  await seccion(page).getByRole('button', { name: 'Revisar el chat nuevo' }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await verVista(page, 'Todas');
  await expect(publicacion(page, 1)).toContainText('Preparada en este lote: ficha 1.');
  await expect(publicacion(page, 1)).toContainText('Ya está en el lote y ahora hay 1 fotografía más');
  await seccion(page).getByRole('button', { name: 'Completar en el lote (1 fotografía)' }).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
  await expect.poll(() => totalFichas(page)).toBe(1);
  await expect(ficha(page, 0).locator('.editor-foto.es-lista')).toHaveCount(1);
  await expect(color(ficha(page, 0), 0).getByRole('textbox', { name: /^Color/ })).toHaveValue('NEGRO A MANO');
  await expect(color(ficha(page, 0), 0).locator('.importador-chat-nota')).toHaveCount(0);
  await expect(publicacion(page, 1)).toContainText('En el lote');
  // La procedencia: dos exportaciones, una preparada y ninguna confirmada.
  const m = await mensajesGuardados(page);
  const val = m.filter((x) => x.preparada.length);
  expect([m.length, val.length, val[0].exportaciones.length, val[0].confirmada.length]).toEqual([2, 1, 2, 0]);
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});

test('guardar y reimportar: confirmada solo con el resultado; repetir pide confirmarlo; la misma foto con otro precio es otra publicación y se actualiza con la etapa 23', async ({ page, browserName }) => {
  const { problemas, e } = await entrar(page);
  await cargarChat(page, exportacion('alta', simple('CICLO P24'), { [n(A, '10:00:00')]: J[0] }).zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await anadirAlLote(page);
  const f = ficha(page, 0);
  await completarFicha(f);
  // Relación pendiente: se recuerda al crearse (memoria de la etapa 23), para el proveedor elegido.
  await importador(page).locator('#imp-nov-abrir').click();
  await elegirProveedor(page, 'Proveedor P24');
  await color(f, 0).getByRole('button', { name: 'Confirmar y recordar esta relación' }).click();
  expect((await mensajesGuardados(page)).filter((x) => x.confirmada.length)).toHaveLength(0);
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  await expect(estado(f)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  expect([e.subir, e.guardar]).toEqual([1, 1]);
  const [p] = await productos24();
  expect([p.activo, p.variantes[0].tallas.map((t) => [t.talla, t.estado]).sort()]).toEqual([false, [['40', 'REVISAR'], ['41', 'REVISAR'], ['42', 'REVISAR']]]);
  await expect.poll(async () => (await mensajesGuardados(page)).filter((x) => x.confirmada.length).length).toBe(1);
  const [m] = (await mensajesGuardados(page)).filter((x) => x.confirmada.length);
  expect([m.confirmada[0].producto, m.confirmada[0].variante, m.confirmada[0].operacion]).toEqual([p.id, p.variantes[0].id, p.ultima_operacion]);
  await expect(publicacion(page, 1)).toContainText(/Resultado confirmado: GT-/);
  // Otro lote y otra exportación: el mismo mensaje ya confirmado, y uno POSTERIOR con la misma foto, otro precio y otras tallas.
  await loteNuevo(page);
  const otra = exportacion('alta2', chat([{ f: A, h: '10:00:00', t: 'NIKE CICLO P24 HOMBRE $100.000\nEU 40 al 42', foto: nombreFoto(5, A, '10:00:00') }, { f: B, h: '09:00:00', t: 'NIKE CICLO P24 HOMBRE $95.000\nEU 40 al 43', foto: nombreFoto(6, B, '09:00:00') }]),
    { [nombreFoto(5, A, '10:00:00')]: J[0], [nombreFoto(6, B, '09:00:00')]: J[0] });
  await cargarChat(page, otra.zip);
  await verVista(page, 'Todas');
  await expect(publicacion(page, 1)).toContainText(/Resultado confirmado antes: GT-/);
  await expect(publicacion(page, 2)).toContainText('Esta misma foto aparece en otra publicación con otra fecha');
  await marcar(page, 1);
  await expect(publicacion(page, 1).locator('.importador-chat-bloqueos')).toContainText('Ya se preparó o podría estar repetida');
  await casilla(publicacion(page, 1), 'Incluir en el lote').uncheck();
  // Con el proveedor elegido, la memoria la reconoce (solo informa; se decide al comparar).
  await importador(page).locator('#imp-nov-abrir').click();
  await elegirProveedor(page, 'Proveedor P24');
  await seccion(page).getByRole('button', { name: 'Todos los días' }).click();
  await expect(publicacion(page, 2)).toContainText('En tu inventario: NIKE CICLO P24 · GRIS');
  await marcar(page, 2);
  await anadirAlLote(page);
  const nov = novedad(page, 1, 'Ficha');
  await expect(nov).toBeVisible();
  await expect(nov).toContainText('CICLO P24');
  await expect(nov).toContainText('$ 95.000'.replace(' ', ' ')).catch(async () => { await expect(nov).toContainText(/95\.000/); });
  // No se crea otra zapatilla: se actualiza la que ya está, con la operación de la etapa 23.
  await expect(importador(page).getByRole('button', { name: GUARDAR })).toHaveText('Guardar lote como oculto');
  await nov.getByRole('checkbox', { name: /43/ }).check();
  await aplicar(page).click();
  await expect.poll(async () => (await productos24())[0].variantes[0].tallas.length, { timeout: 60000 }).toBe(4);
  expect((await productos24()).length).toBe(1);
  expect((await productos24())[0].variantes[0].precio).toBe(150000);
  expect([e.subir, e.guardar]).toEqual([1, 2]);
  await expect.poll(async () => (await mensajesGuardados(page)).filter((x) => x.confirmada.length).length).toBe(2);
  // Una ausencia no agota nada: las tallas siguen igual.
  expect((await productos24())[0].variantes[0].tallas.every((t) => t.estado === 'REVISAR')).toBe(true);
  expect((await memoria(page)).asociaciones.length).toBe(1);
  expect(sinRed(problemas)).toEqual([]);
});

test('preparada en otro borrador: se dice y se puede añadir de todas formas; si ese borrador se elimina deja de contar', async ({ page, browserName }) => {
  const { problemas } = await entrar(page);
  const x = exportacion('borradores', simple('PREPARADA P24'), { [n(A, '10:00:00')]: J[0] });
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await anadirAlLote(page);
  await esperarGuardadoLocal(page);
  await loteNuevo(page);
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  await expect(publicacion(page, 1)).toContainText('Preparada en otro borrador de este navegador');
  await marcar(page, 1);
  await expect(anadir(page)).toHaveAttribute('aria-disabled', 'true');
  await casilla(publicacion(page, 1), 'Añadirla de todas formas como entrada nueva').check();
  await expect(anadir(page)).toHaveText('Añadir al lote (1)');
  await casilla(publicacion(page, 1), 'Añadirla de todas formas como entrada nueva').uncheck();
  await importador(page).locator('#importador-ver-borradores').click();
  const otro = importador(page).locator('.importador-borrador').filter({ hasNotText: 'es el lote abierto' });
  await otro.getByRole('button', { name: /^Eliminar el borrador/ }).click();
  await importador(page).getByRole('button', { name: 'Eliminar el borrador', exact: true }).click();
  await importador(page).getByRole('button', { name: 'Volver al lote abierto' }).click();
  await expect(publicacion(page, 1)).not.toContainText('Preparada en otro borrador');
  await expect(anadir(page)).toHaveText('Añadir al lote (1)');
  expect(propios(problemas)).toEqual([]);
});

test('guardado local fallido: sin subidas ni RPC con fichas del chat; al recuperarse se crea una sola vez', async ({ page }) => {
  const { problemas, e } = await entrar(page);
  await cargarChat(page, exportacion('fallo', simple('FALLO P24'), { [n(A, '10:00:00')]: J[0] }).zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await anadirAlLote(page);
  const f = ficha(page, 0);
  await completarFicha(f);
  await esperarGuardadoLocal(page);
  await fallarBorrador(page, '.');
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  await expect(estado(f)).toContainText('No se creó nada: este navegador no pudo guardar antes los datos', { timeout: 60000 });
  expect([e.subir, e.guardar, (await productos24()).length]).toEqual([0, 0, 0]);
  expect((await mensajesGuardados(page)).filter((x) => x.confirmada.length)).toHaveLength(0);
  const objetos = (await intentos(page)).pop().fichas[0];
  await restaurarBorrador(page);
  await estado(f).getByRole('button', { name: 'Reintentar' }).click();
  await expect(estado(f)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  expect([e.subir, e.guardar]).toEqual([1, 1]);
  const [p] = await productos24();
  expect(p.id).toBe(objetos.id);
  expect((await objetosDe(p.id)).length).toBe(1);
  // Sin borrador guardado, «preparada» no se anota como si lo estuviera.
  await loteNuevo(page);
  await cargarChat(page, exportacion('fallo2', chat([{ f: B, h: '10:00:00', t: 'NIKE OTRA P24 HOMBRE $100.000\nEU 40 al 42', foto: n(B, '10:00:00') }]), { [n(B, '10:00:00')]: J[2] }).zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await fallarBorrador(page, '.');
  await anadirAlLote(page);
  await expect(estadoLocal(page)).toContainText('No se pudo guardar en este navegador');
  expect((await mensajesGuardados(page)).filter((x) => x.preparada.length).length).toBe(1);
  await restaurarBorrador(page);
  expect(sinRed(problemas)).toEqual([]);
});

test('si falla la memoria de procedencia, la revisión y el guardado siguen; se anota al volver a abrir el borrador', async ({ page, browserName }) => {
  const { problemas, e } = await entrar(page);
  await cargarChat(page, exportacion('memoria', simple('MEMORIA P24'), { [n(A, '10:00:00')]: J[0] }).zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await anadirAlLote(page);
  const f = ficha(page, 0);
  await completarFicha(f);
  await page.evaluate(() => { const b = window.GamaTallaBorradores; window.GamaTallaBorradores = { ...b, guardarMensajes: async () => { throw new Error('sin espacio'); } }; });
  await importador(page).getByRole('button', { name: GUARDAR }).click();
  await expect(estado(f)).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
  expect((await mensajesGuardados(page)).filter((x) => x.confirmada.length)).toHaveLength(0);
  await esperarGuardadoLocal(page);
  await recargar(page, problemas, browserName);
  await continuar(page);
  await expect(seccion(page).locator('#imp-chat-resumen')).toBeVisible();
  await expect.poll(async () => (await mensajesGuardados(page)).filter((x) => x.confirmada.length).length).toBe(1);
  expect([e.guardar, (await productos24()).length]).toEqual([1, 1]);
  expect(sinRed(problemas)).toEqual([]);
});

test('respaldo: exporta la revisión con su TXT, se importa y sigue; uno alterado no escribe nada', async ({ page }) => {
  const { problemas } = await entrar(page);
  const x = exportacion('respaldo', simple('RESPALDO P24'), { [n(A, '10:00:00')]: J[0] });
  await cargarChat(page, x.zip);
  await verVista(page, 'Todas');
  await marcar(page, 1);
  await esperarGuardadoLocal(page);
  await importador(page).locator('#importador-ver-borradores').click();
  const [descarga] = await Promise.all([page.waitForEvent('download'), importador(page).getByRole('button', { name: /^Exportar un respaldo del borrador/ }).first().click()]);
  const archivo = path.join(DIR24, 'respaldo-24.json');
  await descarga.saveAs(archivo);
  const json = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  expect([json.formato, json.version, json.fotos.map((f) => f.clase)]).toEqual(['gama-talla/borrador-importador', 1, ['chat']]);
  expect(Buffer.from(json.fotos[0].base64, 'base64').toString('utf8')).toContain('RESPALDO P24');
  // Un «chat» que no es texto se rechaza entero.
  const malo = path.join(DIR24, 'respaldo-24-malo.json');
  fs.writeFileSync(malo, JSON.stringify({ ...json, fotos: [{ ...json.fotos[0], base64: Buffer.from([0x50, 0x4b, 0, 1]).toString('base64') }] }));
  await importador(page).locator('#imp-borrador-nuevo').click();
  await importador(page).locator('#importador-ver-borradores').click();
  await page.waitForTimeout(500); // la lista se repinta al terminar de leer los borradores (y con ella el campo de archivo)
  await importador(page).locator('#imp-respaldo-archivo').setInputFiles(malo);
  await expect(importador(page).locator('#imp-borradores-aviso')).toContainText('No se importó nada');
  await importador(page).locator('.importador-borrador').filter({ hasText: 'chat exportado' }).getByRole('button', { name: /^Eliminar el borrador/ }).click();
  await importador(page).getByRole('button', { name: 'Eliminar el borrador', exact: true }).click();
  await page.waitForTimeout(500);
  await importador(page).locator('#imp-respaldo-archivo').setInputFiles(archivo);
  await expect(importador(page).locator('#imp-borradores-aviso')).toContainText('Respaldo importado');
  await importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first().click();
  await expect(seccion(page).locator('#imp-chat-resumen')).toContainText('1 fotografía referenciada');
  await expect(casilla(publicacion(page, 1), 'Incluir en el lote')).toBeChecked();
  await cargarChat(page, x.zip);
  await anadirAlLote(page);
  await expect(ficha(page, 0).locator('.editor-foto.es-lista')).toHaveCount(1);
  expect(propios(problemas)).toEqual([]);
});

test('borradores dañados o ajenos: lo que no encaja se descarta sin romper el lote', async ({ page }) => {
  const { problemas } = await entrar(page);
  await abrirLoteNuevo(page);
  const r = await page.evaluate(() => {
    const u = (k) => `00000000-0000-4000-8000-${String(k).padStart(12, '0')}`;
    const h = 'a'.repeat(64);
    const C = window.GamaTallaImportarChat.crear({ lote: () => null, almacen: () => window.GamaTallaBorradores });
    const lote = (chat, color = {}) => ({ fichas: [{ colores: [{ fotos: [{ chat: 'malo' }, { chat: `${h}#0` }], ...color }] }], chat });
    const salida = [];
    for (const malo of [5, 'x', [], {}, { ref: 'no', huella: h }, { ref: u(1), huella: 'no' }]) { const l = lote(malo); C.normalizar(l); salida.push(l.chat); }
    const l = lote({ ref: u(1), huella: h, zona: 'Marte', vista: 'otra', remitentes: [1, 'A'], rango: { desde: 'ayer', hasta: '2026-11-24' }, elegidos: { 'm1-0': 'a1', x: 'y' }, archivos: [{ id: 'a1', nombre: 'f.jpg', bytes: 3, exacta: 'no' }, { id: 'mal' }, null],
      grupos: [{ id: 'g2', piezas: [{ id: 'm1-0', rol: 'raro' }, { id: '<b>' }], desc: 'm1', propuesta: { desc: 'zz' }, relacion: { modo: 'x' }, incluir: 'sí' }, { id: 'g2' }, { id: 'otro' }] }, { chat: { mensajes: [h, 'no'], faltan: [`${h}#1`, 'no'], resultado: { producto: 'no' } } });
    C.normalizar(l);
    return { salida, chat: { zona: l.chat.zona, vista: l.chat.vista, remitentes: l.chat.remitentes, rango: l.chat.rango, elegidos: l.chat.elegidos, archivos: l.chat.archivos, grupos: l.chat.grupos, siguiente: l.chat.siguiente }, color: l.fichas[0].colores[0].chat, fotos: l.fichas[0].colores[0].fotos };
  });
  expect(r.salida).toEqual([null, null, null, null, null, null]);
  expect(r.chat.zona).toBe('America/Bogota');
  expect([r.chat.vista, r.chat.remitentes, r.chat.rango, r.chat.elegidos, r.chat.siguiente]).toEqual(['calzado', ['A'], { desde: '', hasta: '2026-11-24' }, { 'm1-0': 'a1' }, 3]);
  expect(r.chat.archivos).toEqual([{ id: 'a1', ruta: '', nombre: 'f.jpg', bytes: 3, crc: null, exacta: '', error: '' }]);
  expect(r.chat.grupos).toHaveLength(1);
  expect(r.chat.grupos[0]).toMatchObject({ piezas: [{ id: 'm1-0', rol: '' }], desc: 'm1', propuesta: null, relacion: { modo: 'ficha', destino: '' }, incluir: false });
  expect([r.color.mensajes.length, r.color.faltan.length, r.color.resultado, r.fotos]).toEqual([1, 1, null, [{}, { chat: `${'a'.repeat(64)}#0` }]]);
  expect(propios(problemas)).toEqual([]);
});

test('la base local se amplía sin tocar lo anterior (versión 2 → 4: «mensajes» y «modelos»)', async ({ page }) => {
  const problemas = [];
  await page.goto(`${process.env.SITIO || 'http://127.0.0.1:8770'}/admin/fotos.js`);
  await page.evaluate(() => new Promise((ok, mal) => {
    const p = indexedDB.open('gama-talla-panel', 2);
    p.onupgradeneeded = () => { for (const x of ['perfiles', 'borradores', 'fotos', 'proveedores', 'asociaciones', 'historial']) { const s = p.result.createObjectStore(x, { keyPath: 'clave' }); s.createIndex(x === 'fotos' ? 'borrador' : 'ambito', x === 'fotos' ? 'borrador' : 'ambito'); } };
    p.onsuccess = () => { const db = p.result; const t = db.transaction(['perfiles', 'asociaciones', 'fotos'], 'readwrite'); t.objectStore('perfiles').put({ clave: 'x|1', ambito: 'x', id: '1', perfil: { id: '1' } }); t.objectStore('asociaciones').put({ clave: 'x|2', ambito: 'x', dato: { id: '2' } }); t.objectStore('fotos').put({ clave: 'x|3|f', borrador: 'x|3', ref: 'f', bytes: new Uint8Array([1, 2, 3]).buffer }); t.oncomplete = () => { db.close(); ok(null); }; };
    p.onerror = () => mal(p.error);
  }));
  await page.goto(`${process.env.SITIO || 'http://127.0.0.1:8770'}/admin/`);
  const r = await page.evaluate(async () => {
    const db = await window.GamaTallaBorradores.abrirBase();
    const B2 = window.GamaTallaBorradores;
    const h = 'b'.repeat(64);
    await B2.guardarMensajes('x', [{ id: h, n: 1 }]);
    await B2.guardarMensajes('x', [{ id: h, n: 2 }], { fusionar: (p, q) => ({ ...q, previo: p.n }) });
    await B2.guardarMensajes('y', [{ id: h, n: 9 }]);
    await B2.guardarModelos('x', { poner: [{ id: 'm-1', proveedor: 'perfil:p' }] });
    return { version: db.version, perfiles: await B2.listarPerfiles('x'), asociaciones: (await B2.leerMemoria('x')).asociaciones, mensajes: await B2.leerMensajes('x'), otro: await B2.leerMensajes('y'), modelos: await B2.leerModelos('x'), deOtro: await B2.leerModelos('y'), almacenes: [...db.objectStoreNames] };
  });
  expect(r).toMatchObject({ version: 5, perfiles: [{ id: '1' }], asociaciones: [{ id: '2' }], otro: [{ n: 9 }], modelos: [{ id: 'm-1' }], deOtro: [], almacenes: ['asociaciones', 'borradores', 'colores', 'fotos', 'historial', 'mensajes', 'modelos', 'perfiles', 'proveedores'] });
  expect(r.mensajes).toEqual([{ id: 'b'.repeat(64), n: 2, previo: 1 }]);
  expect(problemas).toEqual([]);
});

test('exportación grande: un ZIP de más de 130 MB se lee por partes, sin cargarlo entero, y se puede cancelar', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Se mide una vez, en Chromium.');
  const { problemas } = await entrar(page);
  // 420 fotos de ~320 KB: un JPEG válido y relleno detrás (los lectores lo ignoran). Nada se comprime, como en una exportación real.
  const mensajes = [];
  const entradas = [];
  let z = 7;
  for (let i = 0; i < 420; i += 1) {
    const h = `${String(8 + Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00`;
    const relleno = Buffer.alloc(320 * 1024 - J[i % 12].length);
    for (let k = 0; k + 4 <= relleno.length; k += 4) { z ^= z << 13; z ^= z >>> 17; z ^= z << 5; relleno.writeInt32LE(z | 0, k); }
    mensajes.push({ f: A, h, t: `NIKE GRANDE ${i} P24 HOMBRE $100.000\nEU 40 al 42`, foto: n(A, h) });
    entradas.push({ ruta: n(A, h), datos: Buffer.concat([J[i % 12], relleno]), guardar: true });
  }
  for (let i = 0; i < 212; i += 1) mensajes.push({ f: B, h: `${String(8 + Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00`, t: `PUMA OMITIDA ${i} P24 $90.000\nEU 36 al 39`, omitida: true });
  const zip = path.join(DIR24, 'grande.zip');
  fs.writeFileSync(zip, crearZip([{ ruta: '_chat.txt', datos: chat(mensajes) }, ...entradas]));
  expect(fs.statSync(zip).size).toBeGreaterThan(131774535);
  await abrirChat(page);
  const t0 = Date.now();
  await seccion(page).locator('#imp-chat-archivos').setInputFiles(zip);
  await expect(seccion(page).locator('#imp-chat-resumen')).toContainText('420 fotografías referenciadas: 420 con su archivo, 0 sin archivo · 212 imágenes omitidas', { timeout: 60000 });
  const leido = Date.now() - t0;
  // La comprobación de las fotos avanza, la ventana responde y se puede cancelar.
  await expect(avanceChat(page)).toContainText('Comprobando las fotos del chat');
  await verVista(page, 'Todas');
  await seccion(page).getByRole('button', { name: 'Cancelar la comprobación' }).click();
  await expect(avanceChat(page)).toHaveCount(0);
  await expect(seccion(page).locator('.importador-chat-grupo')).toHaveCount(30);
  await expect(seccion(page).getByRole('button', { name: /^Mostrar 30 más/ })).toBeVisible();
  // Cada cambio repinta la sección: con 632 publicaciones sigue siendo ágil.
  const ms = await page.evaluate(async () => { const t = performance.now(); document.getElementById('imp-chat-g1-incluir').click(); document.getElementById('imp-chat-g1-incluir').click(); return Math.round((performance.now() - t) / 2); });
  console.log(`Repintado con 632 publicaciones: ${ms} ms`);
  expect(ms).toBeLessThan(1500);
  const imagenes = await page.evaluate(() => document.querySelectorAll('#imp-chat .importador-chat-mini img').length);
  expect(imagenes).toBeLessThanOrEqual(30);
  // Se vuelve a elegir: sigue comprobando y termina.
  const t1 = Date.now();
  await seccion(page).locator('#imp-chat-archivos').setInputFiles(zip);
  await expect(pieChat(page)).toContainText('Es la misma exportación');
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
  console.log(`ZIP de ${Math.round(fs.statSync(zip).size / 1048576)} MB: índice y revisión en ${leido} ms; comprobación de las fotos restantes en ${Date.now() - t1} ms`);
  await marcar(page, 1);
  await anadirAlLote(page);
  await expect(ficha(page, 0).locator('.editor-foto.es-lista')).toHaveCount(1);
  await esperarGuardadoLocal(page);
  const bytes = await page.evaluate(async () => { const db = await window.GamaTallaBorradores.abrirBase(); return new Promise((ok) => { const r = db.transaction('fotos').objectStore('fotos').getAll(); r.onsuccess = () => ok(r.result.reduce((t, f) => t + f.bytes.byteLength, 0)); }); });
  expect(bytes).toBeLessThan(2 * 1024 * 1024); // ni el ZIP ni sus 420 fotos
  fs.rmSync(zip, { force: true });
  expect(propios(problemas)).toEqual([]);
});
