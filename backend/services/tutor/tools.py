"""
Teaching tools of a lesson part: what the student can play, compare, run and try.

The lesson's text keeps its one picture (visuals.py). Its tools are written by a
second model call once the lesson exists, so the lesson is never slower or worse
for them, and lessons written before tools existed get theirs the first time a
student opens them. Kept with the lesson in the shared cache: each file pays once.

  diagram   a flow of data or messages, played edge by edge with a line on each
  steps     a state that changes, step by step
  terminal  commands run one at a time: what is typed, what comes out, why
  code      a program walked through line by line
  table     two to four things compared on the points that matter
  chart     a few numbers as bars (only numbers the lecture gives)
  try       a problem to solve before its solution is shown

The model draws nothing and writes no HTML: it describes, code validates here,
the app draws. A second model call that did not write them checks every tool;
one with a mistake is dropped, and only what the pages support is labelled
«من محاضرتك». If the check cannot run, nothing is shown and it is tried again.

  tutor_cache/{fileHash}/lessons/{topicId}.tools = {"v": 1, "segments": {"0": [tool…]}}
"""

from __future__ import annotations

import datetime as dt
import json
import logging
import re
from typing import Any

from common.log_text import one_line
from config import get_settings
from services.tutor import ai, prompts, schemas, store, visuals
from services.tutor.questions import clip

logger = logging.getLogger(__name__)

VERSION = 1
KINDS = ("diagram", "steps", "terminal", "code", "table", "chart", "try")
PER_SEGMENT = 3
ROLES = schemas.PART_ROLES
# A session or a problem is made up to practise on, even when it uses the lecture's
# own commands: it is never labelled as coming from the file.
MADE_UP = ("terminal", "try")

_day = {"day": "", "count": 0}
# lessons whose tools failed in this process: tried again another day, not on every visit
_failed: dict[str, int] = {}
MAX_FAILURES = 2


def _line(text: Any, n: int) -> str:
    return clip(re.sub(r"\s+", " ", str(text or "")).strip(), n)


def _block(text: Any, n: int) -> str:
    """Several lines kept as they are, leading spaces too: code, a command's output."""
    return str(text or "").replace("\r\n", "\n").strip("\n")[:n].rstrip()


def _list(v: Any) -> list:
    return v if isinstance(v, list) else []


# ── validation: the stored, trusted form of one tool (or None) ────


def _diagram(raw: dict) -> dict | None:
    v = visuals.normalize_visual({**raw, "kind": "diagram"}, set(), [0])
    if not v or len(v["diagram"]["edges"]) < 2:
        return None
    story = [_line(s, 180) for s in _list(raw.get("story"))]
    # one line per edge, in order; a story that does not match would explain the wrong arrow
    return {"diagram": v["diagram"], "story": story if len(story) == len(v["diagram"]["edges"]) and len(_list(raw.get("edges"))) == len(story) else []}


def _steps(raw: dict) -> dict | None:
    v = visuals.normalize_visual({**raw, "kind": "steps"}, set(), [0])
    return {"layout": v["layout"], "steps": v["steps"]} if v and len(v["steps"]) >= 3 else None


def _terminal(raw: dict) -> dict | None:
    runs = []
    for r in _list(raw.get("runs"))[:8]:
        command = _block(r.get("command"), 300) if isinstance(r, dict) else ""
        if command:
            runs.append({"command": re.sub(r"^\$\s*", "", command), "output": _block(r.get("output"), 900), "note": _line(r.get("note"), 240)})
    return {"runs": runs} if len(runs) >= 2 else None


_LINES = re.compile(r"^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*\|\s*(.+)$", re.S)


def _code(raw: dict) -> dict | None:
    code = _block(raw.get("code"), 2400)
    total = len(code.split("\n")) if code else 0
    notes = []
    for n in _list(raw.get("notes"))[:12]:
        m = _LINES.match(str(n))
        if not m:
            continue
        a, b = int(m.group(1)), int(m.group(2) or m.group(1))
        if 1 <= a <= b <= total:
            notes.append({"from": a, "to": b, "text": _line(m.group(3), 280)})
    if not 2 <= total <= 40 or len(notes) < 2:
        return None
    return {"code": code, "language": re.sub(r"[^\w+#-]", "", str(raw.get("language") or ""))[:20].lower(), "notes": notes}


def _table(raw: dict) -> dict | None:
    columns = [_line(c, 60) for c in _list(raw.get("columns"))][:4]
    rows = []
    for r in _list(raw.get("rows"))[:8]:
        cells = [_line(c, 160) for c in str(r).split("||")]
        if len(cells) == len(columns) and all(cells):
            rows.append({"cells": cells})  # maps, not lists: Firestore refuses a list inside a list
    return {"columns": columns, "rows": rows} if len(columns) >= 2 and len(rows) >= 2 else None


def _chart(raw: dict) -> dict | None:
    bars = []
    for b in _list(raw.get("bars"))[:8]:
        label, sep, value = str(b).rpartition("|")
        try:
            number = float(value.strip().replace(",", ""))
        except ValueError:
            continue
        if sep and _line(label, 40) and 0 <= number < 1e12:
            bars.append({"label": _line(label, 40), "value": number})
    return {"bars": bars, "unit": _line(raw.get("unit"), 20)} if len(bars) >= 2 and any(b["value"] for b in bars) else None


def _try(raw: dict) -> dict | None:
    question, solution = _block(raw.get("question"), 1200), _block(raw.get("solution"), 2000)
    if len(question) < 15 or len(solution) < 10:
        return None
    return {"question": question, "hint": _line(raw.get("hint"), 300), "solution": solution}


_BODY = {"diagram": _diagram, "steps": _steps, "terminal": _terminal, "code": _code, "table": _table, "chart": _chart, "try": _try}


def normalize_tool(raw: Any) -> dict | None:
    if not isinstance(raw, dict) or raw.get("kind") not in KINDS:
        return None
    body = _BODY[raw["kind"]](raw)
    title = _line(raw.get("title"), 90)
    if not body or not title:
        return None
    # "added" until the check finds it in the pages
    return {"kind": raw["kind"], "title": title, "after": raw.get("after") if raw.get("after") in ROLES else "", "origin": "added", **body}


def normalize_tools(raw: Any, n_segments: int) -> dict[int, list[dict]]:
    out: dict[int, list[dict]] = {}
    for s in _list(raw.get("segments") if isinstance(raw, dict) else None):
        try:
            i = int(s.get("index"))
        except (AttributeError, TypeError, ValueError):
            continue
        if not 0 <= i < n_segments or i in out:
            continue
        kept: list[dict] = []
        for t in _list(s.get("tools")):
            tool = normalize_tool(t)
            # two of a kind in one part is repetition, not depth
            if tool and all(k["kind"] != tool["kind"] for k in kept):
                kept.append(tool)
        if kept:
            out[i] = kept[:PER_SEGMENT]
    return out


# ── writing and checking them ─────────────────────────────────────


def _segment_text(i: int, s: dict) -> str:
    v = s.get("visual") or {}
    has = f"{v['kind']}: {v.get('caption', '')}" if v.get("kind") else "none"
    return f"=== PART {i} — {s['title']} ===\nroles: {', '.join(p['role'] for p in s.get('parts') or []) or 'idea'}\nexisting picture: {has}\n{s['markdown'][:3500]}"


async def write_tools(ctx, topic: dict, lesson: dict) -> dict[str, list[dict]]:
    """Every part's tools, written and then checked. Raises when either call
    fails, so nothing unchecked is ever saved."""
    segments = lesson["segments"]
    pages = ctx.topic_pages_text(topic)
    raw = await ai.ask_json(
        prompts.TOOLS.format(lecture=ctx.lecture.get("title", ""), title=topic["title"], pages=pages, last=len(segments) - 1),
        "\n\n".join(_segment_text(i, s) for i, s in enumerate(segments)),
        schema=schemas.TOOLS,
        kind="tools",
        temperature=0.4,
        max_tokens=24000,
        timeout=180.0,
    )
    tools = normalize_tools(raw, len(segments))
    flat = [(i, t) for i, ts in sorted(tools.items()) for t in ts]
    if not flat:
        return {}
    listing = "\n\n".join(f"[{k + 1}] (part {i}: {segments[i]['title']})\n{json.dumps({x: y for x, y in t.items() if x not in ('after', 'origin')}, ensure_ascii=False)}" for k, (i, t) in enumerate(flat))
    got = await ai.ask_json(prompts.CHECK_TOOLS.format(pages=pages), listing, schema=schemas.CHECK_TOOLS, kind="tools_check", temperature=0.0, max_tokens=12000, timeout=120.0)
    verdicts: dict[int, dict] = {}
    for v in _list(got.get("tools") if isinstance(got, dict) else None):
        try:
            verdicts[int(v.get("index")) - 1] = v
        except (AttributeError, TypeError, ValueError):
            continue
    out: dict[str, list[dict]] = {}
    for k, (i, t) in enumerate(flat):
        v = verdicts.get(k) or {}
        if v.get("correct") is not True:  # wrong, or not checked
            logger.info("[tools] dropped %s in %s: %s", t["kind"], topic["id"], one_line(str(v.get("problem") or "not checked"))[:160])
            continue
        if t["kind"] not in MADE_UP and v.get("in_pages") is True and len(str(v.get("evidence") or "").strip()) >= 8:
            t["origin"] = "lecture"
        out.setdefault(str(i), []).append(t)
    return out


def _budget_ok() -> bool:
    limit = get_settings().COURSE_TOOLS_PER_DAY
    today = dt.date.today().isoformat()
    if _day["day"] != today:
        _day.update(day=today, count=0)
        _failed.clear()
    if limit <= 0 or _day["count"] >= limit:
        return False
    _day["count"] += 1
    return True


def _has(lesson: dict) -> bool:
    return (lesson.get("tools") or {}).get("v") == VERSION


async def prepare_tools(ctx, tid: str, lesson: dict) -> None:
    key = f"{ctx.lecture['fileHash']}:{tid}"
    try:
        segments = await write_tools(ctx, ctx.topic(tid), lesson)
    except Exception:
        _failed[key] = _failed.get(key, 0) + 1
        raise
    tools = {"v": VERSION, "segments": segments}
    # merge: only `tools` is written, never the lesson or its questions
    store.merge_lesson(ctx.db, ctx.lecture["fileHash"], tid, {"tools": tools})
    lesson["tools"] = tools


def schedule_tools(ctx, tid: str, lesson: dict) -> bool:
    """Write a lesson's tools in the background, once. True while they are on the way."""
    key = f"{ctx.lecture['fileHash']}:{tid}"
    if _has(lesson) or not get_settings().COURSE_BACKGROUND:
        return False
    if visuals.is_running(f"tools:{key}"):
        return True
    if _failed.get(key, 0) >= MAX_FAILURES or not _budget_ok():
        return False
    return visuals.spawn(f"tools:{key}", prepare_tools(ctx.background(), tid, lesson))


def tools_of(ctx, tid: str, segment: int) -> dict:
    """What one lesson part shows: {"status": "ready"|"pending"|"none", "tools": […]}.
    The last part also brings the lesson's video, or what to search YouTube for."""
    lesson = ctx.lesson(tid) or {}
    total = len(lesson.get("segments") or [])
    if not 0 <= segment < total:
        return {"status": "none", "tools": []}
    if _has(lesson):
        out = {"status": "ready", "tools": (lesson["tools"].get("segments") or {}).get(str(segment)) or []}
    else:
        out = {"status": "pending" if schedule_tools(ctx, tid, lesson) else "none", "tools": []}
    if segment == total - 1:
        video = visuals.public_video(lesson)
        if video:
            out["video"] = video
        else:
            # a lesson opened before the key was set gets its video too
            visuals.schedule_video(ctx.db, ctx.lecture["fileHash"], tid, lesson, f"{ctx.topic(tid)['title']} — {ctx.lecture.get('title', '')}")
            out["searches"] = [str(q) for q in (lesson.get("video") or {}).get("queries") or []][:2]
    return out
