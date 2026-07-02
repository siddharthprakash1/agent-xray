import json
import os
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer

from . import _ctx  # noqa: F401
import server as server_mod


class TestServerStreamReplay(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Bind an ephemeral port to avoid clashing with a running instance.
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server_mod.Handler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def _get(self, path, timeout=30):
        url = "http://127.0.0.1:%d%s" % (self.port, path)
        return urllib.request.urlopen(url, timeout=timeout)

    def test_health(self):
        resp = self._get("/healthz")
        self.assertEqual(resp.status, 200)
        doc = json.loads(resp.read().decode())
        self.assertTrue(doc["ok"])

    def test_index_served(self):
        resp = self._get("/")
        self.assertEqual(resp.status, 200)
        body = resp.read().decode()
        self.assertIn("Agent X-Ray", body)

    def test_stream_replay_sequence(self):
        # Speed=0 so the server streams events without cadence delays. An SSE
        # connection stays open after the events, so read line-by-line and stop
        # at run_end rather than blocking on EOF that never comes.
        resp = self._get("/stream?mode=replay&task=demo&speed=0")
        self.assertEqual(resp.headers.get("Content-Type"), "text/event-stream")

        events = []
        for raw in resp:
            line = raw.decode().strip()
            if line.startswith("data: "):
                e = json.loads(line[len("data: "):])
                events.append(e)
                if e.get("type") == "run_end":
                    break
        resp.close()

        self.assertTrue(events, "no SSE events received")
        types = [e["type"] for e in events]
        self.assertEqual(types[0], "run_start")
        self.assertEqual(types[-1], "run_end")
        self.assertIn("compaction", types)
        self.assertIn("tool_call", types)
        # Every event carries a type.
        self.assertTrue(all("type" in e for e in events))


if __name__ == "__main__":
    unittest.main()
