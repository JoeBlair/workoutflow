# WorkoutFlow — Ship Checklist (App Store)

Status legend: [x] done · [ ] to do · [~] needs your input/account

## In-repo (done)
- [x] App icon — `assets/icon.png` (1024², monochrome dial mark)
- [x] Android adaptive icon — `assets/adaptive-icon.png`
- [x] Splash — `assets/splash.png` + `app.json` splash (ink background)
- [x] `eas.json` configured (Apple Team `4KN4E989SM`)
- [x] Bundle id `com.joeblair.workoutflow`, version 1.0.0
- [x] `ITSAppUsesNonExemptEncryption: false` (no custom crypto)
- [x] Privacy policy text — `PRIVACY.md`

## You need to do
- [~] **Enable GitHub Pages** → repo Settings → Pages → Source: `main` branch, `/docs`
      folder. Serves the ready-made pages (same setup as FamilyFlow):
      - Privacy: https://joeblair.github.io/workoutflow/privacy.html
      - Support: https://joeblair.github.io/workoutflow/support.html
      Requires pushing `main` to GitHub first.
- [~] **`eas init`** to create the EAS project id (writes `extra.eas.projectId` to app.json).
- [~] **Production build**: `eas build --platform ios --profile production`
- [~] **Screenshots** (6.7" iPhone required; 1290×2796). Capture on a simulator/device:
      Week, a live AMRAP clock, Progress (volume + getting-stronger), a Session detail,
      the dial. 3–5 is plenty.
- [~] **App Store Connect**: create the app record (reuse Apple Team `4KN4E989SM`),
      then `eas submit --platform ios --profile production`.
- [~] **App Privacy questionnaire**: answer **"Data Not Collected"** (true — all on-device).
- [~] **Age rating**: 4+ / no objectionable content.

## App Store listing copy (draft)

**Name:** WorkoutFlow

**Subtitle (≤30 chars):** 20 minutes. Every day.

**Promotional text (≤170):**
A coach in your pocket. Pick a goal and WorkoutFlow tells you exactly what to do —
20 focused minutes, tuned to how hard it feels. No account. No fuss.

**Description:**
Twenty minutes. Every day. WorkoutFlow tells you exactly what to do — no scrolling,
no decisions.

Pick a goal and it builds your week: strength, conditioning and running, periodised
across an 8-week block. Each session is a clean, timed workout — AMRAP, EMOM or
TABATA — using whatever kit you've got, or none at all. A big, bold clock counts
you through it, hands-free.

It learns. Tell it how hard each session felt and it tunes your targets, so training
stays the right amount of challenging — and you can watch yourself get stronger.

Everything stays on your phone. No account, no sign-up, no tracking.

• 20-minute timed sessions, chosen for you
• Strength + conditioning + running in one simple plan
• Adapts to your effort over time
• Minimal kit: kettlebell, dumbbell, sandbag, band, pull-up bar, rope — or bodyweight
• A daily reminder to keep the habit
• Your data never leaves your device

**Keywords (≤100 chars):**
20 minute,home workout,kettlebell,amrap,emom,hiit,strength,conditioning,running,no equipment

**Support URL:** https://joeblair.github.io/workoutflow/support.html
**Privacy Policy URL:** https://joeblair.github.io/workoutflow/privacy.html
**Marketing / support email:** support@prova.one

## Known notes for review
- No login → simplest possible review.
- Reminders use local notifications only (no push servers).
- "Watch demo" opens an external web search (no embedded content yet).
