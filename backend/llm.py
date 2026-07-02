"""llm.py — OpenAI-compatible client over stdlib urllib to a local Ollama.

Talks to an OpenAI-compatible endpoint (Ollama's `/v1`). Auto-detects a small
local *chat* model (prefers qwen2.5:7b, then llama3.2 / qwen2.5 family), skipping
embedding models and `:cloud` models. Non-streaming chat call returns text plus
token counts.

Stdlib only. The client is injectable/monkeypatchable so tests never touch Ollama.

Environment:
  OPENAI_BASE_URL  default http://localhost:11434/v1
  OPENAI_API_KEY   optional (Ollama ignores it, but we send it if present)
  AGENT_XRAY_MODEL override model auto-detection
"""

import json
import os
import urllib.request
import urllib.error

DEFAULT_BASE_URL = "http://localhost:11434/v1"

# Preference order for chat models (substring match against model names).
_CHAT_PREFERENCE = ["qwen2.5:7b", "llama3.2", "qwen2.5", "mistral", "llama3", "gemma"]

# Tokens we never want as a chat model.
_EMBED_MARKERS = ("embed", "embedding", "bge", "minilm", "nomic", "mxbai")


def _base_url():
    return os.environ.get("OPENAI_BASE_URL", DEFAULT_BASE_URL).rstrip("/")


def _api_key():
    return os.environ.get("OPENAI_API_KEY", "ollama")


def _headers():
    h = {"Content-Type": "application/json"}
    key = _api_key()
    if key:
        h["Authorization"] = "Bearer " + key
    return h


def _http_json(method, url, payload=None, timeout=120):
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=_headers(), method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
    return json.loads(raw)


def is_embedding_model(name):
    n = name.lower()
    return any(m in n for m in _EMBED_MARKERS)


def is_cloud_model(name):
    return name.lower().endswith(":cloud") or ":cloud" in name.lower()


def list_models(timeout=10):
    """Return the list of model ids exposed by the endpoint."""
    url = _base_url() + "/models"
    doc = _http_json("GET", url, timeout=timeout)
    out = []
    for m in doc.get("data", []):
        mid = m.get("id") or m.get("name")
        if mid:
            out.append(mid)
    return out


def detect_model(timeout=10):
    """Pick a small local chat model.

    Honors AGENT_XRAY_MODEL if set. Otherwise queries the endpoint, filters out
    embedding + cloud models, and returns the best match by _CHAT_PREFERENCE.
    Raises RuntimeError if no usable chat model is found.
    """
    override = os.environ.get("AGENT_XRAY_MODEL")
    if override:
        return override

    models = [m for m in list_models(timeout=timeout)
              if not is_embedding_model(m) and not is_cloud_model(m)]
    if not models:
        raise RuntimeError("no usable local chat model found on " + _base_url())

    for pref in _CHAT_PREFERENCE:
        for m in models:
            if pref in m.lower():
                return m
    # Fall back to the first non-embedding, non-cloud model.
    return models[0]


def estimate_tokens(text):
    """Rough token estimate: ~4 chars/token, min 1 for non-empty text."""
    if not text:
        return 0
    return max(1, len(text) // 4)


class LLM:
    """OpenAI-compatible chat client.

    Monkeypatch `chat` (or subclass) in tests to avoid network access.
    """

    def __init__(self, model=None, base_url=None, timeout=120):
        self.base_url = (base_url or _base_url()).rstrip("/")
        self.timeout = timeout
        self.model = model  # lazily detected on first use if None

    def ensure_model(self):
        if not self.model:
            self.model = detect_model(timeout=min(self.timeout, 15))
        return self.model

    def chat(self, messages, temperature=0.2, max_tokens=512, stop=None):
        """Non-streaming chat completion.

        Returns a dict: {text, prompt_tokens, completion_tokens, total_tokens, model}.
        Token counts come from the API usage block when present, else estimated.
        """
        model = self.ensure_model()
        url = self.base_url + "/chat/completions"
        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": False,
        }
        if stop:
            payload["stop"] = stop

        doc = _http_json("POST", url, payload, timeout=self.timeout)

        choices = doc.get("choices") or [{}]
        msg = choices[0].get("message", {}) if choices else {}
        text = msg.get("content", "") or ""

        usage = doc.get("usage") or {}
        prompt = usage.get("prompt_tokens")
        completion = usage.get("completion_tokens")
        if prompt is None:
            prompt = estimate_tokens(" ".join(m.get("content", "") for m in messages))
        if completion is None:
            completion = estimate_tokens(text)
        total = usage.get("total_tokens") or (prompt + completion)

        return {
            "text": text,
            "prompt_tokens": int(prompt),
            "completion_tokens": int(completion),
            "total_tokens": int(total),
            "model": model,
        }


def is_available(timeout=3):
    """True if the endpoint responds with at least one usable chat model."""
    try:
        models = [m for m in list_models(timeout=timeout)
                  if not is_embedding_model(m) and not is_cloud_model(m)]
        return bool(models)
    except Exception:
        return False


if __name__ == "__main__":
    if is_available():
        print("endpoint:", _base_url())
        print("chat models:", [m for m in list_models()
                                if not is_embedding_model(m) and not is_cloud_model(m)])
        print("detected:", detect_model())
    else:
        print("Ollama not available at", _base_url())
