# OV CLIP AI API foundation

This is an orchestration API scaffold, not a deployed video processor. GitHub Pages remains the static iPhone PWA. This Worker provides authenticated upload/import/job APIs and queues work for a separate media processor.

## Required services

- Cloudflare Worker
- D1 database created from `schema.sql`
- R2 bucket named `ov-clip-ai-media`
- Queue named `ov-clip-ai-jobs`
- Private Worker secrets: `API_TOKEN`, `PROCESSOR_URL`, `PROCESSOR_TOKEN` and `PROCESSOR_CALLBACK_TOKEN`. `API_TOKEN` remains server-side only and is never entered into the PWA.
- Optional `IMPORT_HOSTS`: comma-separated exact HTTPS hostnames or `*.example.com` suffix entries that are explicitly permitted for direct media-file imports

## Setup

1. Create the D1 database, R2 bucket and Queue in Cloudflare.
2. Replace `REPLACE_WITH_D1_DATABASE_ID` in `wrangler.toml`.
3. Apply `schema.sql` to D1.
4. Set secrets with Wrangler: `wrangler secret put API_TOKEN`.
5. Deploy from this directory with Wrangler.
6. The PWA obtains a random 30-day guest session automatically from `/api/session`; the session token is stored on the device and scoped to its own uploads and jobs. No manual API token entry is required.

Do not put API tokens in committed files or public GitHub Pages source. The current PWA does not yet contain a secure account/login flow, so do not expose this Worker publicly or embed a long-lived secret in `app.js`.

## Import policy and limits

- Direct imports are fetched server-side and limited to exact or explicitly wildcarded hostnames in `IMPORT_HOSTS`, HTTPS, non-redirecting responses, declared video content types and 150 GiB. `IMPORT_HOSTS` is prefilled in `wrangler.toml` for selected public file hosts; add other trusted hosts explicitly. An empty list disables direct imports.
- YouTube, Twitch and Kick watch-page URLs are not treated as direct media files. Their authenticated/platform-compliant ingestion adapters are not implemented here. Never bypass DRM, access controls, private VOD permissions, or platform restrictions.
- The Queue consumer submits jobs to `processor/`, a separately deployed CPU container using FFmpeg and faster-whisper. It transcribes, ranks transcript-derived candidates and renders MP4s. It is not a multimodal visual model and does not perform subject tracking.
- The current worker intentionally reports jobs as blocked if no processor is configured. It does not pretend to have generated clips.

## Security

Use a unique random API token, exact CORS origins, strict import host allowlists, short-lived upload credentials and per-user authorization before production. Guest sessions are anonymous and limited to 5 processing jobs and 5 uploads (up to 300 GiB total) per 24 hours, plus 30 session creations per IP per day. Upload and job records are scoped to the issuing session. This is an early access boundary, not a substitute for full accounts, billing, abuse monitoring, retention/deletion controls or a production audit system.
