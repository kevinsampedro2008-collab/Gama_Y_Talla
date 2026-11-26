// @ts-check
/* Etapa 24 · Exportación REAL del proveedor. No está en el repositorio: solo corre con GT_CHAT_REAL=<ZIP, o carpeta con el
 * TXT y sus archivos>. Contra el entorno aislado (8770, Supabase LOCAL); no añade nada al lote, no guarda nada y no
 * escribe en Supabase. Informa por separado de lo encontrado, las omisiones, los faltantes y las colisiones; no imprime
 * textos, remitentes ni nombres de archivo. Con GT_CHAT_ESPERADO=<JSON> compara recuentos conocidos, por ejemplo
 * {"jpg":414,"mp4":1,"pdf":3,"omitidas":212}.
 */
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { crearUsuario, borrarUsuario, hacerAdmin, quitarAdmin, entrarAlPanel, abrirChat, seccion, avanceChat, contarEscrituras, vista, propios } from './ayudas24.js';

const RUTA = process.env.GT_CHAT_REAL || '';
test.skip(!RUTA, 'Sin GT_CHAT_REAL: la exportación real no está en el repositorio.');
test.setTimeout(600000);

let admin;
test.beforeAll(async () => { admin = await crearUsuario(`etapa24r-${Date.now()}@gamaytalla.test`); await hacerAdmin(admin.id); });
test.afterAll(async () => { if (admin) { await quitarAdmin(admin.id); await borrarUsuario(admin.id); } });

test('la exportación real se lee: referencias, archivos físicos, omisiones, faltantes y colisiones, sin escribir nada', async ({ page }) => {
  const problemas = await entrarAlPanel(page, admin);
  const e = contarEscrituras(page);
  await abrirChat(page);
  const carpeta = fs.statSync(RUTA).isDirectory();
  const rutas = carpeta ? fs.readdirSync(RUTA).map((f) => path.join(RUTA, f)).filter((f) => fs.statSync(f).isFile()) : RUTA;
  await seccion(page).locator('#imp-chat-archivos').setInputFiles(rutas);
  await expect(seccion(page).locator('#imp-chat-resumen')).toBeVisible({ timeout: 120000 });
  await expect(avanceChat(page)).toHaveCount(0, { timeout: 480000 });
  console.log('Resumen:', await seccion(page).locator('#imp-chat-resumen').textContent());
  console.log('Fechas:', await seccion(page).locator('#imp-chat-formato summary').textContent());
  for (const v of ['Calzado', 'Por revisar', 'Archivos o asociaciones pendientes', 'Todas']) console.log('Vista:', await vista(page, v).textContent());
  console.log('Excluidos:', (await seccion(page).locator('#imp-chat-excluidos summary').count()) ? await seccion(page).locator('#imp-chat-excluidos summary').textContent() : '0');
  const r = await page.evaluate(async () => {
    const db = await window.GamaTallaBorradores.abrirBase();
    const foto = await new Promise((ok) => { const q = db.transaction('fotos').objectStore('fotos').getAll(); q.onsuccess = () => ok(q.result.find((f) => f.clase === 'chat')); });
    const L = window.GamaTallaExportacion.analizar(new TextDecoder().decode(foto.bytes));
    const adjuntos = L.mensajes.flatMap((m) => m.huecos.filter((h) => h.tipo === 'adjunto').map((h) => [window.GamaTallaExportacion.extension(h.nombre), m.fecha]));
    const cuenta = (lista) => Object.fromEntries([...new Set(lista)].sort().map((x) => [x, lista.filter((y) => y === x).length]));
    return { mensajes: cuenta(L.mensajes.map((m) => m.tipo)), extensiones: cuenta(adjuntos.map(([x]) => x)), jpgPorDia: cuenta(adjuntos.filter(([x]) => x === 'jpg').map(([, d]) => d)),
      omitidas: L.mensajes.flatMap((m) => m.huecos).filter((h) => h.tipo === 'omitido' && h.clase === 'imagen').length, formato: L.formato, orden: L.orden, ambiguo: L.ambiguo, dias: L.dias };
  });
  console.log(JSON.stringify(r, null, 1));
  if (process.env.GT_CHAT_ESPERADO) {
    const x = JSON.parse(process.env.GT_CHAT_ESPERADO);
    for (const k of ['jpg', 'mp4', 'pdf']) if (k in x) expect(r.extensiones[k] || 0, k).toBe(x[k]);
    if ('omitidas' in x) expect(r.omitidas).toBe(x.omitidas);
  }
  expect([e.subir, e.guardar]).toEqual([0, 0]);
  expect(propios(problemas)).toEqual([]);
});
