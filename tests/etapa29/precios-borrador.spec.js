import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const sitio = 'http://127.0.0.1:8771';
const api = 'https://mwhiusocfdwzxnzenfsz.supabase.co';
const usuario = { id: randomUUID(), email: 'revision@gamaytalla.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const jwt = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: usuario.id, exp: Math.floor(Date.now() / 1000) + 7200 })).toString('base64url'), 'c2ln'].join('.');
const tipos = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' };
let paquete;

test.beforeAll(() => {
  paquete = join(mkdtempSync(join(tmpdir(), 'gama-precios-')), 'paquete');
  execFileSync(process.execPath, ['--require', resolve('tests/etapa17/sin-red-supabase.cjs'), 'scripts/preparar-publicacion.mjs', '--salida', paquete], {
    env: { ...process.env, SUPABASE_URL: api, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_FICTICIA_revision_29', WHATSAPP_COMERCIAL: '573001234567' }
  });
});

function navegar(page, guardados = [], catalogo = []) {
  return page.context().route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (['data:', 'blob:'].includes(u.protocol)) return route.fallback();
    if (u.origin === sitio) {
      const recurso = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
      const tipo = tipos[recurso.split('.').at(-1)] || 'application/octet-stream';
      try { return await route.fulfill({ contentType: tipo, body: readFileSync(join(paquete, recurso)) }); }
      catch { return route.fulfill({ status: 404, body: '' }); }
    }
    if (u.origin !== api) return route.abort();
    const headers = { 'Access-Control-Allow-Origin': '*' };
    const json = (data) => route.fulfill({ headers, json: data });
    if (u.pathname === '/auth/v1/user') return json(usuario);
    if (u.pathname.endsWith('/fn_es_administrador')) return json(true);
    if (u.pathname.endsWith('/fn_hora_servidor')) return json(new Date().toISOString());
    if (u.pathname.endsWith('/fn_plazo_capacidades')) return json({ plazo_decimal: true });
    if (u.pathname.endsWith('/fn_admin_guardar_producto')) {
      const cuerpo = route.request().postDataJSON();
      guardados.push(cuerpo);
      return json({ estado: 'aplicada', codigo_interno: 'FICTICIO-' + guardados.length, forma_muestra: true });
    }
    if (u.pathname.endsWith('/catalogo_publico')) return json(catalogo);
    if (u.pathname.endsWith('/configuracion')) return json({ valor: 48 });
    return json([]);
  });
}

async function abrirLote(page) {
  await page.getByRole('button', { name: 'Importar desde WhatsApp' }).click();
  const continuar = page.locator('[data-imp=borrador-continuar]');
  await expect(page.locator('#imp-borradores, #importador-nav:not([hidden])').first()).toBeVisible();
  if (await continuar.count()) await continuar.first().click();
  else if (await page.locator('#imp-borrador-nuevo').count()) await page.locator('#imp-borrador-nuevo').click();
  await page.locator('#importador-nav-lote').click();
}

function iniciarSesion(page) {
  return page.addInitScript(({ usuario, jwt }) => localStorage.setItem('gama-talla-panel-sesion', JSON.stringify({
    user: usuario, access_token: jwt, refresh_token: 'ficticio', expires_at: Math.floor(Date.now() / 1000) + 7200, token_type: 'bearer'
  })), { usuario, jwt });
}

const ficha = (page) => page.locator('.importador-ficha').first();
const colores = (page) => ficha(page).locator('.importador-color');
async function colorear(color, nombre, costo) {
  await color.locator('[data-ccampo=color]').fill(nombre);
  await color.locator('[data-ccampo=proveedor]').fill(String(costo));
}

test('descuento por color y nuevo ingreso sobreviven al borrador y llegan al guardado', async ({ page }, testInfo) => {
  const guardados = [];
  await navegar(page, guardados);
  await iniciarSesion(page);
  await page.goto(sitio + '/admin/');
  await abrirLote(page);
  await ficha(page).locator('[data-ccampo=texto]').first().fill('NIKE COMETA LUNAR\nDama\nTalla 40\nColor: Negro\n$100.000');
  await expect(ficha(page).locator('[data-fcampo=modelo]')).toHaveValue('COMETA LUNAR');
  await ficha(page).locator('[data-fcampo=coloresPedidos]').fill('2');
  await ficha(page).getByRole('button', { name: 'Añadir 1 color' }).click();
  await expect(colores(page)).toHaveCount(2);
  await colorear(colores(page).nth(1), 'AZUL', 110000);
  await colores(page).nth(1).locator('[data-ccampo=venta]').fill('160000');
  // Otra ficha quedará fuera de los ajustes aunque exista en el lote.
  await page.locator('[data-imp=agregar-ficha]').click();
  const ajustes = page.locator('#imp-ajustes');
  await ajustes.locator('summary').first().click();
  await ajustes.getByRole('checkbox', { name: /^Ficha 2 ·/ }).uncheck();
  const descuento = ajustes.getByRole('group', { name: 'Descuento', exact: true });
  const nuevo = ajustes.getByRole('group', { name: 'Nuevo ingreso', exact: true });
  const aplicar = ajustes.locator('#imp-aplicar-ajustes');
  await expect(descuento.getByLabel('Sin cambiar')).toBeChecked();
  await expect(nuevo.getByLabel('Sin cambiar')).toBeChecked();
  await expect(ajustes.locator('#imp-lote-anterior')).toBeDisabled();
  const categoria = ajustes.locator('.selector-categoria');
  await categoria.locator('summary').click();
  await categoria.locator('input[type=radio][value="URBANAS"]').check();
  await ajustes.locator('#imp-margen').fill('50000');
  await descuento.getByLabel('Establecer precio anterior').check();
  await nuevo.getByLabel('Marcar como nuevo ingreso').check();
  await ajustes.locator('#imp-lote-anterior').fill('155000');
  await aplicar.click();
  await expect(ajustes.locator('#imp-ajustes-estado')).toContainText('AZUL (2) · El precio anterior debe ser mayor');
  await ajustes.locator('#imp-lote-anterior').fill('200.000');
  await expect(ajustes.locator('#imp-previa-descuentos')).toContainText('25 % de descuento');
  await expect(ajustes.locator('#imp-previa-descuentos')).toContainText('20 % de descuento');
  await aplicar.click();
  for (const width of [320, 360, 390, 430, 768, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator('#importador').evaluate(d => d.scrollWidth <= d.clientWidth + 1)).toBeTruthy();
    if (process.env.GT_CAPTURAS_PRECIOS && [390, 1366].includes(width)) {
      await ajustes.locator('#imp-previa-descuentos').scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(process.env.GT_CAPTURAS_PRECIOS, (testInfo.project.name || 'chromium') + '-' + width + '.png') });
    }
  }
  await aplicar.click();
  await aplicar.click();
  await expect(ajustes.locator('#imp-ajustes-estado')).toContainText('1 ficha actualizada');
  await descuento.getByLabel('Quitar descuento').check();
  await nuevo.getByLabel('Quitar la etiqueta de nuevo ingreso').check();
  await aplicar.click();
  await expect(ajustes.locator('#imp-ajustes-estado')).toContainText('etiqueta de nuevo ingreso quitada');
  await descuento.getByLabel('Establecer precio anterior').check();
  await nuevo.getByLabel('Marcar como nuevo ingreso').check();
  await aplicar.click();
  await descuento.getByLabel('Sin cambiar').check();
  await nuevo.getByLabel('Sin cambiar').check();
  await aplicar.click();
  await expect(page.locator('#importador-local-estado')).toContainText(/Guardado en este navegador/i);
  await page.reload();
  await abrirLote(page);
  await page.locator('[data-imp=fichas-lista]').click();
  await page.locator('#importador-fichas-lista').getByRole('button', { name: /Ficha 1 ·/ }).click();
  await expect(ficha(page).locator('[data-fcampo=nuevoIngreso]')).toBeChecked();
  await expect(colores(page).first().locator('[data-ccampo=venta]')).toHaveValue('150000');
  await expect(colores(page).nth(1).locator('[data-ccampo=anterior]')).toHaveValue('200.000');
  await page.getByRole('button', { name: /^Guardar lote como oculto/ }).click();
  await expect.poll(() => guardados.length).toBe(1);
  expect(guardados[0].p_datos.nuevo_ingreso).toBe(true);
  expect(guardados[0].p_datos.variantes.map(v => [v.precio, v.precio_anterior])).toEqual([[150000,200000],[160000,200000]]);
});

test('respaldo exportado y compatibilidad con un borrador anterior', async ({ page }) => {
  await navegar(page);
  await iniciarSesion(page);
  await page.goto(sitio + '/admin/');
  await abrirLote(page);
  await ficha(page).locator('[data-ccampo=texto]').fill('NIKE COMETA ANTIGUA\nDama\nTalla 40\nColor: Negro');
  await expect(ficha(page).locator('[data-fcampo=modelo]')).toHaveValue('COMETA ANTIGUA');
  await ficha(page).locator('[data-ccampo=venta]').fill('150000');
  await ficha(page).locator('[data-ccampo=anterior]').fill('200000');
  await ficha(page).locator('[data-fcampo=nuevoIngreso]').check();
  await expect(page.locator('#importador-local-estado')).toContainText(/Guardado en este navegador/i);
  await page.getByRole('button', { name: /^Borradores/ }).click();
  const borradores = page.locator('#imp-borradores');
  const [descarga] = await Promise.all([
    page.waitForEvent('download'), borradores.getByRole('button', { name: /^Exportar un respaldo del borrador/ }).click()
  ]);
  const respaldo = JSON.parse(readFileSync(await descarga.path(), 'utf8'));
  const anterior = respaldo.borrador.datos.lote;
  expect(anterior.fichas[0].nuevoIngreso).toBe(true);
  expect(anterior.fichas[0].colores[0].anterior).toBe('200000');
  for (const k of ['descuento','anterior','novedad']) delete anterior[k];
  delete anterior.fichas[0].nuevoIngreso;
  delete anterior.fichas[0].colores[0].anterior;
  respaldo.borrador.id = anterior.id = randomUUID();
  await borradores.locator('#imp-respaldo-archivo').setInputFiles({
    name: 'respaldo-anterior.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(respaldo))
  });
  await expect(borradores.locator('#imp-borradores-aviso')).toContainText('Respaldo importado');
  await borradores.locator('[data-imp=borrador-continuar][data-borrador="' + anterior.id + '"]').click();
  await page.locator('#importador-nav-lote').click();
  await expect(ficha(page).locator('[data-ccampo=venta]')).toHaveValue('150000');
  await expect(ficha(page).locator('[data-ccampo=anterior]')).toHaveValue('');
  await expect(ficha(page).locator('[data-fcampo=nuevoIngreso]')).not.toBeChecked();
});

test('la tienda calcula 25 % y conserva la pertenencia al filtro nuevos ingresos', async ({ page }) => {
  const modelo = (id, nombre, nuevoIngreso, precioAnterior) => ({
    id, codigoInterno: id, marca: 'FICTICIA', nombre, categoria: 'URBANAS', publico: 'unisex', nuevoIngreso,
    variantes: [{ id: 'var-'+id, codigoVariante: 'var-'+id, color: 'NEGRO', precio: 150000, precioAnterior, tallasPorRevisar: ['40'],
      imagenes: ['/assets/images/guias/proveedor-dama.webp'] }]
  });
  await navegar(page, [], [modelo('prueba-1','COMETA LUNAR',true,200000), modelo('prueba-2','ESTRELLA LEJANA',false,0)]);
  await page.goto(sitio + '/?intro=no');
  await expect(page.getByText('COMETA LUNAR', {exact:true})).toBeVisible();
  await expect(page.getByText('ESTRELLA LEJANA', {exact:true})).toBeVisible();
  await expect(page.locator('.insignia-descuento')).toContainText('25%');
  await page.locator('#chip-nuevos').click();
  await expect(page.getByText('COMETA LUNAR', {exact:true})).toBeVisible();
  await expect(page.getByText('ESTRELLA LEJANA', {exact:true})).toHaveCount(0);
});
