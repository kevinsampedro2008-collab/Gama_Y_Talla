/* Etapa 27 · Utilidades de las pruebas de «Acciones de modelos» (publicar/ocultar/retirar/restaurar en lote) y de
 * «Restaurar» individual en las tarjetas retiradas. SOLO LOCAL (Supabase local, entorno aislado SITIO=8770).
 *
 * Catálogo FICTICIO de la marca «MARCA LOTE T27», creado antes de cada prueba y borrado después.
 */
import { entorno, servicio, borrarCatalogo } from '../etapa15/ayudas-panel.js';

export const MARCA = 'MARCA LOTE T27';
const FOTO = (n) => `assets/images/productos/editadas/zapatilla_0${n}.webp`;

export async function borrarTodo27() {
  const productos = await servicio('GET', `/rest/v1/productos?select=id,variantes(id)&marca=eq.${encodeURIComponent(MARCA)}`);
  if (productos.length) await borrarCatalogo({ productos, variantes: productos.flatMap((p) => p.variantes) });
}

/* Modelos (orden en el tablero):
 *   T27 PUBLICADO A, B     publicados y completos            → elegibles para Ocultar y Retirar
 *   T27 OCULTO A, B        ocultos y completos                → elegibles para Publicar y Retirar
 *   T27 INCOMPLETO         oculto, SIN público (falla «publicar»: queda pendiente con su motivo)
 *   T27 RETIRADO A, B      retirados                          → elegibles para Restaurar
 *   T27 AJENO              publicado; NUNCA se selecciona: sirve para comprobar que no cambia */
export async function crearCatalogo27() {
  const hace1h = new Date(Date.now() - 3600e3).toISOString();
  const nombres = ['T27 PUBLICADO A', 'T27 PUBLICADO B', 'T27 OCULTO A', 'T27 OCULTO B', 'T27 INCOMPLETO', 'T27 RETIRADO A', 'T27 RETIRADO B', 'T27 AJENO'];
  const def = {
    'T27 PUBLICADO A': { activo: true },
    'T27 PUBLICADO B': { activo: true },
    'T27 OCULTO A': { activo: false },
    'T27 OCULTO B': { activo: false },
    'T27 INCOMPLETO': { activo: false, publico: null },
    'T27 RETIRADO A': { activo: false, retirado_en: new Date().toISOString() },
    'T27 RETIRADO B': { activo: false, retirado_en: new Date().toISOString() },
    'T27 AJENO': { activo: true }
  };
  const productos = await servicio('POST', '/rest/v1/productos?select=id,nombre,codigo_interno,version', nombres.map((nombre, i) => ({
    nombre, marca: MARCA, categoria: 'URBANAS', orden: i + 1,
    ...{ publico: 'unisex', activo: true, retirado_en: null }, ...(def[nombre] || {})
  })), 'return=representation');
  const p = Object.fromEntries(productos.map((x) => [x.nombre, x]));
  // Cada modelo con color visible + foto + talla activa (requisitos de «publicar»), salvo T27 INCOMPLETO.
  const defs = nombres.filter((n) => n !== 'T27 INCOMPLETO').map((n) => ({ producto: n, color: 'AZUL', foto: [1], tallas: ['40', '41'] }))
    .concat([{ producto: 'T27 INCOMPLETO', color: 'AZUL', foto: [], tallas: ['40'] }]);
  const variantes = await servicio('POST', '/rest/v1/variantes?select=id,color,producto_id', defs.map((d) => ({
    producto_id: p[d.producto].id, color: d.color, precio: 150000, orden: 0, activa: true
  })), 'return=representation');
  const v = Object.fromEntries(defs.map((d) => [d.producto, variantes.find((x) => x.producto_id === p[d.producto].id)]));
  await servicio('POST', '/rest/v1/fotos', defs.flatMap((d) => d.foto.map((n, orden) => ({ variante_id: v[d.producto].id, ruta: FOTO(n), orden }))));
  const filas = defs.flatMap((d) => d.tallas.map((t) => ({ variante_id: v[d.producto].id, talla: t, activa: true, estado: 'CONFIRMADA', vigencia_desde: hace1h })));
  const tallas = await servicio('POST', '/rest/v1/tallas?select=id,variante_id,talla', filas, 'return=representation');
  return { productos: p, variantes: v, tallas, idsVariantes: Object.values(v).map((x) => x.id), nombres };
}

// Lecturas de la base (solo lectura, con la clave de servicio LOCAL).
export const productoDB = async (id) => (await servicio('GET', `/rest/v1/productos?select=id,nombre,activo,version,ultima_operacion,retirado_en,publico&id=eq.${id}`))[0];
export const productosDB = () => servicio('GET', `/rest/v1/productos?select=id,nombre,activo,version,ultima_operacion,retirado_en,publico&marca=eq.${encodeURIComponent(MARCA)}&order=orden`);
export const historialDe = (id) => servicio('GET', `/rest/v1/historial?select=id,operacion,tabla,lote&fila_id=eq.${id}&tabla=eq.productos&order=id.asc`).catch(() => []);
// Bump directo de versión (simula que otra pestaña/administrador editó el producto mientras se revisaba el lote).
// No pasa por fn_admin_estado_producto ni por fn_admin_guardar_producto: incrementa version y ultima_operacion a mano.
export async function forzarConflicto(id) {
  const antes = await productoDB(id);
  await servicio('PATCH', `/rest/v1/productos?id=eq.${id}`, { version: antes.version + 1, ultima_operacion: crypto.randomUUID() }, 'return=minimal');
}

export async function codigosPublicos() {
  const e = entorno();
  const r = await fetch(`${e.api}/rest/v1/catalogo_publico?select=codigoInterno,nombre`, { headers: { apikey: e.publicable, Authorization: `Bearer ${e.publicable}` } });
  if (!r.ok) throw new Error(`catalogo_publico -> ${r.status}`);
  return r.json();
}
