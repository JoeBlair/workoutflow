// WorkoutFlow — simple & classy, "Equinox" direction: monochrome and editorial.
// A warm bone canvas, crisp white cards, near-black ink, generous negative space,
// hairline rules. No bright colour — the type and spacing do the work. The single
// tonal move is a quiet stone for runs so they read apart from workouts.
export const colors = {
  bg: '#F3F1EC', // warm bone canvas
  card: '#FFFFFF',
  paper: '#FFFFFF',
  ink: '#1A1916', // near-black — primary text & active states
  charcoal: '#3B3A35',
  muted: '#9C988E', // secondary / placeholder
  line: '#E4E2DB', // hairlines

  accent: '#1A1916', // monochrome: the accent IS ink
  accentSoft: '#ECEAE3', // quiet fill for selected/active surfaces
  stone: '#857F73', // restrained tonal grey-taupe — runs
  stoneSoft: '#ECEAE3',
  sage: '#857F73', // legacy alias → stone (kept so older refs don't break)
  success: '#1A1916', // "done" reads as confident ink, not a colour
  successSoft: '#ECEAE3',
  white: '#FFFFFF',
};

// Tonal identity for a session. Workouts share the ink accent (the format NAME is
// the identity, not a colour); runs get the quiet stone. Keeps it monochrome.
export function sessionColor(kindOrFormat) {
  if (kindOrFormat === 'run') return { main: colors.stone, soft: colors.stoneSoft };
  return { main: colors.ink, soft: colors.accentSoft };
}

export const fonts = {
  weightBlack: '800',
  weightBold: '700',
  weightMed: '600',
};

export const MUSCLE_COLORS = {
  quads: '#3B3A35',
  hamstrings: '#857F73',
  glutes: '#3B3A35',
  back: '#3B3A35',
  shoulders: '#857F73',
  chest: '#3B3A35',
  core: '#3B3A35',
  grip: '#9C988E',
  calves: '#B7B4AB',
};
