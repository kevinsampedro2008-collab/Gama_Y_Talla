-- Usar una base desechable con 00_entorno_supabase, las migraciones históricas y la de nombres opcionales.
begin;

insert into public.administradores (user_id, nombre)
values ('4c37cbe4-16f2-4d29-84b8-8b8e28ad601f', 'Prueba local de variantes');
insert into storage.objects (bucket_id, name)
select 'fotos-catalogo', format('productos/2d2d25f4-95ec-4875-be5e-3130f222d25d/c1111111-0000-4000-8000-%s/1763350000000-variante%s.webp',
    lpad(i::text, 12, '0'), lpad(i::text, 2, '0'))
from generate_series(1, 4) as s(i);

set local role authenticated;
set local "request.jwt.claim.sub" to '4c37cbe4-16f2-4d29-84b8-8b8e28ad601f';

do $$
declare
  producto constant uuid := '2d2d25f4-95ec-4875-be5e-3130f222d25d';
  datos jsonb;
  variantes jsonb;
  version_actual integer;
  codigo_repetido text;
begin
  select jsonb_agg(jsonb_build_object(
    'id', format('c1111111-0000-4000-8000-%s', lpad(i::text,12,'0')),
    'color', case when i<=2 then 'negro' else '   ' end,
    'precio', 140000+i*10000, 'precio_anterior', case when i=1 then 200000 else 0 end,
    'orden', i,
    'tallas', jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'talla',(39+i)::text,'activa',true)),
    'fotos', jsonb_build_array(jsonb_build_object('ruta',format(
      'http://127.0.0.1:54321/storage/v1/object/public/fotos-catalogo/productos/%s/c1111111-0000-4000-8000-%s/1763350000000-variante%s.webp',
      producto,lpad(i::text,12,'0'),lpad(i::text,2,'0'))))
  ) order by i) into variantes from generate_series(1,4) as s(i);
  datos := jsonb_build_object('id',producto,'nombre','COMETA','marca','FICTICIA','categoria','URBANAS','publico','unisex',
    'nuevo_ingreso',true,'variantes',variantes #- '{3,color}');
  version_actual := (public.fn_admin_guardar_producto(datos,null,gen_random_uuid())->>'version')::integer;

  if not (select count(*)=4 and count(distinct id)=4 and count(distinct codigo_variante)=4
       and array_agg(color order by orden)=array['NEGRO','NEGRO','','']
     from public.variantes where producto_id=producto) then
    raise exception 'Las cuatro variantes deben seguir siendo independientes y conservar sus nombres.';
  end if;

  select codigo_variante into codigo_repetido from public.variantes where producto_id=producto and orden=1;
  begin
    perform public.fn_admin_guardar_producto(jsonb_set(datos,'{variantes,1,codigo_variante}',to_jsonb(codigo_repetido)),version_actual,gen_random_uuid());
    raise exception 'El servidor aceptó un código de variante repetido.';
  exception when sqlstate 'PT409' or sqlstate 'PT422' then null;
  end;
  begin
    perform public.fn_admin_guardar_producto(jsonb_set(datos,'{variantes,2,color}',to_jsonb(repeat('A',61))),version_actual,gen_random_uuid());
    raise exception 'El servidor aceptó un nombre que excede 60 caracteres.';
  exception when sqlstate 'PT422' then null;
  end;

  perform public.fn_admin_estado_producto(producto,'publicar',version_actual,gen_random_uuid());
end;
$$;

set local role anon;
do $$
declare lista jsonb;
begin
  select variantes into lista from public.catalogo_publico where nombre='COMETA' and marca='FICTICIA' and "nuevoIngreso";
  if lista is null or jsonb_array_length(lista)<>4 or
    (select count(distinct x->>'codigoVariante') from jsonb_array_elements(lista) x)<>4 or
    (select count(distinct x->'imagenes'->>0) from jsonb_array_elements(lista) x)<>4 or
    (select count(distinct x->'tallas'->0->>'talla') from jsonb_array_elements(lista) x)<>4 or
    (select count(distinct x->>'precio') from jsonb_array_elements(lista) x)<>4 or
    (lista->0->>'precioAnterior')::integer is distinct from 200000 or
    lista->0->>'color' is distinct from 'NEGRO' or lista->1->>'color' is distinct from 'NEGRO' or
    lista->2->>'color' is distinct from '' or lista->3->>'color' is distinct from '' then
    raise exception 'La vista pública perdió un nombre, identidad, foto, talla, precio o etiqueta.';
  end if;
  raise notice 'OK Guardado y publicación con cuatro variantes; nombres, UUID, códigos, fotos, tallas, venta, descuento y Nuevo ingreso verificados.';
end;
$$;

rollback;
