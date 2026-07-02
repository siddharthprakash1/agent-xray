"""Capture a real live agent run into a replay trace.

    python3 capture_trace.py [task] [out_path]

Runs the harness against local Ollama and records every event to a trace file
that `server.py` replays by default. If the live model misbehaves we still record
whatever events happened; the summary tells us if it's a clean, usable trace.
"""
import json
import os
import sys

import harness
import trace as tracemod
import llm as llm_mod

task = sys.argv[1] if len(sys.argv) > 1 else "revpp"
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join("traces", "%s.trace.json" % task)

client = llm_mod.LLM()
print("model:", getattr(client, "model", "?"), "base:", os.environ.get("OPENAI_BASE_URL", "default"))

events = []
try:
    for e in harness.run(task=task, llm=client, mode="live", max_ctx=2000, max_iters=10):
        events.append(e)
        t = e.get("type")
        print(t, ("· " + e.get("name", "")) if t == "tool_call" else "", flush=True)
except Exception as exc:  # keep whatever we captured
    print("!! run raised:", type(exc).__name__, exc)

tracemod.record(events, out)
types = [e.get("type") for e in events]
end = next((e for e in events if e.get("type") == "run_end"), None)
print("\n==== CAPTURE SUMMARY ====")
print("events:", len(events))
print("has compaction:", "compaction" in types)
print("has run_end:", "run_end" in types, "ok:" , end.get("ok") if end else None)
print("tool_calls:", types.count("tool_call"))
print("answer:", (end or {}).get("answer", "")[:200])
print("saved:", out)
