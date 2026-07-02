// ============================================================
// ReasoningPanel — streams `thought_delta` token-by-token. Prior
// text settles as muted body; the freshest fragment (the current
// sentence being written) gets a React Bits Shiny-Text gradient
// sweep so the newest tokens read as "live". Soft auto-scroll,
// blinking caret while running. Reduced-motion safe (shine off).
// ============================================================
import { useEffect, useRef } from 'react';
import ShinyText from '../reactbits/ShinyText';
import { useReducedMotionPref } from '../motion';

// Split accumulated text into "settled" (everything up to the last
// sentence boundary) and "live" (the sentence currently streaming).
function splitLive(text) {
  if (!text) return { settled: '', live: '' };
  // find last sentence terminator that isn't the very end
  const m = text.match(/^([\s\S]*?[.!?]\s)([\s\S]*)$/);
  if (m && m[2].trim().length > 0) {
    return { settled: m[1], live: m[2] };
  }
  // no completed sentence yet — the whole thing is live
  return { settled: '', live: text };
}

export default function ReasoningPanel({ thought, running }) {
  const reduce = useReducedMotionPref();
  const scrollRef = useRef(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // soft auto-scroll to newest text
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
  }, [thought, reduce]);

  const { settled, live } = splitLive(thought);

  return (
    <div className="glass panel panel-reason">
      <div className="panel-head">
        <div className="panel-label"><span className="dot" />Reasoning</div>
        <div className="reason-live mono">{running ? 'streaming' : 'idle'}</div>
      </div>

      <div className="reason-body" ref={scrollRef}>
        {settled && <span className="reason-text reason-settled">{settled}</span>}
        {live && (
          running && !reduce
            ? <ShinyText text={live} speed={3.2} className="reason-text reason-live-text" />
            : <span className="reason-text reason-live-text">{live}</span>
        )}
        {running && <span className="reason-caret" />}
        {!thought && !running && <span className="reason-empty">reasoning tokens will stream here…</span>}
      </div>
    </div>
  );
}
