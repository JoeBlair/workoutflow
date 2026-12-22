import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import Svg, { G, Path, Ellipse, Rect, Circle } from 'react-native-svg';

// Sprout — the Beansprout mascot. A procedural SVG port of
// assets/beansprout_animated.html: each move returns joint targets per frame,
// every joint eases toward its target, limbs are solved with two-bone IK, and
// the leaves/headband trail behind on a damped spring.
//
//   <Sprout mode="wave" size={160} />
//
// Modes:
//   idle       gentle breathing, hands on hips
//   wave       says hello
//   press      overhead dumbbell press
//   squat      front-rack dumbbell squat
//   pause      sits down, looks around, taps a foot (paused / rest day)
//   stretch    side-to-side overhead stretch (warm-up / easy week)
//   hydrate    drinks from a water bottle (rest between sets / after a session)
//   celebrate  jumps for joy
//
// Switching mode eases from the current pose instead of snapping. Respects
// Reduce Motion (renders a still frame) and the `still` prop.

export const SPROUT_MODES = ['idle', 'wave', 'press', 'squat', 'pause', 'stretch', 'hydrate', 'celebrate'];

const GREEN = '#84AB7F';
const GREEN_DARK = '#6F986B';
const INK = '#3F403A';
const RED = '#E2553A';
const RED_DARK = '#C24229';
const PURPLE = '#6E668F';
const WATER = '#8FBFD6';
const PI = Math.PI;

const ease = (x) => x * x * (3 - 2 * x);
const rep = (t, T) => {
  const p = (t % T) / T;
  return p < 0.38 ? ease(p / 0.38) : p < 0.5 ? 1 : p < 0.9 ? 1 - ease((p - 0.5) / 0.4) : 0;
};

const HIP = [188, 468];
const BASE = {
  R: null, drop: 0, jump: 0, db: 0, face: 'open', up: 0, upR: null, tilt: 0, droop: 0, sit: 0,
  foot: 204, arm: 122, bot: 0, brot: 0, look: 0, level: 1, shade: 0, tap: 0,
};

// Each move returns joint targets (x is mirrored for the right side).
const MOVES = {
  press: (t) => {
    const r = rep(t, 2.4);
    return { L: [120 - 12 * r, 335 - 172 * r], drop: 6 * (1 - r), db: 1, face: r > 0.15 && r < 0.85 ? 'effort' : 'open', up: 1 };
  },
  squat: (t) => {
    const r = rep(t, 2.6);
    return { L: [112, 340], drop: 60 * r, db: 1, face: r > 0.5 ? 'effort' : 'open', up: 1, foot: 168 };
  },
  pause: (t) => {
    const c = t % 6;
    const l = c < 1.6 ? 0 : c < 3 ? -1 : c < 3.4 ? 0 : c < 4.8 ? 1 : 0;
    return {
      L: [118, 510], drop: 104 + 2 * Math.sin(t * 2), sit: 1, arm: 84, droop: 14, look: l, tilt: l * 2.5,
      tap: c > 3.2 ? Math.max(0, Math.sin(t * 9)) * 14 : 0,
    };
  },
  hydrate: (t) => {
    const c = t % 5.2;
    const d = c > 1 && c < 3.2;
    const done = c >= 3.2;
    return {
      L: HIP, R: d ? [214, 398] : [122, 455],
      drop: d ? 2 : done ? 5 + 4 * Math.sin(t * 5) : 6,
      bot: 1, brot: d ? -78 : 0, tilt: d ? 5 : 0, face: d || done ? 'happy' : 'open',
      droop: c < 1 ? 26 : d ? 26 - (34 * (c - 1)) / 2.2 : -8,
      level: d ? 1 - (0.75 * (c - 1)) / 2.2 : done ? 0.25 : 1,
    };
  },
  stretch: (t) => {
    const w = Math.sin(t * 1.5);
    const s = Math.max(-1, Math.min(1, w * 2.2));
    const o = [160, 150];
    return { L: s > 0 ? o : HIP, R: s < 0 ? o : HIP, up: s > 0, upR: s < 0, tilt: s * 13, drop: 4, face: 'happy', foot: 190, shade: 1 };
  },
  wave: (t) => ({ L: HIP, R: [96 + 20 * Math.sin(t * 9), 215], upR: 1, tilt: -3 + 2 * Math.sin(t * 4.5), drop: 3 + 3 * Math.sin(t * 4.5) }),
  celebrate: (t) => {
    const p = (t % 0.9) / 0.9;
    const j = Math.max(0, Math.sin(((p - 0.2) / 0.8) * PI));
    return {
      L: [112 + 10 * Math.sin(t * 14), 185],
      drop: p < 0.2 ? 20 * Math.sin((p / 0.2) * PI) : 0,
      jump: p > 0.2 ? 70 * j : 0,
      face: 'happy', up: 1,
    };
  },
  idle: (t) => ({ L: HIP, drop: 3 + 3 * Math.sin(t * 2.4) }),
};

// Two-bone IK with a rounded joint; side in [-1,1] picks the bend.
function limb(s, h, len, side, r) {
  const dx = h[0] - s[0];
  const dy = h[1] - s[1];
  const n = Math.hypot(dx, dy) || 1;
  const d = Math.min(n, len * 2 - 0.5);
  const b = side * Math.sqrt(Math.max(0, len * len - (d * d) / 4));
  const e = [(s[0] + h[0]) / 2 + (dy / n) * b, (s[1] + h[1]) / 2 - (dx / n) * b];
  const m = (p, q) => [p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r];
  const a = m(e, s);
  const c = m(e, h);
  return `M${s[0]} ${s[1]}L${a[0]} ${a[1]}Q${e[0]} ${e[1]} ${c[0]} ${c[1]}L${h[0]} ${h[1]}`;
}

// Per-joint easing speeds for the slower, more relaxed moves.
const SLOW = { tilt: 9, droop: 5, look: 9, sit: 14, foot: 14, arm: 14, brot: 11, lx: 16, ly: 16, rx: 16, ry: 16 };
const FAST_MODES = new Set(['press', 'squat', 'celebrate']);

function createSim(mode) {
  return { mode, t: 0, cur: null, lag: 0, vel: 0 };
}

// Advance the simulation and return everything the SVG needs for one frame.
function step(sim, dt) {
  sim.t += dt;
  const t = sim.t;
  const g = { ...BASE, ...(MOVES[sim.mode] || MOVES.idle)(t) };
  const R = g.R || g.L;
  const T = {
    lx: g.L[0], ly: g.L[1], rx: R[0], ry: R[1],
    ul: g.up ? 1 : -1, ur: (g.upR == null ? g.up : g.upR) ? 1 : -1,
    drop: g.drop, jump: g.jump, db: g.db, tilt: g.tilt, droop: g.droop, sit: g.sit, foot: g.foot,
    arm: g.arm, bot: g.bot, brot: g.brot, look: g.look, level: g.level, shade: g.shade,
  };
  if (!sim.cur) sim.cur = { ...T };
  const cur = sim.cur;
  const py = cur.drop - cur.jump;
  const fast = FAST_MODES.has(sim.mode);
  for (const k in T) cur[k] += (T[k] - cur[k]) * (1 - Math.exp(-dt * (fast ? 22 : SLOW[k] || 18)));
  const v = (cur.drop - cur.jump - py) / Math.max(dt, 0.001);
  sim.vel += ((v * 0.09 - sim.lag) * 130 - sim.vel * 11) * dt;
  sim.lag += sim.vel * dt;

  const d = cur.drop;
  const q = Math.min(d / 58, 1) * 0.05;
  const sway = 3 * Math.sin(t * 3);
  const a = (cur.tilt * PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const rot = (p) => {
    const x = p[0] - 300;
    const y = p[1] - 520;
    return [300 + x * ca - y * sa, 520 + d + x * sa + y * ca];
  };
  const lag = sim.lag;
  const legLen = Math.max(60.5, Math.hypot(252 - cur.foot, 124) / 2 + 0.5);
  const sitting = cur.sit > 0.6;

  const sides = {};
  for (const S of ['L', 'R']) {
    const l = S === 'L';
    const f = (x) => (l ? x : 600 - x);
    const s = l ? 1 : -1;
    const H = rot([f(l ? cur.lx : cur.rx), l ? cur.ly : cur.ry]);
    const upness = l ? cur.ul : cur.ur;
    const k = cur.shade * Math.max(0, upness);
    const rgb = [[132, 111], [171, 152], [127, 107]].map(([p0, p1]) => Math.round(p0 + (p1 - p0) * k));
    sides[S] = {
      leg: limb([f(252), 488 + d], [f(cur.foot), 612], legLen, -s, 0.75),
      sit: `translate(${f(232)} 606) rotate(${s * -22 + (l ? 0 : -(g.tap || 0))}) scale(${s} 1)`,
      arm: limb(rot([f(206), 385]), H, cur.arm, s * upness, 0.6),
      armColor: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
      hand: H,
      showDb: cur.db > 0.05,
      db: `translate(${H[0]} ${H[1]}) scale(${Math.max(0.001, cur.db)})`,
      showFist: cur.db > 0.3 || (!l && cur.bot > 0.3),
    };
  }
  const RH = sides.R.hand;
  const water = 78 * cur.level;
  const blink = (t + 2) % 3.4 < 0.13 ? 0.1 : 1;

  return {
    all: `translate(0 ${-cur.jump})`,
    upper: `translate(300 ${520 + d}) rotate(${cur.tilt}) scale(${1 + q} ${1 - q}) translate(-300 -520)`,
    leafL: `rotate(${lag * 1.1 + sway - cur.droop} 300 192)`,
    leafR: `rotate(${-lag * 1.1 + sway + cur.droop} 306 192)`,
    tail: `rotate(${lag * 1.6 - 14 + sway * 2 - cur.tilt} 200 262)`,
    sitting,
    sides,
    showBottle: cur.bot > 0.05,
    bottle: `translate(${RH[0]} ${RH[1]}) rotate(${cur.brot}) scale(${Math.max(0.001, cur.bot * 1.2)})`,
    waterY: 42 - water,
    waterH: water,
    face: g.face,
    eyeRy: 20 * blink,
    look: cur.look * 12,
    shadowRx: (150 + Math.min(d, 60) * 0.5 + cur.sit * 20) * (1 - cur.jump / 220),
  };
}

function Dumbbell({ transform }) {
  return (
    <G transform={transform}>
      <Rect x={-40} y={-7} width={80} height={14} fill={INK} />
      <Rect x={-62} y={-22} width={20} height={44} rx={7} fill={INK} />
      <Rect x={-46} y={-33} width={20} height={66} rx={7} fill={INK} />
      <Rect x={26} y={-33} width={20} height={66} rx={7} fill={INK} />
      <Rect x={42} y={-22} width={20} height={44} rx={7} fill={INK} />
    </G>
  );
}

const faceStroke = { fill: 'none', stroke: INK, strokeWidth: 10, strokeLinecap: 'round', strokeLinejoin: 'round' };
const limbStroke = (w, color = GREEN) => ({ fill: 'none', stroke: color, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' });

// Viewbox has extra headroom above the original 0..700 so the celebrate jump
// doesn't clip the leaves.
const VB_TOP = -40;
const VB_H = 740;

export default function Sprout({ mode = 'idle', size = 160, still = false, style }) {
  const sim = useRef(createSim(mode));
  const [frame, setFrame] = useState(() => step(sim.current, 0.016));
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduceMotion(!!v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => setReduceMotion(!!v));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);

  // Switching mode restarts the move clock but keeps the current pose, so the
  // character eases into the new motion instead of snapping. For a still frame
  // (Reduce Motion), settle the pose by running the sim briefly.
  useEffect(() => {
    sim.current.mode = mode;
    sim.current.t = 0;
    if (still || reduceMotion) {
      let f;
      for (let i = 0; i < 60; i++) f = step(sim.current, 0.016);
      setFrame(f);
    }
  }, [mode, still, reduceMotion]);

  useEffect(() => {
    if (still || reduceMotion) return undefined;
    let raf;
    let last = 0;
    const loop = (now) => {
      const dt = last ? Math.min(0.033, (now - last) / 1000) : 0.016;
      last = now;
      setFrame(step(sim.current, dt));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [still, reduceMotion]);

  const f = frame;
  const { L, R } = f.sides;
  return (
    <Svg
      width={size}
      height={(size * VB_H) / 600}
      viewBox={`0 ${VB_TOP} 600 ${VB_H}`}
      style={style}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Sprout, the Beansprout mascot"
    >
      <Ellipse cx={300} cy={652} rx={f.shadowRx} ry={14} fill={INK} opacity={0.12} />
      <G transform={f.all}>
        {!f.sitting && <Path d={L.leg} {...limbStroke(64)} />}
        {!f.sitting && <Path d={R.leg} {...limbStroke(64)} />}
        <G transform={f.upper}>
          <G transform={f.tail}>
            <Path
              fill={RED_DARK}
              d="M199.2 256C159.2 264 149.2 304 107.2 312C121.2 324 137.2 332 149.2 332C177.2 314 181.2 288 199.2 278Z"
            />
            <Path
              fill={RED}
              d="M199.2 246C154.2 228 137.2 276 77.2 252C83.2 274 91.2 284 101.2 292C147.2 302 159.2 264 199.2 278Z"
            />
          </G>
          <Path fill={GREEN} transform={f.leafL} d="M306 200C288 155 250 118 205 123C160 130 162 186 205 189C245 191 270 184 290 200Z" />
          <Path fill={GREEN} transform={f.leafR} d="M296 200C298 150 268 122 283 84C300 50 352 58 356 104C359 145 332 170 320 200Z" />
        </G>
        <Path d={L.arm} {...limbStroke(54, L.armColor)} />
        <Path d={R.arm} {...limbStroke(54, R.armColor)} />
        <G transform={f.upper}>
          <Path
            fill={GREEN}
            d="M300 180C385 180 415 250 418 330C421 430 425 530 300 530C175 530 179 430 182 330C185 250 215 180 300 180Z"
          />
          <Path
            fill={RED}
            d="M203.7 236Q300 262 396.3 236C403.9 250.2 409.3 266.5 412.8 284Q300 312 187.2 284C190.7 266.5 196.1 250.2 203.7 236Z"
          />
          {f.face === 'open' && (
            <G>
              <Ellipse cx={258 + f.look} cy={342} rx={15} ry={f.eyeRy} fill={INK} />
              <Ellipse cx={342 + f.look} cy={342} rx={15} ry={f.eyeRy} fill={INK} />
              <Path fill={INK} d="M276 376H324C324 412 276 412 276 376Z" />
              <Ellipse cx={300} cy={395} rx={10} ry={5} fill="#F07F78" />
            </G>
          )}
          {f.face === 'effort' && (
            <G>
              <Path d="M244 330L268 342L244 354" {...faceStroke} />
              <Path d="M356 330L332 342L356 354" {...faceStroke} />
              <Path d="M280 386Q290 376 300 386T320 386" {...faceStroke} />
            </G>
          )}
          {f.face === 'happy' && (
            <G>
              <Path d="M240 346Q258 322 276 346" {...faceStroke} />
              <Path d="M324 346Q342 322 360 346" {...faceStroke} />
              <Path d="M280 378Q300 400 320 378" {...faceStroke} />
            </G>
          )}
        </G>
        {f.sitting && <Path transform={L.sit} d="M14 0H-26" {...limbStroke(62, GREEN_DARK)} />}
        {f.sitting && <Path transform={R.sit} d="M14 0H-26" {...limbStroke(62, GREEN_DARK)} />}
        {f.showBottle && (
          <G transform={f.bottle}>
            <Rect x={-24} y={-46} width={48} height={94} rx={13} fill="#fff" stroke={PURPLE} strokeWidth={6} />
            <Rect x={-18} y={f.waterY} width={36} height={f.waterH} rx={8} fill={WATER} />
            <Rect x={-12} y={-66} width={24} height={20} rx={5} fill={PURPLE} />
          </G>
        )}
        {L.showDb && <Dumbbell transform={L.db} />}
        {R.showDb && <Dumbbell transform={R.db} />}
        {L.showFist && <Circle cx={L.hand[0]} cy={L.hand[1]} r={27} fill={GREEN} />}
        {R.showFist && <Circle cx={R.hand[0]} cy={R.hand[1]} r={27} fill={GREEN} />}
      </G>
    </Svg>
  );
}
