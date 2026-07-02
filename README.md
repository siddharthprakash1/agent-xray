# Agent X-Ray 🩻

**A cinematic, real-time visualization of the *internals of an AI agent harness* — built to film for Reels.**

Everyone films chatbot demos. Agent X-Ray shows the machinery almost nobody sees: the **Think → Act → Observe loop**, the **context window filling up and compacting into a summary**, **tools firing**, a **plan rewriting itself**, and live token/cost meters — as a real agent solves a task. Premium dark, Aura-style, powered by React + [React Bits](https://reactbits.dev).

![what it looks like](docs/preview-landscape.png)

## Run it (one command)
```bash
./start.sh
```
Then open:
| URL | What |
|---|---|
| `http://localhost:47627` | The visualizer — **replay mode** (deterministic, always works, no Ollama) |
| `http://localhost:47627/?record=1` | **Portrait 1080×1920** view for filming Instagram Reels |
| `http://localhost:47627/?mode=live` | Runs the **real agent live** on your local Ollama |

Port is `AGENT_XRAY_PORT` (default **47627** — an unusual port on purpose).

## Two modes
- **`replay` (default):** re-plays a recorded run from `backend/traces/revpp.trace.json` with a director-friendly cadence. Deterministic and dependency-free — perfect for repeatable takes on camera.
- **`live`:** runs the real Think→Act→Observe loop on local **Ollama** (OpenAI-compatible, free). A raw captured run is kept at `backend/traces/revpp-live.trace.json`.

## What the agent does (the demo run)
Task `revpp`: *"From the company notes, find Q3 revenue and headcount, compute revenue per employee, and write a summary note."* It searches a bundled notes corpus, hits a small context budget (so a **compaction** happens on camera — the hero beat), computes `$4.2M / 120 = $35,000` per employee, writes a note, and finishes.

## How it's built
- **Backend** (`backend/`, Python stdlib only): `harness.py` (the loop, emits a typed event stream), `llm.py` (Ollama client), `tools.py`, `contextwin.py` (budget + compaction), `trace.py` (record/replay), `server.py` (http.server + SSE, also serves the built web app). No pip.
- **Frontend** (`web/`, Vite + React + React Bits): a WebGL background, animated title, and six live panels (loop ring, context window, tool rack, plan, reasoning, meters) driven by the SSE event stream. Fonts bundled (offline).
- **The contract** between them is the event stream — see `BUILD_CONTRACT.md`. A replayed trace and a live run emit the *same* events.

## Capture a fresh run / regenerate the demo
```bash
cd backend
python3 capture_trace.py revpp        # capture a REAL live run -> traces/revpp.trace.json
python3 make_demo_trace.py            # regenerate the polished demo trace
```

## Tests
```bash
cd backend && python3 -m unittest discover -s tests -t .   # 48 tests
```

## Design
See `DESIGN.md` for the full design doc and `BUILD_CONTRACT.md` for the event schema + tokens.
