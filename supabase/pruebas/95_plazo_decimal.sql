-- Etapa 24 · Duración de la publicación con días decimales (20261128010000).
-- Escriben datos y se deshacen al final, PERO el ROLLBACK no devuelve las secuencias:
-- ejecutar SOLO en un entorno local desechable, nunca en el proyecto remoto.
--
--   docker exec -i supabase_db_Yeny_Oficial psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres < supabase/pruebas/95_plazo_decimal.sql
--
-- Dentro de una transacción now() es fijo: las fechas límite se comparan con igualdad EXACTA (60 h, 54 h…).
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
-- Zapatilla completa (un color con foto y talla), como en 94.
create or replace function pg_temp.datos(p_extra jsonb default '{}'::jsonb)
returns jsonb language sql as $$
  select jsonb_build_object(
    'id', '10000000-9595-0000-0000-00000000000a', 'nombre', 'Prueba 95', 'marca', 'Marca 95', 'categoria', 'Urbanas', 'publico', 'hombre',
    'variantes', jsonb_build_array(
      jsonb_build_object('id', '20000000-9595-0000-0000-00000000000a', 'color', 'Negro', 'precio', 150000, 'activa', true, 'orden', 0,
                         'tallas', '[{"id": "30000000-9595-0000-0000-00000000000a", "talla": "40", "activa": true, "activa_original": true}]'::jsonb,
                         'fotos', '[{"ruta": "http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/10000000-9595-0000-0000-00000000000a/20000000-9595-0000-0000-00000000000a/1763350000000-prueba9595.webp"}]'::jsonb))) || p_extra;
$$;
create or replace function pg_temp.fila() returns record language sql as $$
  select dias_publicacion, publicado_hasta, version, activo from public.productos where id = '10000000-9595-0000-0000-00000000000a';
$$;
create or replace function pg_temp.version() returns integer language sql as $$
  select version from public.productos where id = '10000000-9595-0000-0000-00000000000a';
$$;
create or replace function pg_temp.hasta() returns timestamptz language sql as $$
  select publicado_hasta from public.productos where id = '10000000-9595-0000-0000-00000000000a';
$$;
create or replace function pg_temp.dias() returns numeric language sql as $$
  select dias_publicacion from public.productos where id = '10000000-9595-0000-0000-00000000000a';
$$;
grant execute on all functions in schema pg_temp to public;

insert into public.administradores (user_id, nombre) values ('aaaaaaaa-9595-0000-0000-000000000001', 'admin de prueba 95');
insert into storage.objects (bucket_id, name)
values ('fotos-catalogo', 'productos/10000000-9595-0000-0000-00000000000a/20000000-9595-0000-0000-00000000000a/1763350000000-prueba9595.webp');
-- Un producto con un plazo ENTERO anterior (como los guardados con 20261126010000): conserva todo.
insert into public.productos (id, nombre, marca, categoria, activo, publico, dias_publicacion, publicado_hasta)
values ('10000000-9595-0000-0000-00000000000c', 'Entera 95', 'Marca 95', 'Urbanas', true, 'dama', 3, now() + interval '50 hours');

-- ============================================================= A. esquema, capacidades y permisos
do $$
begin
  perform pg_temp.exigir('A1 dias_publicacion es numeric sin escala fija (no redondea al escribir)',
    (select format_type(atttypid, atttypmod) from pg_attribute where attrelid = 'public.productos'::regclass and attname = 'dias_publicacion') = 'numeric');
  perform pg_temp.exigir('A2 una sola firma de fn_admin_plazo_producto, con p_dias numeric',
    to_regprocedure('public.fn_admin_plazo_producto(uuid, integer, integer, uuid)') is null
    and to_regprocedure('public.fn_admin_plazo_producto(uuid, numeric, integer, uuid)') is not null
    and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'fn_admin_plazo_producto') = 1);
  perform pg_temp.exigir('A3 capacidades: lectura del panel, no del visitante',
    has_function_privilege('authenticated', 'public.fn_plazo_capacidades()', 'EXECUTE')
    and not has_function_privilege('anon', 'public.fn_plazo_capacidades()', 'EXECUTE')
    and (select provolatile = 's' and not prosecdef from pg_proc where oid = 'public.fn_plazo_capacidades()'::regprocedure));
  perform pg_temp.exigir('A4 capacidades: dos decimales, de 1 a 365', public.fn_plazo_capacidades() @> '{"dias_decimales": 2, "dias_minimo": 1, "dias_maximo": 365}'::jsonb);
  perform pg_temp.exigir('A5 permisos por columna y de funciones sin cambios para el visitante',
    has_column_privilege('anon', 'public.productos', 'publicado_hasta', 'SELECT')
    and not has_column_privilege('anon', 'public.productos', 'dias_publicacion', 'SELECT')
    and not has_function_privilege('anon', 'public.fn_admin_plazo_producto(uuid, numeric, integer, uuid)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.fn_admin_guardar_producto(jsonb, integer, uuid)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.fn_admin_plazo_producto(uuid, numeric, integer, uuid)', 'EXECUTE'));
  perform pg_temp.exigir('A6 el plazo entero anterior se conserva tal cual',
    (select dias_publicacion = 3 and publicado_hasta = now() + interval '50 hours' from public.productos where id = '10000000-9595-0000-0000-00000000000c'));
  -- La tabla rechaza (no redondea) un exceso de decimales escrito directamente; admite 2,5.
  begin
    update public.productos set dias_publicacion = 2.555 where id = '10000000-9595-0000-0000-00000000000c';
    perform pg_temp.exigir('A7 la tabla rechaza 2.555 sin redondearlo', false);
  exception when check_violation then perform pg_temp.exigir('A7 la tabla rechaza 2.555 sin redondearlo', true);
  end;
  begin
    update public.productos set dias_publicacion = 365.01 where id = '10000000-9595-0000-0000-00000000000c';
    perform pg_temp.exigir('A8 la tabla rechaza 365.01', false);
  exception when check_violation then perform pg_temp.exigir('A8 la tabla rechaza 365.01', true);
  end;
  update public.productos set dias_publicacion = 2.5 where id = '10000000-9595-0000-0000-00000000000c';
  perform pg_temp.exigir('A9 la tabla admite 2.5 exactamente', (select dias_publicacion = 2.5 from public.productos where id = '10000000-9595-0000-0000-00000000000c'));
  update public.productos set dias_publicacion = 3 where id = '10000000-9595-0000-0000-00000000000c';
end;
$$;

-- ============================================================= B. guardar: hasta dos decimales, sin redondear
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-9595-0000-0000-000000000001', true);
do $$
declare r jsonb; v integer; op uuid := 'eeeeeeee-9595-0000-0000-000000000001';
begin
  perform pg_temp.exigir_rechazo('B1 tres decimales (2.555): rechazado, no redondeado', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 2.555}'), null, 'eeeeeeee-9595-0000-0000-000000000001')$q$, 'PT422', 'hasta dos decimales');
  perform pg_temp.exigir_rechazo('B2 2.001 (cerca de un valor válido): rechazado', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 2.001}'), null, 'eeeeeeee-9595-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  perform pg_temp.exigir_rechazo('B3 por debajo de 1 (0.99)', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 0.99}'), null, 'eeeeeeee-9595-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  perform pg_temp.exigir_rechazo('B4 por encima de 365 (365.01)', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 365.01}'), null, 'eeeeeeee-9595-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  perform pg_temp.exigir_rechazo('B5 texto con coma («2,5»): debe llegar como número', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": "2,5"}'), null, 'eeeeeeee-9595-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  perform pg_temp.exigir_rechazo('B6 texto con punto («2.5»): debe llegar como número', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": "2.5"}'), null, 'eeeeeeee-9595-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  perform pg_temp.exigir_rechazo('B7 negativo con decimales', $q$select public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": -2.5}'), null, 'eeeeeeee-9595-0000-0000-000000000001')$q$, 'PT422', 'de 1 a 365');
  perform pg_temp.exigir('B8 los rechazos no crearon nada', not exists (select 1 from public.productos where id = '10000000-9595-0000-0000-00000000000a'));
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 2.5}'), null, op);
  perform pg_temp.exigir('B9 crear oculta con 2.5 días: guardado exacto, sin consumir plazo', r ->> 'estado' = 'aplicada'
    and (r ->> 'plazo_decimal')::boolean and (r -> 'dias_publicacion') = '2.5'::jsonb and pg_temp.dias() = 2.5 and pg_temp.hasta() is null
    and not (select activo from public.productos where id = '10000000-9595-0000-0000-00000000000a'), r::text);
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 2.5}'), null, op);
  perform pg_temp.exigir('B10 repetir la misma operación: ya aplicada, sin cambios', r ->> 'estado' = 'ya_aplicada' and (r ->> 'plazo_decimal')::boolean and pg_temp.dias() = 2.5 and pg_temp.version() = 1, r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 2.50}'), v, 'eeeeeeee-9595-0000-0000-000000000002');
  perform pg_temp.exigir('B11 2.50 es el mismo valor que 2.5', pg_temp.dias() = 2.5, r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 365}'), v, 'eeeeeeee-9595-0000-0000-000000000003');
  perform pg_temp.exigir('B12 límite superior entero (365)', pg_temp.dias() = 365, r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 1}'), v, 'eeeeeeee-9595-0000-0000-000000000004');
  perform pg_temp.exigir('B13 límite inferior (1)', pg_temp.dias() = 1, r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 364.99}'), v, 'eeeeeeee-9595-0000-0000-000000000005');
  perform pg_temp.exigir('B14 dos decimales cerca del límite (364.99)', pg_temp.dias() = 364.99, r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 2.25}'), v, 'eeeeeeee-9595-0000-0000-000000000006');
  perform pg_temp.exigir('B15 2.25 días', pg_temp.dias() = 2.25 and pg_temp.hasta() is null, r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"nombre": "Prueba 95 editada"}'), v, 'eeeeeeee-9595-0000-0000-000000000007');
  perform pg_temp.exigir('B16 guardar sin el campo conserva 2.25', pg_temp.dias() = 2.25, r::text);
end;
$$;

-- ============================================================= C. publicar: días de 24 horas exactas, también fraccionarios
do $$
declare r jsonb; v integer; h timestamptz;
begin
  v := pg_temp.version();
  r := public.fn_admin_estado_producto('10000000-9595-0000-0000-00000000000a', 'publicar', v, 'eeeeeeee-9595-0000-0000-000000000010');
  perform pg_temp.exigir('C1 publicar con 2.25 días: fecha límite = ahora + 54 h exactas', pg_temp.hasta() = now() + interval '54 hours'
    and (r ->> 'publicado_hasta')::timestamptz = now() + interval '54 hours' and (r ->> 'plazo_decimal')::boolean, r::text);
  h := pg_temp.hasta();
  r := public.fn_admin_estado_producto('10000000-9595-0000-0000-00000000000a', 'publicar', v, 'eeeeeeee-9595-0000-0000-000000000010');
  perform pg_temp.exigir('C2 reintentar la publicación no la extiende', r ->> 'estado' = 'ya_aplicada' and pg_temp.hasta() = h, r::text);
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 9.75}'), v, 'eeeeeeee-9595-0000-0000-000000000011');
  perform pg_temp.exigir('C3 cambiar la duración de una publicada no mueve su fecha límite', pg_temp.dias() = 9.75 and pg_temp.hasta() = h, r::text);
  v := pg_temp.version();
  r := public.fn_admin_estado_producto('10000000-9595-0000-0000-00000000000a', 'ocultar', v, 'eeeeeeee-9595-0000-0000-000000000012');
  v := pg_temp.version();
  r := public.fn_admin_guardar_producto(pg_temp.datos('{"dias_publicacion": 2.5}'), v, 'eeeeeeee-9595-0000-0000-000000000013');
  v := pg_temp.version();
  r := public.fn_admin_estado_producto('10000000-9595-0000-0000-00000000000a', 'publicar', v, 'eeeeeeee-9595-0000-0000-000000000014');
  perform pg_temp.exigir('C4 ocultar y volver a publicar con 2.5 días: ahora + 60 h exactas', pg_temp.hasta() = now() + interval '60 hours', r::text);
end;
$$;

-- ============================================================= D. nuevo plazo expreso con decimales
do $$
declare r jsonb; v integer; antes record;
begin
  v := pg_temp.version();
  select * into antes from pg_temp.fila() as (dias numeric, hasta timestamptz, version integer, activo boolean);
  perform pg_temp.exigir_rechazo('D1 nuevo plazo de 2.555 días: rechazado sin redondear', format($q$select public.fn_admin_plazo_producto('10000000-9595-0000-0000-00000000000a', 2.555, %s, 'eeeeeeee-9595-0000-0000-000000000020')$q$, v), 'PT422', 'hasta dos decimales');
  perform pg_temp.exigir_rechazo('D2 nuevo plazo de 0.5 días', format($q$select public.fn_admin_plazo_producto('10000000-9595-0000-0000-00000000000a', 0.5, %s, 'eeeeeeee-9595-0000-0000-000000000021')$q$, v), 'PT422', 'de 1 a 365');
  perform pg_temp.exigir_rechazo('D3 nuevo plazo de 365.5 días', format($q$select public.fn_admin_plazo_producto('10000000-9595-0000-0000-00000000000a', 365.5, %s, 'eeeeeeee-9595-0000-0000-000000000022')$q$, v), 'PT422', 'de 1 a 365');
  perform pg_temp.exigir('D4 los rechazos no cambiaron nada (duración, fecha, versión)',
    (select dias_publicacion = antes.dias and publicado_hasta = antes.hasta and version = antes.version
       from public.productos where id = '10000000-9595-0000-0000-00000000000a'));
  r := public.fn_admin_plazo_producto('10000000-9595-0000-0000-00000000000a', 2.25, v, 'eeeeeeee-9595-0000-0000-000000000023');
  perform pg_temp.exigir('D5 nuevo plazo de 2.25 días: ahora + 54 h exactas', pg_temp.hasta() = now() + interval '54 hours' and pg_temp.dias() = 2.25
    and (r -> 'dias_publicacion') = '2.25'::jsonb and (r ->> 'plazo_decimal')::boolean, r::text);
  r := public.fn_admin_plazo_producto('10000000-9595-0000-0000-00000000000a', 2.25, v, 'eeeeeeee-9595-0000-0000-000000000023');
  perform pg_temp.exigir('D6 repetir esa operación (respuesta perdida) no extiende el plazo', r ->> 'estado' = 'ya_aplicada'
    and pg_temp.hasta() = now() + interval '54 hours' and pg_temp.version() = v + 1, r::text);
  v := pg_temp.version();
  r := public.fn_admin_plazo_producto('10000000-9595-0000-0000-00000000000a', 1.01, v, 'eeeeeeee-9595-0000-0000-000000000024');
  perform pg_temp.exigir('D7 1.01 días = 24 h 14 min 24 s exactos', pg_temp.hasta() = now() + interval '24 hours 14 minutes 24 seconds', r::text);
  v := pg_temp.version();
  r := public.fn_admin_plazo_producto('10000000-9595-0000-0000-00000000000a', 5, v, 'eeeeeeee-9595-0000-0000-000000000025');
  perform pg_temp.exigir('D8 un cliente anterior (entero) sigue funcionando: 5 días = 120 h', pg_temp.hasta() = now() + interval '120 hours' and pg_temp.dias() = 5, r::text);
  v := pg_temp.version();
  r := public.fn_admin_plazo_producto('10000000-9595-0000-0000-00000000000a', null, v, 'eeeeeeee-9595-0000-0000-000000000026');
  perform pg_temp.exigir('D9 sin vencimiento', pg_temp.hasta() is null and pg_temp.dias() is null, r::text);
end;
$$;

-- ============================================================= E. horario de verano: un día son 24 horas transcurridas
-- Con una zona horaria con cambio de hora en la sesión, «+ 1 day» de calendario daría 23 o 25 horas; el plazo no.
set local timezone = 'America/New_York';
do $$
declare r jsonb; v integer;
begin
  v := pg_temp.version();
  r := public.fn_admin_plazo_producto('10000000-9595-0000-0000-00000000000a', 2.5, v, 'eeeeeeee-9595-0000-0000-000000000030');
  perform pg_temp.exigir('E1 con una zona horaria de sesión con horario de verano: 2.5 días siguen siendo 60 h',
    extract(epoch from pg_temp.hasta() - now()) = 216000, r::text);
end;
$$;
reset timezone;
reset role;

-- ============================================================= F. vencer y auditoría
do $$
begin
  perform pg_temp.exigir('F1 la tienda la ve mientras su plazo decimal está vigente',
    exists (select 1 from public.catalogo_publico where id = (select clave_catalogo from public.productos where id = '10000000-9595-0000-0000-00000000000a')));
  update public.productos set publicado_hasta = now() where id = '10000000-9595-0000-0000-00000000000a';
  perform pg_temp.exigir('F2 al llegar a la fecha límite deja de verse',
    not exists (select 1 from public.catalogo_publico where id = (select clave_catalogo from public.productos where id = '10000000-9595-0000-0000-00000000000a')));
  perform pg_temp.exigir('F3 el historial registra el nuevo plazo decimal con su operación',
    exists (select 1 from public.historial h where h.fila_id = '10000000-9595-0000-0000-00000000000a' and h.tabla = 'productos'
              and h.lote = 'eeeeeeee-9595-0000-0000-000000000023'::uuid and 'publicado_hasta' = any (h.cambios) and 'dias_publicacion' = any (h.cambios)));
  perform pg_temp.exigir('F4 el producto con plazo entero sigue intacto',
    (select dias_publicacion = 3 and publicado_hasta = now() + interval '50 hours' from public.productos where id = '10000000-9595-0000-0000-00000000000c'));
end;
$$;
rollback;
