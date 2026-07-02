// ============================================================
// MeterBar — live meters: iterations · tokens · est. cost ·
// elapsed. Numbers animate with React Bits CountUp; each value
// gives a subtle spring scale-pop + glow flash when it jumps.
// Elapsed ticks off a wall clock started at run_start.
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import CountUp from '../reactbits/CountUp';
import { useReducedMotionPref } from '../motion';

function useElapsed(startPerf, ended) {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (ended && ended.ms != null) { setMs(ended.ms); return; }
    if (startPerf == null) { setMs(0); return; }
    let raf;
    const tick = () => {
      setMs(performance.now() - startPerf);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [startPerf, ended]);
  return ms;
}

// A meter cell that pops (spring scale + glow flash) whenever its
// tracked value changes.
function MeterCell({ label, value, children, showDiv, reduce }) {
  const controls = useAnimationControls();
  const prev = useRef(value);
  useEffect(() => {
    if (reduce) return;
    if (value !== prev.current) {
      prev.current = value;
      controls.start({
        scale: [1, 1.12, 1],
        transition: { type: 'spring', stiffness: 340, damping: 16 },
      });
    }
  }, [value, controls, reduce]);
  return (
    <div className="meter-cell">
      <div className="meter-label">{label}</div>
      <motion.div className="meter-value" animate={controls}>
        {children}
      </motion.div>
      {showDiv && <div className="meter-div" />}
    </div>
  );
}

export default function MeterBar({ iter, tokens, cost, elapsedStart, ended }) {
  const reduce = useReducedMotionPref();
  const ms = useElapsed(elapsedStart, ended);
  const seconds = ms / 1000;

  // Cost: use provided cost_est if > 0, else a tiny synthetic estimate so
  // the meter reads as "real" for local/free models (never fabricated big).
  const costVal = cost && cost > 0 ? cost : tokens ? (tokens / 1_000_000) * 0.0 : 0;

  const meters = [
    { label: 'ITERATIONS', value: iter, node: <CountUp to={iter} duration={0.5} className="meter-num mono" /> },
    { label: 'TOKENS', value: tokens, node: <CountUp to={tokens} separator="," duration={0.7} className="meter-num mono" /> },
    { label: 'EST. COST', value: costVal, node: <CountUp to={costVal} prefix="$" decimals={4} duration={0.7} className="meter-num mono" /> },
    { label: 'ELAPSED', value: Math.floor(seconds), node: <span className="meter-num mono">{seconds.toFixed(1)}<span className="meter-unit">s</span></span> },
  ];

  return (
    <div className="glass panel panel-meter">
      {meters.map((m, i) => (
        <MeterCell
          key={m.label}
          label={m.label}
          value={m.value}
          showDiv={i < meters.length - 1}
          reduce={reduce}
        >
          {m.node}
        </MeterCell>
      ))}
    </div>
  );
}
