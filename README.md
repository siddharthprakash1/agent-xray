<div align="center">

# 🩻 Agent X-Ray

### A cinematic, real-time visualization of what's *actually happening inside an AI agent*.

Everyone films chatbot demos. **Agent X-Ray** films the machinery almost nobody sees — the **Think → Act → Observe** loop, the **context window filling up and compacting**, **tools firing**, a **plan rewriting itself**, and live token/cost meters — as a real agent solves a task.

[![License: MIT](https://img.shields.io/badge/License-MIT-7C5CFF.svg)](LICENSE)
![Python](https://img.shields.io/badge/backend-Python%203%20stdlib-22D3EE.svg)
![React](https://img.shields.io/badge/frontend-React%20%2B%20React%20Bits-7C5CFF.svg)
![Runtime deps](https://img.shields.io/badge/runtime%20deps-0-34D399.svg)
![Offline](https://img.shields.io/badge/works-offline-22D3EE.svg)

<img src="docs/preview-landscape.png" alt="Agent X-Ray — landscape" width="820">

</div>

---

## Why

An LLM is just a text predictor. What turns it into an *agent* is the **harness** around it — the loop, the tool routing, the context management, the planning. That harness is invisible. Agent X-Ray makes it **visible, beautiful, and honest**: a real agent runs on your local model, and every internal beat is rendered live — built to look stunning in a phone-shaped screen recording.

<div align="center">
<img src="docs/preview-portrait.png" alt="Agent X-Ray — portrait / Reel mode" width="300">
<br><em>Portrait <code>?record=1</code> mode — framed for Reels.</em>
</div>

## ✨ Features

- **Real agent, live** — a genuine Think→Act→Observe loop on local **Ollama** (free, offline). No API keys.
- **The compaction hero-beat** — a small context budget means the window fills and then visibly **collapses old turns into a summary**, on camera.
- **Fluid, premium motion** — React Bits (Iridescence background, ClickSpark, ShinyText) + spring physics, animated gradient borders, cursor-spotlight panels (Aura-style).
- **Replay + Live** — a deterministic recorded run for perfect takes, or the real thing on your model.
- **Portrait record mode** — `?record=1` locks a 1080×1920 layout for filming.
- **Zero runtime dependencies** — Python **standard library only** on the backend; the built frontend is fully self-contained (fonts bundled, no CDN).

## 🏗 Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser — React + React Bits"]
    UI["6 live panels<br/>loop · context · tools<br/>plan · reasoning · meters"]
  end
  subgraph Backend["Python backend — stdlib only"]
    SRV["server.py<br/>HTTP + SSE"]
    HAR["harness.py<br/>Think → Act → Observe"]
    LLM["llm.py → Ollama"]
    TOOLS["tools.py"]
    CTX["contextwin.py<br/>budget + compaction"]
    TR["trace.py<br/>record / replay"]
  end
  UI -->|"EventSource /stream"| SRV
  SRV -->|"mode=live"| HAR
  SRV -->|"mode=replay"| TR
  HAR --> LLM
  HAR --> TOOLS
  HAR --> CTX
  HAR -->|"event stream"| SRV
  SRV -->|"SSE events"| UI
```

The **event stream is the single contract** — a replayed trace and a live run emit the *exact same events*, so the frontend never knows or cares which mode is running.

## 🔁 The agent loop

```mermaid
flowchart TD
  S(["run_start"]) --> P["Plan the task"]
  P --> T["THINK<br/>reason about the next step"]
  T --> A["ACT<br/>call a tool"]
  A --> O["OBSERVE<br/>read the result"]
  O --> C{"context<br/>near budget?"}
  C -->|yes| K["COMPACT<br/>summarize old turns"]
  C -->|no| D{"finished?"}
  K --> D
  D -->|no| T
  D -->|yes| E(["run_end — answer"])
```

## 📡 Event flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as server.py (SSE)
  participant H as harness.py
  B->>S: GET /stream?mode=replay
  loop every step
    H-->>S: event · phase / tool_call / context_stat / compaction …
    S-->>B: data: {json}
    B->>B: animate the matching panel
  end
  H-->>S: run_end (answer)
  S-->>B: final answer strip
```

## 🚀 Quick start

```bash
./start.sh            # builds the web app if needed, then serves on :47627
```

| Open | What |
|---|---|
| `http://localhost:47627` | The visualizer — **replay** (deterministic, always works, no Ollama) |
| `http://localhost:47627/?record=1` | **Portrait 1080×1920** view for filming Reels |
| `http://localhost:47627/?mode=live` | Runs the **real agent** on your local Ollama |

Port is `AGENT_XRAY_PORT` (default **47627**).

## 🧩 Modes

- **`replay` (default):** re-plays `backend/traces/revpp.trace.json` with a director-friendly cadence — dependency-free, perfect for repeatable takes. A raw captured live run is kept at `backend/traces/revpp-live.trace.json`.
- **`live`:** runs the real loop on Ollama (OpenAI-compatible; `AGENT_XRAY_MODEL` to pick a model).

Regenerate the assets:
```bash
cd backend
python3 capture_trace.py revpp   # capture a REAL live run → traces/revpp.trace.json
python3 make_demo_trace.py       # regenerate the polished demo trace
```

## 📂 Project structure

```
07-agent-xray/
├── backend/                 # Python, stdlib only — no pip
│   ├── server.py            # HTTP + SSE; serves the built web app
│   ├── harness.py           # the Think→Act→Observe loop (emits events)
│   ├── llm.py               # OpenAI-compatible client → Ollama
│   ├── tools.py             # search_notes · calc · scratchpad · finish
│   ├── contextwin.py        # context budget + compaction
│   ├── trace.py             # record / replay
│   ├── data/corpus/         # the notes the agent searches
│   ├── traces/              # recorded runs (replay)
│   └── tests/               # 48 unit tests
├── web/                     # Vite + React + React Bits (builds to web/dist)
│   └── src/                 # 6 panels + reactbits/ + motion.js
├── start.sh                 # one-command launcher
├── DESIGN.md · BUILD_CONTRACT.md
└── docs/                    # preview images
```

## 📨 Event schema (the contract)

`run_start` · `phase` · `thought_delta` · `plan_update` · `tool_call` · `tool_result` · `context_stat` · `compaction` · `token_stat` · `error` · `run_end` — full field definitions in [`BUILD_CONTRACT.md`](BUILD_CONTRACT.md).

## 🛠 Tech

**Backend:** Python 3 standard library (`http.server` + SSE, `urllib` for Ollama). No pip.
**Frontend:** Vite + React + [React Bits](https://reactbits.dev) (Iridescence, ClickSpark, ShinyText, CountUp) + framer-motion + OGL. Fonts bundled (Inter + Space Grotesk). Design language inspired by [Aura](https://aura.build).

## ✅ Tests

```bash
cd backend && python3 -m unittest discover -s tests -t .   # 48 tests
```

## 📜 License

[MIT](LICENSE) © 2026 Siddharth Prakash
