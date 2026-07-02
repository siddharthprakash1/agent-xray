// ============================================================
// ReasoningPanel — streams `thought_delta` token-by-token (the
// accumulated text lands here as a typewriter feed), auto-scrolls
// to the newest text, with a blinking caret while running.
// ============================================================
import { useEffect, useRef } from 'react';

export default function ReasoningPanel({ thought, running }) {
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [thought]);

  return (
    <div className="glass panel panel-reason">
      <div className="panel-head">
        <div className="panel-label"><span className="dot" />Reasoning</div>
        <div className="reason-live mono">{running ? 'streaming' : 'idle'}</div>
      </div>

      <div className="reason-body" ref={scrollRef}>
        <span className="reason-text">{thought}</span>
        {running && <span className="reason-caret" />}
        {!thought && !running && <span className="reason-empty">reasoning tokens will stream here…</span>}
      </div>
    </div>
  );
}
