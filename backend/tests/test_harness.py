import unittest

from . import _ctx  # noqa: F401
import harness


class FakeLLM:
    """Returns canned JSON tool calls in sequence, ignoring the prompt."""

    model = "fake-model"

    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = 0

    def chat(self, messages, **kwargs):
        if self.calls < len(self.replies):
            text = self.replies[self.calls]
        else:
            # Safety: finish if we run out of canned replies.
            text = '{"thought":"done","tool":"finish","args":{"answer":"fallback"}}'
        self.calls += 1
        return {"text": text, "prompt_tokens": 50, "completion_tokens": 20,
                "total_tokens": 70, "model": self.model}


CANNED = [
    '{"thought":"find revenue","tool":"search_notes","args":{"query":"Q3 revenue"}}',
    '{"thought":"find headcount","tool":"search_notes","args":{"query":"headcount"}}',
    '{"thought":"compute revpp","tool":"calc","args":{"expression":"4200000 / 120"}}',
    '{"thought":"save summary","tool":"write_note","args":{"name":"summary","text":"Q3 revenue $4.2M / 120 = $35000 per employee."}}',
    '{"thought":"done","tool":"finish","args":{"answer":"Revenue per employee is $35,000 (Q3 revenue $4.2M / 120 employees)."}}',
]


class TestHarnessLoop(unittest.TestCase):
    def run_events(self, replies=CANNED, **kw):
        llm = FakeLLM(replies)
        return list(harness.run(task="revpp", llm=llm, mode="test", **kw))

    def test_run_start_and_end(self):
        events = self.run_events()
        self.assertEqual(events[0]["type"], "run_start")
        self.assertEqual(events[-1]["type"], "run_end")
        self.assertTrue(events[-1]["ok"])
        self.assertIn("35,000", events[-1]["answer"])

    def test_think_act_observe_order(self):
        events = self.run_events()
        phases = [(e["phase"], e["iter"]) for e in events if e["type"] == "phase"]
        # First iteration must be think -> act -> observe in that order.
        self.assertEqual(phases[0], ("think", 1))
        self.assertEqual(phases[1], ("act", 1))
        self.assertEqual(phases[2], ("observe", 1))

    def test_tool_dispatch(self):
        events = self.run_events()
        calls = [e for e in events if e["type"] == "tool_call"]
        names = [c["name"] for c in calls]
        self.assertEqual(names,
                         ["search_notes", "search_notes", "calc",
                          "write_note", "finish"])

    def test_tool_results_present(self):
        events = self.run_events()
        results = [e for e in events if e["type"] == "tool_result"]
        # The calc result should carry the computed number.
        calc_results = [r for r in results if "35000" in r["result"]]
        self.assertTrue(calc_results)

    def test_finish_stops_loop(self):
        # Add extra replies after finish; loop must stop at finish anyway.
        replies = CANNED + [
            '{"thought":"extra","tool":"list_notes","args":{}}',
        ]
        events = self.run_events(replies)
        # finish is the last tool_call; no list_notes after it.
        calls = [e["name"] for e in events if e["type"] == "tool_call"]
        self.assertEqual(calls[-1], "finish")
        self.assertNotIn("list_notes", calls)

    def test_bad_json_emits_recovering_error(self):
        replies = [
            "I will search the notes now, no JSON here.",
            '{"thought":"ok now","tool":"finish","args":{"answer":"recovered"}}',
        ]
        events = self.run_events(replies)
        errors = [e for e in events if e["type"] == "error"]
        self.assertTrue(errors)
        self.assertTrue(errors[0]["recovering"])
        self.assertEqual(events[-1]["type"], "run_end")
        self.assertEqual(events[-1]["answer"], "recovered")

    def test_thought_deltas_emitted(self):
        events = self.run_events()
        deltas = [e for e in events if e["type"] == "thought_delta"]
        self.assertTrue(deltas)
        joined = "".join(d["text"] for d in deltas)
        self.assertIn("find", joined)

    def test_plan_updates_and_completion(self):
        events = self.run_events()
        plans = [e for e in events if e["type"] == "plan_update"]
        self.assertTrue(plans)
        final_items = plans[-1]["items"]
        self.assertTrue(all(i["status"] == "done" for i in final_items))

    def test_max_iters_cap(self):
        # An LLM that never finishes -> loop must stop at max_iters cleanly.
        never = ['{"thought":"loop","tool":"list_notes","args":{}}'] * 20
        events = self.run_events(never, max_iters=4)
        end = events[-1]
        self.assertEqual(end["type"], "run_end")
        self.assertFalse(end["ok"])
        self.assertEqual(end["iters"], 4)

    def test_token_stats_present(self):
        events = self.run_events()
        toks = [e for e in events if e["type"] == "token_stat"]
        self.assertTrue(toks)
        self.assertGreater(toks[-1]["total"], 0)

    def test_all_event_types_have_type_field(self):
        events = self.run_events()
        self.assertTrue(all("type" in e for e in events))


class TestParseToolCall(unittest.TestCase):
    def test_plain_json(self):
        t, name, args = harness.parse_tool_call(
            '{"thought":"x","tool":"calc","args":{"expression":"1+1"}}')
        self.assertEqual(name, "calc")
        self.assertEqual(args["expression"], "1+1")

    def test_fenced_json(self):
        text = '```json\n{"tool":"finish","args":{"answer":"done"}}\n```'
        _, name, args = harness.parse_tool_call(text)
        self.assertEqual(name, "finish")

    def test_json_with_surrounding_text(self):
        text = 'Sure! {"tool":"list_notes","args":{}} that is my call.'
        _, name, args = harness.parse_tool_call(text)
        self.assertEqual(name, "list_notes")

    def test_bad_json_raises(self):
        with self.assertRaises(ValueError):
            harness.parse_tool_call("no json at all here")

    def test_missing_tool_raises(self):
        with self.assertRaises(ValueError):
            harness.parse_tool_call('{"thought":"x"}')


if __name__ == "__main__":
    unittest.main()
