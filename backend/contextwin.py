"""contextwin.py — context budget tracking + compaction.

The agent's working memory is a list of "turns" (system / thought / tool_call /
observation, etc.). Each turn has an estimated token cost. When the running total
exceeds a small `max_ctx` budget, we *compact*: the oldest turns collapse into a
single summary turn. This is the hero beat for the visualization, so the budget
is deliberately small (~2000) to make it fire mid-run.

Emits:
  context_stat {used, max, turns}         after every add_turn
  compaction   {summarized_turns, before, after}  when a compaction fires

Summarization uses an injectable summarizer callable so it works with a real LLM
in live mode and a trivial deterministic summarizer in tests / offline.

Stdlib only.
"""


def estimate_tokens(text):
    """Rough token estimate: ~4 chars/token, min 1 for non-empty text."""
    if not text:
        return 0
    return max(1, len(str(text)) // 4)


def _default_summarizer(turns):
    """Deterministic fallback summary (no LLM). Keeps the key facts terse."""
    parts = []
    for t in turns:
        content = (t.get("content") or "").strip().replace("\n", " ")
        if not content:
            continue
        parts.append("%s: %s" % (t.get("role", "turn"), content[:120]))
    joined = " | ".join(parts)
    return "[summary of %d earlier turns] %s" % (len(turns), joined[:600])


class ContextWindow:
    """Holds turns, tracks a token budget, and compacts when it is exceeded.

    Args:
      max_ctx: token budget (default 2000, small on purpose).
      summarizer: callable(list_of_turns) -> str. Defaults to a deterministic
                  offline summarizer. In live mode the harness injects one that
                  calls the LLM.
      keep_recent: how many most-recent turns to preserve uncompacted.
      emit: optional callback(event_dict) to stream context_stat / compaction.
    """

    def __init__(self, max_ctx=2000, summarizer=None, keep_recent=3, emit=None):
        self.max_ctx = max_ctx
        self.summarizer = summarizer or _default_summarizer
        self.keep_recent = keep_recent
        self.emit = emit
        self.turns = []  # each: {role, content, tokens, kind}
        self.compactions = 0

    # -- internals ---------------------------------------------------------

    def _emit(self, event):
        if self.emit:
            self.emit(event)

    def used(self):
        return sum(t["tokens"] for t in self.turns)

    def _context_stat(self):
        return {
            "type": "context_stat",
            "used": self.used(),
            "max": self.max_ctx,
            "turns": len(self.turns),
        }

    # -- public API --------------------------------------------------------

    def add_turn(self, role, content, kind="turn"):
        """Add a turn, emit context_stat, then compact if over budget."""
        tokens = estimate_tokens(content)
        self.turns.append({
            "role": role,
            "content": content,
            "tokens": tokens,
            "kind": kind,
        })
        self._emit(self._context_stat())
        if self.used() > self.max_ctx:
            self.compact()
        return tokens

    def should_compact(self):
        return self.used() > self.max_ctx

    def compact(self):
        """Collapse the oldest turns into one summary turn.

        Preserves any leading 'system' turn and the `keep_recent` most-recent
        turns. Emits a `compaction` event with before/after token totals.
        Returns the compaction event dict (or None if nothing to compact).
        """
        before = self.used()

        head = []
        body = list(self.turns)
        # Preserve a leading system turn if present.
        if body and body[0].get("kind") == "system":
            head = [body[0]]
            body = body[1:]

        # Keep the most recent turns intact.
        if self.keep_recent > 0 and len(body) > self.keep_recent:
            to_summarize = body[:-self.keep_recent]
            tail = body[-self.keep_recent:]
        else:
            to_summarize = body[:-1] if len(body) > 1 else []
            tail = body[-1:] if body else []

        if len(to_summarize) < 2:
            # Nothing meaningful to collapse.
            return None

        summary_text = self.summarizer(to_summarize)
        summary_turn = {
            "role": "system",
            "content": summary_text,
            "tokens": estimate_tokens(summary_text),
            "kind": "summary",
        }

        self.turns = head + [summary_turn] + tail
        self.compactions += 1
        after = self.used()

        event = {
            "type": "compaction",
            "summarized_turns": len(to_summarize),
            "before": before,
            "after": after,
        }
        self._emit(event)
        # Reflect the new state.
        self._emit(self._context_stat())
        return event

    def messages(self):
        """Render turns as OpenAI-style chat messages for the LLM."""
        out = []
        for t in self.turns:
            role = t["role"]
            if role not in ("system", "user", "assistant"):
                role = "user"
            out.append({"role": role, "content": t["content"]})
        return out
