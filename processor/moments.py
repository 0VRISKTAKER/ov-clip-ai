"""Transcript-window candidate selection for OV CLIP AI.

Deterministic and dependency-free so selection can be tested without loading ASR.
"""
import re

HOOKS = ("wait", "what", "no way", "oh my", "bro", "insane", "crazy",
         "because", "the truth", "you won't", "listen", "watch this")
STYLE_SIGNALS = {
    "funny": re.compile(r"\b(laugh|lol|funny|joke|hilarious|roast|bruh)\b", re.I),
    "story": re.compile(r"\b(one time|when i|then|because|after that|finally|happened)\b", re.I),
    "hype": re.compile(r"\b(no way|let's go|lets go|oh my|insane|unbelievable|wow|wait)\b", re.I),
    "educational": re.compile(r"\b(here's how|here is how|important|for example|step|tip|learn|remember)\b", re.I),
}


def _number(value, fallback=0.0):
    try:
        number = float(value)
        return number if number == number and abs(number) != float("inf") else fallback
    except (TypeError, ValueError):
        return fallback


def _overlap_ratio(a, b):
    intersection = max(0.0, min(a["end"], b["end"]) - max(a["start"], b["start"]))
    shorter = min(a["end"] - a["start"], b["end"] - b["start"])
    return intersection / shorter if shorter > 0 else 0.0


def rank_moments(segments, duration, clip_length, limit=5, scene_times=None, moment_types=None):
    """Return high-signal, bounded, non-duplicative windows from timestamped speech."""
    duration = max(0.0, _number(duration))
    clip_length = max(5.0, min(90.0, _number(clip_length, 60.0)))
    limit = max(1, min(10, int(_number(limit, 5))))
    if duration < 5 or not segments:
        return []

    valid = []
    for item in segments:
        start = max(0.0, _number(item.get("start")))
        end = min(duration, _number(item.get("end")))
        text = str(item.get("text", "")).strip()
        if text and end > start:
            valid.append({"start": start, "end": end, "text": text})
    if not valid:
        return []

    scene_times = sorted(_number(value, -1.0) for value in (scene_times or []))
    scene_times = [value for value in scene_times if 0 <= value <= duration]
    selected_types = {str(value).lower() for value in (moment_types or [])}
    active_styles = {name: pattern for name, pattern in STYLE_SIGNALS.items() if name in selected_types}
    candidates = []
    for anchor in valid:
        # Leave a little lead-in so a clip does not begin on the first syllable.
        start = max(0.0, anchor["start"] - min(3.0, clip_length * 0.1))
        end = min(duration, start + clip_length)
        if end - start < 5.0:
            start = max(0.0, end - clip_length)
        relevant = [
            item for item in valid
            if item["end"] > start and item["start"] < end
        ]
        text = " ".join(item["text"] for item in relevant).strip()
        words = re.findall(r"\b[\w']+\b", text)
        if len(words) < 6:
            continue

        # Merge speech intervals before measuring coverage; overlapping ASR chunks
        # must not inflate the score beyond the actual clip duration.
        intervals = sorted(
            (max(start, item["start"]), min(end, item["end"]))
            for item in relevant
        )
        covered = 0.0
        if intervals:
            left, right = intervals[0]
            for next_left, next_right in intervals[1:]:
                if next_left <= right:
                    right = max(right, next_right)
                else:
                    covered += right - left
                    left, right = next_left, next_right
            covered += right - left
        density = min(1.0, covered / max(1.0, end - start))

        lowered = text.lower()
        hook_count = sum(1 for hook in HOOKS if hook in lowered)
        score = 30 + min(25, len(words) * 0.35) + density * 15
        score += min(24, hook_count * 4)
        score += 6 if "?" in text or "!" in text else 0
        style_hits = [name for name, pattern in active_styles.items() if pattern.search(text)]
        score += min(16, len(style_hits) * 8)
        # Coarse scene changes add a bounded visual-interest signal.
        scene_count = sum(1 for stamp in scene_times if start < stamp < end)
        score += min(8.0, scene_count * 1.5)
        score = round(min(100.0, score), 1)
        candidates.append({
            "start": round(start, 2),
            "end": round(end, 2),
            "score": score,
            "title": text[:90],
            "reason": ("Speech coverage and transcript hook signals" + (f"; {scene_count} visual scene changes" if scene_count else "") + "; human review recommended."),
            "sceneChanges": scene_count,
            "matchedMomentTypes": style_hits,
            "transcript": text,
        })

    candidates.sort(key=lambda item: item["score"], reverse=True)
    selected = []
    for candidate in candidates:
        # Reject substantially overlapping clips, not merely nearby start times.
        if all(_overlap_ratio(candidate, existing) < 0.55 for existing in selected):
            selected.append(candidate)
        if len(selected) >= limit:
            break
    return sorted(selected, key=lambda item: item["start"])
