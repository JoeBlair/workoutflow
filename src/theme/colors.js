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

  // Monochrome base. The single accent (sage) is applied ONLY to action /
  // progress / completed elements — never to list/info screens.
  accent: '#1A1916', // ink — used for monochrome fills, borders, selected states
  accentSoft: '#ECEAE3', // quiet fill for selected/active surfaces (stays neutral)
  stone: '#857F73', // restrained tonal grey-taupe — runs
  stoneSoft: '#ECEAE3',
  sage: '#5F9468', // the one accent — dial arc, primary CTAs, progress
  sageSoft: '#E6F0E6',
  success: '#5F9468', // "done" / completed = sage
  successSoft: '#E6F0E6',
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
