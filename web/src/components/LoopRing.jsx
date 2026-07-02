// ============================================================
// LoopRing — center hero. An SVG orbit ring segmented into
// Think -> Act -> Observe. The active phase (from `phase`)
// illuminates and pulses; the iteration count (`iter`) sits in
// the middle. A rotating comet traces the orbit while running.
// ============================================================
import { motion, AnimatePresence } from 'framer-motion';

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
  const activeIndex = PHASES.findIndex((p) => p.key === phase);

  return (
    <div className="loopring">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="loopring-svg" role="img" aria-label="Agent loop ring">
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
                <path
                  d={arcPath(C, C, R, start, end)}
                  fill="none"
                  stroke={p.color}
                  strokeWidth="14"
                  strokeLinecap="round"
                  filter={`url(#blur-${p.key})`}
                  opacity="0.55"
                />
              )}
              <motion.path
                d={arcPath(C, C, R, start, end)}
                fill="none"
                stroke={p.color}
                strokeWidth={active ? 11 : 8}
                strokeLinecap="round"
                initial={false}
                animate={{
                  opacity: active ? 1 : 0.28,
                  strokeWidth: active ? 11 : 8,
                }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
              />
            </g>
          );
        })}

        {/* rotating comet while running */}
        {running && (
          <motion.g
            style={{ originX: '160px', originY: '160px' }}
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 6, ease: 'linear' }}
          >
            <circle cx={C} cy={C - R} r="4.5" fill="#EDECF2" opacity="0.9" />
            <circle cx={C} cy={C - R} r="9" fill="#22D3EE" opacity="0.25" />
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
      </svg>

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
            <span className="gradient-text">{phase.toUpperCase()}</span>
          ) : (
            <span style={{ color: 'var(--muted)' }}>IDLE</span>
          )}
        </div>
      </div>
    </div>
  );
}
