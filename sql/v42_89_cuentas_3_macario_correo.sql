-- v42.89 - Macario: el correo de su PERFIL (macario@yo.com) pasa a ser el de su cuenta de Auth (albertobicho+macario@gmail.com).
-- Toca UNA celda (public.authors.email de ese id) y solo si el perfil dice macario@yo.com y Auth dice albertobicho+macario@gmail.com.
-- Si algo no es asi, no cambia nada y la fila de resultado lo dice (NO CAMBIADO).
-- Deshacer: update public.authors set email = 'macario@yo.com' where id = '2448037d-ecd9-4ad1-92b7-15d5804cd5b0';
with m as (
  select a.id, a.username, a.email as antes, u.email as auth
    from public.authors a join auth.users u on u.id = a.id
   where a.id = '2448037d-ecd9-4ad1-92b7-15d5804cd5b0'
), c as (
  update public.authors a set email = 'albertobicho+macario@gmail.com'
    from m
   where a.id = m.id
     and lower(btrim(m.antes)) = 'macario@yo.com'
     and lower(btrim(m.auth)) = 'albertobicho+macario@gmail.com'
  returning a.id, a.email
)
select m.username, m.antes as correo_perfil_antes, m.auth as correo_auth, c.email as correo_perfil_ahora,
       case when c.id is null then 'NO CAMBIADO' else 'cambiado' end as resultado
  from m left join c on c.id = m.id;
