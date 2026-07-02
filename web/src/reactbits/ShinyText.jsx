// ============================================================
// ShinyText — React Bits animated shiny/gradient text
// (TextAnimations/ShinyText). Ported from DavidHDev/react-bits.
// A moving highlight sweeps across the text via an animated
// background-position gradient mask. Used on the latest reasoning
// line so the freshest tokens read as "live". Reduced-motion safe
// (the sweep animation is disabled via CSS media query).
// ============================================================
export default function ShinyText({ text, disabled = false, speed = 4, className = '' }) {
  const animationDuration = `${speed}s`;
  return (
    <span
      className={`shiny-text ${disabled ? 'disabled' : ''} ${className}`}
      style={{ animationDuration }}
    >
      {text}
    </span>
  );
}
