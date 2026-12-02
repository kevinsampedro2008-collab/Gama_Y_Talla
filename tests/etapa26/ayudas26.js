/* Etapa 26 · Utilidades de las pruebas de «Leer una captura». SOLO LOCAL (8770 y el Supabase local).
 *
 * - La captura REAL del proveedor (ONCLOUD) no está en el repositorio (trae la dirección de su local): las pruebas que la
 *   usan la leen de GT_CAPTURA_ONCLOUD o de la carpeta de revisiones de este equipo, y se omiten si no existe.
 * - Las demás usan capturas FICTICIAS generadas aquí con un lienzo (mismo formato: foto arriba, marco oscuro y el mensaje
 *   debajo), una imagen sin texto y una con texto ilegible. Los modelos ficticios terminan en « P26» y se borran.
 * - El OCR es el real (Tesseract.js local); nada se simula salvo, donde se dice, retener una respuesta para que llegue tarde.
 */
import './entorno26.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, chromium } from '@playwright/test';
import { servicio, borrarCatalogo, objetosDe, borrarObjetos, importador, ficha, color } from '../etapa24/ayudas24.js';

export * from '../etapa24/ayudas24.js';
export { SITIO26, exigirAislado } from './entorno26.js';

export const DIR26 = path.join(os.tmpdir(), 'gama-talla-26');
export const CAPTURAS26 = process.env.CAPTURAS26 || path.join(os.tmpdir(), 'gama-talla-26-capturas');
export const CAPTURA_REAL = process.env.GT_CAPTURA_ONCLOUD || 'C:/Users/kevin/Documents/Revisiones_Gama_Talla/adjuntos_guias_ocr/captura-oncloud.png';
export const hayCapturaReal = () => fs.existsSync(CAPTURA_REAL);

export async function limpiar26() {
  const productos = await servicio('GET', `/rest/v1/productos?select=id,nombre,variantes(id)&nombre=like.*${encodeURIComponent(' P26')}`);
  for (const p of productos) await borrarObjetos((await objetosDe(p.id)).map((o) => o.nombre));
  if (productos.length) await borrarCatalogo({ productos, variantes: productos.flatMap((p) => p.variantes) });
  return productos.length;
}
export const productos26 = () => servicio('GET', `/rest/v1/productos?select=id,nombre,marca,publico,referencia_proveedor,activo,variantes(id,color,precio,fotos(ruta,orden),tallas(talla,estado))&nombre=like.*${encodeURIComponent(' P26')}&order=creado_en`);

/* Capturas ficticias (PNG), generadas una vez con el lienzo de Chromium:
   - «ficticia»: foto (fondo beige, una zapatilla dibujada y la etiqueta «Ref2026» arriba a la derecha) sobre un marco
     oscuro y, debajo, el mensaje en gris claro con un emoji y la dirección de un local ficticio.
   - «sin-texto»: solo la foto, sin marco ni mensaje.
   - «ilegible»: el mismo marco con el mensaje diminuto y desenfocado. */
export const MENSAJE_FICTICIO = ['NIKE PRUEBA P26 DAMA TALLA EUR 36 AL EUR 39', 'Precio al por mayor $95.000', 'Centro Comercial Ficticio local 1'];
export async function prepararCapturas() {
  fs.mkdirSync(DIR26, { recursive: true });
  const rutas = { ficticia: path.join(DIR26, 'captura-ficticia.png'), sinTexto: path.join(DIR26, 'sin-texto.png'), ilegible: path.join(DIR26, 'ilegible.png') };
  if (Object.values(rutas).every((r) => fs.existsSync(r))) return rutas;
  const navegador = await chromium.launch();
  try {
    const pagina = await navegador.newPage();
    for (const [tipo, ruta] of Object.entries(rutas)) {
      const bytes = await pagina.evaluate(async ([tipoCaptura, lineas]) => {
        const W = 540; const H = tipoCaptura === 'sinTexto' ? 480 : 700;
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const x = c.getContext('2d');
        x.fillStyle = '#161717'; x.fillRect(0, 0, W, H);
        const fy = tipoCaptura === 'sinTexto' ? 0 : 12; const fh = tipoCaptura === 'sinTexto' ? 480 : 470;
        const g = x.createLinearGradient(0, fy, 0, fy + fh); g.addColorStop(0, '#d9cfc2'); g.addColorStop(1, '#b9ab98');
        x.fillStyle = g; x.fillRect(0, fy, W, fh);
        // La «zapatilla»: suela, cuerpo y cordones.
        x.fillStyle = '#f4f1ee'; x.beginPath(); x.ellipse(270, fy + 300, 190, 70, -0.15, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#f2a7c3'; x.fillRect(90, fy + 330, 360, 26);
        x.strokeStyle = '#e07aa3'; x.lineWidth = 6; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(200 + i * 22, fy + 250); x.lineTo(230 + i * 22, fy + 290); x.stroke(); }
        if (tipoCaptura !== 'sinTexto') {
          x.fillStyle = '#ffffff'; x.fillRect(452, fy + 26, 76, 22);
          x.fillStyle = '#111111'; x.font = 'bold 13px Arial'; x.fillText('Ref2026', 459, fy + 42);
          x.fillStyle = '#c8c8c8';
          if (tipoCaptura === 'ilegible') { x.filter = 'blur(2.2px)'; x.font = 'italic 7px Arial'; }
          else x.font = 'italic 21px Arial';
          lineas.forEach((t, i) => { const m = x.measureText(t); x.fillText(t, (W - m.width) / 2, 540 + i * 52); });
          x.filter = 'none';
          // Restos de la interfaz: barra de desplazamiento a la derecha.
          x.fillStyle = '#5b5b5b'; x.fillRect(W - 14, 520, 4, 120);
        }
        const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      }, [tipo, MENSAJE_FICTICIO.map((t, i) => (i === 1 ? `${t} 🔥` : t))]);
      fs.writeFileSync(ruta, Buffer.from(bytes));
    }
  } finally { await navegador.close(); }
  return rutas;
}

/* Capturas FICTICIAS con el mensaje en varios colores, con y sin emojis cerca (pegados a una palabra o sueltos), para
   comprobar que el filtro de adornos no borra texto de color. Misma composición: foto arriba, marco oscuro y 3 líneas. */
export const LINEAS_COLOR = ['NIKE DUNK LOW', 'DAMA TALLA EUR 36 AL EUR 39', 'Precio $95.000'];
export const COLORES_TEXTO = { blanco: '#f2f2f2', azul: '#1ab0ff', rojo: '#ff4a4a', verde: '#34d16e', magenta: '#ff3fc9', amarillo: '#ffd23c', mixto: ['#1ab0ff', '#ff4a4a', '#34d16e'] };
export async function prepararCapturasColor() {
  const dir = path.join(DIR26, 'colores');
  fs.mkdirSync(dir, { recursive: true });
  const casos = Object.keys(COLORES_TEXTO).flatMap((c) => [[c, false], [c, true]]);
  const rutas = Object.fromEntries(casos.map(([c, e]) => [`${c}${e ? '-emojis' : ''}`, path.join(dir, `texto-${c}${e ? '-emojis' : ''}.png`)]));
  if (Object.values(rutas).every((r) => fs.existsSync(r))) return rutas;
  const navegador = await chromium.launch();
  try {
    const pagina = await navegador.newPage();
    for (const [color, emojis] of casos) {
      const bytes = await pagina.evaluate(async ([colores, lineas, conEmojis]) => {
        const c = document.createElement('canvas'); c.width = 540; c.height = 700; const x = c.getContext('2d');
        x.fillStyle = '#161717'; x.fillRect(0, 0, 540, 700);
        x.fillStyle = '#cfbea9'; x.fillRect(8, 12, 524, 470);
        x.fillStyle = '#f8f8f8'; x.beginPath(); x.ellipse(270, 330, 150, 50, -0.1, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#222222'; x.beginPath(); x.ellipse(270, 290, 140, 50, -0.1, 0, Math.PI * 2); x.fill();
        // Con emojis: uno suelto al final de la 1.ª línea, uno PEGADO a «DAMA» y dos al final del precio.
        const textos = conEmojis ? [`${lineas[0]} 🔥`, lineas[1].replace('DAMA', 'DAMA🌸'), `${lineas[2]} 💰🔥`] : lineas;
        x.font = 'bold 28px Arial'; x.textBaseline = 'alphabetic';
        textos.forEach((t, i) => {
          x.fillStyle = Array.isArray(colores) ? colores[i] : colores;
          const m = x.measureText(t); x.fillText(t, (540 - m.width) / 2, 540 + i * 52);
        });
        const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      }, [COLORES_TEXTO[color], LINEAS_COLOR, emojis]);
      fs.writeFileSync(rutas[`${color}${emojis ? '-emojis' : ''}`], Buffer.from(bytes));
    }
  } finally { await navegador.close(); }
  return rutas;
}

/* Captura FICTICIA con PALABRAS IMPRESAS DENTRO DE LA FOTO (el logo de la caja y la marca en la zapatilla), como la
   publicación real de unas zapatillas sobre su caja: eso es parte legítima de la fotografía y no debe impedir aplicarla. */
export async function prepararCapturaFotoConTexto() {
  fs.mkdirSync(DIR26, { recursive: true });
  const ruta = path.join(DIR26, 'foto-con-texto.png');
  if (fs.existsSync(ruta)) return ruta;
  const navegador = await chromium.launch();
  try {
    const pagina = await navegador.newPage();
    const bytes = await pagina.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 540; c.height = 700; const x = c.getContext('2d');
      x.fillStyle = '#161717'; x.fillRect(0, 0, 540, 700);
      x.fillStyle = '#9a9a96'; x.fillRect(8, 12, 524, 470);           // el suelo de la foto
      x.fillStyle = '#1d1d1d'; x.fillRect(60, 300, 420, 150);          // la caja
      x.fillStyle = '#f4f4f4'; x.font = 'bold 44px Arial'; x.fillText('NIKE', 230, 395); // logo impreso en la caja
      x.fillStyle = '#121212'; x.beginPath(); x.ellipse(270, 230, 170, 60, -0.08, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ff6a1f'; x.fillRect(150, 215, 240, 10);          // cordones
      x.fillStyle = '#ededed'; x.font = 'bold 20px Arial'; x.fillText('INITIATOR', 205, 265); // palabra en la zapatilla
      x.fillStyle = '#c8c8c8'; x.font = 'italic 24px Arial';
      ['NIKE INITIATOR', 'Numeración Hombre', '(40 A 44 EUR)'].forEach((t, i) => { const m = x.measureText(t); x.fillText(t, (540 - m.width) / 2, 540 + i * 52); });
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });
    fs.writeFileSync(ruta, Buffer.from(bytes));
  } finally { await navegador.close(); }
  return ruta;
}

/* Catálogo FICTICIO con las cinco marcas que tienen guía de tallas (data/guias-tallas.json): la guía se llena con varias
   tablas, que es el escenario donde la cabecera y su «X» se salían de la pantalla. Modelos « P26G»; se borra al terminar. */
export const MARCAS_GUIA = [['NIKE', 'DUNK LOW P26G'], ['ADIDAS', 'SAMBA P26G'], ['JORDAN', 'AIR 1 P26G'], ['NEW BALANCE', '550 P26G'], ['LE COQ SPORTIF', 'LCS P26G']];
export async function crearCatalogoGuia() {
  await limpiarCatalogoGuia();
  const hace1h = new Date(Date.now() - 3600e3).toISOString();
  const productos = await servicio('POST', '/rest/v1/productos?select=id,nombre', MARCAS_GUIA.map(([marca, nombre], i) => (
    { nombre, marca, categoria: 'URBANAS', publico: i % 2 ? 'dama' : 'hombre', activo: true, orden: i })), 'return=representation');
  const variantes = await servicio('POST', '/rest/v1/variantes?select=id,producto_id', productos.map((p) => (
    { producto_id: p.id, color: 'NEGRO', precio: 150000, precio_anterior: 0, orden: 0, activa: true })), 'return=representation');
  await servicio('POST', '/rest/v1/fotos', variantes.map((v, i) => ({ variante_id: v.id, ruta: `assets/images/productos/editadas/zapatilla_0${(i % 4) + 1}.webp`, orden: 0 })));
  await servicio('POST', '/rest/v1/tallas', variantes.flatMap((v) => ['40', '41', '42'].map((talla) => (
    { variante_id: v.id, talla, estado: 'CONFIRMADA', vigencia_desde: hace1h, activa: true }))));
  return productos;
}
export async function limpiarCatalogoGuia() {
  const productos = await servicio('GET', `/rest/v1/productos?select=id,variantes(id)&nombre=like.*${encodeURIComponent(' P26G')}`);
  if (productos.length) await borrarCatalogo({ productos, variantes: productos.flatMap((p) => p.variantes) });
  return productos.length;
}

// ------------------------------------------------------------------ la ventana
export const ventana = (page) => page.locator('dialog#leer-captura');
export const campoLeido = (page, campo) => ventana(page).locator(`#leer-captura-campo-${campo}`);
export async function abrirLeerCaptura(colorLoc) {
  await colorLoc.getByRole('button', { name: 'Leer una captura' }).click();
  await expect(ventana(colorLoc.page())).toBeVisible();
}
// Elige la captura y espera la revisión (OCR real; la primera vez carga el motor).
export async function leerCaptura(page, ruta, { esperar = true } = {}) {
  await ventana(page).locator('#leer-captura-archivo').setInputFiles(ruta);
  if (esperar) await expect(ventana(page).locator('#leer-captura-revision-titulo')).toBeVisible({ timeout: 120000 });
}
export const usarEnFicha = (page) => ventana(page).getByRole('button', { name: 'Usar en esta ficha' });
export async function recorteActual(page) {
  return page.evaluate(() => {
    const v = (k) => Number(document.querySelector(`#leer-captura-borde-${k}`)?.value);
    return { arriba: v('arriba'), abajo: v('abajo'), izquierda: v('izquierda'), derecha: v('derecha') };
  });
}
// Fotos de un color en la ficha (estado y tamaño real de la imagen procesada).
export async function fotosDe(colorLoc, n, { timeout = 60000 } = {}) {
  await expect(colorLoc.locator('.editor-foto.es-lista')).toHaveCount(n, { timeout });
  // La CSP del panel no permite fetch de blob: (connect-src): se mide la imagen ya cargada.
  return colorLoc.locator('.editor-foto.es-lista img').evaluateAll(async (imgs) => Promise.all(imgs.map(async (img) => {
    if (!img.complete) await new Promise((r) => { img.onload = r; img.onerror = r; });
    return { ancho: img.naturalWidth, alto: img.naturalHeight, texto: img.closest('.editor-foto')?.textContent || '' };
  })));
}
export async function capturarPantalla(page, nombre) {
  fs.mkdirSync(CAPTURAS26, { recursive: true });
  await page.screenshot({ path: path.join(CAPTURAS26, `${nombre}.png`) });
}
// Peticiones fuera del propio sitio y del Supabase local (no debe haber ninguna para leer una captura).
export function vigilarSalidas(page) {
  const fuera = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (['127.0.0.1', 'localhost'].includes(u.hostname) || ['data:', 'blob:'].includes(u.protocol)) return;
    if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return; // tipografía del panel (ya existía)
    fuera.push(r.url());
  });
  return fuera;
}
// Importador con un lote nuevo y «Escribir una ficha a mano»: devuelve el primer color de la primera ficha.
export async function fichaAMano(page) {
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  await expect(importador(page)).toBeVisible();
  const nuevo = importador(page).locator('#imp-borrador-nuevo');
  if (await nuevo.count()) await nuevo.click();
  await importador(page).getByRole('button', { name: 'Escribir una ficha a mano' }).click();
  return color(ficha(page, 0), 0);
}
// Retiene la entrega de la próxima lectura (el OCR real termina, pero el resultado espera a soltarlo).
export async function retenerLectura(page) {
  await page.evaluate(() => {
    window.__lecturas = 0;
    window.GamaTallaLeerCaptura.ajustes.antesDeEntregar = () => new Promise((soltar) => { window.__lecturas += 1; window.__soltarLectura = soltar; });
  });
}
export async function soltarLectura(page) {
  await page.waitForFunction(() => window.__lecturas > 0, null, { timeout: 120000 });
  await page.evaluate(() => { window.GamaTallaLeerCaptura.ajustes.antesDeEntregar = null; window.__soltarLectura(); });
}
export { importador };
