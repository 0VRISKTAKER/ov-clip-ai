# OV CLIP AI API foundation

This is an orchestration API scaffold, not a deployed video processor. GitHub Pages remains the static iPhone PWA. This Worker provides authenticated upload/import/job APIs and queues work for a separate media processor.

## Required services

- Cloudflare Worker
- D1 database created from `schema.sql`
- R2 bucket named `ov-clip-ai-media`
- Queue named `ov-clip-ai-jobs`
- Private Worker secrets: `API_TOKEN`, `PROCESSOR_URL`, `PROCESSOR_TOKEN` and `PROCESSOR_CALLBACK_TOKEN`
- Optional `IMPORT_HOSTS`: comma-separated exact HTTPS hostnames that are explicitly permitted for direct media-file imports

## Setup

1. Create the D1 database, R2 bucket and Queue in Cloudflare.
2. Replace `REPLACE_WITH_D1_DATABASE_ID` in `wrangler.toml`.
3. Apply `schema.sql` to D1.
4. Set secrets with Wrangler: `wrangler secret put API_TOKEN`.
5. Deploy from this directory with Wrangler.
6. Configure the PWA with the Worker API URL and private user token only after a secure sign-in/secret-entry flow is added.

Do not put API tokens in committed files or public GitHub Pages source. The current PWA does not yet contain a secure account/login flow, so do not expose this Worker publicly or embed a long-lived secret in `app.js`.

## Import policy and limits

- Direct imports are limited to exact hostnames in `IMPORT_HOSTS`, HTTPS, non-redirecting responses, declared video content types and 100 MB.
- YouTube, Twitch and Kick watch-page URLs are not treated as direct media files. Their authenticated/platform-compliant ingestion adapters are not implemented here. Never bypass DRM, access controls, private VOD permissions, or platform restrictions.
- The Queue consumer submits jobs to `processor/`, a separately deployed CPU container using FFmpeg and faster-whisper. It transcribes, ranks transcript-derived candidates and renders MP4s. It is not a multimodal visual model and does not perform subject tracking.
- The current worker intentionally reports jobs as blocked if no processor is configured. It does not pretend to have generated clips.

## Security

Use a unique random API token, exact CORS origins, strict import host allowlists, short-lived upload credentials and per-user authorization before production. The single-token guard is a private prototype boundary, not a multi-user auth system. Add quotas, retention/deletion, malware scanning and audit logs before public launch.
