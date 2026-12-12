-- 0031 — Plan gratuit : le premier module d'une vraie formation est offert.
--
-- 1. courses.is_partial / courses.generation_input : une formation créée
--    par un compte gratuit ne contient que son premier module (leçons +
--    quiz). Les leçons des modules suivants existent déjà (titres), vides.
--    L'entrée de génération (sujet, analyse, exemples, programme) est
--    gardée pour générer la suite plus tard.
-- 2. save_generated_course : identique à 0015, plus ces deux colonnes.
-- 3. complete_partial_course : après l'abonnement, remplit les leçons
--    vides, ajoute les quiz manquants (modules suivants + quiz final) et le
--    résumé, dans la même formation (progression de l'utilisateur gardée).
-- 4. free_trial_events + consume_free_trial : plafond d'essais gratuits par
--    jour (par compte et pour tout le site), appelé uniquement par le
--    serveur (service_role) avant chaque appel d'IA payant du plan gratuit.
--
-- À exécuter une fois dans Supabase → SQL Editor. Ré-exécutable sans risque.

-- 1. Colonnes ---------------------------------------------------------------
alter table public.courses
  add column if not exists is_partial boolean not null default false,
  add column if not exists generation_input jsonb;

-- 2. save_generated_course (0015 + formation partielle) ----------------------
create or replace function public.save_generated_course(
  p_course jsonb,
  p_reservation_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reservation_user_id uuid;
  v_reservation_kind text;
  v_reservation_status text;
  v_reservation_created_at timestamptz;
  v_course_id uuid;
  v_module jsonb;
  v_module_id uuid;
  v_chapter jsonb;
  v_chapter_id uuid;
  v_chapter_ord int;
  v_question jsonb;
  v_quiz_id uuid;
  v_final_quiz jsonb;
  v_is_partial boolean := coalesce((p_course->>'isPartial')::boolean, false);
begin
  if v_user_id is null then
    raise exception 'not_authenticated';
  end if;

  if p_reservation_id is null then
    raise exception 'missing_reservation';
  end if;

  -- Verrouille la ligne de réservation dès sa lecture : un second appel
  -- concurrent avec le même p_reservation_id attend ici que cette
  -- transaction committe (ou s'annule) avant de pouvoir la lire à son
  -- tour — jamais deux formations créées pour la même réservation.
  select user_id, kind, status, created_at
    into v_reservation_user_id, v_reservation_kind, v_reservation_status, v_reservation_created_at
  from public.generation_reservations
  where id = p_reservation_id
  for update;

  if v_reservation_user_id is null then
    raise exception 'reservation_not_found';
  end if;

  if v_reservation_user_id <> v_user_id then
    raise exception 'reservation_not_owned';
  end if;

  if v_reservation_kind <> 'course' then
    raise exception 'reservation_wrong_kind';
  end if;

  if v_reservation_status <> 'pending' then
    raise exception 'reservation_not_pending';
  end if;

  -- Ajouté par 0014, repris tel quel : une réservation "pending" vieille
  -- de plus de 15 minutes est déjà traitée comme abandonnée ailleurs dans
  -- le système (reserve_generation_slot(), 0007) — elle ne doit jamais
  -- pouvoir servir à enregistrer une formation.
  if v_reservation_created_at < now() - interval '15 minutes' then
    raise exception 'reservation_expired';
  end if;

  if p_course->>'topic' is null or p_course->>'title' is null
     or p_course->>'domain' is null or p_course->>'level' is null
     or p_course->>'introduction' is null or p_course->>'summary' is null
  then
    raise exception 'invalid_course_payload: champ obligatoire manquant';
  end if;

  if jsonb_typeof(p_course->'modules') is distinct from 'array'
     or jsonb_array_length(p_course->'modules') = 0
  then
    raise exception 'invalid_course_payload: au moins un module est requis';
  end if;

  -- 0031 : formation partielle (plan gratuit, premier module seulement) :
  -- l'entrée de génération est conservée pour pouvoir générer la suite
  -- après l'abonnement (complete_partial_course ci-dessous).
  if v_is_partial and jsonb_typeof(p_course->'generationInput') is distinct from 'object' then
    raise exception 'invalid_course_payload: generationInput requis pour une formation partielle';
  end if;

  insert into public.courses (
    user_id, topic, title, domain, level, introduction, objectives, summary, key_points,
    is_partial, generation_input
  ) values (
    v_user_id,
    p_course->>'topic',
    p_course->>'title',
    p_course->>'domain',
    p_course->>'level',
    p_course->>'introduction',
    coalesce(p_course->'objectives', '[]'::jsonb),
    p_course->>'summary',
    coalesce(p_course->'keyPoints', '[]'::jsonb),
    v_is_partial,
    case when v_is_partial then p_course->'generationInput' else null end
  )
  returning id into v_course_id;

  for v_module in select jsonb_array_elements(p_course->'modules')
  loop
    insert into public.course_modules (course_id, position, title)
    values (v_course_id, (v_module->>'position')::int, v_module->>'title')
    returning id into v_module_id;

    -- `position_in_module` est dérivée ici (rang d'apparition dans le
    -- tableau JSON de ce module), jamais transmise par l'appelant — voir
    -- 0012 pour le détail de cette garantie, inchangée.
    v_chapter_ord := 0;
    for v_chapter in select jsonb_array_elements(v_module->'chapters')
    loop
      -- `exercise_prompt`/`exercise_solution` (ajout de cette migration) :
      -- `v_chapter->'exercise'` est NULL si la clé est absente ou vaut
      -- JSON null (cas normal d'une leçon sans exercice) — `->>'prompt'`/
      -- `->>'solution'` sur un jsonb NULL renvoie alors NULL, jamais une
      -- erreur, donc ces deux colonnes restent simplement NULL.
      insert into public.course_chapters (
        course_id, position, title, explanation, key_takeaway, module_id, position_in_module,
        exercise_prompt, exercise_solution
      ) values (
        v_course_id,
        (v_chapter->>'position')::int,
        v_chapter->>'title',
        v_chapter->>'explanation',
        v_chapter->>'keyTakeaway',
        v_module_id,
        v_chapter_ord,
        v_chapter->'exercise'->>'prompt',
        v_chapter->'exercise'->>'solution'
      )
      returning id into v_chapter_id;

      insert into public.course_examples (
        chapter_id, description, is_real, source_url, source_title
      ) values (
        v_chapter_id,
        v_chapter->'example'->>'description',
        coalesce((v_chapter->'example'->>'isReal')::boolean, false),
        v_chapter->'example'->>'sourceUrl',
        v_chapter->'example'->>'sourceTitle'
      );

      v_chapter_ord := v_chapter_ord + 1;
    end loop;

    if jsonb_typeof(v_module->'quiz') = 'array' and jsonb_array_length(v_module->'quiz') > 0 then
      insert into public.quizzes (course_id, module_id, kind, position)
      values (v_course_id, v_module_id, 'module', (v_module->>'position')::int)
      returning id into v_quiz_id;

      for v_question in select jsonb_array_elements(v_module->'quiz')
      loop
        insert into public.course_quiz_questions (
          course_id, quiz_id, position, chapter_index, question, choices,
          correct_choice_index, correct_choice_indexes, question_type, explanation
        ) values (
          v_course_id,
          v_quiz_id,
          (v_question->>'position')::int,
          (v_question->>'chapterIndex')::int,
          v_question->>'question',
          coalesce(v_question->'choices', '[]'::jsonb),
          (v_question->>'correctChoiceIndex')::int,
          -- `->` (et non `->>`) pour rester en jsonb ; `nullif` normalise
          -- en vraie valeur SQL NULL le cas où la clé vaut explicitement
          -- `null` en JSON.
          nullif(v_question->'correctChoiceIndexes', 'null'::jsonb),
          coalesce(v_question->>'questionType', 'single_choice'),
          v_question->>'explanation'
        );
      end loop;
    end if;
  end loop;

  -- Quiz final (Prompt 05.8, puis 0013) : inchangé par cette migration.
  v_final_quiz := p_course->'quiz';
  if jsonb_typeof(v_final_quiz) = 'array' and jsonb_array_length(v_final_quiz) > 0 then
    insert into public.quizzes (course_id, module_id, kind, position)
    values (v_course_id, null, 'final', 0)
    returning id into v_quiz_id;

    for v_question in select jsonb_array_elements(v_final_quiz)
    loop
      insert into public.course_quiz_questions (
        course_id, quiz_id, position, chapter_index, question, choices,
        correct_choice_index, correct_choice_indexes, question_type, explanation
      ) values (
        v_course_id,
        v_quiz_id,
        (v_question->>'position')::int,
        (v_question->>'chapterIndex')::int,
        v_question->>'question',
        coalesce(v_question->'choices', '[]'::jsonb),
        (v_question->>'correctChoiceIndex')::int,
        nullif(v_question->'correctChoiceIndexes', 'null'::jsonb),
        coalesce(v_question->>'questionType', 'single_choice'),
        v_question->>'explanation'
      );
    end loop;
  end if;

  -- Consomme la réservation, dans la MÊME invocation que tout le reste —
  -- voir 0012 pour le détail, inchangé.
  update public.generation_reservations
  set status = 'completed',
      resolved_at = now(),
      resource_id = v_course_id
  where id = p_reservation_id
    and user_id = v_user_id
    and kind = 'course'
    and status = 'pending';

  return v_course_id;
end;
$$;

revoke all on function public.save_generated_course(jsonb, uuid) from public;
grant execute on function public.save_generated_course(jsonb, uuid) to authenticated;

-- 3. complete_partial_course --------------------------------------------------
create or replace function public.complete_partial_course(
  p_course_id uuid,
  p_course jsonb,
  p_reservation_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reservation_user_id uuid;
  v_reservation_kind text;
  v_reservation_status text;
  v_reservation_created_at timestamptz;
  v_course_user_id uuid;
  v_course_is_partial boolean;
  v_module jsonb;
  v_module_id uuid;
  v_chapter jsonb;
  v_chapter_id uuid;
  v_question jsonb;
  v_quiz_id uuid;
  v_final_quiz jsonb;
begin
  if v_user_id is null then
    raise exception 'not_authenticated';
  end if;

  if p_course_id is null or p_reservation_id is null then
    raise exception 'missing_argument';
  end if;

  -- Mêmes vérifications de réservation que save_generated_course.
  select user_id, kind, status, created_at
    into v_reservation_user_id, v_reservation_kind, v_reservation_status, v_reservation_created_at
  from public.generation_reservations
  where id = p_reservation_id
  for update;

  if v_reservation_user_id is null then
    raise exception 'reservation_not_found';
  end if;
  if v_reservation_user_id <> v_user_id then
    raise exception 'reservation_not_owned';
  end if;
  if v_reservation_kind <> 'course' then
    raise exception 'reservation_wrong_kind';
  end if;
  if v_reservation_status <> 'pending' then
    raise exception 'reservation_not_pending';
  end if;
  if v_reservation_created_at < now() - interval '15 minutes' then
    raise exception 'reservation_expired';
  end if;

  select user_id, is_partial
    into v_course_user_id, v_course_is_partial
  from public.courses
  where id = p_course_id
  for update;

  if v_course_user_id is null then
    raise exception 'course_not_found';
  end if;
  if v_course_user_id <> v_user_id then
    raise exception 'course_not_owned';
  end if;
  if not v_course_is_partial then
    raise exception 'course_not_partial';
  end if;

  if p_course->>'summary' is null
     or jsonb_typeof(p_course->'modules') is distinct from 'array'
  then
    raise exception 'invalid_course_payload: résumé ou modules manquants';
  end if;

  update public.courses
  set summary = p_course->>'summary',
      key_points = coalesce(p_course->'keyPoints', '[]'::jsonb),
      is_partial = false,
      generation_input = null
  where id = p_course_id;

  for v_module in select jsonb_array_elements(p_course->'modules')
  loop
    select id into v_module_id
    from public.course_modules
    where course_id = p_course_id
      and position = (v_module->>'position')::int;

    if v_module_id is null then
      raise exception 'module_not_found';
    end if;

    for v_chapter in select jsonb_array_elements(v_module->'chapters')
    loop
      -- Seules les leçons encore vides (jamais générées) sont remplies :
      -- le premier module, déjà lu par l'utilisateur, n'est jamais réécrit.
      update public.course_chapters
      set explanation = v_chapter->>'explanation',
          key_takeaway = v_chapter->>'keyTakeaway',
          exercise_prompt = v_chapter->'exercise'->>'prompt',
          exercise_solution = v_chapter->'exercise'->>'solution'
      where course_id = p_course_id
        and position = (v_chapter->>'position')::int
        and explanation = ''
      returning id into v_chapter_id;

      if v_chapter_id is not null then
        update public.course_examples
        set description = v_chapter->'example'->>'description',
            is_real = coalesce((v_chapter->'example'->>'isReal')::boolean, false),
            source_url = v_chapter->'example'->>'sourceUrl',
            source_title = v_chapter->'example'->>'sourceTitle'
        where chapter_id = v_chapter_id;

        if not found then
          insert into public.course_examples (
            chapter_id, description, is_real, source_url, source_title
          ) values (
            v_chapter_id,
            v_chapter->'example'->>'description',
            coalesce((v_chapter->'example'->>'isReal')::boolean, false),
            v_chapter->'example'->>'sourceUrl',
            v_chapter->'example'->>'sourceTitle'
          );
        end if;
      end if;
      v_chapter_id := null;
    end loop;

    -- Quiz de module : ajouté seulement s'il n'existe pas encore (celui du
    -- premier module a été créé avec la formation partielle).
    if jsonb_typeof(v_module->'quiz') = 'array' and jsonb_array_length(v_module->'quiz') > 0
       and not exists (
         select 1 from public.quizzes q where q.module_id = v_module_id and q.kind = 'module'
       )
    then
      insert into public.quizzes (course_id, module_id, kind, position)
      values (p_course_id, v_module_id, 'module', (v_module->>'position')::int)
      returning id into v_quiz_id;

        for v_question in select jsonb_array_elements(v_module->'quiz')
        loop
          insert into public.course_quiz_questions (
            course_id, quiz_id, position, chapter_index, question, choices,
            correct_choice_index, correct_choice_indexes, question_type, explanation
          ) values (
            p_course_id,
            v_quiz_id,
            (v_question->>'position')::int,
            (v_question->>'chapterIndex')::int,
            v_question->>'question',
            coalesce(v_question->'choices', '[]'::jsonb),
            (v_question->>'correctChoiceIndex')::int,
            -- `->` (et non `->>`) pour rester en jsonb ; `nullif` normalise
            -- en vraie valeur SQL NULL le cas où la clé vaut explicitement
            -- `null` en JSON.
            nullif(v_question->'correctChoiceIndexes', 'null'::jsonb),
            coalesce(v_question->>'questionType', 'single_choice'),
            v_question->>'explanation'
          );
        end loop;
    end if;
    v_module_id := null;
  end loop;

  v_final_quiz := p_course->'quiz';
  if jsonb_typeof(v_final_quiz) = 'array' and jsonb_array_length(v_final_quiz) > 0
     and not exists (
       select 1 from public.quizzes q where q.course_id = p_course_id and q.kind = 'final'
     )
  then
    insert into public.quizzes (course_id, module_id, kind, position)
    values (p_course_id, null, 'final', 0)
    returning id into v_quiz_id;

      for v_question in select jsonb_array_elements(v_final_quiz)
      loop
        insert into public.course_quiz_questions (
          course_id, quiz_id, position, chapter_index, question, choices,
          correct_choice_index, correct_choice_indexes, question_type, explanation
        ) values (
          p_course_id,
          v_quiz_id,
          (v_question->>'position')::int,
          (v_question->>'chapterIndex')::int,
          v_question->>'question',
          coalesce(v_question->'choices', '[]'::jsonb),
          (v_question->>'correctChoiceIndex')::int,
          nullif(v_question->'correctChoiceIndexes', 'null'::jsonb),
          coalesce(v_question->>'questionType', 'single_choice'),
          v_question->>'explanation'
        );
      end loop;
  end if;

  update public.generation_reservations
  set status = 'completed',
      resolved_at = now(),
      resource_id = p_course_id
  where id = p_reservation_id
    and user_id = v_user_id
    and kind = 'course'
    and status = 'pending';

  return p_course_id;
end;
$$;

revoke all on function public.complete_partial_course(uuid, jsonb, uuid) from public;
grant execute on function public.complete_partial_course(uuid, jsonb, uuid) to authenticated;

-- 4. Plafond journalier des essais gratuits ---------------------------------
create table if not exists public.free_trial_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('plan', 'course')),
  created_at timestamptz not null default now()
);

create index if not exists free_trial_events_kind_created_idx
  on public.free_trial_events (kind, created_at);
create index if not exists free_trial_events_user_kind_created_idx
  on public.free_trial_events (user_id, kind, created_at);

-- Aucune policy : ni lecture ni écriture depuis le navigateur.
alter table public.free_trial_events enable row level security;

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
  if p_kind not in ('plan', 'course') then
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
