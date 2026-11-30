// @ts-check
/* Etapa 24 · Correcciones de «Sugerir colores»: tres defectos del asistente, con pruebas deterministas.
 *  1. Una lectura fallida de la memoria NO permite sustituir lo que no se pudo revisar (y un cambio entre la revisión y
 *     la escritura es un conflicto que se resuelve expresamente).
 *  2. Una propuesta queda ligada al lote, ámbito y proveedor con que se obtuvo: al cambiar de proveedor (o al Perfil
 *     general), ni se aplica ni se recuerda bajo el nuevo; tampoco una lectura, un análisis o una escritura retenidos.
 *  3. Aplicar, elegir y contar respetan el alcance ACTUAL («Solo la ficha actual» / «Las fichas que elijas»).
 *
 * Qué se prueba aquí (y qué no):
 *  - El FLUJO del asistente es el módulo real (sugerir-colores.js) con un contexto de importador simulado: lote, ficha
 *    activa, proveedor, mensaje y analizador los controla la prueba (respuestas simuladas, sin fotos reales).
 *  - El ALMACENAMIENTO es el real: IndexedDB del navegador a través de borradores.js (leer, añadir, confirmar).
 *  - La PRECISIÓN del analizador con fotos reales NO se prueba aquí.
 * Firmes (expect) las comprobaciones de COMPORTAMIENTO (memoria guardada, nombres del borrador, propuestas aplicables);
 * blandas (expect.soft) las de texto: así, contra la entrega anterior, cada prueba se corta en el defecto, no en una
 * frase nueva (las blandas fallidas se anotan igualmente).
 * Un ámbito propio por prueba: no toca lotes, inventario ni Supabase (solo se entra al panel de 8770 con un usuario
 * ficticio local para cargar los módulos).
 */
import { test, expect } from '@playwright/test';
import { crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel } from './ayudas24.js';

test.setTimeout(120000);
let admin;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24c-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); });
test.afterAll(async () => { await quitarAdmin(admin.id); await borrarUsuario(admin.id); });

const H1 = 'a'.repeat(64);
const H2 = 'b'.repeat(64);
const H3 = 'c'.repeat(64);
const A = 'perfil:proveedor-a';
const B = 'perfil:proveedor-b';

/* Monta el asistente con un contexto simulado. fichas: [{ etiqueta, colores: [{ mensaje, huella }] }]. Deja en
   window.P24: el asistente (sug), el estado que la prueba cambia (proveedor, activa) y utilidades de memoria. */
async function montar(page, { fichas, proveedor = '' }) {
  await page.evaluate(({ fichas, proveedor }) => {
    const w = /** @type {any} */ (window);
    const S = w.GamaTallaSugerirColores;
    const real = w.GamaTallaBorradores;
    w.P24?.contenedor?.remove();
    const nodo = (etiqueta, clase, texto) => { const n = document.createElement(etiqueta); if (clase) n.className = clase; if (texto !== undefined && texto !== null) n.textContent = texto; return n; };
    const boton = (texto, accion, clase, datos = {}) => { const b = nodo('button', clase, texto); b.type = 'button'; b.dataset.imp = accion; Object.assign(b.dataset, datos); return b; };
    const lote = {
      fichas: fichas.map((f, i) => ({
        clave: `f${i + 1}`, etiqueta: f.etiqueta || `MODELO ${i + 1}`, estado: 'pendiente',
        colores: f.colores.map((c, j) => ({
          clave: `f${i + 1}c${j + 1}`, color: '', texto: '', mensaje: c.mensaje || '', muestra: '', editados: new Set(), revisar: new Set(['color']),
          fotos: c.huella ? [{ clave: `foto-${i + 1}-${j + 1}`, estado: 'lista', identidad: { exacta: c.huella }, vistaPrevia: '', blob: null }] : []
        }))
      }))
    };
    const nombres = { 'perfil:proveedor-a': 'Proveedor A', 'perfil:proveedor-b': 'Proveedor B' };
    const P = {
      lote, proveedor, activa: 0, ambito: `prueba-sugerir|${Math.random().toString(36).slice(2)}`,
      // El almacén que usa el asistente: el real, o uno que falla o retiene, según la prueba.
      almacen: real, real,
      contenedor: nodo('div'),
      cambios: 0
    };
    const ctx = {
      $: (s) => document.querySelector(s), nodo, boton, mayus: (t) => String(t).toUpperCase(), pestana: 'prueba',
      lote: () => P.lote, fichaActiva: () => P.lote.fichas[P.activa], numero: (f) => P.lote.fichas.indexOf(f) + 1, etiquetaFicha: (f) => f.etiqueta,
      editable: (f) => f.estado !== 'guardada',
      colorDe: (clave) => { for (const f of P.lote.fichas) for (const c of f.colores) if (c.clave === clave) return { ficha: f, color: c }; return null; },
      colorDelMensaje: (f, c) => c.mensaje, proveedor: () => P.proveedor, nombreProveedor: (id) => nombres[id] || id,
      almacen: () => P.almacen, almacenOk: () => true, ambito: () => P.ambito,
      repintarFicha: () => {}, programarGuardado: () => { P.cambios += 1; }, alRecordar: () => {}
    };
    P.sug = S.crear(ctx);
    // Como en importador.js: los clics «sug-*» y lo que se escribe o marca dentro se reparten al asistente.
    P.contenedor.addEventListener("click", (e) => { const b = /** @type {HTMLElement} */ (e.target).closest("[data-imp]"); if (b && b.dataset.imp.startsWith("sug-")) P.sug.alClic(b.dataset.imp, b); });
    P.contenedor.addEventListener("input", (e) => P.sug.alEscribir(e.target));
    P.contenedor.addEventListener("change", (e) => P.sug.alEscribir(e.target));
    document.body.append(P.contenedor);
    P.contenedor.append(P.sug.pintar());
    P.sug.alAlternar({ id: 'imp-sugerir', open: true });
    // Utilidades de la prueba.
    P.memoria = async () => (await real.leerColores(P.ambito)).map((r) => `${r.proveedor === 'perfil:proveedor-a' ? 'A' : 'B'}:${r.exacta.slice(0, 1)}:${r.nombre}`).sort();
    P.recordar = (lista) => real.guardarColores(P.ambito, { poner: lista.map(([p, h, n]) => S.recuerdoLimpio({ proveedor: p, exacta: h, nombre: n })) });
    P.colores = () => P.lote.fichas.map((f) => f.colores.map((c) => c.color));
    P.clic = (accion, datos = {}) => { const b = document.createElement('button'); Object.assign(b.dataset, datos); P.sug.alClic(accion, b); };
    P.marcar = (datos, checked) => P.sug.alEscribir({ dataset: datos, checked, value: datos.value || '' });
    // Analizador simulado: sin propuesta (las fotos de estas pruebas no son reales).
    S.ajustes.analizar = async () => ({ estado: 'dudoso', motivo: 'Sin analizar en esta prueba.' });
    w.P24 = P;
  }, { fichas, proveedor });
}
const sug = (page) => page.locator('#imp-sugerir');
const aviso = (page) => sug(page).locator('#imp-sugerir-aviso');
const filaDe = (page, clave) => sug(page).locator(`#imp-sugerir-${clave}`);
const aplicarB = (page) => sug(page).locator('#imp-sugerir-aplicar');
const P = (page, fn, arg) => page.evaluate(fn, arg);
async function buscar(page) {
  await P(page, () => /** @type {any} */ (window).P24.clic('sug-buscar'));
  await expect(aviso(page)).toContainText(/Búsqueda terminada|cambiaron durante la búsqueda/, { timeout: 15000 });
}
async function aplicar(page) {
  await P(page, () => { const w = /** @type {any} */ (window); w.P24.avisoAntes = document.getElementById('imp-sugerir-aviso')?.textContent || ''; w.P24.clic('sug-aplicar'); });
  await expect.poll(() => P(page, () => document.getElementById('imp-sugerir-aviso')?.textContent !== /** @type {any} */ (window).P24.avisoAntes)).toBe(true);
}
const memoria = (page) => P(page, () => /** @type {any} */ (window).P24.memoria());
const colores = (page) => P(page, () => /** @type {any} */ (window).P24.colores());
const cambiarProveedor = (page, p) => P(page, (p) => { const w = /** @type {any} */ (window); w.P24.proveedor = p; w.P24.sug.repintar(); }, p);

test.beforeEach(async ({ page }) => { await entrarAlPanel(page, admin, { seguirVistas: false }); });

test('1 · lectura fallida: aplicar cambia el borrador pero NO sustituye «AZUL» (que no se pudo leer); al recuperar la lectura, el conflicto se resuelve expresamente', async ({ page }) => {
  await montar(page, { fichas: [{ colores: [{ mensaje: 'rojo', huella: H1 }] }], proveedor: A });
  await P(page, () => /** @type {any} */ (window).P24.recordar([['perfil:proveedor-a', 'a'.repeat(64), 'AZUL']]));
  expect(await memoria(page)).toEqual(['A:a:AZUL']);
  // La lectura falla.
  await P(page, () => { const w = /** @type {any} */ (window); w.P24.almacen = { ...w.P24.real, leerColores: async () => { throw new DOMException('Lectura simulada fallida', 'UnknownError'); } }; });
  await buscar(page);
  await expect.soft(aviso(page)).toContainText('No pudimos leer los nombres confirmados');
  await expect(filaDe(page, 'f1c1').getByLabel('Nombre propuesto')).toHaveValue('ROJO');
  await expect.soft(filaDe(page, 'f1c1')).toContainText('si lo aplicas, cambia el borrador pero no se recuerda');
  await expect(aplicarB(page)).toHaveText('Aplicar elegidas (1)');
  await aplicar(page);
  // Dos resultados distintos, dichos por separado: aplicado al borrador; NO recordado.
  await expect.soft(aviso(page)).toContainText('Nombre aplicado a 1 color del borrador.');
  await expect.soft(aviso(page)).toContainText('1 nombre no se recordó: no pudimos leer los nombres confirmados, así que no se sustituyó ninguno.');
  await expect.soft(aviso(page)).not.toContainText('Se recuerdan');
  expect(await colores(page)).toEqual([['ROJO']]);
  expect(await memoria(page)).toEqual(['A:a:AZUL']); // «AZUL» sigue guardado
  // Se recupera la lectura: el conflicto se ve y NO se resuelve solo.
  await P(page, () => { const w = /** @type {any} */ (window); w.P24.almacen = w.P24.real; });
  await buscar(page);
  const fila = filaDe(page, 'f1c1');
  await expect.soft(fila.locator('.importador-chip')).toHaveText('Por revisar');
  await expect.soft(fila).toContainText('En la ficha está «ROJO» y con Proveedor A confirmaste antes «AZUL» para esta misma foto.');
  await expect.soft(fila.getByRole('checkbox', { name: 'Elegir' })).not.toBeChecked();
  await expect.soft(aplicarB(page)).toHaveText('Aplicar elegidas (0)');
  // Resolverlo expresamente: elegir «ROJO» y aplicar → se recuerda «ROJO» (la persona decidió) y la ficha no cambia.
  await fila.getByRole('button', { name: 'Usar «ROJO»' }).click();
  await expect(aplicarB(page)).toHaveText('Aplicar elegidas (1)');
  await aplicar(page);
  await expect(aviso(page)).toContainText('Se recuerdan para estas fotos con Proveedor A.');
  expect(await memoria(page)).toEqual(['A:a:ROJO']);
  expect(await colores(page)).toEqual([['ROJO']]);
});

test('1b · un cambio entre la revisión y la escritura (otra pestaña) es un conflicto: no se borra nada y se resuelve eligiendo', async ({ page }) => {
  await montar(page, { fichas: [{ colores: [{ mensaje: 'rojo', huella: H1 }] }], proveedor: A });
  await P(page, () => /** @type {any} */ (window).P24.recordar([['perfil:proveedor-a', 'a'.repeat(64), 'AZUL']]));
  await buscar(page);
  await expect.soft(filaDe(page, 'f1c1')).toContainText('Con Proveedor A confirmaste antes «AZUL» para esta misma foto.');
  // Otra pestaña confirma «VERDE» para la misma foto DESPUÉS de la revisión.
  await P(page, () => /** @type {any} */ (window).P24.recordar([['perfil:proveedor-a', 'a'.repeat(64), 'VERDE']]));
  await aplicar(page);
  await expect.soft(aviso(page)).toContainText('Nombre aplicado a 1 color del borrador.');
  await expect.soft(aviso(page)).toContainText('1 color no se recordó: lo confirmado para su foto cambió desde tu revisión');
  expect(await memoria(page)).toEqual(['A:a:AZUL', 'A:a:VERDE']); // nada se borró
  const fila = filaDe(page, 'f1c1');
  await expect.soft(fila.locator('.importador-chip')).toHaveText('Por revisar');
  await expect.soft(fila).toContainText('Aplicado al borrador como «ROJO», pero no se recordó');
  await expect(fila.getByRole('button', { name: 'Usar «VERDE»' })).toBeVisible();
  // Elegir expresamente sobre lo VIGENTE: ahora sí se sustituye.
  await fila.getByRole('button', { name: 'Usar «ROJO»' }).click();
  await aplicar(page);
  await expect(aviso(page)).toContainText('Se recuerdan para estas fotos con Proveedor A.');
  expect(await memoria(page)).toEqual(['A:a:ROJO']);
  // Y la comprobación va en la misma transacción que la escritura: si lo vigente no coincide, confirmarColores no
  // escribe nada (se comprueba directamente sobre el almacén real).
  const r = await P(page, async () => {
    const w = /** @type {any} */ (window);
    const S = w.GamaTallaSugerirColores;
    const poner = S.recuerdoLimpio({ proveedor: 'perfil:proveedor-a', exacta: 'a'.repeat(64), nombre: 'NEGRO' });
    return w.P24.real.confirmarColores(w.P24.ambito, { cambios: [{ grupo: 'g', poner, esperado: ['perfil:proveedor-a|' + 'a'.repeat(64) + '|AZUL'] }] });
  });
  expect(r.guardados).toEqual([]);
  expect(r.conflictos.map((k) => k.actuales.map((x) => x.nombre))).toEqual([['ROJO']]);
  expect(await memoria(page)).toEqual(['A:a:ROJO']);
});

test('2 · cambio de proveedor: lo buscado con A no se aplica ni se recuerda con B (ni con el Perfil general); la memoria de B queda intacta', async ({ page }) => {
  await montar(page, { fichas: [{ colores: [{ huella: H1 }] }], proveedor: A });
  await P(page, () => /** @type {any} */ (window).P24.recordar([['perfil:proveedor-a', 'a'.repeat(64), 'AZUL'], ['perfil:proveedor-b', 'a'.repeat(64), 'AZUL MARINO']]));
  await buscar(page);
  const fila = filaDe(page, 'f1c1');
  await expect.soft(fila).toContainText('Confirmado antes con Proveedor A para esta misma foto');
  await expect(fila.getByLabel('Nombre propuesto')).toHaveValue('AZUL');
  await expect(aplicarB(page)).toHaveText('Aplicar elegidas (1)');
  // Se cambia a B: la propuesta de A no se presenta como de B ni se puede aplicar.
  await cambiarProveedor(page, B);
  await expect.soft(fila).toContainText('Se buscó con Proveedor A; ahora es Proveedor B. No se aplica ni se recuerda hasta volver a buscar');
  await expect.soft(fila.locator('.importador-chip')).toHaveText('Por revisar');
  await expect.soft(fila.getByRole('checkbox', { name: 'Elegir' })).toBeDisabled();
  await expect.soft(aplicarB(page)).toHaveText('Aplicar elegidas (0)');
  await expect.soft(sug(page).locator('#imp-sugerir-caducas')).toContainText('Vuelve a buscar con Proveedor B.');
  // Aunque se fuerce «Aplicar», no cambia nada.
  await aplicar(page);
  await expect.soft(aviso(page)).toContainText('Sin aplicar: 1 color se buscó con otro proveedor o sesión (vuelve a buscar).');
  expect(await colores(page)).toEqual([['']]);
  expect(await memoria(page)).toEqual(['A:a:AZUL', 'B:a:AZUL MARINO']);
  // Volver a buscar con B: lo de B, dicho como de B.
  await buscar(page);
  await expect.soft(fila).toContainText('Confirmado antes con Proveedor B para esta misma foto');
  await expect(fila.getByLabel('Nombre propuesto')).toHaveValue('AZUL MARINO');
  // Al Perfil general: tampoco se aplica lo de B (ni se recordaría nada).
  await cambiarProveedor(page, '');
  await expect.soft(fila).toContainText('Se buscó con Proveedor B; ahora es el Perfil general.');
  await aplicar(page);
  await expect.soft(aviso(page)).toContainText('Sin aplicar: 1 color se buscó con otro proveedor o sesión');
  expect(await colores(page)).toEqual([['']]);
  expect(await memoria(page)).toEqual(['A:a:AZUL', 'B:a:AZUL MARINO']);
});

test('2b · lectura y análisis retenidos: si el proveedor cambia mientras tanto, la respuesta tardía no prepara ni aplica nada con el contexto viejo', async ({ page }) => {
  await montar(page, { fichas: [{ colores: [{ huella: H1 }, { huella: H2 }] }], proveedor: A });
  await P(page, () => /** @type {any} */ (window).P24.recordar([['perfil:proveedor-b', 'a'.repeat(64), 'AZUL MARINO']]));
  // Lectura retenida: se suelta después de cambiar a B.
  await P(page, () => {
    const w = /** @type {any} */ (window);
    w.P24.almacen = { ...w.P24.real, leerColores: (a) => new Promise((r) => { w.soltarLectura = () => r(w.P24.real.leerColores(a)); }) };
    w.P24.clic('sug-buscar');
  });
  await expect.poll(() => P(page, () => typeof /** @type {any} */ (window).soltarLectura)).toBe('function');
  await P(page, () => { const w = /** @type {any} */ (window); w.P24.proveedor = 'perfil:proveedor-b'; w.soltarLectura(); });
  await expect.soft(aviso(page)).toContainText('El proveedor o la sesión cambiaron durante la búsqueda: se detuvo sin aplicar nada. Vuelve a buscar con Proveedor B.');
  await expect.soft(sug(page).locator('.importador-sugerir-fila')).toHaveCount(0);
  // Análisis retenido (con A): se cambia a B antes de que responda.
  await P(page, () => {
    const w = /** @type {any} */ (window);
    w.P24.almacen = w.P24.real;
    w.P24.proveedor = 'perfil:proveedor-a';
    w.soltar = [];
    w.GamaTallaSugerirColores.ajustes.analizar = () => new Promise((r) => w.soltar.push(() => r({ estado: 'propuesta', nombre: 'VERDE', partes: [], tono: '#228833' })));
    w.P24.sug.repintar();
    w.P24.clic('sug-buscar');
  });
  await expect.poll(() => P(page, () => /** @type {any} */ (window).soltar.length)).toBe(2);
  await P(page, () => { const w = /** @type {any} */ (window); w.P24.proveedor = 'perfil:proveedor-b'; w.soltar.splice(0).forEach((f) => f()); });
  await expect.soft(aviso(page)).toContainText('cambiaron durante la búsqueda');
  for (const c of ['f1c1', 'f1c2']) {
    await expect(filaDe(page, c).getByLabel('Nombre propuesto')).toHaveValue('');
    await expect.soft(filaDe(page, c).getByRole('checkbox', { name: 'Elegir' })).toBeDisabled();
  }
  await P(page, () => /** @type {any} */ (window).P24.clic('sug-aplicar')); // nada elegible: no hace nada
  expect(await colores(page)).toEqual([['', '']]);
  expect(await memoria(page)).toEqual(['B:a:AZUL MARINO']);
  // Escritura en curso: se aplica con A y, justo después (antes de que termine de escribir), se cambia a B. Lo recordado
  // va a A (el contexto con que se revisó y aplicó); la memoria de B no se toca.
  await P(page, () => { const w = /** @type {any} */ (window); w.P24.proveedor = 'perfil:proveedor-a'; w.GamaTallaSugerirColores.ajustes.analizar = async () => ({ estado: 'dudoso', motivo: '-' }); w.P24.sug.repintar(); });
  await buscar(page);
  await P(page, () => {
    const w = /** @type {any} */ (window);
    const n = /** @type {HTMLInputElement} */ (document.getElementById('imp-sugerir-f1c1-nombre'));
    n.value = 'gris';
    w.P24.sug.alEscribir(n);
    w.P24.avisoAntes = document.getElementById('imp-sugerir-aviso')?.textContent || '';
    w.P24.clic('sug-aplicar');
    w.P24.proveedor = 'perfil:proveedor-b'; // mientras confirmarColores escribe
  });
  await expect(aviso(page)).toContainText('Se recuerdan para estas fotos con Proveedor A.');
  expect(await memoria(page)).toEqual(['A:a:GRIS', 'B:a:AZUL MARINO']);
});

test('3 · alcance: «Solo la ficha actual» aplica solo en ella; «Las fichas que elijas» respeta exactamente las elegidas; elegir todas y los recuentos siguen el mismo criterio', async ({ page }) => {
  await montar(page, { fichas: [{ colores: [{ mensaje: 'rojo', huella: H1 }] }, { colores: [{ mensaje: 'verde', huella: H2 }] }, { colores: [{ mensaje: 'azul', huella: H3 }] }] });
  // Ficha 1 (actual): buscar → su propuesta queda elegida.
  await buscar(page);
  await expect(aplicarB(page)).toHaveText('Aplicar elegidas (1)');
  // Ficha 2 (actual): buscar solo en ella. La de la ficha 1 se conserva, pero no se ve, no cuenta y no se aplica.
  await P(page, () => { const w = /** @type {any} */ (window); w.P24.activa = 1; w.P24.sug.repintar(); });
  await expect.soft(sug(page)).toContainText('Hay propuestas de 1 ficha fuera del alcance actual: se conservan, pero no se muestran ni se aplican.');
  await expect.soft(filaDe(page, 'f1c1')).toHaveCount(0);
  await expect.soft(aplicarB(page)).toHaveCount(0);
  await buscar(page);
  await expect.soft(aplicarB(page)).toHaveText('Aplicar elegidas (1)');
  // «Quitar la elección» y «Elegir todas las sugerencias» también se limitan al alcance.
  await sug(page).getByRole('button', { name: 'Quitar la elección' }).click();
  await expect.soft(aplicarB(page)).toHaveText('Aplicar elegidas (0)');
  await sug(page).getByRole('button', { name: 'Elegir todas las sugerencias' }).click();
  await expect.soft(aplicarB(page)).toHaveText('Aplicar elegidas (1)');
  await aplicar(page);
  await expect.soft(aviso(page)).toContainText('Nombre aplicado a 1 color del borrador.');
  expect(await colores(page)).toEqual([[''], ['VERDE'], ['']]);
  // «Las fichas que elijas»: las tres, buscar; después se quita la 3 del alcance y se aplica.
  await P(page, () => {
    const w = /** @type {any} */ (window);
    w.P24.marcar({ sug: 'alcance', value: 'elegidas' }, true);
    for (const f of ['f1', 'f2', 'f3']) w.P24.marcar({ sug: 'ficha', ficha: f }, true);
  });
  await expect.soft(sug(page)).toContainText('3 fichas elegidas.');
  await buscar(page);
  await expect(aplicarB(page)).toHaveText('Aplicar elegidas (2)'); // la 1 (conservada) y la 3; la 2 ya está confirmada
  await P(page, () => /** @type {any} */ (window).P24.marcar({ sug: 'ficha', ficha: 'f3' }, false));
  await expect.soft(sug(page)).toContainText('2 fichas elegidas.');
  await expect.soft(filaDe(page, 'f3c1')).toHaveCount(0);
  await expect.soft(aplicarB(page)).toHaveText('Aplicar elegidas (1)');
  await aplicar(page);
  expect(await colores(page)).toEqual([['ROJO'], ['VERDE'], ['']]);
  // La propuesta de la 3 se conservó: al volver a incluirla, sigue ahí y se puede aplicar.
  await P(page, () => /** @type {any} */ (window).P24.marcar({ sug: 'ficha', ficha: 'f3' }, true));
  await expect(filaDe(page, 'f3c1').getByLabel('Nombre propuesto')).toHaveValue('AZUL');
  await expect(aplicarB(page)).toHaveText('Aplicar elegidas (1)');
});
