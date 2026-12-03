-- =====================================================================
-- 0027 — Plan Tavyra Expert (24,99 €/mois)
-- ---------------------------------------------------------------------
-- À exécuter APRÈS 0026. Ne modifie aucune donnée existante : un
-- abonné actuel reste exactement au plan Pro (valeur par défaut 'pro').
--
-- 1. subscriptions.plan            : 'pro' | 'expert' (renseigné par le
--                                    webhook Stripe selon le prix payé).
-- 2. reserve_generation_slot       : quotas Expert (15 formations / 10
--                                    analyses par période), Pro inchangé.
-- 3. expert_quota_limits           : limites mensuelles CONFIGURABLES par
--                                    fonctionnalité (modifiables en SQL,
--                                    sans redéploiement).
-- 4. expert_usage + consume_expert_quota() : compteur atomique côté base,
--                                    impossible à contourner depuis le
--                                    navigateur.
-- 5. Tables des fonctionnalités Expert : lecture par le propriétaire
--    uniquement (RLS SELECT) ; toutes les écritures passent par les routes
--    serveur (clé service) après vérification du plan et du quota.
-- =====================================================================

-- 1. Palier de l'abonnement --------------------------------------------
alter table public.subscriptions
  add column if not exists plan text not null default 'pro';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'subscriptions_plan_check'
  ) then
    alter table public.subscriptions
      add constraint subscriptions_plan_check check (plan in ('pro', 'expert'));
  end if;
end $$;

-- Vrai si l'utilisateur a un abonnement Expert actif et non expiré.
create or replace function public.is_expert_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.subscriptions s
    where s.user_id = p_user_id
      and s.status in ('active', 'trialing')
      and s.plan = 'expert'
      and (s.current_period_end is null or s.current_period_end > now())
  );
$$;

revoke all on function public.is_expert_user(uuid) from public;
grant execute on function public.is_expert_user(uuid) to authenticated, service_role;

-- 2. Quotas de génération : Expert = 15 formations / 10 analyses --------
-- Identique à 0019 sauf le calcul de v_limit (et la lecture de `plan`).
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
  v_limit int;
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
    when p_kind = 'course' and v_is_expert then 15
    when p_kind = 'course' and v_is_pro then 3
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

  if v_used >= v_limit then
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

-- 3. Limites configurables par fonctionnalité Expert -------------------
create table if not exists public.expert_quota_limits (
  feature text primary key,
  monthly_limit int not null check (monthly_limit >= 0),
  description text
);

alter table public.expert_quota_limits enable row level security;
grant select on public.expert_quota_limits to authenticated;
drop policy if exists "expert_quota_limits lisibles" on public.expert_quota_limits;
create policy "expert_quota_limits lisibles" on public.expert_quota_limits
  for select to authenticated using (true);

insert into public.expert_quota_limits (feature, monthly_limit, description) values
  ('mentor_message', 300, 'Messages au Mentor IA (texte)'),
  ('voice_message', 150, 'Messages à l''assistant vocal'),
  ('simulation_start', 20, 'Simulations professionnelles lancées'),
  ('simulation_turn', 400, 'Tours de simulation (réponses de l''IA)'),
  ('document_upload', 20, 'Documents importés et analysés'),
  ('document_action', 200, 'Questions, quiz et parcours générés depuis un document'),
  ('exam_generate', 20, 'Examens générés'),
  ('mission_generate', 6, 'Projets Missions générés'),
  ('mission_review', 60, 'Travaux de mission évalués par l''IA'),
  ('goal_program', 10, 'Programmes d''objectifs générés'),
  ('goal_adapt', 30, 'Adaptations de programme d''objectif')
on conflict (feature) do nothing;

-- 4. Compteur d'usage + consommation atomique --------------------------
create table if not exists public.expert_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null references public.expert_quota_limits (feature),
  created_at timestamptz not null default now()
);

create index if not exists expert_usage_user_feature_idx
  on public.expert_usage (user_id, feature, created_at desc);

alter table public.expert_usage enable row level security;
grant select on public.expert_usage to authenticated;
drop policy if exists "expert_usage lecture propriétaire" on public.expert_usage;
create policy "expert_usage lecture propriétaire" on public.expert_usage
  for select to authenticated using (user_id = auth.uid());

-- Consomme une unité du quota `p_feature` pour l'utilisateur courant.
-- Refuse (ok = false) si l'utilisateur n'est pas Expert ou si la limite de
-- la période de facturation en cours est atteinte. Fenêtre = début de la
-- période d'abonnement Stripe (réinitialisation au renouvellement réel).
create or replace function public.consume_expert_quota(p_feature text)
returns table (ok boolean, reason text, used_count int, limit_count int)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_limit int;
  v_window_start timestamptz;
  v_used int;
begin
  if v_user_id is null then
    raise exception 'not_authenticated';
  end if;

  select l.monthly_limit into v_limit
  from public.expert_quota_limits l
  where l.feature = p_feature;

  if v_limit is null then
    raise exception 'invalid_feature';
  end if;

  select coalesce(s.current_period_start, '-infinity'::timestamptz)
    into v_window_start
  from public.subscriptions s
  where s.user_id = v_user_id
    and s.status in ('active', 'trialing')
    and s.plan = 'expert'
    and (s.current_period_end is null or s.current_period_end > now());

  if not found then
    return query select false, 'not_expert'::text, 0, v_limit;
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext('expert:' || p_feature));

  select count(*) into v_used
  from public.expert_usage u
  where u.user_id = v_user_id
    and u.feature = p_feature
    and u.created_at >= v_window_start;

  if v_used >= v_limit then
    return query select false, 'quota_exceeded'::text, v_used, v_limit;
    return;
  end if;

  insert into public.expert_usage (user_id, feature) values (v_user_id, p_feature);
  return query select true, 'ok'::text, v_used + 1, v_limit;
end;
$$;

revoke all on function public.consume_expert_quota(text) from public;
grant execute on function public.consume_expert_quota(text) to authenticated;

-- 5. Tables des fonctionnalités Expert ---------------------------------

-- Mentor IA : profil + mémoire condensée (une ligne par utilisateur)
create table if not exists public.mentor_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  goals text not null default '',
  level text not null default '',
  memory_summary text not null default '',
  difficulties jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.mentor_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  channel text not null default 'text' check (channel in ('text', 'voice')),
  created_at timestamptz not null default now()
);
create index if not exists mentor_messages_user_idx on public.mentor_messages (user_id, created_at desc);

-- Simulateur professionnel
create table if not exists public.simulations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  domain text not null,
  ai_role text not null,
  title text not null,
  context text not null,
  messages jsonb not null default '[]'::jsonb,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  evaluation jsonb,
  score int,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists simulations_user_idx on public.simulations (user_id, created_at desc);

-- Documents IA
create table if not exists public.expert_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  file_name text not null,
  content text not null,
  analysis jsonb,
  created_at timestamptz not null default now()
);
create index if not exists expert_documents_user_idx on public.expert_documents (user_id, created_at desc);

create table if not exists public.document_outputs (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.expert_documents (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('question', 'quiz', 'exercises', 'path')),
  prompt text,
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists document_outputs_doc_idx on public.document_outputs (document_id, created_at desc);

-- Examens et certificats
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  source_kind text not null check (source_kind in ('topic', 'course', 'document')),
  source_id uuid,
  difficulty text not null check (difficulty in ('facile', 'intermediaire', 'difficile')),
  questions jsonb not null,
  answers jsonb,
  results jsonb,
  score int,
  total int,
  passed boolean,
  created_at timestamptz not null default now(),
  submitted_at timestamptz
);
create index if not exists exams_user_idx on public.exams (user_id, created_at desc);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  exam_id uuid not null unique references public.exams (id) on delete cascade,
  title text not null,
  difficulty text not null,
  score_percent int not null,
  code text not null unique,
  issued_at timestamptz not null default now()
);
create index if not exists certificates_user_idx on public.certificates (user_id, issued_at desc);

-- Missions pratiques
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  skill text not null,
  title text not null,
  objective text not null,
  steps jsonb not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists missions_user_idx on public.missions (user_id, created_at desc);

create table if not exists public.mission_submissions (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  step_index int not null,
  content text not null,
  evaluation jsonb not null,
  score int not null,
  validated boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists mission_submissions_mission_idx on public.mission_submissions (mission_id, step_index, created_at desc);

-- Objectifs personnalisés
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  current_level text not null,
  deadline text,
  program jsonb not null,
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists goals_user_idx on public.goals (user_id, created_at desc);

create table if not exists public.goal_checkins (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists goal_checkins_goal_idx on public.goal_checkins (goal_id, created_at desc);

-- RLS : lecture par le propriétaire uniquement, aucune écriture directe.
do $$
declare
  t text;
begin
  foreach t in array array[
    'mentor_profiles', 'mentor_messages', 'simulations', 'expert_documents',
    'document_outputs', 'exams', 'certificates', 'missions',
    'mission_submissions', 'goals', 'goal_checkins'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists "%s lecture propriétaire" on public.%I', t, t);
    execute format(
      'create policy "%s lecture propriétaire" on public.%I for select to authenticated using (user_id = auth.uid())',
      t, t
    );
  end loop;
end $$;
