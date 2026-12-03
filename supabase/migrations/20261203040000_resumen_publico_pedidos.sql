-- Fichas informativas con acceso por token. Solo se guardan datos públicos de la selección.
create schema gama_pedidos;
revoke all on schema gama_pedidos from public, anon, authenticated, service_role;

create table gama_pedidos.resumen (
  token text primary key default replace(gen_random_uuid()::text,'-',''),
  operacion uuid not null unique,
  huella bytea not null,
  fichas jsonb not null,
  creado timestamptz not null default now(),
  vence timestamptz not null default now()+interval '30 days'
);
create index on gama_pedidos.resumen(creado);
create index on gama_pedidos.resumen(vence);

-- No se reciben enlaces libres. La ruta debe pertenecer a la galería del catálogo y además tener un formato permitido.
create function gama_pedidos.foto_valida(ruta text) returns text language sql immutable set search_path='' as $$
  select case when ruta !~ '[.][.]' and ruta ~
    '^(assets/[A-Za-z0-9_./ -]+[.](webp|png|jpe?g)|(https://[a-z0-9-]+[.]supabase[.]co|http://127[.]0[.]0[.]1:[0-9]{1,5})/storage/v1/object/public/fotos-catalogo/productos/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]{13}-[0-9a-z]{10}[.]webp)$'
    then ruta end
$$;

create function public.fn_crear_resumen_pedido(p_operacion uuid,p_lineas jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare
  previa gama_pedidos.resumen%rowtype;
  huella bytea;
  fichas jsonb;
  codigo text;
begin
  if p_operacion is null or jsonb_typeof(p_lineas) is distinct from 'array' or octet_length(p_lineas::text)>28000 then
    raise exception 'Selección inválida.' using errcode='PT422';
  end if;
  if jsonb_array_length(p_lineas) not between 1 and 50 then
    raise exception 'El resumen admite entre 1 y 50 líneas.' using errcode='PT422';
  end if;
  if exists(select 1 from jsonb_array_elements(p_lineas) x where jsonb_typeof(x)<>'object') then
    raise exception 'Línea inválida.' using errcode='PT422';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_lineas) x where
      x-array['producto','variante','referencia','talla','cantidad','foto','publico','marca','modelo','color']<>'{}' or
      coalesce(length(x->>'producto'),0) not between 1 and 160 or coalesce(length(x->>'variante'),0) not between 1 and 160 or
      coalesce(length(x->>'referencia'),0) not between 1 and 60 or coalesce(length(x->>'talla'),0) not between 1 and 24 or
      coalesce(length(x->>'marca'),0) not between 1 and 60 or coalesce(length(x->>'modelo'),0) not between 1 and 120 or
      length(coalesce(x->>'color',''))>60 or coalesce(x->>'publico','') not in ('','hombre','dama','unisex') or length(coalesce(x->>'foto',''))>400 or
      jsonb_typeof(x->'cantidad') is distinct from 'number' or x->>'cantidad' !~ '^([1-9]|10)$'
  ) or (select count(distinct (x->>'producto',x->>'variante',x->>'talla')) from jsonb_array_elements(p_lineas) x)<>jsonb_array_length(p_lineas) then
    raise exception 'Identidad o cantidad inválida.' using errcode='PT422';
  end if;
  huella:=sha256(convert_to(p_lineas::text,'UTF8'));

  -- Serializa creación y cuota. Una respuesta perdida con la misma operación conserva el mismo token.
  perform pg_advisory_xact_lock(716804132);
  select * into previa from gama_pedidos.resumen where operacion=p_operacion;
  if found then
    if previa.huella<>huella or previa.vence<=now() then raise exception 'La operación ya identifica otro resumen o venció.' using errcode='PT409'; end if;
    return previa.token;
  end if;
  if (select count(*) from gama_pedidos.resumen where creado>now()-interval '1 minute')>=120 then
    raise exception 'Hay muchos resúmenes en este momento. Inténtalo en un minuto.' using errcode='PT429';
  end if;
  delete from gama_pedidos.resumen where token in (
    select token from gama_pedidos.resumen where vence<=now() order by vence limit 200
  );

  -- Resuelve identidad pública a UUID y comprueba la variante, referencia, público, talla y foto en el servidor.
  select jsonb_agg(jsonb_build_object(
    'numero', i, 'producto',p.id,'variante',v.id,'marca',p.marca,'modelo',p.nombre,'publico',p.publico,
    'referencia',v.codigo_variante,'color',v.color,'talla',dato->>'talla','cantidad',(dato->>'cantidad')::integer,
    'foto',foto.ruta
  ) order by i)
  into fichas
  from jsonb_array_elements(p_lineas) with ordinality as linea(dato,i)
  join public.productos p on p.clave_catalogo=dato->>'producto' and p.activo
    and (p.publicado_hasta is null or p.publicado_hasta>now()) and p.retirado_en is null
  join public.variantes v on v.producto_id=p.id and v.clave_catalogo=dato->>'variante'
    and v.activa and v.codigo_variante=dato->>'referencia'
  left join lateral (
    select gama_pedidos.foto_valida(f.ruta) as ruta from public.fotos f where f.variante_id=v.id order by f.orden,f.ruta limit 1
  ) foto on true
  where p.marca=dato->>'marca' and p.nombre=dato->>'modelo' and v.color=coalesce(dato->>'color','')
    and coalesce(p.publico,'')=coalesce(dato->>'publico','')
    and coalesce(foto.ruta,'')=coalesce(dato->>'foto','')
    and exists(select 1 from public.tallas t where t.variante_id=v.id and t.talla=dato->>'talla' and t.activa
      and public.fn_estado_publico(t.estado,t.vigencia_desde,t.vence_en)='DISPONIBLE');
  if fichas is null or jsonb_array_length(fichas)<>jsonb_array_length(p_lineas) then
    raise exception 'La selección cambió. Revisa el catálogo antes de preparar las fotos.' using errcode='PT409';
  end if;
  insert into gama_pedidos.resumen(operacion,huella,fichas) values(p_operacion,huella,fichas) returning token into codigo;
  return codigo;
end;
$$;

create function public.fn_leer_resumen_pedido(p_token text)
returns jsonb language sql stable security definer set search_path='' as $$
  select fichas from gama_pedidos.resumen where p_token ~ '^[0-9a-f]{32}$' and token=p_token and vence>now()
$$;

revoke all on all tables in schema gama_pedidos from public, anon, authenticated, service_role;
revoke all on all functions in schema gama_pedidos from public, anon, authenticated, service_role;
revoke all on function public.fn_crear_resumen_pedido(uuid,jsonb),public.fn_leer_resumen_pedido(text) from public, anon, authenticated, service_role;
grant execute on function public.fn_crear_resumen_pedido(uuid,jsonb),public.fn_leer_resumen_pedido(text) to anon,authenticated;
notify pgrst, 'reload schema';
