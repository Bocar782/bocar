-- =====================================================================
-- 0028 — Suivi des liens d'influenceurs (« tavyra.app/?ref=lea »)
-- ---------------------------------------------------------------------
-- À exécuter APRÈS 0027. Ne modifie aucune donnée existante.
--
-- 1. user_referrals   : lien d'influenceur qui a amené chaque compte. Un
--                       seul par compte : le premier rattachement est
--                       définitif (à l'inscription, ou au premier paiement
--                       d'un compte arrivé sans lien).
-- 2. referral_visits  : visiteurs uniques par lien et par jour.
-- 3. admin_users      : comptes autorisés à voir la page Influenceurs.
-- 4. referral_stats() : chiffres par lien (visites, inscrits, abonnés),
--                       plus une ligne « sans lien » (code NULL).
--
-- Tout est réservé au serveur (clé service) : RLS activée SANS aucune
-- policy, et privilèges retirés à anon/authenticated. Aucun utilisateur
-- ne peut lire, écrire ni modifier ces données depuis le navigateur.
--
-- Format d'un code (identique à src/lib/referrals/code.ts) : minuscules,
-- chiffres, « - » ou « _ », 2 à 32 caractères, commençant par une lettre
-- ou un chiffre.
-- =====================================================================

-- 1. Rattachement compte → lien ----------------------------------------
create table if not exists public.user_referrals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9][a-z0-9_-]{1,31}$'),
  source text not null default 'signup' check (source in ('signup', 'checkout')),
  created_at timestamptz not null default now()
);

create index if not exists user_referrals_code_idx on public.user_referrals (code);

alter table public.user_referrals enable row level security;
revoke all on table public.user_referrals from anon, authenticated;

-- 2. Visites par lien (un visiteur compte une fois par jour) -----------
create table if not exists public.referral_visits (
  code text not null check (code ~ '^[a-z0-9][a-z0-9_-]{1,31}$'),
  visitor_id uuid not null,
  visit_date date not null default ((now() at time zone 'Europe/Paris')::date),
  created_at timestamptz not null default now(),
  primary key (code, visitor_id, visit_date)
);

alter table public.referral_visits enable row level security;
revoke all on table public.referral_visits from anon, authenticated;

-- 3. Comptes administrateurs (page Influenceurs) -----------------------
-- Ajout d'un administrateur, à faire une fois dans le SQL Editor :
--   insert into public.admin_users (user_id)
--   select id from auth.users where email = 'ton-email@exemple.com'
--   on conflict do nothing;
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on table public.admin_users from anon, authenticated;

-- 4. Statistiques par lien ----------------------------------------------
-- signups      : comptes rattachés au lien ET dont l'email est confirmé.
-- paying_pro   : abonnements Pro actifs et non expirés (même règle que
-- paying_expert  is_expert_user, 0027).
-- Ligne code NULL : comptes arrivés sans lien (direct, Google…).
create or replace function public.referral_stats()
returns table (
  code text,
  visits bigint,
  signups bigint,
  paying_pro bigint,
  paying_expert bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with paying as (
    select s.user_id, s.plan
    from public.subscriptions s
    where s.status in ('active', 'trialing')
      and (s.current_period_end is null or s.current_period_end > now())
  ),
  visit_counts as (
    select v.code, count(*) as visits
    from public.referral_visits v
    group by v.code
  ),
  referral_counts as (
    select r.code,
           count(*) filter (where u.email_confirmed_at is not null) as signups,
           count(*) filter (where p.plan = 'pro') as paying_pro,
           count(*) filter (where p.plan = 'expert') as paying_expert
    from public.user_referrals r
    join auth.users u on u.id = r.user_id
    left join paying p on p.user_id = r.user_id
    group by r.code
  ),
  codes as (
    select vc.code from visit_counts vc
    union
    select rc.code from referral_counts rc
  )
  select c.code,
         coalesce(vc.visits, 0)::bigint,
         coalesce(rc.signups, 0)::bigint,
         coalesce(rc.paying_pro, 0)::bigint,
         coalesce(rc.paying_expert, 0)::bigint
  from codes c
  left join visit_counts vc on vc.code = c.code
  left join referral_counts rc on rc.code = c.code
  union all
  select null::text,
         0::bigint,
         (count(*) filter (where u.email_confirmed_at is not null))::bigint,
         (count(*) filter (where p.plan = 'pro'))::bigint,
         (count(*) filter (where p.plan = 'expert'))::bigint
  from auth.users u
  left join paying p on p.user_id = u.id
  where not exists (select 1 from public.user_referrals r where r.user_id = u.id);
$$;

revoke all on function public.referral_stats() from public, anon, authenticated;
grant execute on function public.referral_stats() to service_role;
