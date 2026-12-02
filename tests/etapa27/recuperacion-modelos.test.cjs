/* Regresión de las acciones de modelos: se ejecutan las funciones reales de admin.js en un contexto aislado.
 * Las interfaces de DOM, sesión y cliente se simulan; no hay llamadas de red ni escrituras en Supabase.
 * Ejecutar: node --test tests/etapa27/recuperacion-modelos.test.cjs
 * GT_MODELOS_ADMIN_SOURCE permite contrastar una versión anterior sin modificar el repositorio.
 */
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto').webcrypto;
const source=fs.readFileSync(process.env.GT_MODELOS_ADMIN_SOURCE||path.resolve(__dirname,'../../admin/admin.js'),'utf8');
function section(a,b){const start=source.indexOf(a);const end=source.indexOf(b,start+1);assert.ok(start>=0&&end>start,'No se encuentra la función real de admin.js');return source.slice(start,end);}
const real=[
 section('  const TEXTOS_ESTADO = {','\n  const NO_CAMBIA'),
 section('  const ACCIONES_MODELOS = {','\n  // Por qué un modelo'),
 section('  function motivoNoElegibleModelo(','\n  // Modelos completos'),
 section('  async function ejecutarEstado(','\n  // Respuesta válida del servidor'),
 section('  async function confirmarEstado(','\n  /* Respuesta perdida o resultado dudoso'),
 section('  async function comprobarEstado(','\n  // ------------------------------------------------------------------- acciones de MODELOS'),
 section('  async function ejecutarAccionModelos(','\n  // Resultado REAL por modelo')
].join('\n');
const scaffolding=`
let ocupado=false,verificacionPendiente=false,generacion=1,lugar=null;
const p={id:'modelo-prueba',nombre:'MODELO FICTICIO',codigo_interno:'TEST',version:7,ultima_operacion:'previa',activo:ACTION==='ocultar'||ACTION==='retirar',retirado_en:ACTION==='restaurar'?'2026-01-01':null};
const catalogo=[p],operacionesEstado=new Map(),avisosProducto=new Map(),requests=[];
let summary;
const marcarOcupado=v=>{ocupado=v};
const $=()=>({textContent:''});
const comprobarAcceso=async()=>({estado:'admin'});
const leerProductosDe=async()=>({data:[{...p}]});
const cliente={
 rpc:async(name,args)=>{requests.push(args);return requests.length===1?{error:{status:0}}:CONFLICT?{error:{status:409}}:{data:{estado:'ya_aplicada',version:8,activo:ACTION==='publicar',retirado:ACTION==='retirar'}}},
 from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>READ_FAIL?{error:{status:0}}:{data:{...p}}})})})
};
const tipoErrorEstado=r=>r.error.status===0?'red':r.error.status===409?'conflicto':'datos';
const cerrarDialogo=()=>{},tallasSeleccionadas=()=>null;
const anunciarResultado=r=>{summary=r;return 'aviso'};
const resumenResultadosModelos=(a,r)=>({resultados:r});
const volverAlLugar=async()=>{},iniciarCierreResultado=()=>{};
const capturarAncla=()=>({}),tarjetaEnLista=()=>null,ponerBotonEstado=()=>{},anunciarProducto=()=>{};
const terminarEstado=async(id,aviso)=>{avisosProducto.set(id,aviso)},aplicarAcceso=async()=>true;
const NO_CAMBIA='Sin cambios en tallas';const plazoActivo=()=>false;
const document={activeElement:null,body:{}};
`;

async function run(action,readFail,conflict=false){
 const code=scaffolding+'\n'+real+`\n(async()=>{
  await ejecutarAccionModelos({tipo:ACTION,productos:[p]});
  const before={pending:operacionesEstado.size,id:operacionesEstado.get(p.id)?.operacion,actions:avisosProducto.get(p.id)?.acciones.map(a=>a.texto)||[],blocked:motivoNoElegibleModelo(ACTION==='retirar'?'ocultar':'retirar',p)};
  if(READ_FAIL)await ejecutarEstado(p.id,'comprobar');
  const afterCheck={pending:operacionesEstado.size,id:operacionesEstado.get(p.id)?.operacion};
  await ejecutarEstado(p.id,'reintentar');
  return {before,afterCheck,locked:ocupado,pending:operacionesEstado.size,requests,state:{activo:p.activo,retirado:!!p.retirado_en},notice:avisosProducto.get(p.id)};
 })()`;
 return JSON.parse(JSON.stringify(await vm.runInNewContext(code,{ACTION:action,READ_FAIL:readFail,CONFLICT:conflict,crypto})));
}
for(const action of ['publicar','ocultar','retirar','restaurar']){
 for(const readFail of [false,true]){
  test(`${action}: respuesta perdida${readFail?' y lectura fallida':''}, comprobar y reintentar conserva la operación`,async()=>{
   const r=await run(action,readFail);
   assert.equal(r.before.pending,1);assert.deepEqual(r.before.actions,['Comprobar otra vez','Reintentar']);
   assert.match(r.before.blocked,/sin confirmar/);
   assert.equal(r.afterCheck.pending,1);assert.equal(r.afterCheck.id,r.before.id);
   assert.equal(r.requests.length,2);assert.equal(r.requests[0].p_operacion,r.requests[1].p_operacion);
   assert.equal(r.requests[1].p_accion,action);assert.equal(r.requests[0].p_version,r.requests[1].p_version);
   assert.equal(r.locked,false);assert.equal(r.pending,0);assert.equal(r.notice.tipo,'ok');
   assert.equal(r.state.activo,action==='publicar');assert.equal(r.state.retirado,action==='retirar');
  });
 }
}

for(const action of ['publicar','ocultar','retirar','restaurar']){
 test(`${action}: el conflicto del reintento indica la acción correcta y libera el tablero`,async()=>{
  const r=await run(action,false,true);
  assert.equal(r.locked,false);assert.equal(r.pending,0);assert.equal(r.notice.tipo,'aviso');
  assert.ok(r.notice.texto.includes(action+'la'));
  assert.equal(r.requests.length,2);assert.equal(r.requests[0].p_operacion,r.requests[1].p_operacion);
 });
}
