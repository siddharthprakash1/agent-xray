// ============================================================
// ClickSpark — React Bits spark burst (Animations/ClickSpark).
// Ported from DavidHDev/react-bits and adapted for motivated motion:
// instead of firing on a raw mouse click, the burst is triggered
// imperatively via a ref (fireAt / fireCenter) so the ToolRack can
// emit a ripple exactly when a `tool_call` lands on a tile.
//
// A canvas overlay draws radial spark lines with an eased fade.
// forwardRef exposes .fireAt(x,y) / .fireCenter(). Respects reduced
// motion by simply not scheduling bursts.
// ============================================================
import { forwardRef, useImperativeHandle, useRef, useEffect, useCallback } from 'react';

const ClickSpark = forwardRef(function ClickSpark(
  {
    sparkColor = '#22D3EE',
    sparkSize = 11,
    sparkRadius = 20,
    sparkCount = 9,
    duration = 520,
    easing = 'ease-out',
    extraScale = 1.0,
  },
  ref
) {
  const canvasRef = useRef(null);
  const sparksRef = useRef([]);

  const reduce =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Keep the canvas backing store matched to its parent box.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    let resizeTimeout;
    const resizeCanvas = () => {
      const { width, height } = parent.getBoundingClientRect();
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };
    const handleResize = () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(resizeCanvas, 100);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(parent);
    resizeCanvas();
    return () => { ro.disconnect(); clearTimeout(resizeTimeout); };
  }, []);

  const easeFunc = useCallback(
    (t) => {
      switch (easing) {
        case 'linear': return t;
        case 'ease-in': return t * t;
        case 'ease-in-out': return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
        default: return t * (2 - t);
      }
    },
    [easing]
  );

  // Draw loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationId;

    const draw = (timestamp) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      sparksRef.current = sparksRef.current.filter((spark) => {
        const elapsed = timestamp - spark.startTime;
        if (elapsed >= duration) return false;
        const progress = elapsed / duration;
        const eased = easeFunc(progress);
        const distance = eased * sparkRadius * extraScale;
        const lineLength = sparkSize * (1 - eased);
        const x1 = spark.x + distance * Math.cos(spark.angle);
        const y1 = spark.y + distance * Math.sin(spark.angle);
        const x2 = spark.x + (distance + lineLength) * Math.cos(spark.angle);
        const y2 = spark.y + (distance + lineLength) * Math.sin(spark.angle);
        ctx.strokeStyle = spark.color || sparkColor;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 1 - eased;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;
      animationId = requestAnimationFrame(draw);
    };
    animationId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animationId);
  }, [sparkColor, sparkSize, sparkRadius, sparkCount, duration, easeFunc, extraScale]);

  const emit = useCallback(
    (x, y, color) => {
      if (reduce) return;
      const now = performance.now();
      const bursts = Array.from({ length: sparkCount }, (_, i) => ({
        x, y, color,
        angle: (2 * Math.PI * i) / sparkCount,
        startTime: now,
      }));
      sparksRef.current.push(...bursts);
    },
    [sparkCount, reduce]
  );

  useImperativeHandle(ref, () => ({
    // Fire at a point in *viewport* coordinates (client x/y).
    fireAt(clientX, clientY, color) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      emit(clientX - rect.left, clientY - rect.top, color);
    },
    // Fire at the center of a DOM element.
    fireAtEl(el, color) {
      const canvas = canvasRef.current;
      if (!canvas || !el) return;
      const cRect = canvas.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      emit(eRect.left + eRect.width / 2 - cRect.left, eRect.top + eRect.height / 2 - cRect.top, color);
    },
    fireCenter(color) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      emit(canvas.width / 2, canvas.height / 2, color);
    },
  }));

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        display: 'block',
        pointerEvents: 'none',
        zIndex: 5,
      }}
    />
  );
});

export default ClickSpark;
