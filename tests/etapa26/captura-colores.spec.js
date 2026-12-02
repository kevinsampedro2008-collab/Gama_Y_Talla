// @ts-check
/* Etapa 26 (corrección 2) · El filtro de adornos no borra texto de color. OCR REAL (Tesseract.js del panel, con su CSP).
 * Regresión confirmada en revisión: un mensaje en azul quedaba sin texto, porque cada letra de color se tomaba por un
 * emoji. Ahora el color solo no basta (ver regionesEmoji en admin/leer-captura.js).
 *  1. Lectura del mensaje (leerMensaje, la misma función que usa la ventana) de capturas FICTICIAS con el texto en blanco,
 *     azul, rojo, verde, magenta, amarillo y mezclado, sin emojis y con emojis cerca (uno pegado a «DAMA»): las tres
 *     líneas se leen enteras, sin restos de los emojis. También las dos capturas de la revisión (blanco y azul) si están
 *     en este equipo (GT_CAPTURAS_REVISION).
 *  2. Recorrido completo en la ventana (azul, y colores mezclados con emojis): marca, modelo, Dama, 36–39 e importe; se
 *     aplica a la ficha con su foto.
 * SOLO contra 8770 y el Supabase local. Datos ficticios. Emulación de Playwright.
 */
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  exigirAislado, crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, configurarPanel, ficha, limpiar26, ventana, campoLeido,
  abrirLeerCaptura, leerCaptura, usarEnFicha, fotosDe, fichaAMano, vigilarSalidas, prepararCapturasColor, LINEAS_COLOR, SITIO26
} from './ayudas26.js';

test.setTimeout(300000);
const REVISION = process.env.GT_CAPTURAS_REVISION || 'C:/Users/kevin/Documents/Codex/2026-11-25/new-chat/review03_20261202';

let admin; let colores;
test.beforeAll(async ({}, info) => {
  exigirAislado();
  admin = await crearUsuario(`etapa26c-${info.project.name}-${Date.now().toString(36)}@gamaytalla.test`);
  await hacerAdmin(admin.id);
  colores = await prepararCapturasColor();
});
test.afterAll(async () => { await limpiar26().catch(() => null); if (admin) { await quitarAdmin(admin.id).catch(() => null); await borrarUsuario(admin.id); } });

test('el mensaje se lee entero en cualquier color, con y sin emojis cerca', async ({ page }) => {
  await configurarPanel(page);
  await page.goto(`${SITIO26}/admin/`);
  const casos = Object.entries(colores);
  for (const n of ['caption-white.png', 'caption-blue.png']) if (fs.existsSync(path.join(REVISION, n))) casos.push([`revisión ${n}`, path.join(REVISION, n)]);
  const leidos = await page.evaluate(async (lista) => {
    const L = window.GamaTallaLeerCaptura;
    await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = L.RUTAS.libreria; s.onload = ok; s.onerror = mal; document.head.append(s); });
    const abs = (r) => new URL(r, document.baseURI).href;
    const t = await window.Tesseract.createWorker('spa', 1, { workerPath: abs(L.RUTAS.trabajador), corePath: abs(L.RUTAS.nucleo), langPath: abs(L.RUTAS.idiomas), workerBlobURL: false, cacheMethod: 'none' });
    const salida = {};
    for (const [nombre, b64] of lista) {
      const mapa = await L.abrirMapa(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
      const r = await L.leerMensaje(t, mapa, { x: 0, y: 482, ancho: mapa.width, alto: mapa.height - 482 });
      salida[nombre] = { lineas: r.lineas.map((l) => L.limpiarLinea(l.palabras)?.texto).filter(Boolean), adornos: r.adornos.length };
    }
    await t.terminate();
    return salida;
  }, casos.map(([n, ruta]) => [n, fs.readFileSync(ruta).toString('base64')]));
  for (const [nombre, r] of Object.entries(leidos)) {
    expect(r.lineas, nombre).toEqual(LINEAS_COLOR);
    // Sin emojis no se quita ninguna región (ni una letra de color); con emojis, los cuatro dibujos.
    expect(r.adornos, `${nombre}: regiones quitadas`).toBe(/emojis/.test(nombre) ? 4 : 0);
  }
});

for (const caso of ['azul', 'mixto-emojis']) {
  test(`recorrido completo con el mensaje en color (${caso}): datos y foto a la ficha`, async ({ page }) => {
    const fuera = vigilarSalidas(page);
    await entrarAlPanel(page, admin);
    const c0 = await fichaAMano(page);
    await abrirLeerCaptura(c0);
    await leerCaptura(page, colores[caso]);
    const v = ventana(page);
    await expect(v.locator('#leer-captura-texto')).toHaveValue(LINEAS_COLOR.join('\n'));
    await expect(campoLeido(page, 'marca').locator('.leer-captura-leido')).toHaveText('NIKE');
    await expect(campoLeido(page, 'modelo').locator('.leer-captura-leido')).toHaveText('DUNK LOW');
    await expect(campoLeido(page, 'publico').locator('.leer-captura-leido')).toHaveText('Dama');
    await expect(campoLeido(page, 'tallas').locator('.leer-captura-leido')).toHaveText('36; 37; 38; 39');
    await expect(campoLeido(page, 'proveedor').locator('.leer-captura-leido')).toHaveText(/95\.000/);
    await expect(v.locator('#leer-captura-pie-motivo')).toHaveCount(0);
    await usarEnFicha(page).click();
    await expect(v).toBeHidden();
    const f0 = ficha(page, 0);
    await expect(f0.getByLabel(/^Marca/)).toHaveValue('NIKE');
    await expect(f0.getByLabel(/^Modelo/)).toHaveValue('DUNK LOW');
    await expect(c0.getByLabel(/^Tallas EU/)).toHaveValue('36; 37; 38; 39');
    await expect(c0.getByLabel(/^Precio del proveedor/)).toHaveValue('95000');
    await fotosDe(c0, 1);
    expect(fuera).toEqual([]);
  });
}
