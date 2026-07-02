"""trace.py — record an event stream to JSON; replay it with a filmable cadence.

record(events, path)          write the event list to a JSON trace file.
load(path)                    read a trace file back to a list of events.
replay(path_or_events, emit,  re-emit events with small, director-friendly delays
       cadence=..., sleep=...) so beats land on camera. thought_delta is faster.

Replay must work with ZERO external deps — it only reads a JSON file and calls
`emit(event)` per event, optionally sleeping between them.

Stdlib only.
"""

import json
import os
import time


# Per-event-type delay (seconds) after emitting, tuned so beats land well on
# camera. thought_delta is fast (typewriter feel); hero beats get a longer hold.
DEFAULT_CADENCE = {
    "run_start": 0.60,
    "phase": 0.35,
    "thought_delta": 0.045,
    "plan_update": 0.45,
    "tool_call": 0.40,
    "tool_result": 0.55,
    "context_stat": 0.20,
    "compaction": 1.10,   # hero beat — hold it
    "token_stat": 0.15,
    "error": 0.70,        # let self-correction read
    "run_end": 0.80,
}

DEFAULT_DELAY = 0.30


def record(events, path):
    """Write the event list to `path` as JSON. Creates parent dirs. Returns path."""
    events = list(events)
    parent = os.path.dirname(os.path.abspath(path))
    if parent and not os.path.isdir(parent):
        os.makedirs(parent, exist_ok=True)
    doc = {
        "version": 1,
        "recorded_at": time.time(),
        "count": len(events),
        "events": events,
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=2)
    return path


def load(path):
    """Load events from a trace file. Accepts either {events:[...]} or a bare list."""
    with open(path, "r", encoding="utf-8") as f:
        doc = json.load(f)
    if isinstance(doc, list):
        return doc
    if isinstance(doc, dict) and "events" in doc:
        return list(doc["events"])
    raise ValueError("unrecognized trace format: %s" % path)


def replay(source, emit, cadence=None, sleep=time.sleep, speed=1.0):
    """Re-emit events from a trace file (path) or a list, with cadence delays.

    Args:
      source: a path to a trace JSON file, or a list of event dicts.
      emit: callback(event) invoked for each event, in order.
      cadence: dict of type->delay seconds (defaults to DEFAULT_CADENCE).
      sleep: sleep function (injectable; tests pass a no-op to run instantly).
      speed: multiplier on delays (>1 faster, <1 slower). 0 disables sleeping.

    Returns the list of events emitted.
    """
    if isinstance(source, (list, tuple)):
        events = list(source)
    else:
        events = load(source)

    cadence = cadence or DEFAULT_CADENCE

    for ev in events:
        emit(ev)
        if speed and speed > 0:
            delay = cadence.get(ev.get("type"), DEFAULT_DELAY) / speed
            if delay > 0:
                sleep(delay)
    return events


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1:
        for e in load(sys.argv[1]):
            print(json.dumps(e))
