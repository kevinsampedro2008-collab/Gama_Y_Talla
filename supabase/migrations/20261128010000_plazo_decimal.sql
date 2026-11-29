-- Etapa 24 · Duración de la publicación con días decimales (hasta dos decimales)
--
-- Se aplica DESPUÉS de 20261126010000_plazo_publicacion (que no se modifica).
--
-- QUÉ CAMBIA
-- ----------
-- 1. productos.dias_publicacion pasa de integer a numeric (sin escala fija) con dos restricciones: de 1 a 365 y como
--    mucho dos decimales (valor = su truncado a centésimas). Sin escala fija porque numeric(5,2) REDONDEARÍA en
--    silencio una escritura directa de 2.555; así se rechaza. La conversión de los enteros es exacta: cada producto
--    conserva su duración, su fecha límite (publicado_hasta no se toca), su versión y su estado. No se recalcula ningún
--    vencimiento, no se publica ni se oculta nada, y un ALTER TYPE no dispara los disparadores de fila (sin historial).
-- 2. fn_plazo_capacidades(): comprobación de SOLO LECTURA de lo que admite este servidor ({"dias_decimales": 2, ...}).
--    El panel la consulta antes de enviar una fracción: la existencia de la columna no basta (con 20261126010000 la
--    columna existe y es entera). Sin esta función, el panel admite solo días enteros y lo explica.
-- 3. fn_admin_guardar_producto (misma firma, permisos y reglas): «dias_publicacion» admite hasta dos decimales. Se
--    valida el texto del número ANTES de convertirlo; un exceso de decimales, un valor fuera de rango o un tipo
--    distinto de número se rechazan con PT422 (sin redondear). Responde además «plazo_decimal»: true.
-- 4. fn_admin_estado_producto (misma firma, permisos y reglas): el vencimiento se calcula en SEGUNDOS
--    (días × 86 400): 2.5 días = 60 h exactas, 2.25 = 54 h. Antes usaba make_interval(hours => días × 24), que no
--    acepta fracciones. Sigue empezando con la hora del servidor al confirmar la publicación; repetir la operación no
--    recalcula nada.
-- 5. fn_admin_plazo_producto: p_dias pasa de integer a numeric. Se elimina la firma anterior antes de crear la nueva
--    (sin sobrecargas ambiguas para PostgREST). Mismas reglas: publicada, mismos requisitos que publicar, control de
--    versión, operación estable (repetirla no extiende el plazo), administrador, SECURITY INVOKER y auditoría.
--
-- Compatibilidad: un panel anterior sigue funcionando (envía enteros, que se aceptan igual; lee números). La tienda no
-- cambia: solo lee publicado_hasta. RLS, permisos por columna y auditoría (historial genérico) quedan como estaban.
-- Escrita y probada solo en el stack local. Pruebas: supabase/pruebas/95_plazo_decimal.sql (y 94, actualizada).

-- =====================================================================
-- 1. Columna: días con hasta dos decimales, sin redondeos silenciosos
-- =====================================================================
alter table public.productos alter column dias_publicacion type numeric using dias_publicacion::numeric;
alter table public.productos drop constraint if exists productos_dias_publicacion_centesimas;
alter table public.productos add constraint productos_dias_publicacion_centesimas
  check (dias_publicacion is null or dias_publicacion = pg_catalog.trunc(dias_publicacion, 2));
comment on column public.productos.dias_publicacion is
  'Duracion (dias de 24 horas, de 1 a 365, con hasta dos decimales) de la proxima publicacion; null = sin vencimiento. No publica ni cambia una fecha limite en curso.';

-- =====================================================================
-- 2. Qué admite este servidor (solo lectura)
-- =====================================================================
create or replace function public.fn_plazo_capacidades()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$ select pg_catalog.jsonb_build_object('dias_decimales', 2, 'dias_minimo', 1, 'dias_maximo', 365, 'migracion', '20261128010000') $$;
comment on function public.fn_plazo_capacidades() is
  'Panel: que admite este servidor para la duracion de la publicacion (dias de 1 a 365 con hasta dos decimales). Solo lectura.';
revoke all on function public.fn_plazo_capacidades() from public, anon, service_role;
grant execute on function public.fn_plazo_capacidades() to authenticated;

-- =====================================================================
-- 3. Guardar un producto: la duración admite hasta dos decimales
-- =====================================================================
create or replace function public.fn_admin_guardar_producto(
  p_datos     jsonb,
  p_version   integer,
  p_operacion uuid
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id           uuid;
  v_actual       record;
  v_version      integer;
  v_codigo       text;
  v_cod_pedido   text;
  v_publico      text;
  v_publico_pide boolean;
  v_muestra      text;
  v_forma        text;
  v_var          jsonb;
  v_var_id       uuid;
  v_talla        jsonb;
  v_talla_id     uuid;
  v_foto         jsonb;
  v_ruta         text;
  v_objeto       text;
  v_rutas        text[];
  v_codigos      text[] := array[]::text[];
  v_ids          uuid[];
  v_valor        numeric;
  v_choque       text;
  v_precio       integer;
  v_anterior     integer;
  v_texto        text;
  v_n            integer;
  v_existente    record;
  v_resultado    jsonb := '[]'::jsonb;
  v_conservadas  jsonb := '[]'::jsonb;
  v_activa       boolean;
  v_original     boolean;
  v_existe       boolean;
  v_dias         numeric;
  v_dias_pide    boolean;
begin
  if not public.fn_es_administrador() then
    raise exception 'Solo un administrador puede guardar productos.' using errcode = '42501';
  end if;
  if p_operacion is null then
    raise exception 'Falta el identificador de la operación.' using errcode = 'PT422';
  end if;
  if p_datos is null or pg_catalog.jsonb_typeof(p_datos) <> 'object' then
    raise exception 'Los datos del producto no son válidos.' using errcode = 'PT422';
  end if;

  begin
    v_id := (p_datos ->> 'id')::uuid;
  exception when others then
    v_id := null;
  end;
  if v_id is null then
    raise exception 'Falta el identificador del producto.' using errcode = 'PT422';
  end if;

  perform pg_catalog.set_config('gamaytalla.lote', p_operacion::text, true);

  select p.id, p.version, p.ultima_operacion, p.codigo_interno, p.nombre, p.publico
    into v_actual
    from public.productos p
   where p.id = v_id
     for update;
  v_existe := found;

  if found and v_actual.ultima_operacion = p_operacion then
    return pg_catalog.jsonb_build_object('estado', 'ya_aplicada', 'id', v_id,
             'codigo_interno', v_actual.codigo_interno, 'version', v_actual.version, 'codigos_editables', true,
             'publico_y_muestras', true, 'publico_obligatorio', true, 'forma_muestra', true,
             'plazo_publicacion', true, 'plazo_decimal', true);
  end if;

  if p_version is null and found then
    raise exception 'Ya existe un producto con este identificador.'
      using errcode = 'PT409', detail = pg_catalog.jsonb_build_object('motivo', 'existe', 'version', v_actual.version)::text;
  end if;
  if p_version is not null and not found then
    raise exception 'La zapatilla ya no existe.' using errcode = 'PT404';
  end if;
  if p_version is not null and v_actual.version <> p_version then
    raise exception 'Otra edición de esta zapatilla se guardó antes que la tuya.'
      using errcode = 'PT409', detail = pg_catalog.jsonb_build_object('motivo', 'version', 'version', v_actual.version)::text;
  end if;

  -- ------------------------------------------------ datos del producto
  v_texto := pg_catalog.btrim(coalesce(p_datos ->> 'nombre', ''));
  if v_texto = '' or pg_catalog.length(v_texto) > 120 then
    raise exception 'Escribe el nombre del modelo (hasta 120 caracteres).' using errcode = 'PT422';
  end if;
  v_texto := pg_catalog.btrim(coalesce(p_datos ->> 'marca', ''));
  if v_texto = '' or pg_catalog.length(v_texto) > 60 then
    raise exception 'Escribe la marca (hasta 60 caracteres).' using errcode = 'PT422';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_datos ->> 'categoria', ''))) not between 1 and 60 then
    raise exception 'Escribe la categoría (hasta 60 caracteres).' using errcode = 'PT422';
  end if;
  if pg_catalog.length(coalesce(p_datos ->> 'referencia_proveedor', '')) > 60
     or pg_catalog.length(coalesce(p_datos ->> 'segmento', '')) > 60 then
    raise exception 'La referencia y el segmento admiten hasta 60 caracteres.' using errcode = 'PT422';
  end if;
  if pg_catalog.length(coalesce(p_datos ->> 'descripcion', '')) > 2000 then
    raise exception 'La descripción admite hasta 2000 caracteres.' using errcode = 'PT422';
  end if;
  if pg_catalog.jsonb_typeof(p_datos -> 'variantes') is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_datos -> 'variantes') > 20 then
    raise exception 'Los colores no son válidos (como mucho 20).' using errcode = 'PT422';
  end if;

  -- ------------------------------------------------ código de la zapatilla
  -- null = no se cambia (o se genera, al crear).
  v_cod_pedido := null;
  if p_datos ? 'codigo_interno' and pg_catalog.jsonb_typeof(p_datos -> 'codigo_interno') <> 'null' then
    v_cod_pedido := pg_catalog.upper(pg_catalog.btrim(p_datos ->> 'codigo_interno'));
    if v_cod_pedido = '' then
      if p_version is not null then
        raise exception 'El código de la zapatilla no puede quedar vacío.' using errcode = 'PT422';
      end if;
      v_cod_pedido := null;
    elsif p_version is not null and v_cod_pedido = v_actual.codigo_interno then
      v_cod_pedido := null;
    elsif v_cod_pedido !~ '^[A-Z0-9Ñ][A-Z0-9Ñ._/-]{0,28}[A-Z0-9Ñ]$' then
      raise exception 'El código de la zapatilla debe tener entre 2 y 30 caracteres: letras, números y - _ . / (sin espacios ni símbolos al principio o al final).'
        using errcode = 'PT422';
    else
      select p.nombre into v_choque from public.productos p where p.codigo_interno = v_cod_pedido and p.id <> v_id;
      if found then
        raise exception 'El código «%» ya lo usa la zapatilla «%». Elige otro.', v_cod_pedido, v_choque using errcode = 'PT422';
      end if;
    end if;
  end if;

  -- ------------------------------------------------ público (17: obligatorio, con Unisex)
  -- Enviado: debe ser hombre, dama o unisex (sin distinguir mayúsculas ni espacios exteriores);
  -- null, vacío u otro valor se rechazan, así que nadie quita la clasificación por esta vía.
  -- Ausente: un cliente anterior que edita una zapatilla YA clasificada la conserva; al crear,
  -- o si la zapatilla todavía no tiene público (registros heredados), se exige elegirlo.
  v_publico_pide := p_datos ? 'publico';
  v_publico := null;
  if v_publico_pide then
    if pg_catalog.jsonb_typeof(p_datos -> 'publico') is distinct from 'string' then
      raise exception 'Elige el público en la tienda: Hombre, Dama o Unisex.' using errcode = 'PT422',
        detail = pg_catalog.jsonb_build_object('motivo', 'publico')::text;
    end if;
    v_publico := nullif(pg_catalog.lower(pg_catalog.btrim(p_datos ->> 'publico')), '');
    if v_publico is null or v_publico not in ('hombre', 'dama', 'unisex') then
      raise exception 'Elige el público en la tienda: Hombre, Dama o Unisex.' using errcode = 'PT422',
        detail = pg_catalog.jsonb_build_object('motivo', 'publico')::text;
    end if;
  elsif not v_existe or v_actual.publico is null then
    raise exception 'Elige el público en la tienda (Hombre, Dama o Unisex): esta zapatilla todavía no lo tiene.' using errcode = 'PT422',
      detail = pg_catalog.jsonb_build_object('motivo', 'publico')::text;
  end if;

  -- ------------------------------------------------ duración de la publicación (etapa 24; decimales: 20261128010000)
  -- Ausente: se conserva lo guardado (al crear: sin vencimiento). null: sin vencimiento. Número de 1 a 365 con hasta
  -- dos decimales: días de 24 horas que durará la PRÓXIMA publicación. Se valida el TEXTO del número antes de
  -- convertirlo (una conversión con escala fija redondearía en silencio: 2.555 no puede convertirse en 2.56).
  -- Guardar nunca cambia la fecha límite de una
  -- publicación en curso (publicado_hasta) ni publica: eso es de fn_admin_estado_producto y fn_admin_plazo_producto.
  v_dias_pide := p_datos ? 'dias_publicacion';
  v_dias := null;
  if v_dias_pide and pg_catalog.jsonb_typeof(p_datos -> 'dias_publicacion') <> 'null' then
    if pg_catalog.jsonb_typeof(p_datos -> 'dias_publicacion') <> 'number'
       or (p_datos ->> 'dias_publicacion') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$' then
      raise exception 'La duración de la publicación debe ser un número de días de 1 a 365, con hasta dos decimales.' using errcode = 'PT422',
        detail = pg_catalog.jsonb_build_object('motivo', 'dias_publicacion')::text;
    end if;
    v_dias := (p_datos ->> 'dias_publicacion')::numeric;
    if v_dias < 1 or v_dias > 365 then
      raise exception 'La duración de la publicación debe ser un número de días de 1 a 365, con hasta dos decimales.' using errcode = 'PT422',
        detail = pg_catalog.jsonb_build_object('motivo', 'dias_publicacion')::text;
    end if;
  end if;

  -- ------------------------------------------------ códigos de los colores (antes de escribir nada)
  for v_var in select * from pg_catalog.jsonb_array_elements(p_datos -> 'variantes') loop
    if v_var ? 'codigo_variante' and pg_catalog.jsonb_typeof(v_var -> 'codigo_variante') <> 'null' then
      v_texto := pg_catalog.upper(pg_catalog.btrim(v_var ->> 'codigo_variante'));
      if v_texto <> '' then
        if v_texto = any (v_codigos) then
          raise exception 'Dos colores del formulario tienen el mismo código «%».', v_texto using errcode = 'PT422';
        end if;
        v_codigos := v_codigos || v_texto;
      end if;
    end if;
  end loop;

  if p_version is null then
    begin
      insert into public.productos (id, codigo_interno, nombre, marca, categoria, referencia_proveedor, descripcion,
                                    segmento, destacado, nuevo_ingreso, orden, activo, version, ultima_operacion, publico,
                                    dias_publicacion)
      values (v_id,
              v_cod_pedido,
              pg_catalog.upper(pg_catalog.btrim(p_datos ->> 'nombre')),
              pg_catalog.upper(pg_catalog.btrim(p_datos ->> 'marca')),
              pg_catalog.upper(pg_catalog.btrim(p_datos ->> 'categoria')),
              nullif(pg_catalog.btrim(coalesce(p_datos ->> 'referencia_proveedor', '')), ''),
              nullif(pg_catalog.btrim(coalesce(p_datos ->> 'descripcion', '')), ''),
              nullif(pg_catalog.btrim(coalesce(p_datos ->> 'segmento', '')), ''),
              coalesce((p_datos ->> 'destacado')::boolean, false),
              coalesce((p_datos ->> 'nuevo_ingreso')::boolean, false),
              coalesce((p_datos ->> 'orden')::integer, 0),
              false, 1, p_operacion, v_publico, v_dias)
      returning codigo_interno, version into v_codigo, v_version;
    exception when unique_violation then
      -- Otro guardado tomó el mismo código entre la comprobación y la escritura.
      raise exception 'El código «%» ya lo usa otra zapatilla. Elige otro.', coalesce(v_cod_pedido, '(automático)') using errcode = 'PT422';
    end;
  else
    begin
      update public.productos p
         set codigo_interno       = coalesce(v_cod_pedido, p.codigo_interno),
             nombre               = pg_catalog.upper(pg_catalog.btrim(p_datos ->> 'nombre')),
             marca                = pg_catalog.upper(pg_catalog.btrim(p_datos ->> 'marca')),
             categoria            = pg_catalog.upper(pg_catalog.btrim(p_datos ->> 'categoria')),
             referencia_proveedor = nullif(pg_catalog.btrim(coalesce(p_datos ->> 'referencia_proveedor', '')), ''),
             descripcion          = nullif(pg_catalog.btrim(coalesce(p_datos ->> 'descripcion', '')), ''),
             segmento             = nullif(pg_catalog.btrim(coalesce(p_datos ->> 'segmento', '')), ''),
             destacado            = coalesce((p_datos ->> 'destacado')::boolean, false),
             nuevo_ingreso        = coalesce((p_datos ->> 'nuevo_ingreso')::boolean, false),
             orden                = coalesce((p_datos ->> 'orden')::integer, 0),
             publico              = case when v_publico_pide then v_publico else p.publico end,
             dias_publicacion     = case when v_dias_pide then v_dias else p.dias_publicacion end,
             version              = p.version + 1,
             ultima_operacion     = p_operacion
       where p.id = v_id and p.version = p_version
      returning codigo_interno, version into v_codigo, v_version;
    exception when unique_violation then
      raise exception 'El código «%» ya lo usa otra zapatilla. Elige otro.', v_cod_pedido using errcode = 'PT422';
    end;
    if not found then
      raise exception 'Otra edición de esta zapatilla se guardó antes que la tuya.' using errcode = 'PT409';
    end if;
  end if;

  -- ------------------------------------------------ colores
  select pg_catalog.array_agg(v.id) into v_ids
    from public.variantes v
   where v.producto_id = v_id
     and not exists (select 1 from pg_catalog.jsonb_array_elements(p_datos -> 'variantes') e
                      where e ->> 'id' = v.id::text);
  if v_ids is not null then
    raise exception 'El formulario no incluye todos los colores de esta zapatilla. Recarga los datos.' using errcode = 'PT409';
  end if;

  for v_var in select * from pg_catalog.jsonb_array_elements(p_datos -> 'variantes') loop
    begin
      v_var_id := (v_var ->> 'id')::uuid;
    exception when others then
      v_var_id := null;
    end;
    if v_var_id is null then
      raise exception 'Falta el identificador de un color.' using errcode = 'PT422';
    end if;

    v_texto := pg_catalog.upper(pg_catalog.btrim(coalesce(v_var ->> 'color', '')));
    if v_texto = '' or pg_catalog.length(v_texto) > 60 then
      raise exception 'Escribe el nombre de cada color (hasta 60 caracteres).' using errcode = 'PT422';
    end if;
    begin
      v_precio   := coalesce((v_var ->> 'precio')::integer, 0);
      v_anterior := coalesce((v_var ->> 'precio_anterior')::integer, 0);
    exception when others then
      raise exception 'El precio de «%» debe ser un número entero de pesos.', v_texto using errcode = 'PT422';
    end;
    if v_precio < 0 or v_precio > 100000000 or v_anterior < 0 or v_anterior > 100000000 then
      raise exception 'El precio de «%» debe estar entre 0 y 100.000.000.', v_texto using errcode = 'PT422';
    end if;
    if v_anterior > 0 and (v_precio = 0 or v_anterior <= v_precio) then
      raise exception 'En «%», el precio anterior debe ser mayor que el actual (y el actual no puede ser 0).', v_texto
        using errcode = 'PT422';
    end if;
    if pg_catalog.length(coalesce(v_var ->> 'referencia_variante', '')) > 60 then
      raise exception 'La referencia del proveedor del color admite hasta 60 caracteres.' using errcode = 'PT422';
    end if;

    select v.id, v.producto_id, v.codigo_variante into v_existente from public.variantes v where v.id = v_var_id;
    if found and v_existente.producto_id <> v_id then
      raise exception 'Un color del formulario pertenece a otra zapatilla.' using errcode = 'PT422';
    end if;

    -- Código del color pedido (null = no se cambia / se genera).
    v_cod_pedido := null;
    if v_var ? 'codigo_variante' and pg_catalog.jsonb_typeof(v_var -> 'codigo_variante') <> 'null' then
      v_cod_pedido := pg_catalog.upper(pg_catalog.btrim(v_var ->> 'codigo_variante'));
      if v_cod_pedido = '' then
        if found then
          raise exception 'El código del color «%» no puede quedar vacío.', v_texto using errcode = 'PT422';
        end if;
        v_cod_pedido := null;
      elsif found and v_cod_pedido = v_existente.codigo_variante then
        v_cod_pedido := null;
      elsif v_cod_pedido !~ '^[A-Z0-9Ñ][A-Z0-9Ñ._/-]{0,38}[A-Z0-9Ñ]$' then
        raise exception 'El código del color «%» debe tener entre 2 y 40 caracteres: letras, números y - _ . / (sin espacios ni símbolos al principio o al final).', v_texto
          using errcode = 'PT422';
      else
        select p.nombre || ' · ' || v.color into v_choque
          from public.variantes v join public.productos p on p.id = v.producto_id
         where v.codigo_variante = v_cod_pedido and v.id <> v_var_id;
        if found then
          raise exception 'El código de color «%» ya lo usa «%». Elige otro.', v_cod_pedido, v_choque using errcode = 'PT422';
        end if;
      end if;
    end if;

    -- Muestra del color (16.3): ausente = no se cambia; null o vacío = sin muestra; si no, un
    -- hexadecimal #rrggbb (se guarda en minúsculas).
    v_muestra := null;
    if v_var ? 'muestra_color' and pg_catalog.jsonb_typeof(v_var -> 'muestra_color') <> 'null' then
      if pg_catalog.jsonb_typeof(v_var -> 'muestra_color') <> 'string' then
        raise exception 'La muestra de «%» debe ser un color hexadecimal como #1A2B3C.', v_texto using errcode = 'PT422';
      end if;
      v_muestra := nullif(pg_catalog.lower(pg_catalog.btrim(v_var ->> 'muestra_color')), '');
      if v_muestra is not null and v_muestra !~ '^#[0-9a-f]{6}$' then
        raise exception 'La muestra de «%» debe ser un color hexadecimal como #1A2B3C.', v_texto using errcode = 'PT422';
      end if;
    end if;

    -- 18: cómo se muestra el color en el selector de la ficha. Ausente o null = no se cambia (al
    -- crear, «circulo»); si no, 'circulo' o 'foto' (sin distinguir mayúsculas ni espacios).
    v_forma := null;
    if v_var ? 'forma_muestra' and pg_catalog.jsonb_typeof(v_var -> 'forma_muestra') <> 'null' then
      if pg_catalog.jsonb_typeof(v_var -> 'forma_muestra') <> 'string' then
        raise exception 'Elige cómo mostrar «%»: círculo de color o foto de la zapatilla.', v_texto using errcode = 'PT422';
      end if;
      v_forma := pg_catalog.lower(pg_catalog.btrim(v_var ->> 'forma_muestra'));
      if v_forma not in ('circulo', 'foto') then
        raise exception 'Elige cómo mostrar «%»: círculo de color o foto de la zapatilla.', v_texto using errcode = 'PT422';
      end if;
    end if;

    select v.id into v_existente from public.variantes v where v.id = v_var_id;
    begin
      if found then
        update public.variantes v
           set codigo_variante     = coalesce(v_cod_pedido, v.codigo_variante),
               color               = v_texto,
               referencia_variante = nullif(pg_catalog.btrim(coalesce(v_var ->> 'referencia_variante', '')), ''),
               precio              = v_precio,
               precio_anterior     = v_anterior,
               activa              = coalesce((v_var ->> 'activa')::boolean, true),
               orden               = coalesce((v_var ->> 'orden')::integer, 0),
               muestra_color       = case when v_var ? 'muestra_color' then v_muestra else v.muestra_color end,
               forma_muestra       = coalesce(v_forma, v.forma_muestra)
         where v.id = v_var_id
           and (v.codigo_variante, v.color, v.referencia_variante, v.precio, v.precio_anterior, v.activa, v.orden, v.muestra_color, v.forma_muestra)
               is distinct from
               (coalesce(v_cod_pedido, v.codigo_variante), v_texto, nullif(pg_catalog.btrim(coalesce(v_var ->> 'referencia_variante', '')), ''),
                v_precio, v_anterior, coalesce((v_var ->> 'activa')::boolean, true), coalesce((v_var ->> 'orden')::integer, 0),
                case when v_var ? 'muestra_color' then v_muestra else v.muestra_color end,
                coalesce(v_forma, v.forma_muestra));
      else
        insert into public.variantes (id, producto_id, codigo_variante, color, referencia_variante, precio, precio_anterior, activa, orden, muestra_color, forma_muestra)
        values (v_var_id, v_id, v_cod_pedido, v_texto,
                nullif(pg_catalog.btrim(coalesce(v_var ->> 'referencia_variante', '')), ''),
                v_precio, v_anterior, coalesce((v_var ->> 'activa')::boolean, true),
                coalesce((v_var ->> 'orden')::integer, 0), v_muestra, coalesce(v_forma, 'circulo'));
      end if;
    exception when unique_violation then
      raise exception 'El código de color «%» ya lo usa otro color. Elige otro.', coalesce(v_cod_pedido, '(automático)') using errcode = 'PT422';
    end;

    -- ---------------------------------------------- tallas del color
    if pg_catalog.jsonb_typeof(coalesce(v_var -> 'tallas', '[]'::jsonb)) <> 'array'
       or pg_catalog.jsonb_array_length(coalesce(v_var -> 'tallas', '[]'::jsonb)) > 40 then
      raise exception 'Las tallas de «%» no son válidas (como mucho 40).', v_texto using errcode = 'PT422';
    end if;
    select pg_catalog.array_agg(t.talla) into v_rutas
      from public.tallas t
     where t.variante_id = v_var_id
       and not exists (select 1 from pg_catalog.jsonb_array_elements(coalesce(v_var -> 'tallas', '[]'::jsonb)) e
                        where e ->> 'id' = t.id::text);
    if v_rutas is not null then
      raise exception 'El formulario no incluye todas las tallas de «%». Recarga los datos.', v_texto using errcode = 'PT409';
    end if;

    for v_talla in select * from pg_catalog.jsonb_array_elements(coalesce(v_var -> 'tallas', '[]'::jsonb)) loop
      begin
        v_talla_id := (v_talla ->> 'id')::uuid;
      exception when others then
        v_talla_id := null;
      end;
      if v_talla_id is null then
        raise exception 'Falta el identificador de una talla de «%».', v_texto using errcode = 'PT422';
      end if;

      select t.id, t.variante_id, t.talla, t.activa into v_existente from public.tallas t where t.id = v_talla_id for update;
      if found then
        if v_existente.variante_id <> v_var_id then
          raise exception 'Una talla del formulario pertenece a otro color.' using errcode = 'PT422';
        end if;
        if v_existente.talla <> (v_talla ->> 'talla') then
          raise exception 'La talla % no se puede renombrar; desactívala y añade la nueva.', v_existente.talla using errcode = 'PT422';
        end if;
        if pg_catalog.jsonb_typeof(v_talla -> 'activa_original') is distinct from 'boolean'
           or pg_catalog.jsonb_typeof(v_talla -> 'activa') is distinct from 'boolean' then
          raise exception 'Falta el estado original de la talla % de «%». Recarga el formulario.', v_existente.talla, v_texto
            using errcode = 'PT422';
        end if;
        v_activa := (v_talla ->> 'activa')::boolean;
        v_original := (v_talla ->> 'activa_original')::boolean;
        if v_activa is distinct from v_original then
          update public.tallas t set activa = v_activa where t.id = v_talla_id and t.activa = v_original;
        elsif v_existente.activa is distinct from v_original then
          v_conservadas := v_conservadas || pg_catalog.jsonb_build_object('id', v_talla_id, 'talla', v_existente.talla,
                                                                         'color', v_texto, 'activa', v_existente.activa);
        end if;
      else
        v_valor := public.fn_valor_talla(v_talla ->> 'talla');
        if v_valor is null then
          raise exception 'La talla «%» no tiene un formato válido (por ejemplo 40, 40,5 o 40 1/3).',
                          coalesce(v_talla ->> 'talla', '') using errcode = 'PT422';
        end if;
        select t.talla into v_choque
          from public.tallas t
         where t.variante_id = v_var_id and public.fn_valor_talla(t.talla) = v_valor
         limit 1;
        if found then
          raise exception 'La talla % de «%» equivale a la talla % que ya existe. Reactívala en lugar de añadirla otra vez.',
                          v_talla ->> 'talla', v_texto, v_choque using errcode = 'PT422';
        end if;
        insert into public.tallas (id, variante_id, talla, activa, estado, origen)
        values (v_talla_id, v_var_id, v_talla ->> 'talla', coalesce((v_talla ->> 'activa')::boolean, true), 'REVISAR', 'manual');
      end if;
    end loop;

    -- ---------------------------------------------- galería del color
    if pg_catalog.jsonb_typeof(coalesce(v_var -> 'fotos', '[]'::jsonb)) <> 'array'
       or pg_catalog.jsonb_array_length(coalesce(v_var -> 'fotos', '[]'::jsonb)) > 12 then
      raise exception 'La galería de «%» admite como mucho 12 fotos.', v_texto using errcode = 'PT422';
    end if;
    v_rutas := array[]::text[];
    v_n := 0;
    for v_foto in select * from pg_catalog.jsonb_array_elements(coalesce(v_var -> 'fotos', '[]'::jsonb)) loop
      v_ruta := coalesce(v_foto ->> 'ruta', '');
      if v_ruta = any (v_rutas) then
        raise exception 'Una foto aparece dos veces en la galería de «%».', v_texto using errcode = 'PT422';
      end if;
      if pg_catalog.length(coalesce(v_foto ->> 'alt', '')) > 200 then
        raise exception 'La descripción de una foto admite hasta 200 caracteres.' using errcode = 'PT422';
      end if;
      if not exists (select 1 from public.fotos f where f.variante_id = v_var_id and f.ruta = v_ruta) then
        v_objeto := (pg_catalog.regexp_match(v_ruta,
          '^https?://[^/?#]+/storage/v1/object/public/fotos-catalogo/(productos/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]{13}-[0-9a-z]{10}[.]webp)$'))[1];
        if v_objeto is null or pg_catalog.split_part(v_objeto, '/', 2) <> v_id::text then
          raise exception 'Una foto de «%» no es un archivo subido para esta zapatilla.', v_texto using errcode = 'PT422';
        end if;
        if not exists (select 1 from storage.objects o where o.bucket_id = 'fotos-catalogo' and o.name = v_objeto) then
          raise exception 'Una foto de «%» no terminó de subirse. Vuelve a subirla.', v_texto using errcode = 'PT422';
        end if;
      end if;
      v_rutas := v_rutas || v_ruta;
    end loop;

    delete from public.fotos f where f.variante_id = v_var_id and not (f.ruta = any (v_rutas));
    v_n := 0;
    for v_foto in select * from pg_catalog.jsonb_array_elements(coalesce(v_var -> 'fotos', '[]'::jsonb)) loop
      insert into public.fotos as f (variante_id, ruta, orden, alt)
      values (v_var_id, v_foto ->> 'ruta', v_n, nullif(pg_catalog.btrim(coalesce(v_foto ->> 'alt', '')), ''))
      on conflict (variante_id, ruta) do update
        set orden = excluded.orden, alt = excluded.alt
        where (f.orden, f.alt) is distinct from (excluded.orden, excluded.alt);
      v_n := v_n + 1;
    end loop;

    v_resultado := v_resultado || pg_catalog.jsonb_build_object('id', v_var_id,
      'codigo_variante', (select v.codigo_variante from public.variantes v where v.id = v_var_id));
  end loop;

  return pg_catalog.jsonb_build_object('estado', 'aplicada', 'id', v_id, 'codigo_interno', v_codigo,
                                       'version', v_version, 'variantes', v_resultado,
                                       'tallas_conservadas', v_conservadas, 'codigos_editables', true,
                                       'publico_y_muestras', true, 'publico_obligatorio', true,
                                       'forma_muestra', true, 'plazo_publicacion', true, 'plazo_decimal', true,
                                       'dias_publicacion', (select p.dias_publicacion from public.productos p where p.id = v_id));
end;
$$;

comment on function public.fn_admin_guardar_producto(jsonb, integer, uuid) is
  'Panel: guarda producto (con su publico obligatorio: hombre, dama o unisex; y la duracion de su proxima publicacion, en dias con hasta dos decimales), colores (codigos, muestras y forma de mostrarse), tallas y galeria en una transaccion. No publica, no cambia la fecha limite de una publicacion en curso ni confirma disponibilidad. Exige administrador.';

grant execute on function public.fn_admin_guardar_producto(jsonb, integer, uuid) to authenticated;
revoke all on function public.fn_admin_guardar_producto(jsonb, integer, uuid) from public, anon, service_role;

-- =====================================================================
-- 4. Publicar: el plazo se calcula en segundos (días de 24 horas, también fraccionarios)
-- =====================================================================
create or replace function public.fn_admin_estado_producto(p_id uuid, p_accion text, p_version integer, p_operacion uuid)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_actual    record;
  v_version   integer;
  v_faltan    text[] := array[]::text[];
  v_antes     integer;
  v_vencida   boolean;
  v_hasta     timestamptz;
begin
  if not public.fn_es_administrador() then
    raise exception 'Solo un administrador puede publicar u ocultar productos.' using errcode = '42501';
  end if;
  if p_id is null or p_operacion is null or p_version is null
     or p_accion is null or p_accion not in ('publicar', 'ocultar', 'retirar', 'restaurar') then
    raise exception 'La acción no es válida.' using errcode = 'PT422';
  end if;
  perform pg_catalog.set_config('gamaytalla.lote', p_operacion::text, true);

  select p.id, p.version, p.ultima_operacion, p.activo, p.retirado_en, p.publico, p.dias_publicacion, p.publicado_hasta
    into v_actual
    from public.productos p
   where p.id = p_id
     for update;
  if not found then
    raise exception 'La zapatilla ya no existe.' using errcode = 'PT404';
  end if;
  -- La misma operación otra vez (p. ej. tras perder la respuesta): no se repite ni se recalcula el plazo.
  if v_actual.ultima_operacion = p_operacion then
    return pg_catalog.jsonb_build_object('estado', 'ya_aplicada', 'id', p_id, 'version', v_actual.version,
                                         'activo', v_actual.activo, 'retirado', v_actual.retirado_en is not null,
                                         'publicado_hasta', v_actual.publicado_hasta, 'dias_publicacion', v_actual.dias_publicacion,
                                         'ahora', pg_catalog.now(), 'plazo_publicacion', true, 'plazo_decimal', true);
  end if;
  if v_actual.version <> p_version then
    raise exception 'Otra edición de esta zapatilla se guardó antes que la tuya.'
      using errcode = 'PT409', detail = pg_catalog.jsonb_build_object('motivo', 'version', 'version', v_actual.version)::text;
  end if;

  if p_accion = 'publicar' then
    if v_actual.retirado_en is not null then
      raise exception 'Esta zapatilla está retirada. Restáurala antes de publicarla.' using errcode = 'PT422';
    end if;
    if v_actual.publico is null then
      v_faltan := v_faltan || 'el público en la tienda (Hombre, Dama o Unisex)'::text;
    end if;
    v_antes := pg_catalog.cardinality(v_faltan);
    if not exists (select 1 from public.variantes v where v.producto_id = p_id and v.activa) then
      v_faltan := v_faltan || 'al menos un color visible'::text;
    elsif not exists (select 1 from public.variantes v where v.producto_id = p_id and v.activa
                         and exists (select 1 from public.fotos f where f.variante_id = v.id)
                         and exists (select 1 from public.tallas t where t.variante_id = v.id and t.activa)) then
      if not exists (select 1 from public.variantes v where v.producto_id = p_id and v.activa
                        and exists (select 1 from public.fotos f where f.variante_id = v.id)) then
        v_faltan := v_faltan || 'una foto en un color visible'::text;
      end if;
      if not exists (select 1 from public.variantes v where v.producto_id = p_id and v.activa
                        and exists (select 1 from public.tallas t where t.variante_id = v.id and t.activa)) then
        v_faltan := v_faltan || 'una talla activa en un color visible'::text;
      end if;
      if pg_catalog.cardinality(v_faltan) = v_antes then
        v_faltan := v_faltan || 'un mismo color visible que tenga a la vez foto y talla activa (hoy la foto y las tallas están en colores distintos)'::text;
      end if;
    end if;
    if pg_catalog.cardinality(v_faltan) > 0 then
      raise exception 'Para publicarla falta: %.', pg_catalog.array_to_string(v_faltan, ', ')
        using errcode = 'PT422';
    end if;
  end if;

  -- Plazo: empieza ahora (hora del servidor) si estaba oculta o su publicación ya venció; una publicación vigente
  -- conserva su fecha límite. Ocultar, retirar y restaurar no la tocan (la zapatilla deja de verse por «activo»).
  v_vencida := v_actual.activo and v_actual.publicado_hasta is not null and v_actual.publicado_hasta <= pg_catalog.now();
  v_hasta := v_actual.publicado_hasta;
  if p_accion = 'publicar' and (not v_actual.activo or v_vencida) then
    -- Días de 24 horas exactos, también con decimales (2.5 → 60 h; 2.25 → 54 h): se cuentan en segundos, nunca en
    -- días de calendario (un «día» de calendario puede durar 23 o 25 horas con el horario de verano de la sesión).
    v_hasta := case when v_actual.dias_publicacion is null then null
                    else pg_catalog.now() + pg_catalog.make_interval(secs => (v_actual.dias_publicacion * 86400)::double precision) end;
  end if;

  update public.productos p
     set activo           = case p_accion when 'publicar' then true else false end,
         retirado_en      = case p_accion when 'retirar' then coalesce(p.retirado_en, pg_catalog.now())
                                          when 'restaurar' then null
                                          else p.retirado_en end,
         publicado_hasta  = v_hasta,
         version          = p.version + 1,
         ultima_operacion = p_operacion
   where p.id = p_id and p.version = p_version
  returning version into v_version;
  if not found then
    raise exception 'Otra edición de esta zapatilla se guardó antes que la tuya.' using errcode = 'PT409';
  end if;

  return pg_catalog.jsonb_build_object('estado', 'aplicada', 'id', p_id, 'version', v_version,
                                       'activo', p_accion = 'publicar', 'retirado',
                                       (p_accion = 'retirar') or (p_accion <> 'restaurar' and v_actual.retirado_en is not null),
                                       'publicado_hasta', v_hasta, 'dias_publicacion', v_actual.dias_publicacion,
                                       'ahora', pg_catalog.now(), 'plazo_publicacion', true, 'plazo_decimal', true);
end;
$$;

comment on function public.fn_admin_estado_producto(uuid, text, integer, uuid) is
  'Panel: publica, oculta, retira o restaura una zapatilla completa. Publicar una oculta o vencida inicia su plazo con la hora del servidor (dias_publicacion; null = sin vencimiento). No toca tallas, fotos ni disponibilidad. Exige administrador.';
revoke all on function public.fn_admin_estado_producto(uuid, text, integer, uuid) from public, anon, service_role;
grant execute on function public.fn_admin_estado_producto(uuid, text, integer, uuid) to authenticated;

-- =====================================================================
-- 5. Nuevo plazo: p_dias pasa de integer a numeric. Se ELIMINA la firma anterior antes de crear la nueva, para que
--    no queden dos sobrecargas con los mismos nombres de parámetros (PostgREST no podría elegir entre ellas). Un
--    panel anterior que envía un entero sigue funcionando: PostgREST lo pasa a numeric sin perder nada.
-- =====================================================================
drop function if exists public.fn_admin_plazo_producto(uuid, integer, integer, uuid);
create function public.fn_admin_plazo_producto(p_id uuid, p_dias numeric, p_version integer, p_operacion uuid)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_actual  record;
  v_version integer;
  v_hasta   timestamptz;
  v_faltan  text[] := array[]::text[];
  v_antes   integer;
begin
  if not public.fn_es_administrador() then
    raise exception 'Solo un administrador puede cambiar el plazo de una publicación.' using errcode = '42501';
  end if;
  if p_id is null or p_operacion is null or p_version is null then
    raise exception 'La acción no es válida.' using errcode = 'PT422';
  end if;
  -- p_dias llega como numeric SIN escala fija: 2.555 conserva sus tres decimales y se rechaza aquí (no se redondea).
  if p_dias is not null and (p_dias < 1 or p_dias > 365 or p_dias <> pg_catalog.trunc(p_dias, 2)) then
    raise exception 'La duración de la publicación debe ser un número de días de 1 a 365, con hasta dos decimales.' using errcode = 'PT422',
      detail = pg_catalog.jsonb_build_object('motivo', 'dias_publicacion')::text;
  end if;
  perform pg_catalog.set_config('gamaytalla.lote', p_operacion::text, true);

  select p.id, p.version, p.ultima_operacion, p.activo, p.retirado_en, p.dias_publicacion, p.publicado_hasta, p.publico
    into v_actual
    from public.productos p
   where p.id = p_id
     for update;
  if not found then
    raise exception 'La zapatilla ya no existe.' using errcode = 'PT404';
  end if;
  -- Repetir la misma operación no extiende el plazo: devuelve lo que quedó.
  if v_actual.ultima_operacion = p_operacion then
    return pg_catalog.jsonb_build_object('estado', 'ya_aplicada', 'id', p_id, 'version', v_actual.version, 'activo', v_actual.activo,
                                         'publicado_hasta', v_actual.publicado_hasta, 'dias_publicacion', v_actual.dias_publicacion,
                                         'ahora', pg_catalog.now(), 'plazo_publicacion', true, 'plazo_decimal', true);
  end if;
  if v_actual.version <> p_version then
    raise exception 'Otra edición de esta zapatilla se guardó antes que la tuya.'
      using errcode = 'PT409', detail = pg_catalog.jsonb_build_object('motivo', 'version', 'version', v_actual.version)::text;
  end if;
  if v_actual.retirado_en is not null then
    raise exception 'Esta zapatilla está retirada: restáurala y publícala.' using errcode = 'PT422';
  end if;
  if not v_actual.activo then
    raise exception 'Esta zapatilla está oculta: publícala con «Publicar» (el plazo empieza al publicarla).' using errcode = 'PT422',
      detail = pg_catalog.jsonb_build_object('motivo', 'oculta')::text;
  end if;

  -- Los mismos requisitos que «publicar» en fn_admin_estado_producto (mismos textos): un nuevo plazo vuelve a mostrar
  -- la zapatilla (o la mantiene a la vista), así que no puede saltárselos. Se comprueba; nada se activa ni se confirma.
  if v_actual.publico is null then
    v_faltan := v_faltan || 'el público en la tienda (Hombre, Dama o Unisex)'::text;
  end if;
  v_antes := pg_catalog.cardinality(v_faltan);
  if not exists (select 1 from public.variantes v where v.producto_id = p_id and v.activa) then
    v_faltan := v_faltan || 'al menos un color visible'::text;
  elsif not exists (select 1 from public.variantes v where v.producto_id = p_id and v.activa
                       and exists (select 1 from public.fotos f where f.variante_id = v.id)
                       and exists (select 1 from public.tallas t where t.variante_id = v.id and t.activa)) then
    if not exists (select 1 from public.variantes v where v.producto_id = p_id and v.activa
                      and exists (select 1 from public.fotos f where f.variante_id = v.id)) then
      v_faltan := v_faltan || 'una foto en un color visible'::text;
    end if;
    if not exists (select 1 from public.variantes v where v.producto_id = p_id and v.activa
                      and exists (select 1 from public.tallas t where t.variante_id = v.id and t.activa)) then
      v_faltan := v_faltan || 'una talla activa en un color visible'::text;
    end if;
    if pg_catalog.cardinality(v_faltan) = v_antes then
      v_faltan := v_faltan || 'un mismo color visible que tenga a la vez foto y talla activa (hoy la foto y las tallas están en colores distintos)'::text;
    end if;
  end if;
  if pg_catalog.cardinality(v_faltan) > 0 then
    raise exception 'Para publicarla falta: %.', pg_catalog.array_to_string(v_faltan, ', ')
      using errcode = 'PT422', detail = pg_catalog.jsonb_build_object('motivo', 'requisitos')::text;
  end if;

  v_hasta := case when p_dias is null then null
                  else pg_catalog.now() + pg_catalog.make_interval(secs => (p_dias * 86400)::double precision) end;
  update public.productos p
     set dias_publicacion = p_dias,
         publicado_hasta  = v_hasta,
         version          = p.version + 1,
         ultima_operacion = p_operacion
   where p.id = p_id and p.version = p_version
  returning version into v_version;
  if not found then
    raise exception 'Otra edición de esta zapatilla se guardó antes que la tuya.' using errcode = 'PT409';
  end if;

  return pg_catalog.jsonb_build_object('estado', 'aplicada', 'id', p_id, 'version', v_version, 'activo', true,
                                       'publicado_hasta', v_hasta, 'dias_publicacion', p_dias,
                                       'ahora', pg_catalog.now(), 'plazo_publicacion', true, 'plazo_decimal', true);
end;
$$;

comment on function public.fn_admin_plazo_producto(uuid, numeric, integer, uuid) is
  'Panel: inicia un nuevo plazo de publicacion desde la hora del servidor (p_dias de 24 horas, con hasta dos decimales; null = sin vencimiento) para una zapatilla publicada, vigente o vencida (volver a publicarla). Exige los mismos requisitos que publicar y administrador.';
revoke all on function public.fn_admin_plazo_producto(uuid, numeric, integer, uuid) from public, anon, service_role;
grant execute on function public.fn_admin_plazo_producto(uuid, numeric, integer, uuid) to authenticated;

-- =====================================================================
-- 6. Comprobación final: si algo no quedó como se espera, no se aplica nada
-- =====================================================================
do $$
begin
  if (select pg_catalog.format_type(a.atttypid, a.atttypmod) from pg_catalog.pg_attribute a
       where a.attrelid = 'public.productos'::regclass and a.attname = 'dias_publicacion') is distinct from 'numeric' then
    raise exception 'dias_publicacion no quedó como numeric sin escala fija.';
  end if;
  if exists (select 1 from public.productos where dias_publicacion is not null
              and (dias_publicacion not between 1 and 365 or dias_publicacion <> pg_catalog.trunc(dias_publicacion, 2))) then
    raise exception 'Hay duraciones de publicación no válidas.';
  end if;
  if pg_catalog.to_regprocedure('public.fn_admin_plazo_producto(uuid, integer, integer, uuid)') is not null
     or (select pg_catalog.count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'fn_admin_plazo_producto') <> 1 then
    raise exception 'fn_admin_plazo_producto debe tener una sola firma (uuid, numeric, integer, uuid).';
  end if;
  if pg_catalog.has_column_privilege('anon', 'public.productos', 'dias_publicacion', 'SELECT')
     or pg_catalog.has_column_privilege('anon', 'public.productos', 'dias_publicacion', 'UPDATE')
     or not pg_catalog.has_column_privilege('anon', 'public.productos', 'publicado_hasta', 'SELECT')
     or not pg_catalog.has_column_privilege('authenticated', 'public.productos', 'dias_publicacion', 'UPDATE') then
    raise exception 'Los permisos por columna no son los esperados.';
  end if;
  if pg_catalog.has_function_privilege('anon', 'public.fn_admin_plazo_producto(uuid, numeric, integer, uuid)', 'EXECUTE')
     or pg_catalog.has_function_privilege('anon', 'public.fn_admin_estado_producto(uuid, text, integer, uuid)', 'EXECUTE')
     or pg_catalog.has_function_privilege('anon', 'public.fn_admin_guardar_producto(jsonb, integer, uuid)', 'EXECUTE')
     or pg_catalog.has_function_privilege('anon', 'public.fn_plazo_capacidades()', 'EXECUTE')
     or not pg_catalog.has_function_privilege('authenticated', 'public.fn_admin_plazo_producto(uuid, numeric, integer, uuid)', 'EXECUTE')
     or not pg_catalog.has_function_privilege('authenticated', 'public.fn_plazo_capacidades()', 'EXECUTE') then
    raise exception 'Los permisos de las funciones del panel no son los esperados.';
  end if;
  if exists (select 1 from pg_catalog.pg_proc p
              where p.oid in ('public.fn_admin_guardar_producto(jsonb, integer, uuid)'::regprocedure,
                              'public.fn_admin_estado_producto(uuid, text, integer, uuid)'::regprocedure,
                              'public.fn_admin_plazo_producto(uuid, numeric, integer, uuid)'::regprocedure,
                              'public.fn_plazo_capacidades()'::regprocedure)
                and (p.prosecdef or not (p.proconfig @> array['search_path=""']))) then
    raise exception 'Las funciones del panel deben seguir siendo SECURITY INVOKER con search_path vacío.';
  end if;
end;
$$;

-- PostgREST: que vea la firma nueva sin esperar.
notify pgrst, 'reload schema';
