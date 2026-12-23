#!/usr/bin/env node
// Workout-engine simulator. Calls the app's own pure planning functions for every
// fitness level × days-per-week (1-6) × kit setup over WEEKS weeks, and checks each
// generated session — and every swap of every slot — against the rules a usable
// workout must pass. Prints a report; with --strict it exits 1 on any violation
// (that's how `npm test` runs it).
//
//   node scripts/simulate.js            report
//   node scripts/simulate.js --strict   report + fail on violations
//   node scripts/simulate.js --weeks 24
//
// Assumptions (see the engine assessment doc): people finish every session and
// accept the default reps; seconds-per-rep values are estimates; weekly muscle
// credit is modelled as a fixed number of sets per exercise per format, on a
// rolling 7-day window like fetchMuscleGap().

const path = require('path');
const ROOT = path.join(__dirname, '..');
const seed = require(path.join(ROOT, 'src/db/seedData.js'));
const schedule = require(path.join(ROOT, 'src/utils/schedule.js'));
const suggest = require(path.join(ROOT, 'src/utils/suggest.js'));
const formats = require(path.join(ROOT, 'src/utils/formats.js'));

const args = process.argv.slice(2);
const STRICT = args.includes('--strict');
const WEEKS = Number(args[args.indexOf('--weeks') + 1]) || 16;

// Fallback seconds-per-rep for code that predates the secondsPerRep field (so the
// baseline can be measured on old code). Must match db/seed/build_seed.py.
const FALLBACK_SPR = { squat: 2.5, lunge: 2.5, hinge: 2.5, press: 2.5, pull: 2.5, core: 2.5, calf: 1.5, full: 4, carry: 1, conditioning: 1 };

const LEVELS = ['new', 'returning', 'strong'];
const DAYS = [1, 2, 3, 4, 5, 6];
const KITS = {
  'no kit': [],
  kettlebell: ['kettlebell'],
  'dumbbell + band': ['dumbbell', 'band'],
  'all kit': ['kettlebell', 'dumbbell', 'sandbag', 'band', 'pullup_bar', 'skipping_rope'],
};
const SETS_CREDIT = { amrap: 5, quality: 4, emom: 7, tabata: 8 };
const EMOM_CAP = { build: 40, peak: 40, deload: 30 };

const movements = seed.movements.map((m, i) => ({ id: i + 1, ...m }));
const groupFloor = Object.fromEntries(seed.muscleGroups.map((g) => [g.name, g.targetMin]));

function spr(mv) {
  if (mv.measure === 'time') return 1;
  return mv.secondsPerRep ?? FALLBACK_SPR[mv.pattern] ?? 2.5;
}
// Seconds of work one slot asks for, counting both sides of unilateral moves.
function workSeconds(ex) {
  const sides = ex.movement.unilateral ? 2 : 1;
  return ex.unit === 'sec' ? ex.target * sides : ex.target * spr(ex.movement) * sides;
}
const isHigh = (mv) => mv.complexity === 'high';
const kitOk = (mv, kit) => mv.category === 'bodyweight' || kit.has(mv.category);

// How many distinct, rule-abiding moves exist for this session's region + kit + level.
function poolSize(session, kit, level) {
  const region = session.focusGroups ? new Set(session.focusGroups) : null;
  return movements.filter(
    (mv) =>
      !mv.complexOnly &&
      !mv.mobility &&
      kitOk(mv, kit) &&
      !(level === 'new' && isHigh(mv)) &&
      mv.muscles.some((mm) => mm.emphasis === 'primary' && (!region || region.has(mm.name)))
  ).length;
}

function gapFrom(credits, day) {
  const recent = credits.filter((c) => c.day > day - 7);
  const tally = {};
  for (const c of recent) tally[c.group] = (tally[c.group] || 0) + c.sets;
  return Object.entries(groupFloor)
    .map(([name, floor]) => ({ name, deficitToFloor: floor - (tally[name] || 0) }))
    .sort((a, b) => b.deficitToFloor - a.deficitToFloor);
}

const stats = {
  sessions: 0,
  emptySessions: 0,
  shortSessions: 0,
  emomSlots: 0,
  emomOver40: 0,
  emomOverCap: 0,
  tabataTargets: 0,
  tabataSegments: 0,
  beginnerHigh: 0,
  beginnerSlots: 0,
  kitViolations: 0,
  duplicates: 0,
  nondeterministic: 0,
  swapsTried: 0,
  swapViolations: 0,
  byDays: {},
};
const examples = {};
function note(kind, msg) {
  (examples[kind] = examples[kind] || []).length < 3 && examples[kind].push(msg);
}

// ── block reset: difficulty must return to week-1 levels at the start of each block
const blockWeeks = schedule.BLOCK_WEEKS || 8;
const resetIssues = [];
for (const level of LEVELS) {
  const w0 = schedule.weekPhase(0, level).intensity;
  for (let w = blockWeeks; w < WEEKS; w += blockWeeks) {
    const wi = schedule.weekPhase(w, level).intensity;
    if (wi !== w0) resetIssues.push(`${level}: week ${w + 1} intensity ${wi} ≠ week 1 ${w0}`);
  }
}

for (const level of LEVELS) {
  for (const days of DAYS) {
    for (const [kitName, kitList] of Object.entries(KITS)) {
      const kit = new Set(kitList);
      const credits = [];
      for (let week = 0; week < WEEKS; week++) {
        const phaseType = schedule.weekPhase(week, level).type;
        const sessions = schedule.weekSessions(days, week, level);
        sessions.forEach((session, k) => {
          const day = week * 7 + Math.floor((k * 7) / sessions.length);
          const gap = gapFrom(credits, day);
          const params = {
            format: session.format,
            gap,
            movements,
            selectedEquip: kit,
            roll: session.seed ?? 0,
            intensity: session.intensity ?? 1,
            progress: {},
            focusGroups: session.focusGroups ?? null,
            level,
            phaseType,
          };
          const w = suggest.buildWorkout(params);
          const again = suggest.buildWorkout(params);
          const ex = w.exercises;
          const where = `${level}, ${days}d, ${kitName}, week ${week + 1}, ${session.label}`;
          const bucket = (stats.byDays[days] = stats.byDays[days] || { sessions: 0, empty: 0, short: 0 });

          stats.sessions++;
          bucket.sessions++;
          if (JSON.stringify(ex.map((x) => [x.movement.id, x.target])) !== JSON.stringify(again.exercises.map((x) => [x.movement.id, x.target]))) {
            stats.nondeterministic++;
          }
          const want = Math.min(formats.exerciseCount(session.format), poolSize(session, kit, level));
          if (ex.length === 0) {
            stats.emptySessions++;
            bucket.empty++;
            note('empty', where);
          } else if (ex.length < want) {
            stats.shortSessions++;
            bucket.short++;
            note('short', `${where}: ${ex.length}/${want}`);
          }
          const ids = ex.map((x) => x.movement.id);
          if (new Set(ids).size !== ids.length) stats.duplicates++;

          const checkSlot = (x, label) => {
            let bad = false;
            if (!kitOk(x.movement, kit)) {
              stats.kitViolations++;
              bad = true;
            }
            if (level === 'new') {
              stats.beginnerSlots++;
              if (isHigh(x.movement)) {
                stats.beginnerHigh++;
                note('beginnerHigh', `${where}: ${x.movement.name}${label}`);
                bad = true;
              }
            }
            if (session.format === 'emom') {
              stats.emomSlots++;
              const s = workSeconds(x);
              if (s > 40) {
                stats.emomOver40++;
                note('emomOver40', `${where}: ${x.movement.name} ×${x.target} ≈ ${Math.round(s)}s${label}`);
              }
              if (s > EMOM_CAP[phaseType]) {
                stats.emomOverCap++;
                bad = true;
              }
            }
            return bad;
          };
          ex.forEach((x) => checkSlot(x, ''));

          // Tabata: no rep targets anywhere on the timeline.
          if (session.format === 'tabata' && ex.length) {
            const tl = formats.buildTimeline('tabata', ex);
            for (const seg of tl.segments) {
              stats.tabataSegments++;
              if (seg.targetReps != null) stats.tabataTargets++;
            }
          }

          // Swaps: walk every slot through its swap cycle; every result must obey the rules.
          if (typeof suggest.swapExercise === 'function') {
            ex.forEach((_, i) => {
              let cur = ex;
              for (let n = 0; n < 4; n++) {
                const next = suggest.swapExercise({ exercises: cur, index: i, movements, selectedEquip: kit, intensity: session.intensity ?? 1, progress: {}, format: session.format, level, phaseType });
                if (!next) break;
                stats.swapsTried++;
                const sIds = next.map((x) => x.movement.id);
                const dup = new Set(sIds).size !== sIds.length;
                if (checkSlot(next[i], ' (after swap)') || dup) {
                  stats.swapViolations++;
                  note('swap', `${where}: slot ${i + 1} → ${next[i].movement.name}`);
                }
                cur = next;
              }
            });
          }

          // Credit the week's muscle tally like the app would.
          const sets = SETS_CREDIT[session.format] || 4;
          for (const x of ex) {
            for (const mm of x.movement.muscles) {
              credits.push({ day, group: mm.name, sets: sets * (mm.emphasis === 'primary' ? 1 : 0.5) });
            }
          }
        });
      }
    }
  }
}

const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : '0%');
console.log(`Simulated ${stats.sessions} sessions: ${LEVELS.length} levels × ${DAYS.length} day counts × ${Object.keys(KITS).length} kit setups × ${WEEKS} weeks`);
console.log('');
console.log(`Empty sessions            ${stats.emptySessions} (${pct(stats.emptySessions, stats.sessions)})`);
console.log(`Short sessions            ${stats.shortSessions} (${pct(stats.shortSessions, stats.sessions)})  fewer moves than the format wants, though the kit allows more`);
for (const d of DAYS) {
  const b = stats.byDays[d];
  console.log(`  ${d} day${d > 1 ? 's' : ' '}/week              empty ${pct(b.empty, b.sessions)}, short ${pct(b.short, b.sessions)}`);
}
console.log(`EMOM slots over 40s       ${stats.emomOver40} of ${stats.emomSlots} (${pct(stats.emomOver40, stats.emomSlots)})`);
console.log(`EMOM slots over week cap  ${stats.emomOverCap} (${pct(stats.emomOverCap, stats.emomSlots)})  40s build/peak, 30s deload`);
console.log(`Tabata rep targets        ${stats.tabataTargets} of ${stats.tabataSegments} segments`);
console.log(`Beginner high-skill moves ${stats.beginnerHigh} of ${stats.beginnerSlots} slots (${pct(stats.beginnerHigh, stats.beginnerSlots)})`);
console.log(`Kit violations            ${stats.kitViolations}`);
console.log(`Duplicate moves           ${stats.duplicates}`);
console.log(`Non-deterministic         ${stats.nondeterministic}`);
console.log(`Swaps checked             ${stats.swapsTried}, violations ${stats.swapViolations}`);
console.log(`Block reset               ${resetIssues.length ? `FAILS (${resetIssues[0]})` : 'ok'}`);
for (const [k, v] of Object.entries(examples)) console.log(`  e.g. ${k}: ${v.join(' | ')}`);

const violations =
  stats.emptySessions +
  stats.shortSessions +
  stats.emomOverCap +
  stats.tabataTargets +
  stats.beginnerHigh +
  stats.kitViolations +
  stats.duplicates +
  stats.nondeterministic +
  stats.swapViolations +
  resetIssues.length;
if (STRICT && violations) {
  console.error(`\n✖ ${violations} rule violations`);
  process.exit(1);
}
if (STRICT) console.log('\n✔ all rules pass');
