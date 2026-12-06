-- ====================================================================================================================
-- v42.87 · Eliminar mi cuenta de verdad · PASO 1 de 2 — instalar (2 funciones + permisos)
-- Supabase → SQL Editor → New query → pega TODO → Run. Debe decir «Success. No rows returned». Cópiame el resultado.
-- · Si avisa de consulta «destructiva» (por el create or replace, o por los delete que llevan dentro las funciones): es un falso aviso;
--   solo se CREAN las dos funciones, no se ejecuta ninguna y no se borra ni se cambia nada de lo que ya existe.
-- · Se puede repetir sin problema. Esto SOLO instala las funciones: no borra ninguna cuenta (nadie las llama hasta subir la v42.87).
-- · public.files_shared_with_others() → direcciones de GIF/APNG (capas y bibliotecas) que usa alguna OTRA cuenta, las use también quien
--                                        llama o no. El Worker las consulta antes de borrar los archivos de una cuenta: esas no se tocan
--                                        (borrarlas rompería la obra de la otra persona; un archivo de más solo ocupa sitio).
-- · public.delete_my_account()        → borra TODO lo de la cuenta de quien llama, en una sola operación (o se borra todo o nada):
--                                        textos, capas, hojas, obras, biblioteca, perfil y usuario de acceso (auth.users, y con él sus
--                                        sesiones). Las cuentas administradoras NO se pueden borrar así. Devuelve cuántas filas borró.
-- · Los archivos de R2 los borra el Worker (POST /account/purge) ANTES de llamar a esta función: después ya no hay sesión.
-- DESHACER: sql/v42_87_borrar_cuenta_0_deshacer.sql
-- ====================================================================================================================

-- 1) Archivos que usa alguna OTRA cuenta (capas con GIF/APNG y bibliotecas), los use también quien llama o no
create or replace function public.files_shared_with_others()
returns text[]
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(array_agg(o.u order by o.u), '{}'::text[])
    from (
      select l.gif_url as u
        from public.works w
        join public.panels p on p.work_id = w.id
        join public.panel_layers l on l.panel_id = p.id
       where w.author_id is distinct from auth.uid() and l.gif_url is not null
      union
      select l.anim_url
        from public.works w
        join public.panels p on p.work_id = w.id
        join public.panel_layers l on l.panel_id = p.id
       where w.author_id is distinct from auth.uid() and l.anim_url is not null
      union
      select b.anim_url from public.biblioteca b where b.author_id is distinct from auth.uid() and b.anim_url is not null
    ) o
   where auth.uid() is not null;
$fn$;

-- 2) Borrar la cuenta de quien llama
create or replace function public.delete_my_account()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  v_uid    uuid := auth.uid();
  v_role   text;
  v_texts  bigint := 0;
  v_layers bigint := 0;
  v_panels bigint := 0;
  v_works  bigint := 0;
  v_lib    bigint := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select a.role into v_role from public.authors a where a.id = v_uid;
  -- Las cuentas administradoras no se borran desde la app (un toque por error dejaría la web sin administración)
  if v_role = 'admin' then
    raise exception 'admin_account' using errcode = '42501';
  end if;

  -- Mismo orden que al borrar una obra desde la app: textos → capas → hojas → obras (y la biblioteca)
  delete from public.panel_texts t
        using public.panels p, public.works w
        where t.panel_id = p.id and p.work_id = w.id and w.author_id = v_uid;
  get diagnostics v_texts = row_count;
  delete from public.panel_layers l
        using public.panels p, public.works w
        where l.panel_id = p.id and p.work_id = w.id and w.author_id = v_uid;
  get diagnostics v_layers = row_count;
  delete from public.panels p
        using public.works w
        where p.work_id = w.id and w.author_id = v_uid;
  get diagnostics v_panels = row_count;
  delete from public.works w where w.author_id = v_uid;
  get diagnostics v_works = row_count;
  delete from public.biblioteca b where b.author_id = v_uid;
  get diagnostics v_lib = row_count;

  -- Perfil (su cuota concedida cae en cascada) y usuario de acceso (sus sesiones y claves de renovación caen con él)
  delete from public.authors a where a.id = v_uid;
  delete from auth.users u where u.id = v_uid;

  return jsonb_build_object('works', v_works, 'panels', v_panels, 'layers', v_layers, 'texts', v_texts, 'library', v_lib);
end
$fn$;

do $$
begin
  revoke all on function public.files_shared_with_others() from public, anon;
  grant execute on function public.files_shared_with_others() to authenticated;
  revoke all on function public.delete_my_account() from public, anon;
  grant execute on function public.delete_my_account() to authenticated;
  perform pg_notify('pgrst', 'reload schema');      -- que la API las vea ya, sin esperar
end $$;
-- fin del paso 1
