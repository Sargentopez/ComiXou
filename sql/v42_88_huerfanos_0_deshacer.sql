-- ====================================================================================================================
-- v42.88 · Quitar la función de la limpieza de huérfanos de Supabase · UN solo paso
-- Supabase → SQL Editor → New query → pega TODO → Run. Debe devolver una fila: quedan = 0. Cópiame el resultado.
-- · Si avisa de consulta «destructiva» (por el drop): es lo que se pretende. Quita SOLO la función public.admin_referenced_files().
--   Obras, capas, bibliotecas y cuentas no se tocan.
-- · Después de esto el botón «Buscar huérfanos» del panel de administración dirá que falta la función y NO se borrará ningún archivo
--   (el Worker no borra nada si no puede preguntar qué archivos se usan).
-- · Se puede repetir sin problema (drop … if exists).
-- ====================================================================================================================

drop function if exists public.admin_referenced_files();

select pg_notify('pgrst', 'reload schema');      -- que la API deje de ofrecerla ya, sin esperar

select count(*) as quedan
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'admin_referenced_files';
