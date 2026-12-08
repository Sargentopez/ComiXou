-- ====================================================================================================================
-- v42.92 · Quitar el tamaño máximo de obra editable de Supabase · UN solo paso
-- Supabase → SQL Editor → New query → pega TODO → Run. Debe devolver una fila: quedan = 0. Cópiame el resultado.
-- · Si avisa de consulta «destructiva» (por el drop): es lo que se pretende. Borra SOLO las dos tablas de este paso (el máximo general y los
--   máximos propios que hayas puesto) y sus 3 funciones. Obras, capas, cuentas y las cuotas de la v42.85 no se tocan.
-- · Después de esto la app vuelve a los 60 MB de serie para todas las cuentas (la app v42.92 sigue funcionando: si no encuentra la función,
--   usa 60 MB y el panel de administración avisa de que falta el SQL).
-- · Se puede repetir sin problema (drop … if exists).
-- ====================================================================================================================

drop function if exists public.admin_set_work_limit_default(integer);
drop function if exists public.admin_set_work_limit(uuid, integer, text);
drop function if exists public.my_work_limit_mb();
drop table if exists public.work_size_limits;
drop table if exists public.work_size_default;

select pg_notify('pgrst', 'reload schema');      -- que la API deje de ofrecerlas ya, sin esperar

select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('my_work_limit_mb', 'admin_set_work_limit', 'admin_set_work_limit_default'))
     + (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relname in ('work_size_default', 'work_size_limits')) as quedan;
