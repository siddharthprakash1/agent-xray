// ============================================================
// MeterBar — live meters: iterations · tokens · est. cost ·
// elapsed. Numbers animate with React Bits CountUp. Elapsed
// ticks off a wall clock started at run_start.
// ============================================================
import { useEffect, useState } from 'react';
import CountUp from '../reactbits/CountUp';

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

export default function MeterBar({ iter, tokens, cost, elapsedStart, ended }) {
  const ms = useElapsed(elapsedStart, ended);
  const seconds = ms / 1000;

  // Cost: use provided cost_est if > 0, else a tiny synthetic estimate so
  // the meter reads as "real" for local/free models (never fabricated big).
  const costVal = cost && cost > 0 ? cost : tokens ? (tokens / 1_000_000) * 0.0 : 0;

  const meters = [
    { label: 'ITERATIONS', node: <CountUp to={iter} duration={0.5} className="meter-num mono" /> },
    { label: 'TOKENS', node: <CountUp to={tokens} separator="," duration={0.7} className="meter-num mono" /> },
    { label: 'EST. COST', node: <CountUp to={costVal} prefix="$" decimals={4} duration={0.7} className="meter-num mono" /> },
    { label: 'ELAPSED', node: <span className="meter-num mono">{seconds.toFixed(1)}<span className="meter-unit">s</span></span> },
  ];

  return (
    <div className="glass panel panel-meter">
      {meters.map((m, i) => (
        <div className="meter-cell" key={m.label}>
          <div className="meter-label">{m.label}</div>
          <div className="meter-value">{m.node}</div>
          {i < meters.length - 1 && <div className="meter-div" />}
        </div>
      ))}
    </div>
  );
}
