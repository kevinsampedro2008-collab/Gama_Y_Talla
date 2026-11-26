// @ts-check
/* Etapa 24 · Lógica de la exportación de WhatsApp (exportacion-chat.js) y del ZIP (leer-zip.js). Sin sesión, sin red y
 * sin escrituras: se ejecuta en la página del panel del entorno aislado. Datos ficticios. */
import { test, expect } from '@playwright/test';
import { vigilar, propios, crearZip, chat, cab, LRM, nombreFoto } from './ayudas24.js';

const SITIO = process.env.SITIO || 'http://127.0.0.1:8770';
let problemas;
test.beforeEach(async ({ page }) => {
  problemas = vigilar(page);
  await page.goto(`${SITIO}/admin/`);
  await page.waitForFunction(() => Boolean(window.GamaTallaExportacion && window.GamaTallaZip && window.GamaTallaCatalogoPdf && window.GamaTallaTextoProveedor));
});
test.afterEach(() => { expect(propios(problemas)).toEqual([]); });

const D = '2026-11-23';
const leer = (page, texto, opciones = {}) => page.evaluate(([t, o]) => {
  const r = window.GamaTallaExportacion.analizar(t, o);
  return { ...r, mensajes: r.mensajes };
}, [texto, opciones]);

test('formato real de iPhone: varias líneas, marcas Unicode, a. m./p. m., adjunto al final, omitida y sistema', async ({ page }) => {
  const f = nombreFoto(3005, D, '17:26:35');
  const texto = `${cab(D, '00:00:01', 'Grupo')}${LRM}Los mensajes y las llamadas están cifrados de extremo a extremo.\r\n`
    + `${cab(D, '17:26:35', '~\u202fProveedor', { marca: true })}LACOSTE ELITE P24\r\n\r\nHombre $120.000\r\n40 al 44 Euro ${LRM}<adjunto: ${f}>\r\n`
    + `${cab(D, '00:15:09', '\u202a+57 300 0000000\u202c')}VALENTINO PLATAFORMA P24\r\n$115.000\r\nTallas EU 36 al 39\r\nPor caja $105.000 ${LRM}imagen omitida\r\n`
    + `${cab(D, '12:00:00', 'Proveedor')}Mañana les mando la imagen que se omitió\r\ncitando: [23/11/2026, 5:00 p. m.] Otro: hola\r\n`
    + `${cab(D, '12:01:00', 'Proveedor', { marca: true })}${LRM}<adjunto: 00003010-VIDEO-2026-11-23-12-01-00.mp4>\r\n`
    + `${cab(D, '12:02:00', 'Proveedor', { marca: true })}CATALOGO.pdf • ${LRM}12 páginas ${LRM}<adjunto: 00003011-CATALOGO.pdf>\r\n`
    + `${cab(D, '12:03:00', 'Proveedor')}${LRM}Se eliminó este mensaje.\r\n`
    + `${cab(D, '12:04:00', 'Proveedor')}Llegó $90.000 ${LRM}<Se editó este mensaje.>\r\n`
    + `${cab(D, '12:05:00', 'Ana')}${LRM}Ana cambió el ícono de este grupo.\r\n`;
  const r = await leer(page, texto);
  expect([r.formato, r.orden, r.ambiguo, r.conSegundos, r.mensajes.length]).toEqual(['corchetes+s', 'dma', false, true, 9]);
  const [sis, lac, val, cita, vid, doc, eli, edi, ico] = r.mensajes;
  expect([sis.tipo, sis.texto.includes('cifrados')]).toEqual(['sistema', true]);
  expect([lac.remitente, lac.fecha, lac.hora, lac.texto]).toEqual(['Proveedor', D, '17:26:35', 'LACOSTE ELITE P24\n\nHombre $120.000\n40 al 44 Euro']);
  expect(lac.huecos).toEqual([{ tipo: 'adjunto', nombre: f, clase: 'imagen', i: 0 }]);
  expect(lac.original).toContain(`<adjunto: ${f}>`);
  expect([val.remitente, val.hora, val.texto.endsWith('Por caja $105.000')]).toEqual(['+57 300 0000000', '00:15:09', true]);
  expect(val.huecos).toEqual([{ tipo: 'omitido', nombre: '', clase: 'imagen', i: 0 }]);
  // Un encabezado citado con OTRO formato es texto; «imagen que se omitió» no es una omisión.
  expect([cita.texto.split('\n').length, cita.huecos.length, cita.tipo]).toEqual([2, 0, 'mensaje']);
  expect([vid.huecos[0].clase, doc.huecos[0].clase, eli.tipo, edi.tipo, edi.texto, ico.tipo]).toEqual(['video', 'pdf', 'eliminado', 'mensaje', 'Llegó $90.000', 'sistema']);
  expect(r.dias).toEqual([{ fecha: D, mensajes: 6, fotos: 1, omitidas: 1, pdf: 1 }]);
});

test('Android, copiado y sin segundos; formato desconocido y fechas que no cuadran', async ({ page }) => {
  const android = await leer(page, '23/11/26, 5:26 p. m. - Los mensajes están cifrados de extremo a extremo.\n23/11/26, 5:27 p. m. - Proveedor: IMG-20261123-WA0001.jpg (archivo adjunto)\nNIKE P24 $100.000\nTallas 40 al 42\n23/11/26, 5:28 p. m. - Proveedor: <Multimedia omitido>\n23/11/26, 5:29 p. m. - Proveedor cambió el asunto de "A: B" a "C: D"\n');
  expect([android.formato, android.conSegundos, android.mensajes.map((m) => m.tipo)]).toEqual(['guion', false, ['sistema', 'mensaje', 'mensaje', 'sistema']]);
  expect([android.mensajes[1].texto, android.mensajes[1].huecos[0].nombre, android.mensajes[1].hora]).toEqual(['NIKE P24 $100.000\nTallas 40 al 42', 'IMG-20261123-WA0001.jpg', '17:27:00']);
  expect(android.mensajes[2].huecos[0]).toMatchObject({ tipo: 'omitido', clase: 'multimedia' });
  const copia = await leer(page, '[5:26 p. m., 23/11/2026] Proveedor: hola\n[12:05 a. m., 24/11/2026] Proveedor: chao');
  expect([copia.formato, copia.mensajes.map((m) => `${m.fecha} ${m.hora}`)]).toEqual(['copia', ['2026-11-23 17:26:00', '2026-11-24 00:05:00']]);
  const nada = await leer(page, 'una lista\nde cosas\n$100.000');
  expect([nada.mensajes.length, nada.avisos[0]]).toEqual([0, expect.stringContaining('No se reconoce el formato')]);
  const roto = await leer(page, '[23/11/26, 5:26:35 p. m.] A: x\n[11/23/26, 5:26:36 p. m.] A: y');
  expect([roto.mensajes.length, roto.avisos[0]]).toEqual([0, expect.stringContaining('no siguen un mismo orden')]);
  const imposible = await leer(page, '[31/02/26, 5:26:35 p. m.] A: x');
  expect(imposible.mensajes.length).toBe(0);
});

test('orden día/mes: ambiguo hasta confirmarlo, o demostrado por el nombre de los adjuntos; zona horaria e instante', async ({ page }) => {
  const sin = '[05/11/26, 5:26:35 p. m.] A: NIKE $100.000\n[06/11/26, 5:26:35 p. m.] A: hola';
  const a = await leer(page, sin);
  expect([a.ambiguo, a.orden, a.posibles, a.mensajes[0].fecha]).toEqual([true, 'dma', ['dma', 'mda'], '2026-11-05']);
  const b = await leer(page, sin, { orden: 'mda' });
  expect([b.ambiguo, b.mensajes[0].fecha]).toEqual([false, '2026-05-11']);
  const c = await leer(page, `${sin}\n${LRM}[07/11/26, 5:26:35 p. m.] A: ${LRM}<adjunto: 00000001-PHOTO-2026-11-07-17-26-35.jpg>`);
  expect([c.ambiguo, c.orden, c.prueba]).toEqual([false, 'dma', 'Comprobado con la fecha del nombre de 1 adjunto.']);
  const d = await leer(page, `${sin}\n${LRM}[11/07/26, 5:26:35 p. m.] A: ${LRM}<adjunto: 00000001-PHOTO-2026-11-07-17-26-35.jpg>`);
  expect([d.ambiguo, d.orden, d.mensajes[2].fecha]).toEqual([false, 'mda', '2026-11-07']);
  const z = await page.evaluate(() => { const X = window.GamaTallaExportacion; return [X.instante('2026-11-23', '17:26:35', 'America/Bogota'), X.instante('2026-11-23', '23:30:00', 'America/Bogota'), X.instante('2026-07-01', '00:30:00', 'Europe/Madrid'), X.zonaValida('America/Bogota'), X.zonaValida('Marte/Olimpo')]; });
  expect(z).toEqual(['2026-11-23T22:26:35', '2026-11-24T04:30:00', '2026-06-30T22:30:00', true, false]);
});

test('nombres: exacto, en carpetas, otra normalización, mayúsculas, repetidos y faltantes', async ({ page }) => {
  const r = await page.evaluate(() => {
    const X = window.GamaTallaExportacion;
    const archivos = ['a/FOTO-1.jpg', 'FOTO-2.jpg', 'x/rep.jpg', 'y/rep.jpg', 'ni\u006e\u0303o.jpg', 'Ma.JPG', 'caf\u00e9.jpg', 'cafe\u0301.jpg'].map((ruta, i) => ({ id: `a${i}`, ruta, nombre: X.base(ruta), bytes: 1 }));
    const ind = X.indexar(archivos);
    const b = (n) => { const x = X.buscar(n, ind); return [x.estado, x.archivo?.ruta || null, x.candidatos.length, x.via]; };
    return { exacto: b('FOTO-1.jpg'), marca: b('\u200eFOTO-2.jpg'), rep: b('rep.jpg'), nfc: b('nin\u0303o.jpg'.normalize('NFC')), mayus: b('ma.jpg'), choque: b('caf\u00e9.jpg'), falta: b('FOTO-9.jpg'), parecido: b('FOTO-1 (1).jpg'), ign: [X.ignorado('__MACOSX/._a.jpg'), X.ignorado('a/.DS_Store'), X.ignorado('a/b.jpg')] };
  });
  expect(r).toEqual({ exacto: ['encontrado', 'a/FOTO-1.jpg', 1, 'exacto'], marca: ['encontrado', 'FOTO-2.jpg', 1, 'exacto'], rep: ['ambiguo', null, 2, ''], nfc: ['encontrado', 'ni\u006e\u0303o.jpg', 1, 'normalizado'],
    mayus: ['falta', null, 1, ''], choque: ['ambiguo', null, 2, ''], falta: ['falta', null, 0, ''], parecido: ['falta', null, 0, ''], ign: [true, true, false] });
});

test('grupos: exactos y propuestas acotadas por mensajes seguidos, remitente, tiempo, omisiones y avisos', async ({ page }) => {
  const foto = (h, mas = {}) => ({ f: D, h, foto: nombreFoto(Number(h.replace(/:/g, '')), D, h), ...mas });
  const texto = chat([
    foto('10:00:00'), foto('10:00:05'), { f: D, h: '10:01:00', t: 'NIKE AIR P24 $100.000\n40 al 44 Euro' }, // propuesta con un texto
    foto('10:10:00'), foto('10:10:20', { t: 'PUMA SUEDE P24 $90.000\nEU 36 al 39' }), // propuesta con la foto descrita
    foto('10:20:00'), { f: D, h: '10:20:10', de: 'Otra persona', t: 'ADIDAS P24 $80.000 EU 40' }, // otro remitente: no
    foto('10:30:00'), { f: D, h: '10:30:05', t: 'Buenos días' }, { f: D, h: '10:30:20', t: 'VANS P24 $70.000 EU 40' }, // mensaje en medio: no
    foto('10:40:00'), { f: D, h: '10:44:00', t: 'ON P24 $60.000 EU 41' }, // demasiado tiempo: no
    foto('10:50:00'), { f: D, h: '10:50:05', omitida: true }, foto('10:50:10'), { f: D, h: '10:50:40', t: 'FILA P24 $50.000 EU 38' }, // la omitida conserva su lugar
    foto('11:00:00', { t: 'HUGO BOSS $125.000' }), foto('11:00:05', { t: 'HUGO BOSS $125.000' }), // mismo texto: dos grupos
    foto('11:10:00'), { f: D, h: '11:10:05', archivo: '00000001-VIDEO-2026-11-23-11-10-05.mp4' }, { f: D, h: '11:10:20', t: 'DIESEL P24 $40.000 EU 40' }, // vídeo en medio
    { f: D, h: '11:20:00', t: 'VALENTINO P24 $115.000\nTallas EU 36 al 39', omitida: true }, foto('11:20:05') // la foto siguiente NO ocupa la omitida
  ]);
  const r = await page.evaluate((t) => {
    const X = window.GamaTallaExportacion;
    const L = X.analizar(t);
    const grupos = X.agrupar(L.mensajes, (m) => /\$/.test(m.texto));
    const hora = (id) => L.mensajes.find((m) => m.id === id.split('-')[0])?.hora;
    return grupos.map((g) => ({ p: g.piezas.map(hora), d: g.desc ? hora(g.desc) : '', prop: g.propuesta ? [hora(g.propuesta.desc), g.propuesta.grupo ? 'foto' : 'texto'] : null }));
  }, texto);
  expect(r).toEqual([
    { p: ['10:00:00', '10:00:05'], d: '', prop: ['10:01:00', 'texto'] },
    { p: ['10:10:00'], d: '', prop: ['10:10:20', 'foto'] }, { p: ['10:10:20'], d: '10:10:20', prop: null },
    { p: ['10:20:00'], d: '', prop: null }, { p: [], d: '10:20:10', prop: null },
    { p: ['10:30:00'], d: '', prop: null }, { p: [], d: '10:30:20', prop: null },
    { p: ['10:40:00'], d: '', prop: null }, { p: [], d: '10:44:00', prop: null },
    { p: ['10:50:00', '10:50:05', '10:50:10'], d: '', prop: ['10:50:40', 'texto'] },
    { p: ['11:00:00'], d: '11:00:00', prop: null }, { p: ['11:00:05'], d: '11:00:05', prop: null },
    { p: ['11:10:00'], d: '', prop: null }, { p: [], d: '11:10:20', prop: null },
    { p: ['11:20:00'], d: '11:20:00', prop: null }, { p: ['11:20:05'], d: '', prop: null }
  ]);
  // Una tarde entera del mismo remitente no es un grupo: se corta por el tiempo total y por la cantidad.
  const largas = chat(Array.from({ length: 45 }, (_, i) => foto(`15:${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)));
  const tam = await page.evaluate((t) => { const X = window.GamaTallaExportacion; return X.agrupar(X.analizar(t).mensajes, () => true).map((g) => g.piezas.length); }, largas);
  expect(tam.reduce((a, b) => a + b, 0)).toBe(45);
  expect(Math.max(...tam)).toBeLessThanOrEqual(20);
  expect(tam.length).toBeGreaterThan(2);
});

test('clasificación: calzado, otros artículos, prendas con tallas numéricas y mensajes sin datos', async ({ page }) => {
  const r = await page.evaluate(() => {
    const X = window.GamaTallaExportacion;
    const c = (t) => X.clasificar(t, window.GamaTallaCatalogoPdf).tipo;
    return [c('NIKE AIR P24 $100.000\n40 al 44 Euro'), c('RELOJ BOSS $90.000'), c('PERFUME LACOSTE 100 ML'), c('JEAN LEVIS\nTallas 28 al 36 $70.000'), c('LEVIS 501\nTallas 28 30 32 34'), c('TALLAS 36 AL 39 $80.000'), c('BLUSA TALLA 36'), c('LOCION HUGO BOSS $60.000'), c('CAMISETA NIKE S M L'), c('Buenos días')];
  });
  expect(r).toEqual(['calzado', 'otro', 'otro', 'revisar', 'revisar', 'calzado', 'revisar', 'otro', 'otro', 'revisar']);
});

test('identidad de un mensaje: no depende del archivo, su prefijo, la posición ni el ZIP; otra fecha o precio es otro mensaje', async ({ page }) => {
  const m = (h, t, mas = {}) => ({ f: D, h, t, ...mas });
  const uno = chat([m('10:00:00', 'NIKE P24 $100.000', { foto: nombreFoto(3005, D, '10:00:00') }), { f: D, h: '10:00:05', foto: nombreFoto(3006, D, '10:00:05') }, { f: D, h: '10:00:05', foto: nombreFoto(3007, D, '10:00:05') }]);
  // Otra exportación: con mensajes antes, otros prefijos, y la foto omitida.
  const dos = chat([{ f: '2026-11-20', h: '09:00:00', t: 'Hola' }, m('10:00:00', 'NIKE  P24 $100.000', { omitida: true }), { f: D, h: '10:00:05', foto: nombreFoto(12, D, '10:00:05') }, { f: D, h: '10:00:05', omitida: true },
    m('18:00:00', 'NIKE P24 $100.000', { foto: nombreFoto(99, D, '18:00:00') }), m('18:01:00', 'NIKE P24 $95.000', { foto: nombreFoto(99, D, '18:00:00') })]);
  const r = await page.evaluate(async ([a, b]) => {
    const X = window.GamaTallaExportacion;
    const ids = async (t) => { const L = X.analizar(t); const k = await X.identificar(L.mensajes, 'America/Bogota', window.GamaTallaCatalogoPdf.sha256); return L.mensajes.filter((x) => x.tipo === 'mensaje').map((x) => k.get(x.id)); };
    const [x, y] = [await ids(a), await ids(b)];
    return { mismas: [x[0].clave === y[1].clave, x[1].clave === y[2].clave, x[2].clave === y[3].clave], distintas: new Set([...x, ...y].map((k) => k.clave)).size, iguales: x[1].iguales, largo: x[0].clave.length, laxas: [x[0].laxa === y[1].laxa, x[1].laxa] };
  }, [uno, dos]);
  expect(r).toEqual({ mismas: [true, true, true], distintas: 6, iguales: 2, largo: 64, laxas: [true, ''] });
});

// ------------------------------------------------------------------ ZIP
const abrirZip = (page, buffer) => page.evaluate(async (b64) => {
  const Z = window.GamaTallaZip;
  const bytes = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
  const blob = new Blob([bytes]);
  try {
    const r = await Z.indice(blob);
    const salida = [];
    for (const e of r.entradas) {
      if (e.problema || e.carpeta) { salida.push([e.ruta, e.problema || 'carpeta']); continue; }
      try { salida.push([e.ruta, await (await Z.abrir(blob, e)).text()]); } catch (x) { salida.push([e.ruta, `ERROR ${x.message}`]); }
    }
    return salida;
  } catch (x) { return x instanceof Z.ErrorZip ? x.message : `OTRO ${x.message}`; }
}, buffer.toString('base64'));

test('ZIP: guardado, deflate, ZIP64, carpetas, nombres Unicode y comentario', async ({ page }) => {
  const largo = Array.from({ length: 3000 }, (_, i) => `línea ${i * 7919 % 10007} con ñ 👟\n`).join('');
  const entradas = [{ ruta: 'chat/', datos: '', guardar: true }, { ruta: 'chat/_chat.txt', datos: largo }, { ruta: 'chat/niño.txt', datos: 'hola', guardar: true }, { ruta: 'vacío.txt', datos: '', guardar: true }];
  const esperado = [['chat/', 'carpeta'], ['chat/_chat.txt', largo], ['chat/niño.txt', 'hola'], ['vacío.txt', '']];
  expect(await abrirZip(page, crearZip(entradas, { comentario: 'hecho a mano' }))).toEqual(esperado);
  expect(await abrirZip(page, crearZip(entradas, { zip64: true }))).toEqual(esperado);
});

test('ZIP: rutas, cifrado, métodos, tamaños falsos, compresión anómala, superposición y archivos dañados', async ({ page }) => {
  const r = await abrirZip(page, crearZip([
    { ruta: '../fuera.txt', datos: 'x' }, { ruta: '/raiz.txt', datos: 'x' }, { ruta: 'C:/win.txt', datos: 'x' }, { ruta: 'a\\b.txt', datos: 'x' }, { ruta: 'a/../b.txt', datos: 'x' }, { ruta: 'con\u0001trol.txt', datos: 'x' },
    { ruta: 'cifrado.txt', datos: 'x', marcas: 1 }, { ruta: 'metodo.txt', datos: 'x', metodo: 12 }, { ruta: 'bomba.txt', datos: Buffer.alloc(4 * 1024 * 1024) },
    { ruta: 'menos.txt', datos: 'contenido más largo que lo declarado', bytes: 4 }, { ruta: 'crc.txt', datos: 'alterado', crc: 1 }, { ruta: 'crc0.txt', datos: 'alterado', crc: 1, guardar: true }, { ruta: 'bien.txt', datos: 'bien' }
  ]));
  expect(r).toEqual([['../fuera.txt', 'ruta que sale de su carpeta'], ['/raiz.txt', 'ruta absoluta'], ['C:/win.txt', 'ruta absoluta'], ['a\\b.txt', 'ruta con «\\»'], ['a/../b.txt', 'ruta que sale de su carpeta'], ['con\u0001trol.txt', 'ruta con caracteres de control'],
    ['cifrado.txt', 'cifrado con contraseña'], ['metodo.txt', 'método de compresión no admitido (12)'], ['bomba.txt', 'compresión anómala'], ['menos.txt', 'ERROR La entrada del ZIP es mayor de lo que declara: no se abre.'],
    ['crc.txt', 'ERROR La entrada del ZIP está dañada (no coincide su comprobación).'], ['crc0.txt', 'ERROR La entrada del ZIP está dañada (no coincide su comprobación).'], ['bien.txt', 'bien']]);
  const solapado = await abrirZip(page, crearZip([{ ruta: 'a.txt', datos: 'uno', guardar: true }, { ruta: 'b.txt', datos: 'dos', guardar: true, desplazamiento: 0 }]));
  expect(solapado[1]).toEqual(['b.txt', 'se superpone con otra entrada']);
  const bueno = crearZip([{ ruta: 'a.txt', datos: 'x'.repeat(500) }]);
  expect(await abrirZip(page, bueno.subarray(0, bueno.length - 30))).toContain('No es un ZIP válido');
  expect(await abrirZip(page, Buffer.from('esto no es un zip, solo texto corriente'))).toContain('No es un ZIP válido');
  expect(await page.evaluate(() => window.GamaTallaZip.LIMITES.bytesZip > 131774535)).toBe(true); // el de la exportación real
});
