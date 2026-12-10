-- 0029 — Quotas de formations : Pro = 10 par mois, Expert = illimité.
--
-- Seul le plafond des formations change dans reserve_generation_slot
-- (dernière version : 0027). Tout le reste est identique : verrou par
-- utilisateur, libération des réservations abandonnées depuis plus de
-- 15 minutes, comptage depuis le début de la période de facturation.
--
--   formations : gratuit 1 (à vie) · Pro 10 par période · Expert illimité
--   analyses   : gratuit 0 · Pro 2 par période · Expert 10 par période (inchangé)
--
-- Formation Expert : aucune limite, la réservation est toujours accordée et
-- limit_count vaut NULL (illimité). Le code n'utilise limit_count que
-- lorsqu'une réservation est refusée, ce qui n'arrive plus dans ce cas.
--
-- À exécuter une fois dans Supabase → SQL Editor. Ré-exécutable sans risque
-- (create or replace, même signature, mêmes droits).

create or replace function public.reserve_generation_slot(
  p_kind text
) returns table (
  ok boolean,
  reservation_id uuid,
  is_pro boolean,
  limit_count int,
  used_count int
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_sub_status text;
  v_sub_period_start timestamptz;
  v_sub_plan text;
  v_is_pro boolean := false;
  v_is_expert boolean := false;
  v_window_start timestamptz := '-infinity';
  v_limit int; -- NULL = illimité
  v_used int;
  v_reservation_id uuid;
begin
  if v_user_id is null then
    raise exception 'not_authenticated';
  end if;

  if p_kind not in ('course', 'analysis') then
    raise exception 'invalid_kind';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext(p_kind));

  select s.status, s.current_period_start, s.plan
    into v_sub_status, v_sub_period_start, v_sub_plan
  from public.subscriptions s
  where s.user_id = v_user_id;

  if found and v_sub_status in ('active', 'trialing') then
    v_is_pro := true;
    v_is_expert := (v_sub_plan = 'expert');
    v_window_start := coalesce(v_sub_period_start, '-infinity'::timestamptz);
  else
    v_is_pro := false;
    v_window_start := '-infinity'::timestamptz;
  end if;

  v_limit := case
    when p_kind = 'course' and v_is_expert then null -- illimité
    when p_kind = 'course' and v_is_pro then 10
    when p_kind = 'course' and not v_is_pro then 1
    when p_kind = 'analysis' and v_is_expert then 10
    when p_kind = 'analysis' and v_is_pro then 2
    else 0
  end;

  update public.generation_reservations
  set status = 'released', resolved_at = now()
  where user_id = v_user_id
    and kind = p_kind
    and status = 'pending'
    and created_at < now() - interval '15 minutes';

  select count(*) into v_used
  from public.generation_reservations
  where user_id = v_user_id
    and kind = p_kind
    and status in ('pending', 'completed')
    and created_at >= v_window_start;

  if v_limit is not null and v_used >= v_limit then
    return query select false, null::uuid, v_is_pro, v_limit, v_used;
    return;
  end if;

  insert into public.generation_reservations (user_id, kind, status)
  values (v_user_id, p_kind, 'pending')
  returning id into v_reservation_id;

  return query select true, v_reservation_id, v_is_pro, v_limit, v_used + 1;
end;
$$;

revoke all on function public.reserve_generation_slot(text) from public;
grant execute on function public.reserve_generation_slot(text) to authenticated;
