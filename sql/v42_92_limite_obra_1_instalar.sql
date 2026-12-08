-- ====================================================================================================================
-- v42.92 · Tamaño máximo de obra que se puede subir a la nube · PASO 1 de 2 — instalar (2 tablas + 3 funciones + permisos)
-- Supabase → SQL Editor → New query → pega TODO → Run. Debe decir «Success. No rows returned». Cópiame el resultado.
-- · Si avisa de consulta «destructiva» (por el create or replace) o de «tabla sin RLS»: son falsos avisos. Las tablas nuevas SÍ llevan RLS
--   (se activa en este mismo script) y no se borra ni se cambia nada de lo que ya existe.
-- · Se puede repetir sin problema (no pierde los límites ya puestos).
-- · Hasta ahora el máximo era fijo: 60 MB por obra para subirla a la nube (comprobación de la app). Con esto la cuenta «admin» puede cambiarlo
--   desde el panel de administración: uno GENERAL (para todas las cuentas) y otro PROPIO de cada autor (que manda sobre el general).
--   Si no se toca nada, sigue siendo 60 MB. Guardar en el dispositivo nunca depende de este límite.
-- · REQUIERE haber ejecutado antes sql/v42_85_cuota_1_instalar.sql (usa public.is_main_admin(); ya está instalada).
-- · public.work_size_default      → UNA fila con el máximo general (MB). Sin fila = 60 MB. La puede leer cualquier cuenta con sesión.
-- · public.work_size_limits       → user_id, max_mb: el máximo PROPIO de un autor (solo hay fila si es distinto del general). Cada cuenta
--                                    lee solo su fila; «admin» lee todas. Nadie escribe directamente: solo las funciones de abajo.
-- · public.my_work_limit_mb()     → el máximo que vale para la cuenta que llama = el propio, si lo tiene; si no, el general; si no, 60.
--                                    Lo usa el editor para avisar y para rechazar la subida. Solo cuentas con sesión.
-- · public.admin_set_work_limit(p_user, p_mb, p_note) → fija el máximo propio de un autor (MB) o, con p_mb = null, vuelve al general. Solo «admin».
-- · public.admin_set_work_limit_default(p_mb)         → fija el máximo general (MB) o, con p_mb = null, vuelve a los 60 MB de serie. Solo «admin».
-- DESHACER: sql/v42_92_limite_obra_0_deshacer.sql
-- ====================================================================================================================

do $$
begin
  if to_regprocedure('public.is_main_admin()') is null then
    raise exception 'Falta instalar antes sql/v42_85_cuota_1_instalar.sql (la función public.is_main_admin)';
  end if;
end $$;

-- 1) Máximo general (una sola fila: la clave «id» solo puede valer true)
create table if not exists public.work_size_default (
  id         boolean primary key default true check (id),
  max_mb     integer not null check (max_mb >= 1 and max_mb <= 1048576),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- 2) Máximos propios de cada autor
create table if not exists public.work_size_limits (
  user_id    uuid primary key references public.authors (id) on delete cascade,
  max_mb     integer not null check (max_mb >= 1 and max_mb <= 1048576),
  note       text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table public.work_size_default enable row level security;
alter table public.work_size_limits  enable row level security;

drop policy if exists work_size_default_select on public.work_size_default;
create policy work_size_default_select on public.work_size_default
  for select to authenticated
  using (true);

drop policy if exists work_size_limits_select on public.work_size_limits;
create policy work_size_limits_select on public.work_size_limits
  for select to authenticated
  using (user_id = auth.uid() or public.is_main_admin());

-- Sin políticas de insert / update / delete: nadie escribe directamente; solo las funciones admin_set_* (security definer) pueden.
revoke all on public.work_size_default from public, anon, authenticated;
revoke all on public.work_size_limits  from public, anon, authenticated;
grant select on public.work_size_default to authenticated;
grant select on public.work_size_limits  to authenticated;

-- 3) El máximo que vale para quien llama (propio > general > 60 MB)
create or replace function public.my_work_limit_mb()
returns integer
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(
    (select l.max_mb from public.work_size_limits l where l.user_id = auth.uid()),
    (select d.max_mb from public.work_size_default d),
    60
  );
$fn$;

-- 4) Fijar (o quitar) el máximo propio de un autor — p_mb = null → vuelve al general
create or replace function public.admin_set_work_limit(p_user uuid, p_mb integer, p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if not public.is_main_admin() then
    raise exception 'Solo la cuenta administradora principal puede cambiar el tamaño máximo de obra' using errcode = '42501';
  end if;
  if p_user is null or not exists (select 1 from public.authors a where a.id = p_user) then
    raise exception 'cuenta no válida' using errcode = '22023';
  end if;
  if p_mb is null then
    delete from public.work_size_limits where user_id = p_user;
    return 'default';
  end if;
  if p_mb < 1 or p_mb > 1048576 then
    raise exception 'tamaño fuera de rango (1 a 1048576 MB)' using errcode = '22023';
  end if;
  insert into public.work_size_limits (user_id, max_mb, note, updated_at, updated_by)
  values (p_user, p_mb, nullif(btrim(left(coalesce(p_note, ''), 200)), ''), now(), auth.uid())
  on conflict (user_id) do update
     set max_mb = excluded.max_mb, note = excluded.note, updated_at = now(), updated_by = auth.uid();
  return 'ok';
end
$fn$;

-- 5) Fijar (o quitar) el máximo general — p_mb = null → vuelve a los 60 MB de serie
create or replace function public.admin_set_work_limit_default(p_mb integer)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if not public.is_main_admin() then
    raise exception 'Solo la cuenta administradora principal puede cambiar el tamaño máximo de obra' using errcode = '42501';
  end if;
  if p_mb is null then
    delete from public.work_size_default where id;
    return 'default';
  end if;
  if p_mb < 1 or p_mb > 1048576 then
    raise exception 'tamaño fuera de rango (1 a 1048576 MB)' using errcode = '22023';
  end if;
  insert into public.work_size_default (id, max_mb, updated_at, updated_by)
  values (true, p_mb, now(), auth.uid())
  on conflict (id) do update
     set max_mb = excluded.max_mb, updated_at = now(), updated_by = auth.uid();
  return 'ok';
end
$fn$;

do $$
begin
  revoke all on function public.my_work_limit_mb() from public, anon;
  grant execute on function public.my_work_limit_mb() to authenticated;
  revoke all on function public.admin_set_work_limit(uuid, integer, text) from public, anon;
  grant execute on function public.admin_set_work_limit(uuid, integer, text) to authenticated;
  revoke all on function public.admin_set_work_limit_default(integer) from public, anon;
  grant execute on function public.admin_set_work_limit_default(integer) to authenticated;
  perform pg_notify('pgrst', 'reload schema');      -- que la API las vea ya, sin esperar
end $$;
-- fin del paso 1
