-- Etapa 24 · Duración de la publicación y ocultación al vencer (20261126010000).
-- Escriben datos y se deshacen al final, PERO el ROLLBACK no devuelve las secuencias:
-- ejecutar SOLO en un entorno local desechable, nunca en el proyecto remoto.
--
--   docker exec -i supabase_db_Yeny_Oficial psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres < supabase/pruebas/94_plazo_publicacion.sql
--
-- No se esperan días reales: dentro de una transacción now() es fijo, así que «antes», «en el instante» y
-- «después» del vencimiento se prueban moviendo publicado_hasta (como postgres) respecto de now().
begin;

create or replace function pg_temp.exigir(p_prueba text, p_ok boolean, p_detalle text default '')
returns void language plpgsql as $$
begin
  if coalesce(p_ok, false) then raise notice 'OK     %', p_prueba;
  else raise exception 'FALLA  % %', p_prueba, p_detalle; end if;
end;
$$;
create or replace function pg_temp.exigir_rechazo(p_prueba text, p_sql text, p_estado text, p_patron text)
returns void language plpgsql as $$
declare v_estado text; v_mensaje text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_estado = returned_sqlstate, v_mensaje = message_text;
  end;
  perform pg_temp.exigir(p_prueba, v_estado = p_estado and v_mensaje ~ p_patron,
    format('-> %s', coalesce(v_estado || ' ' || v_mensaje, 'fue ACEPTADA')));
end;
$$;
-- Zapatilla completa (un color con foto y talla).
create or replace function pg_temp.datos(p_extra jsonb default '{}'::jsonb)
returns jsonb language sql as $$
  select jsonb_build_object(
    'id', '10000000-9494-0000-0000-00000000000a', 'nombre', 'Prueba 94', 'marca', 'Marca 94', 'categoria', 'Urbanas', 'publico', 'hombre',
    'variantes', jsonb_build_array(
      jsonb_build_object('id', '20000000-9494-0000-0000-00000000000a', 'color', 'Negro', 'precio', 150000, 'activa', true, 'orden', 0,
                         'tallas', '[{"id": "30000000-9494-0000-0000-00000000000a", "talla": "40", "activa": true, "activa_original": true}]'::jsonb,
                         'fotos', '[{"ruta": "http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/10000000-9494-0000-0000-00000000000a/20000000-9494-0000-0000-00000000000a/1763350000000-prueba9494.webp"}]'::jsonb))) || p_extra;
$$;
create or replace function pg_temp.p() returns record language sql as $$
  select activo, dias_publicacion, publicado_hasta, version from public.productos where id = '10000000-9494-0000-0000-00000000000a';
$$;
create or replace function pg_temp.version() returns integer language sql as $$
  select version from public.productos where id = '10000000-9494-0000-0000-00000000000a';
$$;
create or replace function pg_temp.hasta() returns timestamptz language sql as $$
  select publicado_hasta from public.productos where id = '10000000-9494-0000-0000-00000000000a';
$$;
-- 20261128010000: la duración es numeric (hasta dos decimales).
create or replace function pg_temp.dias() returns numeric language sql as $$
  select dias_publicacion from public.productos where id = '10000000-9494-0000-0000-00000000000a';
$$;
grant execute on all functions in schema pg_temp to public;

insert into public.administradores (user_id, nombre) values ('aaaaaaaa-9494-0000-0000-000000000001', 'admin de prueba 94');
insert into storage.objects (bucket_id, name)
values ('fotos-catalogo', 'productos/10000000-9494-0000-0000-00000000000a/20000000-9494-0000-0000-00000000000a/1763350000000-prueba9494.webp');
-- Un producto anterior, publicado, sin pasar por el panel: no recibe caducidad.
insert into public.productos (id, nombre, marca, categoria, activo, publico)
values ('10000000-9494-0000-0000-00000000000c', 'Antigua 94', 'Marca 94', 'Urbanas', true, 'hombre');
insert into public.variantes (id, producto_id, color, precio) values ('20000000-9494-0000-0000-00000000000c', '10000000-9494-0000-0000-00000000000c', 'Gris', 90000);

-- ============================================================= A. esquema y permisos
do $$
begin
  perform pg_temp.exigir('A1 columnas nuevas, opcionales y sin valor por omisión',
    (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'productos'
      and column_name in ('dias_publicacion', 'publicado_hasta') and is_nullable = 'YES' and column_default is null) = 2);
  perform pg_temp.exigir('A2 los productos anteriores no reciben caducidad',
    (select dias_publicacion is null and publicado_hasta is null from public.productos where id = '10000000-9494-0000-0000-00000000000c'));
  perform pg_temp.exigir('A3 anon solo lee publicado_hasta; no ve ni cambia la duración',
    has_column_privilege('anon', 'public.productos', 'publicado_hasta', 'SELECT')
    and not has_column_privilege('anon', 'public.productos', 'publicado_hasta', 'UPDATE')
    and not has_column_privilege('anon', 'public.productos', 'dias_publicacion', 'SELECT')
    and not has_column_privilege('anon', 'public.productos', 'dias_publicacion', 'UPDATE'));
  perform pg_temp.exigir('A4 anon no ejecuta las funciones del panel; sí la hora del servidor',
    not has_function_privilege('anon', 'public.fn_admin_plazo_producto(uuid, numeric, integer, uuid)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.fn_admin_estado_producto(uuid, text, integer, uuid)', 'EXECUTE')
    and has_function_privilege('anon', 'public.fn_hora_servidor()', 'EXECUTE'));
  perform pg_temp.exigir('A5 la vista conserva sus 13 columnas y añade publicadoHasta al final',
    (select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns
      where table_schema = 'public' and table_name = 'catalogo_publico')
    = 'id,codigoInterno,referencia,nombre,marca,categoria,descripcion,segmento,destacado,nuevoIngreso,orden,variantes,publico,publicadoHasta');
  begin
    update public.productos set dias_publicacion = 0 where id = '10000000-9494-0000-0000-00000000000c';
    perform pg_temp.exigir('A6 la tabla rechaza 0 días', false);
  exception when check_violation then perform pg_temp.exigir('A6 la tabla rechaza 0 días', true);
  end;
end;
$$;

-- ============================================================= B. guardar: duración sin consumir plazo
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-9494-0000-0000-000000000001', true);
do $$
declare r jsonb; v integer;
begin
  perform pg_temp.exigir_rechazo('B1 cero días', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 0}'), null, 'eeeeeeee-9494-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  perform pg_temp.exigir_rechazo('B2 días negativos', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": -3}'), null, 'eeeeeeee-9494-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  -- 20261128010000: se admiten hasta dos decimales (supabase/pruebas/95_plazo_decimal.sql); más, se rechazan.
  perform pg_temp.exigir_rechazo('B3 fracciones con más de dos decimales', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 2.555}'), null, 'eeeeeeee-9494-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');

  perform pg_temp.exigir_rechazo('B4 más de 365', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 366}'), null, 'eeeeeeee-9494-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  perform pg_temp.exigir_rechazo('B5 desbordamiento', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 99999999999999999999}'), null, 'eeeeeeee-9494-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  perform pg_temp.exigir_rechazo('B6 texto', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": "7"}'), null, 'eeeeeeee-9494-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 7}'), null, 'eeeeeeee-9494-0000-0000-000000000001');
  perform pg_temp.exigir('B7 crear oculta con 7 días: no consume plazo', r ->> 'estado' = 'aplicada' and (r ->> 'plazo_publicacion')::boolean
    and pg_temp.dias() = 7 and pg_temp.hasta() is null and not (select activo from public.productos where id = '10000000-9494-0000-0000-00000000000a'), r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"nombre": "Prueba 94 editada"}'), v, 'eeeeeeee-9494-0000-0000-000000000002');
  perform pg_temp.exigir('B8 guardar sin el campo conserva la duración', pg_temp.dias() = 7, r::text);
end;
$$;

-- ============================================================= C. publicar: el plazo empieza con la hora del servidor
do $$
declare r jsonb; v integer; h timestamptz;
begin
  v := pg_temp.version();
  r := public.fn_admin_estado_producto('10000000-9494-0000-0000-00000000000a', 'publicar', v, 'eeeeeeee-9494-0000-0000-000000000003');
  perform pg_temp.exigir('C1 publicar fija publicado_hasta = now() + 7 × 24 h', pg_temp.hasta() = now() + interval '168 hours'
    and (r ->> 'publicado_hasta')::timestamptz = now() + interval '168 hours' and (r ->> 'ahora')::timestamptz = now(), r::text);
  h := pg_temp.hasta();
  r := public.fn_admin_estado_producto('10000000-9494-0000-0000-00000000000a', 'publicar', v, 'eeeeeeee-9494-0000-0000-000000000003');
  perform pg_temp.exigir('C2 reintentar la misma operación no reinicia ni extiende el plazo', r ->> 'estado' = 'ya_aplicada' and pg_temp.hasta() = h, r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"nombre": "Prueba 94 precio", "variantes": [{"id": "20000000-9494-0000-0000-00000000000a", "color": "Negro", "precio": 160000, "activa": true, "orden": 0, "tallas": [{"id": "30000000-9494-0000-0000-00000000000a", "talla": "40", "activa": true, "activa_original": true}], "fotos": [{"ruta": "http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/10000000-9494-0000-0000-00000000000a/20000000-9494-0000-0000-00000000000a/1763350000000-prueba9494.webp"}]}]}'), v, 'eeeeeeee-9494-0000-0000-000000000004');
  perform pg_temp.exigir('C3 editar nombre, precio, tallas o fotos no renueva el plazo', pg_temp.hasta() = h, r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 30}'), v, 'eeeeeeee-9494-0000-0000-000000000005');
  perform pg_temp.exigir('C4 cambiar la duración de una publicada no mueve su fecha límite', pg_temp.dias() = 30 and pg_temp.hasta() = h, r::text);
  v := pg_temp.version();
  r := public.fn_admin_estado_producto('10000000-9494-0000-0000-00000000000a', 'publicar', v, 'eeeeeeee-9494-0000-0000-000000000006');
  perform pg_temp.exigir('C5 «publicar» una publicación vigente no la renueva', pg_temp.hasta() = h, r::text);
  v := pg_temp.version();
  perform pg_temp.exigir_rechazo('C6 conflicto de versión', format($q$select public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000a', 3, %s, 'eeeeeeee-9494-0000-0000-000000000099')$q$, v - 1), 'PT409', 'Otra edición');
  r := public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000a', 3, v, 'eeeeeeee-9494-0000-0000-000000000007');
  perform pg_temp.exigir('C7 iniciar un nuevo plazo expresamente: desde ahora y con su duración', pg_temp.hasta() = now() + interval '72 hours' and pg_temp.dias() = 3, r::text);
  r := public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000a', 3, v, 'eeeeeeee-9494-0000-0000-000000000007');
  perform pg_temp.exigir('C8 repetir esa operación no lo extiende', r ->> 'estado' = 'ya_aplicada' and pg_temp.hasta() = now() + interval '72 hours', r::text);
  perform pg_temp.exigir_rechazo('C9 plazo con días inválidos', format($q$select public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000a', 0, %s, 'eeeeeeee-9494-0000-0000-000000000098')$q$, pg_temp.version()), 'PT422', 'de 1 a 365');
end;
$$;
reset role;

-- ============================================================= D. antes, en el instante y después del vencimiento
-- Tallas, fotos, precio y disponibilidad de referencia (para comprobar que no cambian al vencer).
create temporary table antes as
  select (select jsonb_agg(to_jsonb(t) - 'actualizado_en' order by t.id) from public.tallas t where t.variante_id = '20000000-9494-0000-0000-00000000000a') as tallas,
         (select jsonb_agg(f.ruta) from public.fotos f where f.variante_id = '20000000-9494-0000-0000-00000000000a') as fotos,
         (select precio from public.variantes where id = '20000000-9494-0000-0000-00000000000a') as precio;
grant select on antes to public;
create or replace function pg_temp.visible_anon() returns jsonb language plpgsql as $$
declare r jsonb;
begin
  set local role anon;
  select jsonb_build_object(
    'vista', (select count(*) from public.catalogo_publico where id = (select clave_catalogo from public.productos where id = '10000000-9494-0000-0000-00000000000a')),
    'productos', (select count(*) from public.productos where id = '10000000-9494-0000-0000-00000000000a'),
    'variantes', (select count(*) from public.variantes where producto_id = '10000000-9494-0000-0000-00000000000a'),
    'tallas', (select count(*) from public.tallas where variante_id = '20000000-9494-0000-0000-00000000000a'),
    'fotos', (select count(*) from public.fotos where variante_id = '20000000-9494-0000-0000-00000000000a')) into r;
  reset role;
  return r;
end;
$$;
do $$
declare r jsonb;
begin
  update public.productos set publicado_hasta = now() + interval '1 second' where id = '10000000-9494-0000-0000-00000000000a';
  r := pg_temp.visible_anon();
  perform pg_temp.exigir('D1 antes del vencimiento: la tienda la ve (vista y tablas)', r = '{"vista": 1, "productos": 1, "variantes": 1, "tallas": 1, "fotos": 1}'::jsonb, r::text);
  update public.productos set publicado_hasta = now() where id = '10000000-9494-0000-0000-00000000000a';
  r := pg_temp.visible_anon();
  perform pg_temp.exigir('D2 en el instante del vencimiento ya no la ve', r = '{"vista": 0, "productos": 0, "variantes": 0, "tallas": 0, "fotos": 0}'::jsonb, r::text);
  update public.productos set publicado_hasta = now() - interval '1 day' where id = '10000000-9494-0000-0000-00000000000a';
  r := pg_temp.visible_anon();
  perform pg_temp.exigir('D3 después del vencimiento no la ve, sin que nadie haga nada', r = '{"vista": 0, "productos": 0, "variantes": 0, "tallas": 0, "fotos": 0}'::jsonb, r::text);
  perform pg_temp.exigir('D4 vencer no toca activo, tallas, fotos, precio ni disponibilidad',
    (select activo from public.productos where id = '10000000-9494-0000-0000-00000000000a')
    and (select jsonb_agg(to_jsonb(t) - 'actualizado_en' order by t.id) from public.tallas t where t.variante_id = '20000000-9494-0000-0000-00000000000a') = (select tallas from antes)
    and (select jsonb_agg(f.ruta) from public.fotos f where f.variante_id = '20000000-9494-0000-0000-00000000000a') = (select fotos from antes)
    and (select precio from public.variantes where id = '20000000-9494-0000-0000-00000000000a') = (select precio from antes));
  perform pg_temp.exigir('D5 el producto anterior sin plazo sigue visible', (select count(*) from public.catalogo_publico where upper(nombre) = 'ANTIGUA 94') = 1);
end;
$$;

-- ============================================================= E. vencida: quitar la duración no republica; volver a publicar es expreso
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-9494-0000-0000-000000000001', true);
do $$
declare r jsonb; v integer; h timestamptz;
begin
  h := pg_temp.hasta();
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": null}'), v, 'eeeeeeee-9494-0000-0000-000000000008');
  perform pg_temp.exigir('E1 quitar el vencimiento de una vencida no la republica', pg_temp.dias() is null and pg_temp.hasta() = h and h <= now(), r::text);
  r := public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000a', 2, pg_temp.version(), 'eeeeeeee-9494-0000-0000-000000000009');
  perform pg_temp.exigir('E2 volver a publicarla con un plazo nuevo', pg_temp.hasta() = now() + interval '48 hours' and pg_temp.dias() = 2, r::text);
  r := public.fn_admin_estado_producto('10000000-9494-0000-0000-00000000000a', 'ocultar', pg_temp.version(), 'eeeeeeee-9494-0000-0000-000000000010');
  perform pg_temp.exigir('E3 ocultar manualmente surte efecto inmediato', not (r ->> 'activo')::boolean, r::text);
  perform pg_temp.exigir_rechazo('E4 una oculta no inicia plazo sin publicarse', format($q$select public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000a', 2, %s, 'eeeeeeee-9494-0000-0000-000000000097')$q$, pg_temp.version()), 'PT422', 'oculta');
end;
$$;
reset role;

-- ============================================================= F. solo administradores
set local role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-9494-0000-0000-000000000002', true);
do $$
begin
  perform pg_temp.exigir_rechazo('F1 un usuario sin permiso no cambia plazos', $q$select public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000a', 5, 1, 'eeeeeeee-9494-0000-0000-000000000095')$q$, '42501', 'administrador');
  perform pg_temp.exigir_rechazo('F2 ni publica', $q$select public.fn_admin_estado_producto('10000000-9494-0000-0000-00000000000a', 'publicar', 1, 'eeeeeeee-9494-0000-0000-000000000094')$q$, '42501', 'administrador');
end;
$$;
reset role;
set local role anon;
do $$
begin
  perform pg_temp.exigir_rechazo('F3 el visitante no ejecuta el plazo', $q$select public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000a', 5, 1, 'eeeeeeee-9494-0000-0000-000000000093')$q$, '42501', 'permission denied|permiso');
  perform pg_temp.exigir_rechazo('F4 ni escribe la fecha límite', $q$update public.productos set publicado_hasta = null where id = '10000000-9494-0000-0000-00000000000a'$q$, '42501', 'permission denied|permiso');
  perform pg_temp.exigir('F5 lee la hora del servidor', public.fn_hora_servidor() = now());
end;
$$;
reset role;
-- ============================================================= G. un nuevo plazo exige lo mismo que «Publicar»
-- Zapatilla publicada con su plazo vencido; su única talla está desactivada (no hay color con foto y talla activa).
insert into public.productos (id, nombre, marca, categoria, activo, publico, dias_publicacion, publicado_hasta)
values ('10000000-9494-0000-0000-00000000000b', 'Vencida 94', 'Marca 94', 'Urbanas', true, 'dama', 4, now() - interval '2 hours');
insert into public.variantes (id, producto_id, color, precio, activa) values ('20000000-9494-0000-0000-00000000000b', '10000000-9494-0000-0000-00000000000b', 'Rojo', 120000, true);
insert into public.fotos (variante_id, ruta, orden) values ('20000000-9494-0000-0000-00000000000b', 'http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/x/y/1763350000000-vencida9494.webp', 0);
insert into public.tallas (id, variante_id, talla, activa, estado) values ('30000000-9494-0000-0000-00000000000b', '20000000-9494-0000-0000-00000000000b', '38', false, 'REVISAR');
create temporary table g_antes as
  select (select to_jsonb(p) - 'actualizado_en' from public.productos p where p.id = '10000000-9494-0000-0000-00000000000b') as producto,
         (select jsonb_agg(to_jsonb(t) - 'actualizado_en' order by t.id) from public.tallas t where t.variante_id = '20000000-9494-0000-0000-00000000000b') as tallas,
         (select jsonb_agg(f.ruta) from public.fotos f where f.variante_id = '20000000-9494-0000-0000-00000000000b') as fotos;
grant select on g_antes to public;
create or replace function pg_temp.g_sin_cambios() returns boolean language sql as $$
  select (select to_jsonb(p) - 'actualizado_en' from public.productos p where p.id = '10000000-9494-0000-0000-00000000000b') = (select producto from g_antes)
     and (select jsonb_agg(to_jsonb(t) - 'actualizado_en' order by t.id) from public.tallas t where t.variante_id = '20000000-9494-0000-0000-00000000000b') = (select tallas from g_antes)
     and (select jsonb_agg(f.ruta) from public.fotos f where f.variante_id = '20000000-9494-0000-0000-00000000000b') = (select fotos from g_antes);
$$;
create or replace function pg_temp.g_version() returns integer language sql as $$
  select version from public.productos where id = '10000000-9494-0000-0000-00000000000b';
$$;
grant execute on all functions in schema pg_temp to public;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-9494-0000-0000-000000000001', true);
do $$
begin
  perform pg_temp.exigir_rechazo('G1 volver a publicar una vencida sin talla activa se rechaza como «Publicar»',
    format($q$select public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000b', 7, %s, 'eeeeeeee-9494-0000-0000-0000000000b1')$q$, pg_temp.g_version()),
    'PT422', 'Para publicarla falta: una talla activa en un color visible');
  perform pg_temp.exigir_rechazo('G2 «Publicar» la rechaza igual', format($q$select public.fn_admin_estado_producto('10000000-9494-0000-0000-00000000000b', 'publicar', %s, 'eeeeeeee-9494-0000-0000-0000000000b2')$q$, pg_temp.g_version()),
    'PT422', 'Para publicarla falta: una talla activa en un color visible');
  perform pg_temp.exigir_rechazo('G3 sin vencimiento tampoco la salta', format($q$select public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000b', null, %s, 'eeeeeeee-9494-0000-0000-0000000000b3')$q$, pg_temp.g_version()),
    'PT422', 'Para publicarla falta');
end;
$$;
reset role;
do $$ begin
  perform pg_temp.exigir('G4 un rechazo no cambia duración, fecha límite, versión, operación, tallas ni fotos', pg_temp.g_sin_cambios());
  perform pg_temp.exigir('G5 y la tienda sigue sin verla', not exists (select 1 from public.catalogo_publico where upper(nombre) = 'VENCIDA 94'));
end; $$;
-- Sin color visible con foto: la foto se quita (como otra edición) y la talla se reactiva.
delete from public.fotos where variante_id = '20000000-9494-0000-0000-00000000000b';
update public.tallas set activa = true where id = '30000000-9494-0000-0000-00000000000b';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-9494-0000-0000-000000000001', true);
do $$
begin
  perform pg_temp.exigir_rechazo('G6 sin foto en un color visible también se rechaza',
    format($q$select public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000b', 7, %s, 'eeeeeeee-9494-0000-0000-0000000000b4')$q$, pg_temp.g_version()),
    'PT422', 'una foto en un color visible');
end;
$$;
reset role;
-- Una publicación VIGENTE incompleta tampoco se renueva (la renovación la mantendría a la vista).
update public.productos set publicado_hasta = now() + interval '1 day' where id = '10000000-9494-0000-0000-00000000000b';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-9494-0000-0000-000000000001', true);
do $$
declare v integer; h timestamptz;
begin
  v := pg_temp.g_version();
  h := (select publicado_hasta from public.productos where id = '10000000-9494-0000-0000-00000000000b');
  perform pg_temp.exigir_rechazo('G7 renovar una vigente incompleta se rechaza',
    format($q$select public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000b', 30, %s, 'eeeeeeee-9494-0000-0000-0000000000b5')$q$, v), 'PT422', 'una foto en un color visible');
  perform pg_temp.exigir('G8 y no cambió nada', pg_temp.g_version() = v
    and (select publicado_hasta = h and dias_publicacion = 4 from public.productos where id = '10000000-9494-0000-0000-00000000000b'));
end;
$$;
reset role;
-- Vuelve a cumplir los requisitos (foto otra vez) y su plazo vuelve a estar vencido: se republica, y repetir no lo extiende.
insert into public.fotos (variante_id, ruta, orden) values ('20000000-9494-0000-0000-00000000000b', 'http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/x/y/1763350000000-vencida9494.webp', 0);
update public.productos set publicado_hasta = now() - interval '1 hour' where id = '10000000-9494-0000-0000-00000000000b';
create temporary table g_tallas as select jsonb_agg(to_jsonb(x) - 'actualizado_en' order by x.id) as tallas from public.tallas x where x.variante_id = '20000000-9494-0000-0000-00000000000b';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-9494-0000-0000-000000000001', true);
do $$
declare r jsonb; v integer;
begin
  v := pg_temp.g_version();
  r := public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000b', 2, v, 'eeeeeeee-9494-0000-0000-0000000000b6');
  perform pg_temp.exigir('G9 completa: vuelve a publicarse con un plazo nuevo desde la hora del servidor',
    r ->> 'estado' = 'aplicada' and (select publicado_hasta = now() + interval '48 hours' and dias_publicacion = 2 and version = v + 1 from public.productos where id = '10000000-9494-0000-0000-00000000000b'), r::text);
  r := public.fn_admin_plazo_producto('10000000-9494-0000-0000-00000000000b', 2, v, 'eeeeeeee-9494-0000-0000-0000000000b6');
  perform pg_temp.exigir('G10 su reintento (misma operación) no la extiende ni cambia la versión',
    r ->> 'estado' = 'ya_aplicada' and (select publicado_hasta = now() + interval '48 hours' and version = v + 1 from public.productos where id = '10000000-9494-0000-0000-00000000000b'), r::text);
end;
$$;
reset role;
do $$ begin
  perform pg_temp.exigir('G11 republicar no tocó las tallas (ni su estado ni su vigencia)',
    (select jsonb_agg(to_jsonb(x) - 'actualizado_en' order by x.id) from public.tallas x where x.variante_id = '20000000-9494-0000-0000-00000000000b') = (select tallas from g_tallas));
  perform pg_temp.exigir('G12 la tienda la vuelve a ver', exists (select 1 from public.catalogo_publico where upper(nombre) = 'VENCIDA 94'));
  perform pg_temp.exigir('G13 el historial registra la republicación con su operación',
    exists (select 1 from public.historial h where h.fila_id = '10000000-9494-0000-0000-00000000000b' and h.tabla = 'productos' and h.lote = 'eeeeeeee-9494-0000-0000-0000000000b6'::uuid and 'publicado_hasta' = any (h.cambios)));
end; $$;
rollback;
