-- ====================================================================================================================
-- v42.85 · Cuota de almacenamiento online por cuenta · PASO 1 de 2 — instalar (1 tabla + 4 funciones + permisos)
-- Supabase → SQL Editor → New query → pega TODO → Run. Debe decir «Success. No rows returned». Cópiame el resultado.
-- · Si avisa de consulta «destructiva» (por el create or replace) o de «tabla sin RLS»: son falsos avisos. La tabla nueva SÍ lleva RLS
--   (se activa en este mismo script) y no se borra ni se cambia nada de lo que ya existe.
-- · Se puede repetir sin problema.
-- · Cuota de serie: 500 MB por cuenta (la fija el Worker; los administradores no tienen límite). Esta tabla solo guarda las cuotas
--   DISTINTAS de la de serie que la cuenta «admin» concede (ampliar o reducir) desde el panel de administración.
-- · public.is_main_admin()            → ¿quien llama es la cuenta «admin» (la principal; ni siquiera «Tutor» ni otro administrador)?
-- · public.storage_quotas             → user_id, quota_mb (MB concedidos). Cada cuenta lee solo su fila; «admin» lee todas.
--                                        Nadie escribe directamente: solo admin_set_quota.
-- · public.storage_blob_bytes()       → bytes de capas pesadas (R2) que usan AHORA las obras de la cuenta que llama. Lo usa el Worker para
--                                        saber si la cuenta ha llegado a su cuota. Solo cuenta lo de quien llama: no se puede espiar a otras.
-- · public.admin_storage_blobs()      → lo mismo, por cuenta, para el panel de administración. Solo «admin».
-- · public.admin_set_quota(p_user, p_mb, p_note) → fija la cuota de una cuenta (MB) o, con p_mb = null, vuelve a la de serie. Solo «admin».
-- DESHACER: sql/v42_85_cuota_0_deshacer.sql
-- ====================================================================================================================

-- 1) ¿Es la cuenta «admin»? (la barrera de todo lo demás; igual que la de las funciones del panel de R2)
create or replace function public.is_main_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select exists (
    select 1 from public.authors a
     where a.id = auth.uid() and a.username = 'admin' and a.role = 'admin');
$fn$;

-- 2) Cuotas concedidas (una fila por cuenta con cuota distinta de la de serie)
create table if not exists public.storage_quotas (
  user_id    uuid primary key references public.authors (id) on delete cascade,
  quota_mb   integer not null check (quota_mb >= 0 and quota_mb <= 1048576),
  note       text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.storage_quotas enable row level security;

drop policy if exists storage_quotas_select on public.storage_quotas;
create policy storage_quotas_select on public.storage_quotas
  for select to authenticated
  using (user_id = auth.uid() or public.is_main_admin());

-- Sin políticas de insert / update / delete: nadie escribe directamente; solo admin_set_quota (security definer) puede.
revoke all on public.storage_quotas from public, anon, authenticated;
grant select on public.storage_quotas to authenticated;

-- 3) Capas pesadas que usan ahora las obras de quien llama (cada huella distinta cuenta una vez, aunque la usen varias capas)
create or replace function public.storage_blob_bytes()
returns bigint
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(sum(t.b), 0)::bigint
    from (
      select distinct substr(l.layer_data, 4, 64) as sha, split_part(l.layer_data, ':', 3)::bigint as b
        from public.works w
        join public.panels p on p.work_id = w.id
        join public.panel_layers l on l.panel_id = p.id
       where w.author_id = auth.uid()
         and case when octet_length(l.layer_data) < 128 then l.layer_data ~ '^r2:[0-9a-f]{64}:[0-9]+$' else false end
    ) t;
$fn$;

-- 4) Lo mismo para todas las cuentas (panel de administración)
create or replace function public.admin_storage_blobs()
returns table (user_id uuid, blob_bytes bigint, blob_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if not public.is_main_admin() then
    raise exception 'Solo la cuenta administradora principal puede usar esta función' using errcode = '42501';
  end if;
  return query
    select t.author_id, sum(t.b)::bigint, count(*)::bigint
      from (
        select distinct w.author_id, substr(l.layer_data, 4, 64) as sha, split_part(l.layer_data, ':', 3)::bigint as b
          from public.works w
          join public.panels p on p.work_id = w.id
          join public.panel_layers l on l.panel_id = p.id
         where case when octet_length(l.layer_data) < 128 then l.layer_data ~ '^r2:[0-9a-f]{64}:[0-9]+$' else false end
      ) t
     where t.author_id is not null
     group by t.author_id;
end
$fn$;

-- 5) Ampliar o reducir la cuota de una cuenta (p_mb = null → vuelve a la de serie)
create or replace function public.admin_set_quota(p_user uuid, p_mb integer, p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if not public.is_main_admin() then
    raise exception 'Solo la cuenta administradora principal puede cambiar cuotas' using errcode = '42501';
  end if;
  if p_user is null or not exists (select 1 from public.authors a where a.id = p_user) then
    raise exception 'cuenta no válida' using errcode = '22023';
  end if;
  if p_mb is null then
    delete from public.storage_quotas where user_id = p_user;
    return 'default';
  end if;
  if p_mb < 0 or p_mb > 1048576 then
    raise exception 'cuota fuera de rango (0 a 1048576 MB)' using errcode = '22023';
  end if;
  insert into public.storage_quotas (user_id, quota_mb, note, updated_at, updated_by)
  values (p_user, p_mb, nullif(left(coalesce(p_note, ''), 200), ''), now(), auth.uid())
  on conflict (user_id) do update
     set quota_mb = excluded.quota_mb, note = excluded.note, updated_at = now(), updated_by = auth.uid();
  return 'ok';
end
$fn$;

do $$
begin
  revoke all on function public.is_main_admin() from public, anon;
  grant execute on function public.is_main_admin() to authenticated;
  revoke all on function public.storage_blob_bytes() from public, anon;
  grant execute on function public.storage_blob_bytes() to authenticated;
  revoke all on function public.admin_storage_blobs() from public, anon;
  grant execute on function public.admin_storage_blobs() to authenticated;
  revoke all on function public.admin_set_quota(uuid, integer, text) from public, anon;
  grant execute on function public.admin_set_quota(uuid, integer, text) to authenticated;
  perform pg_notify('pgrst', 'reload schema');      -- que la API las vea ya, sin esperar
end $$;
-- fin del paso 1
