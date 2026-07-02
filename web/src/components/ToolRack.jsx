// ============================================================
// ToolRack — the agent's tools as tiles. On `tool_call` the tool
// lifts/pulses and its args appear; on `tool_result` the result
// streams in and then settles (green ok / red error).
// ============================================================
import { motion, AnimatePresence } from 'framer-motion';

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
  // Find the latest invocation per tool name and the single most recent call.
  const latestByName = {};
  toolOrder.forEach((id) => {
    const t = tools[id];
    if (t) latestByName[t.name] = t;
  });
  const activeId = toolOrder[toolOrder.length - 1];
  const activeName = activeId && tools[activeId] ? tools[activeId].name : null;
  const activeTool = activeId ? tools[activeId] : null;

  return (
    <div className="glass panel panel-tools">
      <div className="panel-head">
        <div className="panel-label"><span className="dot" />Tool Rack</div>
        <div className="tools-count mono">{toolOrder.length} calls</div>
      </div>

      <div className="tool-grid">
        {TOOLS.map((tool) => {
          const inst = latestByName[tool.name];
          const isActive = tool.name === activeName && activeTool && activeTool.state === 'calling';
          const ok = inst && inst.state === 'done' ? inst.ok : null;
          return (
            <motion.div
              key={tool.name}
              className={`tool-tile ${isActive ? 'active' : ''} ${ok === true ? 'ok' : ''} ${ok === false ? 'err' : ''}`}
              animate={{
                y: isActive ? -4 : 0,
                scale: isActive ? 1.04 : 1,
              }}
              transition={{ type: 'spring', stiffness: 380, damping: 22 }}
            >
              {isActive && (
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
                <div className={`tool-badge ${inst.ok ? 'ok' : 'err'}`}>
                  {inst.ok ? '✓' : '✕'} {inst.ms}ms
                </div>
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
