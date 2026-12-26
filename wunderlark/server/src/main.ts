import { cfg, ensureDirs } from './config.ts'; import { open, closeDb } from './db.ts'; import { build } from './app.ts'; import * as engine from './production/engine.ts'; import { recoverJobs, stopJobs } from './jobs.ts'; import { stopLlm } from './ai/llm.ts'; import fs from 'node:fs'; import path from 'node:path';
export async function serve() {
  ensureDirs(); for (const f of fs.readdirSync(cfg.tmp)) if (!f.endsWith('.part')) fs.rmSync(path.join(cfg.tmp, f), { recursive: true, force: true });
  open(); recoverJobs(); const app = await build(); await app.listen({ port: cfg.port, host: cfg.host }); engine.start(); const port = (app.server.address() as any).port as number;
  let closing = false; const close = async () => { if (closing) return; closing = true; stopJobs(); await engine.stop(); stopLlm(); await app.close(); closeDb(); }; return { port, close };
}
if (!process.env.WL_EMBED) { const s = await serve(); console.log(`Wunderlark is open at http://${cfg.host === '0.0.0.0' ? 'localhost' : cfg.host}:${s.port}`); for (const k of ['SIGINT', 'SIGTERM'] as const) process.on(k, () => { s.close().finally(() => process.exit(0)); }); }
