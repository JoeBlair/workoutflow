-- ============================================================
-- 20-Minute Workout App — Schema v1
-- Postgres / Supabase dialect
-- ============================================================
-- Scope (v1):
--   - Manual phase setting (build/cut, high/low volume)
--   - Auto-balanced muscle groups within active phase (7-day rolling window)
--   - Equipment picked per session (not a fixed profile)
--   - Sessions are EITHER complex-day OR pool-day (never mixed)
--   - Complex-day muscle credit = 0.5x normal set-equivalent
--   - Runs explicitly OUT of scope for v1
-- ============================================================

-- ---------- 1. Equipment ----------
create table equipment (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,                    -- "16kg KB", "Macebell 9kg", "Bodyweight"
  load_type     text not null check (load_type in ('fixed', 'bodyweight', 'accommodating')),
  quantity      integer not null default 1,        -- 2 for your paired 16kg/32kg KBs
  load_kg       numeric,                           -- null for bodyweight/bands
  created_at    timestamptz not null default now()
);

-- ---------- 2. Muscle groups (lookup) ----------
create table muscle_groups (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null unique,      -- quads, hamstrings, glutes, back, shoulders, chest, core, grip, calves
  weekly_set_target_min integer not null default 10,  -- Nippard/umbrella-review consensus floor
  weekly_set_target_max integer not null default 20,  -- ceiling
  per_session_cap       integer not null default 6     -- diminishing returns above ~6 sets/session
);

-- ---------- 3. Movements ----------
create table movements (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,                   -- "KB Goblet Squat", "Macebell 360"
  movement_pattern text not null check (movement_pattern in
                    ('squat','hinge','press','pull','carry','core_rotation','locomotion')),
  unilateral      boolean not null default false,
  complexity      text not null default 'medium' check (complexity in ('low','medium','high')),
  complex_only    boolean not null default false,   -- true = rarely stands alone (e.g. KB clean)
  created_at      timestamptz not null default now()
);

-- Movements ↔ Equipment (a movement may work with multiple equipment options)
create table movement_equipment (
  movement_id   uuid references movements(id) on delete cascade,
  equipment_id  uuid references equipment(id) on delete cascade,
  primary key (movement_id, equipment_id)
);

-- Movements ↔ Muscle groups, with primary/secondary weighting
create table movement_muscle_groups (
  movement_id      uuid references movements(id) on delete cascade,
  muscle_group_id   uuid references muscle_groups(id) on delete cascade,
  emphasis         text not null check (emphasis in ('primary','secondary')),
  primary key (movement_id, muscle_group_id)
);

-- ---------- 4. Complexes (Dan John style sequenced chains) ----------
create table complexes (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,                  -- "Armor Building Complex"
  description      text,
  sets_equivalent  numeric not null default 3,      -- "counts as N sets" per credited muscle group, pre-halving
  created_at       timestamptz not null default now()
);

-- Ordered movements within a complex
create table complex_movements (
  complex_id      uuid references complexes(id) on delete cascade,
  movement_id     uuid references movements(id) on delete cascade,
  sequence_order  integer not null,
  reps_default    integer,
  primary key (complex_id, movement_id, sequence_order)
);

-- Complex ↔ Muscle groups, set MANUALLY per complex (not inferred from movements)
-- This is what gets the 0.5x credit applied at tally time.
create table complex_muscle_groups (
  complex_id       uuid references complexes(id) on delete cascade,
  muscle_group_id  uuid references muscle_groups(id) on delete cascade,
  emphasis         text not null check (emphasis in ('primary','secondary')),
  primary key (complex_id, muscle_group_id)
);

-- Complex ↔ Equipment (which equipment a given complex can run on)
create table complex_equipment (
  complex_id    uuid references complexes(id) on delete cascade,
  equipment_id  uuid references equipment(id) on delete cascade,
  primary key (complex_id, equipment_id)
);

-- ---------- 5. Formats (the joining-structure layer) ----------
create table formats (
  id                       uuid primary key default gen_random_uuid(),
  name                     text not null,           -- EMOM / AMRAP / Straight Sets / Complex-for-time / Circuit
  scoring_type             text not null check (scoring_type in
                            ('rounds_completed','time','reps_total','none')),
  default_duration_minutes integer not null default 20
);

-- ---------- 6. Phases (manually set) ----------
create table phases (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,                      -- "Build — High Volume"
  goal_type     text not null check (goal_type in ('build','cut')),
  volume_target text not null check (volume_target in ('high','low')),
  started_at    timestamptz not null default now(),
  is_active     boolean not null default false
);

-- Enforce only one active phase at a time
create unique index one_active_phase on phases (is_active) where (is_active = true);

-- ---------- 7. Workout sessions ----------
create table workout_sessions (
  id               uuid primary key default gen_random_uuid(),
  date             date not null default current_date,
  session_type     text not null check (session_type in ('complex','pool')),
  format_id        uuid references formats(id),
  phase_id         uuid references phases(id),
  complex_id       uuid references complexes(id),    -- set if session_type = 'complex'
  duration_minutes integer,
  notes            text,
  created_at       timestamptz not null default now(),

  constraint complex_session_has_complex
    check (session_type != 'complex' or complex_id is not null),
  constraint pool_session_has_no_complex
    check (session_type != 'pool' or complex_id is null)
);

-- Equipment actually picked for this session (runtime selection, not stored profile)
create table session_equipment (
  session_id   uuid references workout_sessions(id) on delete cascade,
  equipment_id uuid references equipment(id) on delete cascade,
  primary key (session_id, equipment_id)
);

-- ---------- 8. Session movements (pool-day logging detail) ----------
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

-- ============================================================
-- Auth & multi-user scaffolding
-- ============================================================
-- Supabase Auth provides auth.users automatically. We add user_id FKs
-- to the per-user tables and enable RLS so each user only sees their
-- own data. Equipment/movement/complex/format library tables stay
-- global (shared reference data) unless you want per-user custom
-- movements later — not needed for v1.

alter table phases add column user_id uuid references auth.users(id) default auth.uid();
alter table workout_sessions add column user_id uuid references auth.users(id) default auth.uid();
-- Note: default auth.uid() only populates user_id for NEW rows inserted
-- after this migration runs. If you migrate existing seeded/test data,
-- backfill user_id manually for those rows (or just re-seed after auth
-- is wired up, simplest for a fresh build with no real data yet).

alter table phases enable row level security;
alter table workout_sessions enable row level security;
alter table session_movements enable row level security;
alter table session_equipment enable row level security;

create policy "Users see own phases" on phases
  for all using (auth.uid() = user_id);

create policy "Users see own sessions" on workout_sessions
  for all using (auth.uid() = user_id);

create policy "Users see own session movements" on session_movements
  for all using (
    auth.uid() = (select user_id from workout_sessions where id = session_movements.session_id)
  );

create policy "Users see own session equipment" on session_equipment
  for all using (
    auth.uid() = (select user_id from workout_sessions where id = session_equipment.session_id)
  );

-- Usage-count check (used by the app to decide whether to show the
-- paywall — gate itself lives in app logic behind PAYWALL_ENABLED flag,
-- not enforced at the DB level in v1)
create view user_session_count as
  select user_id, count(*) as total_sessions
  from workout_sessions
  group by user_id;

create view muscle_group_weekly_tally as
  -- Pool-day contributions: 1 set per logged session_movement row, weighted by emphasis
  select
    mg.id as muscle_group_id,
    sum(case when mmg.emphasis = 'primary' then 1.0 else 0.5 end) as credited_sets
  from session_movements sm
  join workout_sessions ws on ws.id = sm.session_id
  join movement_muscle_groups mmg on mmg.movement_id = sm.movement_id
  join muscle_groups mg on mg.id = mmg.muscle_group_id
  where ws.date >= current_date - interval '7 days'
    and ws.session_type = 'pool'
  group by mg.id

  union all

  -- Complex-day contributions: sets_equivalent * 0.5 (half credit), weighted by emphasis
  select
    mg.id as muscle_group_id,
    sum(
      c.sets_equivalent * 0.5 * (case when cmg.emphasis = 'primary' then 1.0 else 0.5 end)
    ) as credited_sets
  from workout_sessions ws
  join complexes c on c.id = ws.complex_id
  join complex_muscle_groups cmg on cmg.complex_id = c.id
  join muscle_groups mg on mg.id = cmg.muscle_group_id
  where ws.date >= current_date - interval '7 days'
    and ws.session_type = 'complex'
  group by mg.id;

-- Aggregated view: deficit vs weekly target, per muscle group
create view muscle_group_gap as
  select
    mg.id as muscle_group_id,
    mg.name,
    mg.weekly_set_target_min,
    mg.weekly_set_target_max,
    coalesce(sum(t.credited_sets), 0) as credited_sets_7d,
    mg.weekly_set_target_min - coalesce(sum(t.credited_sets), 0) as deficit_to_floor
  from muscle_groups mg
  left join muscle_group_weekly_tally t on t.muscle_group_id = mg.id
  group by mg.id, mg.name, mg.weekly_set_target_min, mg.weekly_set_target_max
  order by deficit_to_floor desc;
