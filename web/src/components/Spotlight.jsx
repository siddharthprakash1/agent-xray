// ============================================================
// Spotlight — Aura-style panel wrapper. Provides:
//   • staggered spring entrance (via the shared panelEntrance variant)
//   • a cursor-following radial "spotlight" glow (CSS vars --mx/--my)
//   • a subtle 3D tilt toward the cursor on hover
// Everything degrades to a static panel under prefers-reduced-motion.
//
// It is a passthrough wrapper: children (a .glass .panel) fill it.
// ============================================================
import { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { panelEntrance, useReducedMotionPref } from '../motion';

export default function Spotlight({ children, className = '', tilt = true }) {
  const reduce = useReducedMotionPref();
  const ref = useRef(null);

  // Pointer position within the element, normalized -0.5..0.5.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 220, damping: 20 });
  const sy = useSpring(py, { stiffness: 220, damping: 20 });

  const rotateX = useTransform(sy, [-0.5, 0.5], tilt ? [4.5, -4.5] : [0, 0]);
  const rotateY = useTransform(sx, [-0.5, 0.5], tilt ? [-6, 6] : [0, 0]);

  function onMove(e) {
    if (reduce) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    px.set(nx - 0.5);
    py.set(ny - 0.5);
    el.style.setProperty('--mx', `${nx * 100}%`);
    el.style.setProperty('--my', `${ny * 100}%`);
    el.style.setProperty('--spot', '1');
  }
  function onLeave() {
    if (reduce) return;
    px.set(0);
    py.set(0);
    const el = ref.current;
    if (el) el.style.setProperty('--spot', '0');
  }

  return (
    <motion.div
      ref={ref}
      className={`spotlight-wrap ${className}`}
      variants={panelEntrance}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={reduce ? undefined : { rotateX, rotateY, transformPerspective: 900 }}
    >
      {children}
    </motion.div>
  );
}
