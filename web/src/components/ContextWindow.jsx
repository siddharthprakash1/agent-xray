// ============================================================
// ContextWindow — a vertical stack of turn-blocks that grows as
// `context_stat.turns` increases, with a budget line at `max`.
// On `compaction`, the older blocks smoothly collapse/morph into
// ONE glowing "summary" block. This is the hero beat.
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import CountUp from '../reactbits/CountUp';

// Each visible turn-block. We keep an id list so framer-motion can
// animate additions and the collapse-into-summary morph via layout.
export default function ContextWindow({ context, compaction, compacting }) {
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

      {/* budget bar */}
      <div className="ctx-bar">
        <motion.div
          className={`ctx-fill ${near ? 'near' : ''}`}
          animate={{ width: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 22 }}
        />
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
                initial={{ opacity: 0, scaleY: 0.2, filter: 'blur(8px)' }}
                animate={{ opacity: 1, scaleY: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scaleY: 0.2 }}
                transition={{ type: 'spring', stiffness: 200, damping: 26 }}
              >
                <div className="ctx-summary-glow" />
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
                exit={{ opacity: 0, scaleY: 0.2, filter: 'blur(6px)' }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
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
            animate={{ opacity: [0, 0.7, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.4, times: [0, 0.25, 1] }}
          >
            <span className="ctx-flash-text">COMPACTING</span>
            {compaction && (
              <span className="ctx-flash-sub mono">{compaction.before.toLocaleString()} → {compaction.after.toLocaleString()} tok</span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
