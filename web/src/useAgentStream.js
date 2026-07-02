// ============================================================
// useAgentStream.js — subscribe to the agent event stream and
// reduce it into a single UI state object driving all six regions.
//
// Tries the real SSE endpoint (/stream?mode=replay) first; if the
// connection errors before any event arrives, it transparently
// falls back to the canned mockStream so the app always renders.
// ============================================================
import { useEffect, useRef, useReducer, useCallback } from 'react';
import { createMockStream } from './mockStream';

const PHASES = ['think', 'act', 'observe'];

const initialState = {
  connected: false,
  source: 'connecting', // 'live-sse' | 'mock' | 'connecting'
  run: null, // run_start payload
  phase: null, // 'think'|'act'|'observe'
  iter: 0,
  thought: '', // accumulated thought_delta text
  plan: [], // [{id,text,status}]
  tools: {}, // id -> {id,name,args,ok,result,ms,state:'calling'|'done'}
  toolOrder: [], // call order of tool ids
  context: { used: 0, max: 2000, turns: 0 },
  compaction: null, // {summarized_turns,before,after, at}
  compacting: false,
  tokens: { prompt: 0, completion: 0, total: 0, cost_est: 0 },
  errors: [], // [{where,message,recovering,at}]
  ended: null, // run_end payload
  elapsedStart: null,
  eventCount: 0,
};

function reducer(state, action) {
  if (action.kind === 'meta') {
    return { ...state, ...action.patch };
  }
  const ev = action.ev;
  const s = { ...state, eventCount: state.eventCount + 1 };

  switch (ev.type) {
    case 'run_start':
      return {
        ...initialState,
        connected: true,
        source: state.source,
        run: ev,
        context: { used: 0, max: ev.max_ctx || 2000, turns: 0 },
        tokens: { ...initialState.tokens },
        elapsedStart: performance.now(),
        eventCount: s.eventCount,
      };

    case 'phase':
      return { ...s, phase: ev.phase, iter: ev.iter };

    case 'thought_delta':
      return { ...s, thought: s.thought + ev.text };

    case 'plan_update':
      return { ...s, plan: ev.items || [] };

    case 'tool_call': {
      const tools = { ...s.tools, [ev.id]: { id: ev.id, name: ev.name, args: ev.args, state: 'calling', ok: null, result: '', ms: 0 } };
      const toolOrder = s.toolOrder.includes(ev.id) ? s.toolOrder : [...s.toolOrder, ev.id];
      return { ...s, tools, toolOrder, activeTool: ev.id };
    }

    case 'tool_result': {
      const prev = s.tools[ev.id] || { id: ev.id, name: '?', args: {} };
      const tools = { ...s.tools, [ev.id]: { ...prev, state: 'done', ok: ev.ok, result: ev.result, ms: ev.ms } };
      return { ...s, tools };
    }

    case 'context_stat':
      return { ...s, context: { used: ev.used, max: ev.max, turns: ev.turns } };

    case 'compaction':
      return { ...s, compaction: { ...ev, at: Date.now() }, compacting: true };

    case 'token_stat':
      return { ...s, tokens: { prompt: ev.prompt, completion: ev.completion, total: ev.total, cost_est: ev.cost_est } };

    case 'error':
      return { ...s, errors: [...s.errors, { ...ev, at: Date.now() }] };

    case 'run_end':
      return { ...s, ended: ev, phase: null };

    default:
      return s;
  }
}

export function useAgentStream(mode = 'replay') {
  const [state, dispatch] = useReducer(reducer, initialState);
  const esRef = useRef(null);
  const gotEventRef = useRef(false);
  const fellBackRef = useRef(false);

  // Clear the transient "compacting" flag shortly after a compaction
  // so the morph animation plays once and then settles.
  useEffect(() => {
    if (state.compacting) {
      const id = setTimeout(() => dispatch({ kind: 'meta', patch: { compacting: false } }), 1600);
      return () => clearTimeout(id);
    }
  }, [state.compacting, state.compaction]);

  const startMock = useCallback(() => {
    if (fellBackRef.current) return;
    fellBackRef.current = true;
    dispatch({ kind: 'meta', patch: { source: 'mock', connected: true } });
    const mock = createMockStream();
    mock.onmessage = (msg) => {
      try { dispatch({ ev: JSON.parse(msg.data) }); } catch { /* ignore */ }
    };
    esRef.current = mock;
  }, []);

  useEffect(() => {
    let es;
    let openTimer;
    try {
      es = new EventSource(`/stream?mode=${encodeURIComponent(mode)}`);
      esRef.current = es;

      es.onopen = () => {
        dispatch({ kind: 'meta', patch: { source: 'live-sse', connected: true } });
      };
      es.onmessage = (msg) => {
        gotEventRef.current = true;
        try { dispatch({ ev: JSON.parse(msg.data) }); } catch { /* ignore malformed */ }
      };
      es.onerror = () => {
        // If we never received a real event, the endpoint isn't there
        // (standalone dev / built preview) → fall back to the mock stream.
        if (!gotEventRef.current) {
          try { es.close(); } catch { /* noop */ }
          startMock();
        }
      };

      // Safety net: if nothing connects/opens within 1.2s, use the mock.
      openTimer = setTimeout(() => {
        if (!gotEventRef.current && !fellBackRef.current) {
          try { es.close(); } catch { /* noop */ }
          startMock();
        }
      }, 1200);
    } catch {
      startMock();
    }

    return () => {
      clearTimeout(openTimer);
      try { esRef.current && esRef.current.close(); } catch { /* noop */ }
    };
  }, [mode, startMock]);

  return state;
}

export { PHASES };
export default useAgentStream;
