// ============================================================
// mockStream.js — a canned, schema-accurate event sequence.
// Used as a fallback when the real /stream SSE endpoint is
// unavailable, so the app renders standalone for verification
// and for offline filming.
//
// Every event obeys the BUILD_CONTRACT event schema exactly.
// Timings (`_at`, ms from stream start) are tuned for filmable
// cadence: the loop pulses, a tool fires, the context fills and
// then COMPACTS (the hero beat), and the plan checks itself off.
// ============================================================

// Helper to break a reasoning string into token-ish deltas.
function toks(str) {
  return str.match(/\S+\s*/g) || [str];
}

// Build the event list. Each entry is { _at: ms, ev: {...schema event...} }.
function buildEvents() {
  const out = [];
  let t = 0;
  const push = (dt, ev) => { t += dt; out.push({ _at: t, ev }); };

  // --- run_start ---
  push(200, {
    type: 'run_start',
    task: 'From the company notes, find Q3 revenue and headcount, compute revenue per employee, and write a one-paragraph summary note.',
    mode: 'replay',
    model: 'qwen2.5:7b',
    max_ctx: 2000,
    ts: Date.now() / 1000,
  });

  // --- initial plan ---
  push(500, {
    type: 'plan_update',
    items: [
      { id: 'p1', text: 'Find Q3 revenue in the notes', status: 'todo' },
      { id: 'p2', text: 'Find total headcount', status: 'todo' },
      { id: 'p3', text: 'Compute revenue per employee', status: 'todo' },
      { id: 'p4', text: 'Write a one-paragraph summary note', status: 'todo' },
    ],
  });

  // ================= ITERATION 1 : find revenue =================
  push(400, { type: 'phase', phase: 'think', iter: 1 });
  toks("I need the Q3 revenue figure. Let me search the company notes for the financials. ")
    .forEach((tk) => push(45, { type: 'thought_delta', text: tk }));
  push(300, {
    type: 'plan_update',
    items: [
      { id: 'p1', text: 'Find Q3 revenue in the notes', status: 'doing' },
      { id: 'p2', text: 'Find total headcount', status: 'todo' },
      { id: 'p3', text: 'Compute revenue per employee', status: 'todo' },
      { id: 'p4', text: 'Write a one-paragraph summary note', status: 'todo' },
    ],
  });
  push(400, { type: 'phase', phase: 'act', iter: 1 });
  push(200, { type: 'tool_call', id: 't1', name: 'search_notes', args: { query: 'Q3 revenue' } });
  push(650, { type: 'tool_result', id: 't1', ok: true, result: 'q3_financials.md — "Total Q3 revenue came in at $4,200,000, up 18% quarter-over-quarter." (Q3 revenue: $4.2M)', ms: 41 });
  push(300, { type: 'phase', phase: 'observe', iter: 1 });
  push(200, { type: 'context_stat', used: 420, max: 2000, turns: 2 });
  push(150, { type: 'token_stat', prompt: 380, completion: 40, total: 420, cost_est: 0.0 });
  push(300, {
    type: 'plan_update',
    items: [
      { id: 'p1', text: 'Find Q3 revenue in the notes', status: 'done' },
      { id: 'p2', text: 'Find total headcount', status: 'todo' },
      { id: 'p3', text: 'Compute revenue per employee', status: 'todo' },
      { id: 'p4', text: 'Write a one-paragraph summary note', status: 'todo' },
    ],
  });

  // ================= ITERATION 2 : find headcount =================
  push(500, { type: 'phase', phase: 'think', iter: 2 });
  toks("Good — revenue is $4.2M. Now I need the total headcount to compute revenue per employee. ")
    .forEach((tk) => push(42, { type: 'thought_delta', text: tk }));
  push(300, {
    type: 'plan_update',
    items: [
      { id: 'p1', text: 'Find Q3 revenue in the notes', status: 'done' },
      { id: 'p2', text: 'Find total headcount', status: 'doing' },
      { id: 'p3', text: 'Compute revenue per employee', status: 'todo' },
      { id: 'p4', text: 'Write a one-paragraph summary note', status: 'todo' },
    ],
  });
  push(400, { type: 'phase', phase: 'act', iter: 2 });
  push(200, { type: 'tool_call', id: 't2', name: 'search_notes', args: { query: 'total headcount employees' } });
  push(600, { type: 'tool_result', id: 't2', ok: true, result: 'people_headcount.md — "As of the end of Q3, total headcount is 120 employees (full-time equivalents)."', ms: 38 });
  push(300, { type: 'phase', phase: 'observe', iter: 2 });
  push(200, { type: 'context_stat', used: 880, max: 2000, turns: 4 });
  push(150, { type: 'token_stat', prompt: 800, completion: 80, total: 880, cost_est: 0.0 });
  push(300, {
    type: 'plan_update',
    items: [
      { id: 'p1', text: 'Find Q3 revenue in the notes', status: 'done' },
      { id: 'p2', text: 'Find total headcount', status: 'done' },
      { id: 'p3', text: 'Compute revenue per employee', status: 'todo' },
      { id: 'p4', text: 'Write a one-paragraph summary note', status: 'todo' },
    ],
  });

  // ================= ITERATION 3 : a stumble + self-correction (good footage) =================
  push(500, { type: 'phase', phase: 'think', iter: 3 });
  toks("Now compute revenue per employee: 4200000 divided by 120. ")
    .forEach((tk) => push(42, { type: 'thought_delta', text: tk }));
  push(400, { type: 'phase', phase: 'act', iter: 3 });
  push(200, { type: 'tool_call', id: 't3', name: 'calc', args: { expression: '4,200,000 / 120' } });
  push(500, { type: 'tool_result', id: 't3', ok: false, result: "invalid characters in expression: ','", ms: 12 });
  push(250, { type: 'error', where: 'calc', message: 'Malformed expression (commas). Retrying with clean numerics.', recovering: true });
  push(300, { type: 'phase', phase: 'observe', iter: 3 });
  push(200, { type: 'context_stat', used: 1240, max: 2000, turns: 6 });
  push(150, { type: 'token_stat', prompt: 1120, completion: 120, total: 1240, cost_est: 0.0 });

  // ================= ITERATION 4 : successful calc + plan doing =================
  push(450, { type: 'phase', phase: 'think', iter: 4 });
  toks("Let me strip the commas and try again. ")
    .forEach((tk) => push(42, { type: 'thought_delta', text: tk }));
  push(300, {
    type: 'plan_update',
    items: [
      { id: 'p1', text: 'Find Q3 revenue in the notes', status: 'done' },
      { id: 'p2', text: 'Find total headcount', status: 'done' },
      { id: 'p3', text: 'Compute revenue per employee', status: 'doing' },
      { id: 'p4', text: 'Write a one-paragraph summary note', status: 'todo' },
    ],
  });
  push(400, { type: 'phase', phase: 'act', iter: 4 });
  push(200, { type: 'tool_call', id: 't4', name: 'calc', args: { expression: '4200000 / 120' } });
  push(550, { type: 'tool_result', id: 't4', ok: true, result: '35000', ms: 9 });
  push(300, { type: 'phase', phase: 'observe', iter: 4 });
  push(200, { type: 'context_stat', used: 1720, max: 2000, turns: 8 });
  push(150, { type: 'token_stat', prompt: 1560, completion: 160, total: 1720, cost_est: 0.0 });
  push(300, {
    type: 'plan_update',
    items: [
      { id: 'p1', text: 'Find Q3 revenue in the notes', status: 'done' },
      { id: 'p2', text: 'Find total headcount', status: 'done' },
      { id: 'p3', text: 'Compute revenue per employee', status: 'done' },
      { id: 'p4', text: 'Write a one-paragraph summary note', status: 'todo' },
    ],
  });

  // ================= THE HERO BEAT : COMPACTION =================
  push(600, { type: 'phase', phase: 'think', iter: 5 });
  toks("Context is nearing budget. Compacting earlier turns into a summary before I continue. ")
    .forEach((tk) => push(40, { type: 'thought_delta', text: tk }));
  push(400, { type: 'compaction', summarized_turns: 6, before: 1720, after: 640 });
  push(250, { type: 'context_stat', used: 640, max: 2000, turns: 3 });
  push(150, { type: 'token_stat', prompt: 580, completion: 60, total: 1780, cost_est: 0.0 });

  // ================= ITERATION 5 : write the note =================
  push(500, {
    type: 'plan_update',
    items: [
      { id: 'p1', text: 'Find Q3 revenue in the notes', status: 'done' },
      { id: 'p2', text: 'Find total headcount', status: 'done' },
      { id: 'p3', text: 'Compute revenue per employee', status: 'done' },
      { id: 'p4', text: 'Write a one-paragraph summary note', status: 'doing' },
    ],
  });
  push(400, { type: 'phase', phase: 'act', iter: 5 });
  push(200, {
    type: 'tool_call', id: 't5', name: 'write_note',
    args: { name: 'q3_summary', text: 'Q3 FY2026: revenue $4.2M across 120 FTEs — $35,000 revenue per employee.' },
  });
  push(650, { type: 'tool_result', id: 't5', ok: true, result: 'wrote note "q3_summary" (72 chars)', ms: 6 });
  push(300, { type: 'phase', phase: 'observe', iter: 5 });
  push(200, { type: 'context_stat', used: 980, max: 2000, turns: 5 });
  push(150, { type: 'token_stat', prompt: 900, completion: 80, total: 1980, cost_est: 0.0 });
  push(300, {
    type: 'plan_update',
    items: [
      { id: 'p1', text: 'Find Q3 revenue in the notes', status: 'done' },
      { id: 'p2', text: 'Find total headcount', status: 'done' },
      { id: 'p3', text: 'Compute revenue per employee', status: 'done' },
      { id: 'p4', text: 'Write a one-paragraph summary note', status: 'done' },
    ],
  });

  // ================= ITERATION 6 : finish =================
  push(500, { type: 'phase', phase: 'think', iter: 6 });
  toks("All steps complete. Returning the final answer. ")
    .forEach((tk) => push(40, { type: 'thought_delta', text: tk }));
  push(400, { type: 'phase', phase: 'act', iter: 6 });
  push(200, {
    type: 'tool_call', id: 't6', name: 'finish',
    args: { answer: 'Q3 revenue was $4.2M with 120 employees → $35,000 revenue per employee. Summary saved to note "q3_summary".' },
  });
  push(500, { type: 'tool_result', id: 't6', ok: true, result: 'run finished', ms: 2 });
  push(400, {
    type: 'run_end', ok: true,
    answer: 'Q3 FY2026 revenue was $4,200,000 across 120 full-time employees, giving $35,000 in revenue per employee. A one-paragraph summary was written to the note "q3_summary".',
    iters: 6, total_tokens: 1980, ms: t + 400,
  });

  return out;
}

// A tiny EventSource-shaped shim so App.jsx can treat the mock
// exactly like a real SSE connection (same .onmessage/.onerror/.close API).
export function createMockStream() {
  const events = buildEvents();
  const listeners = { message: [], error: [], open: [] };
  let timers = [];
  let closed = false;

  const shim = {
    onmessage: null,
    onerror: null,
    onopen: null,
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    close() {
      closed = true;
      timers.forEach((id) => clearTimeout(id));
      timers = [];
    },
  };

  // Fire 'open' on next tick.
  timers.push(setTimeout(() => {
    if (closed) return;
    shim.onopen && shim.onopen({});
    listeners.open.forEach((fn) => fn({}));
  }, 30));

  // Schedule every event at its timestamp.
  events.forEach(({ _at, ev }) => {
    timers.push(setTimeout(() => {
      if (closed) return;
      const msg = { data: JSON.stringify(ev) };
      shim.onmessage && shim.onmessage(msg);
      listeners.message.forEach((fn) => fn(msg));
    }, _at));
  });

  return shim;
}

export default createMockStream;
