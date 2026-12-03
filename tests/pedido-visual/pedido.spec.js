import { test, expect } from '@playwright/test';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const sitio = 'http://127.0.0.1:8781';
const api = 'https://mwhiusocfdwzxnzenfsz.supabase.co';
const tipos = { html:'text/html', js:'text/javascript', css:'text/css', json:'application/json', webp:'image/webp', svg:'image/svg+xml', woff2:'font/woff2' };
const cliente = {id:'direccion-secreta',nombre:'CLIENTE FICTICIO TEST',telefono:'3001234567',ciudad:'Bogotá',direccion:'CALLE FICTICIA 123',nota:'NOTA PERSONAL FICTICIA'};
const foto = (i) => 'assets/pruebas/pedido-' + i + '.webp';
const variante = (i, color = '') => ({
  id:'var-'+i,codigoVariante:'REF-'+i,color,precio:150000+i*10000,precioAnterior:0,imagenes:[foto(i)],
  tallasDisponibles:['40'],tallasPorRevisar:['41'],tallas:[
    {talla:'40',estado:'DISPONIBLE',vigenciaDesde:new Date(Date.now()-60000).toISOString(),venceEn:new Date(Date.now()+86400000).toISOString()},
    {talla:'41',estado:'POR_REVISAR'}
  ]
});
const productos = [
  {id:'modelo-dama',nombre:'COMETA',marca:'FICTICIA',publico:'dama',variantes:[variante(1,'NEGRO'),variante(2,'NEGRO')]},
  {id:'modelo-hombre',nombre:'COMETA',marca:'FICTICIA',publico:'hombre',variantes:[variante(3)]},
  {id:'modelo-unisex',nombre:'TRAYECTO',marca:'FICTICIA',publico:'unisex',variantes:[variante(4)]},
  {id:'modelo-sin',nombre:'HORIZONTE',marca:'FICTICIA',variantes:[variante(5)]}
];
let paquete;
test.setTimeout(75000);
test.beforeAll(() => {
  paquete = join(mkdtempSync(join(tmpdir(), 'gt-pedido-visual-')), 'paquete');
  execFileSync(process.execPath,['--require',resolve('tests/etapa17/sin-red-supabase.cjs'),'scripts/preparar-publicacion.mjs','--salida',paquete],
    {env:{...process.env,SUPABASE_URL:api,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_FICTICIA_pedidos',WHATSAPP_COMERCIAL:'573001234567'}});
});

function simulacion(lista = productos) {
  const solicitudes = [];
  const guardados = new Map();
  let esperar = async () => {};
  let fallar = false;
  return { solicitudes, guardados, retener: (fn)=>{esperar=fn;}, fallo:(f)=>{fallar=f;}, async montar(contexto) {
    await contexto.route('**/*', async (r) => {
      const url = new URL(r.request().url());
      if (['blob:','data:'].includes(url.protocol)) return r.fallback();
      if (url.origin === sitio) {
        const m = /\/assets\/pruebas\/pedido-(\d+)\.webp/.exec(url.pathname);
        if (m) {
          if (m[1]==='5') return r.fulfill({status:404,body:''});
          const color=['#246874','#162637','#734b3d','#1c5d53'][Number(m[1])%4];
          return r.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 280"><rect width="440" height="280" fill="#eeebe6"/><path d="M78 175q40-10 72-31l40-42 36 23 40 14 66 10q36 7 39 32v18H73q-18-7 5-24Z" fill="${color}"/><path d="M73 200h298v12H73z" fill="#fff"/><text x="220" y="249" font-family="sans-serif" font-size="16" text-anchor="middle" fill="#46403a">Foto ficticia · REF-${m[1]}</text></svg>`});
        }
        const f = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
        try {return r.fulfill({contentType:tipos[f.split('.').at(-1)]||'application/octet-stream',body:readFileSync(join(paquete,f))});}
        catch {return r.fulfill({status:404,body:''});}
      }
      if (url.origin!==api) return r.abort();
      const responder = (json) => r.fulfill({json,headers:{'Access-Control-Allow-Origin':'*'}});
      if (url.pathname.endsWith('/catalogo_publico')) return responder(lista);
      if (url.pathname.endsWith('/fn_hora_servidor')) return responder(new Date().toISOString());
      if (url.pathname.endsWith('/fn_leer_resumen_pedido')) return responder(guardados.get(r.request().postDataJSON().p_token)||null);
      if (!url.pathname.endsWith('/fn_crear_resumen_pedido')) return responder([]);
      const cuerpo = r.request().postDataJSON();
      const indice=solicitudes.push(cuerpo);
      await esperar(indice);
      if (fallar) return r.fulfill({status:503,json:{},headers:{'Access-Control-Allow-Origin':'*'}});
      const token=createHash('sha256').update(cuerpo.p_operacion).digest('hex').slice(0,32);
      if (!guardados.has(token)) guardados.set(token,cuerpo.p_lineas.map((v,i)=>({...v,numero:i+1})));
      return responder(token);
    });
  }};
}

async function iniciar(page, {carrito=[]} = {}) {
  await page.addInitScript(({cliente,carrito}) => {
    localStorage.setItem('gama-talla-direcciones',JSON.stringify({version:1,direcciones:[cliente],seleccionada:cliente.id}));
    if(carrito.length) localStorage.setItem('gama-talla-carrito-v3',JSON.stringify({version:3,lineas:carrito,pendientes:[]}));
    window.pedidosAbiertos=[];
    window.open=(url)=>{window.pedidosAbiertos.push(String(url));return {};};
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('Prueba'))}});
    document.execCommand=()=>false;
  },{cliente,carrito});
  await page.goto(sitio+'/?intro=no');
}
const enlaces = page => page.evaluate(()=>window.pedidosAbiertos);
const texto = enlace => new URL(enlace).searchParams.get('text');
const link = mensaje => /📸 Ver fotos de este pedido: (\S+)/u.exec(mensaje)?.[1];
const linea = (p,v,cantidad=1) => ({producto:p.id,variante:v.id,talla:'40',cantidad,precio:v.precio});

async function directo(page,p,numero=0,talla='40') {
  const tarjeta=page.locator('article.tarjeta[data-id="'+p.id+'"]');
  await tarjeta.getByRole('button',{name:/ver detalles/i}).click();
  const ficha=page.locator('.modal-producto');
  if(p.variantes.length>1) await ficha.locator('.variante-muestra').nth(numero).click();
  await ficha.locator('.talla[data-talla="'+talla+'"]').click();
  await ficha.locator('[data-accion="pedir-ahora"]').click();
}

test('pedido directo conserva el género y la foto de la segunda variante NEGRO',async({page,context,browser},info)=>{
  const back=simulacion();
  await back.montar(context);
  await iniciar(page);
  await directo(page,productos[0],1);
  await expect(page.locator('#envio-revision')).toBeVisible();
  await page.locator('#envio-autorizo-revision').check();
  await expect.poll(()=>back.guardados.size).toBe(1);
  await page.locator('#envio-enviar').click();
  if(!(await enlaces(page)).length){
    await expect(page.locator('#envio-aviso')).toContainText('listo');
    await page.locator('#envio-enviar').click();
  }
  const [enlace]=await enlaces(page), mensaje=texto(enlace);
  expect(new URL(enlace).host).toBe('api.whatsapp.com');
  expect(mensaje).toContain('* Talla EU: 40\n* Género: Dama\n* Cantidad: 1');
  expect(mensaje).toContain('REF-2');
  expect(mensaje).toContain(cliente.direccion);
  expect(mensaje).toContain('170.000');
  expect(back.solicitudes).toHaveLength(1);
  expect(JSON.stringify(back.solicitudes)).not.toMatch(/CLIENTE|direccion|telefono|nota|precio|subtotal/i);
  const proveedor=await browser.newContext({viewport:{width:390,height:840},acceptDownloads:true});
  let p;
  try {
    await back.montar(proveedor);
    await proveedor.addInitScript(() => {
      window.laminaPrueba = { textos: [], fotos: [] };
      const canvas = CanvasRenderingContext2D.prototype;
      const fillText = canvas.fillText, drawImage = canvas.drawImage;
      canvas.fillText = function(texto, ...args) {
        window.laminaPrueba.textos.push(texto);
        return fillText.call(this, texto, ...args);
      };
      canvas.drawImage = function(img, ...args) {
        window.laminaPrueba.fotos.push({url:img.src, proporcion:args[2]/args[3]});
        return drawImage.call(this, img, ...args);
      };
    });
    p=await proveedor.newPage();
    await p.goto(link(mensaje));
    await expect(p.locator('.ficha')).toContainText('Dama');
    await expect(p.locator('.ficha')).toContainText('REF-2');
    await expect(p.locator('.foto img')).toHaveAttribute('src',/pedido-2/);
    await expect.poll(()=>p.locator('.foto img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
    await expect(p.locator('main')).not.toContainText(cliente.direccion);
    expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    if(process.env.GT_FOTOS_PEDIDO) await p.screenshot({path:join(process.env.GT_FOTOS_PEDIDO,info.project.name+'-390.png')});
    const [archivo]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Descargar imagen del pedido'}).click()]);
    const jpeg=readFileSync(await archivo.path());
    expect([...jpeg.subarray(0,3)]).toEqual([255,216,255]);
    expect(jpeg.length).toBeGreaterThan(8000);
    const lamina=await p.evaluate(()=>window.laminaPrueba);
    expect(lamina.textos).toEqual(expect.arrayContaining(['1. FICTICIA COMETA','Género: Dama','Referencia: REF-2','Talla EU: 40','Cantidad: 1','Color: NEGRO']));
    expect(lamina.textos.join(' ')).not.toMatch(/CLIENTE|CALLE|170\.000|Total/);
    expect(lamina.fotos).toHaveLength(1);
    expect(lamina.fotos[0].url).toContain('pedido-2.webp');
    expect(lamina.fotos[0].proporcion).toBeCloseTo(440/280);
    if(process.env.GT_FOTOS_PEDIDO) await archivo.saveAs(join(process.env.GT_FOTOS_PEDIDO,info.project.name+'-pedido.jpg'));
    await p.setViewportSize({width:1366,height:900});
    if(process.env.GT_FOTOS_PEDIDO) await p.screenshot({path:join(process.env.GT_FOTOS_PEDIDO,info.project.name+'-1366.png')});
  } finally{
    if (p && !p.isClosed()) await p.close();
    await proveedor.close();
  }
});

test('carrito largo, género por línea, fotos ausentes y JPEG numerados',async({page,context},info)=>{
  const extras=Array.from({length:8},(_,i)=>({id:'p-'+i,nombre:'COMETA EXTRA PARA EL PEDIDO '+i,marca:'FICTICIA',publico:'unisex',variantes:[variante(10+i)]}));
  const lista=[...productos,...extras];
  const back=simulacion(lista);
  await back.montar(context);
  await iniciar(page,{carrito:lista.map(p=>linea(p,p.variantes[0]))});
  await page.locator('#boton-carrito').click();
  await page.locator('#carrito-autorizo').check();
  await expect.poll(()=>back.guardados.size).toBe(1);
  await page.evaluate(()=>CONFIG.limiteEnlaceWhatsApp=900);
  if (await page.evaluate(()=>pedidoCarritoActual()?.mensaje.includes('📸'))===false) await expect.poll(()=>page.evaluate(()=>pedidoCarritoActual()?.mensaje.includes('📸'))).toBe(true);
  await page.locator('#carrito-enviar').click();
  const corto=(await enlaces(page))[0];
  expect(corto.length).toBeLessThanOrEqual(900);
  const completo=page.locator('#carrito-mensaje-completo');
  await expect(completo).toBeVisible();
  const pedido=await completo.inputValue();
  expect(link(pedido)).toBe(link(texto(corto)));
  expect([...pedido.matchAll(/Género: ([^\n]+)/g)].slice(0,4).map(m=>m[1])).toEqual(['Dama','Hombre','Unisex','Por confirmar']);
  expect(pedido).toContain(cliente.nombre);
  await page.goto(link(pedido));
  await expect(page.locator('.ficha')).toHaveCount(12);
  await page.locator('.ficha').nth(3).scrollIntoViewIfNeeded();
  await expect(page.locator('.ficha').nth(3)).toContainText('Foto no disponible · REF-5');
  await expect(page.locator('main')).not.toContainText(cliente.nombre);
  await page.getByRole('button',{name:'Descargar imagen del pedido'}).click();
  await expect(page.getByRole('link',{name:/Descargar parte/})).toHaveCount(3,{timeout:30000});
  if(process.env.GT_FOTOS_PEDIDO) {
    await page.setViewportSize({width:1366,height:900});
    await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:join(process.env.GT_FOTOS_PEDIDO,info.project.name+'-carrito-1366.png')});
  }
});

test('respuesta tardía y doble clic, reintento, envío de texto y consulta independiente',async({page,context})=>{
  const back=simulacion();
  const liberar = new Map();
  back.retener((i)=>i<=2?new Promise(r=>{liberar.set(i,r);}):Promise.resolve());
  await back.montar(context);
  const [p]=productos;
  await iniciar(page,{carrito:[linea(p,p.variantes[0])]});
  await page.locator('#boton-carrito').click();
  await page.locator('#carrito-autorizo').check();
  await expect.poll(()=>back.solicitudes.length).toBe(1);
  await page.evaluate(()=>cambiarCantidad(document.querySelector('[data-linea]').dataset.linea,1));
  await page.locator('#carrito-enviar').dblclick();
  await expect.poll(()=>liberar.size).toBe(2);
  liberar.get(1)();
  await expect.poll(()=>back.guardados.size).toBe(1);
  expect(await enlaces(page)).toHaveLength(0);
  liberar.get(2)();
  await expect(page.locator('#carrito-notificacion')).toContainText('listo');
  await page.locator('#carrito-enviar').click();
  const pedido=texto((await enlaces(page))[0]);
  expect(pedido).toContain('* Cantidad: 2');
  expect(back.guardados.get(new URL(link(pedido)).hash.slice(1))[0].cantidad).toBe(2);

  await page.goto(sitio+'/?intro=no');
  back.fallo(true);
  await directo(page,productos[2]);
  await page.locator('#envio-autorizo-revision').check();
  await expect(page.locator('#envio-enviar-sin-fotos')).toBeVisible();
  await page.locator('#envio-enviar').click();
  await expect(page.locator('#envio-enviar-sin-fotos')).toBeVisible();
  const dos=back.solicitudes.slice(-2);
  expect(dos[0].p_operacion).toBe(dos[1].p_operacion);
  await page.locator('#envio-enviar-sin-fotos').click();
  expect(texto((await enlaces(page))[0])).toContain('Género: Unisex');
  expect(link(texto((await enlaces(page))[0]))).toBeUndefined();

  await page.goto(sitio+'/?intro=no');
  await directo(page,productos[1],0,'41');
  const consulta=texto((await enlaces(page))[0]);
  expect(consulta).toContain('41');
  expect(consulta).not.toMatch(/Género:|Ver fotos de este pedido/);
  await page.goto(sitio+'/pedido/#invalido');
  await expect(page.locator('#estado')).toContainText('venció');
});
