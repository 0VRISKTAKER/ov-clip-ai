# OV CLIP AI media processor

Containerized CPU processor using FFmpeg and faster-whisper. It downloads source media from private R2 storage, transcribes it with word timestamps, ranks transcript-derived candidate moments, renders up to five MP4 clips in the selected aspect ratio, uploads outputs to R2 and calls the Worker completion endpoint.

## Run

Copy .env.example to .env, fill the R2 credentials and callback secrets, then run `docker compose up --build`. Expose the service only behind HTTPS and a firewall or private network. Set the Worker's PROCESSOR_URL and PROCESSOR_TOKEN secrets to this service's private endpoint and matching token.

## Current quality boundary

This is the first real processing path, not OpusClip parity. Candidate ranking is transcript heuristic, not multimodal visual understanding. Vertical framing is center-crop, not face/speaker tracking. There are no animated captions, timeline editor, social publishing or platform-specific authenticated import adapters yet. CPU inference and video rendering can be slow and require persistent compute/storage. Do not run this publicly without authentication, rate limits, isolated job workers, disk quotas and monitoring.
