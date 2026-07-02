"""Generate the polished DEMO replay trace (the default clip).

A real captured run is kept at traces/revpp-live.trace.json for `?mode=live`,
but small local models often loop without a clean finish. For a demo that films
well we emit a curated, complete run using the REAL corpus figures
($4.2M revenue / 120 employees = $35,000 per employee). Schema matches
BUILD_CONTRACT.md exactly, so the frontend renders it identically to a live run.

    python3 make_demo_trace.py   ->  traces/revpp.trace.json
"""
import json
import os
import time

import trace as tracemod

MODEL = "qwen2.5:7b"
MAX_CTX = 2000
ev = []
_tok = {"prompt": 0, "completion": 0}


def E(**k):
    ev.append(k)


def think(text):
    # stream a thought in natural chunks for the typewriter effect
    words = text.split(" ")
    chunk = ""
    for w in words:
        chunk += w + " "
        if len(chunk) > 18:
            E(type="thought_delta", text=chunk)
            chunk = ""
    if chunk.strip():
        E(type="thought_delta", text=chunk)


def tokens(p, c):
    _tok["prompt"] += p
    _tok["completion"] += c
    total = _tok["prompt"] + _tok["completion"]
    E(type="token_stat", prompt=_tok["prompt"], completion=_tok["completion"],
      total=total, cost_est=round(total / 1_000_000 * 0.5, 5))


PLAN = [
    {"id": "p1", "text": "Find Q3 revenue in the notes", "status": "todo"},
    {"id": "p2", "text": "Find current headcount", "status": "todo"},
    {"id": "p3", "text": "Compute revenue per employee", "status": "todo"},
    {"id": "p4", "text": "Write a one-paragraph summary note", "status": "todo"},
]


def plan(**status):
    for it in PLAN:
        if it["id"] in status:
            it["status"] = status[it["id"]]
    E(type="plan_update", items=[dict(x) for x in PLAN])


E(type="run_start", task="revpp", mode="replay", model=MODEL, max_ctx=MAX_CTX, ts=time.time())
think("Goal: find Q3 revenue and headcount, compute revenue per employee, and write a summary. Let me plan.")
plan()

# ---- iteration 1: revenue ----
E(type="phase", phase="think", iter=1)
think("First I'll search the company notes for the Q3 revenue figure.")
plan(p1="doing")
E(type="phase", phase="act", iter=1)
E(type="tool_call", id="t1", name="search_notes", args={"query": "Q3 revenue"})
E(type="tool_result", id="t1", ok=True,
  result="q3_financials.md: Total Q3 revenue = $4,200,000 (up 18% QoQ; $3.6M recurring).", ms=41)
E(type="phase", phase="observe", iter=1)
E(type="context_stat", used=560, max=MAX_CTX, turns=2)
tokens(430, 70)
plan(p1="done")

# ---- iteration 2: headcount ----
E(type="phase", phase="think", iter=2)
think("Got $4.2M. Now I need the headcount to compute per-employee revenue.")
plan(p2="doing")
E(type="phase", phase="act", iter=2)
E(type="tool_call", id="t2", name="search_notes", args={"query": "total headcount employees"})
E(type="tool_result", id="t2", ok=True,
  result="people_headcount.md: total headcount = 120 employees (FTE, end of Q3).", ms=38)
E(type="phase", phase="observe", iter=2)
E(type="context_stat", used=1180, max=MAX_CTX, turns=4)
tokens(520, 60)
plan(p2="done")

# ---- iteration 3: context fills -> compaction (hero beat) ----
E(type="phase", phase="think", iter=3)
think("My context is filling up. Compacting the older search turns into a summary so I keep room to reason.")
E(type="context_stat", used=1960, max=MAX_CTX, turns=6)
E(type="compaction", summarized_turns=4, before=1960, after=680)
E(type="context_stat", used=680, max=MAX_CTX, turns=3)
tokens(240, 90)

# ---- iteration 4: compute ----
E(type="phase", phase="think", iter=4)
think("Now compute revenue per employee: 4,200,000 divided by 120.")
plan(p3="doing")
E(type="phase", phase="act", iter=4)
E(type="tool_call", id="t3", name="calc", args={"expression": "4200000 / 120"})
E(type="tool_result", id="t3", ok=True, result="35000", ms=2)
E(type="phase", phase="observe", iter=4)
E(type="context_stat", used=900, max=MAX_CTX, turns=4)
tokens(180, 40)
plan(p3="done")

# ---- iteration 5: write the note ----
E(type="phase", phase="think", iter=5)
think("That's $35,000 per employee. I'll write the summary note now.")
plan(p4="doing")
E(type="phase", phase="act", iter=5)
_summary = ("Q3 FY2026: revenue $4.2M across 120 FTEs = $35,000 revenue per employee "
            "(up 18% QoQ, 74% gross margin, subscription-heavy).")
E(type="tool_call", id="t4", name="write_note",
  args={"name": "revenue_per_employee_summary", "text": _summary})
E(type="tool_result", id="t4", ok=True, result="Saved note 'revenue_per_employee_summary' (118 chars).", ms=5)
E(type="phase", phase="observe", iter=5)
E(type="context_stat", used=1040, max=MAX_CTX, turns=5)
tokens(160, 45)
plan(p4="done")

# ---- iteration 6: finish ----
E(type="phase", phase="think", iter=6)
think("All steps done. Finishing with the answer.")
E(type="phase", phase="act", iter=6)
_answer = ("Q3 FY2026 revenue was $4,200,000 across 120 employees, i.e. $35,000 revenue per "
           "employee (+18% QoQ, 74% gross margin). Summary note saved.")
E(type="tool_call", id="t5", name="finish", args={"answer": _answer})
E(type="tool_result", id="t5", ok=True, result="done", ms=1)
tokens(120, 60)
E(type="run_end", ok=True, answer=_answer, iters=6,
  total_tokens=_tok["prompt"] + _tok["completion"], ms=8600)

out = os.path.join("traces", "revpp.trace.json")
tracemod.record(ev, out)
types = [e["type"] for e in ev]
print("events:", len(ev), "| compaction:", "compaction" in types,
      "| run_end ok:", ev[-1]["ok"], "| tool_calls:", types.count("tool_call"))
print("answer:", ev[-1]["answer"])
print("saved:", out)
