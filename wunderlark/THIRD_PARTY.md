# Third-party software and models

Wunderlark runs on open software. Nothing below needs a paid licence.

| Component | Used for | Licence |
|---|---|---|
| Electron, Chromium | Windows shell | MIT, BSD and others |
| Node.js | Studio server runtime | MIT |
| Fastify and plugins, zod, ws, qrcode, sharp, fflate | Server | MIT or Apache-2.0 |
| libvips (through sharp) | Image processing | LGPL-3.0, dynamically linked |
| React, Vite, Lucide | Interface | MIT, ISC |
| ffmpeg 6.1 static build (ffmpeg-static) | Rendering. Run as a separate program | GPL-3.0. Source: https://ffmpeg.org and https://github.com/eugeneware/ffmpeg-static |
| llama.cpp | Language model engine. Downloaded on request | MIT |
| stable-diffusion.cpp | Picture and motion engine. Downloaded on request | MIT |
| ONNX Runtime, Transformers.js, phonemizer | Speech and checks | MIT, Apache-2.0 |
| eSpeak NG data (through phonemizer) | Pronunciation | GPL-3.0 |
| Bricolage Grotesque, Hanken Grotesk | Type | SIL OFL 1.1 |

Models are downloaded from Hugging Face when a pack is added: Qwen3.5 4B (Apache-2.0), FLUX.2 klein 4B (Apache-2.0), Qwen3 4B (Apache-2.0), Wan 2.2 TI2V 5B (Apache-2.0), UMT5 (Apache-2.0), Kokoro 82M (Apache-2.0), Whisper base (MIT), MiniLM (Apache-2.0), CLIP (MIT), YuNet (MIT), Chatterbox (MIT, only for your own voice), toxicity and NSFW classifiers (Apache-2.0).

The GPL components matter if you distribute the installer: keep this file with it and make their source available. Have a lawyer confirm before a commercial release.
