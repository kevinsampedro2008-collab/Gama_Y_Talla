\set ON_ERROR_STOP on
begin;

insert into public.productos(id,codigo_interno,nombre,marca,publico,clave_legado,referencia_proveedor)
values
  ('bab00000-0000-4000-8000-000000000001','FIC-PED-D','COMETA','FICTICIA','dama','ficticio-d','COSTO PRIVADO'),
  ('bab00000-0000-4000-8000-000000000002','FIC-PED-H','COMETA','FICTICIA','hombre','ficticio-h',null),
  ('bab00000-0000-4000-8000-000000000003','FIC-PED-S','NIMBO','FICTICIA',null,'ficticio-s',null);

insert into public.variantes(id,producto_id,codigo_variante,color,precio,precio_anterior,id_legado)
values
  ('bad00000-0000-4000-8000-000000000001','bab00000-0000-4000-8000-000000000001','FIC-D1','NEGRO',150000,200000,'d1'),
  ('bad00000-0000-4000-8000-000000000002','bab00000-0000-4000-8000-000000000001','FIC-D2','NEGRO',170000,220000,'d2'),
  ('bad00000-0000-4000-8000-000000000003','bab00000-0000-4000-8000-000000000002','FIC-H1','',160000,0,'h1'),
  ('bad00000-0000-4000-8000-000000000004','bab00000-0000-4000-8000-000000000003','FIC-S1','',160000,0,'s1');

insert into public.fotos(variante_id,ruta)
values
  ('bad00000-0000-4000-8000-000000000001','assets/pruebas/negras-1.webp'),
  ('bad00000-0000-4000-8000-000000000002','assets/pruebas/negras-2.webp'),
  ('bad00000-0000-4000-8000-000000000003','http://127.0.0.1:58321/storage/v1/object/public/fotos-catalogo/productos/bab00000-0000-4000-8000-000000000002/bad00000-0000-4000-8000-000000000003/1785000000000-abc123def4.webp');

insert into public.tallas(variante_id,talla,estado,vigencia_desde,confirmado_en)
select id,'40','CONFIRMADA',now()-interval '10 minutes',now()-interval '10 minutes'
from public.variantes where id::text like 'bad00000-0000-4000-8000-%';
insert into public.tallas(variante_id,talla,estado)
values ('bad00000-0000-4000-8000-000000000002','41','REVISAR');

select set_config('gama.prueba_lineas', $datos$[
  { "producto":"ficticio-d", "variante":"d2", "referencia":"FIC-D2", "talla":"40", "cantidad":2, "foto":"assets/pruebas/negras-2.webp", "publico":"dama", "marca":"FICTICIA", "modelo":"COMETA", "color":"NEGRO" },
  { "producto":"ficticio-h", "variante":"h1", "referencia":"FIC-H1", "talla":"40", "cantidad":1, "foto":"http://127.0.0.1:58321/storage/v1/object/public/fotos-catalogo/productos/bab00000-0000-4000-8000-000000000002/bad00000-0000-4000-8000-000000000003/1785000000000-abc123def4.webp", "publico":"hombre", "marca":"FICTICIA", "modelo":"COMETA", "color":"" },
  { "producto":"ficticio-s", "variante":"s1", "referencia":"FIC-S1", "talla":"40", "cantidad":1, "foto":null, "publico":null, "marca":"FICTICIA", "modelo":"NIMBO", "color":"" }
]$datos$,true) is not null as fixture;

do $$
begin
  if has_schema_privilege('anon','gama_pedidos','USAGE')
    or has_table_privilege('anon','gama_pedidos.resumen','SELECT,INSERT,UPDATE,DELETE')
    or has_table_privilege('authenticated','gama_pedidos.resumen','SELECT,INSERT,UPDATE,DELETE')
    or has_schema_privilege('authenticated','gama_pedidos','USAGE') then
    raise exception 'La tabla admite acceso directo';
  end if;
end
$$;
set local role anon;
do $$
declare
  lineas jsonb := current_setting('gama.prueba_lineas')::jsonb;
  envio uuid := 'bab10000-0000-4000-8000-000000000000';
  token text;
  fichas jsonb;
  invalida jsonb;
  error_esperado text;
begin
  token := public.fn_crear_resumen_pedido(envio,lineas);
  if token !~ '^[0-9a-f]{32}$' or token is distinct from public.fn_crear_resumen_pedido(envio,lineas) then
    raise exception 'Token o idempotencia incorrectos';
  end if;
  fichas := public.fn_leer_resumen_pedido(token);
  if jsonb_array_length(fichas) is distinct from 3 or
    not (fichas @> '[
      {"numero":1,"producto":"bab00000-0000-4000-8000-000000000001","variante":"bad00000-0000-4000-8000-000000000002","modelo":"COMETA","publico":"dama","referencia":"FIC-D2","talla":"40","cantidad":2,"color":"NEGRO","foto":"assets/pruebas/negras-2.webp"},
      {"numero":2,"variante":"bad00000-0000-4000-8000-000000000003","modelo":"COMETA","publico":"hombre","referencia":"FIC-H1","color":""},
      {"numero":3,"publico":null,"color":"","foto":null}]'::jsonb) then
    raise exception 'Selección incorrecta: %', fichas;
  end if;
  if exists (select from jsonb_array_elements(fichas) as f where
    f-array['numero','producto','variante','marca','modelo','publico','referencia','color','talla','cantidad','foto'] <> '{}'::jsonb) then
    raise exception 'Datos innecesarios en el resumen';
  end if;
  if public.fn_leer_resumen_pedido('invalido') is not null
    or public.fn_leer_resumen_pedido('abababababababababababababababab') is not null then
    raise exception 'Lectura de token inválido o desconocido';
  end if;

  for invalida,error_esperado in select a,b from (values
    (jsonb_set(lineas,'{0,foto}','"https://example.invalid/zapato.webp"'),'PT409'),
    (jsonb_set(lineas,'{0,foto}','"assets/pruebas/negras-1.webp"'),'PT409'),
    (jsonb_set(lineas,'{0,referencia}','"FIC-D1"'),'PT409'),
    (jsonb_set(lineas,'{0,talla}','"41"'),'PT409'),
    (jsonb_set(lineas,'{0,modelo}','"OTRO"'),'PT409'),
    (jsonb_set(lineas,'{0,publico}','"hombre"'),'PT409'),
    (jsonb_set(lineas,'{0,cantidad}','11'),'PT422'),
    (jsonb_set(lineas,'{0,telefono}','"3000000000"'),'PT422'),
    (lineas||jsonb_build_array(lineas->0),'PT422'),
    ((select jsonb_agg(lineas->0) from generate_series(1,51)),'PT422'),
    ('[]'::jsonb,'PT422')
  ) as casos(a,b) loop
    begin
      perform public.fn_crear_resumen_pedido(gen_random_uuid(),invalida);
      raise exception 'Aceptó datos inválidos: %', invalida;
    exception when others then
      if sqlstate<>error_esperado then raise; end if;
    end;
  end loop;

  begin
    perform public.fn_crear_resumen_pedido(envio,jsonb_set(lineas,'{0,cantidad}','3'));
    raise exception 'Reutilizó una operación para otra selección';
  exception when sqlstate 'PT409' then null;
  end;
  perform set_config('gama.prueba_token',token,true);
  raise notice 'OK: permisos, identidad, fotos, datos mínimos, validación e idempotencia';
end
$$;
reset role;

update public.fotos set ruta='assets/pruebas/nueva.webp' where variante_id='bad00000-0000-4000-8000-000000000002';
update public.productos set activo=false where id='bab00000-0000-4000-8000-000000000002';
set local role anon;
do $$
begin
  if public.fn_leer_resumen_pedido(current_setting('gama.prueba_token'))->0->>'foto' is distinct from 'assets/pruebas/negras-2.webp' then
    raise exception 'El enlace cambió después de modificar el catálogo';
  end if;
  begin
    perform public.fn_crear_resumen_pedido(gen_random_uuid(),current_setting('gama.prueba_lineas')::jsonb);
    raise exception 'Aceptó una selección obsoleta';
  exception when sqlstate 'PT409' then null;
  end;
  raise notice 'OK: conservación de la instantánea y rechazo de selección obsoleta';
end
$$;
reset role;
update gama_pedidos.resumen set vence=now() where token=current_setting('gama.prueba_token');
insert into gama_pedidos.resumen(operacion,huella,fichas)
select gen_random_uuid(),sha256('fixture'::bytea),'[]'::jsonb from generate_series(1,119);
set local role anon;
do $$
begin
  if public.fn_leer_resumen_pedido(current_setting('gama.prueba_token')) is not null then
    raise exception 'El enlace caducado sigue abierto';
  end if;
  begin
    perform public.fn_crear_resumen_pedido(gen_random_uuid(),current_setting('gama.prueba_lineas')::jsonb);
    raise exception 'No se aplicó el límite de creación';
  exception when sqlstate 'PT429' then null;
  end;
  raise notice 'OK: caducidad del enlace y límite de creación';
end
$$;
rollback;
