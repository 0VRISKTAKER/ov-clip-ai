import path from 'node:path'; import { cfg } from '../config.ts';
let lib: Promise<typeof import('@huggingface/transformers')> | undefined;
/** The model library is big and has no build for some machines, so it loads the first time something needs it, not at start-up. */
export const hub = () => lib ??= import('@huggingface/transformers').then(t => { t.env.cacheDir = path.join(cfg.models, 'onnx'); t.env.allowLocalModels = false; return t; });
