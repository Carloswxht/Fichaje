-- Fichaje · carpeta `fichaje` en autonomialab-db (26 dic 2026, primera versión).
-- Fichajes, correcciones, personas y opciones de cada empresa, y el panel de plataforma.
-- Misma forma que Turnos: tablas cerradas; la web solo llega por las funciones public.*_fichaje, que comprueban
-- la cuenta (Supabase Auth), su empresa y su papel. Un fichaje no se cambia ni se borra NUNCA: lo impide la base.
-- No toca nada de otros productos. En `comun` solo añade o cambia empresas de tipo «fichaje» y sus cuentas.
-- Se puede pegar entero en Supabase → SQL Editor → Run. Si se pega dos veces, no rompe nada.

begin;

create schema if not exists fichaje;
revoke all on schema fichaje from public;
do $$ begin
  execute 'revoke all on schema fichaje from anon, authenticated';
exception when undefined_object then null; end $$;

-- ================================================================ tablas
create table if not exists fichaje.ajustes_fichaje (
  negocio_id integer primary key references comun.negocios(id),
  marca      jsonb not null default '{}',      -- {"nombre","color","logo"}
  pausas     boolean not null default false,   -- opciones, apagadas por defecto
  ubicacion  boolean not null default false,   -- guarda la ubicación solo en el instante de fichar
  solo_local boolean not null default false,   -- con red, solo deja fichar desde las conexiones del local
  conexiones jsonb not null default '[]',      -- [{"red":"1.2.3.4/32","nombre":"Oficina"}]
  updated_at timestamptz not null default now()
);

create table if not exists fichaje.personas_fichaje (
  usuario_id integer primary key references comun.usuarios(id),
  negocio_id integer not null references comun.negocios(id),
  rol        text not null default 'trabajador' check (rol in ('dueno', 'encargado', 'trabajador')),
  ficha      boolean not null default true,    -- si esta persona tiene que fichar (el dueño, de entrada, no)
  horario    jsonb not null default '{}',      -- {"1":["09:00","17:00"], … "7":…} (1 = lunes). Vacío: sin horario
  lugar      text check (length(lugar) <= 80),
  activo     boolean not null default true,    -- de baja: false. Sus fichajes se quedan
  baja_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (negocio_id, usuario_id)
);

create table if not exists fichaje.fichajes_fichaje (
  id          uuid primary key,                -- lo pone el móvil: el mismo fichaje enviado dos veces se guarda una
  negocio_id  integer not null,
  usuario_id  integer not null,
  tipo        text not null check (tipo in ('entrada', 'salida', 'pausa', 'vuelta')),
  hora        timestamptz not null,            -- la que cuenta: con red, la de la base; sin red, la del móvil
  hora_movil  timestamptz not null,
  hora_base   timestamptz not null default clock_timestamp(),
  sin_red     boolean not null,
  desfase_seg integer,                         -- cuánto se desvía el reloj del móvil (positivo: atrasado)
  avisos      text[] not null default '{}',    -- reloj | local_sin_comprobar | tras_baja
  ubicacion   text not null default 'no_pedida' check (ubicacion in ('no_pedida', 'ok', 'denegada', 'sin_senal')),
  lat         double precision check (lat between -90 and 90),
  lng         double precision check (lng between -180 and 180),
  precision_m integer,
  version     text,
  foreign key (negocio_id, usuario_id) references fichaje.personas_fichaje (negocio_id, usuario_id),
  unique (negocio_id, usuario_id, id)
);

create table if not exists fichaje.correcciones_fichaje (
  id            uuid primary key,
  negocio_id    integer not null,
  usuario_id    integer not null,              -- de quién es el fichaje
  clase         text not null check (clase in ('hora', 'anadir', 'anular')),
  fichaje_id    uuid,                          -- el que se corrige; el original no se toca
  correccion_id uuid,                          -- o un fichaje olvidado que se añadió con otra corrección
  tipo          text check (tipo in ('entrada', 'salida', 'pausa', 'vuelta')),   -- solo al añadir
  hora_nueva    timestamptz,
  motivo        text not null check (length(btrim(motivo)) between 1 and 80),
  comentario    text check (length(comentario) <= 300),
  pedida_por    integer not null references comun.usuarios(id),
  pedida_at     timestamptz not null default clock_timestamp(),
  estado        text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  resuelta_por  integer references comun.usuarios(id),
  resuelta_at   timestamptz,
  respuesta     text check (length(respuesta) <= 300),
  foreign key (negocio_id, usuario_id) references fichaje.personas_fichaje (negocio_id, usuario_id),
  unique (negocio_id, usuario_id, id),
  foreign key (negocio_id, usuario_id, fichaje_id) references fichaje.fichajes_fichaje (negocio_id, usuario_id, id),
  foreign key (negocio_id, usuario_id, correccion_id) references fichaje.correcciones_fichaje (negocio_id, usuario_id, id),
  check ((clase = 'anadir') = (tipo is not null)),
  check ((clase = 'anular') = (hora_nueva is null)),
  check (case when clase = 'anadir' then num_nonnulls(fichaje_id, correccion_id) = 0 else num_nonnulls(fichaje_id, correccion_id) = 1 end),
  check ((estado = 'pendiente') = (resuelta_por is null)), check ((resuelta_por is null) = (resuelta_at is null))
);

-- Quién cambió qué: altas, bajas, papeles, horarios, opciones.
create table if not exists fichaje.historial_fichaje (
  id         bigint generated always as identity primary key,
  negocio_id integer not null references comun.negocios(id),
  cuando     timestamptz not null default clock_timestamp(),
  quien      integer references comun.usuarios(id),
  que        text not null,
  usuario_id integer references comun.usuarios(id),
  detalle    jsonb not null default '{}'
);

-- Fallos de la app, sin datos personales (bases v22, punto 5).
create table if not exists fichaje.errores_fichaje (
  id         bigint generated always as identity primary key,
  negocio_id integer not null references comun.negocios(id),
  version    text not null, pantalla text not null, mensaje text not null,
  created_at timestamptz not null default now()
);

create index if not exists fichajes_fichaje_persona on fichaje.fichajes_fichaje (usuario_id, hora);
create index if not exists fichajes_fichaje_negocio on fichaje.fichajes_fichaje (negocio_id, hora);
create index if not exists correcciones_fichaje_persona on fichaje.correcciones_fichaje (usuario_id, hora_nueva);
create index if not exists correcciones_fichaje_negocio on fichaje.correcciones_fichaje (negocio_id, hora_nueva);
create index if not exists correcciones_fichaje_de_fichaje on fichaje.correcciones_fichaje (fichaje_id);
create index if not exists correcciones_fichaje_de_correccion on fichaje.correcciones_fichaje (correccion_id);
-- Un fichaje, una sola corrección esperando.
create unique index if not exists correcciones_fichaje_una on fichaje.correcciones_fichaje (coalesce(fichaje_id, correccion_id)) where estado = 'pendiente' and clase <> 'anadir';
create index if not exists historial_fichaje_negocio on fichaje.historial_fichaje (negocio_id, id desc);
create index if not exists errores_fichaje_negocio on fichaje.errores_fichaje (negocio_id, created_at);

do $$ declare t text;
begin
  foreach t in array array['ajustes', 'personas', 'fichajes', 'correcciones', 'historial', 'errores'] loop
    execute format('alter table fichaje.%I enable row level security', t || '_fichaje');
  end loop;
end $$;
revoke all on all tables in schema fichaje from public;
do $$ begin
  execute 'revoke all on all tables in schema fichaje from anon, authenticated';
exception when undefined_object then null; end $$;

do $$ begin
  create type fichaje.yo_fichaje as (negocio_id integer, usuario_id integer, rol text, ficha boolean, activo boolean, baja_at timestamptz);
exception when duplicate_object then null; end $$;

-- ================================================================ nada se cambia ni se borra
create or replace function privado.no_tocar_fichaje() returns trigger
language plpgsql set search_path = '' as $$ begin raise exception 'NO_SE_PUEDE_CAMBIAR'; end $$;

-- Una corrección solo cambia una vez: de «pendiente» a aprobada o rechazada. Lo pedido no se toca.
create or replace function privado.solo_resolver_fichaje() returns trigger
language plpgsql set search_path = '' as $$
declare k text[] := array['estado', 'resuelta_por', 'resuelta_at', 'respuesta'];
begin
  if old.estado <> 'pendiente' or new.estado = 'pendiente' or (to_jsonb(new) - k) is distinct from (to_jsonb(old) - k) then
    raise exception 'NO_SE_PUEDE_CAMBIAR';
  end if;
  return new;
end $$;

create or replace trigger fichajes_fichaje_fijos before update or delete on fichaje.fichajes_fichaje for each row execute function privado.no_tocar_fichaje();
create or replace trigger fichajes_fichaje_enteros before truncate on fichaje.fichajes_fichaje for each statement execute function privado.no_tocar_fichaje();
create or replace trigger correcciones_fichaje_resolver before update on fichaje.correcciones_fichaje for each row execute function privado.solo_resolver_fichaje();
create or replace trigger correcciones_fichaje_fijas before delete on fichaje.correcciones_fichaje for each row execute function privado.no_tocar_fichaje();
create or replace trigger correcciones_fichaje_enteras before truncate on fichaje.correcciones_fichaje for each statement execute function privado.no_tocar_fichaje();
create or replace trigger historial_fichaje_fijo before update or delete on fichaje.historial_fichaje for each row execute function privado.no_tocar_fichaje();
create or replace trigger historial_fichaje_entero before truncate on fichaje.historial_fichaje for each statement execute function privado.no_tocar_fichaje();

-- ================================================================ ayudas (privado)
create or replace function privado.texto_fichaje(p text, p_max integer) returns text
language sql immutable set search_path = '' as
$$ select nullif(left(btrim(regexp_replace(coalesce(p, ''), '[[:cntrl:]]+', ' ', 'g')), p_max), '') $$;

-- Quién soy en Fichaje (o error). Quien está de baja también: puede ver lo suyo, y nada más.
create or replace function privado.yo_fichaje() returns fichaje.yo_fichaje
language plpgsql stable security definer set search_path = '' as $$
declare y fichaje.yo_fichaje;
begin
  if auth.uid() is null then raise exception 'SESION_CADUCADA'; end if;
  select p.negocio_id, p.usuario_id, p.rol, p.ficha, p.activo and u.active, p.baja_at into y
    from comun.usuarios u join fichaje.personas_fichaje p on p.usuario_id = u.id
    join comun.negocios n on n.id = p.negocio_id and n.id = u.negocio_id
   where u.auth_id = auth.uid() and n.activo and n.tipo = 'fichaje';
  if not found then raise exception 'SESION_CADUCADA'; end if;
  return y;
end $$;

create or replace function privado.exigir_fichaje(p_roles text[]) returns fichaje.yo_fichaje
language plpgsql stable security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.yo_fichaje();
begin
  if not y.activo then raise exception 'CUENTA_DESACTIVADA'; end if;
  if not (y.rol = any (p_roles)) then raise exception 'SIN_PERMISO'; end if;
  return y;
end $$;

create or replace function privado.exigir_plataforma_fichaje() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.es_plataforma() then raise exception 'SIN_PERMISO'; end if;
end $$;

create or replace function privado.marca_fichaje(p_negocio integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nombre', coalesce(nullif(btrim(a.marca->>'nombre'), ''), n.nombre),
    'color',  coalesce(a.marca->>'color', '#0f3d5e'),
    'logo',   a.marca->>'logo')
    from comun.negocios n left join fichaje.ajustes_fichaje a on a.negocio_id = n.id
   where n.id = p_negocio
$$;

-- El color si se lee con texto blanco encima (contraste >= 4,5); si no, el de Fichaje.
create or replace function privado.color_legible_fichaje(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare v double precision[] := '{}'; c double precision; i integer; l double precision;
begin
  if p is null or p !~ '^#[0-9A-Fa-f]{6}$' then return '#0f3d5e'; end if;
  for i in 0..2 loop
    c := (('x' || substr(p, 2 + i * 2, 2))::bit(8)::integer) / 255.0;
    v := v || case when c <= 0.03928 then c / 12.92 else power((c + 0.055) / 1.055, 2.4) end;
  end loop;
  l := 0.2126 * v[1] + 0.7152 * v[2] + 0.0722 * v[3];
  return case when 1.05 / (l + 0.05) >= 4.5 then lower(p) else '#0f3d5e' end;
end $$;

-- El logo solo puede ser un archivo de la carpeta de esa empresa en «logos-fichaje» (bases v24).
create or replace function privado.poner_marca_fichaje(p_negocio integer, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_nombre text := privado.texto_fichaje(p->>'nombre', 40);
        v_color  text := lower(btrim(coalesce(p->>'color', '')));
        v_logo   text := nullif(btrim(coalesce(p->>'logo', '')), '');
begin
  if v_color !~ '^#[0-9a-f]{6}$' then raise exception 'DATOS_NO_VALIDOS'; end if;
  -- Solo un archivo de la carpeta de esa empresa en el almacén «logos-fichaje» (bases v24): nada de fuera ni «data:».
  if v_logo is not null and (length(v_logo) > 500 or v_logo !~ ('^https://dorunbacwnkwdatfscri[.]supabase[.]co/storage/v1/object/public/logos-fichaje/'
      || p_negocio || '/[0-9a-f]{24}[.](png|jpg|webp)$')) then raise exception 'LOGO_NO_VALIDO'; end if;
  insert into fichaje.ajustes_fichaje (negocio_id) values (p_negocio) on conflict (negocio_id) do nothing;
  update fichaje.ajustes_fichaje
     set marca = jsonb_strip_nulls(jsonb_build_object('nombre', v_nombre, 'color', v_color, 'logo', v_logo)), updated_at = now()
   where negocio_id = p_negocio;
  return privado.marca_fichaje(p_negocio);
end $$;

-- Cuenta con contraseña al azar: la persona entra con Google, o pone la suya desde el correo.
create or replace function privado.crear_cuenta_fichaje(p_negocio integer, p_email text, p_nombre text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_email text := privado.limpiar_correo(p_email); v_nombre text := privado.texto_fichaje(p_nombre, 60); v_id integer;
begin
  if v_nombre is null then raise exception 'FALTAN_DATOS'; end if;   -- nunca se inventa el nombre con el correo (fallo F13)
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or length(v_email) > 254 then raise exception 'EMAIL_NO_VALIDO'; end if;
  if exists (select 1 from comun.usuarios where lower(email) = v_email) then raise exception 'EMAIL_EN_USO'; end if;
  begin
    insert into comun.usuarios (negocio_id, email, name, password_hash, must_change_password)
    values (p_negocio, v_email, v_nombre, privado.crypt(encode(privado.gen_random_bytes(24), 'hex'), privado.gen_salt('bf', 10)), false)
    returning id into v_id;
  exception when raise_exception then
    if sqlerrm = 'CORREO_EN_USO' then raise exception 'EMAIL_EN_USO'; end if;
    raise;
  end;
  return v_id;
end $$;

create or replace function privado.alta_empresa_fichaje(p_nombre text, p_slug text, p_email text, p_dueno text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := privado.texto_fichaje(p_nombre, 60);
  v_slug   text := lower(btrim(coalesce(p_slug, '')));
  v_id integer;
begin
  if v_nombre is null then raise exception 'FALTAN_DATOS'; end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,39}$' or v_slug in ('autonomialab', 'plataforma', 'panel', 'admin', 'www', 'api', 'fichaje') then
    raise exception 'SLUG_NO_VALIDO';
  end if;
  if exists (select 1 from comun.negocios where slug = v_slug) then raise exception 'SLUG_EN_USO'; end if;
  insert into comun.negocios (slug, nombre, tipo, correo_legal) values (v_slug, v_nombre, 'fichaje', privado.limpiar_correo(p_email)) returning id into v_id;
  insert into comun.productos_contratados (negocio_id, producto) values (v_id, 'fichaje');
  insert into fichaje.ajustes_fichaje (negocio_id) values (v_id);
  insert into fichaje.personas_fichaje (usuario_id, negocio_id, rol, ficha)
  values (privado.crear_cuenta_fichaje(v_id, p_email, p_dueno), v_id, 'dueno', false);
  return v_id;
end $$;

-- {"1":["09:00","17:00"]} o turno partido {"1":["09:00","14:00","17:00","20:00"]}: días del 1 al 7 y horas buenas.
-- Si la salida es antes que la entrada, acaba al día siguiente (solo el último tramo).
create or replace function privado.horario_fichaje(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb;
begin
  if p is null or jsonb_typeof(p) = 'null' then return '{}'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'HORARIO_NO_VALIDO'; end if;
  for k, v in select * from jsonb_each(p) loop
    if k !~ '^[1-7]$' or jsonb_typeof(v) <> 'array' then raise exception 'HORARIO_NO_VALIDO'; end if;
    if jsonb_array_length(v) not in (2, 4) or exists (select 1 from jsonb_array_elements_text(v) x where coalesce(x, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
       or (jsonb_array_length(v) = 2 and v->>0 = v->>1)
       or (jsonb_array_length(v) = 4 and not (v->>0 < v->>1 and v->>1 < v->>2 and v->>2 <> v->>3 and (v->>3 > v->>2 or v->>3 < v->>0))) then
      raise exception 'HORARIO_NO_VALIDO';
    end if;
  end loop;
  return p;
end $$;

-- La conexión desde la que llega la petición: la dirección que apunta Cloudflare (el móvil no la puede falsear).
-- En IPv6 cada móvil cambia de dirección dentro de la misma casa: se compara la red (/64).
create or replace function privado.conexion_fichaje() returns text
language plpgsql stable set search_path = '' as $$
declare h jsonb; v inet;
begin
  h := nullif(current_setting('request.headers', true), '')::jsonb;
  v := btrim(coalesce(h->>'cf-connecting-ip', h->>'x-real-ip'))::inet;
  return case when v is null then null when family(v) = 6 then network(set_masklen(v, 64))::text else host(v) || '/32' end;
exception when others then return null;
end $$;

create or replace function privado.apuntar_fichaje(p_negocio integer, p_que text, p_usuario integer, p_detalle jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into fichaje.historial_fichaje (negocio_id, quien, que, usuario_id, detalle)
  values (p_negocio, (select u.id from comun.usuarios u where u.auth_id = auth.uid()), p_que, p_usuario, coalesce(p_detalle, '{}'))
$$;

create or replace function privado.fichaje_json_fichaje(f fichaje.fichajes_fichaje) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', f.id, 'u', f.usuario_id, 'tipo', f.tipo, 'hora', f.hora, 'hora_movil', f.hora_movil, 'hora_base', f.hora_base,
    'sin_red', f.sin_red, 'desfase', f.desfase_seg, 'avisos', f.avisos, 'ubicacion', f.ubicacion, 'lat', f.lat, 'lng', f.lng, 'precision', f.precision_m))
$$;

create or replace function privado.correccion_json_fichaje(c fichaje.correcciones_fichaje) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', c.id, 'u', c.usuario_id, 'clase', c.clase, 'de', coalesce(c.fichaje_id, c.correccion_id), 'tipo', c.tipo, 'hora', c.hora_nueva,
    'motivo', c.motivo, 'comentario', c.comentario, 'pedida_id', c.pedida_por, 'pedida_por', (select name from comun.usuarios where id = c.pedida_por), 'pedida_at', c.pedida_at,
    'estado', c.estado, 'resuelta_por', (select name from comun.usuarios where id = c.resuelta_por), 'resuelta_at', c.resuelta_at, 'respuesta', c.respuesta))
$$;

-- Fichajes y correcciones entre dos días (con un día de margen a cada lado: turnos de noche). Una corrección que toca
-- un fichaje del periodo viene siempre, y al revés, para que nunca se vea una cosa sin la otra.
create or replace function privado.registro_fichaje(p_negocio integer, p_usuario integer, p_desde date, p_hasta date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with lim as (select ((p_desde - 1)::timestamp at time zone n.zona_horaria) as a, ((p_hasta + 2)::timestamp at time zone n.zona_horaria) as b from comun.negocios n where n.id = p_negocio),
  c0 as (select c.* from fichaje.correcciones_fichaje c, lim where c.negocio_id = p_negocio and (p_usuario is null or c.usuario_id = p_usuario) and c.hora_nueva >= lim.a and c.hora_nueva < lim.b),
  f as (select f.* from fichaje.fichajes_fichaje f, lim where f.negocio_id = p_negocio and (p_usuario is null or f.usuario_id = p_usuario)
          and ((f.hora >= lim.a and f.hora < lim.b) or f.id in (select fichaje_id from c0))),
  c1 as (select * from c0 union select c.* from fichaje.correcciones_fichaje c where c.negocio_id = p_negocio and c.fichaje_id in (select id from f)
         union select c.* from fichaje.correcciones_fichaje c where c.negocio_id = p_negocio and c.id in (select correccion_id from c0)),
  c2 as (select * from c1 union select c.* from fichaje.correcciones_fichaje c where c.negocio_id = p_negocio and c.correccion_id in (select id from c1 where clase = 'anadir'))
  select jsonb_build_object(
    'fichajes', coalesce((select jsonb_agg(privado.fichaje_json_fichaje(f::fichaje.fichajes_fichaje) order by f.hora, f.id) from f), '[]'::jsonb),
    'correcciones', coalesce((select jsonb_agg(privado.correccion_json_fichaje(c2::fichaje.correcciones_fichaje) order by c2.pedida_at, c2.id) from c2), '[]'::jsonb))
$$;

create or replace function privado.persona_json_fichaje(p fichaje.personas_fichaje) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.usuario_id, 'nombre', u.name, 'email', u.email, 'rol', p.rol, 'ficha', p.ficha, 'horario', p.horario, 'lugar', p.lugar,
    'activo', p.activo, 'baja_at', p.baja_at, 'alta', p.created_at) from comun.usuarios u where u.id = p.usuario_id
$$;

-- ================================================================ la app
create or replace function public.yo_fichaje() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if auth.uid() is null then return null; end if;
  select jsonb_build_object('id', u.id, 'nombre', u.name, 'email', u.email, 'rol', p.rol, 'ficha', p.ficha, 'activo', p.activo and u.active, 'horario', p.horario, 'lugar', p.lugar,
           'empresa', jsonb_build_object('nombre', n.nombre, 'slug', n.slug, 'zona', n.zona_horaria, 'titular', n.titular, 'nif', n.nif), 'marca', privado.marca_fichaje(n.id),
           'opciones', jsonb_build_object('pausas', a.pausas, 'ubicacion', a.ubicacion, 'solo_local', a.solo_local)) into v
    from comun.usuarios u join fichaje.personas_fichaje p on p.usuario_id = u.id
    join comun.negocios n on n.id = p.negocio_id and n.id = u.negocio_id
    join fichaje.ajustes_fichaje a on a.negocio_id = n.id
   where u.auth_id = auth.uid() and n.activo and n.tipo = 'fichaje';
  if v is not null then return v; end if;
  if exists (select 1 from comun.usuarios u where u.auth_id = auth.uid()) then return jsonb_build_object('otra_cuenta', true); end if;
  return null;
end $$;

-- Guarda un fichaje. Nunca se pierde uno: lo raro (reloj cambiado, sin red en el local…) se guarda y se marca.
-- p: {id, tipo, hora_movil, enviado (reloj del móvil al mandarlo), sin_red, ubicacion {estado, lat, lng, precision}, version}
create or replace function public.fichar_fichaje(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.yo_fichaje(); a fichaje.ajustes_fichaje; f fichaje.fichajes_fichaje; v_ub jsonb := p->'ubicacion'; v_red text;
begin
  begin
    f.id := (p->>'id')::uuid; f.hora_movil := (p->>'hora_movil')::timestamptz; f.tipo := p->>'tipo';
    f.sin_red := coalesce((p->>'sin_red')::boolean, false);
    f.desfase_seg := greatest(-2000000000, least(2000000000, round(extract(epoch from clock_timestamp() - (p->>'enviado')::timestamptz))))::integer;
  exception when others then raise exception 'DATOS_NO_VALIDOS'; end;
  if f.id is null or f.hora_movil is null or not isfinite(f.hora_movil) or f.desfase_seg is null or f.tipo is null
     or f.tipo not in ('entrada', 'salida', 'pausa', 'vuelta') then raise exception 'DATOS_NO_VALIDOS'; end if;
  perform pg_advisory_xact_lock(hashtextextended('fichaje:' || y.usuario_id, 0));

  -- Ya estaba (el móvil lo manda otra vez porque no le llegó la respuesta): se devuelve el guardado, sin repetirlo.
  if exists (select 1 from fichaje.fichajes_fichaje x where x.id = f.id) then
    select * into f from fichaje.fichajes_fichaje x where x.id = f.id and x.usuario_id = y.usuario_id;
    if not found then raise exception 'DATOS_NO_VALIDOS'; end if;
    return privado.fichaje_json_fichaje(f);
  end if;

  f.avisos := '{}';
  if not y.activo then
    -- De baja: solo entra lo que hizo sin red antes de la baja.
    if not f.sin_red or y.baja_at is null or f.hora_movil > y.baja_at then raise exception 'CUENTA_DESACTIVADA'; end if;
    f.avisos := f.avisos || 'tras_baja'::text;
  elsif not y.ficha and not f.sin_red then raise exception 'NO_FICHA'; end if;

  select * into a from fichaje.ajustes_fichaje where negocio_id = y.negocio_id;
  if a.solo_local and jsonb_array_length(a.conexiones) > 0 then
    v_red := privado.conexion_fichaje();
    if f.sin_red or v_red is null then f.avisos := f.avisos || 'local_sin_comprobar'::text;
    elsif not exists (select 1 from jsonb_array_elements(a.conexiones) c where c->>'red' = v_red) then raise exception 'FUERA_DEL_LOCAL'; end if;
  end if;
  if abs(f.desfase_seg) > 120 then f.avisos := f.avisos || 'reloj'::text; end if;

  f.negocio_id := y.negocio_id; f.usuario_id := y.usuario_id; f.hora_base := clock_timestamp();
  f.hora := case when f.sin_red then f.hora_movil else f.hora_base end;
  f.version := privado.texto_fichaje(p->>'version', 20); f.ubicacion := 'no_pedida';
  if a.ubicacion then
    f.ubicacion := case when v_ub->>'estado' in ('ok', 'denegada') then v_ub->>'estado' else 'sin_senal' end;
    if f.ubicacion = 'ok' then
      begin
        f.lat := (v_ub->>'lat')::double precision; f.lng := (v_ub->>'lng')::double precision; f.precision_m := least(1000000, round((v_ub->>'precision')::numeric))::integer;
      exception when others then f.lat := null; end;
      if f.lat is null or f.lng is null or abs(f.lat) > 90 or abs(f.lng) > 180 then f.ubicacion := 'sin_senal'; f.lat := null; f.lng := null; f.precision_m := null; end if;
    end if;
  end if;
  insert into fichaje.fichajes_fichaje select f.*;
  return privado.fichaje_json_fichaje(f);
end $$;

create or replace function public.mis_fichajes_fichaje(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.yo_fichaje();
begin
  if p_desde is null or p_hasta is null or p_hasta < p_desde or p_hasta - p_desde > 370 then raise exception 'FECHA_NO_VALIDA'; end if;
  return privado.registro_fichaje(y.negocio_id, y.usuario_id, p_desde, p_hasta) || jsonb_build_object('desde', p_desde, 'hasta', p_hasta, 'ahora', now());
end $$;

-- Pide una corrección. p: {id, usuario_id (solo encargado o dueño), clase, de, tipo, hora, motivo, comentario}
create or replace function public.pedir_correccion_fichaje(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.exigir_fichaje(array['dueno', 'encargado', 'trabajador']); c fichaje.correcciones_fichaje; v_de uuid;
begin
  begin
    c.id := (p->>'id')::uuid; c.usuario_id := coalesce((p->>'usuario_id')::integer, y.usuario_id); c.clase := p->>'clase'; v_de := (p->>'de')::uuid;
    c.hora_nueva := case when p->>'clase' <> 'anular' then (p->>'hora')::timestamptz end; c.tipo := case when p->>'clase' = 'anadir' then p->>'tipo' end;
  exception when others then raise exception 'DATOS_NO_VALIDOS'; end;
  c.motivo := privado.texto_fichaje(p->>'motivo', 80); c.comentario := privado.texto_fichaje(p->>'comentario', 300);
  if c.id is null or c.clase is null or c.clase not in ('hora', 'anadir', 'anular') then raise exception 'DATOS_NO_VALIDOS'; end if;
  if c.motivo is null or (c.clase <> 'anular' and c.hora_nueva is null) or (c.clase <> 'anadir' and v_de is null) then raise exception 'FALTAN_DATOS'; end if;
  if c.clase = 'anadir' and coalesce(c.tipo, '') not in ('entrada', 'salida', 'pausa', 'vuelta') then raise exception 'DATOS_NO_VALIDOS'; end if;
  if c.usuario_id <> y.usuario_id then
    if y.rol = 'trabajador' then raise exception 'SIN_PERMISO'; end if;
    if not exists (select 1 from fichaje.personas_fichaje x where x.usuario_id = c.usuario_id and x.negocio_id = y.negocio_id) then raise exception 'NO_EXISTE'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fichaje:' || c.usuario_id, 0));
  if exists (select 1 from fichaje.correcciones_fichaje x where x.id = c.id) then
    select * into c from fichaje.correcciones_fichaje x where x.id = c.id and x.pedida_por = y.usuario_id;
    if not found then raise exception 'DATOS_NO_VALIDOS'; end if;
    return privado.correccion_json_fichaje(c);
  end if;
  if c.hora_nueva > now() + interval '2 minutes' then raise exception 'HORA_FUTURA'; end if;
  if c.hora_nueva < now() - interval '4 years' then raise exception 'FECHA_NO_VALIDA'; end if;
  if c.clase <> 'anadir' then
    select id into c.fichaje_id from fichaje.fichajes_fichaje x where x.id = v_de and x.usuario_id = c.usuario_id and x.negocio_id = y.negocio_id;
    if c.fichaje_id is null then
      select id into c.correccion_id from fichaje.correcciones_fichaje x where x.id = v_de and x.usuario_id = c.usuario_id and x.negocio_id = y.negocio_id and x.clase = 'anadir' and x.estado = 'aprobada';
    end if;
    if num_nonnulls(c.fichaje_id, c.correccion_id) = 0 then raise exception 'NO_EXISTE'; end if;
    if exists (select 1 from fichaje.correcciones_fichaje x where x.estado = 'pendiente' and x.clase <> 'anadir' and coalesce(x.fichaje_id, x.correccion_id) = v_de) then raise exception 'YA_HAY_PENDIENTE'; end if;
  end if;
  if (select count(*) from fichaje.correcciones_fichaje x where x.usuario_id = c.usuario_id and x.estado = 'pendiente') >= 60 then raise exception 'DEMASIADOS'; end if;
  c.negocio_id := y.negocio_id; c.pedida_por := y.usuario_id; c.pedida_at := clock_timestamp(); c.estado := 'pendiente';
  insert into fichaje.correcciones_fichaje select c.*;
  return privado.correccion_json_fichaje(c);
end $$;

-- Un fallo de la app (bases v22, punto 5): versión, pantalla y mensaje. Se tapan correos y números largos, y como mucho 50 por empresa y hora.
create or replace function public.apuntar_error_fichaje(p_version text, p_pantalla text, p_mensaje text) returns void
language plpgsql security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.yo_fichaje();
        v_mensaje text := privado.texto_fichaje(regexp_replace(regexp_replace(coalesce(p_mensaje, ''), '\S+@\S+', '[correo]', 'g'), '\d[\d ]{5,}\d', '[número]', 'g'), 300);
begin
  if v_mensaje is null then return; end if;
  if (select count(*) from fichaje.errores_fichaje e where e.negocio_id = y.negocio_id and e.created_at > now() - interval '1 hour') >= 50 then return; end if;
  insert into fichaje.errores_fichaje (negocio_id, version, pantalla, mensaje)
  values (y.negocio_id, coalesce(privado.texto_fichaje(p_version, 20), '—'), coalesce(privado.texto_fichaje(p_pantalla, 40), '—'), v_mensaje);
end $$;

-- ================================================================ el panel (encargado y dueño)
create or replace function public.panel_fichaje() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.exigir_fichaje(array['dueno', 'encargado']); v_hoy date;
begin
  select (now() at time zone zona_horaria)::date into v_hoy from comun.negocios where id = y.negocio_id;
  return privado.registro_fichaje(y.negocio_id, null, v_hoy - 1, v_hoy) || jsonb_build_object('ahora', now(),
    'personas', coalesce((select jsonb_agg(privado.persona_json_fichaje(p) order by p.activo desc, (privado.persona_json_fichaje(p)->>'nombre')) from fichaje.personas_fichaje p where p.negocio_id = y.negocio_id), '[]'::jsonb),
    -- Lo que espera respuesta, de cualquier fecha, con el fichaje al que se refiere.
    'pendientes', coalesce((select jsonb_agg(privado.correccion_json_fichaje(c) || jsonb_strip_nulls(jsonb_build_object(
        'antes', coalesce((select jsonb_build_object('tipo', f.tipo, 'hora', f.hora) from fichaje.fichajes_fichaje f where f.id = c.fichaje_id),
                          (select jsonb_build_object('tipo', o.tipo, 'hora', o.hora_nueva) from fichaje.correcciones_fichaje o where o.id = c.correccion_id)),
        'puedo', y.rol = 'dueno' or (c.usuario_id <> y.usuario_id and c.pedida_por <> y.usuario_id))) order by c.pedida_at)
      from fichaje.correcciones_fichaje c where c.negocio_id = y.negocio_id and c.estado = 'pendiente'), '[]'::jsonb),
    'conexiones', (select a.conexiones from fichaje.ajustes_fichaje a where a.negocio_id = y.negocio_id));
end $$;

-- Aprueba o rechaza. Nadie resuelve lo suyo (sus fichajes o lo que pidió), salvo el dueño; queda apuntado.
create or replace function public.resolver_correccion_fichaje(p_id uuid, p_aprobar boolean, p_respuesta text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.exigir_fichaje(array['dueno', 'encargado']); c fichaje.correcciones_fichaje; v text := case when p_aprobar then 'aprobada' else 'rechazada' end;
begin
  if p_aprobar is null then raise exception 'FALTAN_DATOS'; end if;
  select * into c from fichaje.correcciones_fichaje where id = p_id and negocio_id = y.negocio_id for update;
  if not found then raise exception 'NO_EXISTE'; end if;
  if c.estado <> 'pendiente' then
    if c.estado = v and c.resuelta_por = y.usuario_id then return privado.correccion_json_fichaje(c); end if;
    raise exception 'CAMBIADO_POR_OTRO';
  end if;
  if y.rol <> 'dueno' and y.usuario_id in (c.usuario_id, c.pedida_por) then raise exception 'ES_SUYA'; end if;
  update fichaje.correcciones_fichaje set estado = v, resuelta_por = y.usuario_id, resuelta_at = clock_timestamp(), respuesta = privado.texto_fichaje(p_respuesta, 300)
   where id = p_id returning * into c;
  return privado.correccion_json_fichaje(c);
end $$;

-- Datos del informe, mes a mes (la app junta los meses). Con quien esté de baja también.
create or replace function public.informe_fichaje(p_desde date, p_hasta date, p_usuario integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.exigir_fichaje(array['dueno', 'encargado']);
begin
  if p_desde is null or p_hasta is null or p_hasta < p_desde or p_hasta - p_desde > 40 then raise exception 'FECHA_NO_VALIDA'; end if;
  if p_usuario is not null and not exists (select 1 from fichaje.personas_fichaje where usuario_id = p_usuario and negocio_id = y.negocio_id) then raise exception 'NO_EXISTE'; end if;
  return privado.registro_fichaje(y.negocio_id, p_usuario, p_desde, p_hasta);
end $$;

-- Alta y cambios de una persona. El encargado, solo trabajadores; el dueño, todos menos los dueños (sí puede decir si él ficha).
create or replace function public.guardar_persona_fichaje(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.exigir_fichaje(array['dueno', 'encargado']); x fichaje.personas_fichaje; antes fichaje.personas_fichaje;
        v_id integer; v_nombre text := privado.texto_fichaje(p->>'nombre', 60); v_rol text := coalesce(p->>'rol', 'trabajador');
begin
  begin v_id := (p->>'id')::integer; perform (p->>'activo')::boolean, (p->>'ficha')::boolean; exception when others then raise exception 'DATOS_NO_VALIDOS'; end;
  if v_id is null then
    if v_nombre is null then raise exception 'FALTAN_DATOS'; end if;
    if v_rol not in ('encargado', 'trabajador') then raise exception 'DATOS_NO_VALIDOS'; end if;
    if v_rol <> 'trabajador' and y.rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
    if (select count(*) from fichaje.personas_fichaje where negocio_id = y.negocio_id and created_at > now() - interval '1 hour') >= 60 then raise exception 'DEMASIADOS_INTENTOS'; end if;
    v_id := privado.crear_cuenta_fichaje(y.negocio_id, p->>'email', v_nombre);
    insert into fichaje.personas_fichaje (usuario_id, negocio_id, rol, ficha, horario, lugar)
    values (v_id, y.negocio_id, v_rol, coalesce((p->>'ficha')::boolean, true), privado.horario_fichaje(p->'horario'), privado.texto_fichaje(p->>'lugar', 80)) returning * into x;
    perform privado.apuntar_fichaje(y.negocio_id, 'alta', v_id, jsonb_build_object('rol', v_rol));
    return privado.persona_json_fichaje(x);
  end if;

  select * into x from fichaje.personas_fichaje where usuario_id = v_id and negocio_id = y.negocio_id for update;
  if not found then raise exception 'NO_EXISTE'; end if;
  if y.rol = 'encargado' and x.rol <> 'trabajador' then raise exception 'SIN_PERMISO'; end if;
  if x.rol = 'dueno' and x.usuario_id <> y.usuario_id then raise exception 'SIN_PERMISO'; end if;
  antes := x;
  if p ? 'rol' and v_rol <> x.rol then
    if y.rol <> 'dueno' or x.rol = 'dueno' then raise exception 'SIN_PERMISO'; end if;
    if v_rol not in ('encargado', 'trabajador') then raise exception 'DATOS_NO_VALIDOS'; end if;
    x.rol := v_rol;
  end if;
  if p ? 'activo' and (p->>'activo')::boolean is distinct from x.activo then
    if x.rol = 'dueno' or p->>'activo' is null then raise exception 'SIN_PERMISO'; end if;
    x.activo := (p->>'activo')::boolean; x.baja_at := case when x.activo then null else now() end;
  end if;
  if p ? 'ficha' then x.ficha := coalesce((p->>'ficha')::boolean, x.ficha); end if;
  if p ? 'horario' then x.horario := privado.horario_fichaje(p->'horario'); end if;
  if p ? 'lugar' then x.lugar := privado.texto_fichaje(p->>'lugar', 80); end if;
  update fichaje.personas_fichaje set rol = x.rol, activo = x.activo, baja_at = x.baja_at, ficha = x.ficha, horario = x.horario, lugar = x.lugar where usuario_id = v_id;
  if p ? 'nombre' then
    if v_nombre is null then raise exception 'FALTAN_DATOS'; end if;
    update comun.usuarios set name = v_nombre where id = v_id and negocio_id = y.negocio_id and name is distinct from v_nombre;
  end if;
  if to_jsonb(x) is distinct from to_jsonb(antes) then
    perform privado.apuntar_fichaje(y.negocio_id, case when x.activo and not antes.activo then 'vuelve' when antes.activo and not x.activo then 'baja' else 'cambio' end, v_id,
      (select jsonb_object_agg(k, jsonb_build_array(to_jsonb(antes)->k, v)) from jsonb_each(to_jsonb(x)) e(k, v) where v is distinct from to_jsonb(antes)->k));
  end if;
  return privado.persona_json_fichaje(x);
end $$;

create or replace function public.guardar_marca_fichaje(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.exigir_fichaje(array['dueno']);
begin return privado.poner_marca_fichaje(y.negocio_id, p); end $$;

-- «Usar la conexión de ahora» y quitar una. Estando en el local y con su wifi.
create or replace function public.guardar_conexion_fichaje(p_nombre text, p_quitar text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare y fichaje.yo_fichaje := privado.exigir_fichaje(array['dueno']); v jsonb; v_red text := privado.conexion_fichaje();
begin
  select conexiones into v from fichaje.ajustes_fichaje where negocio_id = y.negocio_id for update;
  if p_quitar is not null then
    v := coalesce((select jsonb_agg(c) from jsonb_array_elements(v) c where c->>'red' <> p_quitar), '[]'::jsonb);
  else
    if v_red is null then raise exception 'CONEXION_DESCONOCIDA'; end if;
    v := coalesce((select jsonb_agg(c) from jsonb_array_elements(v) c where c->>'red' <> v_red), '[]'::jsonb)
         || jsonb_build_array(jsonb_build_object('red', v_red, 'nombre', coalesce(privado.texto_fichaje(p_nombre, 40), 'Local')));
    if jsonb_array_length(v) > 20 then raise exception 'DEMASIADOS'; end if;
  end if;
  update fichaje.ajustes_fichaje set conexiones = v, updated_at = now() where negocio_id = y.negocio_id;
  perform privado.apuntar_fichaje(y.negocio_id, 'conexiones', null, jsonb_build_object('cuantas', jsonb_array_length(v)));
  return v;
end $$;

-- La llama solo la Edge Function «subir-logo-fichaje»: en qué carpeta puede subir esta cuenta.
create or replace function public.archivo_permiso_fichaje(p_auth uuid, p_negocio integer) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare v_neg integer; v_rol text; v_activo boolean;
begin
  if p_auth is null then raise exception 'SESION_CADUCADA'; end if;
  if p_negocio is not null then
    -- La cuenta de plataforma, para la empresa que diga.
    if not exists (select 1 from comun.usuarios u join comun.negocios l on l.id = u.negocio_id
                    where u.auth_id = p_auth and u.active and l.activo and l.tipo = 'plataforma') then raise exception 'SIN_PERMISO'; end if;
    if not exists (select 1 from comun.negocios where id = p_negocio and tipo = 'fichaje') then raise exception 'NO_EXISTE'; end if;
    return p_negocio;
  end if;
  select p.negocio_id, p.rol, (p.activo and u.active) into v_neg, v_rol, v_activo
    from comun.usuarios u
    join fichaje.personas_fichaje p on p.usuario_id = u.id
    join comun.negocios n on n.id = p.negocio_id
   where u.auth_id = p_auth and n.activo and n.tipo = 'fichaje';
  if not found then raise exception 'SESION_CADUCADA'; end if;
  if not v_activo then raise exception 'CUENTA_DESACTIVADA'; end if;
  if v_rol <> 'dueno' then raise exception 'SIN_PERMISO'; end if;
  return v_neg;
end $$;

-- ================================================================ sin entrar y para la base común
-- Sin cuenta: solo nombre, color y logo. Vacío si no existe, no es de Fichaje o está de baja.
create or replace function public.marca_publica_fichaje(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
           'nombre', m->>'nombre',
           'color',  m->>'color',
           'logo',   case when m->>'logo' ~ '^https://' then m->>'logo' end))
    from comun.negocios n
    join comun.productos_contratados p on p.negocio_id = n.id and p.producto = 'fichaje' and p.activo
    cross join lateral (select privado.marca_fichaje(n.id) as m) x
   where n.slug = lower(btrim(p_slug)) and n.tipo = 'fichaje' and n.activo
   limit 1
$$;

-- El archivo de app de cada empresa: al instalarla lleva su nombre, su color y su logo.
create or replace function public.manifiesto_fichaje(p_slug text, p_panel text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with base as (select 'https://fichaje.autonomialab.es/'::text as b, p_panel is not distinct from '1' as panel),
  emp as (select lower(btrim(p_slug)) as slug, public.marca_publica_fichaje(p_slug) as m),
  datos as (
    select coalesce(e.m->>'nombre', 'Fichaje') as nombre, privado.color_legible_fichaje(e.m->>'color') as color, e.m->>'logo' as logo, b.b, b.panel,
           b.b || case when b.panel then 'panel/' else '' end || case when e.m is not null then '?e=' || e.slug else '' end as inicio
      from base b left join emp e on true)
  select jsonb_build_object(
    'id', d.inicio,
    'name', d.nombre || case when d.panel then ' · Panel' else '' end,
    'short_name', case when d.panel then 'Panel' when length(d.nombre) > 12 then left(coalesce(nullif(split_part(d.nombre, ' ', 1), ''), d.nombre), 12) else d.nombre end,
    'description', case when d.panel then 'Quién trabaja ahora, correcciones e informes.' else 'Ficha la entrada y la salida desde el móvil.' end,
    'lang', 'es',
    'start_url', d.inicio,
    'scope', d.b,
    'display', 'standalone',
    'orientation', 'portrait',
    'background_color', '#F6F7F9',
    'theme_color', d.color,
    'icons', case when d.logo is not null
      then jsonb_build_array(jsonb_build_object('src', d.logo, 'sizes', '512x512', 'purpose', 'any'))
      else jsonb_build_array(
        jsonb_build_object('src', d.b || 'icons/icono-192.png', 'sizes', '192x192', 'type', 'image/png', 'purpose', 'any'),
        jsonb_build_object('src', d.b || 'icons/icono-512.png', 'sizes', '512x512', 'type', 'image/png', 'purpose', 'any'),
        jsonb_build_object('src', d.b || 'icons/icono-maskable-512.png', 'sizes', '512x512', 'type', 'image/png', 'purpose', 'maskable'))
      end)
  from datos d
$$;

create or replace function public.marca_correo_fichaje(p_negocio integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'nombre', m->>'nombre',
    'logo', case when m->>'logo' ~ '^https://' then m->>'logo' end,
    'fondo', privado.color_legible_fichaje(m->>'color'), 'tarjeta', '#FFFFFF', 'texto', '#101828',
    'acento', privado.color_legible_fichaje(m->>'color'),
    'responder_a', nullif(btrim(n.correo_legal), ''),
    'entrar', case when n.slug ~ '^[a-z0-9][a-z0-9-]{1,39}$' then 'https://fichaje.autonomialab.es/panel/?e=' || n.slug end))
  from comun.negocios n cross join lateral (select privado.marca_fichaje(n.id) as m) x
  where n.id = p_negocio and n.tipo = 'fichaje'
$$;

create or replace function public.es_dueno_fichaje(p_usuario integer) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from fichaje.personas_fichaje p where p.usuario_id = p_usuario and p.rol = 'dueno' and p.activo) $$;

-- ================================================================ panel de plataforma (solo la cuenta de Carlos)
create or replace function privado.ficha_empresa_fichaje(p_id integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', n.id, 'nombre', n.nombre, 'slug', n.slug, 'activo', n.activo, 'alta', n.created_at, 'correo', n.correo_legal, 'titular', n.titular, 'nif', n.nif,
    'marca', privado.marca_fichaje(n.id), 'opciones', jsonb_build_object('pausas', a.pausas, 'ubicacion', a.ubicacion, 'solo_local', a.solo_local), 'conexiones', jsonb_array_length(a.conexiones),
    'dueno', (select jsonb_build_object('nombre', u.name, 'email', u.email) from fichaje.personas_fichaje p join comun.usuarios u on u.id = p.usuario_id where p.negocio_id = n.id and p.rol = 'dueno' order by p.usuario_id limit 1),
    'personas', (select count(*) from fichaje.personas_fichaje p where p.negocio_id = n.id and p.activo and p.ficha),
    'errores_semana', (select count(*) from fichaje.errores_fichaje e where e.negocio_id = n.id and e.created_at > now() - interval '7 days'))
  from comun.negocios n join fichaje.ajustes_fichaje a on a.negocio_id = n.id where n.id = p_id and n.tipo = 'fichaje'
$$;

create or replace function public.plataforma_yo_fichaje() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_plataforma_fichaje();
  return (select jsonb_build_object('nombre', u.name, 'email', u.email) from comun.usuarios u where u.auth_id = auth.uid() limit 1);
end $$;

create or replace function public.plataforma_empresas_fichaje() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_plataforma_fichaje();
  return coalesce((select jsonb_agg(privado.ficha_empresa_fichaje(n.id) order by n.activo desc, lower(n.nombre)) from comun.negocios n where n.tipo = 'fichaje'), '[]'::jsonb);
end $$;

create or replace function public.plataforma_alta_empresa_fichaje(p_datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id integer;
begin
  perform privado.exigir_plataforma_fichaje();
  v_id := privado.alta_empresa_fichaje(p_datos->>'nombre', p_datos->>'slug', p_datos->>'email', p_datos->>'dueno');
  if jsonb_typeof(p_datos->'marca') = 'object' then perform privado.poner_marca_fichaje(v_id, p_datos->'marca'); end if;
  return privado.ficha_empresa_fichaje(v_id);
end $$;

create or replace function public.plataforma_guardar_empresa_fichaje(p_id integer, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text; o jsonb := p->'opciones'; antes jsonb;
begin
  perform privado.exigir_plataforma_fichaje();
  if not exists (select 1 from comun.negocios where id = p_id and tipo = 'fichaje') then raise exception 'NO_EXISTE'; end if;
  if p ? 'nombre' then
    v := privado.texto_fichaje(p->>'nombre', 60);
    if v is null then raise exception 'FALTAN_DATOS'; end if;
    update comun.negocios set nombre = v where id = p_id and tipo = 'fichaje';
  end if;
  if p ? 'correo' then
    v := privado.limpiar_correo(p->>'correo');
    if v <> '' and (v !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or length(v) > 254) then raise exception 'EMAIL_NO_VALIDO'; end if;
    update comun.negocios set correo_legal = nullif(v, '') where id = p_id and tipo = 'fichaje';
  end if;
  if p ? 'titular' then update comun.negocios set titular = privado.texto_fichaje(p->>'titular', 120) where id = p_id and tipo = 'fichaje'; end if;
  if p ? 'nif' then update comun.negocios set nif = upper(privado.texto_fichaje(p->>'nif', 20)) where id = p_id and tipo = 'fichaje'; end if;
  if jsonb_typeof(p->'marca') = 'object' then perform privado.poner_marca_fichaje(p_id, p->'marca'); end if;
  if jsonb_typeof(o) = 'object' then
    antes := privado.ficha_empresa_fichaje(p_id)->'opciones';
    begin
      update fichaje.ajustes_fichaje set pausas = coalesce((o->>'pausas')::boolean, pausas), ubicacion = coalesce((o->>'ubicacion')::boolean, ubicacion),
             solo_local = coalesce((o->>'solo_local')::boolean, solo_local), updated_at = now() where negocio_id = p_id;
    exception when invalid_text_representation then raise exception 'DATOS_NO_VALIDOS'; end;
    if antes is distinct from privado.ficha_empresa_fichaje(p_id)->'opciones' then
      perform privado.apuntar_fichaje(p_id, 'opciones', null, jsonb_build_object('antes', antes, 'despues', privado.ficha_empresa_fichaje(p_id)->'opciones'));
    end if;
  end if;
  return privado.ficha_empresa_fichaje(p_id);
end $$;

create or replace function public.plataforma_estado_empresa_fichaje(p_id integer, p_activo boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_plataforma_fichaje();
  if p_activo is null then raise exception 'FALTAN_DATOS'; end if;
  update comun.negocios set activo = p_activo, baja_at = case when p_activo then null else now() end where id = p_id and tipo = 'fichaje';
  if not found then raise exception 'NO_EXISTE'; end if;
  update comun.productos_contratados set activo = p_activo where negocio_id = p_id and producto = 'fichaje';
  return privado.ficha_empresa_fichaje(p_id);
end $$;

-- ================================================================ almacén de logos (solo donde existe el de Supabase)
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('logos-fichaje', 'logos-fichaje', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']) on conflict (id) do nothing;
  end if;
end $$;

-- ================================================================ permisos de ejecución
do $$
declare f text;
begin
  foreach f in array array[
    'privado.no_tocar_fichaje()', 'privado.solo_resolver_fichaje()', 'privado.texto_fichaje(text, integer)', 'privado.yo_fichaje()',
    'privado.exigir_fichaje(text[])', 'privado.exigir_plataforma_fichaje()', 'privado.marca_fichaje(integer)', 'privado.color_legible_fichaje(text)',
    'privado.poner_marca_fichaje(integer, jsonb)', 'privado.crear_cuenta_fichaje(integer, text, text)',
    'privado.alta_empresa_fichaje(text, text, text, text)', 'privado.horario_fichaje(jsonb)', 'privado.conexion_fichaje()',
    'privado.apuntar_fichaje(integer, text, integer, jsonb)', 'privado.fichaje_json_fichaje(fichaje.fichajes_fichaje)',
    'privado.correccion_json_fichaje(fichaje.correcciones_fichaje)', 'privado.registro_fichaje(integer, integer, date, date)',
    'privado.persona_json_fichaje(fichaje.personas_fichaje)', 'public.yo_fichaje()', 'public.fichar_fichaje(jsonb)',
    'public.mis_fichajes_fichaje(date, date)', 'public.pedir_correccion_fichaje(jsonb)', 'public.apuntar_error_fichaje(text, text, text)',
    'public.panel_fichaje()', 'public.resolver_correccion_fichaje(uuid, boolean, text)', 'public.informe_fichaje(date, date, integer)',
    'public.guardar_persona_fichaje(jsonb)', 'public.guardar_marca_fichaje(jsonb)', 'public.guardar_conexion_fichaje(text, text)',
    'public.archivo_permiso_fichaje(uuid, integer)', 'public.marca_publica_fichaje(text)', 'public.manifiesto_fichaje(text, text)',
    'public.marca_correo_fichaje(integer)', 'public.es_dueno_fichaje(integer)', 'privado.ficha_empresa_fichaje(integer)',
    'public.plataforma_yo_fichaje()', 'public.plataforma_empresas_fichaje()', 'public.plataforma_alta_empresa_fichaje(jsonb)',
    'public.plataforma_guardar_empresa_fichaje(integer, jsonb)', 'public.plataforma_estado_empresa_fichaje(integer, boolean)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'public.yo_fichaje()', 'public.fichar_fichaje(jsonb)', 'public.mis_fichajes_fichaje(date, date)', 'public.pedir_correccion_fichaje(jsonb)',
    'public.apuntar_error_fichaje(text, text, text)', 'public.panel_fichaje()', 'public.resolver_correccion_fichaje(uuid, boolean, text)',
    'public.informe_fichaje(date, date, integer)', 'public.guardar_persona_fichaje(jsonb)', 'public.guardar_marca_fichaje(jsonb)',
    'public.guardar_conexion_fichaje(text, text)', 'public.marca_publica_fichaje(text)', 'public.manifiesto_fichaje(text, text)',
    'public.plataforma_yo_fichaje()', 'public.plataforma_empresas_fichaje()', 'public.plataforma_alta_empresa_fichaje(jsonb)',
    'public.plataforma_guardar_empresa_fichaje(integer, jsonb)', 'public.plataforma_estado_empresa_fichaje(integer, boolean)'] loop
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'public.marca_publica_fichaje(text)', 'public.manifiesto_fichaje(text, text)'] loop
    execute format('grant execute on function %s to anon', f);
  end loop;
  foreach f in array array[
    'public.archivo_permiso_fichaje(uuid, integer)', 'public.marca_correo_fichaje(integer)', 'public.es_dueno_fichaje(integer)'] loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

commit;
