-- Pruebas de la base de Fichaje con dos empresas inventadas. Se pasan con pruebas/base.sh, nunca en Supabase.
\set ON_ERROR_STOP on
\set QUIET on
set timezone = 'Europe/Madrid';
create schema prueba; grant usage on schema prueba to authenticated, anon, service_role;
create table prueba.v (k text primary key, v text); grant select, insert, update on prueba.v to authenticated, service_role;
create function prueba.g(p text) returns text language sql stable as $$ select v from prueba.v where k = p $$;
create function prueba.pon(p text, x text) returns void language sql as $$ insert into prueba.v values (p, x) on conflict (k) do update set v = excluded.v $$;
create function prueba.es(p text, a text, b text) returns void language plpgsql as $$
begin if a is distinct from b then raise exception 'FALLA: % → salió «%», se esperaba «%»', p, a, b; end if; raise notice 'bien: %', p; end $$;
create function prueba.falla(p text, q text, cod text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then perform prueba.es(p, sqlerrm, cod); return; end;
  raise exception 'FALLA: % → no dio error y se esperaba %', p, cod;
end $$;
create function prueba.soy(p text) returns void language plpgsql security definer as $$
declare v uuid := (select auth_id from comun.usuarios where email = p);
begin if p <> '' and v is null then raise exception 'no hay cuenta %', p; end if; perform set_config('prueba.uid', coalesce(v::text, ''), false); end $$;
create function prueba.mira(q text) returns text language plpgsql security definer as $$ declare v text; begin execute q into v; return v; end $$;
create function prueba.red(p text) returns void language sql as $$ select set_config('request.headers', case when p is null then '' else jsonb_build_object('cf-connecting-ip', p, 'x-forwarded-for', '9.9.9.9')::text end, false) $$;
-- Un fichaje como lo manda el móvil. atras: hace cuánto se pulsó; reloj: cuánto va adelantado el reloj del móvil.
create function prueba.f(n integer, tipo text, atras interval default '0', sin_red boolean default false, reloj interval default '0', extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0')), 'tipo', tipo, 'hora_movil', now() - atras + reloj, 'enviado', clock_timestamp() + reloj, 'sin_red', sin_red, 'version', '0.1') || extra $$;
create function prueba.u(n integer) returns text language sql as $$ select '00000000-0000-4000-8000-' || lpad(n::text, 12, '0') $$;

insert into comun.negocios (slug, nombre, tipo) values ('autonomialab', 'autonomIA Lab', 'plataforma'), ('bar-x', 'Bar X', 'multibar');
insert into comun.usuarios (negocio_id, email, name, password_hash)
  select id, case tipo when 'plataforma' then 'plataforma@prueba.test' else 'bar@prueba.test' end, 'Cuenta', 'x' from comun.negocios;

-- ---------------------------------------------------------------- cerrado
set role anon;
select prueba.falla('sin cuenta no se leen tablas', 'select * from fichaje.fichajes_fichaje', 'permission denied for schema fichaje');
select prueba.falla('sin cuenta no se ficha', $$select public.fichar_fichaje('{}')$$, 'permission denied for function fichar_fichaje');
select prueba.falla('sin cuenta no se mira quién es dueño', 'select public.es_dueno_fichaje(1)', 'permission denied for function es_dueno_fichaje');
select prueba.falla('nadie llama a las ayudas por dentro', 'select privado.registro_fichaje(1,null,current_date,current_date)', 'permission denied for schema privado');
reset role; set role authenticated;
select prueba.falla('con cuenta tampoco se leen tablas', 'select * from fichaje.personas_fichaje', 'permission denied for schema fichaje');
select prueba.falla('con cuenta no se llama al permiso del logo', 'select public.archivo_permiso_fichaje(null, 1)', 'permission denied for function archivo_permiso_fichaje');
select prueba.soy('');
select prueba.falla('sesión caducada', 'select public.panel_fichaje()', 'SESION_CADUCADA');
select prueba.es('sin sesión, yo es vacío', public.yo_fichaje()::text, null);
select prueba.soy('bar@prueba.test');
select prueba.es('la cuenta de un bar no entra', public.yo_fichaje()->>'otra_cuenta', 'true');
select prueba.falla('la cuenta de un bar no ficha', $$select public.fichar_fichaje(prueba.f(1,'entrada'))$$, 'SESION_CADUCADA');
select prueba.falla('la cuenta de un bar no da altas', $$select public.plataforma_alta_empresa_fichaje('{"nombre":"X"}')$$, 'SIN_PERMISO');

-- ---------------------------------------------------------------- plataforma
select prueba.soy('plataforma@prueba.test');
select prueba.pon('A', public.plataforma_alta_empresa_fichaje('{"nombre":"Conserjería Ejemplo","slug":"Ejemplo-A","email":" Ana@prueba.test. ","dueno":"Ana Dueña","marca":{"color":"#1e7b4f"}}')->>'id');
select prueba.pon('B', public.plataforma_alta_empresa_fichaje('{"nombre":"Otra","slug":"otra-b","email":"berta@prueba.test","dueno":"Berta"}')->>'id');
select prueba.es('alta: slug en minúsculas', public.plataforma_empresas_fichaje()->0->>'slug', 'ejemplo-a');
select prueba.es('alta: correo sin punto del dictado', public.plataforma_empresas_fichaje()->0->'dueno'->>'email', 'ana@prueba.test');
select prueba.es('opciones apagadas por defecto', public.plataforma_empresas_fichaje()->0->>'opciones', '{"pausas": false, "ubicacion": false, "solo_local": false}');
select prueba.falla('slug repetido', $$select public.plataforma_alta_empresa_fichaje('{"nombre":"X","slug":"otra-b","email":"x@prueba.test","dueno":"X"}')$$, 'SLUG_EN_USO');
select prueba.falla('correo repetido', $$select public.plataforma_alta_empresa_fichaje('{"nombre":"X","slug":"otra-c","email":"bar@prueba.test","dueno":"X"}')$$, 'EMAIL_EN_USO');
select prueba.falla('sin nombre no se inventa (F13)', $$select public.plataforma_alta_empresa_fichaje('{"nombre":"X","slug":"otra-c","email":"x@prueba.test"}')$$, 'FALTAN_DATOS');
select prueba.falla('la plataforma no ve fichajes', 'select public.panel_fichaje()', 'SESION_CADUCADA');

-- ---------------------------------------------------------------- personas
select prueba.soy('ana@prueba.test');
select prueba.es('la dueña entra', public.yo_fichaje()->>'rol', 'dueno');
select prueba.es('la dueña, de entrada, no ficha', public.yo_fichaje()->>'ficha', 'false');
select prueba.pon('eva', public.guardar_persona_fichaje('{"nombre":"Eva Encargada","email":"eva@prueba.test","rol":"encargado"}')->>'id');
select prueba.pon('luis', public.guardar_persona_fichaje('{"nombre":"Luis Prueba","email":"luis@prueba.test","horario":{"1":["09:00","17:00"]},"lugar":"Portal 14"}')->>'id');
select prueba.falla('alta sin nombre', $$select public.guardar_persona_fichaje('{"email":"z@prueba.test"}')$$, 'FALTAN_DATOS');
select prueba.falla('horario mal', $$select public.guardar_persona_fichaje('{"nombre":"Z","email":"z@prueba.test","horario":{"8":["09:00","17:00"]}}')$$, 'HORARIO_NO_VALIDO');
select prueba.falla('horario a medias', $$select public.guardar_persona_fichaje('{"nombre":"Z","email":"z@prueba.test","horario":{"1":["09:00"]}}')$$, 'HORARIO_NO_VALIDO');
select prueba.es('turno partido', privado_ok, 'true') from (select (public.guardar_persona_fichaje(jsonb_build_object('id',prueba.g('luis'),'horario','{"2":["09:00","14:00","17:00","20:00"]}'::jsonb))->'horario' ? '2')::text privado_ok) x;
select prueba.falla('turno partido montado', $$select public.guardar_persona_fichaje('{"nombre":"Z","email":"z@prueba.test","horario":{"1":["09:00","14:00","13:00","20:00"]}}')$$, 'HORARIO_NO_VALIDO');
select prueba.falla('no se crean dueños desde el panel', $$select public.guardar_persona_fichaje('{"nombre":"Z","email":"z@prueba.test","rol":"dueno"}')$$, 'DATOS_NO_VALIDOS');
select prueba.soy('eva@prueba.test');
select prueba.pon('mia', public.guardar_persona_fichaje('{"nombre":"Mía Prueba","email":"mia@prueba.test"}')->>'id');
select prueba.falla('la encargada no crea encargados', $$select public.guardar_persona_fichaje('{"nombre":"Z","email":"z@prueba.test","rol":"encargado"}')$$, 'SIN_PERMISO');
select prueba.falla('la encargada no se sube el papel', $$select public.guardar_persona_fichaje(jsonb_build_object('id',prueba.g('eva'),'rol','encargado','lugar','x'))$$, 'SIN_PERMISO');
select prueba.falla('la encargada no cambia el logo', $$select public.guardar_marca_fichaje('{"color":"#000000"}')$$, 'SIN_PERMISO');
select prueba.soy('luis@prueba.test');
select prueba.falla('un trabajador no abre el panel', 'select public.panel_fichaje()', 'SIN_PERMISO');
select prueba.falla('un trabajador no saca informes', 'select public.informe_fichaje(current_date,current_date,null)', 'SIN_PERMISO');
select prueba.falla('un trabajador no da altas', $$select public.guardar_persona_fichaje('{"nombre":"Z","email":"z@prueba.test"}')$$, 'SIN_PERMISO');

-- ---------------------------------------------------------------- fichar
select prueba.es('fichar entrada', public.fichar_fichaje(prueba.f(10,'entrada'))->>'tipo', 'entrada');
select prueba.es('con red cuenta la hora de la base', (r->>'hora' = r->>'hora_base')::text, 'true') from (select public.mis_fichajes_fichaje(current_date,current_date)->'fichajes'->0 r) x;
select prueba.es('el mismo fichaje otra vez no se repite', public.fichar_fichaje(prueba.f(10,'entrada'))->>'id', prueba.u(10));
select prueba.es('solo hay uno', prueba.mira('select count(*) from fichaje.fichajes_fichaje'), '1');
select prueba.pon('r', public.fichar_fichaje(prueba.f(11,'salida','3 hours',true))::text);
select prueba.es('sin red cuenta la hora del móvil', (prueba.g('r')::jsonb->>'hora' = prueba.g('r')::jsonb->>'hora_movil')::text, 'true');
select prueba.es('sin red queda dicho', prueba.g('r')::jsonb->>'sin_red', 'true');
select prueba.es('sin red y reloj bueno: sin avisos', prueba.g('r')::jsonb->>'avisos', '[]');
select prueba.es('reloj del móvil cambiado: se guarda y se marca', public.fichar_fichaje(prueba.f(12,'entrada','0',true,'-2 hours'))->>'avisos', '["reloj"]');
select prueba.falla('tipo raro', $$select public.fichar_fichaje(prueba.f(13,'comida'))$$, 'DATOS_NO_VALIDOS');
select prueba.falla('sin identificador', $$select public.fichar_fichaje(prueba.f(13,'entrada') - 'id')$$, 'DATOS_NO_VALIDOS');
select prueba.falla('hora infinita', $$select public.fichar_fichaje(prueba.f(13,'entrada','0',false,'0','{"hora_movil":"infinity"}'))$$, 'DATOS_NO_VALIDOS');
select prueba.es('ubicación apagada: no se guarda aunque la mande', (public.fichar_fichaje(prueba.f(14,'salida','0',false,'0','{"ubicacion":{"estado":"ok","lat":37.4,"lng":-6,"precision":9}}')) ? 'lat')::text, 'false');
select prueba.soy('mia@prueba.test');
select prueba.falla('nadie reutiliza el fichaje de otro', $$select public.fichar_fichaje(prueba.f(10,'entrada'))$$, 'DATOS_NO_VALIDOS');
select prueba.es('cada uno ve solo lo suyo', jsonb_array_length(public.mis_fichajes_fichaje(current_date,current_date)->'fichajes')::text, '0');
select prueba.soy('ana@prueba.test');
select prueba.falla('quien no tiene que fichar no ficha', $$select public.fichar_fichaje(prueba.f(15,'entrada'))$$, 'NO_FICHA');

-- ---------------------------------------------------------------- nada se cambia ni se borra, ni siquiera desde la propia base
reset role;
select prueba.falla('un fichaje no se cambia', 'update fichaje.fichajes_fichaje set hora = now()', 'NO_SE_PUEDE_CAMBIAR');
select prueba.falla('un fichaje no se borra', 'delete from fichaje.fichajes_fichaje', 'NO_SE_PUEDE_CAMBIAR');
select prueba.falla('la tabla no se vacía', 'truncate fichaje.fichajes_fichaje cascade', 'NO_SE_PUEDE_CAMBIAR');
select prueba.falla('el historial no se cambia', $$update fichaje.historial_fichaje set que = 'x'$$, 'NO_SE_PUEDE_CAMBIAR');
set role authenticated;

-- ---------------------------------------------------------------- correcciones
create function pg_temp.c(n integer, clase text, de integer, atras interval, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', prueba.u(n), 'clase', clase, 'de', case when de is not null then prueba.u(de) end, 'hora', now() - atras, 'motivo', 'Olvidé fichar') || extra $$;
select prueba.soy('luis@prueba.test');
select prueba.es('pedir una corrección', public.pedir_correccion_fichaje(pg_temp.c(100,'hora',11,'1 hour'))->>'estado', 'pendiente');
select prueba.es('mandada dos veces, una sola', public.pedir_correccion_fichaje(pg_temp.c(100,'hora',11,'1 hour'))->>'id', prueba.u(100));
select prueba.falla('ya hay una esperando', $$select public.pedir_correccion_fichaje(pg_temp.c(101,'hora',11,'1 hour'))$$, 'YA_HAY_PENDIENTE');
select prueba.falla('sin motivo', $$select public.pedir_correccion_fichaje(pg_temp.c(101,'hora',10,'1 hour','{"motivo":" "}'))$$, 'FALTAN_DATOS');
select prueba.falla('hora futura', $$select public.pedir_correccion_fichaje(pg_temp.c(101,'hora',10,'-1 hour'))$$, 'HORA_FUTURA');
select prueba.falla('añadir sin decir qué', $$select public.pedir_correccion_fichaje(pg_temp.c(101,'anadir',null,'1 hour'))$$, 'DATOS_NO_VALIDOS');
select prueba.es('añadir un fichaje olvidado', public.pedir_correccion_fichaje(pg_temp.c(102,'anadir',null,'5 hours','{"tipo":"entrada"}'))->>'tipo', 'entrada');
select prueba.falla('no se corrige lo añadido sin aprobar', $$select public.pedir_correccion_fichaje(pg_temp.c(103,'hora',102,'4 hours'))$$, 'NO_EXISTE');
select prueba.falla('un trabajador no aprueba', format('select public.resolver_correccion_fichaje(%L,true,null)', prueba.u(100)), 'SIN_PERMISO');
select prueba.falla('un trabajador no pide por otro', $$select public.pedir_correccion_fichaje(pg_temp.c(104,'anadir',null,'5 hours',jsonb_build_object('tipo','entrada','usuario_id',prueba.g('mia'))))$$, 'SIN_PERMISO');
select prueba.soy('mia@prueba.test');
select prueba.falla('no se corrige el fichaje de otro', $$select public.pedir_correccion_fichaje(pg_temp.c(104,'hora',10,'1 hour'))$$, 'NO_EXISTE');
select prueba.soy('eva@prueba.test');
select prueba.es('la encargada ve las que esperan', jsonb_array_length(public.panel_fichaje()->'pendientes')::text, '2');
select prueba.es('con la hora de antes', (public.panel_fichaje()->'pendientes'->0->'antes'->>'tipo'), 'salida');
select prueba.es('aprobar', public.resolver_correccion_fichaje(prueba.u(100)::uuid, true, null)->>'resuelta_por', 'Eva Encargada');
select prueba.es('aprobar dos veces no molesta', public.resolver_correccion_fichaje(prueba.u(100)::uuid, true, null)->>'estado', 'aprobada');
select prueba.falla('ya resuelta no se cambia', format('select public.resolver_correccion_fichaje(%L,false,null)', prueba.u(100)), 'CAMBIADO_POR_OTRO');
select prueba.es('rechazar con respuesta', public.resolver_correccion_fichaje(prueba.u(102)::uuid, false, 'No estabas')->>'respuesta', 'No estabas');
select prueba.es('la encargada pide por un trabajador', public.pedir_correccion_fichaje(pg_temp.c(105,'anular',10,'0',jsonb_build_object('usuario_id',prueba.g('luis'))))->>'clase', 'anular');
select prueba.falla('y no puede aprobar lo que pidió', format('select public.resolver_correccion_fichaje(%L,true,null)', prueba.u(105)), 'ES_SUYA');
select prueba.es('la encargada pide la suya', public.pedir_correccion_fichaje(pg_temp.c(106,'anadir',null,'2 hours','{"tipo":"entrada"}'))->>'estado', 'pendiente');
select prueba.falla('tampoco aprueba la suya', format('select public.resolver_correccion_fichaje(%L,true,null)', prueba.u(106)), 'ES_SUYA');
select prueba.soy('ana@prueba.test');
select prueba.es('la dueña sí la aprueba', public.resolver_correccion_fichaje(prueba.u(106)::uuid, true, null)->>'estado', 'aprobada');
select prueba.es('la dueña anula el fichaje por error', public.resolver_correccion_fichaje(prueba.u(105)::uuid, true, null)->>'estado', 'aprobada');
select prueba.es('corregir un fichaje añadido', public.pedir_correccion_fichaje(pg_temp.c(107,'hora',106,'1 hour',jsonb_build_object('usuario_id',prueba.g('eva'))))->>'de', prueba.u(106));
reset role;
select prueba.es('el original sigue entero', prueba.mira(format('select (hora = hora_movil)::text from fichaje.fichajes_fichaje where id = %L', prueba.u(11))), 'true');
select prueba.falla('una corrección aprobada no se toca', format('update fichaje.correcciones_fichaje set hora_nueva = now() where id = %L', prueba.u(100)), 'NO_SE_PUEDE_CAMBIAR');
select prueba.falla('ni una pendiente cambia lo pedido', format($$update fichaje.correcciones_fichaje set estado='aprobada', resuelta_por=pedida_por, resuelta_at=now(), motivo='otro' where id = %L$$, prueba.u(107)), 'NO_SE_PUEDE_CAMBIAR');
set role authenticated;

-- ---------------------------------------------------------------- informe
select prueba.es('el informe trae original y corrección', (select count(*)::text from jsonb_array_elements(public.informe_fichaje(current_date-1,current_date,prueba.g('luis')::int)->'correcciones') c where c->>'de' = prueba.u(11)), '1');
select prueba.falla('informe demasiado largo de una vez', 'select public.informe_fichaje(current_date-60,current_date,null)', 'FECHA_NO_VALIDA');

-- ---------------------------------------------------------------- opciones
select prueba.soy('plataforma@prueba.test');
select prueba.es('encender opciones', public.plataforma_guardar_empresa_fichaje(prueba.g('A')::int, '{"nif":"b00000000","opciones":{"ubicacion":true,"solo_local":true}}')->>'opciones', '{"pausas": false, "ubicacion": true, "solo_local": true}');
select prueba.soy('luis@prueba.test'); select prueba.red('80.1.1.1');
select prueba.es('sin conexiones apuntadas aún, se ficha', public.fichar_fichaje(prueba.f(20,'entrada','0',false,'0','{"ubicacion":{"estado":"ok","lat":37.4,"lng":-6,"precision":9}}'))->>'lat', '37.4');
select prueba.es('ubicación imposible: ficha igual', public.fichar_fichaje(prueba.f(21,'salida','0',false,'0','{"ubicacion":{"estado":"ok","lat":"x"}}'))->>'ubicacion', 'sin_senal');
select prueba.soy('ana@prueba.test');
select prueba.es('la dueña apunta la conexión del local', public.guardar_conexion_fichaje('Oficina', null)->0->>'red', '80.1.1.1/32');
select prueba.soy('eva@prueba.test'); select prueba.falla('la encargada no cambia las conexiones', $$select public.guardar_conexion_fichaje('x', null)$$, 'SIN_PERMISO');
select prueba.soy('luis@prueba.test');
select prueba.es('desde el local, sí', public.fichar_fichaje(prueba.f(22,'entrada'))->>'avisos', '[]');
select prueba.red('80.2.2.2'); select prueba.falla('desde fuera, no', $$select public.fichar_fichaje(prueba.f(23,'salida'))$$, 'FUERA_DEL_LOCAL');
select prueba.es('sin red: se guarda sin comprobar', public.fichar_fichaje(prueba.f(23,'salida','1 minute',true))->>'avisos', '["local_sin_comprobar"]');
select prueba.soy('ana@prueba.test'); select prueba.red('2a02:1:2:3:aaaa::1'); select prueba.es('IPv6: la red entera', public.guardar_conexion_fichaje('Wifi', null)->1->>'red', '2a02:1:2:3::/64');
select prueba.soy('luis@prueba.test'); select prueba.red('2a02:1:2:3:bbbb::9'); select prueba.es('IPv6: otro móvil de la misma red', public.fichar_fichaje(prueba.f(24,'entrada'))->>'avisos', '[]');
select prueba.red(null);

-- ---------------------------------------------------------------- baja
select prueba.soy('eva@prueba.test');
select prueba.es('dar de baja', public.guardar_persona_fichaje(jsonb_build_object('id',prueba.g('luis'),'activo',false))->>'activo', 'false');
select prueba.soy('luis@prueba.test');
select prueba.falla('de baja no ficha', $$select public.fichar_fichaje(prueba.f(30,'entrada'))$$, 'CUENTA_DESACTIVADA');
select prueba.falla('de baja no ficha sin red después', $$select public.fichar_fichaje(prueba.f(30,'entrada','-1 hour',true))$$, 'CUENTA_DESACTIVADA');
select prueba.es('lo que quedaba por enviar de antes, entra', (public.fichar_fichaje(prueba.f(31,'salida','1 hour',true))->'avisos' ? 'tras_baja')::text, 'true');
select prueba.es('de baja sigue viendo sus fichajes', (jsonb_array_length(public.mis_fichajes_fichaje(current_date-1,current_date)->'fichajes') > 5)::text, 'true');
select prueba.falla('de baja no pide correcciones', $$select public.pedir_correccion_fichaje(pg_temp.c(120,'hora',10,'1 hour'))$$, 'CUENTA_DESACTIVADA');
select prueba.soy('ana@prueba.test');
select prueba.es('el informe incluye a quien está de baja', (select count(*)::text from jsonb_array_elements(public.panel_fichaje()->'personas') p where p->>'activo' = 'false'), '1');
select prueba.falla('la dueña no se da de baja a sí misma', format('select public.guardar_persona_fichaje(''{"id":%s,"activo":false}'')', public.yo_fichaje()->>'id'), 'SIN_PERMISO');
select prueba.es('la dueña puede decidir fichar', public.guardar_persona_fichaje(jsonb_build_object('id',public.yo_fichaje()->>'id','ficha',true))->>'ficha', 'true');
select prueba.es('queda en el historial', prueba.mira($$select string_agg(que, ',' order by id) from fichaje.historial_fichaje where que in ('baja','opciones')$$), 'opciones,baja');

-- ---------------------------------------------------------------- otra empresa
select prueba.soy('berta@prueba.test');
select prueba.es('otra empresa no ve nada', jsonb_array_length(public.panel_fichaje()->'fichajes')::text || jsonb_array_length(public.panel_fichaje()->'pendientes')::text || jsonb_array_length(public.panel_fichaje()->'personas')::text, '001');
select prueba.falla('ni resuelve lo de otra', format('select public.resolver_correccion_fichaje(%L,true,null)', prueba.u(107)), 'NO_EXISTE');
select prueba.falla('ni cambia personas de otra', $$select public.guardar_persona_fichaje(jsonb_build_object('id',prueba.g('mia'),'activo',false))$$, 'NO_EXISTE');
select prueba.falla('ni saca su informe', $$select public.informe_fichaje(current_date,current_date,prueba.g('mia')::int)$$, 'NO_EXISTE');
select prueba.falla('ni pide correcciones por ella', $$select public.pedir_correccion_fichaje(pg_temp.c(130,'anadir',null,'1 hour',jsonb_build_object('tipo','entrada','usuario_id',prueba.g('mia'))))$$, 'NO_EXISTE');

-- ---------------------------------------------------------------- marca, logo, dueño, baja de empresa
select prueba.soy('ana@prueba.test');
select prueba.falla('logo de fuera', $$select public.guardar_marca_fichaje('{"color":"#1e7b4f","logo":"https://otra.web/x.png"}')$$, 'LOGO_NO_VALIDO');
select prueba.falla('logo de la carpeta de otra empresa', format('select public.guardar_marca_fichaje(%L)', '{"color":"#1e7b4f","logo":"https://dorunbacwnkwdatfscri.supabase.co/storage/v1/object/public/logos-fichaje/' || prueba.g('B') || '/abcdef123456abcdef123456.png"}'), 'LOGO_NO_VALIDO');
select prueba.es('logo propio', (public.guardar_marca_fichaje(jsonb_build_object('nombre','Ejemplo','color','#1e7b4f','logo','https://dorunbacwnkwdatfscri.supabase.co/storage/v1/object/public/logos-fichaje/' || prueba.g('A') || '/abcdef123456abcdef123456.png')) ? 'logo')::text, 'true');
reset role; set role anon;
select prueba.es('la imagen pública solo da nombre, color y logo', (select string_agg(k, ',' order by k) from jsonb_object_keys(public.marca_publica_fichaje('ejemplo-a')) k), 'color,logo,nombre');
select prueba.es('un slug que no existe: vacío', public.marca_publica_fichaje('no-existe')::text, null);
select prueba.es('un bar tampoco', public.marca_publica_fichaje('bar-x')::text, null);
select prueba.es('el archivo de app lleva el nombre', public.manifiesto_fichaje('ejemplo-a')->>'name', 'Ejemplo');
select prueba.es('y el del panel abre el panel', public.manifiesto_fichaje('ejemplo-a','1')->>'start_url', 'https://fichaje.autonomialab.es/panel/?e=ejemplo-a');
reset role; set role service_role;
select prueba.es('correos con su imagen', public.marca_correo_fichaje(prueba.g('A')::int)->>'nombre', 'Ejemplo');
reset role;
select prueba.es('es_dueno: Ana sí, Eva no', public.es_dueno_fichaje((select id from comun.usuarios where email='ana@prueba.test'))::text || public.es_dueno_fichaje(prueba.g('eva')::int)::text, 'truefalse');
select prueba.es('permiso del logo: la dueña, lo suyo', public.archivo_permiso_fichaje((select auth_id from comun.usuarios where email='ana@prueba.test'), null)::text, prueba.g('A'));
select prueba.falla('permiso del logo: la encargada no', $$select public.archivo_permiso_fichaje((select auth_id from comun.usuarios where email='eva@prueba.test'), null)$$, 'SIN_PERMISO');
set role authenticated;
select public.apuntar_error_fichaje('0.1','inicio','falla luis@prueba.test 600 000 001');
select prueba.es('los errores no llevan datos personales', prueba.mira('select mensaje from fichaje.errores_fichaje'), 'falla [correo] [número]');
select prueba.soy('plataforma@prueba.test');
select prueba.es('baja de empresa', public.plataforma_estado_empresa_fichaje(prueba.g('B')::int, false)->>'activo', 'false');
select prueba.soy('berta@prueba.test'); select prueba.es('empresa de baja: no entra', public.yo_fichaje()->>'otra_cuenta', 'true');
reset role;
select prueba.es('nada de otros productos cambió', (select count(*)::text from comun.negocios where tipo not in ('fichaje')) || (select nombre from comun.negocios where slug='bar-x'), '2Bar X');
select prueba.es('ninguna función abierta sin querer', (select coalesce(string_agg(p.proname, ',' order by p.proname), '') from pg_proc p where p.proname like '%\_fichaje' and has_function_privilege('anon', p.oid, 'execute')), 'manifiesto_fichaje,marca_publica_fichaje');
select prueba.es('todas las funciones con ruta fija', (select count(*)::text from pg_proc where proname like '%\_fichaje' and proconfig is null), '0');
