/** Every downloadable engine and model: source, size, checksum and licence. Nothing here costs money or needs an account. */
export interface Item { id: string; name: string; for: string; url: string; file: string; bytes: number; sha256: string; license: string; pack: 'write' | 'senior' | 'picture' | 'motion' }
const hf = (repo: string, f: string) => `https://huggingface.co/${repo}/resolve/main/${f}`;
export const MODELS: Item[] = [
  { id: 'llm', name: 'Qwen3.5 4B', for: 'Writing, conversation and every agent', url: hf('unsloth/Qwen3.5-4B-GGUF', 'Qwen3.5-4B-Q4_K_M.gguf'), file: 'qwen3.5-4b-q4_k_m.gguf', bytes: 2740937888, sha256: '00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4', license: 'Apache-2.0', pack: 'write' },
  { id: 'llm-plus', name: 'Qwen3.5 9B', for: 'Better scripts. Used instead of the 4B model when installed', url: hf('unsloth/Qwen3.5-9B-GGUF', 'Qwen3.5-9B-Q4_K_M.gguf'), file: 'qwen3.5-9b-q4_k_m.gguf', bytes: 5680522464, sha256: '03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8', license: 'Apache-2.0', pack: 'senior' },
  { id: 'image', name: 'FLUX.2 klein 4B', for: 'Portraits, storyboards and stills', url: hf('leejet/FLUX.2-klein-4B-GGUF', 'flux-2-klein-4b-Q4_0.gguf'), file: 'flux2-klein-4b-q4_0.gguf', bytes: 2460378560, sha256: 'd1023499ef3f2f82ff7c50e6778495195c1b6cc34835741778868428111f9ff4', license: 'Apache-2.0', pack: 'picture' },
  { id: 'image-text', name: 'Qwen3 4B text encoder', for: 'Understanding image prompts', url: hf('unsloth/Qwen3-4B-GGUF', 'Qwen3-4B-Q4_K_M.gguf'), file: 'qwen3-4b-q4_k_m.gguf', bytes: 2497281312, sha256: 'f6f851777709861056efcdad3af01da38b31223a3ba26e61a4f8bf3a2195813a', license: 'Apache-2.0', pack: 'picture' },
  { id: 'image-vae', name: 'FLUX.2 image decoder', for: 'Decoding images', url: hf('black-forest-labs/FLUX.2-klein-4B', 'vae/diffusion_pytorch_model.safetensors'), file: 'flux2-vae.safetensors', bytes: 168120878, sha256: 'ca70d2202afe6415bdbcb8793ba8cd99fd159cfe6192381504d6c4d3036e0f04', license: 'Apache-2.0', pack: 'picture' },
  { id: 'video', name: 'Wan 2.2 TI2V 5B Turbo', for: 'Moving shots', url: hf('hum-ma/Wan2.2-TI2V-5B-Turbo-GGUF', 'Wan2_2-TI2V-5B-Turbo-Q4_0.gguf'), file: 'wan22-ti2v-5b-turbo-q4_0.gguf', bytes: 3033897696, sha256: '8aa3a98c254bd02a9cc7e4f1db37720fe291cef8b0c32fb78e7a2391125d6b28', license: 'Apache-2.0', pack: 'motion' },
  { id: 'video-text', name: 'UMT5-XXL text encoder', for: 'Understanding video prompts', url: hf('city96/umt5-xxl-encoder-gguf', 'umt5-xxl-encoder-Q4_K_S.gguf'), file: 'umt5-xxl-q4_k_s.gguf', bytes: 3497596768, sha256: '4a3176f32fd70c0a335b4419fcbf8c86cc875e23498c0fc06f5b4aa0930889e0', license: 'Apache-2.0', pack: 'motion' },
  { id: 'video-vae', name: 'Wan 2.2 video decoder', for: 'Encoding and decoding video', url: hf('QuantStack/Wan2.2-TI2V-5B-GGUF', 'VAE/Wan2.2_VAE.safetensors'), file: 'wan22-vae.safetensors', bytes: 1409400960, sha256: 'e40321bd36b9709991dae2530eb4ac303dd168276980d3e9bc4b6e2b75fed156', license: 'Apache-2.0', pack: 'motion' },
  { id: 'video-tae', name: 'Tiny Wan 2.2 decoder', for: 'Fast decoding on small machines', url: 'https://raw.githubusercontent.com/madebyollin/taehv/main/safetensors/taew2_2.safetensors', file: 'taew2_2.safetensors', bytes: 22848048, sha256: 'b84609b2a133d48434bd9636bfcb44bf05168dc436e2d3cecf26256faa1f5325', license: 'MIT', pack: 'motion' },
];
export interface Engine { id: 'llama' | 'sd'; name: string; license: string; pack: 'write' | 'picture'; exe: string; builds: Record<string, { label: string; url: string; bytes: number; sha256: string }[]> }
const L = 'https://github.com/ggml-org/llama.cpp/releases/download/b13722/llama-b13722-bin-', S = 'https://github.com/leejet/stable-diffusion.cpp/releases/download/master-1338-f59e0ce/sd-master-f59e0ce-bin-';
export const ENGINES: Engine[] = [
  { id: 'llama', name: 'llama.cpp', license: 'MIT', pack: 'write', exe: 'llama-server', builds: {
    'win32-x64': [{ label: 'GPU (Vulkan)', url: L + 'win-vulkan-x64.zip', bytes: 31191856, sha256: '03eadf1a6bc1f74342bed0d1d02b91332917dd6b9ce863d899d167d8ce8aa264' }, { label: 'CPU', url: L + 'win-cpu-x64.zip', bytes: 27791813, sha256: 'e0b025142983502f30f3622ba1af6ec7a1488af29b695a440662b4df37d74677' }],
    'linux-x64': [{ label: 'CPU', url: L + 'ubuntu-x64.tar.gz', bytes: 24832116, sha256: '2ef0698769f3c2d37a9c07fabeb6bfef1303b4e31dcfb002bf17de97834dbcbd' }] } },
  { id: 'sd', name: 'stable-diffusion.cpp', license: 'MIT', pack: 'picture', exe: 'sd-cli', builds: {
    'win32-x64': [{ label: 'GPU (Vulkan)', url: S + 'win-vulkan-x64.zip', bytes: 23988553, sha256: 'd00b582b7a4e4a4c89ce480913723bf62b390f8a8871954d21a4bd3ac7d08185' }, { label: 'CPU', url: S + 'win-cpu-x64.zip', bytes: 21081443, sha256: '10fe3cc113646e2da5ff3e139bec42575c0e3f6381dbfd10b6f04a452292f6ff' }],
    'linux-x64': [{ label: 'CPU', url: S + 'Linux-Ubuntu-24.04-x86_64.zip', bytes: 35497678, sha256: 'b765479623aaca70686c95683f95a9ba357c851492e5df15c59468ede1e81572' }] } },
];
/** Small ONNX models, run in-process and fetched on first use. */
export const SMALL = [
  { id: 'onnx-community/Kokoro-82M-v1.0-ONNX-timestamped', for: 'Voices', license: 'Apache-2.0', mb: 93 },
  { id: 'onnx-community/whisper-base', for: 'Listening', license: 'Apache-2.0', mb: 80 },
  { id: 'Xenova/all-MiniLM-L6-v2', for: 'Memory recall', license: 'Apache-2.0', mb: 23 },
  { id: 'Xenova/clip-vit-base-patch32', for: 'Checking pictures match the script', license: 'MIT', mb: 153 },
  { id: 'AdamCodd/vit-base-nsfw-detector', for: 'Picture safety', license: 'Apache-2.0', mb: 88 },
  { id: 'Xenova/toxic-bert', for: 'Comment safety', license: 'Apache-2.0', mb: 111 },
  { id: 'opencv/face_detection_yunet', for: 'Finding mouths for lip sync', license: 'MIT', mb: 1 },
];
