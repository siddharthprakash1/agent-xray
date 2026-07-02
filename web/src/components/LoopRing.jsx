// ============================================================
// LoopRing — center hero. An SVG orbit ring segmented into
// Think -> Act -> Observe. The active phase (from `phase`)
// illuminates with a spring, a glow pulse fires on every phase
// change, a conic-gradient sweep rotates continuously behind the
// ring, and the whole assembly gently "breathes" while running.
// framer-motion springs drive the phase transitions (not tweens).
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useMotionValue, useSpring } from 'framer-motion';
import { SPRING_SNAP, useReducedMotionPref } from '../motion';

const PHASES = [
  { key: 'think', label: 'THINK', color: '#7C5CFF' },
  { key: 'act', label: 'ACT', color: '#A78BFA' },
  { key: 'observe', label: 'OBSERVE', color: '#22D3EE' },
];

// Geometry
const SIZE = 320;
const C = SIZE / 2;
const R = 120;
const GAP = 0.12; // radians gap between arcs
const SEG = (Math.PI * 2) / 3;

function polar(cx, cy, r, a) {
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

function arcPath(cx, cy, r, start, end) {
  const [x1, y1] = polar(cx, cy, r, start);
  const [x2, y2] = polar(cx, cy, r, end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

export default function LoopRing({ phase, iter, running, ended }) {
  const reduce = useReducedMotionPref();
  const activeIndex = PHASES.findIndex((p) => p.key === phase);
  const activeColor = activeIndex >= 0 ? PHASES[activeIndex].color : '#7C5CFF';

  // Glow pulse: bump a spring on every phase change so the ring
  // flashes/expands then settles.
  const pulse = useMotionValue(0);
  const pulseSpring = useSpring(pulse, { stiffness: 260, damping: 14 });
  const prevPhase = useRef(phase);
  useEffect(() => {
    if (phase && phase !== prevPhase.current && !reduce) {
      pulse.set(1);
      const id = setTimeout(() => pulse.set(0), 60);
      prevPhase.current = phase;
      return () => clearTimeout(id);
    }
    prevPhase.current = phase;
  }, [phase, pulse, reduce]);

  // Gentle "breathing" while running.
  const breathe = running && !reduce
    ? { scale: [1, 1.018, 1] }
    : { scale: 1 };

  return (
    <div className="loopring">
      {/* Rotating conic-gradient sweep behind the ring (buttery continuous). */}
      {!reduce && (
        <motion.div
          className="loopring-sweep"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, ${activeColor}00 40deg, ${activeColor}55 120deg, ${activeColor}00 210deg, transparent 360deg)`,
          }}
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: running ? 7 : 16, ease: 'linear' }}
        />
      )}

      {/* Phase-change glow pulse. */}
      <motion.div
        className="loopring-pulse"
        style={{
          opacity: pulseSpring,
          scale: useSpring(pulse, { stiffness: 200, damping: 18 }),
          background: `radial-gradient(circle, ${activeColor}44, transparent 60%)`,
        }}
      />

      <motion.svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="loopring-svg"
        role="img"
        aria-label="Agent loop ring"
        animate={breathe}
        transition={{ repeat: Infinity, duration: 4.5, ease: 'easeInOut' }}
      >
        <defs>
          <radialGradient id="ringGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(124,92,255,0.18)" />
            <stop offset="70%" stopColor="rgba(34,211,238,0.05)" />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
          {PHASES.map((p) => (
            <filter key={p.key} id={`blur-${p.key}`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
          ))}
        </defs>

        {/* central glow */}
        <circle cx={C} cy={C} r={R + 24} fill="url(#ringGlow)" />

        {/* faint full track */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="10" />

        {/* three phase arcs */}
        {PHASES.map((p, i) => {
          const start = -Math.PI / 2 + i * SEG + GAP / 2;
          const end = -Math.PI / 2 + (i + 1) * SEG - GAP / 2;
          const active = i === activeIndex;
          return (
            <g key={p.key}>
              {active && (
                <motion.path
                  d={arcPath(C, C, R, start, end)}
                  fill="none"
                  stroke={p.color}
                  strokeWidth="14"
                  strokeLinecap="round"
                  filter={`url(#blur-${p.key})`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0.45, 0.75, 0.55] }}
                  transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
                />
              )}
              <motion.path
                d={arcPath(C, C, R, start, end)}
                fill="none"
                stroke={p.color}
                strokeLinecap="round"
                initial={false}
                animate={{
                  opacity: active ? 1 : 0.24,
                  strokeWidth: active ? 12 : 8,
                }}
                transition={reduce ? { duration: 0 } : SPRING_SNAP}
              />
            </g>
          );
        })}

        {/* rotating comet while running (spring-smoothed via linear rAF) */}
        {running && !reduce && (
          <motion.g
            style={{ originX: '160px', originY: '160px' }}
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 6, ease: 'linear' }}
          >
            <circle cx={C} cy={C - R} r="4.5" fill="#EDECF2" opacity="0.95" />
            <circle cx={C} cy={C - R} r="10" fill={activeColor} opacity="0.28" />
          </motion.g>
        )}

        {/* phase labels around the ring */}
        {PHASES.map((p, i) => {
          const mid = -Math.PI / 2 + i * SEG + SEG / 2;
          const [lx, ly] = polar(C, C, R + 34, mid);
          const active = i === activeIndex;
          return (
            <text
              key={`lbl-${p.key}`}
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={active ? p.color : 'rgba(154,152,166,0.65)'}
              style={{
                fontFamily: 'Space Grotesk, sans-serif',
                fontSize: '11px',
                letterSpacing: '0.16em',
                fontWeight: active ? 700 : 500,
                transition: 'fill 0.3s',
              }}
            >
              {p.label}
            </text>
          );
        })}
      </motion.svg>

      {/* center readout */}
      <div className="loopring-center">
        <div className="loopring-iterlabel">ITERATION</div>
        <AnimatePresence mode="popLayout">
          <motion.div
            key={iter}
            className="loopring-iter mono"
            initial={{ y: 18, opacity: 0, scale: 0.8 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -18, opacity: 0, scale: 0.8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          >
            {String(iter).padStart(2, '0')}
          </motion.div>
        </AnimatePresence>
        <div className="loopring-phase">
          {ended ? (
            <span style={{ color: 'var(--ok)' }}>COMPLETE</span>
          ) : phase ? (
            <motion.span
              key={phase}
              className="gradient-text"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_SNAP}
            >
              {phase.toUpperCase()}
            </motion.span>
          ) : (
            <span style={{ color: 'var(--muted)' }}>IDLE</span>
          )}
        </div>
      </div>
    </div>
  );
}
