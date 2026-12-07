-- ====================================================================================================================
-- v42.88 · Limpieza de archivos huérfanos de R2 · PASO 2 de 2 — comprobación (solo LEE; no cambia nada)
-- Supabase → SQL Editor → New query → pega TODO → Run. COPIA AQUÍ EL RESULTADO (una tabla pequeña).
-- Se hace pasar por la cuenta «admin» y comprueba que la función está instalada, que solo ella puede usarla y cuántos archivos
-- cita la base ahora mismo. Requiere haber ejecutado el paso 1.
-- ====================================================================================================================

with s as (
  select set_config('request.jwt.claims',
                    json_build_object('sub', (select id from public.authors where username = 'admin' and role = 'admin'), 'role', 'authenticated')::text,
                    true) as v
),
f as (
  select p.oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'admin_referenced_files'
),
r as (
  select public.admin_referenced_files() as j from s where s.v is not null
)
select * from (
  select 1 as n, 'función instalada' as comprobacion,
         case when (select count(*) from f) = 1 then 'ok' else 'FALTA' end as resultado
  union all
  select 2, 'las cuentas sin sesión (anon) NO pueden usarla',
         case when (select count(*) from f where has_function_privilege('anon', f.oid, 'execute')) = 0 then 'ok' else 'NO' end
  union all
  select 3, 'las cuentas con sesión (authenticated) pueden llamarla (la función misma solo deja pasar a «admin»)',
         case when (select count(*) from f where has_function_privilege('authenticated', f.oid, 'execute')) = 1 then 'ok' else 'NO' end
  union all
  select 4, 'devuelve un JSON con las tres listas (blobs, urls, works)',
         (select case when jsonb_typeof(j->'blobs') = 'array' and jsonb_typeof(j->'urls') = 'array' and jsonb_typeof(j->'works') = 'array' then 'ok' else 'NO' end from r)
  union all
  select 5, 'capas pesadas distintas que citan las obras y bibliotecas',
         (select jsonb_array_length(j->'blobs')::text from r)
  union all
  select 6, 'direcciones de archivos distintas (GIF, APNG, portadas, avatares)',
         (select jsonb_array_length(j->'urls')::text from r)
  union all
  select 7, 'obras (deben ser las mismas que hay en «works»)',
         (select jsonb_array_length(j->'works')::text || ' / ' || (select count(*) from public.works)::text from r)
) x
order by n;
