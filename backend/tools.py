"""tools.py — local, safe, offline tools for the agent.

Tools:
  search_notes(query)     full-text search over data/corpus/*.md
  calc(expression)        SAFE arithmetic via ast (NO eval)
  write_note(name, text)  scratchpad write
  read_note(name)         scratchpad read
  list_notes()            list scratchpad notes
  finish(answer)          ends the run

Every tool returns a short string result. `finish` is handled specially by the
harness (it also carries the final answer), but is registered here for dispatch.

Stdlib only. The scratchpad lives in-memory (per-process) so tests are isolated
and nothing is written to disk during a run.
"""

import ast
import operator
import os
import re

CORPUS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "corpus")

# In-memory scratchpad. Reset via reset_scratchpad() in tests.
_SCRATCHPAD = {}


def reset_scratchpad():
    _SCRATCHPAD.clear()


# --------------------------------------------------------------------------
# search_notes
# --------------------------------------------------------------------------

def _iter_corpus():
    if not os.path.isdir(CORPUS_DIR):
        return
    for fn in sorted(os.listdir(CORPUS_DIR)):
        if fn.endswith(".md"):
            path = os.path.join(CORPUS_DIR, fn)
            try:
                with open(path, "r", encoding="utf-8") as f:
                    yield fn, f.read()
            except OSError:
                continue


def search_notes(query):
    """Full-text search over the corpus. Returns matching filenames + snippets."""
    query = (query or "").strip()
    if not query:
        return "search_notes: empty query."

    terms = [t.lower() for t in re.findall(r"[A-Za-z0-9$%.]+", query) if len(t) > 1]
    if not terms:
        return "search_notes: no searchable terms in query."

    # Whole-word matching (with word boundaries) so 'term' doesn't match 'terms'.
    patterns = [re.compile(r"\b" + re.escape(t) + r"\b") for t in terms]

    def count_matches(haystack):
        return sum(len(p.findall(haystack)) for p in patterns)

    hits = []
    for fn, text in _iter_corpus():
        low = text.lower()
        score = count_matches(low)
        if score <= 0:
            continue
        # Find the best line to show as a snippet.
        best_line, best_line_score = "", -1
        for line in text.splitlines():
            ls = count_matches(line.lower())
            if ls > best_line_score and line.strip():
                best_line, best_line_score = line.strip(), ls
        hits.append((score, fn, best_line))

    if not hits:
        return "search_notes: no matches for '%s'." % query

    hits.sort(key=lambda h: -h[0])
    lines = ["Found %d note(s) for '%s':" % (len(hits), query)]
    for score, fn, snippet in hits[:5]:
        snippet = snippet[:200]
        lines.append("- %s: %s" % (fn, snippet))
    return "\n".join(lines)


# --------------------------------------------------------------------------
# calc — SAFE arithmetic (AST, no eval)
# --------------------------------------------------------------------------

_ALLOWED_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
_ALLOWED_UNARYOPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

_MAX_POW = 1000  # guard against gigantic exponents


def _eval_node(node):
    if isinstance(node, ast.Expression):
        return _eval_node(node.body)
    # Numeric literal.
    if isinstance(node, ast.Constant):
        if isinstance(node.value, bool) or not isinstance(node.value, (int, float)):
            raise ValueError("only numbers are allowed")
        return node.value
    if isinstance(node, ast.BinOp):
        op_type = type(node.op)
        if op_type not in _ALLOWED_BINOPS:
            raise ValueError("operator not allowed: %s" % op_type.__name__)
        left = _eval_node(node.left)
        right = _eval_node(node.right)
        if op_type is ast.Pow and (abs(right) > _MAX_POW or abs(left) > 1e6):
            raise ValueError("exponent too large")
        return _ALLOWED_BINOPS[op_type](left, right)
    if isinstance(node, ast.UnaryOp):
        op_type = type(node.op)
        if op_type not in _ALLOWED_UNARYOPS:
            raise ValueError("unary operator not allowed: %s" % op_type.__name__)
        return _ALLOWED_UNARYOPS[op_type](_eval_node(node.operand))
    if isinstance(node, ast.Paren) if hasattr(ast, "Paren") else False:  # never
        return _eval_node(node.value)
    raise ValueError("unsupported expression element: %s" % type(node).__name__)


def calc(expression):
    """Safely evaluate an arithmetic expression. Strings/names/calls are rejected."""
    expr = (expression or "").strip()
    if not expr:
        return "calc error: empty expression."
    # Strip common formatting so the model can pass '$4,200,000 / 120'.
    cleaned = expr.replace("$", "").replace(",", "").replace("_", "")
    try:
        tree = ast.parse(cleaned, mode="eval")
        value = _eval_node(tree)
    except ZeroDivisionError:
        return "calc error: division by zero."
    except Exception as e:  # noqa: BLE001 — surface a short message to the agent
        return "calc error: %s" % e
    # Present clean numbers.
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    if isinstance(value, float):
        value = round(value, 6)
    return "%s = %s" % (expr, value)


# --------------------------------------------------------------------------
# scratchpad
# --------------------------------------------------------------------------

def write_note(name, text):
    name = (name or "").strip()
    if not name:
        return "write_note error: name required."
    _SCRATCHPAD[name] = text or ""
    return "Saved note '%s' (%d chars)." % (name, len(_SCRATCHPAD[name]))


def read_note(name):
    name = (name or "").strip()
    if name not in _SCRATCHPAD:
        return "read_note: no note named '%s'." % name
    return _SCRATCHPAD[name]


def list_notes():
    if not _SCRATCHPAD:
        return "No scratchpad notes yet."
    return "Notes: " + ", ".join(sorted(_SCRATCHPAD.keys()))


def finish(answer):
    """Marker tool: the harness treats this as end-of-run and captures `answer`."""
    return (answer or "").strip()


# --------------------------------------------------------------------------
# registry / dispatch
# --------------------------------------------------------------------------

TOOLS = {
    "search_notes": {"fn": search_notes, "args": ["query"],
                     "desc": "Full-text search the company notes. args: {query}"},
    "calc": {"fn": calc, "args": ["expression"],
             "desc": "Safe arithmetic. args: {expression} e.g. 4200000 / 120"},
    "write_note": {"fn": write_note, "args": ["name", "text"],
                   "desc": "Save a scratchpad note. args: {name, text}"},
    "read_note": {"fn": read_note, "args": ["name"],
                  "desc": "Read a scratchpad note. args: {name}"},
    "list_notes": {"fn": list_notes, "args": [],
                   "desc": "List scratchpad note names. args: {}"},
    "finish": {"fn": finish, "args": ["answer"],
               "desc": "End the run with the final answer. args: {answer}"},
}


def tool_names():
    return list(TOOLS.keys())


def tools_help():
    """Human/LLM-readable description of the tool set for the system prompt."""
    lines = []
    for name, spec in TOOLS.items():
        lines.append("- %s: %s" % (name, spec["desc"]))
    return "\n".join(lines)


def call_tool(name, args):
    """Dispatch a tool by name with a dict of args. Returns (ok, result_str)."""
    spec = TOOLS.get(name)
    if not spec:
        return False, "unknown tool: %s" % name
    args = args or {}
    if not isinstance(args, dict):
        return False, "tool args must be an object"
    kwargs = {}
    for k in spec["args"]:
        kwargs[k] = args.get(k, "")
    try:
        result = spec["fn"](**kwargs)
    except Exception as e:  # noqa: BLE001
        return False, "tool raised: %s" % e
    return True, str(result)
