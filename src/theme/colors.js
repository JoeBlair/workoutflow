// WorkoutFlow — warm, earthy palette drawn from the brand logo: cream canvas,
// deep teal-green ink/brand, terracotta as the action accent, gold for completion.
// Calm and editorial; colour is used with intent (action / done), not decoration.
//   teal  = text, headings, selected/active surfaces (brand)
//   clay  = the action accent — dial arc, primary CTAs, in-progress
//   gold  = achievement — completed ticks, streak, current-week
export const colors = {
  bg: '#F4F0E6', // warm cream canvas (from the logo)
  card: '#FFFFFF',
  paper: '#FFFFFF',
  ink: '#2E4340', // deep teal-green — primary text & brand
  charcoal: '#4C5A55', // muted teal — secondary text
  muted: '#9B968A', // warm grey — placeholder/labels
  line: '#E6E0D4', // warm hairlines

  accent: '#2E4340', // = ink (teal) — borders, eyebrows, badges, selected states
  accentSoft: '#E4EBE6', // pale teal fill for selected/active surfaces
  stone: '#857F73', // residual tonal grey-taupe
  stoneSoft: '#ECEAE3',
  sage: '#C0704E', // ACTION accent (terracotta) — dial, CTAs, progress
  sageSoft: '#F1E2D9', // pale terracotta
  success: '#2E4340', // COMPLETED (teal) — high-contrast tick on cream
  successSoft: '#E4EBE6',
  gold: '#C79763', // achievement highlights — streak, current-week, "getting stronger"
  goldSoft: '#F2E7D2',
  clay: '#C0704E',
  teal: '#2E4340',
  white: '#FFFFFF',
};

// Tonal identity for a session. Workouts share the teal brand accent (the format
// NAME is the identity, not a colour); runs (legacy) get the quiet stone.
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
  quads: '#2E4340',
  hamstrings: '#C0704E',
  glutes: '#C79763',
  back: '#2E4340',
  shoulders: '#C0704E',
  chest: '#C79763',
  core: '#2E4340',
  grip: '#9B968A',
  calves: '#B7B4AB',
};
