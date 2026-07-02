// ============================================================
// motion.js — one cohesive motion vocabulary reused everywhere
// (Aura-premium: a single spring feel, consistent stagger, and a
// prefers-reduced-motion hook so the whole app degrades gracefully).
// ============================================================
import { useEffect, useState } from 'react';

// The house spring — buttery, slightly under-damped for life.
export const SPRING = { type: 'spring', stiffness: 210, damping: 26, mass: 0.9 };

// A snappier spring for small UI pops (tiles, numbers).
export const SPRING_SNAP = { type: 'spring', stiffness: 380, damping: 24 };

// A soft, heavy spring for large morphs (context compaction, panels).
export const SPRING_SOFT = { type: 'spring', stiffness: 150, damping: 24, mass: 1.1 };

// Staggered container/child variants for panel entrance.
export const staggerContainer = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.09, delayChildren: 0.08 },
  },
};

export const panelEntrance = {
  hidden: { opacity: 0, y: 26, scale: 0.985, filter: 'blur(6px)' },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: 'blur(0px)',
    transition: SPRING,
  },
};

// Reduced-motion hook — components can swap springs for instant states.
export function useReducedMotionPref() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduce(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduce;
}
