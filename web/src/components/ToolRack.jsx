// ============================================================
// ToolRack — the agent's tools as tiles. On `tool_call` the tile
// springs/lifts with a soft glow AND a React Bits Click-Spark
// ripple fires at the tile center; the result streams in and then
// settles (green ok / red error, error tiles pulse red). Idle tiles
// breathe subtly on a staggered offset.
// ============================================================
import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import ClickSpark from '../reactbits/ClickSpark';
import { SPRING_SNAP, useReducedMotionPref } from '../motion';

// The known tool registry (from BUILD_CONTRACT). We render all of
// them so the rack reads as the agent's full capability surface,
// and highlight whichever is active.
const TOOLS = [
  { name: 'search_notes', glyph: '🔍', hint: 'corpus search' },
  { name: 'calc', glyph: '∑', hint: 'safe arithmetic' },
  { name: 'write_note', glyph: '✎', hint: 'scratchpad write' },
  { name: 'read_note', glyph: '▤', hint: 'scratchpad read' },
  { name: 'list_notes', glyph: '☰', hint: 'list notes' },
  { name: 'finish', glyph: '⏁', hint: 'end run' },
];

function fmtArgs(args) {
  if (!args) return '';
  const parts = Object.entries(args).map(([k, v]) => {
    let val = typeof v === 'string' ? v : JSON.stringify(v);
    if (val.length > 60) val = val.slice(0, 57) + '…';
    return `${k}: ${val}`;
  });
  return parts.join('  ·  ');
}

export default function ToolRack({ tools, toolOrder }) {
  const reduce = useReducedMotionPref();
  const sparkRef = useRef(null);
  const tileRefs = useRef({});
  const lastCallRef = useRef(null);

  // Find the latest invocation per tool name and the single most recent call.
  const latestByName = {};
  toolOrder.forEach((id) => {
    const t = tools[id];
    if (t) latestByName[t.name] = t;
  });
  const activeId = toolOrder[toolOrder.length - 1];
  const activeName = activeId && tools[activeId] ? tools[activeId].name : null;
  const activeTool = activeId ? tools[activeId] : null;

  // Fire the click-spark ripple on the tile whenever a NEW tool call lands.
  useEffect(() => {
    if (!activeId || activeId === lastCallRef.current) return;
    lastCallRef.current = activeId;
    const t = tools[activeId];
    if (!t) return;
    const el = tileRefs.current[t.name];
    // small delay so the tile's lift begins first, then the spark blooms
    const id = setTimeout(() => {
      sparkRef.current?.fireAtEl?.(el, t.name === 'finish' ? '#34D399' : '#22D3EE');
    }, 70);
    return () => clearTimeout(id);
  }, [activeId, tools]);

  return (
    <div className="glass panel panel-tools">
      <ClickSpark ref={sparkRef} sparkColor="#22D3EE" sparkCount={10} sparkRadius={26} sparkSize={13} duration={560} />

      <div className="panel-head">
        <div className="panel-label"><span className="dot" />Tool Rack</div>
        <div className="tools-count mono">{toolOrder.length} calls</div>
      </div>

      <div className="tool-grid">
        {TOOLS.map((tool, idx) => {
          const inst = latestByName[tool.name];
          const isActive = tool.name === activeName && activeTool && activeTool.state === 'calling';
          const ok = inst && inst.state === 'done' ? inst.ok : null;
          const err = ok === false;
          return (
            <motion.div
              key={tool.name}
              ref={(el) => { tileRefs.current[tool.name] = el; }}
              className={`tool-tile ${isActive ? 'active' : ''} ${ok === true ? 'ok' : ''} ${err ? 'err' : ''}`}
              animate={
                reduce
                  ? { y: 0, scale: 1 }
                  : isActive
                    ? { y: -6, scale: 1.06 }
                    : err
                      ? { y: 0, scale: 1, x: [0, -2, 2, -1.5, 0] }
                      : { y: [0, -1.5, 0], scale: 1 }
              }
              transition={
                isActive
                  ? SPRING_SNAP
                  : err
                    ? { duration: 0.35 }
                    : { repeat: Infinity, duration: 4.5, delay: idx * 0.25, ease: 'easeInOut' }
              }
            >
              {/* soft glow behind an active tile */}
              {isActive && !reduce && (
                <motion.div
                  className="tool-glow"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0.5, 0.9, 0.6] }}
                  transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
                />
              )}
              {/* error pulse ring */}
              {err && !reduce && (
                <motion.div
                  className="tool-errpulse"
                  initial={{ opacity: 0.7, scale: 0.9 }}
                  animate={{ opacity: 0, scale: 1.4 }}
                  transition={{ repeat: 2, duration: 0.9, ease: 'easeOut' }}
                />
              )}
              {isActive && !reduce && (
                <motion.div
                  className="tool-pulse"
                  initial={{ opacity: 0.6, scale: 0.9 }}
                  animate={{ opacity: 0, scale: 1.5 }}
                  transition={{ repeat: Infinity, duration: 1.2, ease: 'easeOut' }}
                />
              )}
              <div className="tool-glyph">{tool.glyph}</div>
              <div className="tool-name mono">{tool.name}</div>
              <div className="tool-hint">{tool.hint}</div>
              {inst && inst.state === 'done' && (
                <motion.div
                  className={`tool-badge ${inst.ok ? 'ok' : 'err'}`}
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={SPRING_SNAP}
                >
                  {inst.ok ? '✓' : '✕'} {inst.ms}ms
                </motion.div>
              )}
            </motion.div>
          );
        })}
      </div>

      {/* active call readout: args in, result streams out */}
      <div className="tool-readout">
        <AnimatePresence mode="wait">
          {activeTool ? (
            <motion.div
              key={activeTool.id + (activeTool.state === 'done' ? '-done' : '-call')}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="tool-readout-inner"
            >
              <div className="tool-readout-line">
                <span className="tool-readout-tag call">CALL</span>
                <span className="tool-readout-name mono">{activeTool.name}</span>
                <span className="tool-readout-args mono">{fmtArgs(activeTool.args)}</span>
              </div>
              {activeTool.state === 'done' && (
                <motion.div
                  className="tool-readout-line"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.1 }}
                >
                  <span className={`tool-readout-tag ${activeTool.ok ? 'ok' : 'err'}`}>
                    {activeTool.ok ? 'RESULT' : 'ERROR'}
                  </span>
                  <span className={`tool-readout-result mono ${activeTool.ok ? '' : 'err'}`}>
                    {activeTool.result}
                  </span>
                </motion.div>
              )}
            </motion.div>
          ) : (
            <div className="tool-readout-idle">no active tool call</div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
