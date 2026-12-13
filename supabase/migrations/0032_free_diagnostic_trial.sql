-- Diagnostic adaptatif (avec l'IA) pour le plan gratuit.
--
-- Chaque question du diagnostic posée par l'IA à un compte gratuit compte
-- dans le plafond quotidien des essais gratuits (consume_free_trial,
-- migration 0031), sous le nouveau type « diagnostic ». Tant que cette
-- migration n'est pas appliquée, le serveur ne peut pas vérifier ce plafond
-- et le plan gratuit garde le diagnostic figé (zéro appel d'IA).
--
-- À exécuter une fois dans Supabase → SQL Editor, APRÈS 0031.
-- Ré-exécutable sans risque.

alter table public.free_trial_events
  drop constraint if exists free_trial_events_kind_check;
alter table public.free_trial_events
  add constraint free_trial_events_kind_check
  check (kind in ('plan', 'course', 'diagnostic'));

create or replace function public.consume_free_trial(
  p_user_id uuid,
  p_kind text,
  p_user_daily_limit int,
  p_global_daily_limit int
)
returns table (ok boolean, reason text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Minuit, heure de Paris.
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  v_count int;
begin
  if p_user_id is null then
    raise exception 'missing_user';
  end if;
  if p_kind not in ('plan', 'course', 'diagnostic') then
    raise exception 'invalid_kind';
  end if;

  perform pg_advisory_xact_lock(hashtext('free_trial'), hashtext(p_kind));

  select count(*) into v_count
  from public.free_trial_events
  where kind = p_kind and created_at >= v_day_start;
  if v_count >= p_global_daily_limit then
    return query select false, 'global_limit'::text;
    return;
  end if;

  select count(*) into v_count
  from public.free_trial_events
  where user_id = p_user_id and kind = p_kind and created_at >= v_day_start;
  if v_count >= p_user_daily_limit then
    return query select false, 'user_limit'::text;
    return;
  end if;

  insert into public.free_trial_events (user_id, kind) values (p_user_id, p_kind);
  return query select true, 'ok'::text;
end;
$$;

-- Réservée au serveur : un appel direct depuis le navigateur pourrait
-- sinon épuiser le plafond commun.
revoke all on function public.consume_free_trial(uuid, text, int, int) from public;
revoke all on function public.consume_free_trial(uuid, text, int, int) from anon, authenticated;
grant execute on function public.consume_free_trial(uuid, text, int, int) to service_role;
