-- Comxow · cuentas de prueba · PASO 1 de 2 · SOLO LECTURA (no cambia nada). Pégame la tabla que salga (Copy → CSV).
with
dest as (select 'albertobicho+pruebas@gmail.com'::text as correo, 'Pruebas'::text as usuario),
a as (select coalesce(u.id, p.id) as id, u.id is not null as en_auth, p.id is not null as en_perfil,
nullif(btrim(u.email), '') as e_auth, nullif(btrim(p.email), '') as e_perfil, p.username, p.role,
coalesce(u.created_at, p.created_at) as creada, u.email_confirmed_at as confirmada, u.last_sign_in_at as acceso
from auth.users u full outer join public.authors p on p.id = u.id),
b as (select a.*, coalesce(lower(e_auth), '') ~ '@(gmail|googlemail)\.com$' as g_auth, coalesce(lower(e_perfil), '') ~ '@(gmail|googlemail)\.com$' as g_perf,
e_auth is null and e_perfil is null as sin_correo,
e_auth is not null and e_perfil is not null and lower(e_auth) <> lower(e_perfil) as distintos from a),
c as (select b.*, case
when lower(coalesce(role, '')) = 'admin' then 'ADMIN (no se toca)'
when g_auth or g_perf then case when distintos and not (g_auth and g_perf) then 'REVISAR: el correo de Auth y el del perfil no coinciden' else 'REAL (gmail)' end
when sin_correo then 'REVISAR: sin correo'
when en_perfil and lower(coalesce(role, '')) not in ('user', 'author') then 'REVISAR: rol especial'
else 'FALSA (se fusionaría y se borraría)' end as clase from b),
cw as (select author_id as id, count(*) as n, count(*) filter (where published) as pub, count(*) filter (where pending_review) as pend
from public.works where author_id is not null group by author_id),
ch as (select w.author_id as id, count(distinct p.id) as hojas, count(l.id) as capas
from public.works w join public.panels p on p.work_id = w.id left join public.panel_layers l on l.panel_id = p.id
where w.author_id is not null group by w.author_id),
cb as (select author_id as id, count(*) as n from public.biblioteca group by author_id),
dd as (select d.correo, d.usuario, exists (select 1 from auth.users u where lower(u.email) = lower(d.correo)) as e1,
exists (select 1 from public.authors p where lower(p.email) = lower(d.correo)) as e2,
exists (select 1 from public.authors p where lower(p.username) = lower(d.usuario)) as e3 from dest d),
cand as (select id, username from c where clase like 'FALSA%'),
dst as (select c.id, c.username from c, dest d where lower(c.username) = lower(d.usuario) or lower(c.e_perfil) = lower(d.correo)),
pool as (select * from cand union select * from dst),
rep as (select w.title, count(*) as n, string_agg(p.username, ', ' order by p.username) as quienes
from public.works w join pool p on p.id = w.author_id group by w.title having count(*) > 1),
sin as (select w.author_name, count(*) as n, count(*) filter (where w.published) as pub, min(c.clase) as clase
from public.works w left join c on c.username = w.author_name where w.author_id is null group by w.author_name),
cols as (select table_name as tb, string_agg(column_name, ', ' order by ordinal_position) as cs from information_schema.columns
where table_schema = 'auth' and table_name in ('users', 'identities') and is_nullable = 'NO' and column_default is null and is_generated = 'NEVER' group by table_name),
inf(sec, ord, usuario, veredicto, detalle) as (
select '4 destino', '1', d.correo || ' / ' || d.usuario, case when e1 or e2 or e3 then 'YA EXISTE' else 'libre' end,
'correo en Auth: ' || case when e1 then 'YA EXISTE' else 'libre' end || '; en perfiles: ' || case when e2 then 'YA EXISTE' else 'libre' end
|| '; usuario (sin distinguir mayúsculas): ' || case when e3 then 'YA EXISTE' else 'libre' end from dd d
union all select '5 entorno', '1', 'pgcrypto', coalesce((select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto'), 'NO INSTALADA'),
'crypt visible: ' || (to_regprocedure('crypt(text,text)') is not null) || '; gen_salt visible: ' || (to_regprocedure('gen_salt(text,integer)') is not null)
union all select '5 entorno', '3' || tb, 'obligatorias sin valor por defecto: auth.' || tb, '', cs from cols
union all select '5 entorno', '4' || p.proname, 'función ' || p.proname, '', regexp_replace(pg_get_functiondef(p.oid), '\s+', ' ', 'g')
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('handle_new_user', 'username_exists')
union all select '6 claves ajenas', cl.oid::regclass::text || k.conname, cl.oid::regclass::text, 'apunta a ' || k.confrelid::regclass::text, pg_get_constraintdef(k.oid)
from pg_constraint k join pg_class cl on cl.oid = k.conrelid join pg_namespace n on n.oid = cl.relnamespace
where k.contype = 'f' and k.confrelid in (to_regclass('public.authors'), to_regclass('auth.users')) and n.nspname <> 'auth'
union all select '7 disparadores', g.tgrelid::regclass::text || g.tgname, g.tgrelid::regclass::text, g.tgname, pg_get_triggerdef(g.oid)
from pg_trigger g where not g.tgisinternal
and g.tgrelid in (to_regclass('auth.users'), to_regclass('public.authors'), to_regclass('public.works'), to_regclass('public.biblioteca'), to_regclass('public.storage_quotas'))),
t as (
select '1 cuentas' as seccion, c.id::text as id,
case when (c.g_auth or c.g_perf) and (c.clase like 'REAL%' or c.clase like 'ADMIN%')
then substr(coalesce(c.e_auth, c.e_perfil), 1, 2) || '***' || substr(coalesce(c.e_auth, c.e_perfil), position('@' in coalesce(c.e_auth, c.e_perfil)))
when c.distintos then c.e_auth || ' / ' || c.e_perfil else coalesce(c.e_auth, c.e_perfil, '(sin correo)') end as correo,
coalesce(c.username, '(sin perfil)') as usuario, coalesce(c.role, '') as rol, coalesce(cw.n, 0)::text as obras, coalesce(ch.hojas, 0)::text as hojas,
coalesce(ch.capas, 0)::text as capas, coalesce(cb.n, 0)::text as biblioteca, c.clase as veredicto,
'creada ' || coalesce(to_char(c.creada, 'YYYY-MM-DD'), '?') || '; último acceso ' || coalesce(to_char(c.acceso, 'YYYY-MM-DD'), 'nunca')
|| '; correo ' || case when c.confirmada is null then 'sin confirmar' else 'confirmado' end
|| case when not c.en_perfil then '; SOLO EN AUTH (sin perfil)' when not c.en_auth then '; SOLO PERFIL (sin cuenta en Auth)' else '' end
|| '; publicadas ' || coalesce(cw.pub, 0) || '; en revisión ' || coalesce(cw.pend, 0)
|| case when c.clase like 'FALSA%' or c.clase like 'REVISAR%'
then '; obras: ' || coalesce((select string_agg(left(regexp_replace(s.title, '\s+', ' ', 'g'), 40), ' | ' order by s.created_at)
from (select w.title, w.created_at from public.works w where w.author_id = c.id order by w.created_at limit 8) s), '(ninguna)') else '' end as detalle,
1 as o1, case when c.clase like 'FALSA%' then 1 when c.clase like 'REVISAR%' then 2 when c.clase like 'ADMIN%' then 3 else 4 end as o2, coalesce(c.creada::text, '') || c.id::text as o3
from c left join cw on cw.id = c.id left join ch on ch.id = c.id left join cb on cb.id = c.id
union all
select '2 obras sin autor', '', '', s.author_name, '', s.n::text, '', '', '',
case when s.clase like 'FALSA%' then 'coincide con el usuario de una cuenta FALSA' when s.clase is not null then 'coincide con el usuario de una cuenta ' || s.clase
else 'ninguna cuenta con ese nombre' end, 'publicadas ' || s.pub, 2, 0, s.author_name from sin s
union all select '3 títulos repetidos', '', '', r.title, '', r.n::text, '', '', '', 'chocaría: un título por autor', r.quienes, 3, 0, r.title from rep r
union all select sec, '', '', usuario, '', '', '', '', '', veredicto, detalle, substr(sec, 1, 1)::int, 0, ord from inf
union all
select '9 resumen', '', '', '', '', coalesce(sum(cw.n), 0)::text, coalesce(sum(ch.hojas), 0)::text, coalesce(sum(ch.capas), 0)::text, coalesce(sum(cb.n), 0)::text,
'candidatas: ' || count(*) || ' (' || count(*) filter (where c.en_perfil and c.en_auth) || ' con perfil y Auth, ' || count(*) filter (where not c.en_perfil) || ' solo Auth, '
|| count(*) filter (where not c.en_auth) || ' solo perfil)', 'huella ' || md5(coalesce(string_agg(c.id::text, ',' order by c.id), '')), 9, 0, ''
from c left join cw on cw.id = c.id left join ch on ch.id = c.id left join cb on cb.id = c.id where c.clase like 'FALSA%')
select seccion, id, correo, usuario, rol, obras, hojas, capas, biblioteca, veredicto, detalle from t order by o1, o2, o3;
