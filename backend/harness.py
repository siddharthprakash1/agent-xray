"""harness.py — the real Think -> Act -> Observe agent loop.

Assembles a prompt (system + tool descriptions + running context), calls the LLM,
parses a tool call the model emits as JSON, runs the tool, feeds the observation
back, and repeats until `finish` or `max_iters`. Maintains a small plan/todo that
it updates as it makes progress.

It EMITS the contract event stream (as plain dicts). `run()` is a generator that
yields each event, and also invokes an optional `emit` callback for every event.
The same events power both live SSE and recorded traces.

Contract events emitted:
  run_start, phase, thought_delta, plan_update, tool_call, tool_result,
  context_stat, compaction, token_stat, error, run_end

Bad tool JSON -> emit error{recovering:true} and continue the loop.

Stdlib only. The LLM is injectable (pass any object with a .chat(messages) method).
"""

import json
import re
import time

import contextwin
import tools as tools_mod


# --------------------------------------------------------------------------
# Tasks
# --------------------------------------------------------------------------

TASKS = {
    "revpp": (
        "From the company notes, find Q3 revenue and headcount, compute revenue "
        "per employee, and write a one-paragraph summary note."
    ),
    "burn": (
        "From the company notes, find the monthly net cash burn and the total "
        "headcount, then estimate the monthly burn per employee and write a short "
        "summary note."
    ),
    "growth": (
        "From the company notes, find Q2 and Q3 revenue, compute the "
        "quarter-over-quarter growth rate as a percentage, and write a one-line "
        "summary note."
    ),
}

DEFAULT_TASK = "revpp"

PHASES = ("think", "act", "observe")


# --------------------------------------------------------------------------
# Prompt assembly
# --------------------------------------------------------------------------

SYSTEM_TEMPLATE = """You are a careful research agent running inside a harness.
You solve the task by calling ONE tool per step and reading the result.

Available tools:
{tools}

Rules:
- Respond with EXACTLY one JSON object and nothing else.
- Format: {{"thought": "<brief reasoning>", "tool": "<tool_name>", "args": {{...}}}}
- Use search_notes to find facts, calc for arithmetic (pass raw numbers), and
  write_note to save your summary.
- When you have the final answer, call the "finish" tool:
  {{"thought": "...", "tool": "finish", "args": {{"answer": "<final answer>"}}}}
- Never invent numbers; get them from the notes. Do not repeat a tool call that
  already succeeded.

Task: {task}
"""


def build_system_prompt(task_text):
    return SYSTEM_TEMPLATE.format(tools=tools_mod.tools_help(), task=task_text)


# --------------------------------------------------------------------------
# Tool-call parsing
# --------------------------------------------------------------------------

_JSON_OBJ_RE = re.compile(r"\{.*\}", re.DOTALL)


def parse_tool_call(text):
    """Parse a model reply into (thought, tool_name, args).

    Tolerant: strips ```json fences, then tries the whole string and the first
    {...} block. Raises ValueError if no usable JSON tool call is found.
    """
    if not text:
        raise ValueError("empty model reply")

    s = text.strip()
    s = re.sub(r"^```(?:json)?", "", s).strip()
    s = re.sub(r"```$", "", s).strip()

    obj = None
    candidates = [s]
    m = _JSON_OBJ_RE.search(s)
    if m:
        candidates.append(m.group(0))
    for candidate in candidates:
        try:
            parsed = json.loads(candidate)
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            obj = parsed
            break

    if not isinstance(obj, dict):
        raise ValueError("no JSON object found in reply")

    tool = obj.get("tool") or obj.get("name")
    if not tool:
        raise ValueError("no 'tool' field in reply")
    args = obj.get("args") or obj.get("arguments") or {}
    if not isinstance(args, dict):
        raise ValueError("'args' must be an object")
    thought = obj.get("thought") or obj.get("reasoning") or ""
    return str(thought), str(tool), args


# --------------------------------------------------------------------------
# Plan
# --------------------------------------------------------------------------

def initial_plan():
    return [
        {"id": "find_rev", "text": "Find Q3 revenue in the notes", "status": "todo"},
        {"id": "find_hc", "text": "Find total headcount", "status": "todo"},
        {"id": "compute", "text": "Compute revenue per employee", "status": "todo"},
        {"id": "summary", "text": "Write a one-paragraph summary note", "status": "todo"},
        {"id": "finish", "text": "Return the final answer", "status": "todo"},
    ]


def _set_status(plan, pid, status):
    for item in plan:
        if item["id"] == pid:
            item["status"] = status


def _advance_plan(plan, tool_name):
    """Nudge the plan forward based on which tool just ran (best-effort)."""
    if tool_name == "search_notes":
        # Mark the first not-done search step as done.
        for pid in ("find_rev", "find_hc"):
            item = next(i for i in plan if i["id"] == pid)
            if item["status"] != "done":
                item["status"] = "done"
                break
    elif tool_name == "calc":
        _set_status(plan, "find_rev", "done")
        _set_status(plan, "find_hc", "done")
        _set_status(plan, "compute", "done")
    elif tool_name == "write_note":
        _set_status(plan, "compute", "done")
        _set_status(plan, "summary", "done")
    elif tool_name == "finish":
        for item in plan:
            item["status"] = "done"

    # Mark the next remaining todo as "doing".
    for item in plan:
        if item["status"] == "todo":
            item["status"] = "doing"
            break
    return plan


# --------------------------------------------------------------------------
# Thought streaming
# --------------------------------------------------------------------------

def _thought_deltas(thought, chunk_words=4):
    """Yield thought_delta events for a thought string, in small word chunks."""
    if not thought:
        return
    words = thought.split(" ")
    chunk = []
    for w in words:
        chunk.append(w)
        if len(chunk) >= chunk_words:
            yield {"type": "thought_delta", "text": " ".join(chunk) + " "}
            chunk = []
    if chunk:
        yield {"type": "thought_delta", "text": " ".join(chunk)}


# --------------------------------------------------------------------------
# Token stat
# --------------------------------------------------------------------------

def _token_event(prompt, completion):
    total = prompt + completion
    # Illustrative cost for a local model (basically free); nonzero so the meter
    # animates. $0.10 / 1M tokens.
    cost = round(total * 0.10 / 1_000_000, 6)
    return {"type": "token_stat", "prompt": int(prompt),
            "completion": int(completion), "total": int(total), "cost_est": cost}


# --------------------------------------------------------------------------
# The loop
# --------------------------------------------------------------------------

def run(task="revpp", llm=None, max_iters=10, max_ctx=2000, mode="live",
        emit=None, summarizer=None):
    """Run the agent loop, yielding contract events and calling `emit` on each.

    Args:
      task: task id (key of TASKS) or a raw task string.
      llm: object with .chat(messages)->{text, prompt_tokens, ...}. Required for
           a real run; tests pass a fake.
      max_iters: hard cap on iterations (~10).
      max_ctx: small context budget so compaction fires (~2000).
      mode: label recorded in run_start ("live"/"replay"/"test").
      emit: optional callback(event) invoked for every event.
      summarizer: optional callable for context compaction (defaults to offline).

    Yields each event dict (also passing it to `emit`).
    """
    # A context-window buffer we drain and yield after each add_turn.
    ctx_buf = []

    def emit_and_yield(ev):
        """Record via callback and return the event (caller yields)."""
        if emit:
            emit(ev)
        return ev

    def drain_ctx():
        out = list(ctx_buf)
        ctx_buf.clear()
        return out

    task_text = TASKS.get(task, task)
    task_id = task if task in TASKS else "custom"

    tools_mod.reset_scratchpad()

    # Resolve model name for the run_start banner.
    model_name = getattr(llm, "model", None) or "unknown"
    if llm is not None and (not model_name or model_name == "unknown"):
        ensure = getattr(llm, "ensure_model", None)
        if callable(ensure):
            try:
                model_name = ensure()
            except Exception:
                model_name = getattr(llm, "model", None) or "unknown"

    t0 = time.time()

    yield emit_and_yield({
        "type": "run_start",
        "task": task_id,
        "mode": mode,
        "model": model_name,
        "max_ctx": max_ctx,
        "ts": t0,
    })

    ctx = contextwin.ContextWindow(max_ctx=max_ctx, summarizer=summarizer,
                                   keep_recent=3, emit=ctx_buf.append)
    ctx.add_turn("system", build_system_prompt(task_text), kind="system")
    drain_ctx()  # don't emit the very first system context_stat as noise

    plan = initial_plan()
    plan[0]["status"] = "doing"
    yield emit_and_yield({"type": "plan_update", "items": [dict(i) for i in plan]})

    total_prompt = 0
    total_completion = 0
    answer = ""
    ok = False
    iters = 0

    for iteration in range(1, max_iters + 1):
        iters = iteration

        # ---- THINK
        yield emit_and_yield({"type": "phase", "phase": "think", "iter": iteration})

        messages = ctx.messages()
        messages.append({
            "role": "user",
            "content": ("Continue. Emit exactly one JSON tool call. "
                        "Iteration %d." % iteration),
        })

        try:
            reply = llm.chat(messages)
        except Exception as e:  # noqa: BLE001
            yield emit_and_yield({"type": "error", "where": "llm",
                                  "message": str(e), "recovering": True})
            continue

        if isinstance(reply, dict):
            text = reply.get("text", "")
            total_prompt += int(reply.get("prompt_tokens", 0))
            total_completion += int(reply.get("completion_tokens", 0))
        else:
            text = str(reply)

        # ---- parse
        try:
            thought, tool_name, args = parse_tool_call(text)
        except ValueError as e:
            yield emit_and_yield({"type": "error", "where": "parse",
                                  "message": "bad tool JSON: %s" % e,
                                  "recovering": True})
            # Feed the failure back so the model can self-correct.
            ctx.add_turn("assistant", text[:500], kind="thought")
            ctx.add_turn("user",
                         "That was not valid. Respond with ONE JSON tool call only.",
                         kind="observation")
            for cev in drain_ctx():
                yield emit_and_yield(cev)
            yield emit_and_yield(_token_event(total_prompt, total_completion))
            continue

        # Stream the thought token-by-token.
        for tev in _thought_deltas(thought):
            yield emit_and_yield(tev)

        ctx.add_turn("assistant", text[:800], kind="thought")
        for cev in drain_ctx():
            yield emit_and_yield(cev)

        # ---- ACT
        yield emit_and_yield({"type": "phase", "phase": "act", "iter": iteration})

        call_id = "c%d" % iteration
        yield emit_and_yield({"type": "tool_call", "id": call_id,
                              "name": tool_name, "args": args})

        if tool_name == "finish":
            answer = tools_mod.finish(args.get("answer", ""))
            yield emit_and_yield({"type": "tool_result", "id": call_id,
                                  "ok": True, "result": answer, "ms": 0})
            plan = _advance_plan(plan, "finish")
            yield emit_and_yield({"type": "plan_update",
                                  "items": [dict(i) for i in plan]})
            ok = True
            break

        # Run the tool.
        t_tool = time.time()
        tool_ok, result = tools_mod.call_tool(tool_name, args)
        ms = int((time.time() - t_tool) * 1000)

        # ---- OBSERVE
        yield emit_and_yield({"type": "phase", "phase": "observe", "iter": iteration})

        yield emit_and_yield({"type": "tool_result", "id": call_id,
                              "ok": bool(tool_ok), "result": str(result)[:600],
                              "ms": ms})

        if not tool_ok:
            yield emit_and_yield({"type": "error", "where": "tool",
                                  "message": str(result), "recovering": True})

        # Feed observation back into context (may trigger compaction).
        ctx.add_turn("user", "Observation from %s: %s" % (tool_name, result),
                     kind="observation")
        for cev in drain_ctx():
            yield emit_and_yield(cev)

        # Update the plan.
        plan = _advance_plan(plan, tool_name)
        yield emit_and_yield({"type": "plan_update",
                              "items": [dict(i) for i in plan]})

        # Token stat after each turn.
        yield emit_and_yield(_token_event(total_prompt, total_completion))

    # ---- run_end
    ms_total = int((time.time() - t0) * 1000)
    if not ok and not answer:
        answer = "(stopped at max_iters without a finish call)"
    yield emit_and_yield({
        "type": "run_end",
        "ok": bool(ok),
        "answer": answer,
        "iters": iters,
        "total_tokens": total_prompt + total_completion,
        "ms": ms_total,
    })


if __name__ == "__main__":
    import llm as llm_mod
    client = llm_mod.LLM()
    for e in run(task="revpp", llm=client, mode="live"):
        print(json.dumps(e))
