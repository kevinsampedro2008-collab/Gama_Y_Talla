// @ts-check
/* Etapa 24 · Agrupación asistida de publicaciones del chat por modelo, lectura de los formatos reales («$100,000»,
 * «TALLA EUR 36 AL EUR 44», «DAMA Y CABALLERO», dirección del local) y lote grande por páginas.
 * Textos A, B y C: los del caso real reportado por Kevin (con marcas «P24» para poder limpiar). Todo lo demás, ficticio.
 * SOLO contra el entorno aislado (8770, Supabase LOCAL); aquí no se guarda nada en Supabase.
 */
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, ficha, fichas, color, limpiar24, prepararJpg, chat, nombreFoto, exportacion,
  seccion, verVista, casilla, cargarChat, avanceChat, contarEscrituras, propios, elegirProveedor, recargar, esperarGuardadoLocal, capturar24, totalFichas, irAFicha,
  abrirImportador, elegirCategoria, productos24
} from './ayudas24.js';

const SITIO = process.env.SITIO || 'http://127.0.0.1:8770';
test.setTimeout(600000);
test.use({ actionTimeout: 20000 });

// Los tres textos reales (A, B y C), con «P24» en el modelo para que la limpieza los encuentre.
const texto = (modelo, precio) => `${modelo} DAMA Y CABALLERO TALLA EUR 36 AL EUR 44\n\nPrecio al por mayor $${precio} 🔥🥵🫣\n\n👽Centro Comercial MIAMI local 48 👽`;
const A = texto('NIKE RETRO 1', '100,000');
const B = texto('NIKE JORDAN RETRO 1', '100,000');
const C = texto('NIKE JORDAN RETRO 1', '95,000');
const TALLAS = ['36', '37', '38', '39', '40', '41', '42', '43', '44'];

test.describe('lector y comparación (sin sesión)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${SITIO}/admin/`);
    await page.waitForFunction(() => Boolean(window.GamaTallaTextoProveedor && window.GamaTallaCatalogoPdf));
  });
  const leer = (page, textos) => page.evaluate((t) => t.map((x) => { const r = window.GamaTallaTextoProveedor.analizar(x); return { marca: r.marca, modelo: r.modelo, publico: r.publico, precio: r.precio, precios: r.precios, tallas: r.tallas, color: r.color, omitido: r.omitido, revisar: r.revisar }; }), textos);

  test('textos reales A, B y C: precio con coma de miles, rango EUR entero, Unisex, marca y modelo limpios, dirección fuera', async ({ page }) => {
    const [a, b, c] = await leer(page, [A, B, C]);
    expect(a).toMatchObject({ marca: 'Nike', modelo: 'RETRO 1', publico: 'unisex', precio: 100000, precios: [100000], tallas: TALLAS, color: '' });
    expect(b).toMatchObject({ marca: 'Nike', modelo: 'JORDAN RETRO 1', publico: 'unisex', precio: 100000, tallas: TALLAS });
    expect(c).toMatchObject({ marca: 'Nike', modelo: 'JORDAN RETRO 1', publico: 'unisex', precio: 95000, tallas: TALLAS });
    for (const r of [a, b, c]) {
      expect(r.omitido.direccion).toBe(1);
      expect(r.revisar).toEqual(['color']); // el color no lo dice: queda vacío y por revisar (nada se inventa)
      expect(`${r.modelo}`).not.toMatch(/\b(AL|EUR|TALLA|DAMA|CABALLERO|MIAMI|LOCAL|48)\b/i);
    }
    // El importe se lee, pero «al por mayor» es su condición: el lector de importes la conserva (no es el precio ordinario).
    const importes = await page.evaluate((t) => window.GamaTallaCatalogoPdf.leerImportes(t.split('\n')), A);
    expect(importes).toEqual([expect.objectContaining({ importe: 100000, general: false, condicion: expect.stringMatching(/POR MAYOR/) })]);
  });

  test('contrapruebas del lector: decimales, listas, separadores, varios precios, condiciones y direcciones', async ({ page }) => {
    const r = await leer(page, [
      'Reebok Club C 85 P24 tallas 40,5 y 41 $80.000',     // talla decimal con coma: no es un precio
      'Adidas Samba P24 38,39,40 $120,000',                 // lista con comas y precio con coma de miles
      'Puma Suede P24 36-37-38-39 EUR\n$1.250.000',          // puntos de miles
      'Vans Old Skool P24 EUR 38 AL 42\nPrecio 100,000',     // coma de miles SIN «$», «COP» ni «pesos»: no se adivina
      'Converse P24 36 EUR AL 40 EUR 95,000 COP',            // unidad repetida a los dos lados; COP
      'NIKE DUNK P24 TALLA 38 Y TALLA 39 $100,000 y $95,000', // dos precios: ninguno se elige solo
      'NIKE AIR MAX 90 P24 $120,000\nCentro Comercial Gran Plaza local 210',
      'NIKE AIR FORCE 1 P24 $110,000\nC.C. Unicentro, Local 5 · Bodega 12',
      'Local 48\nNIKE CORTEZ P24 $90,000'
    ]);
    expect(r[0]).toMatchObject({ precio: 80000, tallas: ['40,5', '41'] });
    expect(r[1]).toMatchObject({ precio: 120000, tallas: ['38', '39', '40'] });
    expect(r[2]).toMatchObject({ precio: 1250000, tallas: ['36', '37', '38', '39'] });
    expect(r[3]).toMatchObject({ precio: null, precios: [], tallas: ['38', '39', '40', '41', '42'] });
    expect(r[4]).toMatchObject({ precio: 95000, tallas: ['36', '37', '38', '39', '40'] });
    expect(r[5]).toMatchObject({ precio: null, precios: [100000, 95000], tallas: ['38', '39'] });
    expect(r[6]).toMatchObject({ marca: 'Nike', modelo: 'AIR MAX 90 P24', precio: 120000 });
    expect(r[7]).toMatchObject({ marca: 'Nike', modelo: 'AIR FORCE 1 P24', precio: 110000 });
    expect(r[8]).toMatchObject({ marca: 'Nike', modelo: 'CORTEZ P24', precio: 90000 });
    for (const x of r.slice(6)) expect(x.omitido.direccion).toBe(1);
    // «Nike Air Max 90» sigue siendo Nike aunque «Air» fuera un alias; «JORDAN RETRO 4» sola es Jordan.
    const [j] = await leer(page, ['JORDAN RETRO 4 P24 HOMBRE $150.000']);
    expect(j).toMatchObject({ marca: 'Jordan', modelo: 'RETRO 4 P24', publico: 'hombre' });
  });

  test('identidad de modelo: A automática, C propuesta, distintos; equivalencias por proveedor', async ({ page }) => {
    const r = await page.evaluate(() => {
      const T = window.GamaTallaTextoProveedor;
      const I = (marca, modelo, publico = 'unisex') => T.identidadModelo({ marca, modelo, publico });
      const c = (a, b) => T.compararModelos(a, b).nivel;
      const eq = T.equivalenciaLimpia({ id: 'm-1', proveedor: 'perfil:p1', principal: { marca: 'Nike', modelo: 'JORDAN RETRO 1', publico: 'unisex' }, alternativas: [{ marca: 'Nike', modelo: 'RETRO 1', publico: 'unisex' }] });
      return {
        formato: [c(I('Nike', 'RETRO 1'), I('NIKE', 'Retro-1')), c(I('Nike', 'Air Max 90'), I('Nike', 'AirMax90')), c(I('Nike', 'retro  1'), I('Nike', 'RETRO 1.'))],
        parecidos: [c(I('Nike', 'RETRO 1'), I('Nike', 'JORDAN RETRO 1')), c(I('Nike', 'Air Force 1'), I('Nike', 'Air Forse 1')), c(I('Nike', 'RETRO 1', ''), I('Nike', 'RETRO 1')), c(I('Nike', 'RETRO'), I('Nike', 'RETRO'))],
        distintos: [c(I('Nike', 'RETRO 1'), I('Nike', 'RETRO 4')), c(I('Nike', 'RETRO 1 HIGH'), I('Nike', 'RETRO 1 LOW')), c(I('Nike', 'RETRO 1 MID'), I('Nike', 'RETRO 1')),
          c(I('Nike', 'RETRO 1', 'hombre'), I('Nike', 'RETRO 1', 'dama')), c(I('Nike', 'RETRO 1', 'hombre'), I('Nike', 'RETRO 1', 'unisex')), c(I('Nike', 'Retro 1 1'), I('Nike', 'Retro 11')),
          c(I('Adidas', 'Samba'), I('Nike', 'Samba')), c(I('Adidas', 'Samba OG'), I('Adidas', 'Samba'))],
        incompletos: [I('Nike', '').incompleta, I('Nike', 'RETRO').incompleta, I('', 'RETRO 1').incompleta, I('Nike', 'RETRO 1').incompleta],
        // El precio y las tallas no forman parte de la identidad (no están en ella).
        claves: Object.keys(I('Nike', 'RETRO 1')),
        equivalencia: eq && T.segunEquivalencias(I('Nike', 'RETRO 1'), [eq])?.identidad.clave,
        sinPrincipal: T.segunEquivalencias(I('Nike', 'RETRO 4'), [eq]),
        general: T.equivalenciaLimpia({ ...eq, proveedor: 'general' }), sinAlternativas: T.equivalenciaLimpia({ ...eq, alternativas: [] })
      };
    });
    expect(r.formato).toEqual(['A', 'A', 'A']);
    expect(r.parecidos).toEqual(['C', 'C', 'C', 'C']);
    expect(r.distintos).toEqual(['', '', '', '', '', '', '', '']);
    expect(r.incompletos).toEqual([true, true, true, false]);
    expect(r.claves.some((k) => /precio|talla/i.test(k))).toBe(false);
    expect(r.equivalencia).toBe('nike|jordanretro 1|unisex');
    expect([r.sinPrincipal, r.general, r.sinAlternativas]).toEqual([null, null, null]);
  });
});

// ------------------------------------------------------------------ revisión del chat y lote
let admin;
let J;
test.describe('revisión del chat', () => {
  test.beforeAll(async () => { admin = await crearUsuario(`etapa24m-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(24); });
  test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
  test.beforeEach(async () => { await limpiar24(); });

  const D = '2026-11-23';
  const hora = (i) => { const m = 9 * 60 + i; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`; };
  const PRECIOS = ['100,000', '95,000', '98,000', '100,000', '92,000', '99,000', '97,000', '96,000'];
  /* Ocho publicaciones del mismo modelo (texto A con otro precio y otra foto; dos dicen su color), una novena con la
     MISMA foto que la primera y otro precio, una con dos fotos del mismo color, tres «NIKE JORDAN RETRO 1» (parecido),
     dos «NIKE RETRO 4» (otro modelo) y una «NIKE RETRO 1 HOMBRE» (otro público). */
  function exportacionModelos() {
    const mensajes = [];
    const archivos = {};
    let n = 7000;
    const foto = (i, j) => { const nombre = nombreFoto(n++, D, hora(i)); archivos[nombre] = J[j]; return nombre; };
    const retro = (precio, extra = '') => texto('NIKE RETRO 1 P24', precio) + extra;
    PRECIOS.forEach((p, i) => mensajes.push({ f: D, h: hora(i), t: retro(p, i === 0 ? '\nColor: Negro con blanco' : i === 1 ? '\nRojo' : ''), foto: foto(i, i) }));
    mensajes.push({ f: D, h: hora(8), t: retro('90,000'), foto: foto(8, 0) });                    // la misma foto que la primera
    mensajes.push({ f: D, h: hora(9), t: retro('94,000'), foto: [foto(9, 8), foto(9, 9)] });     // dos fotos del mismo color
    for (let i = 0; i < 3; i += 1) mensajes.push({ f: D, h: hora(10 + i), t: texto('NIKE JORDAN RETRO 1 P24', i === 2 ? '95,000' : '100,000'), foto: foto(10 + i, 10 + i) });
    for (let i = 0; i < 2; i += 1) mensajes.push({ f: D, h: hora(13 + i), t: 'NIKE RETRO 4 P24 HOMBRE TALLA 40 AL 44\n$150,000', foto: foto(13 + i, 13 + i) });
    mensajes.push({ f: D, h: hora(15), t: 'NIKE RETRO 1 P24 HOMBRE TALLA 40 AL 44\n$110,000', foto: foto(15, 15) });
    return { texto: chat(mensajes), archivos };
  }
  const modelos = (page) => seccion(page).locator('#imp-chat-modelos');
  const modelo = (page, nombre) => modelos(page).locator('.importador-chat-modelo').filter({ has: page.getByRole('heading', { level: 5, name: nombre, exact: true }) });
  const propuesta = (page) => modelos(page).locator('.importador-chat-modelo').filter({ has: page.getByRole('heading', { level: 5, name: /^¿Mismo modelo\?/ }) });
  const barra = (page) => importador(page).locator('#imp-chat-barra');
  const pub = (page, n) => seccion(page).locator('.importador-chat-grupo').filter({ has: page.getByRole('heading', { level: 4, name: new RegExp(`^Publicación ${n} ·`) }) });

  test('8 publicaciones del mismo modelo: una ficha con un color por publicación, cada una con su precio; parecidos propuestos, distintos aparte', async ({ page }) => {
    const problemas = await entrarAlPanel(page, admin);
    const e = contarEscrituras(page);
    const x = exportacionModelos();
    await cargarChat(page, exportacion('agrupacion-modelos', x.texto, x.archivos).zip);
    await verVista(page, 'Todas');
    await expect(modelos(page)).toBeVisible();
    const retro = modelo(page, 'NIKE · RETRO 1 P24 · Unisex');
    await expect(retro.locator('.importador-chat-modelo-cuenta')).toHaveText('10 publicaciones → 1 ficha con 9 colores propuestos · 10 fotos · 1 por revisar');
    await expect(retro).toContainText('Mismo modelo, marca y público');
    // Cada color con su precio y su condición (nunca el de otro); el color que dice el texto, o vacío «por revisar».
    await expect(retro.locator('.importador-chat-variante').nth(0)).toContainText('Color 1 · NEGRO CON BLANCO');
    await expect(retro.locator('.importador-chat-variante').nth(0)).toContainText('100.000 (precio al por mayor, condicionado)');
    await expect(retro.locator('.importador-chat-variante').nth(1)).toContainText('Color 2 · ROJO');
    await expect(retro.locator('.importador-chat-variante').nth(1)).toContainText('95.000');
    await expect(retro.locator('.importador-chat-variante').nth(2)).toContainText('sin nombre de color (por revisar)');
    await expect(retro.locator('.importador-chat-variante').nth(8)).toContainText('Por revisar');
    await expect(retro.locator('.importador-chat-variante').nth(8)).toContainText('misma foto que la publicación 1');
    await expect(modelo(page, 'NIKE · JORDAN RETRO 1 P24 · Unisex').locator('.importador-chat-modelo-cuenta')).toHaveText('3 publicaciones → 1 ficha con 3 colores propuestos · 3 fotos');
    await expect(modelo(page, 'NIKE · RETRO 4 P24 · Hombre').locator('.importador-chat-modelo-cuenta')).toHaveText('2 publicaciones → 1 ficha con 2 colores propuestos · 2 fotos');
    // Parecido sin confirmar: se propone (no se une); Retro 4 y el de Hombre nunca se proponen con Retro 1 Unisex.
    await expect(propuesta(page)).toHaveCount(1);
    await expect(propuesta(page).locator('h5')).toHaveText('¿Mismo modelo? «NIKE · RETRO 1 P24 · Unisex» (10 publicaciones) y «NIKE · JORDAN RETRO 1 P24 · Unisex» (3 publicaciones)');
    await expect(pub(page, 16)).not.toContainText('Agrupada por modelo');
    await capturar24(page, 'agrupacion-revision.png', '#imp-chat-modelos');

    // Selección parcial: 3 de las 10 → solo esas 3 (las otras 7 no se tocan).
    for (const n of [2, 3, 4]) await casilla(pub(page, n), 'Seleccionar').check();
    await expect(barra(page)).toContainText('3 seleccionadas · 3 listas · 0 pendientes · 0 ya incorporadas → 1 ficha nueva, 3 colores y 3 fotos');
    await importador(page).locator('#imp-chat-anadir-seleccion').click();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
    await expect(fichas(page)).toHaveCount(1);
    await expect(ficha(page, 0).locator('.importador-color')).toHaveCount(3);
    for (const n of [1, 5, 6, 7, 8]) await expect(pub(page, n)).not.toContainText('En el lote');
    // Cada color conserva su texto, su procedencia y su importe; el condicionado no se toma solo como ordinario.
    for (const [i, importe] of [[0, '95.000'], [1, '98.000'], [2, '100.000']]) {
      await expect(color(ficha(page, 0), i).getByLabel('Precio del proveedor (COP)')).toHaveValue('');
      await expect(color(ficha(page, 0), i)).toContainText(`${importe}, es condicionado (precio al por mayor)`);
    }
    // En bloque: la misma condición, cada color con SU importe (no se igualan).
    await ficha(page, 0).getByRole('button', { name: 'Usar el precio «precio al por mayor» de cada color (3)' }).click();
    for (const [i, v] of [[0, '95000'], [1, '98000'], [2, '100000']]) await expect(color(ficha(page, 0), i).getByLabel('Precio del proveedor (COP)')).toHaveValue(v);
    // Una corrección a mano se conserva al añadir el resto del modelo.
    await color(ficha(page, 0), 0).getByLabel(/^Color \(obligatorio\)/).fill('AZUL P24');
    await page.waitForTimeout(400);

    /* El resto: «Seleccionar todo» → se suman como colores a la MISMA ficha (la 2 ya abre la del modelo, está en el lote).
       Pendientes: la de la misma foto (9) y la de dos fotos sin decidir (10). */
    await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
    await expect(barra(page)).toContainText('16 seleccionadas · 11 listas · 2 pendientes · 3 ya incorporadas → 3 fichas nuevas, 11 colores y 11 fotos');
    await importador(page).locator('#imp-chat-anadir-seleccion').click();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 180000 });
    // Retro 1 Unisex (3 + 5 = 8 colores), Jordan Retro 1 (3), Retro 4 (2) y Retro 1 Hombre (1): 4 fichas.
    await expect(fichas(page)).toHaveCount(4);
    await expect(ficha(page, 0).locator('.importador-color')).toHaveCount(8);
    await expect(color(ficha(page, 0), 0).getByLabel(/^Color \(obligatorio\)/)).toHaveValue('AZUL P24');
    await expect(color(ficha(page, 0), 0).getByLabel('Precio del proveedor (COP)')).toHaveValue('95000');
    // El nuevo color de la publicación 1 lleva SU texto y su importe (100.000), sin copiar el de otra.
    // Rediseño: con más de tres colores, el color se abre para ver su formulario.
    await ficha(page, 0).getByRole('button', { name: /^Abrir el color 4,/ }).click();
    await expect(color(ficha(page, 0), 3)).toContainText('Negro con blanco');
    await expect(color(ficha(page, 0), 3).getByLabel(/^Color \(obligatorio\)/)).toHaveValue('NEGRO CON BLANCO');
    await expect(color(ficha(page, 0), 3)).toContainText('100.000, es condicionado (precio al por mayor)');
    // Pendientes: siguen seleccionadas con su motivo.
    await expect(barra(page)).toContainText('2 siguen pendientes y seleccionadas');
    await expect(pub(page, 9).locator('.importador-chat-bloqueos')).toContainText('misma foto que la publicación 1');
    await expect(pub(page, 10).locator('.importador-chat-bloqueos')).toContainText('sin clasificar');
    // Otra vista del mismo color: va a su galería (un color con 2 fotos), no crea otro color.
    // Con teclado: la barra fija de la selección puede quedar encima del botón al desplazarlo Playwright (Firefox).
    await pub(page, 10).getByRole('button', { name: 'Otra foto del mismo color' }).first().focus();
    await page.keyboard.press('Enter');
    // La misma foto con otro precio: se decide que es otro color.
    await modelo(page, 'NIKE · RETRO 1 P24 · Unisex').getByRole('button', { name: 'La publicación 9 es otro color del modelo' }).click();
    // Con un aviso a la vista, el recuento queda en el título del estado de la barra.
    await expect(barra(page).locator('#imp-chat-barra-estado')).toHaveAttribute('title', '5 seleccionadas · 2 listas · 0 pendientes · 3 ya incorporadas → 0 fichas nuevas, 2 colores y 3 fotos');
    await importador(page).locator('#imp-chat-anadir-seleccion').click();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
    await expect(fichas(page)).toHaveCount(4);
    await expect(ficha(page, 0).locator('.importador-color')).toHaveCount(10);
    // Rediseño: con más de tres colores están plegados; su fila dice cuántas fotos tiene cada uno.
    await expect(color(ficha(page, 0), 9)).toContainText('2 fotos');
    await expect(color(ficha(page, 0), 8)).toContainText('1 foto');
    await ficha(page, 0).getByRole('button', { name: /^Abrir el color 10,/ }).click();
    await expect(color(ficha(page, 0), 9).locator('.editor-foto')).toHaveCount(2);
    expect([e.guardar, e.subir]).toEqual([0, 0]);
    expect(propios(problemas).filter((l) => !/stylesheet because its hash/.test(l))).toEqual([]);
  });

  // Dos «NIKE RETRO 1» y dos «NIKE JORDAN RETRO 1» (mismo público), cada una con su foto (J[base…]).
  function exportacionParecidos(nombre, base) {
    const archivos = {};
    const mensajes = [['NIKE RETRO 1 P24', '100,000'], ['NIKE RETRO 1 P24', '98,000'], ['NIKE JORDAN RETRO 1 P24', '95,000'], ['NIKE JORDAN RETRO 1 P24', '97,000']].map(([m, p], i) => {
      const f = nombreFoto(7100 + base + i, D, hora(30 + base + i));
      archivos[f] = J[base + i];
      return { f: D, h: hora(30 + base + i), t: texto(m, p), foto: f };
    });
    return exportacion(nombre, chat(mensajes), archivos).zip;
  }
  const equivalencias = (page) => page.evaluate(async () => {
    const db = await window.GamaTallaBorradores.abrirBase();
    return new Promise((ok) => { const r = db.transaction('modelos').objectStore('modelos').getAll(); r.onsuccess = () => ok(r.result.map((x) => x.dato)); });
  });
  async function otroChat(page, zip) {
    await cargarChat(page, zip, { esperar: false });
    await seccion(page).getByRole('button', { name: 'Revisar el chat nuevo' }).click();
    await expect(seccion(page).locator('#imp-chat-resumen')).toBeVisible({ timeout: 30000 });
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
    await verVista(page, 'Todas');
  }

  test('equivalencias por proveedor: se confirma una vez, se recuerda solo para ese proveedor, se corrige y se quita', async ({ page }) => {
    const problemas = await entrarAlPanel(page, admin);
    await cargarChat(page, exportacionParecidos('equivalencia-1', 0));
    await verVista(page, 'Todas');
    // Con el Perfil general (sin proveedor) se propone, pero la unión no se recordaría.
    await expect(propuesta(page)).toHaveCount(1);
    await expect(propuesta(page)).toContainText('Con el Perfil general no hay proveedor');
    await expect(modelos(page).locator('#imp-chat-equivalencias > summary')).toHaveText('Equivalencias de nombres (sin proveedor)');
    // Con proveedor: se elige el nombre principal y se une.
    await importador(page).locator('#imp-nov-abrir').click();
    await elegirProveedor(page, 'Proveedor Uno P24');
    await expect(propuesta(page)).toContainText('se recuerda la equivalencia para el proveedor «Proveedor Uno P24»');
    await propuesta(page).getByRole('radio', { name: 'NIKE · JORDAN RETRO 1 P24 · Unisex' }).check();
    await propuesta(page).getByRole('button', { name: 'Unir: es el mismo modelo' }).click();
    await expect(barra(page)).toContainText('Equivalencia recordada para «Proveedor Uno P24»');
    const unido = modelo(page, 'NIKE · JORDAN RETRO 1 P24 · Unisex');
    await expect(unido.locator('.importador-chat-modelo-cuenta')).toHaveText('4 publicaciones → 1 ficha con 4 colores propuestos · 4 fotos');
    await expect(unido).toContainText('Unión confirmada por ti');
    await expect(unido).toContainText('publicada como «NIKE · RETRO 1 P24 · Unisex»');
    let eq = await equivalencias(page);
    expect(eq).toHaveLength(1);
    expect(eq[0]).toMatchObject({ proveedor: expect.stringMatching(/^prov|^perfil:|^p/), principal: { marca: 'Nike', modelo: 'JORDAN RETRO 1 P24', publico: 'unisex' }, alternativas: [{ marca: 'Nike', modelo: 'RETRO 1 P24', publico: 'unisex' }] });
    // Otra revisión con el mismo proveedor: se agrupa sola (B), sin volver a preguntar.
    await otroChat(page, exportacionParecidos('equivalencia-2', 4));
    await expect(modelo(page, 'NIKE · JORDAN RETRO 1 P24 · Unisex')).toContainText('Equivalencia confirmada para este proveedor');
    await expect(modelo(page, 'NIKE · JORDAN RETRO 1 P24 · Unisex').locator('.importador-chat-modelo-cuenta')).toHaveText('4 publicaciones → 1 ficha con 4 colores propuestos · 4 fotos');
    await expect(propuesta(page)).toHaveCount(0);
    // Otro proveedor: esa equivalencia no se usa (se vuelve a proponer); no se mezclan proveedores.
    await elegirProveedor(page, 'Proveedor Dos P24');
    await expect(propuesta(page)).toHaveCount(1);
    await expect(modelo(page, 'NIKE · RETRO 1 P24 · Unisex').locator('.importador-chat-modelo-cuenta')).toHaveText('2 publicaciones → 1 ficha con 2 colores propuestos · 2 fotos');
    await expect(modelos(page).locator('#imp-chat-equivalencias > summary')).toHaveText('Equivalencias de nombres de «Proveedor Dos P24» (0)');
    // Se consulta, se corrige el nombre principal y se quita.
    await elegirProveedor(page, 'Proveedor Uno P24');
    const panel = modelos(page).locator('#imp-chat-equivalencias');
    await panel.locator('summary').click();
    await expect(panel).toContainText('«NIKE · JORDAN RETRO 1 P24 · Unisex» (principal) = «NIKE · RETRO 1 P24 · Unisex»');
    await panel.getByRole('button', { name: 'Usar «NIKE · RETRO 1 P24 · Unisex» como principal' }).click();
    await expect(panel).toContainText('«NIKE · RETRO 1 P24 · Unisex» (principal) = «NIKE · JORDAN RETRO 1 P24 · Unisex»');
    await expect(modelo(page, 'NIKE · RETRO 1 P24 · Unisex')).toContainText('Equivalencia confirmada para este proveedor');
    eq = await equivalencias(page);
    expect(eq.map((x) => x.principal.modelo)).toEqual(['RETRO 1 P24']);
    await panel.getByRole('button', { name: 'Quitar la equivalencia' }).click();
    await expect(propuesta(page)).toHaveCount(1);
    expect(await equivalencias(page)).toEqual([]);
    expect(propios(problemas).filter((l) => !/stylesheet because its hash/.test(l))).toEqual([]);
  });

  test('borrador, respaldo y reimportación: las decisiones se conservan y no se repiten fichas ni colores', async ({ page, browserName }) => {
    const problemas = await entrarAlPanel(page, admin);
    const archivos = {};
    const mensajes = ['100,000', '98,000', '97,000', '96,000'].map((p, i) => { const f = nombreFoto(7200 + i, D, hora(40 + i)); archivos[f] = J[i]; return { f: D, h: hora(40 + i), t: texto('NIKE RETRO 1 P24', p), foto: f }; });
    for (const [i, p] of [[4, '95,000'], [5, '94,000']]) { const f = nombreFoto(7200 + i, D, hora(40 + i)); archivos[f] = J[i]; mensajes.push({ f: D, h: hora(40 + i), t: texto('NIKE JORDAN RETRO 1 P24', p), foto: f }); }
    const zip = exportacion('agrupacion-borrador', chat(mensajes), archivos).zip;
    await cargarChat(page, zip);
    await verVista(page, 'Todas');
    // La 4 se separa de su modelo y se confirma la unión (sin proveedor: solo para esta revisión) con nombre principal.
    await pub(page, 4).getByRole('button', { name: 'Separar de su modelo' }).click();
    await expect(pub(page, 4)).toContainText('Separada de su modelo');
    await propuesta(page).getByRole('radio', { name: 'NIKE · JORDAN RETRO 1 P24 · Unisex' }).check();
    await propuesta(page).getByRole('button', { name: 'Unir: es el mismo modelo' }).click();
    const unido = modelo(page, 'NIKE · JORDAN RETRO 1 P24 · Unisex');
    await expect(unido.locator('.importador-chat-modelo-cuenta')).toHaveText('5 publicaciones → 1 ficha con 5 colores propuestos · 5 fotos');
    // Se añaden la 1 y la 2: una ficha con el nombre principal elegido (como corrección a mano) y dos colores.
    for (const n of [1, 2]) await casilla(pub(page, n), 'Seleccionar').check();
    await importador(page).locator('#imp-chat-anadir-seleccion').click();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
    await expect(fichas(page)).toHaveCount(1);
    await expect(ficha(page, 0).getByRole('textbox', { name: /^Modelo/ })).toHaveValue('JORDAN RETRO 1 P24');
    await expect(ficha(page, 0).locator('.importador-color')).toHaveCount(2);
    await esperarGuardadoLocal(page);
    // Respaldo: lleva la revisión con sus decisiones de agrupación.
    await importador(page).locator('#importador-ver-borradores').click();
    const [descarga] = await Promise.all([page.waitForEvent('download'), importador(page).getByRole('button', { name: /^Exportar un respaldo del borrador/ }).first().click()]);
    const contenido = fs.readFileSync(await descarga.path(), 'utf8');
    expect(contenido).toMatch(/separadas[\\"]*:[[\\"]*g4[\\"]*]/);
    expect(contenido).toContain('JORDAN RETRO 1 P24');
    // Recargar: las decisiones siguen; se vuelve a elegir el ZIP y se añade el resto sin repetir nada.
    await recargar(page, problemas, browserName);
    await abrirImportador(page);
    const seguir = importador(page).getByRole('button', { name: /^Continuar el borrador/ }).first();
    if (await seguir.count()) await seguir.click();
    await cargarChat(page, zip);
    await verVista(page, 'Todas');
    await expect(pub(page, 4)).toContainText('Separada de su modelo');
    await expect(modelo(page, 'NIKE · JORDAN RETRO 1 P24 · Unisex').locator('.importador-chat-modelo-cuenta')).toHaveText('5 publicaciones → 1 ficha con 5 colores propuestos · 5 fotos · ya en la ficha 1');
    await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
    await expect(barra(page)).toContainText('6 seleccionadas · 4 listas · 0 pendientes · 2 ya incorporadas → 1 ficha nueva, 4 colores y 4 fotos');
    await importador(page).locator('#imp-chat-anadir-seleccion').click();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
    await expect(fichas(page)).toHaveCount(2);
    await expect(ficha(page, 0).locator('.importador-color')).toHaveCount(5);
    await expect(ficha(page, 1).getByRole('textbox', { name: /^Modelo/ })).toHaveValue('RETRO 1 P24');
    // Reimportar la misma exportación: nada nuevo; ni fichas ni colores repetidos.
    await cargarChat(page, zip);
    await barra(page).getByRole('button', { name: 'Quitar selección' }).click();
    await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
    await expect(barra(page)).toContainText(/0 listas · 0 pendientes · 6 ya incorporadas/);
    await expect(fichas(page)).toHaveCount(2);
    await expect(ficha(page, 0).locator('.importador-color')).toHaveCount(5);
    expect(propios(problemas).filter((l) => !/stylesheet because its hash/.test(l))).toEqual([]);
  });

  test('inventario reconocido: la publicación con su foto relacionada no se agrupa ni se crea otra vez; el resto sí se agrupa', async ({ page }) => {
    const problemas = await entrarAlPanel(page, admin);
    const e = contarEscrituras(page);
    const simple = (p) => `NIKE RETRO 1 P24 DAMA Y CABALLERO TALLA EUR 36 AL EUR 44\nPrecio $${p}`;
    const f0 = nombreFoto(7300, D, hora(50));
    await cargarChat(page, exportacion('agrupacion-inventario-1', chat([{ f: D, h: hora(50), t: simple('100,000'), foto: f0 }]), { [f0]: J[6] }).zip);
    await verVista(page, 'Todas');
    await casilla(pub(page, 1), 'Incluir en el lote').check();
    await importador(page).locator('#imp-chat-anadir').click();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 60000 });
    const f = ficha(page, 0);
    await color(f, 0).getByRole('textbox', { name: /^Color/ }).fill('GRIS');
    await elegirCategoria(f, 'URBANAS');
    await color(f, 0).getByLabel(/^Precio de venta/).fill('150000');
    await importador(page).locator('#imp-nov-abrir').click();
    await elegirProveedor(page, 'Proveedor P24');
    await color(f, 0).getByRole('button', { name: 'Confirmar y recordar esta relación' }).click();
    await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
    await expect(f.locator('.importador-estado')).toContainText(/Guardada oculta · GT-/, { timeout: 60000 });
    expect((await productos24()).length).toBe(1);
    // Otro lote: tres publicaciones del mismo modelo; la primera trae la foto ya relacionada con el inventario.
    await importador(page).locator('#importador-ver-borradores').click();
    await importador(page).locator('#imp-borrador-nuevo').click();
    const archivos = {};
    const mensajes = [[6, '95,000'], [7, '97,000'], [8, '96,000']].map(([j, p], i) => { const n = nombreFoto(7310 + i, D, hora(55 + i)); archivos[n] = J[j]; return { f: D, h: hora(55 + i), t: simple(p), foto: n }; });
    await cargarChat(page, exportacion('agrupacion-inventario-2', chat(mensajes), archivos).zip);
    await importador(page).locator('#imp-nov-abrir').click();
    await elegirProveedor(page, 'Proveedor P24');
    await verVista(page, 'Todas');
    await expect(pub(page, 1)).toContainText('No se agrupa por modelo: su foto ya está relacionada con tu inventario');
    await expect(pub(page, 1)).toContainText('En tu inventario: NIKE RETRO 1 P24 · GRIS');
    await expect(modelo(page, 'NIKE · RETRO 1 P24 · Unisex').locator('.importador-chat-modelo-cuenta')).toHaveText('2 publicaciones → 1 ficha con 2 colores propuestos · 2 fotos');
    await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
    await importador(page).locator('#imp-chat-anadir-seleccion').click();
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 120000 });
    // Una ficha nueva con 2 colores y la reconocida, que se resuelve en Novedades (no se crea otra zapatilla).
    await expect(fichas(page)).toHaveCount(2);
    const conDos = importador(page).locator('.importador-ficha').filter({ has: page.locator('.importador-color:nth-of-type(2)') });
    await expect(conDos).toHaveCount(1);
    await expect(importador(page).locator('.importador-nov-ficha')).toHaveCount(1);
    await expect(importador(page).locator('.importador-nov-ficha')).toContainText('Corresponde a NIKE RETRO 1 P24 · GRIS');
    expect((await productos24()).length).toBe(1);
    expect([e.guardar, e.subir]).toEqual([1, 1]);
    expect(propios(problemas).filter((l) => !/stylesheet because its hash/.test(l))).toEqual([]);
  });

  test('lote grande por páginas: lo escrito se conserva, un error lleva a su ficha y la ventana responde durante la incorporación', async ({ page }) => {
    const problemas = await entrarAlPanel(page, admin);
    const e = contarEscrituras(page);
    const archivos = {};
    const mensajes = Array.from({ length: 40 }, (_, i) => { const n = nombreFoto(7400 + i, D, hora(60 + i)); archivos[n] = J[i % 24]; return { f: D, h: hora(60 + i), t: `NIKE PAGINA${i + 1} P24 HOMBRE TALLA 40 AL 44\n$${100 + i},000`, foto: n }; });
    await cargarChat(page, exportacion('agrupacion-paginas', chat(mensajes), archivos).zip);
    await verVista(page, 'Todas');
    await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
    await importador(page).locator('#imp-chat-anadir-seleccion').click();
    // Mientras las fotos se optimizan, la ventana responde: cambiar de página y escribir.
    await expect(avanceChat(page)).toBeVisible();
    const t = Date.now();
    await importador(page).locator('#imp-pagina-siguiente').click();
    await expect(importador(page).locator('#imp-paginas-estado')).toHaveText('Fichas 13–24 de 40 · página 2 de 4');
    const respuesta = Date.now() - t;
    expect(respuesta).toBeLessThan(5000);
    await expect(avanceChat(page)).toBeVisible(); // seguía incorporando
    await ficha(page, 0).getByRole('textbox', { name: /^Modelo/ }).fill('PAGINA13 EDITADA P24');
    await importador(page).locator('#imp-pagina-anterior').click();
    await importador(page).locator('#imp-pagina-siguiente').click();
    await expect(ficha(page, 0).getByRole('textbox', { name: /^Modelo/ })).toHaveValue('PAGINA13 EDITADA P24');
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 240000 });
    expect(await totalFichas(page)).toBe(40);
    await expect(fichas(page)).toHaveCount(12);
    await expect(ficha(page, 0).getByRole('textbox', { name: /^Modelo/ })).toHaveValue('PAGINA13 EDITADA P24');
    // Guardar valida TODO el lote (también lo no pintado): el primer error lleva a su página y su campo.
    await importador(page).locator('#imp-pagina-siguiente').click();
    await expect(importador(page).locator('#imp-paginas-estado')).toHaveText('Fichas 25–36 de 40 · página 3 de 4');
    await importador(page).getByRole('button', { name: /^Guardar lote como oculto/ }).click();
    await expect(importador(page).locator('#imp-paginas-estado')).toHaveText('Fichas 1–12 de 40 · página 1 de 4');
    await expect.poll(() => page.evaluate(() => document.activeElement?.closest('.importador-ficha')?.querySelector('h3')?.textContent || '')).toMatch(/^Ficha 1 ·/);
    await expect(importador(page).locator('#imp-indice > summary')).toHaveText('Todas las fichas (40) · 40 con errores');
    await irAFicha(page, /^Ficha 38 ·/);
    await expect(importador(page).locator('#imp-paginas-estado')).toHaveText('Fichas 37–40 de 40 · página 4 de 4');
    await expect(importador(page).locator('.importador-ficha').filter({ has: page.getByRole('heading', { level: 3, name: /^Ficha 38 ·/ }) }).locator('.importador-errores')).toBeVisible();
    expect([e.guardar, e.subir]).toEqual([0, 0]);
    expect(propios(problemas).filter((l) => !/stylesheet because its hash/.test(l))).toEqual([]);
  });
});
