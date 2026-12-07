-- ====================================================================================================================
-- v42.88 · Limpieza de archivos huérfanos de R2 · PASO 1 de 2 — instalar (1 función + permisos)
-- Supabase → SQL Editor → New query → pega TODO → Run. Debe decir «Success. No rows returned». Cópiame el resultado.
-- · Si avisa de consulta «destructiva» (por el create or replace): es un falso aviso; solo se CREA una función, no se ejecuta
--   y no se borra ni se cambia nada de lo que ya existe.
-- · Se puede repetir sin problema. Esto SOLO instala la función: nadie la llama hasta desplegar el Worker 2026-12-07 y subir la v42.88.
-- · public.admin_referenced_files() → qué archivos de R2 siguen usando las obras y bibliotecas (solo lo puede pedir la cuenta «admin»,
--                                      la principal). Devuelve un JSON con tres listas:
--                                        blobs : huellas (SHA-256) de las capas pesadas que citan capas de obras o de bibliotecas
--                                                (referencias «r2:<huella>:<bytes>»)
--                                        urls  : direcciones de archivos citadas por capas (GIF y APNG), bibliotecas (APNG), portadas
--                                                de obras, miniaturas de hojas y avatares
--                                        works : identificadores de TODAS las obras (una portada «thumb_<obra>.jpg» solo es huérfana
--                                                si su obra ya no existe)
--                                      El Worker la usa para saber qué archivos de R2 ya no usa NADIE. No borra nada: solo lee.
-- DESHACER: sql/v42_88_huerfanos_0_deshacer.sql
-- ====================================================================================================================

create or replace function public.admin_referenced_files()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_blobs jsonb;
  v_urls  jsonb;
  v_works jsonb;
begin
  if not public.is_main_admin() then
    raise exception 'Solo la cuenta administradora principal puede usar esta función' using errcode = '42501';
  end if;

  -- Capas pesadas: layer_data = «r2:<64 hex>:<bytes>» (con el «case» la comprobación de forma solo se evalúa en textos cortos:
  -- así no se recorren los megas de una capa normal)
  select coalesce(jsonb_agg(t.sha order by t.sha), '[]'::jsonb) into v_blobs
    from (
      select substr(l.layer_data, 4, 64) as sha
        from public.panel_layers l
       where case when octet_length(l.layer_data) < 128 then l.layer_data ~ '^r2:[0-9a-f]{64}:[0-9]+$' else false end
      union
      select substr(b.layer_data, 4, 64)
        from public.biblioteca b
       where case when octet_length(b.layer_data) < 128 then b.layer_data ~ '^r2:[0-9a-f]{64}:[0-9]+$' else false end
    ) t;

  -- Direcciones de archivos (GIF/APNG de capas y bibliotecas, portadas, avatares y miniaturas que fueran direcciones y no datos). Las columnas vacías
  -- no cuentan: «authors.avatar_url» vale '' de serie, y un texto vacío no es ninguna dirección
  select coalesce(jsonb_agg(t.u order by t.u), '[]'::jsonb) into v_urls
    from (
      select l.gif_url as u from public.panel_layers l where coalesce(l.gif_url, '') <> ''
      union
      select l.anim_url from public.panel_layers l where coalesce(l.anim_url, '') <> ''
      union
      select b.anim_url from public.biblioteca b where coalesce(b.anim_url, '') <> ''
      union
      select w.cover_url from public.works w where coalesce(w.cover_url, '') <> ''
      union
      select a.avatar_url from public.authors a where coalesce(a.avatar_url, '') <> ''
      union
      select p.data_url from public.panels p where left(p.data_url, 4) = 'http'
    ) t;

  select coalesce(jsonb_agg(w.id::text order by w.id::text), '[]'::jsonb) into v_works from public.works w;

  return jsonb_build_object('blobs', v_blobs, 'urls', v_urls, 'works', v_works);
end
$fn$;

do $$
begin
  revoke all on function public.admin_referenced_files() from public, anon;
  grant execute on function public.admin_referenced_files() to authenticated;
  perform pg_notify('pgrst', 'reload schema');      -- que la API la vea ya, sin esperar
end $$;
-- fin del paso 1
