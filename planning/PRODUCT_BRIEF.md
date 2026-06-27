# WorkoutFlow — Product Brief (for market-fit evaluation)

_Last updated: 2026-06-27. Status: live on TestFlight, in real personal use._

## One-liner
A 20-minute-a-day home strength & conditioning app that **decides your workout for
you** — pick how many days a week you can train, and it builds a balanced, adaptive
plan. No planning, no fiddling, no gym.

## Elevator pitch
Most fitness apps are libraries: they give you endless options and make *you* the
programmer. WorkoutFlow is the opposite — it's an opinionated coach. You tell it three
things once (days/week, fitness level, what kit you own), and every day it hands you a
single 20-minute session and counts you through it hands-free. It learns from how hard
each session felt and quietly makes you fitter over an 8-week block. Everything stays on
your phone — no account, no tracking.

## Who it's for / the problem
- Time-poor people who want to train at home with **minimal or no equipment** and **zero
  decision-making**. The enemy is friction and choice paralysis, not lack of content.
- Inspired by minimal-equipment daily-training creators (e.g. @dailyrepsguy / Skye
  Mackintosh) — that audience is a likely beachhead.

## How it works (user experience)
1. **Onboarding (3 taps):** days/week (1–6) → fitness level (3 tiers) → equipment you own.
2. **Week view:** a short list of that week's sessions (e.g. "AMRAP · Full body"), done in
   any order; tick them off; streak + count.
3. **A session:** the app picks the format and ~5 exercises, shows them, then a **big bold
   20-minute clock** runs the workout with 3-2-1 beeps and haptics. You log reps on a
   **dial**; at the end you rate effort (RPE 1–10). A short celebration animation.
4. **Plan view:** the 8-week periodised block (build/peak/deload), tap a week to preview.
5. **Progress view:** weekly volume trend, "getting stronger" (targets that have risen),
   tappable history of past sessions with per-exercise detail; a month heatmap.
6. **Daily reminder** notification to keep the habit.

## Under the hood (the differentiator engine)
- **3 time-based formats only** (app-chosen, varied daily): AMRAP, EMOM, TABATA. The user
  can't pick — that's deliberate.
- **Balanced splits by day-count:** 1–2 days = full body; more days shift to lower/upper
  splits. The engine fills each session from the right muscle region and tracks a weekly
  per-muscle volume floor so the week stays balanced.
- **Adaptive progression without weights:** it never tracks load. Instead, RPE + actual
  reps vs target nudge each movement's target up/down over time (progressive overload via
  reps/effort).
- **Periodisation:** 8-week blocks, 4-week mesocycles, deload weeks (depth scales by level).
- **Evidence-grounded:** the engine's parameters (volume floors, rep ranges, deload, RPE
  triggers, frequency/splits) were checked against exercise-science literature and held up.
- ~51 curated exercises across 6 equipment categories (kettlebell, dumbbell, sandbag,
  band, pull-up bar, rope) + bodyweight. No weights logged anywhere.

## What's built (v1, shipped)
Onboarding · adaptive workout engine · 3 formats with hands-free timer + beeper · dial
logging · RPE → progression · days/week balanced splits · 8-week periodisation · weekly
volume + progress views · session history detail · daily reminders · completion
celebration · branded icon/splash/theme · About + privacy. 44 unit tests. On TestFlight.

## What's NOT built (honest gaps)
- **In-app exercise demos** — currently just a "watch demo" web-search link. This is the
  biggest gap and the most likely paywall-justifier. (Plan: record own short clips.)
- **No maximal-strength training** — by design (no external load), it's a
  hypertrophy/conditioning/work-capacity engine, not a 1RM strength app.
- **No running/cardio** — deliberately removed (Strava/Runna/Garmin do it better).
- No social/community, no Apple Watch app, no Apple Health integration, no cloud sync /
  multi-device (local-only), no monetization yet.

## Tech & economics
- Expo / React Native, **local-first (on-device SQLite), no backend, no auth, no network.**
  Runs offline. **$0 infrastructure cost** at any scale (a key margin advantage).
- iOS first (TestFlight now). Android is feasible (same codebase) but untested.
- Solo developer. Documented personal constraint: the hard part is *finishing/shipping*,
  not ideas — and v1 has now actually shipped.

## Open business questions (no decisions made)
- Free vs freemium vs one-time purchase? What exactly to gate behind a paywall?
- Pricing if subscription (rough prior considered: ~£3–5/mo or ~£25/yr)?
- Is "the app decides for you / minimal-kit / private & offline" a strong enough wedge
  against free incumbents (Nike Training Club) and funded players (Centr, Ladder, Future,
  Fitbod, Caliber)?

---

## What I want from you (Claude Desktop) — paste with this brief
Evaluate **market fit** and propose a **prioritized next-todos roadmap**. Use web research
where useful (competitors, pricing, market size, channels). Specifically:

1. **Positioning & differentiation:** Is "opinionated, zero-decision, minimal-kit, private
   & offline" a defensible wedge? Who is the sharpest target segment to win first?
2. **Competitive landscape:** Map the closest competitors, their pricing/model, and the
   gap WorkoutFlow plausibly owns. What's genuinely hard to copy here?
3. **Willingness to pay & monetization:** Recommend a model (free / freemium / one-time /
   sub) and exactly what to gate. Suggest price points with rationale.
4. **Demand signals & risks:** What evidence would validate/invalidate fit before heavy
   investment? Biggest risks (incumbents, retention, content depth, no-demos)?
5. **Acquisition:** Best low-cost channels for a solo dev. Evaluate the creator/influencer
   angle (e.g. partnering with a minimal-equipment training creator) — value and pitfalls.
6. **Retention:** What mechanics matter most for a daily-habit app, and which are missing?
7. **Prioritized roadmap:** A ranked next-todos list (impact × effort) toward a paid v1 —
   e.g. exercise demos, Android, Health/Watch, onboarding polish, etc. Be opinionated.

End with: (a) a one-paragraph market-fit verdict, and (b) the single highest-leverage next
move.
