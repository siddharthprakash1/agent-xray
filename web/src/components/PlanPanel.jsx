// ============================================================
// PlanPanel — a live checklist from `plan_update`. Items animate
// todo -> doing -> done with a satisfying check.
// ============================================================
import { motion, AnimatePresence } from 'framer-motion';

const STATUS_META = {
  todo: { color: 'var(--muted)', label: 'todo' },
  doing: { color: 'var(--cyan)', label: 'doing' },
  done: { color: 'var(--ok)', label: 'done' },
};

export default function PlanPanel({ plan }) {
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
            return (
              <motion.div
                key={item.id}
                layout
                className={`plan-item ${item.status}`}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ type: 'spring', stiffness: 300, damping: 26, delay: i * 0.02 }}
              >
                <div className="plan-check" style={{ borderColor: meta.color }}>
                  {item.status === 'done' && (
                    <motion.svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.4, ease: 'easeOut' }}
                    >
                      <motion.path
                        d="M4 12.5 L10 18 L20 6"
                        fill="none"
                        stroke="var(--ok)"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.4 }}
                      />
                    </motion.svg>
                  )}
                  {item.status === 'doing' && (
                    <motion.span
                      className="plan-spinner"
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                    />
                  )}
                </div>
                <span className="plan-text" style={{ color: item.status === 'done' ? 'var(--muted)' : 'var(--text)' }}>
                  {item.text}
                </span>
                <span className="plan-status-pill" style={{ color: meta.color, borderColor: meta.color }}>
                  {meta.label}
                </span>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {plan.length === 0 && <div className="plan-empty">no plan yet…</div>}
      </div>
    </div>
  );
}
