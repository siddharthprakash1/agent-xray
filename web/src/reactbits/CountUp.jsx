// ============================================================
// CountUp — React Bits animated number (TextAnimations/CountUp).
// Ported from DavidHDev/react-bits. Springs a number from a
// start value to `to`. Used for the live meter bar (iterations,
// tokens, est. cost, elapsed).
// ============================================================
import { useEffect, useRef } from 'react';
import { useInView, useMotionValue, useSpring } from 'framer-motion';

export default function CountUp({
  to,
  from = 0,
  direction = 'up',
  delay = 0,
  duration = 1.4,
  className = '',
  startWhen = true,
  separator = '',
  decimals = 0,
  prefix = '',
  suffix = '',
  onStart,
  onEnd,
}) {
  const ref = useRef(null);
  const motionValue = useMotionValue(direction === 'down' ? to : from);

  const damping = 20 + 40 * (1 / duration);
  const stiffness = 100 * (1 / duration);
  const springValue = useSpring(motionValue, { damping, stiffness });

  const isInView = useInView(ref, { once: true, margin: '0px' });

  const format = (value) => {
    const fixed = Number(value).toFixed(decimals);
    const [intPart, decPart] = fixed.split('.');
    const withSep = separator
      ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, separator)
      : intPart;
    return decPart !== undefined ? `${withSep}.${decPart}` : withSep;
  };

  // Initial render
  useEffect(() => {
    if (ref.current) {
      ref.current.textContent = `${prefix}${format(direction === 'down' ? to : from)}${suffix}`;
    }
  }, []); // eslint-disable-line

  // Kick off the animation when in view / enabled
  useEffect(() => {
    if (isInView && startWhen) {
      if (typeof onStart === 'function') onStart();
      const timeoutId = setTimeout(() => {
        motionValue.set(direction === 'down' ? from : to);
      }, delay * 1000);
      const durationTimeoutId = setTimeout(() => {
        if (typeof onEnd === 'function') onEnd();
      }, delay * 1000 + duration * 1000);
      return () => {
        clearTimeout(timeoutId);
        clearTimeout(durationTimeoutId);
      };
    }
  }, [isInView, startWhen, motionValue, direction, from, to, delay, onStart, onEnd, duration]);

  // Re-target when `to` changes (live meters update repeatedly)
  useEffect(() => {
    if (isInView && startWhen) {
      motionValue.set(direction === 'down' ? from : to);
    }
  }, [to]); // eslint-disable-line

  useEffect(() => {
    const unsubscribe = springValue.on('change', (latest) => {
      if (ref.current) {
        ref.current.textContent = `${prefix}${format(latest)}${suffix}`;
      }
    });
    return () => unsubscribe();
  }, [springValue, separator, decimals, prefix, suffix]);

  return <span className={className} ref={ref} />;
}
