// ============================================================
// ContextWindow — a vertical stack of turn-blocks that grows as
// `context_stat.turns` increases, with a budget line at `max`.
// On `compaction`, the older blocks physically COLLAPSE and MERGE
// into ONE glowing "summary" block (framer-motion layout + spring),
// the token bar springs to its new width, and a gradient shimmer
// sweeps along the fill. This is the hero beat.
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import CountUp from '../reactbits/CountUp';
import { SPRING_SOFT, SPRING, useReducedMotionPref } from '../motion';

export default function ContextWindow({ context, compaction, compacting }) {
  const reduce = useReducedMotionPref();
  const { used = 0, max = 2000, turns = 0 } = context || {};
  const pct = Math.min(100, (used / max) * 100);
  const near = pct > 82;

  // Track blocks. After a compaction event, we show a single summary
  // block plus however many fresh turns exist beyond it.
  const [blocks, setBlocks] = useState([]);
  const lastCompactionRef = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    const compacted = compaction && compaction !== lastCompactionRef.current;
    if (compacted) {
      lastCompactionRef.current = compaction;
      // Replace all prior turn blocks with a single summary block.
      setBlocks([{ id: `sum-${compaction.at}`, kind: 'summary', n: compaction.summarized_turns }]);
      return;
    }
    // Otherwise reconcile the count of plain turn blocks to `turns`,
    // preserving any leading summary block.
    setBlocks((prev) => {
      const summary = prev.filter((b) => b.kind === 'summary');
      const plainCount = turns - summary.length; // turns already counts the summary as 1
      const desired = Math.max(0, plainCount);
      const plain = [];
      for (let i = 0; i < desired; i++) {
        const existing = prev.find((b) => b.kind === 'turn' && b.idx === i);
        plain.push(existing || { id: `t-${summary.length}-${i}`, kind: 'turn', idx: i });
      }
      return [...summary, ...plain];
    });
  }, [turns, compaction]);

  // Auto-scroll to newest block.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [blocks.length]);

  return (
    <div className="glass panel panel-context">
      <div className="panel-head">
        <div className="panel-label"><span className="dot" />Context Window</div>
        <div className="ctx-budget mono">
          <CountUp to={used} className="ctx-used" separator="," duration={0.6} />
          <span className="ctx-slash"> / {max.toLocaleString()}</span>
          <span className="ctx-tok">tok</span>
        </div>
      </div>

      {/* budget bar with a spring width + moving gradient shimmer */}
      <div className="ctx-bar">
        <motion.div
          className={`ctx-fill ${near ? 'near' : ''}`}
          animate={{ width: `${pct}%` }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 130, damping: 24, mass: 0.9 }}
        >
          {!reduce && <span className="ctx-fill-shimmer" />}
        </motion.div>
        <div className="ctx-budgetline" />
      </div>

      {/* stack of turn blocks */}
      <div className="ctx-stack" ref={scrollRef}>
        <AnimatePresence mode="popLayout" initial={false}>
          {blocks.map((b) =>
            b.kind === 'summary' ? (
              <motion.div
                key={b.id}
                layout
                className="ctx-block ctx-summary"
                initial={{ opacity: 0, scaleY: 0.15, y: -8, filter: 'blur(10px)' }}
                animate={{ opacity: 1, scaleY: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scaleY: 0.15, filter: 'blur(8px)' }}
                transition={reduce ? { duration: 0 } : SPRING_SOFT}
              >
                <div className="ctx-summary-glow" />
                <div className="ctx-summary-sweep" />
                <div className="ctx-block-icon">⟐</div>
                <div className="ctx-block-body">
                  <div className="ctx-block-title">Compacted summary</div>
                  <div className="ctx-block-sub">{b.n} turns → 1 block</div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={b.id}
                layout
                className="ctx-block ctx-turn"
                initial={{ opacity: 0, y: 14, scaleY: 0.6 }}
                animate={{ opacity: 1, y: 0, scaleY: 1 }}
                // On compaction the turns get removed together — collapse
                // upward and blur so they read as merging into the summary.
                exit={{ opacity: 0, height: 0, scaleY: 0.1, y: -22, marginTop: 0, paddingTop: 0, paddingBottom: 0, filter: 'blur(6px)' }}
                transition={reduce ? { duration: 0 } : SPRING}
              >
                <div className="ctx-turn-bar" />
                <div className="ctx-block-body">
                  <div className="ctx-block-title">turn {b.idx + 1}</div>
                </div>
              </motion.div>
            )
          )}
        </AnimatePresence>

        {blocks.length === 0 && <div className="ctx-empty">waiting for context…</div>}
      </div>

      {/* compaction flash overlay */}
      <AnimatePresence>
        {compacting && (
          <motion.div
            className="ctx-flash"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.85, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.5, times: [0, 0.22, 1], ease: 'easeInOut' }}
          >
            <motion.span
              className="ctx-flash-text"
              initial={{ letterSpacing: '0.5em', scale: 0.9 }}
              animate={{ letterSpacing: '0.28em', scale: 1 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            >
              COMPACTING
            </motion.span>
            {compaction && (
              <span className="ctx-flash-sub mono">{compaction.before.toLocaleString()} → {compaction.after.toLocaleString()} tok</span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
