// ============================================================
// App — Agent X-Ray. Composes the six regions over a React Bits
// animated WebGL background (Threads). Subscribes to the agent
// event stream via useAgentStream (real SSE with mock fallback).
//
// Query params:
//   ?record=1  -> portrait 1080x1920 capture layout (chrome hidden)
//   ?mode=live -> ask backend to run the real agent (default replay)
// ============================================================
import { useMemo } from 'react';
import { motion } from 'framer-motion';
import Threads from './reactbits/Threads';
import DecryptedText from './reactbits/DecryptedText';
import useAgentStream from './useAgentStream';

import LoopRing from './components/LoopRing';
import ContextWindow from './components/ContextWindow';
import ToolRack from './components/ToolRack';
import PlanPanel from './components/PlanPanel';
import ReasoningPanel from './components/ReasoningPanel';
import MeterBar from './components/MeterBar';

function useQuery() {
  return useMemo(() => new URLSearchParams(window.location.search), []);
}

export default function App() {
  const q = useQuery();
  const record = q.get('record') === '1';
  const mode = q.get('mode') === 'live' ? 'live' : 'replay';

  const s = useAgentStream(mode);
  const running = !!s.run && !s.ended;
  const model = s.run?.model || 'qwen2.5:7b';
  const sourceLabel = s.source === 'mock' ? 'MOCK' : s.source === 'live-sse' ? mode.toUpperCase() : '…';

  return (
    <div className={`app ${record ? 'record' : ''}`}>
      {/* React Bits animated background (decorative, low opacity) */}
      <div className="bg-layer" aria-hidden="true">
        <Threads
          color={[0.49, 0.36, 1.0]}
          amplitude={record ? 1.6 : 1.1}
          distance={0.35}
          enableMouseInteraction={!record}
        />
      </div>
      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      {/* ---------- app bar (hidden in record mode) ---------- */}
      {!record && (
        <header className="appbar">
          <div className="appbar-left">
            <div className="logo-mark" />
            <h1 className="appbar-title">
              <DecryptedText
                text="AGENT X-RAY"
                className="title-char gradient-text"
                encryptedClassName="title-char scrambled"
                animateOn="view"
                speed={45}
                sequential
                revealDirection="start"
              />
            </h1>
          </div>
          <div className="appbar-right">
            <div className="chip">
              <span className={`chip-dot ${running ? 'live' : ''}`} />
              <span className="chip-label">{sourceLabel}</span>
            </div>
            <div className="chip">
              <span className="chip-key">MODEL</span>
              <span className="chip-val mono">{model}</span>
            </div>
          </div>
        </header>
      )}

      {/* ---------- record-mode compact header ---------- */}
      {record && (
        <div className="rec-header">
          <span className="rec-title gradient-text">AGENT X-RAY</span>
          <span className="rec-sub">what's actually happening inside an AI agent</span>
        </div>
      )}

      {/* ---------- main grid ---------- */}
      <main className="grid">
        {/* center hero: loop ring */}
        <section className="cell cell-ring">
          <LoopRing phase={s.phase} iter={s.iter} running={running} ended={s.ended} />
        </section>

        {/* context window (hero beat) */}
        <section className="cell cell-context">
          <ContextWindow context={s.context} compaction={s.compaction} compacting={s.compacting} />
        </section>

        {/* tools */}
        <section className="cell cell-tools">
          <ToolRack tools={s.tools} toolOrder={s.toolOrder} />
        </section>

        {/* plan */}
        <section className="cell cell-plan">
          <PlanPanel plan={s.plan} />
        </section>

        {/* reasoning */}
        <section className="cell cell-reason">
          <ReasoningPanel thought={s.thought} running={running} />
        </section>

        {/* meters */}
        <section className="cell cell-meter">
          <MeterBar
            iter={s.iter}
            tokens={s.tokens.total}
            cost={s.tokens.cost_est}
            elapsedStart={s.elapsedStart}
            ended={s.ended}
          />
        </section>
      </main>

      {/* ---------- final answer overlay ---------- */}
      {s.ended && (
        <motion.div
          className="answer-strip glass"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 200, damping: 26, delay: 0.2 }}
        >
          <span className="answer-tag">{s.ended.ok ? 'ANSWER' : 'ENDED'}</span>
          <span className="answer-text">{s.ended.answer}</span>
        </motion.div>
      )}
    </div>
  );
}
