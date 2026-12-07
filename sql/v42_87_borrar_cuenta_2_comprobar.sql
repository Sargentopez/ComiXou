-- ====================================================================================================================
-- v42.87 · Eliminar mi cuenta de verdad · PASO 2 de 2 — comprobación (NO deja nada cambiado)
-- Supabase → SQL Editor → New query → pega TODO → Run. COPIA AQUÍ EL RESULTADO (una tabla pequeña).
-- Requiere haber ejecutado el paso 1. Hace dos cosas:
--   · filas 1-3: mira que las dos funciones estén y que solo las cuentas con sesión puedan llamarlas (solo lee).
--   · filas 4-12: PRUEBA DE VERDAD el borrado con dos cuentas de juguete («cxprueba_a» y «cxprueba_b», con obra, hojas, capas, texto y
--     biblioteca) y todo se deshace al terminar: ninguna cuenta ni dato real se toca (se usa una copia de una fila real de cada tabla
--     solo para que tengan las mismas columnas; las columnas que calcula la base, como title_search, no se escriben). Si algo falla, la fila dice el motivo.
-- Si avisa de «consulta destructiva» o de crear tablas/funciones sin RLS: son falsos avisos (todo es temporal y se deshace).
-- ====================================================================================================================

create or replace function pg_temp.cx_add(p_rows jsonb, p_n int, p_c text, p_r text)
returns jsonb language sql immutable as $f$
  select p_rows || jsonb_build_array(jsonb_build_object('n', p_n, 'c', p_c, 'r', p_r));
$f$;

-- Inserta una fila de juguete en una tabla de «public»: parte de una fila real cualquiera de esa tabla (así llevan valor las columnas obligatorias
-- que no se nombran), le cambia lo indicado y NO escribe las columnas que calcula la base (title_search y author_search de works).
create or replace function pg_temp.cx_ins(p_tabla text, p_cambios jsonb)
returns void language plpgsql as $f$
declare
  v_reg  regclass := ('public.' || quote_ident(p_tabla))::regclass;
  v_fila jsonb;
  v_cols text;
begin
  execute format('select to_jsonb(t) from public.%I t limit 1', p_tabla) into v_fila;
  v_fila := coalesce(v_fila, '{}'::jsonb) || p_cambios;
  select string_agg(quote_ident(a.attname::text), ', ' order by a.attnum) into v_cols
    from pg_attribute a
   where a.attrelid = v_reg and a.attnum > 0 and not a.attisdropped and a.attgenerated::text = ''
     and (v_fila -> a.attname::text) is not null;
  execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)', p_tabla, v_cols, v_cols, p_tabla) using v_fila;
end
$f$;

create or replace function pg_temp.cx_prueba()
returns table (n int, comprobacion text, resultado text)
language plpgsql
as $f$
declare
  v_rows  jsonb := '[]'::jsonb;
  v_a     uuid := gen_random_uuid();      -- cuenta de juguete que se borra
  v_b     uuid := gen_random_uuid();      -- otra cuenta de juguete: no debe notar nada
  v_wa    uuid := gen_random_uuid();  v_wb uuid := gen_random_uuid();
  v_pa    uuid := gen_random_uuid();  v_pb uuid := gen_random_uuid();
  v_adm   uuid;
  v_proc  int;
  v_arr   text[];
  v_res   jsonb;
  v_msg   text;
  v_c1    bigint;  v_c2 bigint;  v_c3 bigint;  v_c4 bigint;
  v_has_bib boolean := false;  v_has_txt boolean := false;
  v_has_quota boolean := false;  v_cq bigint := 0;
  v_has_auth boolean := false;  v_ca bigint := 0;  v_sa uuid := gen_random_uuid();
  v_url_shared text := 'https://prueba.invalid/gifs/cx-compartido.gif';
  v_url_mine   text := 'https://prueba.invalid/gifs/cx-solo-mio.gif';
  v_url_b_only text := 'https://prueba.invalid/gifs/cx-solo-de-b.gif';
begin
  -- ── 1-3: instalación y permisos (solo lectura) ─────────────────────────────────────────────────────────────────────────────
  select count(*) into v_proc
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname in ('delete_my_account', 'files_shared_with_others');
  v_rows := pg_temp.cx_add(v_rows, 1, 'funciones instaladas (deben ser 2)', v_proc::text);
  v_rows := pg_temp.cx_add(v_rows, 2, 'las cuentas sin sesión (anon) NO pueden llamarlas',
    case when v_proc = 2
          and not has_function_privilege('anon', 'public.delete_my_account()', 'execute')
          and not has_function_privilege('anon', 'public.files_shared_with_others()', 'execute') then 'ok' else 'NO' end);
  v_rows := pg_temp.cx_add(v_rows, 3, 'las cuentas con sesión (authenticated) SÍ pueden',
    case when v_proc = 2
          and has_function_privilege('authenticated', 'public.delete_my_account()', 'execute')
          and has_function_privilege('authenticated', 'public.files_shared_with_others()', 'execute') then 'ok' else 'NO' end);
  if v_proc <> 2 then
    v_rows := pg_temp.cx_add(v_rows, 4, 'prueba de borrado', 'no se hace: falta ejecutar el paso 1');
    return query select (x ->> 'n')::int, x ->> 'c', x ->> 'r' from jsonb_array_elements(v_rows) x order by 1;
    return;
  end if;

  select a.id into v_adm from public.authors a where a.username = 'admin' and a.role = 'admin' limit 1;
  v_has_bib := exists (select 1 from public.biblioteca);
  v_has_txt := exists (select 1 from public.panel_texts);

  -- ── 4-12: prueba de verdad, en un bloque que se deshace entero al final ───────────────────────────────────────────────────
  begin
    -- Usuarios de acceso de juguete (como en un alta normal: con el nombre en los metadatos, por si hay disparador que cree el perfil)
    insert into auth.users (id, email, raw_user_meta_data) values
      (v_a, 'cx-prueba-a@invalid.example', '{"username":"cxprueba_a","role":"author"}'::jsonb),
      (v_b, 'cx-prueba-b@invalid.example', '{"username":"cxprueba_b","role":"author"}'::jsonb);
    -- Perfil: si el disparador ya lo creó, se deja; si no, se crea
    if not exists (select 1 from public.authors where id = v_a) then
      perform pg_temp.cx_ins('authors', jsonb_build_object('id', v_a, 'username', 'cxprueba_a', 'email', 'cx-prueba-a@invalid.example', 'role', 'author'));
    end if;
    if not exists (select 1 from public.authors where id = v_b) then
      perform pg_temp.cx_ins('authors', jsonb_build_object('id', v_b, 'username', 'cxprueba_b', 'email', 'cx-prueba-b@invalid.example', 'role', 'author'));
    end if;
    -- Obras y hojas (siempre sin publicar)
    perform pg_temp.cx_ins('works', jsonb_build_object('id', v_wa, 'author_id', v_a, 'title', 'cx prueba A', 'published', false, 'pending_review', false, 'cover_url', null));
    perform pg_temp.cx_ins('works', jsonb_build_object('id', v_wb, 'author_id', v_b, 'title', 'cx prueba B', 'published', false, 'pending_review', false, 'cover_url', null));
    perform pg_temp.cx_ins('panels', jsonb_build_object('id', v_pa, 'work_id', v_wa, 'nav', null));
    perform pg_temp.cx_ins('panels', jsonb_build_object('id', v_pb, 'work_id', v_wb, 'nav', null));
    -- Capas: A tiene dos GIF (uno lo usa también B, el otro solo A); B tiene dos (el compartido y uno que solo usa B)
    perform pg_temp.cx_ins('panel_layers', jsonb_build_object('id', gen_random_uuid(), 'panel_id', v_pa, 'layer_order', 0, 'layer_type', 'gif',
                                                              'layer_data', 'x', 'gif_url', v_url_shared, 'anim_url', null));
    perform pg_temp.cx_ins('panel_layers', jsonb_build_object('id', gen_random_uuid(), 'panel_id', v_pa, 'layer_order', 1, 'layer_type', 'gif',
                                                              'layer_data', 'x', 'gif_url', v_url_mine, 'anim_url', null));
    perform pg_temp.cx_ins('panel_layers', jsonb_build_object('id', gen_random_uuid(), 'panel_id', v_pb, 'layer_order', 0, 'layer_type', 'gif',
                                                              'layer_data', 'x', 'gif_url', v_url_shared, 'anim_url', null));
    perform pg_temp.cx_ins('panel_layers', jsonb_build_object('id', gen_random_uuid(), 'panel_id', v_pb, 'layer_order', 1, 'layer_type', 'gif',
                                                              'layer_data', 'x', 'gif_url', v_url_b_only, 'anim_url', null));
    if v_has_txt then
      perform pg_temp.cx_ins('panel_texts', jsonb_build_object('id', gen_random_uuid(), 'panel_id', v_pa));
    end if;
    if v_has_bib then
      perform pg_temp.cx_ins('biblioteca', jsonb_build_object('id', gen_random_uuid()::text, 'author_id', v_a, 'folder_id', v_wa::text || '::cx', 'anim_url', null));
    end if;

    -- Identidad, sesión y clave de renovación de la cuenta A (como una cuenta real): deben caer con ella. Si esta base las guarda de otra forma, se salta.
    begin
      insert into auth.identities (provider_id, user_id, identity_data, provider)
        values (v_a::text, v_a, jsonb_build_object('sub', v_a::text, 'email', 'cx-prueba-a@invalid.example'), 'email');
      insert into auth.sessions (id, user_id) values (v_sa, v_a);
      insert into auth.refresh_tokens (token, user_id, revoked, session_id) values ('cx-prueba-' || v_a::text, v_a::text, false, v_sa);
      v_has_auth := true;
    exception when others then
      v_has_auth := false;
    end;

    -- Cuota concedida de la cuenta A (si existe la tabla de la v42.85): debe caer en cascada con su perfil
    if to_regclass('public.storage_quotas') is not null then
      execute 'insert into public.storage_quotas (user_id, quota_mb) values ($1, 1)' using v_a;
      v_has_quota := true;
    end if;

    -- Como la cuenta A: ¿ve lo que usa B (el GIF compartido y el que solo usa B), y no lo que solo usa A? (se miran solo las direcciones de
    -- juguete: la función devuelve también lo que usan las cuentas reales, que aquí no se toca ni se enseña)
    execute 'set local role authenticated';
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    v_arr := array(select u from unnest(public.files_shared_with_others()) u where u like 'https://prueba.invalid/%' order by u collate "C");
    execute 'reset role';
    v_rows := pg_temp.cx_add(v_rows, 4, 'cuenta A: archivos que usa otra cuenta (debe ser el compartido y el que solo usa B)',
      case when v_arr = array[v_url_shared, v_url_b_only] then 'ok' else 'NO → ' || coalesce(v_arr::text, 'null') end);

    -- Como la cuenta B: igual, desde el otro lado (el compartido y el que solo usa A)
    execute 'set local role authenticated';
    perform set_config('request.jwt.claims', json_build_object('sub', v_b, 'role', 'authenticated')::text, true);
    v_arr := array(select u from unnest(public.files_shared_with_others()) u where u like 'https://prueba.invalid/%' order by u collate "C");
    execute 'reset role';
    v_rows := pg_temp.cx_add(v_rows, 5, 'cuenta B: ve lo mismo desde el otro lado (el compartido y el que solo usa A)',
      case when v_arr = array[v_url_shared, v_url_mine] then 'ok' else 'NO → ' || coalesce(v_arr::text, 'null') end);

    -- Borrar la cuenta A (como A)
    execute 'set local role authenticated';
    perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    v_res := public.delete_my_account();
    execute 'reset role';
    v_rows := pg_temp.cx_add(v_rows, 6, 'borrar la cuenta A: filas borradas (obras/hojas/capas/textos/biblioteca)',
      coalesce((v_res ->> 'works') || '/' || (v_res ->> 'panels') || '/' || (v_res ->> 'layers') || '/' || (v_res ->> 'texts') || '/' || (v_res ->> 'library'), 'sin respuesta'));
    v_rows := pg_temp.cx_add(v_rows, 7, 'ese resultado es el esperado (1/1/2/' || case when v_has_txt then '1' else '0' end || '/' || case when v_has_bib then '1' else '0' end || ')',
      case when (v_res ->> 'works') = '1' and (v_res ->> 'panels') = '1' and (v_res ->> 'layers') = '2'
                and (v_res ->> 'texts') = (case when v_has_txt then '1' else '0' end)
                and (v_res ->> 'library') = (case when v_has_bib then '1' else '0' end) then 'ok' else 'NO' end);

    -- No queda nada de A…
    select (select count(*) from public.authors where id = v_a) + (select count(*) from auth.users where id = v_a)
         + (select count(*) from public.works where id = v_wa) + (select count(*) from public.panels where id = v_pa)
         + (select count(*) from public.panel_layers where panel_id = v_pa)
         + (select count(*) from public.biblioteca where author_id = v_a) into v_c1;
    if v_has_quota then
      execute 'select count(*) from public.storage_quotas where user_id = $1' into v_cq using v_a;
      v_c1 := v_c1 + v_cq;
    end if;
    if v_has_auth then
      select (select count(*) from auth.identities where user_id = v_a) + (select count(*) from auth.sessions where user_id = v_a)
           + (select count(*) from auth.refresh_tokens where session_id = v_sa) into v_ca;
      v_c1 := v_c1 + v_ca;
    end if;
    v_rows := pg_temp.cx_add(v_rows, 8, 'de la cuenta A no queda nada (perfil, usuario de acceso, obra, hoja, capas, biblioteca, cuota concedida'
                                         || case when v_has_auth then ', identidad, sesión y clave de renovación' else '' end || ')',
      case when v_c1 = 0 then 'ok' else 'NO → quedan ' || v_c1 end);
    -- …y la cuenta B sigue entera
    select (select count(*) from public.authors where id = v_b) + (select count(*) from auth.users where id = v_b)
         + (select count(*) from public.works where id = v_wb) + (select count(*) from public.panels where id = v_pb)
         + (select count(*) from public.panel_layers where panel_id = v_pb) into v_c2;
    v_rows := pg_temp.cx_add(v_rows, 9, 'la cuenta B sigue entera (6 filas: perfil, usuario, obra, hoja, 2 capas)',
      case when v_c2 = 6 then 'ok' else 'NO → ' || v_c2 end);

    -- Una cuenta administradora no se puede borrar (se usa la real: la función para antes de tocar nada)
    if v_adm is null then
      v_rows := pg_temp.cx_add(v_rows, 10, 'una cuenta administradora no se puede borrar', 'no se prueba: no hay cuenta «admin»');
    else
      begin
        execute 'set local role authenticated';
        perform set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
        perform public.delete_my_account();
        execute 'reset role';
        v_rows := pg_temp.cx_add(v_rows, 10, 'una cuenta administradora no se puede borrar', 'NO → la dejó borrar');
        raise exception 'cx_rollback' using errcode = 'P0777';   -- (por si acaso: esto se deshace)
      exception when others then
        get stacked diagnostics v_msg = message_text;
        v_rows := pg_temp.cx_add(v_rows, 10, 'una cuenta administradora no se puede borrar',
          case when v_msg = 'admin_account' then 'ok' else 'NO → ' || v_msg end);
      end;
      execute 'reset role';
      v_rows := pg_temp.cx_add(v_rows, 11, 'la cuenta «admin» sigue ahí',
        case when exists (select 1 from public.authors where id = v_adm) and exists (select 1 from auth.users where id = v_adm) then 'ok' else 'NO' end);
    end if;

    -- Sin sesión no se borra nada
    begin
      execute 'set local role authenticated';
      perform set_config('request.jwt.claims', '', true);
      perform public.delete_my_account();
      execute 'reset role';
      v_rows := pg_temp.cx_add(v_rows, 12, 'sin sesión no se borra nada', 'NO → no dio error');
      raise exception 'cx_rollback' using errcode = 'P0777';
    exception when others then
      get stacked diagnostics v_msg = message_text;
      v_rows := pg_temp.cx_add(v_rows, 12, 'sin sesión no se borra nada', case when v_msg = 'not_authenticated' then 'ok' else 'NO → ' || v_msg end);
    end;
    execute 'reset role';

    raise exception 'cx_rollback' using errcode = 'P0777';     -- deshace TODO lo de este bloque (cuentas de juguete incluidas)
  exception
    when sqlstate 'P0777' then null;
    when others then
      get stacked diagnostics v_msg = message_text;
      v_rows := pg_temp.cx_add(v_rows, 13, 'la prueba se ha parado por un error (dime este texto)', v_msg);
  end;
  execute 'reset role';

  -- Comprobar que de verdad se deshizo todo
  select (select count(*) from public.authors where id in (v_a, v_b)) + (select count(*) from auth.users where id in (v_a, v_b))
       + (select count(*) from public.works where id in (v_wa, v_wb))
       + (select count(*) from auth.identities where user_id in (v_a, v_b)) + (select count(*) from auth.sessions where user_id in (v_a, v_b)) into v_c4;
  v_rows := pg_temp.cx_add(v_rows, 14, 'al terminar no queda ninguna cuenta ni obra de juguete', case when v_c4 = 0 then 'ok' else 'NO → quedan ' || v_c4 end);

  return query select (x ->> 'n')::int, x ->> 'c', x ->> 'r' from jsonb_array_elements(v_rows) x order by 1;
end
$f$;

select * from pg_temp.cx_prueba() order by n;
