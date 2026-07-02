# Agent X-Ray — Build Contract (shared by backend + frontend)

Read `DESIGN.md` for the full vision. This file is the **hard contract** both halves must obey so they integrate cleanly. Do not deviate.

## Project layout
```
07-agent-xray/
  DESIGN.md, BUILD_CONTRACT.md
  backend/
    server.py         # stdlib http.server: serves web/dist (static) + /stream (SSE) + /api/*
    harness.py        # real Think→Act→Observe loop, emits events
    llm.py            # OpenAI-compatible client over urllib -> local Ollama
    tools.py          # local safe tools (search_notes, calc, scratchpad, finish)
    contextwin.py     # context budget + compaction, emits context_stat/compaction
    trace.py          # record a live run to JSON; replay a JSON trace with cadence
    data/corpus/*.md  # bundled notes the agent searches
    traces/demo.trace.json   # a recorded (or authored) run for replay-default
    tests/            # unittest, stdlib
  web/                # Vite + React app (built to web/dist)
  start.sh            # build web (if needed) then run backend
  README.md
```

## Runtime model (IMPORTANT)
- Final run = **one command**: `python3 backend/server.py` on port **47627** (env `AGENT_XRAY_PORT`).
- `server.py` serves the built React app from `web/dist` at `/`, and the event stream at `/stream`.
- Because Python serves the built app, frontend↔backend are **same-origin** — no CORS.
- **Default mode = `replay`** (deterministic; needs no Ollama). `?mode=live` runs the real agent on Ollama.
- Never bind conventional ports (no 3000/5173/8000/8080). Backend 47627; Vite dev server (dev only) 47628 with a proxy of `/stream`→47627.

## SSE endpoint
`GET /stream?mode=replay|live&task=<id>` → `text/event-stream`. Each event is one line:
```
data: {"type":"...", ...}\n\n
```
Frontend reads via `EventSource("/stream?mode=replay")` and routes by `type`.

## Event schema (the contract — exact `type` values + fields)
- `run_start`   `{type,"task":str,"mode":str,"model":str,"max_ctx":int,"ts":float}`
- `phase`       `{type,"phase":"think"|"act"|"observe","iter":int}`
- `thought_delta` `{type,"text":str}`   (streaming reasoning tokens; append)
- `plan_update` `{type,"items":[{"id":str,"text":str,"status":"todo"|"doing"|"done"}]}`
- `tool_call`   `{type,"id":str,"name":str,"args":object}`
- `tool_result` `{type,"id":str,"ok":bool,"result":str,"ms":int}`
- `context_stat` `{type,"used":int,"max":int,"turns":int}`
- `compaction`  `{type,"summarized_turns":int,"before":int,"after":int}`
- `token_stat`  `{type,"prompt":int,"completion":int,"total":int,"cost_est":number}`
- `error`       `{type,"where":str,"message":str,"recovering":bool}`
- `run_end`     `{type,"ok":bool,"answer":str,"iters":int,"total_tokens":int,"ms":int}`

A replayed trace and a live run emit the **same** events; the frontend must not care which.

## Design tokens (frontend must use these — Aura-style cinematic dark)
- bg `#0A0A0F`; panel `rgba(255,255,255,0.04)` glass + `backdrop-filter: blur`; 1px gradient border (indigo→cyan).
- accent gradient `#7C5CFF` → `#22D3EE`; text `#EDECF2`, muted `#9A98A6`.
- ok/green `#34D399`; warn/red `#FB7185`.
- radius 18px cards; display font **Space Grotesk**, body **Inter** (bundle via @fontsource — NO external CDN/network at runtime).
- Motion: purposeful, smooth (framer-motion); background is decorative and must degrade gracefully (core viz works without it).

## Tools + demo task (backend)
Tools: `search_notes(query)`, `calc(expression)` (safe, no eval), `write_note(name,text)`, `read_note(name)`, `list_notes()`, `finish(answer)`.
Default task id `revpp`: "From the company notes, find Q3 revenue and headcount, compute revenue per employee, and write a one-paragraph summary note." Set `max_ctx` small (~2000) so a `compaction` event fires mid-run (hero beat). Ship 1–2 alternate tasks.

## Quality bars
- Backend: stdlib only, `unittest` tests pass, `/stream?mode=replay` emits a full valid event sequence, live mode works on Ollama (`qwen2.5:7b` or auto-detected).
- Frontend: `npm run build` succeeds → `web/dist`; renders all six regions from the event stream; portrait `?record=1` mode (1080×1920, chrome hidden); premium/cinematic; no runtime CDN.
- No GPG on commits: `git -c commit.gpgsign=false commit --no-gpg-sign`.
