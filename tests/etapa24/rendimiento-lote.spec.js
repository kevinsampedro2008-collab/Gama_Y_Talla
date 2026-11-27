// @ts-check
/* Etapa 24 · Medición de «Seleccionar todo → Añadir seleccionadas listas» con lotes grandes (mismos ejemplos antes y
 * después del cambio). Separa: preparación de los datos (inicio → datos), pintado (datos → pintado) y fotos (pintado
 * → fotos), con las marcas performance.mark «gama-talla-anadir-*». Además: bloqueo más largo del hilo principal (un
 * temporizador cada 16 ms anota los huecos) y lo que tarda la página en responder durante la incorporación.
 * Escribe las cifras en la consola («MEDIDA {…}») y, con MEDIDAS=<archivo>, las añade a ese archivo (JSON por línea).
 * SOLO contra el entorno aislado (8770 o una copia en 8771, Supabase LOCAL); aquí no se guarda nada en Supabase.
 */
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, importador, fichas, limpiar24, prepararJpg, chat, nombreFoto, exportacion,
  verVista, cargarChat, avanceChat
} from './ayudas24.js';

test.setTimeout(3600000);
test.use({ actionTimeout: 600000 });

let admin;
let J;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24r-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); J = await prepararJpg(24); });
test.afterAll(async () => { await limpiar24(); await quitarAdmin(admin.id); await borrarUsuario(admin.id); });
test.beforeEach(async () => { await limpiar24(); });

const D = '2026-11-23';
const hora = (i) => { const m = 7 * 60 + i; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`; };
// 200 publicaciones con foto: «distintos» (200 modelos) o «repetidos» (20 modelos × 10 publicaciones, otro precio cada una).
function ejemplo(tipo) {
  const mensajes = [];
  const archivos = {};
  for (let i = 0; i < 200; i += 1) {
    const modelo = tipo === 'distintos' ? `MODELO${i + 1}` : `SERIE${Math.floor(i / 10) + 1}`;
    const nombre = nombreFoto(8000 + i, D, hora(i));
    archivos[nombre] = J[i % 24];
    mensajes.push({ f: D, h: hora(i), t: `NIKE ${modelo} P24 HOMBRE TALLA EUR 40 AL EUR 44\nPrecio $${100 + (i % 10)},000`, foto: nombre });
  }
  return { texto: chat(mensajes), archivos };
}

for (const tipo of ['distintos', 'repetidos']) {
  test(`medición: 200 publicaciones (${tipo})`, async ({ page, browserName }) => {
    await entrarAlPanel(page, admin);
    const x = ejemplo(tipo);
    const t0 = Date.now();
    await cargarChat(page, exportacion(`rendimiento-${tipo}`, x.texto, x.archivos).zip);
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 600000 });
    const lectura = Date.now() - t0;
    await verVista(page, 'Todas');
    await importador(page).getByRole('button', { name: /^Seleccionar todo:/ }).click();
    await expect(importador(page).locator('#imp-chat-barra')).toContainText('200 seleccionadas · 200 listas', { timeout: 600000 });
    // Muestreador de huecos del hilo principal (bloqueo) desde justo antes de añadir.
    await page.evaluate(() => {
      performance.clearMarks();
      const m = { huecos: [], ultimo: performance.now(), activo: true };
      const tic = () => { const n = performance.now(); m.huecos.push([n, n - m.ultimo]); m.ultimo = n; if (m.activo) setTimeout(tic, 16); };
      setTimeout(tic, 16);
      /** @type {any} */ (window).muestreo = m;
    });
    const inicio = Date.now();
    await importador(page).locator('#imp-chat-anadir-seleccion').click({ noWaitAfter: true });
    // Respuesta de la página mientras se incorpora: ida y vuelta de una evaluación mínima, cada ~250 ms.
    const respuestas = [];
    let terminado = false;
    const sondeo = (async () => {
      while (!terminado) {
        const a = Date.now();
        await page.evaluate(() => 1);
        respuestas.push(Date.now() - a);
        await page.waitForTimeout(250);
      }
    })();
    await expect(importador(page).locator('#imp-chat-barra-estado')).toContainText(/^Se añadi/, { timeout: 3000000 });
    const hastaResultado = Date.now() - inicio;
    await expect(avanceChat(page)).toHaveCount(0, { timeout: 3000000 });
    await page.waitForFunction(() => performance.getEntriesByName('gama-talla-anadir-fotos').length > 0, null, { timeout: 600000 });
    terminado = true;
    await sondeo;
    const total = Date.now() - inicio;
    const r = await page.evaluate(() => {
      const t = (n) => performance.getEntriesByName(`gama-talla-anadir-${n}`).at(-1)?.startTime ?? NaN;
      const m = /** @type {any} */ (window).muestreo;
      m.activo = false;
      const [i, d, p, f] = ['inicio', 'datos', 'pintado', 'fotos'].map(t);
      const enFotos = m.huecos.filter(([n]) => n > p && n <= f).map(([, h]) => h);
      return { datos: Math.round(d - i), pintado: Math.round(p - d), fotos: Math.round(f - p), bloqueoMax: Math.round(Math.max(...m.huecos.map(([, h]) => h))),
        bloqueoMaxFotos: Math.round(Math.max(0, ...enFotos)), fichasEnPagina: document.querySelectorAll('#importador .importador-ficha').length };
    });
    const orden = [...respuestas].sort((a, b) => a - b);
    const medida = { sitio: process.env.SITIO || 'http://127.0.0.1:8770', navegador: browserName, tipo, lecturaMs: lectura, ...r, hastaResultadoMs: hastaResultado, totalMs: total,
      respuestaMedianaMs: orden[Math.floor(orden.length / 2)] ?? null, respuestaMaxMs: orden.at(-1) ?? null, sondeos: orden.length };
    console.log(`MEDIDA ${JSON.stringify(medida)}`);
    if (process.env.MEDIDAS) fs.appendFileSync(process.env.MEDIDAS, `${JSON.stringify(medida)}\n`);
    expect(r.fichasEnPagina).toBeGreaterThan(0);
    await expect(fichas(page).first()).toBeVisible();
  });
}
