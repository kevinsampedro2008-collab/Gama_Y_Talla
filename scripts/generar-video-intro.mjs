/* Gama & Talla · Vídeos y pósteres de respaldo de la presentación (se ejecuta A MANO, en un equipo local).
 *
 *   node scripts/generar-video-intro.mjs --ffmpeg <ruta a ffmpeg> --temporal <carpeta FUERA del repositorio>
 *        [--solo vertical|amplio|posters] [--modelo assets/images/models/af1-model.glb] [--crf-vertical 24]
 *        [--crf-amplio 24] [--sin-gpu] [--reutilizar-cuadros]
 *
 * Renderiza la MISMA escena de la presentación (assets/js/catalog-intro-escena.js: modelo, cámara, luces y
 * guion) en Chromium (Playwright, ya instalado para las pruebas), cuadro a cuadro y con el tiempo fijado, de
 * modo que el resultado no depende de la velocidad del equipo. Cada cuadro es la composición real de la capa:
 * el fondo con su luz (catalog-intro.css) y el lienzo 3D, sin textos (los textos siguen siendo HTML).
 *
 *   presentacion-vertical.mp4  720 × 1440  celular en vertical (formato «compacto»)
 *   presentacion-amplia.mp4   1920 × 1080  computador y celular acostado
 *   poster-amplio.webp / poster-compacto.webp  la zapatilla en la pose del cierre, recortada y con transparencia
 *
 * Los vídeos empiezan en el segundo 2,2 del guion (antes solo hay oscuridad y la apertura en HTML) y siguen
 * hasta 16,8 (la salida empieza en 16,0). MP4 H.264 High 4.0, 30 cuadros/s, yuv420p BT.709, sin pista de audio y
 * con el índice al principio («faststart») para reproducirse mientras se descarga. Antes de pasar a 8 bits se añade
 * un tramado fijo muy suave (ruido uniforme de ±2 sin variación entre cuadros): sin él, el degradado oscuro del
 * fondo se convierte en anillos visibles; al no cambiar entre cuadros, apenas aumenta el peso.
 * --reutilizar-cuadros vuelve a codificar con los cuadros ya renderizados en --temporal.
 *
 * Los cuadros y archivos intermedios quedan en --temporal (fuera del repositorio). Netlify NO ejecuta esto:
 * solo publica los archivos resultantes (scripts/preparar-publicacion.mjs los versiona por contenido).
 * El modelo original no se modifica.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const valor = (nombre, porDefecto) => { const i = args.indexOf(nombre); return i >= 0 && args[i + 1] ? args[i + 1] : porDefecto; };
const FFMPEG = valor('--ffmpeg', process.env.FFMPEG || '');
const TEMPORAL = path.resolve(valor('--temporal', ''));
const SOLO = valor('--solo', '');
const MODELO = valor('--modelo', 'assets/images/models/af1-model.glb');
const SALIDA = path.join(RAIZ, 'assets/images/intro');
const FPS = 30;
const INICIO = 2.2; // = AJUSTES.puntoDeEspera de catalog-intro.js
const FIN = 16.8;
const T_POSTER = 16.0;

// Encuadres del vídeo vertical: los de «compacto» con algo más de margen lateral, porque en celulares más
// alargados que 1:2 el vídeo se recorta por los lados (y en los más anchos, arriba y abajo).
const FORMATOS = {
  vertical: {
    archivo: 'presentacion-vertical.mp4', ancho: 720, alto: 1440, escala: 1.5, formato: 'compacto',
    crf: Number(valor('--crf-vertical', 24)), maxrate: '4M',
    encuadres: { normal: { cx: 0, cy: 0.2, w: 1.84, h: 1.06 }, cierre: { cx: 0, cy: 0.32, w: 1.8, h: 0.84 } }
  },
  amplio: {
    archivo: 'presentacion-amplia.mp4', ancho: 1920, alto: 1080, escala: 1.5, formato: 'amplio',
    crf: Number(valor('--crf-amplio', 24)), maxrate: '6M', encuadres: null
  }
};
const POSTERES = [
  { archivo: 'poster-amplio.webp', ancho: 1920, alto: 1080, escala: 3, formato: 'amplio', maximo: 1600 },
  { archivo: 'poster-compacto.webp', ancho: 720, alto: 1440, escala: 2, formato: 'compacto', maximo: 1080 }
];

function fallar(mensaje) { console.error(mensaje); process.exit(1); }
if (!FFMPEG || !fs.existsSync(FFMPEG)) fallar('Indica FFmpeg con --ffmpeg <ruta> (o la variable FFMPEG). Debe incluir libx264 y libwebp.');
if (!valor('--temporal', '')) fallar('Indica --temporal <carpeta> fuera del repositorio para los cuadros.');
if (TEMPORAL === RAIZ || TEMPORAL.startsWith(RAIZ + path.sep)) fallar('La carpeta temporal debe estar FUERA del repositorio.');
if (!fs.existsSync(path.join(RAIZ, MODELO))) fallar(`No existe el modelo ${MODELO}.`);
fs.mkdirSync(TEMPORAL, { recursive: true });

// Página de render: la capa de la presentación sin textos (mismo CSS y misma escena).
const PAGINA = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<link rel="stylesheet" href="/assets/css/catalog-intro.css">
<style>html,body{margin:0;overflow:hidden;background:#100904}.intro{display:block}
html.transparente,html.transparente body,html.transparente .intro{background:transparent}html.transparente .intro-fondo{display:none}</style>
<script type="importmap">{"imports":{"three":"/assets/vendor/three-0.165.0/build/three.module.min.js","three/addons/":"/assets/vendor/three-0.165.0/examples/jsm/"}}</script>
</head><body><div class="intro"><div class="intro-escenario"><div class="intro-fondo" id="fondo"></div><div class="intro-lienzo" id="lienzo"></div></div></div>
<script type="module">
import { prepararModelo, crearEscena } from "/assets/js/catalog-intro-escena.js";
let escena;
window.__preparar = async ({ modelo, formato, encuadres, pixeles, transparente }) => {
  document.documentElement.classList.toggle("transparente", transparente);
  const buffer = await (await fetch(modelo)).arrayBuffer();
  const preparado = await prepararModelo(buffer, { tamanoTextura: 4096 });
  escena = crearEscena({ contenedor: document.getElementById("lienzo"), preparado, formato, encuadres,
    calidad: { pixeles, pisoPixeles: pixeles, antialias: true, precision: "highp", sombra: true } });
  escena.precalentar();
  return escena.info();
};
window.__cuadro = (t) => {
  const luz = escena.actualizar(t);
  document.getElementById("fondo").style.setProperty("--intro-luz", luz.toFixed(3));
};
// Póster: solo el lienzo (fondo transparente), recortado al contorno de la zapatilla con un margen pequeño.
// La sombra de contacto es negra y casi transparente en su borde: no cuenta para el contorno (sobre el fondo
// oscuro, su borde recortado no se ve), así la zapatilla aprovecha toda la zona del póster.
window.__poster = async (t) => {
  escena.actualizar(t);
  const imagen = new Image();
  imagen.src = escena.exportar();
  await imagen.decode();
  const c = document.createElement("canvas");
  c.width = imagen.width; c.height = imagen.height;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(imagen, 0, 0);
  const datos = x.getImageData(0, 0, c.width, c.height).data;
  let minX = c.width, minY = c.height, maxX = -1, maxY = -1;
  for (let y = 0; y < c.height; y += 1) for (let i = 0; i < c.width; i += 1) {
    const k = (y * c.width + i) * 4;
    if (datos[k + 3] > 24 && datos[k] + datos[k + 1] + datos[k + 2] > 90) { if (i < minX) minX = i; if (i > maxX) maxX = i; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  const margen = Math.round(Math.max(maxX - minX, maxY - minY) * 0.02);
  minX = Math.max(0, minX - margen); minY = Math.max(0, minY - margen);
  maxX = Math.min(c.width - 1, maxX + margen); maxY = Math.min(c.height - 1, maxY + margen);
  const r = document.createElement("canvas");
  r.width = maxX - minX + 1; r.height = maxY - minY + 1;
  r.getContext("2d").drawImage(c, minX, minY, r.width, r.height, 0, 0, r.width, r.height);
  return { png: r.toDataURL("image/png"), ancho: r.width, alto: r.height };
};
</script></body></html>`;

const TIPOS = { '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.html': 'text/html' };
const servidor = http.createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  if (ruta === '/__generar.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(PAGINA); }
  const archivo = path.join(RAIZ, ruta);
  if (!archivo.startsWith(path.join(RAIZ, 'assets') + path.sep) || !fs.existsSync(archivo)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(archivo)] || 'application/octet-stream' });
  fs.createReadStream(archivo).pipe(res);
});
await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${servidor.address().port}`;
const navegador = await chromium.launch({ args: args.includes('--sin-gpu') ? [] : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });

function ffmpeg(lista) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...lista], { encoding: 'utf8' });
  if (r.status !== 0) fallar(`FFmpeg falló: ${r.stderr}`);
}
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const informe = { modelo: MODELO, fps: FPS, inicio: INICIO, fin: FIN, generado: new Date().toISOString(), archivos: [] };

async function abrir(ancho, alto, escala) {
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: escala });
  const pagina = await contexto.newPage();
  await pagina.goto(`${base}/__generar.html`);
  await pagina.waitForFunction(() => typeof window.__preparar === 'function');
  return { contexto, pagina };
}

try {
  for (const [nombre, f] of Object.entries(FORMATOS)) {
    if (SOLO && SOLO !== nombre) continue;
    const carpeta = path.join(TEMPORAL, `cuadros-${nombre}`);
    const total = Math.round((FIN - INICIO) * FPS);
    const completos = fs.existsSync(carpeta) && fs.readdirSync(carpeta).filter((x) => x.endsWith('.png')).length === total + 1;
    if (args.includes('--reutilizar-cuadros') && completos) {
      console.log(`${nombre}: se reutilizan ${total + 1} cuadros de ${carpeta}`);
    } else {
      fs.rmSync(carpeta, { recursive: true, force: true });
      fs.mkdirSync(carpeta, { recursive: true });
      const { contexto, pagina } = await abrir(f.ancho, f.alto, f.escala);
      const info = await pagina.evaluate((o) => window.__preparar(o), { modelo: `/${MODELO}`, formato: f.formato, encuadres: f.encuadres, pixeles: f.escala, transparente: false });
      console.log(`${nombre}: ${total + 1} cuadros de ${f.ancho}×${f.alto} (render a ×${f.escala}; ${info.triangulos} triángulos)`);
      for (let i = 0; i <= total; i += 1) {
        await pagina.evaluate((t) => window.__cuadro(t), INICIO + i / FPS);
        await pagina.screenshot({ path: path.join(carpeta, `c${String(i).padStart(4, '0')}.png`), animations: 'disabled', caret: 'hide' });
        if (i % 60 === 0) console.log(`  ${i}/${total}`);
      }
      await contexto.close();
    }
    const destino = path.join(SALIDA, f.archivo);
    ffmpeg(['-framerate', String(FPS), '-i', path.join(carpeta, 'c%04d.png'),
      '-vf', `scale=${f.ancho}:${f.alto}:flags=lanczos+accurate_rnd+full_chroma_int,noise=alls=2:allf=u,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(f.crf), '-profile:v', 'high', '-level:v', '4.0',
      '-maxrate', f.maxrate, '-bufsize', `${parseInt(f.maxrate, 10) * 2}M`, '-g', String(FPS * 2), '-keyint_min', String(FPS),
      '-aq-mode', '3', '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709:fullrange=off',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
      '-an', '-movflags', '+faststart', destino]);
    informe.archivos.push({ archivo: f.archivo, ancho: f.ancho, alto: f.alto, crf: f.crf, bytes: fs.statSync(destino).size, sha256: sha(destino) });
  }
  if (!SOLO || SOLO === 'posters') {
    for (const p of POSTERES) {
      const { contexto, pagina } = await abrir(p.ancho, p.alto, p.escala);
      await pagina.evaluate((o) => window.__preparar(o), { modelo: `/${MODELO}`, formato: p.formato, encuadres: null, pixeles: p.escala, transparente: true });
      const r = await pagina.evaluate((t) => window.__poster(t), T_POSTER);
      await contexto.close();
      const png = path.join(TEMPORAL, p.archivo.replace('.webp', '.png'));
      fs.writeFileSync(png, Buffer.from(r.png.split(',')[1], 'base64'));
      const destino = path.join(SALIDA, p.archivo);
      ffmpeg(['-i', png, '-vf', `scale='min(${p.maximo},iw)':-2:flags=lanczos`, '-c:v', 'libwebp', '-pix_fmt', 'yuva420p', '-quality', '86', '-compression_level', '6', destino]);
      informe.archivos.push({ archivo: p.archivo, recorte: `${r.ancho}×${r.alto}`, bytes: fs.statSync(destino).size, sha256: sha(destino) });
    }
  }
} finally {
  await navegador.close();
  servidor.close();
}
fs.writeFileSync(path.join(TEMPORAL, 'informe.json'), `${JSON.stringify(informe, null, 2)}\n`);
for (const a of informe.archivos) console.log(`${a.archivo}  ${(a.bytes / 1024).toFixed(0)} KB  ${a.sha256.slice(0, 12)}`);
