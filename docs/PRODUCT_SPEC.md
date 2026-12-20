# OV CLIP AI — Product requirements and acceptance plan

## Product goal

Build an iPhone-first clipping studio that reaches feature parity with the core creator workflow of leading AI clipping products. "Parity" means a working end-to-end capability, not a button or marketing label. Every feature must be validated on a real iPhone with real source media.

## Core workflow

1. Import creator-authorized video from upload, direct media URL, or supported authenticated source connector.
2. Analyze audio and video together: speech, scene changes, speakers, reactions, gameplay events, narrative context and complete thoughts.
3. Generate ranked clips with editable start/end points, hook/context/payoff rationale and confidence.
4. Edit each clip in a timeline: trim, split, reorder, crop, zoom, captions, text, overlays, audio and brand kit.
5. Render real MP4 outputs in 9:16, 1:1 and 16:9 with caption burn-in and safe zones.
6. Review, approve, export and optionally publish/schedule through supported official integrations.
7. Learn from creator approvals/rejections and reusable presets.

## Required feature groups

### Import and projects
- iPhone Photos/Files upload, resumable/chunked upload, progress and retry
- Creator-authorized YouTube/Twitch/Kick ingestion where official permissions and platform terms permit
- Direct MP4/MOV/WebM import from allowlisted CORS-accessible hosts
- Project library, source metadata, duplicate detection and deletion

### AI understanding
- Timestamped speech transcription and speaker diarization
- Visual scene/event analysis, face/speaker tracking where consent and source conditions allow
- Semantic moment discovery: hooks, punchlines, reactions, stories, tips, climaxes and complete thoughts
- Candidate scoring with explanation and adjustable creator preferences
- No unsupported "virality guarantee"

### Editing and outputs
- Multi-track timeline, frame-accurate trim/split
- Animated word-level captions, editable text, themes, fonts and safe areas
- Smart 9:16/1:1/16:9 reframing, subject tracking and manual focal-point override
- Audio normalization, noise reduction, music/ducking controls and silence/filler removal
- Templates, logos, colors and brand kits
- MP4 export, selectable quality, export queue and reliable iOS Save to Photos handoff

### Publishing and automation
- Batch projects, reusable presets, approval gates and job history
- Official platform integrations with OAuth, publishing permissions and revocation
- Retryable jobs, clear failure reasons, cancellation and retention controls

## Non-negotiable quality gates

- A YouTube/Twitch/Kick watch URL must never be represented as supported until a real authorized source adapter has passed end-to-end tests.
- No generated clip may be shown as ready until a playable MP4 has been rendered and validated.
- Every clip must preserve source timing and have editable boundaries.
- Captions must be editable and synchronized; a transcript-only paragraph is not caption parity.
- Reframing must track the relevant speaker/subject when supported, with manual override.
- Processing must survive app backgrounding by moving long-running work to the backend.
- Uploads and jobs must show real progress, retries, cancellation and actionable errors.
- Test on current and older supported iPhones, not only desktop browsers.

## Delivery phases

1. Foundation: API, secure identity, project/job model, object storage, queue, worker processor contract, observability.
2. Import: reliable resumable upload, direct file import, source adapters and clear unsupported-source handling.
3. Intelligence: audio/video analysis, speaker/event timelines, semantic ranking and feedback.
4. Editor: timeline, captions, reframing, brand kit and preview.
5. Rendering: server-side render queue, output validation, export delivery.
6. Publishing: OAuth connectors, scheduling, analytics and automation.

## Current honest baseline

The existing static PWA branch has a local Whisper/FFmpeg prototype and heuristic transcript ranking. It is not yet an Opus-level editor or cloud processing platform. The API files in `worker/` are an orchestration scaffold; the external media processor, secure user authentication, platform connectors and production editor are still required.
