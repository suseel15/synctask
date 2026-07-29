-- ============================================================================
-- SyncTask — Supabase Postgres schema + RLS policies (single migration)
-- Part A (collaboration) + Part B (wellbeing) + Part C (admin/consent)
-- ============================================================================

-- Extensions -----------------------------------------------------------------
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- Schema ---------------------------------------------------------------------

create table if not exists users (
  id uuid primary key default uuid_generate_v4(),
  email text unique not null,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists teams (
  id uuid primary key default uuid_generate_v4(),
  admin_id uuid not null references users(id) on delete cascade,
  name text not null,
  watchlist_apps jsonb not null default '["WhatsApp","Instagram","YouTube"]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists team_members (
  id uuid primary key default uuid_generate_v4(),
  team_id uuid not null references teams(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null check (role in ('admin','member')),
  status text not null default 'active' check (status in ('active','removed')),
  monitoring_consent boolean not null default false,
  monitoring_consent_at timestamptz,
  joined_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create table if not exists connections (
  id uuid primary key default uuid_generate_v4(),
  user_a_id uuid not null references users(id) on delete cascade,
  user_b_id uuid not null references users(id) on delete cascade,
  status text not null default 'active' check (status in ('active','ended')),
  connected_at timestamptz not null default now(),
  check (user_a_id <> user_b_id)
);

create table if not exists tasks (
  id uuid primary key default uuid_generate_v4(),
  team_id uuid references teams(id) on delete cascade,
  connection_id uuid references connections(id) on delete cascade,
  created_by uuid not null references users(id) on delete cascade,
  assigned_to uuid references users(id) on delete set null,
  type text not null check (type in ('personal','shared')),
  assignment_mode text not null check (assignment_mode in ('assigned','open')),
  title text not null,
  due_date date,
  working_on_it boolean not null default false,
  status text not null default 'pending' check (status in ('pending','in_progress','completed','overdue')),
  claimed_at timestamptz,
  completed_by uuid references users(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (team_id is not null and connection_id is null) or
    (team_id is null and connection_id is not null) or
    (team_id is null and connection_id is null) -- personal solo task
  )
);

create table if not exists activities (
  id uuid primary key default uuid_generate_v4(),
  team_id uuid references teams(id) on delete cascade,
  connection_id uuid references connections(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  task_id uuid references tasks(id) on delete cascade,
  action_type text not null,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key default uuid_generate_v4(),
  team_id uuid references teams(id) on delete cascade,
  connection_id uuid references connections(id) on delete cascade,
  recipient_id uuid not null references users(id) on delete cascade,
  type text not null,
  payload jsonb default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists presence (
  user_id uuid primary key references users(id) on delete cascade,
  team_id uuid references teams(id) on delete cascade,
  connection_id uuid references connections(id) on delete cascade,
  status text not null check (status in ('online','offline','away')),
  last_seen_at timestamptz not null default now(),
  session_started_at timestamptz not null default now()
);

-- Wellbeing / usage tables (RLS-locked to owning user + consenting-admin SELECT)
create table if not exists usage_snapshots (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  captured_at timestamptz not null default now(),
  screen_time_minutes integer not null,
  unlock_count integer not null,
  screen_on_minutes integer not null,
  source text not null check (source in ('android_usagestats','manual'))
);

create table if not exists app_usage (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  date date not null,
  app_name text not null,
  package_id text not null,
  time_used_today_minutes integer not null,
  time_used_week_minutes integer not null,
  launch_count integer not null,
  last_opened_at timestamptz,
  unique (user_id, date, package_id)
);

create table if not exists daily_usage_archive (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  date date not null,
  total_screen_time_minutes integer not null,
  total_unlocks integer not null,
  top_apps jsonb not null default '[]'::jsonb,
  archived_at timestamptz not null default now(),
  unique (user_id, date)
);

create table if not exists focus_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  duration_minutes integer not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  tasks_completed integer not null default 0,
  success boolean not null
);

create table if not exists productivity_scores (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  date date not null,
  score integer not null check (score >= 0 and score <= 100),
  factors jsonb not null,
  unique (user_id, date)
);

create table if not exists user_settings (
  user_id uuid primary key references users(id) on delete cascade,
  usage_tracking_enabled boolean not null default false,
  notification_prefs jsonb not null default '{
    "push_task_updates": true,
    "push_help_requests": true,
    "push_due_reminders": true,
    "push_usage_nudges": true,
    "email_daily_summary": true,
    "email_weekly_report": true
  }'::jsonb
);

-- Helpful indexes
create index if not exists idx_tasks_team on tasks(team_id);
create index if not exists idx_tasks_conn  on tasks(connection_id);
create index if not exists idx_tasks_assignee on tasks(assigned_to);
create index if not exists idx_tasks_due on tasks(due_date);
create index if not exists idx_app_usage_user_date on app_usage(user_id, date);
create index if not exists idx_daily_archive_user_date on daily_usage_archive(user_id, date);
create index if not exists idx_activities_team on activities(team_id);
create index if not exists idx_activities_conn on activities(connection_id);
create index if not exists idx_notifications_recipient on notifications(recipient_id);

-- ============================================================================
-- Row Level Security
-- ============================================================================

alter table users                enable row level security;
alter table teams                enable row level security;
alter table team_members         enable row level security;
alter table connections          enable row level security;
alter table tasks                enable row level security;
alter table activities           enable row level security;
alter table notifications        enable row level security;
alter table presence             enable row level security;
alter table usage_snapshots      enable row level security;
alter table app_usage            enable row level security;
alter table daily_usage_archive  enable row level security;
alter table focus_sessions       enable row level security;
alter table productivity_scores  enable row level security;
alter table user_settings        enable row level security;

-- Helper: auth uid
-- (Supabase exposes auth.uid() builtin)

-- USERS: self only
create policy "users self select" on users
  for select using (id = auth.uid());
create policy "users self update" on users
  for update using (id = auth.uid());

-- TEAMS: admin or any active member
create policy "teams read members" on teams
  for select using (
    admin_id = auth.uid() or exists (
      select 1 from team_members tm
      where tm.team_id = teams.id
        and tm.user_id = auth.uid()
        and tm.status = 'active'
    )
  );
create policy "teams insert admin" on teams
  for insert with check (admin_id = auth.uid());
create policy "teams update admin" on teams
  for update using (admin_id = auth.uid());

-- TEAM_MEMBERS: members see each other within same team; admin can manage
create policy "team_members read same team" on team_members
  for select using (
    user_id = auth.uid() or exists (
      select 1 from team_members tm
      where tm.team_id = team_members.team_id
        and tm.user_id = auth.uid()
        and tm.status = 'active'
    )
  );
create policy "team_members self insert" on team_members
  for insert with check (user_id = auth.uid());
create policy "team_members self update consent" on team_members
  for update using (user_id = auth.uid() or exists (
    select 1 from teams t where t.id = team_members.team_id and t.admin_id = auth.uid()
  ));

-- CONNECTIONS: only the two paired users
create policy "connections read paired" on connections
  for select using (user_a_id = auth.uid() or user_b_id = auth.uid());
create policy "connections insert paired" on connections
  for insert with check (user_a_id = auth.uid() or user_b_id = auth.uid());
create policy "connections update paired" on connections
  for update using (user_a_id = auth.uid() or user_b_id = auth.uid());

-- TASKS: owner OR same-team member OR same-connection party
create policy "tasks read scope" on tasks
  for select using (
    created_by = auth.uid()
    or assigned_to = auth.uid()
    or exists (
      select 1 from team_members tm
      where tm.team_id = tasks.team_id
        and tm.user_id = auth.uid()
        and tm.status = 'active'
    )
    or exists (
      select 1 from connections c
      where c.id = tasks.connection_id
        and (c.user_a_id = auth.uid() or c.user_b_id = auth.uid())
    )
  );
create policy "tasks insert scope" on tasks
  for insert with check (
    created_by = auth.uid()
  );
create policy "tasks update scope" on tasks
  for update using (
    created_by = auth.uid()
    or assigned_to = auth.uid()
    or exists (
      select 1 from team_members tm
      where tm.team_id = tasks.team_id
        and tm.user_id = auth.uid()
        and tm.status = 'active'
    )
  );

-- ACTIVITIES: same scope as tasks
create policy "activities read scope" on activities
  for select using (
    user_id = auth.uid()
    or exists (
      select 1 from team_members tm
      where tm.team_id = activities.team_id
        and tm.user_id = auth.uid()
        and tm.status = 'active'
    )
    or exists (
      select 1 from connections c
      where c.id = activities.connection_id
        and (c.user_a_id = auth.uid() or c.user_b_id = auth.uid())
    )
  );
create policy "activities insert scope" on activities
  for insert with check (user_id = auth.uid());

-- NOTIFICATIONS: recipient only
create policy "notifications read own" on notifications
  for select using (recipient_id = auth.uid());
create policy "notifications update own" on notifications
  for update using (recipient_id = auth.uid());

-- PRESENCE: same team / same connection / self
create policy "presence read scope" on presence
  for select using (
    user_id = auth.uid()
    or exists (
      select 1 from team_members tm
      where tm.team_id = presence.team_id
        and tm.user_id = auth.uid()
        and tm.status = 'active'
    )
  );
create policy "presence upsert self" on presence
  for insert with check (user_id = auth.uid());
create policy "presence update self" on presence
  for update using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- USAGE TABLES — own-row only, PLUS consent-gated admin SELECT exception.
-- The admin exception checks the LIVE monitoring_consent flag on every query,
-- so revoking consent instantly cuts off admin visibility into historical rows.
-- ----------------------------------------------------------------------------

-- usage_snapshots
create policy "usage_snapshots owner all" on usage_snapshots
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "usage_snapshots admin consented select" on usage_snapshots
  for select using (
    exists (
      select 1
      from team_members tm
      join teams t on t.id = tm.team_id
      where tm.user_id = usage_snapshots.user_id
        and t.admin_id = auth.uid()
        and tm.monitoring_consent = true
        and tm.status = 'active'
    )
  );

-- app_usage
create policy "app_usage owner all" on app_usage
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "app_usage admin consented select" on app_usage
  for select using (
    exists (
      select 1
      from team_members tm
      join teams t on t.id = tm.team_id
      where tm.user_id = app_usage.user_id
        and t.admin_id = auth.uid()
        and tm.monitoring_consent = true
        and tm.status = 'active'
    )
  );

-- daily_usage_archive
create policy "daily_archive owner all" on daily_usage_archive
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "daily_archive admin consented select" on daily_usage_archive
  for select using (
    exists (
      select 1
      from team_members tm
      join teams t on t.id = tm.team_id
      where tm.user_id = daily_usage_archive.user_id
        and t.admin_id = auth.uid()
        and tm.monitoring_consent = true
        and tm.status = 'active'
    )
  );

-- focus_sessions — owner only, no admin exception (focus is personal)
create policy "focus_sessions owner all" on focus_sessions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- productivity_scores — owner only, no admin exception
create policy "productivity_scores owner all" on productivity_scores
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- user_settings — owner only
create policy "user_settings owner all" on user_settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================================
-- Realtime publication
-- ============================================================================
alter publication supabase_realtime add table tasks;
alter publication supabase_realtime add table activities;
alter publication supabase_realtime add table notifications;
alter publication supabase_realtime add table presence;
alter publication supabase_realtime add table team_members;

-- ============================================================================
-- Atomic claim function (race-condition safe for open-pool tasks)
-- ============================================================================
create or replace function claim_open_task(p_task_id uuid)
returns boolean
language plpgsql
security definer
as $$
declare
  v_team_id uuid;
  v_team_member team_members%rowtype;
begin
  -- Lock the row to prevent concurrent claim races
  select * from tasks where id = p_task_id and assigned_to is null
    and assignment_mode = 'open' and status <> 'completed'
    for update into v_team_member;

  if not found then
    return false;
  end if;

  update tasks
    set assigned_to = auth.uid(),
        claimed_at = now(),
        status = 'pending'
    where id = p_task_id and assigned_to is null;

  return found;
end;
$$;

-- ============================================================================
-- Trigger: log activity on task completion
-- ============================================================================
create or replace function fn_log_task_event()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into activities (team_id, connection_id, user_id, task_id, action_type, meta)
  values (
    new.team_id,
    new.connection_id,
    case
      when TG_OP = 'UPDATE' and new.status = 'completed' then coalesce(new.completed_by, new.assigned_to, new.created_by)
      else new.created_by
    end,
    new.id,
    case
      when TG_OP = 'INSERT' then 'task_created'
      when TG_OP = 'UPDATE' and new.status = 'completed' and old.status <> 'completed' then 'task_completed'
      when TG_OP = 'UPDATE' and new.working_on_it = true and old.working_on_it = false then 'working_on_it'
      else null
    end,
    jsonb_build_object('title', new.title)
  )
  where case
    when TG_OP = 'INSERT' then true
    when TG_OP = 'UPDATE' and new.status = 'completed' and old.status <> 'completed' then true
    when TG_OP = 'UPDATE' and new.working_on_it = true and old.working_on_it = false then true
    else false
  end;
  return new;
end;
$$;

drop trigger if exists trg_log_task_event on tasks;
create trigger trg_log_task_event
  after insert or update on tasks
  for each row execute function fn_log_task_event();
