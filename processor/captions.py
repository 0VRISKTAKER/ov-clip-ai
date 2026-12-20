"""ASS subtitle generation with word-by-word karaoke highlighting."""
from __future__ import annotations

import math
import re

def _ass_time(seconds: float) -> str:
    value = max(0, int(round(float(seconds) * 100)))
    hours, value = divmod(value, 360000)
    minutes, value = divmod(value, 6000)
    whole, centis = divmod(value, 100)
    return f"{hours}:{minutes:02d}:{whole:02d}.{centis:02d}"

def _safe_text(value: object) -> str:
    text = str(value or "").replace("\\", "").replace("{", "(").replace("}", ")")
    return re.sub(r"[\r\n]+", " ", text).strip()

def _karaoke(words: list[dict], clip_start: float, clip_end: float) -> tuple[float, float, str] | None:
    valid = []
    for word in words:
        try:
            start = max(clip_start, float(word.get("start", clip_start)))
            end = min(clip_end, float(word.get("end", start)))
        except (TypeError, ValueError):
            continue
        text = _safe_text(word.get("word", ""))
        if text and math.isfinite(start) and math.isfinite(end) and end > start:
            valid.append((start, end, text))
    if not valid:
        return None
    parts = []
    for start, end, text in valid:
        duration_cs = max(1, int(round((end - start) * 100)))
        parts.append(f"{{\\kf{duration_cs}}}{text}")
    return valid[0][0], valid[-1][1], " ".join(parts)

def build_ass_captions(segments: list[dict], clip_start: float, clip_end: float, ratio: str = "9:16",
                       caption_style: str = "bold", caption_position: str = "bottom") -> str:
    """Build aspect-aware ASS captions with selectable theme and safe-area placement."""
    width, height = (1080, 1080) if ratio == "1:1" else ((1280, 720) if ratio == "16:9" else (720, 1280))
    styles = {
        "bold": {"size": 56, "bold": -1, "outline": 5, "shadow": 1, "back": "&H64000000"},
        "classic": {"size": 46, "bold": 0, "outline": 3, "shadow": 0, "back": "&H64000000"},
        "minimal": {"size": 42, "bold": -1, "outline": 2, "shadow": 0, "back": "&H00000000"},
    }
    selected = styles.get(caption_style, styles["bold"])
    font_size = selected["size"] if ratio == "9:16" else (selected["size"] - 2 if ratio == "1:1" else selected["size"] - 12)
    positions = {"bottom": (2, 145 if ratio == "9:16" else (90 if ratio == "1:1" else 55)),
                 "center": (5, 0), "top": (8, 90 if ratio == "9:16" else 55)}
    alignment, margin_v = positions.get(caption_position, positions["bottom"])
    events = []
    for segment in segments or []:
        try:
            seg_start = float(segment.get("start", clip_start))
            seg_end = float(segment.get("end", seg_start))
        except (TypeError, ValueError):
            continue
        if seg_end <= clip_start or seg_start >= clip_end:
            continue
        words = segment.get("words") or []
        groups = [words[i:i + 5] for i in range(0, len(words), 5)] if words else []
        if groups:
            for group in groups:
                item = _karaoke(group, clip_start, clip_end)
                if item:
                    start, end, text = item
                    events.append((start, end, text))
        else:
            text = _safe_text(segment.get("text", ""))
            start, end = max(clip_start, seg_start), min(clip_end, seg_end)
            if text and end > start:
                duration_cs = max(1, int(round((end - start) * 100)))
                events.append((start, end, f"{{\\kf{duration_cs}}}{text}"))
    events.sort(key=lambda item: item[0])
    header = f"""[Script Info]
ScriptType: v4.00+
WrapStyle: 2
ScaledBorderAndShadow: yes
PlayResX: {width}
PlayResY: {height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,{font_size},&H00FFFFFF,&H0000FFFF,&H00000000,{selected['back']},{selected['bold']},0,0,0,100,100,0,0,1,{selected['outline']},{selected['shadow']},{alignment},48,48,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header.rstrip()]
    for start, end, text in events:
        lines.append(f"Dialogue: 0,{_ass_time(start - clip_start)},{_ass_time(end - clip_start)},Default,,0,0,0,,{text}")
    return "\n".join(lines) + "\n"
