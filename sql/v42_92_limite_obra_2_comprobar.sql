-- ====================================================================================================================
-- v42.92 · Tamaño máximo de obra que se puede subir a la nube · PASO 2 de 2 — comprobación (solo LEE; no cambia nada)
-- Supabase → SQL Editor → New query → pega TODO → Run. COPIA AQUÍ EL RESULTADO (una tabla pequeña).
-- Se hace pasar por la cuenta «admin» y comprueba que está todo instalado y con los permisos bien. Requiere haber ejecutado el paso 1.
-- ====================================================================================================================

with s as (
  select set_config('request.jwt.claims',
                    json_build_object('sub', (select id from public.authors where username = 'admin' and role = 'admin'), 'role', 'authenticated')::text,
                    true) as v
),
f as (
  select p.proname, p.oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('my_work_limit_mb', 'admin_set_work_limit', 'admin_set_work_limit_default')
)
select * from (
  select 1 as n, 'tablas work_size_default y work_size_limits' as comprobacion,
         case when to_regclass('public.work_size_default') is not null and to_regclass('public.work_size_limits') is not null then 'ok' else 'FALTA' end as resultado
  union all
  select 2, 'RLS activada en las dos tablas',
         case when (select count(*) from pg_class c where c.oid in (to_regclass('public.work_size_default'), to_regclass('public.work_size_limits')) and c.relrowsecurity) = 2 then 'ok' else 'NO' end
  union all
  select 3, 'políticas de las tablas (debe haber 2: una de lectura por tabla)',
         (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('work_size_default', 'work_size_limits'))
  union all
  select 4, 'funciones instaladas (deben ser 3)', (select count(*)::text from f)
  union all
  select 5, 'las cuentas sin sesión (anon) NO pueden usar ninguna de las 3',
         case when (select count(*) from f where has_function_privilege('anon', f.oid, 'execute')) = 0 then 'ok' else 'NO' end
  union all
  select 6, 'las cuentas con sesión (authenticated) pueden llamar a las 3',
         case when (select count(*) from f where has_function_privilege('authenticated', f.oid, 'execute')) = 3 then 'ok' else 'NO' end
  union all
  select 7, 'nadie puede escribir directamente en las tablas (solo las funciones admin_set_work_limit*)',
         case when has_table_privilege('authenticated', 'public.work_size_default', 'insert')
                or has_table_privilege('authenticated', 'public.work_size_default', 'update')
                or has_table_privilege('authenticated', 'public.work_size_default', 'delete')
                or has_table_privilege('authenticated', 'public.work_size_limits', 'insert')
                or has_table_privilege('authenticated', 'public.work_size_limits', 'update')
                or has_table_privilege('authenticated', 'public.work_size_limits', 'delete')
                or has_table_privilege('anon', 'public.work_size_default', 'select')
                or has_table_privilege('anon', 'public.work_size_limits', 'select') then 'NO' else 'ok' end
  union all
  select 8, 'is_main_admin() como «admin»', (select (select public.is_main_admin())::text from s where s.v is not null)
  union all
  select 9, 'máximo general ahora (MB; «60 de serie» si no se ha tocado)',
         coalesce((select max_mb::text from public.work_size_default), '60 de serie')
  union all
  select 10, 'cuentas con máximo propio ahora', (select count(*)::text from public.work_size_limits)
  union all
  select 11, 'my_work_limit_mb() como «admin» (MB)', (select (select public.my_work_limit_mb())::text from s where s.v is not null)
) x
order by n;
