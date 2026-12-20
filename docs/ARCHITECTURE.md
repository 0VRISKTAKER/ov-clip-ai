# OV CLIP AI technical architecture

## Runtime boundaries

- **iPhone PWA (GitHub Pages):** project UI, local preview, lightweight local inference, editing controls and export handoff.
- **API/orchestrator (Cloudflare Worker):** authenticated project/job APIs, upload intake, object metadata, job queue and status polling.
- **Media storage (R2):** source assets, proxies, thumbnails, caption files and rendered outputs with lifecycle policies.
- **Metadata (D1):** users, projects, assets, jobs, clip candidates, edits, export records and audit events.
- **Queue:** durable asynchronous job dispatch/retry.
- **Media processor (separate container service):** FFmpeg decode/render, scene detection, ASR, diarization, visual analysis, subject tracking and artifact validation. It must be independently deployable and horizontally scalable.

## Job lifecycle

`created → uploaded → queued → processing → reviewing → rendering → complete`

Terminal/exception states: `failed`, `cancelled`, `blocked`. All state transitions are persisted. The PWA polls job state while foregrounded; completed jobs remain available after Safari is closed.

## Processor contract (v1)

Queue message:
```json
{
  "jobId": "uuid",
  "objectKey": "uploads/object-id",
  "settings": {
    "clipLength": 60,
    "aspectRatio": "9:16",
    "language": "auto",
    "momentTypes": ["best-overall"]
  }
}
```

Processor responsibilities:
- Read source object from private storage using scoped credentials.
- Emit progress and stage updates.
- Produce transcript with word timestamps and optional speaker IDs.
- Produce scene/event timeline and ranked clip candidates with start/end, rationale and score.
- Render requested variants, captions and thumbnail.
- Validate output duration, codec, dimensions and playability.
- Store outputs privately and return object references, not public bucket URLs.

## Security and privacy

- Authentication and project-level authorization before all private APIs.
- Never embed server credentials in the static PWA.
- Use short-lived, scoped upload/download URLs.
- Exact CORS allowlist; validate file types, size, duration and media decode.
- SSRF-safe URL import allowlist; no arbitrary redirects or private-network targets.
- Respect source platform terms, creator ownership/authorization and access controls.
- Encrypt transport, minimize logs, define deletion and retention, and support project/source deletion.
