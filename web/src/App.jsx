// ============================================================
// App — Agent X-Ray. Composes the six regions over a React Bits
// fluid WebGL background (Iridescence, indigo->cyan) with an Aura
// edge alpha-mask. Subscribes to the agent event stream via
// useAgentStream (real SSE with mock fallback).
//
// Query params:
//   ?record=1  -> portrait 1080x1920 capture layout (chrome hidden)
//   ?mode=live -> ask backend to run the real agent (default replay)
// ============================================================
import { useMemo } from 'react';
import { motion } from 'framer-motion';
import Iridescence from './reactbits/Iridescence';
import DecryptedText from './reactbits/DecryptedText';
import useAgentStream from './useAgentStream';
import { staggerContainer, SPRING } from './motion';
import Spotlight from './components/Spotlight';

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
      {/* React Bits fluid background (decorative, edge-masked, low opacity) */}
      <div className="bg-layer" aria-hidden="true">
        <Iridescence
          colorA="#7C5CFF"
          colorB="#22D3EE"
          speed={record ? 0.34 : 0.28}
          amplitude={0.06}
          intensity={record ? 1.15 : 1.0}
          mouseReact={!record}
        />
      </div>
      {/* Aura progressive edge mask — keeps the fluid subtle behind panels */}
      <div className="bg-mask" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      {/* ---------- app bar (hidden in record mode) ---------- */}
      {!record && (
        <motion.header
          className="appbar"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING}
        >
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
        </motion.header>
      )}

      {/* ---------- record-mode compact header ---------- */}
      {record && (
        <div className="rec-header">
          <span className="rec-title gradient-text">AGENT X-RAY</span>
          <span className="rec-sub">what's actually happening inside an AI agent</span>
        </div>
      )}

      {/* ---------- main grid (staggered entrance) ---------- */}
      <motion.main
        className="grid"
        variants={staggerContainer}
        initial="hidden"
        animate="show"
      >
        {/* center hero: loop ring */}
        <section className="cell cell-ring">
          <LoopRing phase={s.phase} iter={s.iter} running={running} ended={s.ended} />
        </section>

        {/* context window (hero beat) */}
        <section className="cell cell-context">
          <Spotlight className="panel-motion">
            <ContextWindow context={s.context} compaction={s.compaction} compacting={s.compacting} />
          </Spotlight>
        </section>

        {/* tools */}
        <section className="cell cell-tools">
          <Spotlight className="panel-motion">
            <ToolRack tools={s.tools} toolOrder={s.toolOrder} />
          </Spotlight>
        </section>

        {/* plan */}
        <section className="cell cell-plan">
          <Spotlight className="panel-motion">
            <PlanPanel plan={s.plan} />
          </Spotlight>
        </section>

        {/* reasoning */}
        <section className="cell cell-reason">
          <Spotlight className="panel-motion">
            <ReasoningPanel thought={s.thought} running={running} />
          </Spotlight>
        </section>

        {/* meters */}
        <section className="cell cell-meter">
          <Spotlight className="panel-motion" tilt={false}>
            <MeterBar
              iter={s.iter}
              tokens={s.tokens.total}
              cost={s.tokens.cost_est}
              elapsedStart={s.elapsedStart}
              ended={s.ended}
            />
          </Spotlight>
        </section>
      </motion.main>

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
