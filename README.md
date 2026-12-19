# OV CLIP AI — iPhone-first local video clipping PWA

OV CLIP AI is a static web app hosted on GitHub Pages. It processes a selected video in the browser; it has no upload backend, account system, paid AI API, or always-on cloud worker.

## Implemented in this branch
- Mobile-first PWA interface and local video selection.
- Whisper Tiny English transcription through Transformers.js / ONNX Runtime Web.
- FFmpeg.wasm single-thread runtime for audio extraction and MP4 trimming.
- Timestamped transcript sections ranked with explainable text heuristics.
- Preview, approve toggle, and centered 9:16 MP4 export.
- Versioned app-shell service worker cache.

## Important limitations
- Experimental browser build; not verified on every iPhone/iOS version. First use needs internet to download JavaScript/WASM assets and the speech model.
- Keep Safari or the installed web app open and in the foreground. iOS can suspend tabs, reclaim memory, or clear cached model files.
- FFmpeg.wasm and Whisper are memory-intensive. Upload guardrail is 450 MB and one hour, not a guarantee; start with a short H.264/AAC MP4.
- Whisper Tiny English is English-focused. Accuracy varies with noise, accents, music, and overlapping speakers.
- Clip ranking is heuristic transcript analysis, not a trained virality model, emotion detector, or engagement guarantee. Review every result.
- Export currently creates a centered 9:16 MP4. Animated captions, face tracking, multi-track editing, and cloud sync are not implemented.
- Arbitrary YouTube, Twitch, and Kick page URLs are not directly downloadable by this static app. Use media you own or are authorized to process and that Safari can access.
- No continuous live-stream clipping: GitHub Pages serves static files and iOS cannot keep this PWA processing after Safari is closed.
- Browser downloads on iPhone vary. Use the share sheet / Save Video flow when Safari offers it.

## Publish
The repair branch is not live until reviewed and merged. GitHub Pages should serve the root of main over HTTPS. After merge, open the Pages URL in Safari and use Share → Add to Home Screen.

## Privacy
The selected source video is read locally by the browser and is not sent to an OV CLIP AI server. The app downloads its runtime and model from public CDN/model hosting. No analytics are included.

## Dependencies
- @huggingface/transformers 3.5.2
- @ffmpeg/ffmpeg 0.12.10, @ffmpeg/util 0.12.2 and @ffmpeg/core 0.12.6 (single-thread wasm)
