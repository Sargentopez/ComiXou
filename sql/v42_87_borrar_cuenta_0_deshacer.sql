-- ====================================================================================================================
-- v42.87 · Eliminar mi cuenta de verdad · DESHACER (quita las 2 funciones del paso 1)
-- Solo si hiciera falta volver atrás. No toca ninguna cuenta ni ningún dato. Se puede repetir sin problema.
-- Sin estas funciones, «Eliminar mi cuenta» (v42.87) avisa de que no puede completarse y NO borra nada: el Worker comprueba
-- files_shared_with_others() antes de tocar un solo archivo.
-- ====================================================================================================================
drop function if exists public.delete_my_account();
drop function if exists public.files_shared_with_others();

do $$ begin perform pg_notify('pgrst', 'reload schema'); end $$;

select count(*) as quedan
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('delete_my_account', 'files_shared_with_others');
