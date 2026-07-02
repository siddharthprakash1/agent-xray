import os
import tempfile
import unittest

from . import _ctx  # noqa: F401
import trace as trace_mod


SAMPLE_EVENTS = [
    {"type": "run_start", "task": "revpp", "mode": "replay", "model": "m",
     "max_ctx": 2000, "ts": 1.0},
    {"type": "phase", "phase": "think", "iter": 1},
    {"type": "thought_delta", "text": "hello "},
    {"type": "tool_call", "id": "c1", "name": "calc", "args": {"expression": "1+1"}},
    {"type": "tool_result", "id": "c1", "ok": True, "result": "1+1 = 2", "ms": 0},
    {"type": "compaction", "summarized_turns": 3, "before": 2100, "after": 900},
    {"type": "run_end", "ok": True, "answer": "2", "iters": 1,
     "total_tokens": 42, "ms": 10},
]


class TestTraceRoundTrip(unittest.TestCase):
    def test_record_and_load(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "t.trace.json")
            trace_mod.record(SAMPLE_EVENTS, path)
            self.assertTrue(os.path.isfile(path))
            loaded = trace_mod.load(path)
            self.assertEqual(loaded, SAMPLE_EVENTS)

    def test_replay_reemits_same_sequence(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "t.trace.json")
            trace_mod.record(SAMPLE_EVENTS, path)
            got = []
            # speed=0 disables sleeping so the test runs instantly.
            trace_mod.replay(path, got.append, speed=0)
            self.assertEqual(got, SAMPLE_EVENTS)

    def test_replay_from_list(self):
        got = []
        trace_mod.replay(SAMPLE_EVENTS, got.append, speed=0)
        self.assertEqual(got, SAMPLE_EVENTS)

    def test_replay_calls_sleep(self):
        slept = []
        trace_mod.replay(SAMPLE_EVENTS, lambda e: None,
                         sleep=slept.append, speed=1.0)
        # One sleep per event.
        self.assertEqual(len(slept), len(SAMPLE_EVENTS))
        # compaction should be held longer than a plain phase.
        self.assertGreater(max(slept), min(slept))

    def test_load_bare_list(self):
        import json
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "bare.json")
            with open(path, "w") as f:
                json.dump(SAMPLE_EVENTS, f)
            self.assertEqual(trace_mod.load(path), SAMPLE_EVENTS)


if __name__ == "__main__":
    unittest.main()
