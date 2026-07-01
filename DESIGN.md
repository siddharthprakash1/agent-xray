# Agent X-Ray — Design Doc

**Date:** 2026-07-02
**One-liner:** A cinematic, real-time visualization of the *internals of a running AI agent harness* — the loop, the context window, tool calls, the plan, tokens — built to film beautifully for Instagram Reels.

**Purpose:** This is **content**, not a product. Its job is to make the invisible machinery of an agent *visible and mesmerizing*, and to position the channel as "a real builder who shows how agents actually work" (not another chatbot demo). Every design choice serves: (1) does it look stunning on a portrait screen recording, and (2) is it technically honest about what a harness really does.

---

## 1. What it is / the clip

You give the agent a small task. It runs a **real** Think → Act → Observe loop on a local model. On screen, the harness's guts animate live:

- a central **loop ring** rotating through Think / Act / Observe as the agent iterates,
- the **context window** as a stack that fills with turns and then visibly **compacts** (old turns collapse into a summary) when it nears its budget,
- **tools** that pulse and stream their args + results when called,
- a **plan/todo** the agent rewrites as it makes progress (items check off),
- the **reasoning** streaming token-by-token into a panel,
- live **meters**: iterations, tokens, est. cost, wall-clock.

*The 15–30s clip:* the loop pulsing, a tool firing, the context bar filling and then collapsing into a summary, the plan checking itself off — captioned *"this is what's actually happening inside an AI agent."*

## 2. Goals & non-goals

**Goals**
- Runs a *genuinely real* agent loop (local Ollama, free, offline) — not faked.
- Renders harness internals in a cinematic dark UI that films cleanly in 9:16 portrait.
- A **replay mode** that re-plays a recorded run deterministically, so takes are repeatable and never break on camera.
- Technically honest: the visuals map 1:1 to real harness concepts.

**Non-goals (YAGNI)**
- Not a general agent framework, not multi-agent (single agent — the harness *is* the subject).
- No real network/web tools (stays offline; tools are local + safe).
- No auth, no accounts, no persistence beyond trace files.
- Not "gamer-HUD" — cinematic and restrained, stunning through craft not glow-spam.

## 3. Key design decisions (defaults I chose — flag any to change)

1. **Single agent, not a swarm.** The whole point is the *harness* of one agent, shown in depth. (You already built swarm/graph demos.)
2. **Real model = local Ollama** via the OpenAI-compatible API (same free pattern as the other projects). Default model a small fast one (e.g. `llama3.2`/`qwen2.5`), auto-detected.
3. **Two run modes:** `live` (real Ollama) and `replay` (a recorded trace re-emitted with filmable timing). **Replay is the default for filming** — deterministic, always looks good.
4. **Deliberately small context budget** (e.g. ~2k tokens) so **compaction happens on camera** — the summarization moment is a hero beat, so we engineer the demo to trigger it.
5. **Local, safe tools** (search a bundled notes corpus, calculator, scratchpad read/write). The task is chosen to *force* several tool calls + context growth.
6. **Pure stdlib + vanilla frontend** — Python `http.server` + SSE; hand-written HTML/Canvas/JS, **no external assets, fonts, or CDNs** (matches repo convention, films offline).
7. **Portrait "record mode"** (`?record=1`) that strips chrome and locks a 1080×1920 layout for clean Reel capture. A normal landscape mode for desktop viewing.
8. **Port 47627**, env-overridable `AGENT_XRAY_PORT` (per the no-conventional-ports rule; distinct from 47621–47626).

## 4. Architecture

Small, single-purpose units with a clean event contract between backend and frontend.

| Unit | Responsibility | Depends on |
|---|---|---|
| `harness.py` | The real agent loop: prompt assembly, LLM call, parse tool calls, run tools, manage context + compaction, enforce max-iterations. **Emits a stream of typed events.** | `llm.py`, `tools.py`, `contextwin.py` |
| `llm.py` | OpenAI-compatible client over stdlib `urllib` (local Ollama). Streaming tokens. Injectable for tests. | — |
| `tools.py` | The local tool registry (search/calc/scratchpad/finish). Pure, safe, offline. | bundled `data/corpus/` |
| `contextwin.py` | Tracks turns + token estimate; decides when to compact; produces the summary. Emits `context_stat` + `compaction`. | `llm.py` (for summarize) |
| `trace.py` | Record an event stream to JSON; replay it with configurable cadence. | — |
| `server.py` | stdlib `http.server`: serves the page + an **SSE `/stream` endpoint** that pushes harness events (from a live run or a replay) to the browser. Env port. | `harness.py`, `trace.py` |
| `index.html` (inline, served by `server.py`) | The cinematic visualizer: subscribes to SSE and animates loop / context / tools / plan / reasoning / meters. Vanilla JS + Canvas + CSS. | the event schema |

**The interface between backend and frontend is the event stream (§5).** Either a live harness run or a replayed trace produces the *same* events, so the frontend never knows or cares which mode it is.

## 5. The event stream (the core contract)

Newline-delimited JSON events over SSE. Types:

- `run_start` `{task, mode, model, max_ctx, ts}`
- `phase` `{phase: "think"|"act"|"observe", iter}`
- `thought_delta` `{text}` — streaming reasoning tokens
- `plan_update` `{items: [{id, text, status: "todo"|"doing"|"done"}]}`
- `tool_call` `{id, name, args}`
- `tool_result` `{id, ok, result, ms}`
- `context_stat` `{used, max, turns}` — after each turn
- `compaction` `{summarized_turns, before, after}` — the hero beat
- `token_stat` `{prompt, completion, total, cost_est}`
- `error` `{where, message, recovering: bool}` — self-correction is *good* content
- `run_end` `{ok, answer, iters, total_tokens, ms}`

## 6. The agent + tools + task

**Tools (local, offline, safe):**
- `search_notes(query)` — full-text search over bundled `data/corpus/*.md`
- `calc(expression)` — safe arithmetic (no `eval`; a tiny parser)
- `write_note(name, text)` / `read_note(name)` / `list_notes()` — scratchpad
- `finish(answer)` — ends the run

**Demo task (forces a rich run):** *"From the company notes, find Q3 revenue and headcount, compute revenue per employee, and write a one-paragraph summary note."* → requires plan + multiple `search_notes` + `calc` + `write_note` + `finish` across ~5–8 iterations, growing the context enough to trigger a **compaction** mid-run. Ships with 2–3 alternate tasks for variety/episodes.

## 7. Real vs Replay mode

- **Live:** `server.py` runs `harness.py` against Ollama; events stream as they happen. Authentic, but timing varies and a model can stumble.
- **Replay:** `trace.py` reads a recorded `*.trace.json` and re-emits the same events on a director-friendly cadence (tunable pacing so beats land well). **Recording:** a live run can be captured to a trace with `--record`. This gives repeatable, perfect takes for the Reel while remaining a real captured run.

## 8. Visualization spec

Cinematic dark theme: near-black background, one restrained accent, soft depth (not glow-spam), crisp typography, motion that's *motivated* (things move because the agent did something). Six regions:

1. **Loop ring (hero, center):** a ring segmented Think/Act/Observe; the active phase illuminates and the ring advances each iteration; iteration counter in the middle.
2. **Context window:** a vertical stack of turn-blocks that grows; a budget line; when exceeded, older blocks **collapse into a single glowing "summary" block** with a smooth morph — the compaction beat.
3. **Tool rack:** the tools as tiles; the called tool lifts/pulses, args fly in, result streams out, then settles.
4. **Plan panel:** a live checklist; items flip todo→doing→done with a satisfying check.
5. **Reasoning panel:** the current thought streaming token-by-token (typewriter), auto-scrolling.
6. **Meter bar:** iterations · tokens · est. cost · elapsed, ticking live.

**Record mode (`?record=1`):** 1080×1920 portrait, chrome hidden, larger type, the loop ring + context + one active panel prioritized for legibility on a phone screen.

## 9. Tech stack

- **Backend:** Python 3 stdlib only — `http.server` (+ SSE via `text/event-stream`), `urllib` for Ollama, `json`, `re`. No pip.
- **LLM:** local Ollama, OpenAI-compatible endpoint (`OPENAI_BASE_URL` default `http://localhost:11434/v1`), model auto-detected; `AGENT_XRAY_MODEL` override. Never required for replay mode.
- **Frontend:** one inline `index.html` — vanilla JS, Canvas (loop ring + context morph), DOM/CSS for panels. No frameworks, no external fonts/assets, no CDN.
- **Port:** `AGENT_XRAY_PORT` (default 47627).

## 10. Data flow

`user picks task + mode` → `server.py` opens `GET /stream?task=…&mode=…` (SSE) → (live) `harness.py` runs the loop, emitting events / (replay) `trace.py` re-emits a saved trace → SSE pushes each event → `index.html` routes each event type to its animation. `POST /run` can also record a live run to a trace file.

## 11. Error handling / resilience

- **Ollama down or slow** → server falls back to **replay** of a bundled trace, so a demo/recording never dies on camera (logged, not silent).
- **Tool error / bad tool-call JSON** → surfaced as an `error{recovering:true}` event and fed back to the agent; the agent recovering is *desirable* footage.
- **Runaway loop** → hard `max_iterations` cap ends the run with a clean `run_end`.
- **SSE drop** → frontend auto-reconnects; replay can resume.

## 12. Testing (stdlib `unittest`, repo convention)

- Event schema: every emitted event validates against its shape.
- `harness.py` loop with a **fake LLM** returning canned tool-calls: asserts the Think→Act→Observe sequence, tool dispatch, and a clean `run_end` — no Ollama needed.
- `tools.py`: search hits, `calc` correctness + rejects unsafe input, scratchpad round-trip.
- `contextwin.py`: compaction triggers at the budget and emits `compaction` with sane before/after.
- `trace.py`: record → replay round-trips to an identical event sequence.
- `server.py`: `/stream` emits a well-formed SSE event sequence for a replay; page serves 200 with the visualizer.

## 13. Success criteria

- Runs offline on local Ollama (free); a real multi-step run renders the full internals.
- Replay mode gives deterministic, repeatable, good-looking takes.
- A portrait screen-capture clearly shows: the loop cycling, a tool firing, **context compaction**, and the plan completing — in ≤30s, legible on a phone, cinematic.
- All tests pass; stdlib-only; no external assets.

## 14. Build sequence (after approval)

1. `llm.py` + `tools.py` + `contextwin.py` (+ tests).
2. `harness.py` real loop emitting events (+ fake-LLM test).
3. `trace.py` record/replay (+ round-trip test); capture one good trace.
4. `server.py` SSE + page serving (+ test).
5. `index.html` cinematic visualizer (loop ring, context morph, tools, plan, reasoning, meters).
6. Record mode + portrait polish; capture a sample Reel; README.

---
*Open decisions worth your call:* the **demo task** (I picked "revenue per employee"), the **accent color / exact look**, and whether you want **voiceover-style captions baked into the UI** for the Reel. Everything else has a sensible default above.
