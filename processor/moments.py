"""Transcript-window candidate selection for OV CLIP AI.

This module deliberately keeps selection deterministic and dependency-free so
it can be tested without loading the speech-recognition model.
"""
import re

HOOKS = ("wait", "what", "no way", "oh my", "bro", "insane", "crazy",
         "because", "the truth", "you won't", "listen", "watch this")


def rank_moments(segments, duration, clip_length, limit=5):
    """Return diverse, bounded clip windows scored from timestamped speech."""
    duration = max(0.0, float(duration))
    clip_length = max(5.0, min(90.0, float(clip_length)))
    candidates = []

    for anchor in segments:
        anchor_start = max(0.0, float(anchor.get("start", 0.0)) - 3.0)
        if anchor_start >= duration:
            continue
        start = anchor_start
        end = min(duration, start + clip_length)
        if end - start < 5.0:
            continue

        relevant = [
            item for item in segments
            if float(item.get("end", 0.0)) > start
            and float(item.get("start", 0.0)) < end
        ]
        text = " ".join(str(item.get("text", "")).strip() for item in relevant).strip()
        words = re.findall(r"\b[\w']+\b", text)
        if len(words) < 6:
            continue

        lowered = text.lower()
        speech_seconds = sum(
            max(0.0, min(end, float(item.get("end", 0.0)))
                - max(start, float(item.get("start", 0.0))))
            for item in relevant
        )
        density = min(1.0, speech_seconds / max(1.0, end - start))
        score = 30 + min(25, len(words) * 0.35) + density * 15
        score += min(24, sum(1 for hook in HOOKS if hook in lowered) * 4)
        score += 6 if "?" in text or "!" in text else 0
        score = round(min(100.0, score), 1)

        candidates.append({
            "start": round(start, 2),
            "end": round(end, 2),
            "score": score,
            "title": text[:90],
            "reason": "Speech density and transcript hook signals; human review recommended.",
            "transcript": text,
        })

    candidates.sort(key=lambda item: item["score"], reverse=True)
    selected = []
    for candidate in candidates:
        if all(
            abs(candidate["start"] - existing["start"]) >= clip_length * 0.65
            for existing in selected
        ):
            selected.append(candidate)
        if len(selected) >= max(1, min(10, int(limit))):
            break
    return sorted(selected, key=lambda item: item["start"])
