/* Etapa 17.5 · Barrera de red para las pruebas del paquete: NINGUNA conexión desde Node a Supabase.
 *
 * Se importa PRIMERO en tests/etapa17/publicacion.spec.js (los módulos se evalúan en el orden de sus
 * import, así que rige antes de cargar las ayudas). Bloquea, antes de abrir ningún socket:
 *   · la resolución DNS (dns.lookup y dns.promises.lookup) de *.supabase.co / .com / .in;
 *   · net.Socket#connect y tls.connect hacia esos nombres (http, https y fetch/undici pasan por aquí).
 * Y la hereda a los procesos hijos de Node (el comando de compilación) con NODE_OPTIONS=--require.
 * Cada intento queda registrado en globalThis.__gtIntentosSupabase y lanza un error «BLOQUEADO…».
 * La red local (127.0.0.1) y el resto de destinos no cambian.
 * CommonJS a propósito: Playwright carga las pruebas de este proyecto como CommonJS («type»: «commonjs»).
 */
'use strict';
const dns = require('node:dns');
const net = require('node:net');
const tls = require('node:tls');

const PROHIBIDO = /(^|\.)supabase\.(co|com|in)\.?$/i;
const intentos = (globalThis.__gtIntentosSupabase ??= []);
const intentosSupabase = () => [...intentos];

function vigilar(host) {
  if (typeof host === 'string' && PROHIBIDO.test(host)) {
    intentos.push(host);
    const e = new Error(`BLOQUEADO por la prueba: conexión a ${host} (Supabase real). Simúlala.`);
    e.code = 'ECONNREFUSED';
    throw e;
  }
}

if (!globalThis.__gtBarreraSupabase) {
  globalThis.__gtBarreraSupabase = true;
  const lookup = dns.lookup;
  dns.lookup = function lookupVigilado(host, ...resto) { vigilar(host); return lookup.call(this, host, ...resto); };
  const lookupPromesa = dns.promises.lookup;
  dns.promises.lookup = function lookupVigiladoPromesa(host, ...resto) {
    try { vigilar(host); } catch (e) { return Promise.reject(e); }
    return lookupPromesa.call(this, host, ...resto);
  };
  const conectar = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function connectVigilado(...args) {
    const a = Array.isArray(args[0]) ? args[0][0] : args[0];
    const host = a && typeof a === 'object' ? (a.host ?? a.servername) : (typeof args[1] === 'string' ? args[1] : undefined);
    vigilar(host);
    return conectar.apply(this, args);
  };
  const conectarTls = tls.connect;
  tls.connect = function tlsVigilado(...args) {
    const o = args.find((x) => x && typeof x === 'object') || {};
    vigilar(o.servername ?? o.host ?? (typeof args[1] === 'string' ? args[1] : undefined));
    return conectarTls.apply(this, args);
  };
  // Los procesos hijos de Node (p. ej. el comando de compilación) cargan la misma barrera.
  const propia = JSON.stringify(__filename);
  if (!String(process.env.NODE_OPTIONS || '').includes(__filename)) {
    process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ? `${process.env.NODE_OPTIONS} ` : ''}--require=${propia}`;
  }
}

module.exports = { PROHIBIDO, intentosSupabase };
