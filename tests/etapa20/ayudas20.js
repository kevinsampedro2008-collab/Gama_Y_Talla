/* Etapa 20 · Utilidades de las pruebas del importador: pegar varias publicaciones, perfiles de proveedor
 * y borradores locales. SOLO LOCAL.
 *
 * Reutilizan las de las etapas 15–16: el Supabase LOCAL (entorno() se niega si la API no está en
 * 127.0.0.1), usuarios @gamaytalla.test y datos FICTICIOS que se borran al terminar. Se ejecutan contra
 * el entorno aislado (`node scripts/entorno-local.mjs`, puerto 8770): SITIO=http://127.0.0.1:8770. La
 * configuración del panel la inyecta configurarPanel; los config.js reales no se usan.
 *
 * Todos los productos de estas pruebas tienen un modelo que termina en « P20».
 */
import { expect, chromium } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { servicio, borrarCatalogo, configurarPanel, ingresar, objetosDe, borrarObjetos } from '../etapa16/ayudas-catalogo.js';

export * from '../etapa16/ayudas-catalogo.js';

export const CAPTURAS20 = path.join(os.tmpdir(), 'gama-talla-20-capturas');
export const FOTOS20 = path.join(os.tmpdir(), 'gama-talla-20-fotos');
export const MENSAJE = 'Pega aquí el mensaje de WhatsApp';
export const PEGADO = 'Pega aquí los mensajes de WhatsApp';
export const TELEFONO = '+57 3000000000';

// Los cuatro mensajes de referencia (los de las etapas 18 y 19), con modelos ficticios « P20».
export const REEBOK = `REEBOK PRINCENSA P20 💰$105.000 DAMA 👸 Y CABALLERO 🤴 TODAS LAS TALLAS🔥\n\nDinos y te ayudamos sin falta\n👉 ${TELEFONO}`;
export const NIKE = `NIKE 7 CAMARAS P20⚠️NUMERACION DAMA💥$125.000\n📦📦DISPONIBLE $115.000\n\n🤝 Aparta la tuya pues 👉🏼 ${TELEFONO}`;
export const ON = `🌟ON CLOUD REMIX P20🌟\n💸$115.000💸\nEUR 36 AL 44\n\n🛒 Mándanos tu pedido: ${TELEFONO}`;
export const NB = `RECARGA 🔥🔥\nNew Balance 603 P20 🇺🇸\nHombre $115.000 🔥\n40 al 44 Euro ✅\nTe atiendo por aquí hoy ${TELEFONO}`;

// Retira los productos y archivos de estas pruebas (modelo terminado en « P20»).
export async function limpiar20() {
  const productos = await servicio('GET', `/rest/v1/productos?select=id,nombre,variantes(id)&nombre=like.*${encodeURIComponent(' P20')}`);
  for (const p of productos) await borrarObjetos((await objetosDe(p.id)).map((o) => o.nombre));
  if (productos.length) await borrarCatalogo({ productos, variantes: productos.flatMap((p) => p.variantes) });
  return productos.length;
}
export const productos20 = () => servicio('GET', `/rest/v1/productos?select=id,nombre,marca,publico,categoria,activo,ultima_operacion,variantes(id,color,precio,fotos(ruta,orden),tallas(talla,estado))&nombre=like.*${encodeURIComponent(' P20')}&order=creado_en`);

/* Fotos WebP FICTICIAS de 800 px (< 300 KB): el panel las usa tal cual, sin recomprimir, así que lo que
   se guarda es idéntico byte a byte. Se generan una vez en la carpeta temporal. */
export async function prepararFotos20(n = 4) {
  fs.mkdirSync(FOTOS20, { recursive: true });
  const rutas = Array.from({ length: n }, (_, i) => path.join(FOTOS20, `p20-${String(i + 1).padStart(2, '0')}.webp`));
  if (rutas.every((r) => fs.existsSync(r))) return rutas;
  const navegador = await chromium.launch();
  try {
    const pagina = await navegador.newPage();
    for (const [i, ruta] of rutas.entries()) {
      if (fs.existsSync(ruta)) continue;
      const bytes = await pagina.evaluate(async ([tono, texto]) => {
        const lienzo = document.createElement('canvas');
        lienzo.width = 800; lienzo.height = 600;
        const x = lienzo.getContext('2d');
        x.fillStyle = `hsl(${tono} 65% 55%)`; x.fillRect(0, 0, 800, 600);
        x.fillStyle = '#fff'; x.font = 'bold 200px sans-serif'; x.fillText(texto, 220, 380);
        const blob = await new Promise((r) => lienzo.toBlob(r, 'image/webp', 0.8));
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      }, [(i * 37) % 360, String(i + 1)]);
      fs.writeFileSync(ruta, Buffer.from(bytes));
    }
  } finally {
    await navegador.close();
  }
  return rutas;
}

/* WebKit: la captura de Playwright inserta un <style> que la CSP del panel rechaza (ver etapas 18–19):
   solo se descarta UNA aparición, en WebKit, emitida durante la captura. */
const AVISO_CAPTURA_WEBKIT = "Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' does not appear in the style-src directive of the Content Security Policy.";
export async function capturar(page, problemas, browserName, nombre) {
  fs.mkdirSync(CAPTURAS20, { recursive: true });
  const desde = problemas.length;
  await page.screenshot({ path: path.join(CAPTURAS20, nombre) });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  if (browserName !== 'webkit') return;
  const i = problemas.indexOf(AVISO_CAPTURA_WEBKIT, desde);
  if (i >= 0) problemas.splice(i, 1);
}
// WebKit informa como excepción la petición que una recarga corta: solo ESE aviso y solo durante la recarga.
export function filtrarRecarga(problemas, desde, browserName) {
  if (browserName !== 'webkit') return;
  for (let i = problemas.length - 1; i >= desde; i -= 1) {
    if (/^EXCEPCIÓN: .*127\.0\.0\.1:54321\/.* due to access control checks\.$/.test(problemas[i])) problemas.splice(i, 1);
  }
}

export function vigilar(page) {
  const problemas = [];
  page.on('pageerror', (e) => problemas.push(`EXCEPCIÓN: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problemas.push(m.text()); });
  return problemas;
}
export const importador = (page) => page.locator('#importador');
/* Etapa 24: el lote muestra UNA ficha (la activa). `ficha(page, n)` es la n-ésima (desde 0) por su número: si no es la
   activa, `seguirLasVistas` la activa desde el pie («Ficha k» o «Más fichas») antes de usarla. `fichas(page)` son
   las montadas (la activa); para contar las del lote, `totalFichas`. */
export const ficha = (page, n) => importador(page).locator(`.importador-ficha[data-numero="${n + 1}"]`);
export const color = (f, n) => f.locator('.importador-color').nth(n);
export const fichas = (page) => importador(page).locator('.importador-ficha');
export const totalFichas = (page) => page.evaluate(() => Number(document.querySelector('#importador #imp-fichas')?.dataset.total || 0));
// Activa la ficha k (1…) desde el pie de «Lote». false si no hay navegación (una sola ficha) o no existe.
export async function activarFicha(page, k) {
  await irAVista(page, 'lote');
  const ok = await page.evaluate((k) => {
    const nav = document.getElementById('importador-fichas-nav');
    if (!nav || nav.hidden) return false;
    const buscar = () => [...nav.querySelectorAll('[data-imp="ficha-activa"]')].find((b) => /^Ficha (\d+) ·/.exec(b.getAttribute('aria-label') || b.textContent)?.[1] === String(k));
    let b = buscar();
    if (!b) { document.getElementById('importador-fichas-mas')?.click(); b = buscar(); }
    if (!b) return false;
    b.click();
    return true;
  }, k);
  if (ok) await expect(importador(page).locator(`.importador-ficha[data-numero="${k}"]`)).toHaveCount(1);
  return ok;
}
// Activa la ficha cuyo botón de «Más fichas» coincide con `nombre` (texto o expresión: «Ficha 38 ·», el modelo…).
export async function irAFicha(page, nombre) {
  await irAVista(page, 'lote');
  const nav = importador(page).locator('#importador-fichas-nav');
  if (!(await nav.isVisible())) return;
  const lista = nav.locator('#importador-fichas-lista');
  if (!(await lista.isVisible())) await nav.locator('#importador-fichas-mas').click();
  await lista.getByRole('button', { name: nombre }).first().click();
}
export const radioPublico = (f, nombre) => f.getByRole('group', { name: /^Público en la tienda/ }).getByRole('radio', { name: nombre, exact: true });
export const estadoLocal = (page) => importador(page).locator('#importador-local-estado');

export async function entrarAlPanel(page, usuario, { seguirVistas = true } = {}) {
  const problemas = vigilar(page);
  if (seguirVistas) seguirLasVistas(page); // rediseño: ver `seguirLasVistas`


  await configurarPanel(page);
  await page.goto(`${process.env.SITIO || 'http://127.0.0.1:8770'}/admin/`);
  await ingresar(page, usuario);
  await expect(page.getByRole('heading', { name: 'Catálogo', exact: true })).toBeVisible();
  await expect(page.locator('#tablero')).not.toHaveAttribute('aria-busy', 'true');
  return problemas;
}
/* Rediseño: el importador tiene vistas (Importar · Revisar · Lote · Novedades). Va a una vista si hay un lote a la vista. */
export async function irAVista(page, nombre) {
  const b = importador(page).locator(`#importador-nav-${nombre}`);
  if (!(await b.isVisible().catch(() => false))) return;
  if ((await b.getAttribute('aria-current')) !== 'page') await b.click();
  await expect(importador(page)).toHaveAttribute('data-vista', nombre);
}
/* Rediseño: las vistas del importador (Importar · Revisar · Lote · Novedades) muestran una zona a la vez, y lo que está en
   una vista oculta no se ve por rol ni por etiqueta. Las pruebas anteriores al rediseño actúan sobre fichas, revisiones y
   novedades sin cambiar de vista: con `seguirLasVistas(page)` (lo activa `entrarAlPanel`) cada acción o comprobación
   sobre un elemento del importador pasa antes a la vista que lo contiene, como haría quien usa el panel. No cambia qué
   se comprueba. Las pruebas del rediseño lo desactivan (`dejarDeSeguirLasVistas`): comprueban a qué vista lleva cada
   recorrido. */
const VISTA_DE_SECCION = {
  'imp-entrada': 'importar', 'imp-revisar-vacio': 'revisar', 'imp-pegado': 'revisar', 'imp-chat': 'revisar', 'imp-pdf': 'revisar',
  'imp-lote-inicio': 'lote', 'imp-ajustes': 'lote', 'imp-reparto': 'lote', 'imp-fichas': 'lote', 'imp-fichas-zona': 'lote', 'imp-novedades': 'novedades'
};
// Pasa a la vista que contiene el elemento y lo devuelve. Si no se encuentra en la vista actual (tras un momento, por si
// está apareciendo), prueba las demás (Novedades solo si ya está abierta: abrirla compara con el inventario).
// mostrar: false para lo que no necesita verse (un recuento, un texto, un valor): si ya se encuentra, no cambia de vista.
export async function verEn(locator, { timeout = 15000, mostrar = true } = {}) {
  const page = locator.page();
  const seccionDe = async () => {
    try {
      if (!(await locator.count())) return null;
      return await locator.first().evaluate((n) => {
        const s = n.closest('#importador-cuerpo > *');
        if (!s) return ''; // cabecera, pie, lista de borradores…
        return s.classList.contains('importador-agregar') ? 'imp-fichas' : s.id;
      });
    } catch { return null; }
  };
  const inicio = Date.now();
  let recorrido = false; // etapa 24: las fichas del lote se recorren una sola vez por búsqueda
  for (;;) {
    const seccion = await seccionDe();
    if (seccion !== null) {
      const vista = VISTA_DE_SECCION[seccion];
      if (vista && mostrar) await irAVista(page, vista);
      return locator;
    }
    if (Date.now() - inicio > timeout) return locator; // que la acción o la comprobación digan qué falta
    // Etapa 24: un elemento de otra ficha (no la activa). Con su número, se activa esa; sin él (un filtro por modelo o por
    // contenido), se prueban las fichas del lote una vez.
    const sel = String(/** @type {any} */ (locator)._selector);
    if (sel.includes('importador-ficha') && Date.now() - inicio > 300) {
      const k = Number((/data-numero=\\?"(\d+)/.exec(sel) || /\^Ficha (\d+) ·/.exec(sel) || [])[1] || 0);
      // Solo si esa ficha NO está montada (si ya es la activa, el elemento aún no existe: no se cambia nada aquí).
      const montada = k ? await page.evaluate((k) => Boolean(document.querySelector(`#importador .importador-ficha[data-numero="${k}"]`)), k).catch(() => true) : false;
      if (k && !montada) { if (await activarFicha(page, k).catch(() => false)) continue; }
      else if (!k && !recorrido && !recorridas.has(page) && (await totalFichas(page).catch(() => 0)) > 1) {
        recorrido = true; // una vez por búsqueda
        recorridas.add(page);
        try {
          const total = await totalFichas(page);
          for (let j = 1; j <= Math.min(total, 80); j += 1) {
            if (!(await activarFicha(page, j).catch(() => false))) break;
            if ((await seccionDe()) !== null) return locator;
          }
        } finally { recorridas.delete(page); }
      }
    }
    const actual = await importador(page).getAttribute('data-vista').catch(() => null);
    if (actual && Date.now() - inicio > 600) {
      const otras = ['revisar', 'lote', 'importar'];
      if (await importador(page).locator('#imp-novedades').count()) otras.push('novedades');
      for (const v of otras.filter((x) => x !== actual)) {
        await irAVista(page, v);
        if ((await seccionDe()) !== null) return locator;
      }
      await irAVista(page, actual);
      await page.waitForTimeout(800);
    } else await page.waitForTimeout(150);
  }
}
const seguidas = new WeakSet();
const recorridas = new WeakSet(); // páginas recorriendo las fichas (una vez por búsqueda)
let buscandoVista = false; // la propia búsqueda (clics en las vistas) no vuelve a buscar
// Acciones (piden ver el elemento) y lecturas que lo esperan (basta con encontrarlo). `count`, `all` e `isVisible`
// responden al momento y no se tocan.
const ACCIONES = ['click', 'dblclick', 'check', 'uncheck', 'setChecked', 'fill', 'press', 'pressSequentially', 'type', 'selectOption', 'setInputFiles', 'focus', 'hover', 'tap', 'scrollIntoViewIfNeeded', 'dispatchEvent'];
// Etapa 24: lecturas que responden al momento (no esperan) sobre una ficha por su número: si esa ficha no es la activa,
// se activa antes (sin esperar a nada más). Una ficha que no existe sigue dando 0 / [].
const AL_MOMENTO = ['count', 'evaluateAll', 'allTextContents', 'allInnerTexts'];
async function activarSiHaceFalta(locator) {
  const k = Number((/data-numero=\\?"(\d+)/.exec(String(/** @type {any} */ (locator)._selector)) || [])[1] || 0);
  if (!k) return;
  const page = locator.page();
  const montada = await page.evaluate((k) => Boolean(document.querySelector(`#importador .importador-ficha[data-numero="${k}"]`)), k).catch(() => true);
  if (montada) return;
  buscandoVista = true;
  try { await activarFicha(page, k).catch(() => false); } finally { buscandoVista = false; }
}
const LECTURAS = ['evaluate', 'textContent', 'innerText', 'innerHTML', 'inputValue', 'getAttribute', 'isChecked'];
// Comprobaciones de ausencia y del foco: no se cambia de vista (cambiarla alteraría lo que comprueban). Las demás
// buscan el elemento; solo «visible» y «en pantalla» piden además verlo.
const SIN_VISTA = /^to\.be\.(hidden|attached|detached|focused)/;
const esAusencia = (expresion, o) => SIN_VISTA.test(expresion)
  || (expresion === 'to.be.visible' && o?.isNot)
  || (expresion === 'to.have.count' && (o?.isNot || !(o?.expectedNumber > 0)));
const pideVerlo = (expresion) => expresion === 'to.be.visible' || expresion === 'to.be.in.viewport';
function delImportador(locator) {
  return seguidas.has(locator.page()) && !buscandoVista && String(/** @type {any} */ (locator)._selector).includes('#importador');
}
async function conVista(locator, timeout, mostrar) {
  buscandoVista = true;
  try { await verEn(locator, { timeout, mostrar }); } finally { buscandoVista = false; }
}
export function seguirLasVistas(page) {
  seguidas.add(page);
  const proto = Object.getPrototypeOf(page.locator('body'));
  if (proto.__sigueLasVistas) return;
  proto.__sigueLasVistas = true;
  for (const m of AL_MOMENTO) {
    const original = proto[m];
    proto[m] = async function (...args) {
      if (delImportador(this)) await activarSiHaceFalta(this);
      return original.apply(this, args);
    };
  }
  for (const m of [...ACCIONES, ...LECTURAS]) {

    const original = proto[m];
    const mostrar = ACCIONES.includes(m);
    proto[m] = async function (...args) {
      if (delImportador(this)) await conVista(this, 15000, mostrar);
      return original.apply(this, args);
    };
  }
  const esperar = proto._expect; // lo usan las comprobaciones `expect(locator)…` de Playwright
  proto._expect = async function (expresion, opciones) {
    if (!esAusencia(expresion, opciones) && delImportador(this)) await conVista(this, opciones?.timeout || 5000, pideVerlo(expresion));
    return esperar.call(this, expresion, opciones);
  };

}
export function dejarDeSeguirLasVistas(page) { seguidas.delete(page); }

/* Abre el importador. Se abre en «Importar» (el inicio); estas pruebas trabajan sobre las fichas, así que pasan a «Lote»
   (la apertura en sí la comprueban las pruebas del rediseño, sin esta ayuda). */
export async function abrirImportador(page) {
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  await expect(importador(page)).toBeVisible();
  await irAVista(page, 'lote');
}
export async function recargar(page, problemas, browserName) {
  const desde = problemas.length;
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Catálogo', exact: true })).toBeVisible();
  await expect(page.locator('#tablero')).not.toHaveAttribute('aria-busy', 'true');
  filtrarRecarga(problemas, desde, browserName);
}
// Espera a que el borrador local esté al día («Guardado en este navegador»).
export async function esperarGuardadoLocal(page) {
  await expect(estadoLocal(page)).toContainText('Guardado en este navegador', { timeout: 15000 });
}
// Pega varios mensajes juntos, revisa la separación y devuelve la sección.
export async function pegarVarias(page, textoPegado) {
  await irAVista(page, 'importar');
  await importador(page).getByRole('button', { name: 'Pegar varias publicaciones' }).click();
  const s = importador(page).locator('#imp-pegado');
  await s.getByLabel(PEGADO).fill(textoPegado);
  await s.getByRole('button', { name: 'Revisar la separación' }).click();
  await expect(s.locator('#imp-pegado-resumen')).toBeVisible();
  return s;
}
