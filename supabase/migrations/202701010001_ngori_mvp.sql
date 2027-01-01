-- Ngori Report MVP schema, row-level security, storage policies, and RPCs.
-- Apply via `supabase db push` or the Supabase SQL Editor (see README.md).


-- ---------------------------------------------------------------------------
-- Sequences and reference numbers
-- ---------------------------------------------------------------------------
create sequence if not exists public.case_reference_seq start with 1 increment by 1;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  role text not null default 'reporter' check (role in ('reporter', 'officer', 'supervisor')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  verification_status text not null default 'unverified' check (verification_status in ('unverified', 'verified')),
  created_at timestamptz not null default now()
);

create table if not exists public.handling_targets (
  category text primary key,
  review_due_hours integer not null check (review_due_hours > 0),
  resolution_due_hours integer not null check (resolution_due_hours > 0),
  updated_at timestamptz not null default now()
);

insert into public.handling_targets (category, review_due_hours, resolution_due_hours) values
  ('theft', 72, 720),
  ('robbery', 24, 504),
  ('assault', 48, 504),
  ('sexual_violence', 24, 720),
  ('domestic_violence', 24, 336),
  ('fraud', 96, 1440),
  ('cybercrime', 96, 1440),
  ('corruption_bribery', 72, 1080),
  ('police_misconduct', 48, 720),
  ('other', 72, 720)
on conflict (category) do nothing;

create table if not exists public.cases (
  id uuid primary key default gen_random_uuid(),
  reference_number text not null unique,
  reporter_id uuid not null references public.profiles(id),
  category text not null check (category in (
    'theft', 'robbery', 'assault', 'sexual_violence', 'domestic_violence',
    'fraud', 'cybercrime', 'corruption_bribery', 'police_misconduct', 'other'
  )),
  description text not null check (char_length(btrim(description)) >= 20),
  incident_datetime timestamptz not null,
  location text not null check (char_length(btrim(location)) >= 3),
  contact_info text,
  status text not null default 'submitted' check (status in (
    'submitted', 'under_review', 'awaiting_information', 'in_progress',
    'referred', 'resolved', 'closed'
  )),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assigned_officer_id uuid references public.profiles(id),
  verification_decision text check (verification_decision in ('accepted', 'requires_information', 'referred')),
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists cases_reporter_idx on public.cases (reporter_id, created_at desc);
create index if not exists cases_assigned_idx on public.cases (assigned_officer_id, status);
create index if not exists cases_status_idx on public.cases (status, created_at desc);

create table if not exists public.case_assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  assigned_to uuid not null references public.profiles(id),
  assigned_by uuid not null references public.profiles(id),
  assigned_at timestamptz not null default now(),
  ended_at timestamptz
);

create index if not exists case_assignments_case_idx on public.case_assignments (case_id, assigned_at desc);

create table if not exists public.case_status_history (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  previous_status text,
  new_status text not null,
  changed_by uuid not null references public.profiles(id),
  public_update text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists case_status_history_case_idx on public.case_status_history (case_id, created_at asc);

-- Internal notes live in a SEPARATE table from public status history so that
-- reporters can never read internal notes via direct table/PostgREST queries.
create table if not exists public.case_internal_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  note text not null check (char_length(btrim(note)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists case_internal_notes_case_idx on public.case_internal_notes (case_id, created_at desc);

create table if not exists public.case_documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id),
  storage_key text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  file_hash text,
  document_classification text not null default 'supporting_evidence',
  access_level text not null default 'reporter_and_staff' check (access_level in ('reporter_and_staff', 'staff_only')),
  created_at timestamptz not null default now()
);

create index if not exists case_documents_case_idx on public.case_documents (case_id, created_at desc);

create table if not exists public.ai_assessments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  model_version text not null,
  suggested_category text not null,
  suggested_subcategory text,
  classification_rationale text not null default '',
  summary text not null default '',
  legal_references jsonb not null default '[]'::jsonb,
  missing_information jsonb not null default '[]'::jsonb,
  suggested_actions jsonb not null default '[]'::jsonb,
  progress_assessment text not null default '',
  limitations text not null,
  review_status text not null default 'pending' check (review_status in ('pending', 'accepted', 'corrected', 'rejected')),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  human_review_notes text,
  corrected_category text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists ai_assessments_case_idx on public.ai_assessments (case_id, created_at desc);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  case_id uuid references public.cases(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_events_case_idx on public.audit_events (case_id, created_at desc);
create index if not exists audit_events_created_idx on public.audit_events (created_at desc);

create table if not exists public.case_outcomes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.cases(id) on delete cascade,
  outcome_category text not null,
  closure_reason text not null,
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.reporter_feedback (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.cases(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id),
  rating integer not null check (rating between 1 and 5),
  feedback text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  case_id uuid references public.cases(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Security-definer helper predicates (avoid RLS recursion)
-- ---------------------------------------------------------------------------
create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('officer', 'supervisor'), false);
$$;

create or replace function public.is_supervisor()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'supervisor', false);
$$;

create or replace function public.can_view_case(p_case_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.cases c
    where c.id = p_case_id
      and (
        public.is_supervisor()
        or c.reporter_id = auth.uid()
        or (
          public.my_role() = 'officer'
          and (c.assigned_officer_id is null or c.assigned_officer_id = auth.uid())
        )
      )
  );
$$;

create or replace function public.can_work_case(p_case_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.cases c
    where c.id = p_case_id
      and (
        public.is_supervisor()
        or (public.my_role() = 'officer' and c.assigned_officer_id = auth.uid())
      )
  );
$$;

create or replace function public.is_case_overdue(
  p_status text, p_created_at timestamptz, p_review_hours integer, p_resolution_hours integer
) returns boolean language sql stable as $$
  select case
    when p_status in ('closed', 'referred') then false
    when p_status in ('submitted', 'under_review')
         and now() > p_created_at + make_interval(hours => p_review_hours) then true
    when now() > p_created_at + make_interval(hours => p_resolution_hours) then true
    else false
  end;
$$;

-- ---------------------------------------------------------------------------
-- RLS + privileges
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.handling_targets enable row level security;
alter table public.cases enable row level security;
alter table public.case_assignments enable row level security;
alter table public.case_status_history enable row level security;
alter table public.case_internal_notes enable row level security;
alter table public.case_documents enable row level security;
alter table public.ai_assessments enable row level security;
alter table public.audit_events enable row level security;
alter table public.case_outcomes enable row level security;
alter table public.reporter_feedback enable row level security;
alter table public.notifications enable row level security;

revoke all on public.profiles, public.handling_targets, public.cases,
  public.case_assignments, public.case_status_history, public.case_internal_notes,
  public.case_documents, public.ai_assessments, public.audit_events,
  public.case_outcomes, public.reporter_feedback, public.notifications
  from anon, authenticated;

grant select on public.profiles to authenticated;
grant select on public.handling_targets to authenticated;
grant select on public.cases to authenticated;
grant select on public.case_assignments to authenticated;
grant select on public.case_status_history to authenticated;
grant select on public.case_internal_notes to authenticated;
grant select on public.case_documents to authenticated;
grant select on public.ai_assessments to authenticated;
grant select on public.audit_events to authenticated;
grant select on public.case_outcomes to authenticated;
grant select on public.reporter_feedback to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Policies (recreate cleanly if re-run)
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());

drop policy if exists targets_select on public.handling_targets;
create policy targets_select on public.handling_targets for select to authenticated
  using (true);

drop policy if exists cases_select on public.cases;
create policy cases_select on public.cases for select to authenticated
  using (public.can_view_case(id));

drop policy if exists assignments_select on public.case_assignments;
create policy assignments_select on public.case_assignments for select to authenticated
  using (public.can_view_case(case_id) and public.is_staff());

drop policy if exists history_select on public.case_status_history;
create policy history_select on public.case_status_history for select to authenticated
  using (public.can_view_case(case_id));

drop policy if exists internal_notes_select on public.case_internal_notes;
create policy internal_notes_select on public.case_internal_notes for select to authenticated
  using (public.can_work_case(case_id));

drop policy if exists documents_select on public.case_documents;
create policy documents_select on public.case_documents for select to authenticated
  using (
    public.can_view_case(case_id)
    and (access_level = 'reporter_and_staff' or public.is_staff())
  );

drop policy if exists ai_select on public.ai_assessments;
create policy ai_select on public.ai_assessments for select to authenticated
  using (public.is_staff() and public.can_view_case(case_id));

drop policy if exists audit_select on public.audit_events;
create policy audit_select on public.audit_events for select to authenticated
  using (
    public.is_supervisor()
    or (public.is_staff() and case_id is not null and public.can_view_case(case_id))
  );

drop policy if exists outcomes_select on public.case_outcomes;
create policy outcomes_select on public.case_outcomes for select to authenticated
  using (public.can_view_case(case_id));

drop policy if exists feedback_select on public.reporter_feedback;
create policy feedback_select on public.reporter_feedback for select to authenticated
  using (
    reporter_id = auth.uid()
    or (public.is_staff() and public.can_view_case(case_id))
  );

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- User bootstrap trigger
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(coalesce(new.email, ''), '@', 1)), coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, name, email)
select id, coalesce(raw_user_meta_data->>'name', split_part(coalesce(email, ''), '@', 1)), coalesce(email, '')
from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- RPCs (all writes go through audited, permission-checked functions)
-- ---------------------------------------------------------------------------
create or replace function public.create_case(
  p_category text, p_description text, p_incident_datetime timestamptz,
  p_location text, p_contact_info text default null, p_priority text default 'medium',
  p_is_demo boolean default false
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_ref text;
  v_attempt int := 0;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and account_status <> 'active') then
    raise exception 'Account is not active' using errcode = '42501';
  end if;
  if p_category not in ('theft','robbery','assault','sexual_violence','domestic_violence','fraud','cybercrime','corruption_bribery','police_misconduct','other') then
    raise exception 'Invalid category' using errcode = '22023';
  end if;
  if char_length(btrim(p_description)) < 20 then
    raise exception 'Description must be at least 20 characters' using errcode = '22023';
  end if;
  if char_length(btrim(p_location)) < 3 then
    raise exception 'Location is required' using errcode = '22023';
  end if;
  if p_incident_datetime > now() + interval '5 minutes' then
    raise exception 'Incident date cannot be in the future' using errcode = '22023';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_ref := 'NGR-' || to_char(now() at time zone 'UTC', 'YYYY') || '-' || lpad(nextval('public.case_reference_seq')::text, 6, '0');
    begin
      insert into public.cases (
        reference_number, reporter_id, category, description, incident_datetime,
        location, contact_info, priority, is_demo
      ) values (
        v_ref, auth.uid(), p_category, btrim(p_description), p_incident_datetime,
        btrim(p_location), nullif(btrim(coalesce(p_contact_info, '')), ''),
        case when p_priority in ('low','medium','high','urgent') then p_priority else 'medium' end,
        coalesce(p_is_demo, false) and public.is_staff()
      ) returning id into v_id;
      exit;
    exception when unique_violation then
      if v_attempt >= 5 then raise; end if;
    end;
  end loop;

  insert into public.case_status_history (case_id, previous_status, new_status, changed_by, public_update)
  values (v_id, null, 'submitted', auth.uid(), 'Report submitted and received. An officer will review the details.');

  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), v_id, 'case_created', 'case', v_id::text, jsonb_build_object('reference_number', v_ref, 'category', p_category));

  return jsonb_build_object('id', v_id, 'reference_number', v_ref);
end;
$$;

create or replace function public.update_case_status(
  p_case_id uuid, p_new_status text, p_public_update text,
  p_priority text default null, p_verification_decision text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_prev text;
  v_reporter uuid;
  v_ref text;
  v_decision text;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select status, reporter_id, reference_number into v_prev, v_reporter, v_ref
  from public.cases where id = p_case_id for update;

  if not found then raise exception 'Case not found' using errcode = 'P0002'; end if;
  if not public.can_work_case(p_case_id) then
    raise exception 'Only the assigned officer or a supervisor can update this case' using errcode = '42501';
  end if;
  if p_new_status not in ('submitted','under_review','awaiting_information','in_progress','referred','resolved','closed') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_public_update, ''))) < 5 then
    raise exception 'A public progress update for the reporter is required' using errcode = '22023';
  end if;
  if p_verification_decision is not null and p_verification_decision not in ('accepted', 'requires_information', 'referred') then
    raise exception 'Invalid verification decision' using errcode = '22023';
  end if;
  if v_prev = 'closed' and p_new_status <> 'closed' and not public.is_supervisor() then
    raise exception 'Only a supervisor can reopen a closed case' using errcode = '42501';
  end if;

  v_decision := case
    when p_verification_decision is not null then p_verification_decision
    when p_new_status = 'awaiting_information' then 'requires_information'
    when p_new_status = 'referred' then 'referred'
    when p_new_status in ('in_progress', 'resolved') then 'accepted'
    else null
  end;

  update public.cases set
    status = p_new_status,
    priority = case when p_priority in ('low','medium','high','urgent') then p_priority else priority end,
    verification_decision = coalesce(v_decision, verification_decision),
    verified_by = case when v_decision is not null then auth.uid() else verified_by end,
    verified_at = case when v_decision is not null then now() else verified_at end,
    closed_at = case when p_new_status in ('closed', 'referred') then coalesce(closed_at, now()) else null end,
    updated_at = now()
  where id = p_case_id;

  insert into public.case_status_history (case_id, previous_status, new_status, changed_by, public_update)
  values (p_case_id, v_prev, p_new_status, auth.uid(), btrim(p_public_update));

  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_case_id, 'case_status_changed', 'case', p_case_id::text,
    jsonb_build_object('previous_status', v_prev, 'new_status', p_new_status, 'verification_decision', v_decision));

  insert into public.notifications (user_id, case_id, title, body)
  values (v_reporter, p_case_id, 'Case ' || v_ref || ' updated',
    'Status changed from ' || v_prev || ' to ' || p_new_status || '.');
end;
$$;

create or replace function public.add_internal_note(p_case_id uuid, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if not public.can_work_case(p_case_id) then
    raise exception 'Only the assigned officer or a supervisor can add internal notes' using errcode = '42501';
  end if;
  insert into public.case_internal_notes (case_id, author_id, note)
  values (p_case_id, auth.uid(), btrim(p_note)) returning id into v_id;
  insert into public.audit_events (actor_id, case_id, action, target_type, target_id)
  values (auth.uid(), p_case_id, 'internal_note_added', 'case_internal_note', v_id::text);
  return v_id;
end;
$$;

create or replace function public.assign_case(p_case_id uuid, p_officer_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_reporter uuid;
  v_ref text;
  v_prev text;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select reporter_id, reference_number, status into v_reporter, v_ref, v_prev
  from public.cases where id = p_case_id for update;
  if v_reporter is null then raise exception 'Case not found' using errcode = 'P0002'; end if;

  if not public.is_supervisor() then
    if public.my_role() <> 'officer' or p_officer_id <> auth.uid() then
      raise exception 'Officers can only self-assign; only supervisors can assign other officers' using errcode = '42501';
    end if;
    if v_prev <> 'submitted' and exists (
      select 1 from public.cases where id = p_case_id and assigned_officer_id is not null and assigned_officer_id <> auth.uid()
    ) then
      raise exception 'Case is already assigned to another officer' using errcode = '42501';
    end if;
  end if;

  if not exists (select 1 from public.profiles where id = p_officer_id and role in ('officer', 'supervisor') and account_status = 'active') then
    raise exception 'Assignee must be an active officer or supervisor' using errcode = '22023';
  end if;

  update public.case_assignments set ended_at = now()
  where case_id = p_case_id and ended_at is null and assigned_to <> p_officer_id;

  if not exists (select 1 from public.case_assignments where case_id = p_case_id and assigned_to = p_officer_id and ended_at is null) then
    insert into public.case_assignments (case_id, assigned_to, assigned_by)
    values (p_case_id, p_officer_id, auth.uid());
  end if;

  update public.cases set
    assigned_officer_id = p_officer_id,
    status = case when status = 'submitted' then 'under_review' else status end,
    updated_at = now()
  where id = p_case_id;

  if v_prev = 'submitted' then
    insert into public.case_status_history (case_id, previous_status, new_status, changed_by, public_update)
    values (p_case_id, 'submitted', 'under_review', auth.uid(), 'Your report has been assigned to an officer and is under review.');
  end if;

  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_case_id, 'case_assigned', 'profile', p_officer_id::text, jsonb_build_object('assigned_to', p_officer_id));

  insert into public.notifications (user_id, case_id, title, body)
  values (v_reporter, p_case_id, 'Case ' || v_ref || ' update', 'Your report is under review and has been assigned to an investigating officer.');
end;
$$;

create or replace function public.record_document_metadata(
  p_case_id uuid, p_storage_key text, p_file_name text, p_mime_type text,
  p_size_bytes integer, p_file_hash text, p_classification text, p_access_level text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if not public.can_view_case(p_case_id) then
    raise exception 'Not authorized to upload to this case' using errcode = '42501';
  end if;
  if p_access_level = 'staff_only' and not public.is_staff() then
    raise exception 'Only staff can set staff-only document access' using errcode = '42501';
  end if;
  if p_size_bytes <= 0 or p_size_bytes > 10485760 then
    raise exception 'Invalid file size' using errcode = '22023';
  end if;

  insert into public.case_documents (
    case_id, uploaded_by, storage_key, file_name, mime_type, size_bytes, file_hash,
    document_classification, access_level
  ) values (
    p_case_id, auth.uid(), p_storage_key, p_file_name, p_mime_type, p_size_bytes, p_file_hash,
    coalesce(nullif(p_classification, ''), 'supporting_evidence'),
    coalesce(nullif(p_access_level, ''), 'reporter_and_staff')
  ) returning id into v_id;

  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_case_id, 'document_uploaded', 'case_document', v_id::text,
    jsonb_build_object('file_name', p_file_name, 'access_level', p_access_level));
  return v_id;
end;
$$;

create or replace function public.close_case(
  p_case_id uuid, p_outcome_category text, p_closure_reason text, p_public_update text
) returns void language plpgsql security definer set search_path = public as $$
declare v_prev text; v_reporter uuid; v_ref text;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if not public.can_work_case(p_case_id) then
    raise exception 'Only the assigned officer or a supervisor can close this case' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_closure_reason, ''))) < 10 then
    raise exception 'Closure reason must be at least 10 characters' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_public_update, ''))) < 5 then
    raise exception 'A public update for the reporter is required' using errcode = '22023';
  end if;

  select status, reporter_id, reference_number into v_prev, v_reporter, v_ref from public.cases where id = p_case_id for update;
  if v_prev is null then raise exception 'Case not found' using errcode = 'P0002'; end if;

  insert into public.case_outcomes (case_id, outcome_category, closure_reason, recorded_by)
  values (p_case_id, p_outcome_category, btrim(p_closure_reason), auth.uid())
  on conflict (case_id) do update set
    outcome_category = excluded.outcome_category,
    closure_reason = excluded.closure_reason,
    recorded_by = excluded.recorded_by,
    created_at = now();

  update public.cases set status = 'closed', closed_at = now(), updated_at = now() where id = p_case_id;

  insert into public.case_status_history (case_id, previous_status, new_status, changed_by, public_update)
  values (p_case_id, v_prev, 'closed', auth.uid(), btrim(p_public_update));

  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_case_id, 'case_closed', 'case_outcome', p_case_id::text,
    jsonb_build_object('outcome_category', p_outcome_category));

  insert into public.notifications (user_id, case_id, title, body)
  values (v_reporter, p_case_id, 'Case ' || v_ref || ' closed', 'An outcome has been recorded. You can now view the outcome and leave handling feedback.');
end;
$$;

create or replace function public.submit_feedback(p_case_id uuid, p_rating integer, p_feedback text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.cases c where c.id = p_case_id and c.reporter_id = auth.uid() and c.status in ('resolved', 'closed')
  ) then
    raise exception 'Feedback can only be submitted by the reporter for resolved or closed cases' using errcode = '42501';
  end if;
  if p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be between 1 and 5' using errcode = '22023';
  end if;
  insert into public.reporter_feedback (case_id, reporter_id, rating, feedback)
  values (p_case_id, auth.uid(), p_rating, left(coalesce(p_feedback, ''), 2000))
  on conflict (case_id) do update set rating = excluded.rating, feedback = excluded.feedback, created_at = now()
  returning id into v_id;

  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_case_id, 'feedback_submitted', 'reporter_feedback', v_id::text, jsonb_build_object('rating', p_rating));
  return v_id;
end;
$$;

create or replace function public.save_ai_assessment(p_case_id uuid, p_payload jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if not public.can_view_case(p_case_id) then
    raise exception 'Not authorized to analyze this case' using errcode = '42501';
  end if;
  -- Reporters may only trigger the initial automatic assessment, never arbitrary rewrites.
  if not public.is_staff() and exists (select 1 from public.ai_assessments a where a.case_id = p_case_id) then
    raise exception 'Initial assessment already exists' using errcode = '42501';
  end if;

  insert into public.ai_assessments (
    case_id, model_version, suggested_category, suggested_subcategory, classification_rationale,
    summary, legal_references, missing_information, suggested_actions, progress_assessment,
    limitations, created_by
  ) values (
    p_case_id,
    p_payload->>'model_version',
    p_payload->>'suggested_category',
    p_payload->>'suggested_subcategory',
    p_payload->>'classification_rationale',
    p_payload->>'summary',
    coalesce(p_payload->'legal_references', '[]'::jsonb),
    coalesce(p_payload->'missing_information', '[]'::jsonb),
    coalesce(p_payload->'suggested_actions', '[]'::jsonb),
    p_payload->>'progress_assessment',
    p_payload->>'limitations',
    auth.uid()
  ) returning id into v_id;

  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_case_id, 'ai_assessment_created', 'ai_assessment', v_id::text,
    jsonb_build_object('model_version', p_payload->>'model_version', 'suggested_category', p_payload->>'suggested_category'));
  return v_id;
end;
$$;

create or replace function public.review_ai_assessment(
  p_assessment_id uuid, p_review_status text, p_review_notes text,
  p_corrected_category text default null, p_apply_category boolean default false
) returns void language plpgsql security definer set search_path = public as $$
declare v_case_id uuid; v_old_cat text;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select case_id, suggested_category into v_case_id, v_old_cat from public.ai_assessments where id = p_assessment_id;
  if v_case_id is null then raise exception 'Assessment not found' using errcode = 'P0002'; end if;
  if not public.is_staff() or not public.can_view_case(v_case_id) then
    raise exception 'Not authorized to review assessments for this case' using errcode = '42501';
  end if;
  if p_review_status not in ('accepted', 'corrected', 'rejected') then
    raise exception 'Invalid review status' using errcode = '22023';
  end if;

  update public.ai_assessments set
    review_status = p_review_status,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    human_review_notes = nullif(btrim(coalesce(p_review_notes, '')), ''),
    corrected_category = case when p_review_status = 'corrected' then p_corrected_category else null end
  where id = p_assessment_id;

  if p_review_status = 'corrected' and p_apply_category and p_corrected_category is not null
     and p_corrected_category in ('theft','robbery','assault','sexual_violence','domestic_violence','fraud','cybercrime','corruption_bribery','police_misconduct','other') then
    update public.cases set category = p_corrected_category, updated_at = now() where id = v_case_id;
  end if;

  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), v_case_id, 'ai_assessment_reviewed', 'ai_assessment', p_assessment_id::text,
    jsonb_build_object('review_status', p_review_status, 'previous_suggested_category', v_old_cat, 'corrected_category', p_corrected_category, 'notes', left(coalesce(p_review_notes, ''), 500)));
end;
$$;

create or replace function public.log_document_access(p_document_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_case_id uuid; v_name text;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select case_id, file_name into v_case_id, v_name from public.case_documents where id = p_document_id;
  if v_case_id is null or not public.can_view_case(v_case_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), v_case_id, 'document_downloaded', 'case_document', p_document_id::text, jsonb_build_object('file_name', v_name));
end;
$$;

create or replace function public.set_user_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if not public.is_supervisor() then
    raise exception 'Only supervisors can manage user roles' using errcode = '42501';
  end if;
  if p_role not in ('reporter', 'officer', 'supervisor') then
    raise exception 'Invalid role' using errcode = '22023';
  end if;
  select role into v_old from public.profiles where id = p_user_id;
  update public.profiles set role = p_role where id = p_user_id;
  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), null, 'user_role_changed', 'profile', p_user_id::text, jsonb_build_object('previous_role', v_old, 'new_role', p_role));
end;
$$;

create or replace function public.set_account_status(p_user_id uuid, p_status text, p_verification_status text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if not public.is_supervisor() then
    raise exception 'Only supervisors can update account status' using errcode = '42501';
  end if;
  if p_status not in ('active', 'suspended') then raise exception 'Invalid status' using errcode = '22023'; end if;
  update public.profiles set
    account_status = p_status,
    verification_status = case when p_verification_status in ('unverified', 'verified') then p_verification_status else verification_status end
  where id = p_user_id;
  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), null, 'account_status_changed', 'profile', p_user_id::text, jsonb_build_object('account_status', p_status, 'verification_status', p_verification_status));
end;
$$;

create or replace function public.update_handling_target(p_category text, p_review_due_hours integer, p_resolution_due_hours integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if not public.is_supervisor() then raise exception 'Only supervisors can update handling targets' using errcode = '42501'; end if;
  if p_review_due_hours <= 0 or p_resolution_due_hours <= p_review_due_hours then
    raise exception 'Targets must be positive and resolution target must exceed review target' using errcode = '22023';
  end if;
  update public.handling_targets set
    review_due_hours = p_review_due_hours, resolution_due_hours = p_resolution_due_hours, updated_at = now()
  where category = p_category;
  insert into public.audit_events (actor_id, case_id, action, target_type, target_id, metadata)
  values (auth.uid(), null, 'handling_target_updated', 'handling_target', p_category,
    jsonb_build_object('review_due_hours', p_review_due_hours, 'resolution_due_hours', p_resolution_due_hours));
end;
$$;

-- Public aggregate statistics: security definer returns ONLY aggregates, never case rows.
create or replace function public._public_stats_block(p_scope text)
returns jsonb language sql stable security definer set search_path = public as $$
  with m as (
    select c.id, c.category, c.status, c.created_at, c.closed_at,
      public.is_case_overdue(c.status, c.created_at, t.review_due_hours, t.resolution_due_hours) as overdue,
      (select min(h.created_at) from public.case_status_history h
        where h.case_id = c.id and h.changed_by <> c.reporter_id and h.previous_status is not null) as first_staff_action
    from public.cases c
    join public.handling_targets t on t.category = c.category
    where (p_scope = 'demo' and c.is_demo) or (p_scope = 'live' and not c.is_demo)
  )
  select jsonb_build_object(
    'total_cases', (select count(*)::int from m),
    'open_cases', (select count(*)::int from m where status not in ('closed', 'referred')),
    'closed_cases', (select count(*)::int from m where status = 'closed'),
    'overdue_cases', (select count(*)::int from m where overdue),
    'avg_first_response_hours', (select coalesce(round(avg(extract(epoch from (first_staff_action - created_at)) / 3600.0)::numeric, 1), 0) from m where first_staff_action is not null),
    'avg_resolution_hours', (select coalesce(round(avg(extract(epoch from (closed_at - created_at)) / 3600.0)::numeric, 1), 0) from m where closed_at is not null),
    'by_category', coalesce((
      select jsonb_agg(jsonb_build_object('category', s.category, 'count', s.cnt, 'closed', s.closed_cnt) order by s.cnt desc, s.category)
      from (select category, count(*)::int cnt, count(*) filter (where status = 'closed')::int closed_cnt from m group by category) s
    ), '[]'::jsonb),
    'by_status', coalesce((
      select jsonb_agg(jsonb_build_object('status', s.status, 'count', s.cnt) order by s.cnt desc, s.status)
      from (select status, count(*)::int cnt from m group by status) s
    ), '[]'::jsonb)
  );
$$;

create or replace function public.get_public_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'generated_at', now(),
    'demo', public._public_stats_block('demo'),
    'live', public._public_stats_block('live')
  );
$$;

-- Function execute privileges
-- ---------------------------------------------------------------------------
revoke all on all functions in schema public from public, anon;

-- Helpers used inside RLS policies must be executable by authenticated users.
grant execute on function public.my_role() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_supervisor() to authenticated;
grant execute on function public.can_view_case(uuid) to authenticated;
grant execute on function public.can_work_case(uuid) to authenticated;
grant execute on function public.is_case_overdue(text, timestamptz, integer, integer) to authenticated;

grant execute on function public.create_case(text, text, timestamptz, text, text, text, boolean) to authenticated;
grant execute on function public.update_case_status(uuid, text, text, text, text) to authenticated;
grant execute on function public.add_internal_note(uuid, text) to authenticated;
grant execute on function public.assign_case(uuid, uuid) to authenticated;
grant execute on function public.record_document_metadata(uuid, text, text, text, integer, text, text, text) to authenticated;
grant execute on function public.close_case(uuid, text, text, text) to authenticated;
grant execute on function public.submit_feedback(uuid, integer, text) to authenticated;
grant execute on function public.save_ai_assessment(uuid, jsonb) to authenticated;
grant execute on function public.review_ai_assessment(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.log_document_access(uuid) to authenticated;
grant execute on function public.set_user_role(uuid, text) to authenticated;
grant execute on function public.set_account_status(uuid, text, text) to authenticated;
grant execute on function public.update_handling_target(text, integer, integer) to authenticated;

-- Public dashboard aggregates available to anonymous visitors.
grant execute on function public.get_public_stats() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Private Storage bucket and policies
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'case-documents', 'case-documents', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set public = false;

drop policy if exists ngori_docs_insert on storage.objects;
create policy ngori_docs_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'case-documents'
    and coalesce((storage.foldername(name))[1], '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.can_view_case(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists ngori_docs_select on storage.objects;
create policy ngori_docs_select on storage.objects for select to authenticated
  using (
    bucket_id = 'case-documents'
    and exists (
      select 1 from public.case_documents d
      where d.storage_key = name
        and public.can_view_case(d.case_id)
        and (d.access_level = 'reporter_and_staff' or public.is_staff())
    )
  );

-- Service role bypasses RLS for server-side signed URL generation and seeding.
