-- ====================================================================================================================
-- v42.85 · Cuota de almacenamiento online por cuenta · PASO 2 de 2 — comprobación (solo LEE; no cambia nada)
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
   where n.nspname = 'public' and p.proname in ('is_main_admin', 'storage_blob_bytes', 'admin_storage_blobs', 'admin_set_quota')
),
blobs as (
  select b.user_id, b.blob_bytes, b.blob_count
    from s, public.admin_storage_blobs() b
   where s.v is not null
)
select * from (
  select 1 as n, 'tabla storage_quotas' as comprobacion,
         case when to_regclass('public.storage_quotas') is not null then 'ok' else 'FALTA' end as resultado
  union all
  select 2, 'RLS activada en la tabla',
         case when (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.storage_quotas')) then 'ok' else 'NO' end
  union all
  select 3, 'políticas de la tabla (debe haber 1: lectura)',
         (select count(*)::text from pg_policies where schemaname = 'public' and tablename = 'storage_quotas')
  union all
  select 4, 'funciones instaladas (deben ser 4)', (select count(*)::text from f)
  union all
  select 5, 'las cuentas sin sesión (anon) NO pueden usar ninguna de las 4',
         case when (select count(*) from f where has_function_privilege('anon', f.oid, 'execute')) = 0 then 'ok' else 'NO' end
  union all
  select 6, 'las cuentas con sesión (authenticated) pueden llamar a las 4',
         case when (select count(*) from f where has_function_privilege('authenticated', f.oid, 'execute')) = 4 then 'ok' else 'NO' end
  union all
  select 7, 'nadie puede escribir directamente en la tabla (solo admin_set_quota)',
         case when has_table_privilege('authenticated', 'public.storage_quotas', 'insert')
                or has_table_privilege('authenticated', 'public.storage_quotas', 'update')
                or has_table_privilege('authenticated', 'public.storage_quotas', 'delete')
                or has_table_privilege('anon', 'public.storage_quotas', 'select') then 'NO' else 'ok' end
  union all
  select 8, 'is_main_admin() como «admin»', (select (select public.is_main_admin())::text from s where s.v is not null)
  union all
  select 9, 'cuentas con capas pesadas en R2 / MB que usan ahora',
         (select count(*)::text || ' cuentas · ' || coalesce(round(sum(blob_bytes) / 1048576.0, 1), 0)::text || ' MB' from blobs)
) x
order by n;
