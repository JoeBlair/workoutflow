import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import Svg, { G, Path, Ellipse, Rect, Circle } from 'react-native-svg';

// Sprout — the app mascot. A procedural SVG port of assets/sprout_animated.html:
// each mode returns target joint positions per frame, limbs are solved with a
// two-bone IK, and leaves/headband trail behind on a damped spring.
//
//   <Sprout mode="idle" | "press" | "squat" | "celebrate" size={160} />
//
// Respects Reduce Motion (renders a still frame) and the `still` prop.

const GREEN = '#84AB7F';
const INK = '#3F403A';
const RED = '#E2553A';
const RED_DARK = '#C24229';
const PI = Math.PI;

const ease = (x) => x * x * (3 - 2 * x);
const rep = (t, T) => {
  const p = (t % T) / T;
  return p < 0.38 ? ease(p / 0.38) : p < 0.5 ? 1 : p < 0.9 ? 1 - ease((p - 0.5) / 0.4) : 0;
};

const MOVES = {
  idle: (t) => ({ hand: [188, 468], drop: 3 + 3 * Math.sin(t * 2.4), jump: 0, db: 0, face: 'open' }),
  press: (t) => {
    const r = rep(t, 2.4);
    return { hand: [120 - 12 * r, 335 - 172 * r], drop: 6 * (1 - r), jump: 0, db: 1, face: r > 0.15 && r < 0.85 ? 'effort' : 'open', up: 1 };
  },
  squat: (t) => {
    const r = rep(t, 2.6);
    return { hand: [118, 508], drop: 58 * r, jump: 0, db: 1, face: r > 0.5 ? 'effort' : 'open' };
  },
  celebrate: (t) => {
    const p = (t % 0.9) / 0.9;
    const j = Math.max(0, Math.sin(((p - 0.2) / 0.8) * PI));
    return {
      hand: [112 + 10 * Math.sin(t * 14), 185],
      drop: p < 0.2 ? 20 * Math.sin((p / 0.2) * PI) : 0,
      jump: p > 0.2 ? 70 * j : 0,
      db: 0,
      face: 'happy',
      up: 1,
    };
  },
};

// Two-bone IK with a rounded joint.
function limb(s, h, len, side, r) {
  const dx = h[0] - s[0];
  const dy = h[1] - s[1];
  const d = Math.min(Math.hypot(dx, dy), len * 2 - 0.5);
  const b = Math.sqrt(Math.max(0, len * len - (d * d) / 4));
  const n = Math.hypot(dx, dy) || 1;
  const e = [(s[0] + h[0]) / 2 + ((side * dy) / n) * b, (s[1] + h[1]) / 2 - ((side * dx) / n) * b];
  const m = (p, q) => [p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r];
  const a = m(e, s);
  const c = m(e, h);
  return `M${s}L${a}Q${e} ${c}L${h}`;
}

function createSim(mode) {
  return { mode, t: 0, cur: null, lag: 0, vel: 0 };
}

// Advance the simulation and return everything the SVG needs for one frame.
function step(sim, dt) {
  sim.t += dt;
  const t = sim.t;
  const g = (MOVES[sim.mode] || MOVES.idle)(t);
  if (!sim.cur) sim.cur = { hx: g.hand[0], hy: g.hand[1], drop: g.drop, jump: g.jump, db: g.db };
  const cur = sim.cur;
  const k = 1 - Math.exp(-dt * 22);
  const py = cur.drop - cur.jump;
  cur.hx += (g.hand[0] - cur.hx) * k;
  cur.hy += (g.hand[1] - cur.hy) * k;
  cur.drop += (g.drop - cur.drop) * k;
  cur.jump += (g.jump - cur.jump) * k;
  cur.db += (g.db - cur.db) * k;
  const v = (cur.drop - cur.jump - py) / Math.max(dt, 0.001);
  sim.vel += ((v * 0.09 - sim.lag) * 130 - sim.vel * 11) * dt;
  sim.lag += sim.vel * dt;

  const d = cur.drop;
  const q = (d / 58) * 0.05;
  const sway = 3 * Math.sin(t * 3);
  const lag = sim.lag;

  const sides = {};
  for (const [S, f] of [['L', (x) => x], ['R', (x) => 600 - x]]) {
    const s = S === 'L' ? 1 : -1;
    const H = [f(cur.hx), cur.hy + d];
    sides[S] = {
      leg: limb([f(252), 500 + d], [f(204), 612], 60.5, -s, 0.75),
      arm: limb([f(206), 385 + d * 1.05], H, 122, g.up ? s : -s, 0.6),
      hand: H,
      db: `translate(${H[0]} ${H[1]}) scale(${Math.max(0.001, cur.db)})`,
      fist: cur.db > 0.3 ? 1 : 0,
    };
  }

  const blink = (t + 2) % 3.4 < 0.13 ? 0.1 : 1;

  return {
    all: `translate(0 ${-cur.jump})`,
    upper: `translate(300 ${520 + d}) scale(${1 + q} ${1 - q}) translate(-300 -520)`,
    leafL: `rotate(${lag * 1.1 + sway} 300 192)`,
    leafR: `rotate(${-lag * 1.1 + sway} 306 192)`,
    tail: `rotate(${lag * 1.6 - 14 + sway * 2} 200 262)`,
    sides,
    face: g.face,
    eyeRy: 20 * blink,
    shadowRx: (150 + d * 0.5) * (1 - cur.jump / 220),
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

const stroke = { fill: 'none', stroke: INK, strokeWidth: 10, strokeLinecap: 'round', strokeLinejoin: 'round' };
const limbStroke = (w) => ({ fill: 'none', stroke: GREEN, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' });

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
  // character eases into the new motion instead of snapping.
  useEffect(() => {
    sim.current.mode = mode;
    sim.current.t = 0;
    if (still || reduceMotion) setFrame(step(sim.current, 0.016));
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
  return (
    <Svg
      width={size}
      height={(size * VB_H) / 600}
      viewBox={`0 ${VB_TOP} 600 ${VB_H}`}
      style={style}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Sprout, the app mascot"
    >
      <Ellipse cx={300} cy={652} rx={f.shadowRx} ry={14} fill={INK} opacity={0.12} />
      <G transform={f.all}>
        <Path d={f.sides.L.leg} {...limbStroke(64)} />
        <Path d={f.sides.R.leg} {...limbStroke(64)} />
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
          <Path
            fill={GREEN}
            transform={f.leafL}
            d="M306 200C288 155 250 118 205 123C160 130 162 186 205 189C245 191 270 184 290 200Z"
          />
          <Path
            fill={GREEN}
            transform={f.leafR}
            d="M296 200C298 150 268 122 283 84C300 50 352 58 356 104C359 145 332 170 320 200Z"
          />
        </G>
        <Path d={f.sides.L.arm} {...limbStroke(54)} />
        <Path d={f.sides.R.arm} {...limbStroke(54)} />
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
              <Ellipse cx={258} cy={342} rx={15} ry={f.eyeRy} fill={INK} />
              <Ellipse cx={342} cy={342} rx={15} ry={f.eyeRy} fill={INK} />
              <Path fill={INK} d="M276 376H324C324 412 276 412 276 376Z" />
              <Ellipse cx={300} cy={395} rx={10} ry={5} fill="#F07F78" />
            </G>
          )}
          {f.face === 'effort' && (
            <G>
              <Path d="M244 330L268 342L244 354" {...stroke} />
              <Path d="M356 330L332 342L356 354" {...stroke} />
              <Path d="M280 386Q290 376 300 386T320 386" {...stroke} />
            </G>
          )}
          {f.face === 'happy' && (
            <G>
              <Path d="M240 346Q258 322 276 346" {...stroke} />
              <Path d="M324 346Q342 322 360 346" {...stroke} />
              <Path d="M280 378Q300 400 320 378" {...stroke} />
            </G>
          )}
        </G>
        <Dumbbell transform={f.sides.L.db} />
        <Dumbbell transform={f.sides.R.db} />
        <Circle cx={f.sides.L.hand[0]} cy={f.sides.L.hand[1]} r={27} fill={GREEN} opacity={f.sides.L.fist} />
        <Circle cx={f.sides.R.hand[0]} cy={f.sides.R.hand[1]} r={27} fill={GREEN} opacity={f.sides.R.fist} />
      </G>
    </Svg>
  );
}
