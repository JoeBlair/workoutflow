-- ============================================================
-- 20-Minute Workout App — Schema v1.1  (corrected from your v1)
-- Postgres / Supabase dialect
-- ------------------------------------------------------------
-- Mode: PERSONAL NOW, PRODUCT LATER.
--   - Auth + RLS kept ON so productization needs no migration later.
--   - For personal use today there is exactly one user (you).
-- Changes vs v1 (the 3 bugs from review + indexes):
--   1. Per-user EQUIPMENT (gear differs per person) — moved out of global reference.
--   2. Views now carry user_id AND run with security_invoker (no cross-user leak).
--   3. complex_movements: unique slot per sequence position.
--   4. FK / date indexes for the 7-day tally queries.
-- Reference data that IS global (shared library): muscle_groups, movements,
-- complexes, formats, and the movement/complex ↔ muscle_group mappings.
-- ============================================================

-- ---------- 1. Equipment (PER-USER) ----------
create table equipment (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) default auth.uid(),
  name          text not null,                    -- "16kg KB", "Macebell 9kg", "Bodyweight"
  load_type     text not null check (load_type in ('fixed', 'bodyweight', 'accommodating')),
  quantity      integer not null default 1,        -- 2 for your paired 16kg/32kg KBs
  load_kg       numeric,                           -- null for bodyweight/bands
  created_at    timestamptz not null default now()
);

-- ---------- 2. Muscle groups (global lookup) ----------
create table muscle_groups (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null unique,      -- quads, hamstrings, glutes, back, shoulders, chest, core, grip, calves
  weekly_set_target_min integer not null default 10,  -- Nippard/umbrella-review consensus floor
  weekly_set_target_max integer not null default 20,  -- ceiling
  per_session_cap       integer not null default 6     -- diminishing returns above ~6 sets/session
);

-- ---------- 3. Movements (global library) ----------
create table movements (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,            -- unique so seed can ON CONFLICT + complexes link by name
  movement_pattern text not null check (movement_pattern in
                    ('squat','hinge','press','pull','carry','core_rotation','locomotion')),
  -- required_load_type: equipment is now PER-USER so the global movement_equipment
  -- join is unusable for matching. The suggester instead matches a movement to the
  -- load_types the user selected today. bodyweight movements are always available.
  required_load_type text not null default 'bodyweight'
                    check (required_load_type in ('bodyweight','fixed','accommodating')),
  unilateral      boolean not null default false,
  complexity      text not null default 'medium' check (complexity in ('low','medium','high')),
  complex_only    boolean not null default false,
  est_seconds_per_set integer not null default 60,  -- time budget for the suggester (work+rest)
  created_at      timestamptz not null default now()
);

create table movement_equipment (
  movement_id   uuid references movements(id) on delete cascade,
  equipment_id  uuid references equipment(id) on delete cascade,
  primary key (movement_id, equipment_id)
);
-- NOTE: equipment is now per-user, so movement_equipment becomes per-user too.
-- For a shared movement library + per-user gear, prefer matching movements to
-- equipment by movement_pattern + load_type at suggest-time rather than this
-- explicit join. Kept here for v1 but see docs/SPEC.md "Equipment matching".

create table movement_muscle_groups (
  movement_id      uuid references movements(id) on delete cascade,
  muscle_group_id   uuid references muscle_groups(id) on delete cascade,
  emphasis         text not null check (emphasis in ('primary','secondary')),
  primary key (movement_id, muscle_group_id)
);

-- ---------- 4. Complexes (global library) ----------
create table complexes (
  id               uuid primary key default gen_random_uuid(),
  name             text not null unique,           -- unique so seed is idempotent + links by name
  description      text,
  sets_equivalent  numeric not null default 3,
  created_at       timestamptz not null default now()
);

create table complex_movements (
  complex_id      uuid references complexes(id) on delete cascade,
  movement_id     uuid references movements(id) on delete cascade,
  sequence_order  integer not null,
  reps_default    integer,
  primary key (complex_id, movement_id, sequence_order),
  unique (complex_id, sequence_order)            -- FIX #3: one movement per slot
);

create table complex_muscle_groups (
  complex_id       uuid references complexes(id) on delete cascade,
  muscle_group_id  uuid references muscle_groups(id) on delete cascade,
  emphasis         text not null check (emphasis in ('primary','secondary')),
  primary key (complex_id, muscle_group_id)
);

-- ---------- 5. Formats (global) ----------
create table formats (
  id                       uuid primary key default gen_random_uuid(),
  name                     text not null,
  scoring_type             text not null check (scoring_type in
                            ('rounds_completed','time','reps_total','none')),
  default_duration_minutes integer not null default 20
);

-- ---------- 6. Phases (per-user) ----------
create table phases (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) default auth.uid(),
  name          text not null,
  goal_type     text not null check (goal_type in ('build','cut')),
  volume_target text not null check (volume_target in ('high','low')),
  started_at    timestamptz not null default now(),
  is_active     boolean not null default false
);
-- One active phase PER USER (fixed: original index was global)
create unique index one_active_phase_per_user on phases (user_id) where (is_active = true);

-- ---------- 7. Workout sessions (per-user) ----------
create table workout_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) default auth.uid(),
  date             date not null default current_date,
  session_type     text not null check (session_type in ('complex','pool')),
  format_id        uuid references formats(id),
  phase_id         uuid references phases(id),
  complex_id       uuid references complexes(id),
  duration_minutes integer,
  completed_at     timestamptz,                    -- NEW: streak hook (null = planned, set = done)
  notes            text,
  created_at       timestamptz not null default now(),

  constraint complex_session_has_complex
    check (session_type != 'complex' or complex_id is not null),
  constraint pool_session_has_no_complex
    check (session_type != 'pool' or complex_id is null)
);

create table session_equipment (
  session_id   uuid references workout_sessions(id) on delete cascade,
  equipment_id uuid references equipment(id) on delete cascade,
  primary key (session_id, equipment_id)
);

create table session_movements (
  id               uuid primary key default gen_random_uuid(),
  session_id       uuid references workout_sessions(id) on delete cascade,
  movement_id      uuid references movements(id),
  equipment_id     uuid references equipment(id),
  set_number       integer not null,
  reps             integer,
  load_kg          numeric,
  logged_at        timestamptz not null default now()
);

-- ---------- Indexes (FIX #4) ----------
create index idx_sessions_user_date     on workout_sessions (user_id, date desc);
create index idx_session_movements_sess on session_movements (session_id);
create index idx_session_equipment_sess on session_equipment (session_id);
create index idx_mmg_movement           on movement_muscle_groups (movement_id);
create index idx_cmg_complex            on complex_muscle_groups (complex_id);
create index idx_equipment_user         on equipment (user_id);

-- ============================================================
-- RLS
-- ============================================================
alter table equipment         enable row level security;
alter table phases            enable row level security;
alter table workout_sessions  enable row level security;
alter table session_movements enable row level security;
alter table session_equipment enable row level security;

create policy "own equipment" on equipment
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own phases" on phases
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own sessions" on workout_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own session movements" on session_movements
  for all using (
    auth.uid() = (select user_id from workout_sessions where id = session_movements.session_id)
  );
create policy "own session equipment" on session_equipment
  for all using (
    auth.uid() = (select user_id from workout_sessions where id = session_equipment.session_id)
  );

-- Global reference tables are readable by all authenticated users, writable by no one
-- (seed them via SQL / service role). Enable RLS + read-only policy:
alter table muscle_groups          enable row level security;
alter table movements              enable row level security;
alter table movement_muscle_groups enable row level security;
alter table movement_equipment     enable row level security;
alter table complexes              enable row level security;
alter table complex_movements      enable row level security;
alter table complex_muscle_groups  enable row level security;
alter table formats                enable row level security;
-- NOTE: complex_equipment is referenced in policies/cleanup but defined in your
-- original v1; if you didn't create it, drop it from this list.
do $$
declare t text;
begin
  foreach t in array array['muscle_groups','movements','movement_muscle_groups',
    'movement_equipment','complexes','complex_movements','complex_muscle_groups',
    'formats']
  loop
    execute format('create policy "read %1$s" on %1$s for select to authenticated using (true);', t);
  end loop;
end $$;

-- ============================================================
-- Views — FIX #1/#2: carry user_id + security_invoker (respect caller RLS)
-- ============================================================
create view muscle_group_weekly_tally
  with (security_invoker = on) as
  -- Pool-day contributions
  select
    ws.user_id,
    mg.id as muscle_group_id,
    sum(case when mmg.emphasis = 'primary' then 1.0 else 0.5 end) as credited_sets
  from session_movements sm
  join workout_sessions ws on ws.id = sm.session_id
  join movement_muscle_groups mmg on mmg.movement_id = sm.movement_id
  join muscle_groups mg on mg.id = mmg.muscle_group_id
  where ws.date >= current_date - interval '7 days'
    and ws.session_type = 'pool'
  group by ws.user_id, mg.id

  union all

  -- Complex-day contributions (half credit)
  select
    ws.user_id,
    mg.id as muscle_group_id,
    sum(c.sets_equivalent * 0.5 * (case when cmg.emphasis = 'primary' then 1.0 else 0.5 end))
  from workout_sessions ws
  join complexes c on c.id = ws.complex_id
  join complex_muscle_groups cmg on cmg.complex_id = c.id
  join muscle_groups mg on mg.id = cmg.muscle_group_id
  where ws.date >= current_date - interval '7 days'
    and ws.session_type = 'complex'
  group by ws.user_id, mg.id;

-- Keyed to the CURRENT user via auth.uid() so a brand-new user with zero sessions
-- still gets all 9 muscle groups back, each at full deficit (= target floor). The
-- previous cross-join-from-tally version returned nothing until the first workout.
create view muscle_group_gap
  with (security_invoker = on) as
  select
    auth.uid() as user_id,
    mg.id as muscle_group_id,
    mg.name,
    mg.weekly_set_target_min,
    mg.weekly_set_target_max,
    mg.per_session_cap,
    coalesce(sum(t.credited_sets), 0) as credited_sets_7d,
    mg.weekly_set_target_min - coalesce(sum(t.credited_sets), 0) as deficit_to_floor
  from muscle_groups mg
  left join muscle_group_weekly_tally t
    on t.muscle_group_id = mg.id and t.user_id = auth.uid()
  group by mg.id, mg.name,
           mg.weekly_set_target_min, mg.weekly_set_target_max, mg.per_session_cap
  order by deficit_to_floor desc;
