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
const tipos = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', wasm: 'application/wasm' };
let paquete;

test.beforeAll(() => {
  paquete = join(mkdtempSync(join(tmpdir(), 'gama-variantes-')), 'paquete');
  execFileSync(process.execPath, ['--require', resolve('tests/etapa17/sin-red-supabase.cjs'), 'scripts/preparar-publicacion.mjs', '--salida', paquete], {
    env: { ...process.env, SUPABASE_URL: api, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_FICTICIA_revision_30', WHATSAPP_COMERCIAL: '573001234567' }
  });
});

function navegar(page, guardados = [], catalogo = [], inventario = []) {
  return page.context().route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (['data:', 'blob:'].includes(u.protocol)) return route.fallback();
    if (u.origin === sitio) {
      const foto = /^\/assets\/pruebas\/variante-([1-4])[.]svg$/.exec(u.pathname);
      if (foto) {
        const color = ['#31343c', '#171718', '#ad7449', '#405b6e'][Number(foto[1]) - 1];
        return route.fulfill({contentType:'image/svg+xml', body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 300"><rect width="440" height="300" fill="#eeebe6"/><path d="M78 190q40-10 72-31l40-42 36 23 40 14 66 10q36 7 39 32v18H73q-18-7 5-24Z" fill="${color}"/><path d="M73 215h298v12H73z" fill="#f8f8f6"/><text x="220" y="264" font-family="sans-serif" font-size="15" text-anchor="middle" fill="#46403a">Foto ficticia · variante ${foto[1]}</text></svg>`});
      }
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
    if (u.pathname.endsWith('/productos')) return json(u.searchParams.has('id') ? null : inventario);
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
test('un solo nombre válido en el lector, chat, pegado y PDF; los datos ajenos quedan fuera', async ({ page }) => {
  await navegar(page);
  await page.goto(sitio + '/admin/');
  const r = await page.evaluate(() => {
    const leer = (texto) => {
      const r = GamaTallaTextoProveedor.analizar(texto);
      return [r.marca.toUpperCase(), r.modelo.toUpperCase()];
    };
    const pegado = '💥 ARMANI EXCHANGE 💥\nDama\nTalla 40\n$150.000';
    const bloque = GamaTallaSeparador.bloques(pegado, GamaTallaSeparador.detectar(pegado).cortes)[0];
    const pdf = GamaTallaCatalogoPdf.componer({ descripcion: ['ARMANI EXCHANGE DAMA NEGRO', 'EU 38 AL 41'] });
    const chat = GamaTallaExportacion.analizar('[22/11/26, 10:15:00 a. m.] Ana: ARMANI EXCHANGE').mensajes[0];
    return { pegado: leer(bloque.texto), original: bloque.original, pdf: leer(pdf.mensaje), chat: leer(chat.texto),
      casos: ['Cometa Lunar', 'NIKE COMETA LUNAR', 'Marca: Monte Claro\nModelo: Cumbre Lunar', 'Marca: Monte Claro',
        'Modelo: Cumbre Lunar', '🔥\n$150.000\nTallas 38 al 41\nCalle 10 # 15\nWhatsApp +57 3001234567',
        'ENTREGA INMEDIATA\nEXCELENTE CALIDAD\nSOLO HOY'].map(leer) };
  });
  for (const medio of ['pegado', 'pdf', 'chat']) expect(r[medio]).toEqual(['ARMANI EXCHANGE','ARMANI EXCHANGE']);
  expect(r.original).toContain('💥 ARMANI EXCHANGE 💥');
  expect(r.casos).toEqual([['COMETA LUNAR','COMETA LUNAR'],['NIKE','COMETA LUNAR'],['MONTE CLARO','CUMBRE LUNAR'],
    ['MONTE CLARO','MONTE CLARO'],['CUMBRE LUNAR','CUMBRE LUNAR'],['',''],['','']]);
});

test('el importador guarda identidades distintas y preserva el nombre corregido', async ({ page }) => {
  const guardados = [];
  await navegar(page, guardados);
  await iniciarSesion(page);
  await page.goto(sitio + '/admin/');
  await abrirLote(page);
  await ficha(page).locator('[data-ccampo=texto]').fill('ARMANI EXCHANGE\nDama\nTalla 40');
  const marca = ficha(page).locator('[data-fcampo=marca]');
  const modelo = ficha(page).locator('[data-fcampo=modelo]');
  await expect(marca).toHaveValue('ARMANI EXCHANGE');
  await expect(modelo).toHaveValue('ARMANI EXCHANGE');
  await modelo.fill('MODELO CORREGIDO');
  await ficha(page).locator('[data-ccampo=texto]').fill('ARMANI EXCHANGE\nDama\nTalla 41');
  await expect(ficha(page).locator('[data-ccampo=tallasTexto]')).toHaveValue('41');
  await expect(modelo).toHaveValue('MODELO CORREGIDO');
  await ficha(page).locator('[data-fcampo=coloresPedidos]').fill('4');
  await ficha(page).getByRole('button',{name:'Añadir 3 colores'}).click();
  for (const [i,nombre] of ['NEGRO','NEGRO','',''].entries()) {
    const c = colores(page).nth(i);
    if (nombre) await c.locator('[data-ccampo=color]').fill(nombre);
    await c.locator('[data-ccampo=venta]').fill(String(150000+i*10000));
  }
  await colores(page).first().locator('[data-ccampo=anterior]').fill('200000');
  await ficha(page).locator('[data-fcampo=nuevoIngreso]').check();
  const selector = ficha(page).locator('.selector-categoria');
  await selector.locator('summary').click();
  await selector.locator('input[type=radio][value="URBANAS"]').check();
  await expect(page.locator('#importador-local-estado')).toContainText(/Guardado en este navegador/i);
  await page.reload();
  await abrirLote(page);
  await expect(modelo).toHaveValue('MODELO CORREGIDO');
  await expect(colores(page).nth(2).locator('[data-ccampo=color]')).toHaveValue('');
  await page.getByRole('button',{name:/^Guardar lote como oculto/}).click();
  await expect.poll(()=>guardados.length).toBe(1);
  const {nombre,nuevo_ingreso,variantes}=guardados[0].p_datos;
  expect([nombre,nuevo_ingreso]).toEqual(['MODELO CORREGIDO',true]);
  expect(variantes.map(v=>[v.color,v.precio,v.precio_anterior])).toEqual([['NEGRO',150000,200000],['NEGRO',160000,0],['',170000,0],['',180000,0]]);
  expect(new Set(variantes.map(v=>v.id)).size).toBe(4);
});

test('el editor admite un color vacío junto a dos variantes del mismo nombre', async ({ page }) => {
  const guardados = [];
  await navegar(page, guardados);
  await iniciarSesion(page);
  await page.goto(sitio + '/admin/');
  await page.getByRole('button',{name:'Agregar zapatilla'}).first().click();
  const editor = page.locator('#editor');
  await editor.getByRole('textbox',{name:/^Modelo/}).fill('CUMBRE FICTICIA');
  await editor.getByRole('combobox',{name:/^Marca/}).fill('MONTE CLARO');
  await editor.getByRole('radio',{name:'Unisex',exact:true}).check();
  const categoria = editor.locator('.selector-categoria');
  await categoria.locator('summary').click();
  await categoria.locator('input[type=radio][value="URBANAS"]').check();
  for (const [i,nombre] of ['','NEGRO','NEGRO'].entries()) {
    if(i) await editor.getByRole('button',{name:'Agregar color'}).click();
    await editor.getByRole('textbox',{name:'Color',exact:true}).last().fill(nombre);
    await editor.getByLabel('Precio actual (COP)').last().fill(String(150000+i*10000));
  }
  await editor.getByRole('button',{name:/Guardar oculta/}).click();
  await expect.poll(()=>guardados.length).toBe(1);
  expect(guardados[0].p_datos.variantes.map(v=>v.color)).toEqual(['','NEGRO','NEGRO']);
  expect(new Set(guardados[0].p_datos.variantes.map(v=>v.id)).size).toBe(3);
});

test('selector, carrito y pedido identifican variantes vacías y repetidas por separado', async ({ page }, testInfo) => {
  const variantes = ['NEGRO','NEGRO','',''].map((color,i)=>({
    id:'id-'+(i+1),codigoVariante:'REF-'+(i+1),color,precio:150000+i*10000,precioAnterior:i===0?200000:0,
    tallasDisponibles:['40',String(41+i)],imagenes:['/assets/pruebas/variante-'+(i+1)+'.svg']
  }));
  await navegar(page,[],[{id:'cometa',codigoInterno:'COMETA',marca:'FICTICIA',nombre:'COMETA LUNAR',categoria:'URBANAS',
    publico:'unisex',nuevoIngreso:true,variantes}]);
  await page.goto(sitio+'/?intro=no');
  const tarjeta = page.locator('article.tarjeta').filter({hasText:'COMETA LUNAR'});
  await tarjeta.getByRole('button',{name:/ver detalles/i}).click();
  const ficha = page.locator('.modal-producto');
  const botones = ficha.locator('.variante-muestra');
  await expect(botones).toHaveCount(4);
  for (const [i,etiqueta] of ['NEGRO · Variante 1','NEGRO · Variante 2','Variante 3','Variante 4'].entries()) {
    const b=botones.nth(i);
    await expect(b).toHaveAccessibleName(etiqueta);
    await b.click();
    await expect(ficha.locator('#detalle-color')).toHaveText(etiqueta);
    await expect(ficha.locator('#detalle-referencia')).toHaveText(variantes[i].codigoVariante);
    await expect(ficha.locator('#detalle-precio')).toContainText((150+i*10)+'.000');
    await expect(ficha.locator('.galeria-pista img').first()).toHaveAttribute('src',new RegExp('variante-'+(i+1)));
    await expect(ficha.locator('.talla[data-talla="'+(41+i)+'"]')).toBeVisible();
    if(i===0) await expect(ficha.locator('#detalle-precio')).toContainText('25%');
    await page.evaluate(({id})=>agregarAlCarrito('cometa',id,'40'),variantes[i]);
  }
  for (const width of [390,1366]) {
    await page.setViewportSize({width,height:880});
    expect(await botones.first().evaluate(e=>e.getBoundingClientRect().width)).toBeGreaterThanOrEqual(44);
    expect(await ficha.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
    if(process.env.GT_CAPTURAS_VARIANTES) await page.screenshot({path:join(process.env.GT_CAPTURAS_VARIANTES,testInfo.project.name+'-'+width+'.png')});
  }
  const salida = await page.evaluate(()=>{
    const lineas=lineasCarrito();
    return {ids:lineas.map(l=>l.variante.id), pedido:crearMensajePedido(lineas,null)};
  });
  expect(salida.ids).toEqual(variantes.map(v=>v.id));
  expect(salida.pedido.match(/\* Color: NEGRO/g)).toHaveLength(2);
  for (const i of [1,2,3,4]) {
    expect(salida.pedido).toContain('Variante: Variante '+i);
    expect(salida.pedido).toContain('Referencia: REF-'+i);
  }
  await page.evaluate(()=>{cerrarDetalleLimpio(); return abrirCarrito();});
  for(const v of variantes) await expect(page.locator('#carrito').getByText('Ref. '+v.codigoVariante,{exact:false})).toBeVisible();
});


test('la exportación conserva nombres vacíos y usa el código para cada fila', async ({ page }) => {
  const variantes=['NEGRO','NEGRO','',''].map((color,i)=>({id:randomUUID(),codigo_variante:'PRUEBA-V'+i,color,activa:true,orden:i,precio:(i+1)*50000}));
  await navegar(page, [], [], [{id:randomUUID(),codigo_interno:'PRUEBA-FICTICIA',nombre:'COMETA',marca:'ESTUDIO LUNAR',categoria:'URBANAS',publico:'unisex',activo:false,version:1,variantes}]);
  await iniciarSesion(page);
  await page.goto(sitio+'/admin/');
  const [archivo] = await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Exportar catálogo'}).click()]);
  const filas=readFileSync(await archivo.path(),'utf8').trim().split(/\r?\n/).slice(1).map(linea=>linea.split(';'));
  expect(filas.map(f=>f.slice(7,9))).toEqual(variantes.map(v=>[v.codigo_variante,v.color]));
});

test('una foto exacta con dos destinos del mismo nombre obliga a elegir', async ({ page }) => {
  await navegar(page);
  await page.goto(sitio+'/admin/');
  const r = await page.evaluate(()=>{
    const identidad={tipo:'archivo',exacta:'f'.repeat(64)};
    const variantes=[{id:'v1',color:'NEGRO',activa:true},{id:'v2',color:'NEGRO',activa:true}];
    const asociaciones=variantes.map(v=>({...identidad,proveedor:'ficticio',producto:'p',variante:v.id,estado:'confirmada'}));
    const coincidencia=GamaTallaInventario.reconocer({identidades:[identidad],proveedor:'ficticio',asociaciones,
      catalogo:[{id:'p',variantes}],claveModelo:GamaTallaTextoProveedor.claveModelo});
    return {estado:coincidencia.estado,elegida:coincidencia.elegida,identidades:coincidencia.candidatos.map(c=>c.variante)};
  });
  expect(r).toEqual({estado:'ambigua',elegida:null,identidades:['v1','v2']});
});


test('OCR real de una captura ficticia con una marca compuesta @ocr', async ({ page }) => {
  test.setTimeout(90000);
  await navegar(page);
  await iniciarSesion(page);
  await page.goto(sitio+'/admin/');
  await abrirLote(page);
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');
    c.width=680; c.height=650;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#161717'; ctx.fillRect(0,0,680,650);
    const g=ctx.createLinearGradient(0,0,630,400);
    g.addColorStop(0,'#d6cdbe'); g.addColorStop(1,'#9e907f');
    ctx.fillStyle=g; ctx.fillRect(8,10,664,382);
    ctx.fillStyle='#30343a'; ctx.beginPath(); ctx.ellipse(340,208,216,79,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='bold 32px Arial';
    ctx.fillText('ARMANI EXCHANGE',42,454);
    ctx.fillText('DAMA',42,506);
    ctx.fillText('TALLA EUR 38 AL 41',42,558);
    ctx.fillText('$150.000',42,610);
    return c.toDataURL('image/png').split(',')[1];
  });
  await colores(page).first().getByRole('button',{name:'Leer una captura'}).click();
  const ventana=page.locator('dialog#leer-captura');
  await ventana.locator('#leer-captura-archivo').setInputFiles({name:'proveedor-ficticio.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await expect(ventana.locator('#leer-captura-revision-titulo')).toBeVisible({timeout:75000});
  for(const k of ['marca','modelo']) await expect(ventana.locator('#leer-captura-campo-'+k+' .leer-captura-leido')).toHaveText('ARMANI EXCHANGE');
  await expect(ventana.locator('#leer-captura-texto')).toHaveValue(/ARMANI EXCHANGE/);
});
