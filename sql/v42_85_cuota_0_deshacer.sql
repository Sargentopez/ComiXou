-- ====================================================================================================================
-- v42.85 · Quitar la cuota de almacenamiento por cuenta de Supabase · UN solo paso
-- Supabase → SQL Editor → New query → pega TODO → Run. Debe devolver una fila: quedan = 0. Cópiame el resultado.
-- · Si avisa de consulta «destructiva» (por el drop): es lo que se pretende. Borra SOLO la tabla de cuotas concedidas
--   (storage_quotas: las ampliaciones que hayas puesto) y las 4 funciones de este paso. Obras, capas y cuentas no se tocan.
-- · Después de esto el Worker vuelve a usar la cuota de serie para todas las cuentas y solo cuenta los archivos que él mismo sube.
-- · Se puede repetir sin problema (drop … if exists).
-- ====================================================================================================================

drop function if exists public.admin_set_quota(uuid, integer, text);
drop function if exists public.admin_storage_blobs();
drop function if exists public.storage_blob_bytes();
drop table if exists public.storage_quotas;
drop function if exists public.is_main_admin();

select pg_notify('pgrst', 'reload schema');      -- que la API deje de ofrecerlas ya, sin esperar

select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('is_main_admin', 'storage_blob_bytes', 'admin_storage_blobs', 'admin_set_quota'))
     + (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relname = 'storage_quotas') as quedan;
