// ============================================================
// PlanPanel — a live checklist from `plan_update`. Items animate
// todo -> doing -> done with a satisfying spring: the check ring
// pops, a draw-on SVG checkmark strokes in, and rows stagger.
// ============================================================
import { motion, AnimatePresence } from 'framer-motion';
import { SPRING, SPRING_SNAP, useReducedMotionPref } from '../motion';

const STATUS_META = {
  todo: { color: 'var(--muted)', label: 'todo' },
  doing: { color: 'var(--cyan)', label: 'doing' },
  done: { color: 'var(--ok)', label: 'done' },
};

export default function PlanPanel({ plan }) {
  const reduce = useReducedMotionPref();
  const done = plan.filter((i) => i.status === 'done').length;
  const total = plan.length;

  return (
    <div className="glass panel panel-plan">
      <div className="panel-head">
        <div className="panel-label"><span className="dot" />Plan</div>
        <div className="plan-progress mono">{done}/{total}</div>
      </div>

      <div className="plan-list">
        <AnimatePresence initial={false}>
          {plan.map((item, i) => {
            const meta = STATUS_META[item.status] || STATUS_META.todo;
            const isDone = item.status === 'done';
            return (
              <motion.div
                key={item.id}
                layout
                className={`plan-item ${item.status}`}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={reduce ? { duration: 0 } : { ...SPRING, delay: i * 0.03 }}
              >
                <motion.div
                  className="plan-check"
                  style={{ borderColor: meta.color }}
                  animate={
                    reduce
                      ? { scale: 1 }
                      : isDone
                        ? { scale: [1, 1.28, 1], borderColor: 'var(--ok)' }
                        : { scale: 1 }
                  }
                  transition={isDone ? SPRING_SNAP : { duration: 0.2 }}
                >
                  {isDone && (
                    <motion.svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                    >
                      <motion.path
                        d="M4 12.5 L10 18 L20 6"
                        fill="none"
                        stroke="var(--ok)"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: reduce ? 1 : 0 }}
                        animate={{ pathLength: 1 }}
                        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 180, damping: 20, delay: 0.05 }}
                      />
                    </motion.svg>
                  )}
                  {item.status === 'doing' && !reduce && (
                    <motion.span
                      className="plan-spinner"
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                    />
                  )}
                </motion.div>
                <span className="plan-text" style={{ color: isDone ? 'var(--muted)' : 'var(--text)' }}>
                  {item.text}
                </span>
                <motion.span
                  className="plan-status-pill"
                  style={{ color: meta.color, borderColor: meta.color }}
                  initial={false}
                  animate={reduce ? {} : { scale: [1, 1.08, 1] }}
                  transition={{ duration: 0.3 }}
                  key={item.status}
                >
                  {meta.label}
                </motion.span>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {plan.length === 0 && <div className="plan-empty">no plan yet…</div>}
      </div>
    </div>
  );
}
