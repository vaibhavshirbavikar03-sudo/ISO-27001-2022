-- =============================================================================
-- GRC Academy — Phase 7: assessment engine
--
--   assessment_questions   question bank, per training module (platform or organization)
--   assessment_options     answer options; is_correct is the answer key
--   module_quiz_settings   how many questions an assessment draws from a module
--   assessment_attempts    one per attempt: timing, score, pass/fail
--   attempt_questions      the questions drawn for an attempt, option order, answers
--
-- An assignment's final assessment draws, from each of its modules, up to the
-- module's question count of APPROVED questions, in random order with random
-- option order. Pass mark and retake limit come from the assignment; it may
-- also set a time limit. Answer keys never leave the database before an
-- attempt is submitted: learners have no read access to questions or options,
-- and get questions only through get_attempt(), which omits is_correct.
--
-- Questions have their own review step (draft → approved → retired), so a
-- published module's bank can grow without unpublishing the module. Approved
-- questions are immutable, so every attempt can be reproduced later.
-- =============================================================================

alter type public.notification_type add value if not exists 'assessment_completed';

create type public.question_type as enum ('single_choice', 'multi_select', 'true_false', 'scenario');
create type public.question_status as enum ('draft', 'approved', 'retired');
create type public.attempt_status as enum ('in_progress', 'submitted', 'expired');

alter table public.training_assignments
  add column time_limit_minutes integer check (time_limit_minutes between 5 and 180);
grant update (time_limit_minutes) on public.training_assignments to authenticated;

-- -----------------------------------------------------------------------------
-- Question bank
-- -----------------------------------------------------------------------------
create table public.assessment_questions (
  id               uuid primary key default gen_random_uuid(),
  module_id        uuid not null references public.training_modules (id) on delete cascade,
  organization_id  uuid references public.organizations (id) on delete cascade, -- copied from the module
  type             public.question_type not null,
  scenario         text check (char_length(scenario) <= 2000 and scenario !~ '[<>]'),
  prompt           text not null check (char_length(prompt) between 5 and 1000 and prompt !~ '[<>]'),
  explanation      text check (char_length(explanation) <= 1000 and explanation !~ '[<>]'),
  status           public.question_status not null default 'draft',
  ai_assisted      boolean not null default false,
  approved_by      uuid references public.users (id) on delete set null,
  approved_at      timestamptz,
  created_by       uuid references public.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint assessment_questions_scenario_type check ((type = 'scenario') = (scenario is not null and btrim(scenario) <> ''))
);
create index assessment_questions_module_idx on public.assessment_questions (module_id, status);
create trigger assessment_questions_set_updated_at before update on public.assessment_questions
  for each row execute function private.set_updated_at();

create table public.assessment_options (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.assessment_questions (id) on delete cascade,
  text         text not null check (char_length(text) between 1 and 500 and text !~ '[<>]'),
  is_correct   boolean not null default false,
  sort_order   integer not null
);
create index assessment_options_question_idx on public.assessment_options (question_id, sort_order);

create table public.module_quiz_settings (
  module_id        uuid primary key references public.training_modules (id) on delete cascade,
  organization_id  uuid references public.organizations (id) on delete cascade,
  question_count   integer not null default 10 check (question_count between 0 and 50),
  updated_at       timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Attempts
-- -----------------------------------------------------------------------------
create table public.assessment_attempts (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null,
  user_assignment_id  uuid not null references public.user_assignments (id) on delete cascade,
  assignment_id       uuid not null references public.training_assignments (id) on delete cascade,
  member_id           uuid not null,
  user_id             uuid not null references public.users (id) on delete cascade,
  attempt_no          integer not null check (attempt_no between 1 and 100),
  status              public.attempt_status not null default 'in_progress',
  pass_percentage     integer not null check (pass_percentage between 1 and 100),
  started_at          timestamptz not null default now(),
  expires_at          timestamptz,
  submitted_at        timestamptz,
  total_questions     integer not null default 0,
  correct_count       integer,
  score_percent       numeric(5, 2),
  passed              boolean,
  constraint assessment_attempts_no_key unique (user_assignment_id, attempt_no),
  constraint assessment_attempts_member_fkey foreign key (organization_id, member_id)
    references public.organization_members (organization_id, id) on delete cascade
);
create index assessment_attempts_user_idx on public.assessment_attempts (user_id, started_at desc);
create index assessment_attempts_org_idx on public.assessment_attempts (organization_id, assignment_id);
create unique index assessment_attempts_one_open on public.assessment_attempts (user_assignment_id) where status = 'in_progress';

create table public.attempt_questions (
  attempt_id      uuid not null references public.assessment_attempts (id) on delete cascade,
  question_id     uuid not null references public.assessment_questions (id) on delete restrict,
  position        integer not null,
  option_order    uuid[] not null,
  selected        uuid[] not null default '{}',
  is_correct      boolean,
  primary key (attempt_id, question_id),
  constraint attempt_questions_position_key unique (attempt_id, position)
);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
-- Whether an assignment has an assessment: any module contributes approved questions.
create function private.assignment_has_assessment(p_assignment uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assignment_modules am
    join public.assessment_questions q on q.module_id = am.module_id and q.status = 'approved'
    left join public.module_quiz_settings s on s.module_id = am.module_id
    where am.assignment_id = p_assignment and coalesce(s.question_count, 10) > 0
  );
$$;

-- Every lesson complete and every policy acknowledged for this member and assignment.
create function private.assignment_content_done(p_member uuid, p_assignment uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.assignment_modules am where am.assignment_id = p_assignment)
     and not exists (
       select 1
       from public.assignment_modules am
       join public.training_modules tm on tm.id = am.module_id
       where am.assignment_id = p_assignment
         and (
           not exists (select 1 from public.training_lessons l where l.module_id = am.module_id)
           or exists (
             select 1 from public.training_lessons l
             where l.module_id = am.module_id
               and not exists (select 1 from public.lesson_progress lp
                               where lp.member_id = p_member and lp.lesson_id = l.id and lp.completed_at is not null))
           or (tm.module_type = 'policy' and not exists (
                 select 1 from public.module_acknowledgements ma where ma.member_id = p_member and ma.module_id = am.module_id))
         )
     );
$$;

-- Phase 6 rule, extended: when the assignment has an assessment, completion also needs a passed attempt.
create or replace function private.refresh_learner_assignments(p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_assignments ua
     set status = 'in_progress', started_at = coalesce(ua.started_at, now())
   where ua.member_id = p_member
     and ua.status = 'not_started'
     and exists (
       select 1 from public.assignment_modules am
       join public.lesson_progress lp on lp.module_id = am.module_id and lp.member_id = p_member
       where am.assignment_id = ua.assignment_id
     );

  update public.user_assignments ua
     set status = 'completed', completed_at = now(), started_at = coalesce(ua.started_at, now())
    from public.training_assignments a
   where a.id = ua.assignment_id
     and a.status = 'active'
     and ua.member_id = p_member
     and ua.status in ('not_started', 'in_progress')
     and private.assignment_content_done(p_member, ua.assignment_id)
     and (
       not private.assignment_has_assessment(ua.assignment_id)
       or exists (select 1 from public.assessment_attempts t where t.user_assignment_id = ua.id and t.passed)
     );
end;
$$;

-- Score an attempt from its saved answers (all-or-nothing per question) and update the training status.
create function private.finalize_attempt(p_attempt uuid, p_status public.attempt_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.assessment_attempts;
  v_a public.training_assignments;
  v_correct integer;
  v_score numeric(5, 2);
  v_passed boolean;
  v_used integer;
begin
  select * into v_t from public.assessment_attempts where id = p_attempt for update;
  if v_t.id is null or v_t.status <> 'in_progress' then
    return;
  end if;
  select * into v_a from public.training_assignments where id = v_t.assignment_id;

  update public.attempt_questions aq
     set is_correct = coalesce((
           select array_agg(o.id order by o.id) from public.assessment_options o
           where o.question_id = aq.question_id and o.is_correct
         ) = (select array_agg(distinct s order by s) from unnest(aq.selected) s), false)
   where aq.attempt_id = p_attempt;

  select count(*) filter (where is_correct) into v_correct from public.attempt_questions where attempt_id = p_attempt;
  v_score := case when v_t.total_questions > 0 then round(v_correct * 100.0 / v_t.total_questions, 2) else 0 end;
  v_passed := v_score >= v_t.pass_percentage;

  update public.assessment_attempts
     set status = p_status, submitted_at = now(), correct_count = v_correct, score_percent = v_score, passed = v_passed
   where id = p_attempt;

  if v_passed then
    perform private.refresh_learner_assignments(v_t.member_id);
  else
    select count(*) into v_used from public.assessment_attempts where user_assignment_id = v_t.user_assignment_id;
    if v_used >= v_a.max_attempts then
      update public.user_assignments set status = 'failed'
       where id = v_t.user_assignment_id and status in ('not_started', 'in_progress');
    end if;
  end if;

  insert into public.notifications (organization_id, user_id, type, title, body, link)
  values (v_t.organization_id, v_t.user_id, 'assessment_completed',
          case when v_passed then 'Assessment passed: ' else 'Assessment not passed: ' end || left(v_a.title, 150),
          'You scored ' || trim(to_char(v_score, 'FM990.##')) || '% (pass mark ' || v_t.pass_percentage || '%).',
          '/learn/attempts/' || p_attempt || '/result');
end;
$$;

-- Close attempts whose time ran out (called on access and by the scheduler).
create function private.expire_attempts(p_user uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_n integer := 0;
begin
  for v_id in
    select id from public.assessment_attempts
    where status = 'in_progress' and expires_at is not null and expires_at + interval '30 seconds' < now()
      and (p_user is null or user_id = p_user)
  loop
    perform private.finalize_attempt(v_id, 'expired');
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

revoke all on function private.assignment_has_assessment(uuid), private.assignment_content_done(uuid, uuid),
  private.finalize_attempt(uuid, public.attempt_status), private.expire_attempts(uuid) from public;

-- -----------------------------------------------------------------------------
-- Question bank RPCs (managers: Super Admin for platform modules, Org Admin for their own)
-- -----------------------------------------------------------------------------
-- Create or update a DRAFT question with its options in one step.
-- p_options: [{"text": "...", "correct": true}, ...]
create function public.save_question(
  p_question uuid,
  p_module uuid,
  p_type public.question_type,
  p_scenario text,
  p_prompt text,
  p_explanation text,
  p_options jsonb,
  p_ai_assisted boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mod public.training_modules;
  v_q public.assessment_questions;
  v_count integer;
  v_correct integer;
  v_id uuid;
begin
  select * into v_mod from public.training_modules where id = p_module;
  if v_mod.id is null or not private.can_manage_module(v_mod.organization_id) then
    raise exception 'Module not found' using errcode = 'insufficient_privilege';
  end if;
  if p_question is not null then
    select * into v_q from public.assessment_questions where id = p_question and module_id = p_module for update;
    if v_q.id is null then
      raise exception 'Question not found' using errcode = 'insufficient_privilege';
    end if;
    if v_q.status <> 'draft' then
      raise exception 'Approved and retired questions cannot be changed. Retire it and add a new question instead' using errcode = 'check_violation';
    end if;
  end if;

  if jsonb_typeof(p_options) <> 'array' then
    raise exception 'Options are missing' using errcode = 'check_violation';
  end if;
  select count(*), count(*) filter (where (o ->> 'correct')::boolean) into v_count, v_correct
  from jsonb_array_elements(p_options) o;
  if exists (select 1 from jsonb_array_elements(p_options) o where jsonb_typeof(o -> 'text') <> 'string' or btrim(o ->> 'text') = '') then
    raise exception 'Every option needs text' using errcode = 'check_violation';
  end if;
  if p_type = 'true_false' and (v_count <> 2 or v_correct <> 1) then
    raise exception 'A true/false question has exactly two options, one of them correct' using errcode = 'check_violation';
  elsif p_type in ('single_choice', 'scenario') and (v_count not between 2 and 6 or v_correct <> 1) then
    raise exception 'Give 2 to 6 options with exactly one correct answer' using errcode = 'check_violation';
  elsif p_type = 'multi_select' and (v_count not between 3 and 8 or v_correct < 1 or v_correct = v_count) then
    raise exception 'Give 3 to 8 options with at least one correct and at least one incorrect answer' using errcode = 'check_violation';
  end if;

  if p_question is null then
    insert into public.assessment_questions (module_id, organization_id, type, scenario, prompt, explanation, ai_assisted, created_by)
    values (p_module, v_mod.organization_id, p_type, nullif(btrim(p_scenario), ''), btrim(p_prompt), nullif(btrim(p_explanation), ''),
            p_ai_assisted, (select auth.uid()))
    returning id into v_id;
  else
    update public.assessment_questions
       set type = p_type, scenario = nullif(btrim(p_scenario), ''), prompt = btrim(p_prompt),
           explanation = nullif(btrim(p_explanation), ''), ai_assisted = p_ai_assisted
     where id = p_question;
    delete from public.assessment_options where question_id = p_question;
    v_id := p_question;
  end if;

  insert into public.assessment_options (question_id, text, is_correct, sort_order)
  select v_id, btrim(o ->> 'text'), coalesce((o ->> 'correct')::boolean, false), (ord * 10)::integer
  from jsonb_array_elements(p_options) with ordinality as t(o, ord);
  return v_id;
end;
$$;

create function public.delete_question(p_question uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q public.assessment_questions;
begin
  select * into v_q from public.assessment_questions where id = p_question;
  if v_q.id is null or not private.can_manage_module(v_q.organization_id) then
    raise exception 'Question not found' using errcode = 'insufficient_privilege';
  end if;
  if v_q.status <> 'draft' then
    raise exception 'Only draft questions can be deleted; retire approved questions instead' using errcode = 'check_violation';
  end if;
  delete from public.assessment_questions where id = p_question;
end;
$$;

-- approve: draft → approved (AI-assisted questions need the reviewer's attestation); retire: approved → retired.
create function public.review_question(p_question uuid, p_action text, p_ai_attested boolean default false)
returns public.question_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q public.assessment_questions;
begin
  select * into v_q from public.assessment_questions where id = p_question for update;
  if v_q.id is null or not private.can_manage_module(v_q.organization_id) then
    raise exception 'Question not found' using errcode = 'insufficient_privilege';
  end if;
  if p_action = 'approve' and v_q.status = 'draft' then
    if v_q.ai_assisted and not coalesce(p_ai_attested, false) then
      raise exception 'Confirm that you have reviewed this AI-assisted question before approving it' using errcode = 'check_violation';
    end if;
    update public.assessment_questions set status = 'approved', approved_by = (select auth.uid()), approved_at = now() where id = p_question;
    return 'approved';
  elsif p_action = 'retire' and v_q.status = 'approved' then
    update public.assessment_questions set status = 'retired' where id = p_question;
    return 'retired';
  end if;
  raise exception 'This action is not available for a % question', v_q.status using errcode = 'check_violation';
end;
$$;

create function public.set_module_quiz(p_module uuid, p_question_count integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mod public.training_modules;
begin
  select * into v_mod from public.training_modules where id = p_module;
  if v_mod.id is null or not private.can_manage_module(v_mod.organization_id) then
    raise exception 'Module not found' using errcode = 'insufficient_privilege';
  end if;
  if p_question_count is null or p_question_count not between 0 and 50 then
    raise exception 'Choose between 0 and 50 questions' using errcode = 'check_violation';
  end if;
  insert into public.module_quiz_settings (module_id, organization_id, question_count)
  values (p_module, v_mod.organization_id, p_question_count)
  on conflict (module_id) do update set question_count = excluded.question_count, updated_at = now();
end;
$$;

-- -----------------------------------------------------------------------------
-- Learner RPCs
-- -----------------------------------------------------------------------------
-- Start (or resume) the assessment of an assignment. Returns the attempt id.
create function public.start_assessment(p_assignment uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ua public.user_assignments;
  v_a public.training_assignments;
  v_open public.assessment_attempts;
  v_used integer;
  v_id uuid;
  v_total integer;
begin
  perform private.expire_attempts((select auth.uid()));

  select ua.* into v_ua
  from public.user_assignments ua
  join public.organization_members m on m.id = ua.member_id and m.status = 'active'
  join public.organizations o on o.id = ua.organization_id and o.status = 'active'
  where ua.assignment_id = p_assignment and ua.user_id = (select auth.uid())
  for update of ua;
  select * into v_a from public.training_assignments where id = p_assignment;
  if v_ua.id is null or v_a.status <> 'active' or v_a.assigned_on > current_date then
    raise exception 'This assessment is not available to you' using errcode = 'insufficient_privilege';
  end if;
  if v_ua.status = 'completed' then
    raise exception 'You have already completed this training' using errcode = 'check_violation';
  end if;
  if not private.assignment_has_assessment(p_assignment) then
    raise exception 'This training has no assessment' using errcode = 'check_violation';
  end if;
  if not private.assignment_content_done(v_ua.member_id, p_assignment) then
    raise exception 'Complete every lesson before starting the assessment' using errcode = 'check_violation';
  end if;

  select * into v_open from public.assessment_attempts where user_assignment_id = v_ua.id and status = 'in_progress';
  if v_open.id is not null then
    return v_open.id;
  end if;

  select count(*) into v_used from public.assessment_attempts where user_assignment_id = v_ua.id;
  if v_used >= v_a.max_attempts then
    raise exception 'You have used all % attempts for this assessment', v_a.max_attempts using errcode = 'check_violation';
  end if;

  insert into public.assessment_attempts (organization_id, user_assignment_id, assignment_id, member_id, user_id, attempt_no,
                                          pass_percentage, expires_at)
  values (v_ua.organization_id, v_ua.id, p_assignment, v_ua.member_id, v_ua.user_id, v_used + 1, v_a.pass_percentage,
          case when v_a.time_limit_minutes is not null then now() + make_interval(mins => v_a.time_limit_minutes) end)
  returning id into v_id;

  -- Draw up to each module's question count at random, shuffle the whole set and each question's options
  -- (true/false keeps its natural order).
  insert into public.attempt_questions (attempt_id, question_id, position, option_order)
  select v_id, d.id, row_number() over (order by random()),
         (select array_agg(o.id order by case when d.type = 'true_false' then o.sort_order::double precision else random() end)
            from public.assessment_options o where o.question_id = d.id)
  from (
    select q.id, q.type,
           row_number() over (partition by q.module_id order by random()) as rn,
           coalesce(s.question_count, 10) as lim
    from public.assignment_modules am
    join public.assessment_questions q on q.module_id = am.module_id and q.status = 'approved'
    left join public.module_quiz_settings s on s.module_id = am.module_id
    where am.assignment_id = p_assignment
  ) d
  where d.rn <= d.lim;
  get diagnostics v_total = row_count;
  update public.assessment_attempts set total_questions = v_total where id = v_id;

  -- A failed learner who was granted more attempts is back in progress.
  update public.user_assignments set status = 'in_progress', started_at = coalesce(started_at, now())
   where id = v_ua.id and status in ('failed', 'not_started');
  return v_id;
end;
$$;

-- The questions of the caller's open attempt, WITHOUT answer keys.
create function public.get_attempt(p_attempt uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.assessment_attempts;
begin
  perform private.expire_attempts((select auth.uid()));
  select * into v_t from public.assessment_attempts where id = p_attempt and user_id = (select auth.uid());
  if v_t.id is null then
    raise exception 'Attempt not found' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'id', v_t.id,
    'assignment_id', v_t.assignment_id,
    'status', v_t.status,
    'attempt_no', v_t.attempt_no,
    'expires_at', v_t.expires_at,
    'server_now', now(),
    'pass_percentage', v_t.pass_percentage,
    'questions', case when v_t.status <> 'in_progress' then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id,
               'position', aq.position,
               'type', q.type,
               'scenario', q.scenario,
               'prompt', q.prompt,
               'selected', to_jsonb(aq.selected),
               'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text) order by array_position(aq.option_order, o.id))
                             from public.assessment_options o where o.id = any (aq.option_order))
             ) order by aq.position)
      from public.attempt_questions aq
      join public.assessment_questions q on q.id = aq.question_id
      where aq.attempt_id = v_t.id), '[]'::jsonb) end
  );
end;
$$;

create function public.save_attempt_answer(p_attempt uuid, p_question uuid, p_selected uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.assessment_attempts;
  v_aq public.attempt_questions;
  v_type public.question_type;
  v_sel uuid[] := (select coalesce(array_agg(distinct s), '{}') from unnest(coalesce(p_selected, '{}')) s);
begin
  select * into v_t from public.assessment_attempts where id = p_attempt and user_id = (select auth.uid());
  if v_t.id is null then
    raise exception 'Attempt not found' using errcode = 'insufficient_privilege';
  end if;
  if v_t.status <> 'in_progress' or (v_t.expires_at is not null and now() > v_t.expires_at + interval '15 seconds') then
    raise exception 'This attempt has ended' using errcode = 'check_violation';
  end if;
  select * into v_aq from public.attempt_questions where attempt_id = p_attempt and question_id = p_question;
  if v_aq.question_id is null or not (v_sel <@ v_aq.option_order) then
    raise exception 'Invalid answer' using errcode = 'check_violation';
  end if;
  select type into v_type from public.assessment_questions where id = p_question;
  if v_type <> 'multi_select' and cardinality(v_sel) > 1 then
    raise exception 'Choose one answer' using errcode = 'check_violation';
  end if;
  update public.attempt_questions set selected = v_sel where attempt_id = p_attempt and question_id = p_question;
end;
$$;

create function public.submit_assessment(p_attempt uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.assessment_attempts;
begin
  select * into v_t from public.assessment_attempts where id = p_attempt and user_id = (select auth.uid());
  if v_t.id is null then
    raise exception 'Attempt not found' using errcode = 'insufficient_privilege';
  end if;
  if v_t.status = 'in_progress' then
    perform private.finalize_attempt(p_attempt,
      case when v_t.expires_at is not null and now() > v_t.expires_at + interval '30 seconds' then 'expired' else 'submitted' end::public.attempt_status);
  end if;
  select * into v_t from public.assessment_attempts where id = p_attempt;
  return jsonb_build_object('status', v_t.status, 'score_percent', v_t.score_percent, 'passed', v_t.passed);
end;
$$;

-- Result of a finished attempt. Correct answers and explanations are revealed only
-- once the learner has passed or has no attempts left, so retakes stay meaningful.
create function public.get_attempt_result(p_attempt uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.assessment_attempts;
  v_max integer;
  v_used integer;
  v_reveal boolean;
begin
  perform private.expire_attempts((select auth.uid()));
  select * into v_t from public.assessment_attempts where id = p_attempt and user_id = (select auth.uid());
  if v_t.id is null then
    raise exception 'Attempt not found' using errcode = 'insufficient_privilege';
  end if;
  if v_t.status = 'in_progress' then
    raise exception 'This attempt has not been submitted yet' using errcode = 'check_violation';
  end if;
  select a.max_attempts into v_max from public.training_assignments a where a.id = v_t.assignment_id;
  select count(*) into v_used from public.assessment_attempts where user_assignment_id = v_t.user_assignment_id;
  v_reveal := v_t.passed or exists (select 1 from public.assessment_attempts where user_assignment_id = v_t.user_assignment_id and passed)
              or v_used >= v_max;
  return jsonb_build_object(
    'id', v_t.id,
    'assignment_id', v_t.assignment_id,
    'status', v_t.status,
    'attempt_no', v_t.attempt_no,
    'attempts_used', v_used,
    'max_attempts', v_max,
    'started_at', v_t.started_at,
    'submitted_at', v_t.submitted_at,
    'total_questions', v_t.total_questions,
    'correct_count', v_t.correct_count,
    'score_percent', v_t.score_percent,
    'pass_percentage', v_t.pass_percentage,
    'passed', v_t.passed,
    'answers_revealed', v_reveal,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id,
               'position', aq.position,
               'type', q.type,
               'scenario', q.scenario,
               'prompt', q.prompt,
               'is_correct', aq.is_correct,
               'explanation', case when v_reveal then q.explanation end,
               'options', (select jsonb_agg(jsonb_build_object(
                                 'id', o.id,
                                 'text', o.text,
                                 'selected', o.id = any (aq.selected),
                                 'correct', case when v_reveal then o.is_correct end)
                               order by array_position(aq.option_order, o.id))
                             from public.assessment_options o where o.id = any (aq.option_order))
             ) order by aq.position)
      from public.attempt_questions aq
      join public.assessment_questions q on q.id = aq.question_id
      where aq.attempt_id = v_t.id), '[]'::jsonb)
  );
end;
$$;

-- The caller's assessments: availability, size, attempts and best result (no question content).
create function public.my_assessments()
returns table (
  user_assignment_id uuid,
  assignment_id uuid,
  has_assessment boolean,
  question_count integer,
  time_limit_minutes integer,
  pass_percentage integer,
  max_attempts integer,
  attempts_used integer,
  best_score numeric,
  passed boolean,
  open_attempt_id uuid,
  open_expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    ua.id,
    ua.assignment_id,
    private.assignment_has_assessment(ua.assignment_id),
    coalesce((
      select sum(least(coalesce(s.question_count, 10), (select count(*) from public.assessment_questions q
                                                         where q.module_id = am.module_id and q.status = 'approved')))::integer
      from public.assignment_modules am
      left join public.module_quiz_settings s on s.module_id = am.module_id
      where am.assignment_id = ua.assignment_id), 0),
    a.time_limit_minutes,
    a.pass_percentage,
    a.max_attempts,
    (select count(*)::integer from public.assessment_attempts t where t.user_assignment_id = ua.id),
    (select max(t.score_percent) from public.assessment_attempts t where t.user_assignment_id = ua.id),
    coalesce((select bool_or(t.passed) from public.assessment_attempts t where t.user_assignment_id = ua.id), false),
    (select t.id from public.assessment_attempts t where t.user_assignment_id = ua.id and t.status = 'in_progress'),
    (select t.expires_at from public.assessment_attempts t where t.user_assignment_id = ua.id and t.status = 'in_progress')
  from public.user_assignments ua
  join public.training_assignments a on a.id = ua.assignment_id
  where ua.user_id = (select auth.uid())
    and ua.assignment_id in (select private.learner_assignment_ids());
$$;
revoke all on function public.my_assessments() from public, anon;
grant execute on function public.my_assessments() to authenticated;

revoke all on function public.save_question(uuid, uuid, public.question_type, text, text, text, jsonb, boolean),
  public.delete_question(uuid), public.review_question(uuid, text, boolean), public.set_module_quiz(uuid, integer),
  public.start_assessment(uuid), public.get_attempt(uuid), public.save_attempt_answer(uuid, uuid, uuid[]),
  public.submit_assessment(uuid), public.get_attempt_result(uuid) from public, anon;
grant execute on function public.save_question(uuid, uuid, public.question_type, text, text, text, jsonb, boolean),
  public.delete_question(uuid), public.review_question(uuid, text, boolean), public.set_module_quiz(uuid, integer),
  public.start_assessment(uuid), public.get_attempt(uuid), public.save_attempt_answer(uuid, uuid, uuid[]),
  public.submit_assessment(uuid), public.get_attempt_result(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Privileges and RLS: read-only tables; answer keys readable only by content managers.
-- -----------------------------------------------------------------------------
revoke all on public.assessment_questions, public.assessment_options, public.module_quiz_settings,
              public.assessment_attempts, public.attempt_questions from anon, authenticated;
grant select on public.assessment_questions, public.assessment_options, public.module_quiz_settings,
                public.assessment_attempts to authenticated;
-- attempt_questions: no direct access (answers flow through get_attempt / get_attempt_result).

alter table public.assessment_questions enable row level security;
alter table public.assessment_options enable row level security;
alter table public.module_quiz_settings enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.attempt_questions enable row level security;

create policy assessment_questions_select on public.assessment_questions for select to authenticated
  using (private.can_manage_module(organization_id));
create policy assessment_options_select on public.assessment_options for select to authenticated
  using (exists (select 1 from public.assessment_questions q where q.id = question_id));
create policy module_quiz_settings_select on public.module_quiz_settings for select to authenticated
  using (private.can_manage_module(organization_id));
create policy assessment_attempts_select on public.assessment_attempts for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_org_role(organization_id, array['org_admin']::public.member_role[])
    or member_id in (select private.coordinated_member_ids())
  );

-- Results summary per assignee (best and latest attempt), for admin and coordinator views.
create view public.assessment_results with (security_invoker = true) as
select
  t.user_assignment_id,
  t.organization_id,
  t.assignment_id,
  t.member_id,
  t.user_id,
  count(*)::integer as attempts,
  max(t.score_percent) as best_score,
  bool_or(coalesce(t.passed, false)) as passed,
  max(t.submitted_at) as last_submitted_at
from public.assessment_attempts t
where t.status <> 'in_progress'
group by t.user_assignment_id, t.organization_id, t.assignment_id, t.member_id, t.user_id;
revoke all on public.assessment_results from anon, authenticated;
grant select on public.assessment_results to authenticated;

select cron.schedule('grc-expire-attempts', '*/10 * * * *', 'select private.expire_attempts()');
