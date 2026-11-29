/* Etapa 24 · Utilidades de las pruebas de «Importar chat exportado». SOLO LOCAL.
 *
 * - Exportaciones de WhatsApp FICTICIAS (mismo formato que una real de iPhone: encabezado entre corchetes, hora con
 *   «a. m./p. m.», marcas de dirección y espacios especiales), con fotos JPEG generadas aquí.
 * - crearZip escribe un ZIP de verdad (guardado o deflate) sin dependencias, y también uno dañado a propósito.
 * - La exportación REAL no está en el repositorio: reales.spec.js solo corre si GT_CHAT_REAL apunta a ella.
 * - Importador contra el Supabase LOCAL y el entorno aislado (SITIO=http://127.0.0.1:8770); los modelos ficticios
 *   terminan en « P24» y se borran al terminar.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { expect, chromium } from '@playwright/test';
import { servicio, borrarCatalogo, objetosDe, borrarObjetos, importador, abrirLoteNuevo, irAVista } from '../etapa23/ayudas23.js';

export * from '../etapa23/ayudas23.js';

export const DIR24 = path.join(os.tmpdir(), 'gama-talla-24');
export const CAPTURAS24 = path.join(os.tmpdir(), 'gama-talla-24-capturas');

export async function limpiar24() {
  const productos = await servicio('GET', `/rest/v1/productos?select=id,nombre,variantes(id)&nombre=like.*${encodeURIComponent(' P24')}`);
  for (const p of productos) await borrarObjetos((await objetosDe(p.id)).map((o) => o.nombre));
  if (productos.length) await borrarCatalogo({ productos, variantes: productos.flatMap((p) => p.variantes) });
  return productos.length;
}
/* Etapa 24: un lote grande se pinta por páginas. Total de fichas del lote (el índice lo dice; sin paginar, las que hay)
   y cómo llegar a una ficha que no está en la página visible (por el índice). */
export async function totalFichas(page) {
  const indice = page.locator('#importador #imp-indice summary');
  if (await indice.count()) return Number((await indice.textContent()).match(/Todas las fichas \((\d+)\)/)[1]);
  return page.locator('#importador .importador-ficha').count();
}
export async function irAFicha(page, nombre) {
  const indice = page.locator('#importador #imp-indice');
  if (!(await indice.count())) return;
  if (!(await indice.evaluate((d) => /** @type {HTMLDetailsElement} */ (d).open))) await indice.locator('summary').click();
  await page.locator('#importador #imp-indice').getByRole('button', { name: nombre }).first().click();
}
export const productos24 = () => servicio('GET', `/rest/v1/productos?select=id,nombre,marca,publico,activo,ultima_operacion,variantes(id,color,precio,orden,fotos(ruta,orden),tallas(talla,estado))&nombre=like.*${encodeURIComponent(' P24')}&order=creado_en`);

// ------------------------------------------------------------------ fotos
/* JPEG FICTICIOS de 640×480 con su número. Se generan una vez. */
export async function prepararJpg(n = 12) {
  const dir = path.join(DIR24, 'jpg');
  fs.mkdirSync(dir, { recursive: true });
  const rutas = Array.from({ length: n }, (_, i) => path.join(dir, `f${String(i + 1).padStart(2, '0')}.jpg`));
  if (rutas.every((r) => fs.existsSync(r))) return rutas.map((r) => fs.readFileSync(r));
  const navegador = await chromium.launch();
  try {
    const pagina = await navegador.newPage();
    for (const [i, ruta] of rutas.entries()) {
      if (fs.existsSync(ruta)) continue;
      const bytes = await pagina.evaluate(async ([tono, texto]) => {
        const lienzo = document.createElement('canvas');
        lienzo.width = 640; lienzo.height = 480;
        const x = lienzo.getContext('2d');
        x.fillStyle = `hsl(${tono} 60% 50%)`; x.fillRect(0, 0, 640, 480);
        x.fillStyle = `hsl(${tono + 120} 70% 30%)`; x.fillRect((tono * 3) % 400, 60, 160, 260);
        x.fillStyle = '#fff'; x.font = 'bold 170px sans-serif'; x.fillText(texto, 200, 320);
        const blob = await new Promise((r) => lienzo.toBlob(r, 'image/jpeg', 0.85));
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      }, [(i * 47) % 360, String(i + 1)]);
      fs.writeFileSync(ruta, Buffer.from(bytes));
    }
  } finally { await navegador.close(); }
  return rutas.map((r) => fs.readFileSync(r));
}

// ------------------------------------------------------------------ ZIP
const TABLA = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/* entradas: [{ ruta, datos, guardar (sin comprimir), crc, bytes, marcas, metodo, desplazamiento }] (crc, bytes… fuerzan
   un valor falso). zip64: escribe el fin del directorio extendido. */
export function crearZip(entradas, { zip64 = false, comentario = '' } = {}) {
  const partes = [];
  const dir = [];
  let pos = 0;
  const poner = (b) => { partes.push(b); pos += b.length; };
  for (const e of entradas) {
    const nombre = Buffer.from(e.ruta, 'utf8');
    const crudo = Buffer.isBuffer(e.datos) ? e.datos : Buffer.from(e.datos ?? '', 'utf8');
    const metodo = e.metodo ?? (e.guardar ? 0 : 8);
    const datos = metodo === 8 ? zlib.deflateRawSync(crudo) : crudo;
    const crc = e.crc ?? crc32(crudo);
    const bytes = e.bytes ?? crudo.length;
    const marcas = (e.marcas ?? 0) | 0x800;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(marcas, 6); local.writeUInt16LE(metodo, 8);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(datos.length, 18); local.writeUInt32LE(bytes, 22); local.writeUInt16LE(nombre.length, 26);
    const desde = e.desplazamiento ?? pos;
    poner(local); poner(nombre); poner(datos);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(marcas, 8); c.writeUInt16LE(metodo, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(datos.length, 20); c.writeUInt32LE(bytes, 24); c.writeUInt16LE(nombre.length, 28);
    if (zip64) {
      const extra = Buffer.alloc(28);
      extra.writeUInt16LE(1, 0); extra.writeUInt16LE(24, 2); extra.writeBigUInt64LE(BigInt(bytes), 4); extra.writeBigUInt64LE(BigInt(datos.length), 12); extra.writeBigUInt64LE(BigInt(desde), 20);
      c.writeUInt32LE(0xffffffff, 20); c.writeUInt32LE(0xffffffff, 24); c.writeUInt16LE(28, 30); c.writeUInt32LE(0xffffffff, 42);
      dir.push(c, nombre, extra);
    } else { c.writeUInt32LE(desde, 42); dir.push(c, nombre); }
  }
  const central = Buffer.concat(dir);
  const inicio = pos;
  poner(central);
  if (zip64) {
    const z = Buffer.alloc(56);
    z.writeUInt32LE(0x06064b50, 0); z.writeBigUInt64LE(44n, 4); z.writeBigUInt64LE(BigInt(entradas.length), 24); z.writeBigUInt64LE(BigInt(entradas.length), 32); z.writeBigUInt64LE(BigInt(central.length), 40); z.writeBigUInt64LE(BigInt(inicio), 48);
    const l = Buffer.alloc(20);
    l.writeUInt32LE(0x07064b50, 0); l.writeBigUInt64LE(BigInt(pos), 8); l.writeUInt32LE(1, 16);
    poner(z); poner(l);
  }
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(zip64 ? 0xffff : entradas.length, 8); fin.writeUInt16LE(zip64 ? 0xffff : entradas.length, 10);
  fin.writeUInt32LE(zip64 ? 0xffffffff : central.length, 12); fin.writeUInt32LE(zip64 ? 0xffffffff : inicio, 16);
  const nota = Buffer.from(comentario);
  fin.writeUInt16LE(nota.length, 20);
  poner(fin); poner(nota);
  return Buffer.concat(partes);
}

// ------------------------------------------------------------------ chat
export const LRM = '‎';
const NNBSP = ' ';
const NBSP = ' ';
/* Encabezado de iPhone: «[23/11/26, 5:26:35 p. m.] Nombre: » con los espacios especiales de una exportación real. */
export function cab(fecha, hora, nombre, { marca = false } = {}) {
  const [a, m, d] = fecha.split('-');
  const [h, mi, s] = hora.split(':').map(Number);
  const dos = (n) => String(n).padStart(2, '0');
  return `${marca ? LRM : ''}[${d}/${m}/${a.slice(2)}, ${h % 12 || 12}:${dos(mi)}:${dos(s)}${NNBSP}${h < 12 ? 'a' : 'p'}.${NBSP}m.] ${nombre}: `;
}
/* Nombre de archivo como los de iPhone: «00003005-PHOTO-2026-11-23-17-26-35.jpg». */
export const nombreFoto = (n, fecha, hora) => `${String(n).padStart(8, '0')}-PHOTO-${fecha}-${hora.replace(/:/g, '-')}.jpg`;
/* mensajes: [{ f: fecha, h: hora, de, t: texto, foto: nombre | [nombres], omitida: true | "video", archivo, sistema }] → texto del TXT. */
export function chat(mensajes, { sistema = true } = {}) {
  const lineas = sistema ? [`${cab(mensajes[0].f, '00:00:01', 'Proveedor Ficticio')}${LRM}Los mensajes y las llamadas están cifrados de extremo a extremo. Solo las personas en este chat pueden leerlos, escucharlos o compartirlos.`] : [];
  for (const m of mensajes) {
    const adjuntos = [].concat(m.foto || [], m.archivo || []);
    const cola = [...adjuntos.map((n) => `${LRM}<adjunto: ${n}>`), ...(m.omitida ? [`${LRM}${m.omitida === true ? 'imagen omitida' : `${m.omitida} omitido`}`] : [])].join(' ');
    const texto = m.sistema ? `${LRM}${m.sistema}` : [m.t || '', cola].filter(Boolean).join(m.t ? ' ' : '');
    lineas.push(`${cab(m.f, m.h, m.de || 'Proveedor Ficticio', { marca: Boolean(cola) })}${texto}`);
  }
  return `${lineas.join('\r\n')}\r\n`;
}
// Escribe una exportación en la carpeta temporal: { zip, txt, dir, archivos }.
export function exportacion(nombre, texto, archivos = {}, { carpeta = '', guardar = true, extra = [] } = {}) {
  const dir = path.join(DIR24, nombre);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '_chat.txt'), texto);
  for (const [n, b] of Object.entries(archivos)) fs.writeFileSync(path.join(dir, n), b);
  const zip = path.join(DIR24, `${nombre}.zip`);
  fs.writeFileSync(zip, crearZip([{ ruta: `${carpeta}_chat.txt`, datos: texto }, ...Object.entries(archivos).map(([n, b]) => ({ ruta: `${carpeta}${n}`, datos: b, guardar })), ...extra]));
  return { zip, dir, txt: path.join(dir, '_chat.txt'), archivos: Object.keys(archivos).map((n) => path.join(dir, n)) };
}

// ------------------------------------------------------------------ pantalla
export const seccion = (page) => importador(page).locator('#imp-chat');
export const publicacion = (page, n) => seccion(page).locator('.importador-chat-grupo').filter({ has: page.getByRole('heading', { name: new RegExp(`^Publicación ${n} ·`) }) });
export const vista = (page, nombre) => seccion(page).getByRole('group', { name: 'Qué publicaciones ver' }).getByRole('button', { name: new RegExp(`^${nombre} \\(`) });
export async function verVista(page, nombre) { await vista(page, nombre).click(); await expect(vista(page, nombre)).toHaveAttribute('aria-pressed', 'true'); }
export const casilla = (g, nombre) => g.getByRole('checkbox', { name: nombre, exact: true });
export const avanceChat = (page) => seccion(page).locator('#imp-chat-avance');
export const anadir = (page) => importador(page).locator('#imp-chat-anadir'); // etapa 24: en la barra del pie
export const pieChat = (page) => importador(page).locator('#importador-resultado');
export async function abrirChat(page) {
  if (!(await seccion(page).count())) {
    if (!(await importador(page).isVisible())) await abrirLoteNuevo(page);
    await irAVista(page, 'importar');
    await importador(page).locator('#imp-chat-abrir').click();
  }
  await irAVista(page, 'revisar');
  await expect(seccion(page)).toBeVisible();
}
export async function cargarChat(page, rutas, { esperar = true } = {}) {
  await abrirChat(page);
  await seccion(page).locator('#imp-chat-archivos').setInputFiles(rutas);
  if (!esperar) return;
  await expect(seccion(page).locator('#imp-chat-resumen')).toBeVisible({ timeout: 30000 });
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
}
export async function marcar(page, n) { await casilla(publicacion(page, n), 'Incluir en el lote').check(); }
export async function anadirAlLote(page) {
  await anadir(page).click();
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 90000 });
}
export const capturar24 = async (page, nombre, selector = '') => {
  fs.mkdirSync(CAPTURAS24, { recursive: true });
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'start' }), selector);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(CAPTURAS24, nombre) });
};
// Procedencia guardada en este navegador.
export const mensajesGuardados = (page) => page.evaluate(async () => {
  const db = await window.GamaTallaBorradores.abrirBase();
  const r = db.transaction('mensajes').objectStore('mensajes').getAll();
  return new Promise((ok, mal) => { r.onsuccess = () => ok(r.result.map((x) => x.dato)); r.onerror = () => mal(r.error); });
});
