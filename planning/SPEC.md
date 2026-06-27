# 20-Minute Workout App — Build Spec v1

**Product posture:** built first for personal use (your equipment, your
recomp, your programming knowledge) — every feature decision should still
be "do I actually need this," not "what would a generic fitness app need."
But unlike a pure private tool, the architecture assumes from day one that
other people may eventually use it too. This means multi-user auth, a
usage-counter, and a paywall surface exist as real scaffolding now, even
while you're the only user — not bolted on later as a rewrite.

**Monetization target (locked for v1 scaffolding, not yet enforced):**
10 free workout sessions, then a paywall — CHF 5/month or CHF 39/year.
Not turned on for real users until you've personally used the app daily
for long enough to trust the suggestion engine and the dial UX. The
counting and paywall UI should exist and be testable, but the actual
gate can be feature-flagged off while it's just you.

React Native + Expo (same stack as Family Flow) + Supabase backend
(reuse Polly's pattern: Docker Compose + Supabase on existing Hetzner VPS, or
a fresh free-tier Supabase project for v1 if you want zero infra overhead while
iterating — can migrate to self-hosted later).

Key libraries:
- `@supabase/supabase-js` — backend client (replaces AsyncStorage from
  Family Flow; this app's muscle-balance logic needs real relational
  queries, not local-only storage)
- `@supabase/auth-js` (via `supabase-js`) — auth, since multi-user is
  now in scope; email/passwordless magic-link is simplest to start
- `react-native-purchases` (RevenueCat) — recommended over raw StoreKit
  for subscription handling; RevenueCat manages receipt validation,
  restore-purchases, and free-trial/entitlement state so you're not
  hand-rolling subscription logic
- `react-native-svg` — for the circular dial (arc math ports directly
  from the HTML mockup)
- `react-native-gesture-handler` (or `PanResponder`) — drag gesture for
  the dial ring
- `expo-haptics` — light impact feedback on set-log confirm
- Victory Native (or `react-native-svg`-based charts) — optional history
  view, same library Family Flow used for its charts tab

## What this app does

A daily 20-minute strength workout suggester and logger, built around home
kettlebell/macebell/sandbag/bodyweight training. Two session types:

1. **Pool day** — app picks movements from your equipment + current muscle
   deficit (see below), assembled into a format (EMOM/AMRAP/Straight Sets/Circuit).
2. **Complex day** — app picks one pre-designed complex (Armor Building
   Complex, Running Back Complex, etc.) matching today's equipment. No
   muscle-balancing logic runs on complex days — they're assumed
   well-rounded by design.

A session is **always exactly one or the other** — never mixed.

## Out of scope for v1 (explicitly deferred)

- Running / cardio logging of any kind
- Auto-inferred phase transitions — **you** set the active phase manually
- Weekly run/strength mix targets
- Social features, sharing, feeds
- Apple Watch app
- Strava-style segments/competition (longer-term roadmap idea only,
  not a v1 concern — see note at bottom)
- **Actually enforcing the paywall** — the counting + paywall screen get
  built, but the gate stays feature-flagged off until you've personally
  validated the app over real use. Don't let App Store submission wait
  on monetization being "finished" — ship usable-by-you first, flip the
  flag later.

## Core flow (happy path)

1. App opens to **today's session screen**.
2. **Equipment picker** — multi-select chips for what's available right now
   (defaults to nothing pre-selected; you tap what you've got out).
3. App determines `session_type`:
   - If you've manually toggled "complex day" → pick best-fit complex for
     selected equipment.
   - Otherwise → pool day: query `muscle_group_gap` view, filter `movements`
     by selected equipment, rank by largest deficit, assemble under a
     format selected by current phase's `volume_target` (high volume →
     AMRAP/circuit with more movements; low volume → fewer movements,
     EMOM-style).
4. **Execution screen** — one movement/exercise at a time, big name label,
   live timer per the chosen format, **circular dial + center button**
   for logging reps/weight per set (see UI spec below).
5. On completion, session + all `session_movements` rows are written.
   Muscle-group tally view updates automatically (it's a live SQL view,
   not a cached/batch job).

## Dial logging UI — locked spec

Reference: EasyPark's duration dial. Validated via interactive HTML
mockup (`dial-mockup.html`) — confirmed feel is good.

- **Circular ring, ~270° sweep** (small gap at bottom, like EasyPark),
  drag anywhere on the ring to set value — value is NOT proportional to
  drag distance from start point, it's proportional to absolute angle
  (i.e. you can jump straight to a value by tapping/dragging directly to
  that point on the ring, no need to "wind up" from zero).
- **Center button**, large (120–140pt diameter), two jobs:
  - Idle state: shows current dial value + unit label (e.g. "10 / reps").
  - Tap to confirm: logs the set, brief visual pulse + haptic via
    `expo-haptics` (`Haptics.impactAsync(ImpactFeedbackStyle.Light)`),
    advances to next set/exercise.
- **Mode toggle above the dial**: Reps / Weight. Switching mode changes
  the dial's range and snap increments:
  - Reps: snap to whole numbers, range 0–30.
  - Weight: snap to **your actual KB increments only** — 4, 8, 12, 16,
    20, 24, 28, 32 (not continuous) — since you can't load a kettlebell
    to an arbitrary weight anyway. Same applies to macebell (9kg fixed)
    and sandbag (70kg fixed) — for fixed-load equipment, weight mode
    should just display the load read-only, not offer a dial at all.
- **Default value on dial open** = last logged value for that movement
  (last session, not last set) — minimizes scrolling for "no change" sets.
- **Set-progress pips** below the dial — filled dot per completed set
  out of target set count for that movement.
- **Always-visible**: exercise name (large), live elapsed/remaining timer,
  current set number ("Set 2 of 4").
- One-handed target: center button and ring both need to be comfortably
  reachable/tappable with a single thumb while the other hand may be
  holding a kettlebell.

## Visual design

No public branding — this is a private tool, not a Prova-labeled product.
For visual consistency with your other tools, reuse the same palette and
type family as Prova/Polly rather than inventing a new one:

- **Charcoal** `#3F403A` — primary background or primary text, depending
  on light/dark direction chosen
- **Purple** `#6E668F` — primary accent (could work well for the dial's
  progress arc / active states)
- **Sage** `#84AB7F` — secondary accent (e.g. "set logged" confirmation
  state, success states)
- **Ochre** `#C47E0F` — tertiary accent / warning or emphasis states
- **Gold** `#EBBD5F` — highlight / focal accent
- **Typeface**: Montserrat (same as Prova) for headings; system font
  (SF Pro) for body/data-dense areas is fine and matches Family Flow's
  approach of using the system font for cleanliness.

The interactive dial mockup used a dark slate background with a mint/teal
accent (`#6fe3c4`) purely as a placeholder — swap that accent for purple
or sage from the palette above when porting to the real build, whichever
reads better against the chosen background.

## Auth & monetization scaffolding

Added to schema (see `schema.sql` — `users`, `session_count_log` additions
below) to support eventual multi-user + paywall without a later rewrite:

- **Auth**: Supabase Auth (email magic-link is simplest — no password
  reset flow to build). Every existing table that's currently
  implicitly-yours (`workout_sessions`, `phases`, etc.) gets a `user_id`
  foreign key. Row-level security (RLS) policies restrict each user to
  their own rows — Supabase makes this a few lines of SQL per table, not
  a major rebuild.
- **Usage counting**: a simple count of completed `workout_sessions` per
  user, all-time or rolling — count query, not a new table, since the
  data's already there: `select count(*) from workout_sessions where
  user_id = ? `. Once count > 10 (free-tier limit, "10 sessions" not
  "10/month" — confirm which you actually want: a one-time 10-session
  trial reads as more standard freemium than a monthly-resetting 10,
  worth deciding before building the gate logic).
- **Paywall screen**: shown when the gate trips. Plain — price (CHF
  5/month or CHF 39/year), what unlocks (unlimited sessions), a single
  clear CTA. No dark patterns, no countdown urgency — keep it honest
  given this is closer to "support a tool you already like" than
  aggressive SaaS conversion.
- **RevenueCat** handles the actual purchase flow, receipt validation,
  and restore-purchases — avoid hand-rolling StoreKit directly unless
  you specifically want to learn that layer; RevenueCat's free tier
  covers a project this size easily.
- **Feature flag**: a simple boolean (`PAYWALL_ENABLED`, env var or
  remote config) gates whether the count-check actually blocks usage.
  Stays `false` while it's just you; flip to `true` once you trust the
  product enough to charge for it.

## Schema

See `schema.sql` — Postgres/Supabase dialect, ready to run as a migration.

Key design decisions baked into the schema (carried over from planning):

- **Equipment** selected per session at runtime (`session_equipment`),
  not a fixed stored profile.
- **Muscle group balance**: 7-day rolling window (`muscle_group_weekly_tally`
  view), weekly set targets default to **10 (floor) / 20 (ceiling)** per
  muscle group based on current hypertrophy research consensus (Nippard's
  meta-analysis-informed range + umbrella review consensus), with a
  **6 sets/session cap** to avoid single-session overstacking.
- **Complex-day muscle credit = 0.5×** the complex's `sets_equivalent`
  value, applied per muscle group tagged on that complex (manually tagged
  in `complex_muscle_groups`, not inferred from the complex's movement
  list — this was a deliberate choice since complexes are scored by
  rounds/time, not discrete sets).
- **Phase** is a manually-set, single-active record (`phases.is_active`,
  enforced unique-true via partial index). No auto-transition logic in v1.
- A session is `complex` or `pool`, enforced via CHECK constraints — the
  schema makes the invalid "mixed" state structurally impossible.

## Seed data needed before first use

Claude Code should help generate seed `INSERT` statements for:

- `equipment`: 16kg KB ×2, 24kg KB ×1, 32kg KB ×2, Macebell 9kg, Sandbag
  70kg, Resistance bands, Skipping rope, Bodyweight/none, Pull-up bar
  (confirm if owned)
- `muscle_groups`: quads, hamstrings, glutes, back, shoulders, chest,
  core, grip/forearm, calves
- `movements`: a starter library (~20–30) covering squat/hinge/press/
  pull/carry/core patterns across the owned equipment, each tagged with
  primary/secondary muscle groups
- `complexes`: Armor Building Complex, Running Back Complex (Dan John),
  each with `complex_movements` (clean/press/squat sequencing) and
  manually-tagged `complex_muscle_groups`
- `formats`: EMOM, AMRAP, Straight Sets, Complex-for-time, Circuit
- One initial `phases` row, `is_active = true`, matching current actual
  state (likely "Build" given the 8-week recomp program already underway)

## Competitive context (for your own reference, not a build requirement)

- **SmartWOD Timer** (2.2M downloads, freemium $1.99/mo): solves the
  *timer* problem well (EMOM/AMRAP/Tabata countdown, round counter,
  Watch support) but has no muscle-balance or periodization logic — it's
  a stopwatch with presets. No public API, so no integration path either
  way; you're building your own execution screen regardless.
- **SmartWOD Workout Generator** (separate product): does
  equipment-aware workout generation, closer to your "pool day" logic —
  but no evidence of phase-aware periodization or weekly-set-target
  tracking. Your differentiation is the muscle-balance + phase layer,
  not the equipment-filtering idea alone.
- Net: you're not competing for SmartWOD's install base. You're building
  a personal tool first; if it later goes anywhere, it's closer to a
  Hevy/Strong-shaped product than a Strava-shaped one unless a run-
  logging + social layer gets added in a future version.

## Suggested build order for Claude Code sessions

1. `npx create-expo-app` (same starting point as Family Flow) + install
   `@supabase/supabase-js`, `react-native-svg`, `expo-haptics`,
   `react-native-gesture-handler`, `react-native-purchases`
2. Supabase project + run `schema.sql` migration (includes auth/RLS
   section) + seed data
3. Auth screen — magic-link sign-in via Supabase Auth. Build this early
   even though you're the only user; retrofitting auth onto data that
   already assumes a single implicit user is the expensive way to do it
4. Equipment picker + session-type toggle (complex/pool) screen
5. Pool-day suggestion query (equipment filter + muscle_group_gap rank)
   wired to real seed data — verify it returns sane movement lists
6. Complex-day picker (simpler — just equipment-filtered complex list)
7. Execution screen: exercise name + timer + dial logging UI
   (port the dial from `dial-mockup.html` — same arc/angle math, swap
   SVG/pointer-events for `react-native-svg` + gesture-handler; build
   as a standalone component and test in isolation before wiring to
   session state)
8. Session write-back (`workout_sessions` + `session_movements` insert
   on completion)
9. Basic history view (optional for v1, but useful immediately for trust
   in the muscle-group math — a simple "last 7 days per muscle group"
   bar list reading straight from `muscle_group_gap`)
10. Paywall scaffolding — `user_session_count` check + paywall screen +
    RevenueCat product setup, gated behind `PAYWALL_ENABLED = false`.
    Build it, test it by flipping the flag locally, then set it back to
    false until you've used the app yourself for several weeks.
