-- Comxow · cuentas de prueba · PASO 2/2 · todo o nada · empieza en SIMULACRO (v_aplicar = false)
-- v43.04: la clave de partida que este archivo llevaba escrita se quitó (era la de la cuenta «Pruebas», que su dueño cambió el 7-dic-2026). Registro de lo que se ejecutó: ya no puede volver a ejecutarse (la huella de las cuentas del paso 1 ya no cuadra).
drop table if exists pg_temp.cx_res;
create temp table cx_res (orden serial, comprobacion text, esperado text, hallado text);
create or replace function pg_temp.k(c text, e text, h text) returns void language plpgsql as $f$
begin
insert into cx_res (comprobacion, esperado, hallado) values (c, e, h);
if e is distinct from h then raise exception 'No cuadra «%»: esperado %, hallado %. Todo deshecho: no se ha tocado nada.', c, e, h; end if;
end $f$;
-- g = lo que tienen unas cuentas · f = todo lo demás, que no debe cambiar
create or replace function pg_temp.g(i_ids uuid[]) returns text language sql as $f$
select concat_ws(' / ', (select count(*) from public.works where author_id = any(i_ids)), (select count(*) from public.works where author_id = any(i_ids) and published),
(select count(*) from public.works where author_id = any(i_ids) and pending_review), (select count(*) from public.panels p join public.works w on w.id = p.work_id where w.author_id = any(i_ids)),
(select count(*) from public.panel_layers l join public.panels p on p.id = l.panel_id join public.works w on w.id = p.work_id where w.author_id = any(i_ids)),
(select count(*) from public.biblioteca where author_id = any(i_ids))) $f$;
create or replace function pg_temp.f(i_ids uuid[], i_n uuid) returns text language sql as $f$
select concat_ws(' | ', (select md5(coalesce(string_agg(p::text, ',' order by p.id), '')) from public.authors p where p.id <> all(i_ids) and (i_n is null or p.id <> i_n)),
(select md5(coalesce(string_agg(u.id::text || coalesce(u.email, ''), ',' order by u.id), '')) from auth.users u where u.id <> all(i_ids) and (i_n is null or u.id <> i_n)),
(select md5(coalesce(string_agg(w::text, ',' order by w.id), '')) from public.works w where (w.author_id is null or w.author_id <> all(i_ids)) and (i_n is null or w.author_id is distinct from i_n)),
(select count(*) from public.works) || '/' || (select count(*) from public.panels) || '/' || (select count(*) from public.panel_layers) || '/' || (select count(*) from public.biblioteca)) $f$;
do $cx$
declare
v_aplicar boolean := false;
v_ids uuid[] := array['01506c0c-29dc-4502-815c-1a2fed2e42b3', '0d3cda24-5b5a-4610-ac06-26b06cec44f5', '27c4ad28-d572-4d99-ac96-ca6d688a7f76', '3e53da8a-5c7c-4d41-a845-ebe3746e8984',
'614ecdaa-0f12-4cc1-a44d-25e0342c65ca', '941af479-6e64-4870-acb2-99b2cc9ab525', 'ee86ee9b-887e-4a7e-98ca-398b7925a8c1']::uuid[];
v_huella text := '77e45d947b92b117e21abf65b845eb6a';
v_cifras text := '5 / 1 / 0 / 12 / 88 / 0';
v_correo text := 'albertobicho+pruebas@gmail.com'; v_nombre text := 'Pruebas'; v_clave text := 'CLAVE-QUITADA-DE-ESTE-ARCHIVO';
v_new uuid := gen_random_uuid(); v_inst uuid; v_r record; v_c0 bigint; v_s0 text;
begin
-- 1. comprobar antes
perform pg_temp.k('lista de cuentas = la del paso 1', v_huella, (select md5(coalesce(string_agg(i::text, ',' order by i), '')) from unnest(v_ids) i));
perform pg_temp.k('regla de hoy = la del paso 1', v_huella, (select md5(coalesce(string_agg(x.id::text, ',' order by x.id), '')) from (
select coalesce(u.id, p.id) as id, p.id is null as sp, p.role, nullif(btrim(u.email), '') as ea, nullif(btrim(p.email), '') as ep
from auth.users u full outer join public.authors p on p.id = u.id) x
where lower(coalesce(x.role, '')) <> 'admin' and (x.ea is not null or x.ep is not null)
and not (coalesce(lower(x.ea), '') ~ '@(gmail|googlemail)\.com$' or coalesce(lower(x.ep), '') ~ '@(gmail|googlemail)\.com$')
and (x.sp or lower(coalesce(x.role, '')) in ('user', 'author'))));
perform pg_temp.k('Pruebas y su correo libres', '0', ((select count(*) from auth.users where lower(email) = lower(v_correo))
+ (select count(*) from public.authors where lower(email) = lower(v_correo) or lower(username) = lower(v_nombre)))::text);
perform pg_temp.k('a pasar: obras / publicadas / en revisión / hojas / capas / biblioteca', v_cifras, pg_temp.g(v_ids));
v_s0 := pg_temp.f(v_ids, null);
select count(*) into v_c0 from (select id from auth.users union select id from public.authors) q;
-- 2. crear «Pruebas» (el perfil antes, para que el disparador de Auth lo respete), pasarle las obras y borrar las viejas
select coalesce((select instance_id from auth.users where instance_id is not null order by created_at limit 1), '00000000-0000-0000-0000-000000000000') into v_inst;
insert into public.authors (id, username, email, role) values (v_new, v_nombre, v_correo, 'author');
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
confirmation_token, recovery_token, email_change_token_new, email_change)
values (v_inst, v_new, 'authenticated', 'authenticated', v_correo, crypt(v_clave, gen_salt('bf', 10)), now(), '{"provider":"email","providers":["email"]}',
jsonb_build_object('sub', v_new, 'email', v_correo, 'username', v_nombre, 'role', 'author', 'email_verified', true, 'phone_verified', false), now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), v_new, v_new::text, 'email', jsonb_build_object('sub', v_new, 'email', v_correo, 'email_verified', true, 'phone_verified', false), now(), now(), now());
for v_r in select column_name from information_schema.columns where table_schema = 'auth' and table_name = 'users' and is_nullable = 'YES'
and column_name in ('email_change_token_current', 'phone_change', 'phone_change_token', 'reauthentication_token') loop
execute format('update auth.users set %1$I = coalesce(%1$I, '''') where id = $1', v_r.column_name) using v_new;
end loop;
update public.works set author_id = v_new, author_name = v_nombre where author_id = any(v_ids);
update public.biblioteca set author_id = v_new where author_id = any(v_ids);
delete from public.authors where id = any(v_ids);
delete from auth.users where id = any(v_ids);
-- 3. comprobar después (si algo no cuadra, se deshace todo)
perform pg_temp.k('cuentas viejas que quedan / cuentas en total', '0 / ' || (v_c0 - cardinality(v_ids) + 1),
((select count(*) from public.authors where id = any(v_ids)) + (select count(*) from auth.users where id = any(v_ids))) || ' / ' || (select count(*) from (select id from auth.users union select id from public.authors) q));
perform pg_temp.k('Pruebas: Auth confirmada / perfil / identidad / clave / textos NULL', '1 / ' || v_nombre || ' author / 1 / sí / 0',
(select count(*) from auth.users where id = v_new and lower(email) = lower(v_correo) and email_confirmed_at is not null) || ' / ' || (select username || ' ' || role from public.authors where id = v_new) || ' / '
|| (select count(*) from auth.identities where user_id = v_new and provider = 'email' and provider_id = v_new::text) || ' / '
|| (select case when encrypted_password = crypt(v_clave, encrypted_password) then 'sí' else 'no' end from auth.users where id = v_new) || ' / '
|| (select count(*) from jsonb_each((select to_jsonb(u) from auth.users u where u.id = v_new)) e
where e.key in ('confirmation_token', 'recovery_token', 'email_change_token_new', 'email_change', 'email_change_token_current', 'phone_change', 'phone_change_token', 'reauthentication_token') and e.value = 'null'::jsonb));
perform pg_temp.k('Pruebas tiene lo mismo / obras con otro nombre de autor', v_cifras || ' / 0',
pg_temp.g(array[v_new]) || ' / ' || (select count(*) from public.works where author_id = v_new and author_name is distinct from v_nombre));
perform pg_temp.k('el resto no cambia: perfiles | Auth | obras | totales', v_s0, pg_temp.f(v_ids, v_new));
if not v_aplicar then
raise exception E'SIMULACRO CORRECTO: hecho y deshecho, no ha cambiado nada. Para hacerlo de verdad pon true en v_aplicar y ejecútalo otra vez.\n%',
(select string_agg(comprobacion || ' → ' || hallado, E'\n' order by orden) from cx_res);
end if;
end $cx$;
select orden, comprobacion, esperado, hallado, 'ok' as resultado from cx_res order by orden;
