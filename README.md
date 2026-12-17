# OV CLIP AI — iPhone-only PWA (local-first test build)

This is a static Progressive Web App. It is designed to be hosted on a free static host and installed from Safari on an iPhone. Video/audio analysis and clip rendering are intended to run on the iPhone in the browser; there is no app backend, login server, paid AI API key, or PC dependency.

## Current features

- Installable PWA shell with a dark, touch-friendly iPhone interface.
- Local video selection from Photos/Files.
- Downloads `onnx-community/whisper-tiny.en` through Transformers.js for local speech recognition. The browser cache is enabled so the model can be reused after its first download.
- Extracts mono 16 kHz audio with FFmpeg.wasm.
- Produces a transcript with approximate timestamps and ranks candidate moments using transcript heuristics.
- Exports selected trimmed clips using FFmpeg.wasm, with centered vertical, square, or landscape framing.
- App shell and CDN runtime assets are cached by the service worker where the browser permits.

## Important limitations of this test build

- This is an experimental iPhone Safari workload, not a native iOS app. iOS may suspend tabs, reclaim memory, or evict website storage. Keep Safari open while downloading models, analyzing, or exporting.
- First-time setup requires internet to download the speech model and FFmpeg/Transformers runtime. After successful download and caching, offline operation may work; Safari storage eviction can require downloading again.
- Start with short videos (ideally under 5 minutes) and modest file sizes. FFmpeg.wasm holds media in browser memory; very large videos can fail or close the tab.
- Whisper Tiny English is English-focused and less accurate than larger models. The clip picker uses transparent text heuristics, not a trained virality predictor. Review timestamps and picks.
- The first release exports a trimmed/cropped MP4. It does not yet burn animated captions into the video, track faces for smart reframing, or provide cloud project sync / online trend discovery.
- PWA installation requires HTTPS. GitHub Pages provides HTTPS for public repositories. The app has no server-side account or cloud backup.
- Browser compatibility depends on iOS Safari, WebAssembly support, available storage and memory. Test on your actual iPhone before relying on it for important work.

## Publish it free with GitHub Pages

1. On GitHub, create a new **public** repository named `ov-clip-ai`.
2. Upload the contents of this folder to the repository root (not the enclosing folder).
3. Open the repository's **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Choose branch `main`, folder `/ (root)`, and save.
6. Wait for GitHub Pages to publish. The site address will look like `https://YOUR-USERNAME.github.io/ov-clip-ai/`.
7. Open that HTTPS address in Safari on your iPhone.
8. Tap **Share → Add to Home Screen → Add**.
9. Open OV CLIP AI from the Home Screen. While online, tap **Download AI model** and wait for **Model ready**. Keep the app open until the model download completes.
10. Test with a short MP4/MOV. After a successful first load, enable Airplane Mode and test transcription/export to verify what your iOS version retained offline.

## Privacy

The selected video is processed locally in the browser and is not uploaded by this app. The speech model and JavaScript/WASM runtime are downloaded from public CDN/model hosting on first use. The static host serves the app files. No analytics are included.

## Development

No build step is required. Serve this directory over HTTPS (or localhost for development). The service worker will not install from an insecure non-local origin.
