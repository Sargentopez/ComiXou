-- ====================================================================================================================
-- v42.88 · Limpieza de archivos huérfanos de R2 · COMPROBACIÓN EXTRA — ¿la lista de «citados» se deja algún uso? (solo LEE; no cambia nada)
-- Supabase → SQL Editor → New query → pega TODO → Run. COPIA AQUÍ EL RESULTADO (una tabla de unas pocas filas).
-- Para qué: la limpieza solo borra con seguridad si la lista de «archivos citados» (public.admin_referenced_files) recoge TODOS los sitios de
-- la base que usan archivos de R2. Esta comprobación no se fía de esa lista: recorre TODAS las columnas de TODAS las tablas de «public» y dice
-- dónde aparece una capa pesada («r2:<huella>») o una dirección de archivo (…/anims/, …/gifs/, …/covers/, …/blobs/).
-- Cómo leerla: cada fila es una columna donde hay algo. Las que la lista de citados ya mira salen con «ok». Si alguna sale con REVISAR,
-- pégamela: quiere decir que hay archivos EN USO que la limpieza vería como huérfanos (y no se debe borrar hasta arreglarlo).
-- En las 8 columnas que la lista sí mira, avisa también si hay valores escritos de otra forma que ella no entendería (una huella en
-- mayúsculas o recortada, una capa pesada con texto alrededor, una ruta suelta tipo «gifs/abc.gif» en vez de una dirección completa).
-- No enseña ningún contenido (solo cuántas filas), no crea nada y no cambia nada. Tarda unos segundos. Se puede repetir.
-- Si avisa de algo por usar «query_to_xml»: es un falso aviso (solo cuenta filas).
-- ====================================================================================================================

with conocidas(tabla, columna, tipo) as (
  -- las columnas que public.admin_referenced_files() ya mira («r2» = capa pesada «r2:<huella>:<bytes>»; «url» = dirección de archivo)
  values
    ('panel_layers', 'layer_data', 'r2'),
    ('biblioteca',   'layer_data', 'r2'),
    ('panel_layers', 'gif_url',    'url'),
    ('panel_layers', 'anim_url',   'url'),
    ('biblioteca',   'anim_url',   'url'),
    ('works',        'cover_url',  'url'),
    ('authors',      'avatar_url', 'url'),
    ('panels',       'data_url',   'url')
),
cols as (
  select ic.table_name::text as t, ic.column_name::text as c, k.tipo
    from information_schema.columns ic
    join information_schema.tables it on it.table_schema = ic.table_schema and it.table_name = ic.table_name
    left join conocidas k on k.tabla = ic.table_name::text and k.columna = ic.column_name::text
   where ic.table_schema = 'public' and it.table_type = 'BASE TABLE'
),
res as materialized (
  -- una sola pasada por columna, con cuatro cuentas:
  --   r2        filas con algo que parece una huella de capa pesada «r2:<hex>» (mayúsculas o minúsculas, 20 o más cifras) en cualquier parte
  --   r2_raro   …de ellas, las que NO son exactamente «r2:<64 hex en minúscula>:<bytes>» de menos de 128 bytes (la forma que entiende la lista)
  --   url       filas con una dirección de archivo de R2 (una carpeta de archivos tras el servidor)
  --   url_raro  valores con otro formato. En las columnas de direcciones que la lista mira (tipo «url»): cualquier valor que nombre una carpeta
  --             de R2 y no sea una dirección entera (ni una imagen «data:»/«blob:»), p. ej. «gifs/abc.gif». En el resto de columnas: una
  --             dirección de R2 que no está sola en el valor.
  select t, c, tipo,
         query_to_xml(format(
           'select count(*) filter (where %2$I::text ilike %3$L and %2$I::text ~* %4$L) as r2, '
           'count(*) filter (where %2$I::text ilike %3$L and %2$I::text ~* %4$L and not (octet_length(%2$I::text) < 128 and %2$I::text ~ %5$L)) as r2_raro, '
           'count(*) filter (where %2$I::text like %6$L and %2$I::text ~ %7$L) as url, '
           'count(*) filter (where case when %8$s '
           'then (%2$I::text ~ %9$L and %2$I::text !~ %10$L and %2$I::text !~ %11$L) '
           'else (%2$I::text like %6$L and %2$I::text ~ %7$L and %2$I::text !~ %10$L) end) as url_raro '
           'from public.%1$I',
           t, c,
           '%r2:%',
           'r2:[0-9a-f]{20}',
           '^r2:[0-9a-f]{64}:[0-9]+$',
           '%://%',
           'https?://[^/[:space:]]+/(anims|gifs|covers|blobs)/',
           case when tipo is not distinct from 'url' then 'true' else 'false' end,
           '(^|[^A-Za-z0-9_-])(anims|gifs|covers|blobs)/[0-9A-Za-z_-]',
           '^https?://[^[:space:]]+$',
           '^(data|blob):'), false, true, '') as x
    from cols
),
cnt as (
  select t, c, tipo,
         (xpath('/row/r2/text()', x))[1]::text::bigint as r2,
         (xpath('/row/r2_raro/text()', x))[1]::text::bigint as r2_raro,
         (xpath('/row/url/text()', x))[1]::text::bigint as url,
         (xpath('/row/url_raro/text()', x))[1]::text::bigint as url_raro
    from res
)
select t as tabla,
       c as columna,
       r2 as filas_con_r2,
       r2_raro as r2_con_otro_formato,
       url as filas_con_direccion,
       url_raro as direccion_con_otro_formato,
       case
         when (r2 > 0 and tipo is distinct from 'r2') or (url > 0 and tipo is distinct from 'url')
           then 'REVISAR: la lista de citados no mira esta columna'
         when r2_raro > 0 or url_raro > 0
           then 'REVISAR: hay valores con otro formato que la lista no entiende'
         else 'ok: la lista de citados ya mira esta columna'
       end as veredicto
  from cnt
 where r2 > 0 or url > 0 or url_raro > 0
 order by 1, 2;
