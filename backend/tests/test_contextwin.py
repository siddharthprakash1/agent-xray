import unittest

from . import _ctx  # noqa: F401
import contextwin


class TestContextWindow(unittest.TestCase):
    def test_estimate_tokens(self):
        self.assertEqual(contextwin.estimate_tokens(""), 0)
        self.assertGreaterEqual(contextwin.estimate_tokens("abcd"), 1)

    def test_context_stat_emitted(self):
        events = []
        cw = contextwin.ContextWindow(max_ctx=10000, emit=events.append)
        cw.add_turn("user", "hello there")
        self.assertTrue(any(e["type"] == "context_stat" for e in events))
        stat = [e for e in events if e["type"] == "context_stat"][-1]
        self.assertEqual(stat["max"], 10000)
        self.assertEqual(stat["turns"], 1)

    def test_compaction_fires_at_budget(self):
        events = []
        cw = contextwin.ContextWindow(max_ctx=200, keep_recent=2,
                                      emit=events.append)
        # Each turn ~ 100 chars -> ~25 tokens; add plenty to exceed 200.
        blob = "x" * 400  # ~100 tokens each
        for i in range(6):
            cw.add_turn("user", "turn %d %s" % (i, blob))
        compactions = [e for e in events if e["type"] == "compaction"]
        self.assertTrue(compactions, "expected a compaction event")
        c = compactions[0]
        self.assertGreater(c["summarized_turns"], 0)
        self.assertLess(c["after"], c["before"])
        # After compaction, used should be back under (or near) budget.
        self.assertLessEqual(cw.used(), c["before"])

    def test_summary_turn_replaces_old(self):
        cw = contextwin.ContextWindow(max_ctx=150, keep_recent=1)
        blob = "y" * 400
        for i in range(5):
            cw.add_turn("user", blob)
        kinds = [t["kind"] for t in cw.turns]
        self.assertIn("summary", kinds)
        self.assertLess(len(cw.turns), 5)

    def test_system_turn_preserved(self):
        cw = contextwin.ContextWindow(max_ctx=150, keep_recent=1)
        cw.add_turn("system", "SYSTEM PROMPT", kind="system")
        blob = "z" * 400
        for i in range(5):
            cw.add_turn("user", blob)
        # First turn should still be the system prompt.
        self.assertEqual(cw.turns[0]["kind"], "system")
        self.assertEqual(cw.turns[0]["content"], "SYSTEM PROMPT")


if __name__ == "__main__":
    unittest.main()
