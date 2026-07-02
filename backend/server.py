"""server.py — stdlib HTTP server: static site + SSE event stream.

Routes:
  GET /                    serve web/dist/index.html (or a placeholder if unbuilt)
  GET /<static>            serve files from ../web/dist with correct MIME
  GET /stream?mode=&task=  text/event-stream of contract events
       mode=replay (DEFAULT): replay traces/<task>.trace.json (falls back to demo)
       mode=live: run harness.py against Ollama (falls back to replay if down)

Port: int(os.environ.get("AGENT_XRAY_PORT", "47627")).
Flushes after every SSE event.

Stdlib only.
"""

import json
import os
import posixpath
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
WEB_DIST = os.path.normpath(os.path.join(BASE_DIR, "..", "web", "dist"))
TRACES_DIR = os.path.join(BASE_DIR, "traces")

# Make sibling backend modules importable regardless of CWD.
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

import trace as trace_mod  # noqa: E402

PORT = int(os.environ.get("AGENT_XRAY_PORT", "47627"))

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".map": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".webmanifest": "application/manifest+json",
}

PLACEHOLDER_HTML = b"""<!doctype html>
<meta charset="utf-8">
<title>Agent X-Ray</title>
<style>
  body{background:#0A0A0F;color:#EDECF2;font-family:system-ui,sans-serif;
       display:flex;min-height:100vh;align-items:center;justify-content:center;
       margin:0;text-align:center}
  .card{max-width:640px;padding:2rem}
  code{background:rgba(255,255,255,.06);padding:.15em .4em;border-radius:6px}
  a{color:#22D3EE}
  h1{background:linear-gradient(90deg,#7C5CFF,#22D3EE);-webkit-background-clip:text;
     background-clip:text;color:transparent}
</style>
<div class="card">
  <h1>Agent X-Ray</h1>
  <p>Frontend not built yet.</p>
  <p>Build the web app to <code>web/dist</code>, or watch the raw event stream:</p>
  <p><a href="/stream?mode=replay">/stream?mode=replay</a></p>
</div>
"""


def _content_type(path):
    _, ext = posixpath.splitext(path)
    return MIME_TYPES.get(ext.lower(), "application/octet-stream")


def _safe_join(root, url_path):
    """Resolve a URL path under root, preventing directory traversal."""
    url_path = url_path.split("?", 1)[0].split("#", 1)[0]
    url_path = urllib.parse.unquote(url_path)
    parts = [p for p in url_path.split("/") if p not in ("", ".", "..")]
    full = os.path.normpath(os.path.join(root, *parts))
    if not (full == root or full.startswith(root + os.sep)):
        return None
    return full


def trace_path_for(task):
    """Resolve the trace file for a task id, falling back to demo.trace.json."""
    if task:
        # Sanitize to a bare filename.
        task = os.path.basename(task)
        candidate = os.path.join(TRACES_DIR, "%s.trace.json" % task)
        if os.path.isfile(candidate):
            return candidate
    for name in ("demo.trace.json", "revpp.trace.json"):
        candidate = os.path.join(TRACES_DIR, name)
        if os.path.isfile(candidate):
            return candidate
    return None


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "AgentXRay/1.0"

    def log_message(self, fmt, *args):  # keep logs terse
        sys.stderr.write("[server] " + (fmt % args) + "\n")

    # -- routing -----------------------------------------------------------

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        route = parsed.path
        if route == "/stream":
            self.handle_stream(urllib.parse.parse_qs(parsed.query))
            return
        if route in ("/healthz", "/api/health"):
            self.send_json(200, {"ok": True, "port": PORT})
            return
        self.handle_static(route)

    # -- static ------------------------------------------------------------

    def handle_static(self, route):
        if route == "/" or route == "":
            self.serve_index()
            return

        target = _safe_join(WEB_DIST, route)
        if target and os.path.isfile(target):
            self.send_file(target)
            return

        # SPA fallback: unknown non-asset route -> index (or placeholder).
        if "." not in posixpath.basename(route):
            self.serve_index()
            return

        self.send_error(404, "Not found")

    def serve_index(self):
        index = os.path.join(WEB_DIST, "index.html")
        if os.path.isfile(index):
            self.send_file(index)
        else:
            self.send_bytes(200, "text/html; charset=utf-8", PLACEHOLDER_HTML)

    def send_file(self, path):
        try:
            with open(path, "rb") as f:
                body = f.read()
        except OSError:
            self.send_error(404, "Not found")
            return
        self.send_bytes(200, _content_type(path), body)

    def send_bytes(self, status, content_type, body):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def send_json(self, status, obj):
        self.send_bytes(status, "application/json; charset=utf-8",
                        json.dumps(obj).encode("utf-8"))

    # -- SSE ---------------------------------------------------------------

    def _sse_send(self, event):
        line = "data: " + json.dumps(event) + "\n\n"
        self.wfile.write(line.encode("utf-8"))
        self.wfile.flush()

    def handle_stream(self, qs):
        mode = (qs.get("mode", ["replay"])[0] or "replay").lower()
        task = qs.get("task", ["revpp"])[0] or "revpp"
        speed = qs.get("speed", ["1.0"])[0]
        try:
            speed = float(speed)
        except (TypeError, ValueError):
            speed = 1.0

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        try:
            if mode == "live":
                self._stream_live(task, speed)
            else:
                self._stream_replay(task, speed)
        except (BrokenPipeError, ConnectionResetError):
            self.log_message("client disconnected from /stream")
        except Exception as e:  # noqa: BLE001 — never crash the server on a stream
            try:
                self._sse_send({"type": "error", "where": "server",
                                "message": str(e), "recovering": False})
            except Exception:
                pass

    def _stream_replay(self, task, speed):
        path = trace_path_for(task)
        if not path:
            self._sse_send({"type": "error", "where": "server",
                            "message": "no trace file found", "recovering": False})
            return
        trace_mod.replay(path, self._sse_send, speed=speed)

    def _stream_live(self, task, speed):
        # Import lazily so replay-only deployments never need Ollama modules loaded.
        try:
            import llm as llm_mod
            import harness as harness_mod
        except Exception as e:  # noqa: BLE001
            self._sse_send({"type": "error", "where": "server",
                            "message": "live modules unavailable: %s" % e,
                            "recovering": True})
            self._stream_replay(task, speed)
            return

        if not llm_mod.is_available():
            # Ollama down/slow -> fall back to replay so a demo never dies.
            self._sse_send({"type": "error", "where": "server",
                            "message": "Ollama unavailable; falling back to replay",
                            "recovering": True})
            self._stream_replay(task, speed)
            return

        client = llm_mod.LLM()
        summarizer = _make_llm_summarizer(client)
        for ev in harness_mod.run(task=task, llm=client, mode="live",
                                  summarizer=summarizer):
            self._sse_send(ev)


def _make_llm_summarizer(client):
    """Return a summarizer(turns)->str that uses the LLM; falls back on error."""
    import contextwin as cw

    def summarize(turns):
        try:
            joined = "\n".join("%s: %s" % (t.get("role"), t.get("content", ""))
                               for t in turns)[:4000]
            msgs = [
                {"role": "system", "content": "Summarize the following agent "
                 "context into 2-3 terse sentences, preserving any numbers, "
                 "facts, and decisions. Output only the summary."},
                {"role": "user", "content": joined},
            ]
            reply = client.chat(msgs, max_tokens=160)
            text = (reply.get("text") or "").strip()
            if text:
                return "[compacted summary] " + text
        except Exception:
            pass
        return cw._default_summarizer(turns)

    return summarize


def main():
    os.chdir(BASE_DIR)
    httpd = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    sys.stderr.write("Agent X-Ray backend on http://localhost:%d "
                     "(default mode=replay)\n" % PORT)
    sys.stderr.write("  stream: http://localhost:%d/stream?mode=replay\n" % PORT)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
