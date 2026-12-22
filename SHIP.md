# Beansprout — Ship Checklist (App Store)

Status legend: [x] done · [ ] to do · [~] needs your input/account

## In-repo (done)
- [x] App icon — `assets/icon.png` (close-cropped happy Sprout on cream, 1024², no alpha)
- [x] Splash — `assets/splash.png` (full-body Sprout on cream)
- [ ] Android adaptive icon — still the full-body Sprout; redo with safe-area padding before an Android release
- [x] Display name `Beansprout`; bundle id stays `com.joeblair.workoutflow` (never change it)
- [x] `supportsTablet: false` (no iPad screenshots needed)
- [x] `ITSAppUsesNonExemptEncryption: false`
- [x] No third-party SDKs — no analytics, no RevenueCat in v1.0
- [x] "Ask Beansprout" feedback email (You tab, About) — pre-filled, user sees everything before sending
- [x] Apple rating prompt once, after the 5th completed session, on leaving the celebration
- [x] Privacy + support pages updated to Beansprout — `docs/privacy.html`, `docs/support.html`

## You need to do
- [~] **Support email**: temporarily your personal Gmail (hidden on screen; assembled on click on
      the web pages, but readable in this public repo). Before promoting widely, switch to a
      dedicated inbox: `SUPPORT_EMAIL` in `src/config.js` + the script in both docs pages.
- [~] **Trademark check**: US, UK, EU, Swiss registers for "Beansprout".
- [~] **GitHub Pages**: repo Settings → Pages → `main` branch, `/docs` folder.
      - Privacy: https://joeblair.github.io/workoutflow/privacy.html
      - Support: https://joeblair.github.io/workoutflow/support.html
- [~] **Rename the App Store Connect record** (Apple ID 6784877037) → `Beansprout: 20 Min Strength`.
- [~] **Clean-install test**: two setups (no kit / kettlebell), check Week 1 differs and kit reaches the session.
- [~] **Production build**: `eas build --platform ios --profile production` → `eas submit --platform ios`.
- [~] **Screenshots** (6.9"/6.7" iPhone, 1290×2796) — see list below.
- [~] **App Privacy questionnaire**: "Data Not Collected". (Ask Beansprout is optional, user-initiated
      email, which Apple treats as not collected; the rating prompt is Apple's own.)
- [~] **Age rating**: 4+.
- [~] **Submit with manual release.**

## App Store listing

**Name (27):** Beansprout: 20 Min Strength

**Subtitle (30):** Home workouts, decided for you

**Keywords (100):**
kettlebell,dumbbell,sandbag,bodyweight,hiit,amrap,emom,tabata,timer,kit,busy,quick,plan,band,offline

**Promotional text:**
Start small. Get strong. An 8-week home strength plan in 20-minute sessions — already
chosen for you, and adjusted to how hard each one felt.

**Description:**
An 8-week home strength plan, in 20-minute sessions already chosen for you.

Pick your days per week, your fitness level and the kit you have. Beansprout builds a
balanced week, runs each session on a big hands-free clock, and adjusts as you tell it
how hard it felt.

One kettlebell is enough. So is no kit at all.

No account. No tracking. Your training history stays on your phone.

• A balanced week — full body, upper and lower — for 1 to 6 days
• An 8-week block with build weeks and easier deload weeks
• 20-minute AMRAP, EMOM, TABATA and strength sessions
• A big clock with beeps, so you don't touch the phone
• Targets that rise or ease off with your effort ratings
• Streaks, history, progress photos and a daily reminder
• Sprout, who cheers you on

Not included yet: exercise demo videos (demos open a web search and need a connection),
cardio plans, Apple Watch.

**Support URL:** https://joeblair.github.io/workoutflow/support.html
**Privacy Policy URL:** https://joeblair.github.io/workoutflow/privacy.html
**Contact email (App Review Information — visible to Apple only):** your Gmail

## Screenshots
| # | Show | Caption |
|---|---|---|
| 1 | Home — Up next card with Sprout | Your strength plan, 20 minutes at a time |
| 2 | Plan tab — the week within the 8-week block | Eight weeks, already planned |
| 3 | Kit selection ("What's out?") | One kettlebell is enough |
| 4 | Big clock mid-session | Put the phone down and train |
| 5 | Workout preview with ↑/↓ adjusted targets (after a few rated sessions) | Too hard? It adapts. — small line: "No account. Stays on your phone." |

## Review notes (paste into App Store Connect)
No login or account is needed. To start a session:
1. Complete the 3-step setup (days per week, fitness level, kit).
2. On the Home tab, tap "Start workout".
3. Tap Start; the clock runs hands-free. Finish and rate the effort.
All data stays on the device. Reminders are local notifications only.
