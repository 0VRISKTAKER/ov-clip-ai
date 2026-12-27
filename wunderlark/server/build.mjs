/** Builds a self-contained server folder: one bundled file, the web app, fonts, and only the native packages this machine needs. */
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const here = import.meta.dirname, root = path.resolve(here, '..'), out = path.join(here, 'dist'), ext = ['@huggingface/transformers', 'onnxruntime-node', 'sharp', 'ffmpeg-static', 'phonemizer'];
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
await build({ entryPoints: [path.join(here, 'src/main.ts')], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: path.join(out, 'server.mjs'), external: ext, minifySyntax: true, legalComments: 'linked', banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url); const __filename = import.meta.filename, __dirname = import.meta.dirname;" }, logLevel: 'warning' });
fs.cpSync(path.join(root, 'web/dist'), path.join(out, 'web'), { recursive: true }); fs.cpSync(path.join(root, 'brand/fonts'), path.join(out, 'fonts'), { recursive: true });
const ver = n => JSON.parse(fs.readFileSync([path.join(here, 'node_modules', n, 'package.json'), path.join(root, 'node_modules', n, 'package.json')].find(f => fs.existsSync(f)))).version;
fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({ name: 'wunderlark-server', version: '1.0.0', private: true, type: 'module', dependencies: Object.fromEntries(ext.map(n => [n, ver(n)])) }, null, 2));
execSync('npm install --omit=dev --no-audit --no-fund --no-package-lock --loglevel=error', { cwd: out, stdio: 'inherit' });
// onnxruntime ships every platform; keep this one, and leave out the browser build.
const nm = path.join(out, 'node_modules'), bin = path.join(nm, 'onnxruntime-node/bin'); for (const v of fs.readdirSync(bin)) for (const p of fs.readdirSync(path.join(bin, v))) { if (p !== process.platform) fs.rmSync(path.join(bin, v, p), { recursive: true }); else for (const a of fs.readdirSync(path.join(bin, v, p))) if (a !== process.arch) fs.rmSync(path.join(bin, v, p, a), { recursive: true }); }
for (const f of fs.readdirSync(path.join(nm, 'onnxruntime-web/dist'), { recursive: true })) if (/\.(wasm|map)$/.test(f)) fs.rmSync(path.join(nm, 'onnxruntime-web/dist', f));
for (const d of ['@huggingface/transformers/src', '@huggingface/transformers/types']) fs.rmSync(path.join(nm, d), { recursive: true, force: true });
// Nothing a user's machine doesn't run: source maps, type definitions, installers. `rea audit-release-exposure` checks this.
fs.rmSync(path.join(nm, 'ffmpeg-static/install.js'), { force: true }); for (const f of fs.readdirSync(nm, { recursive: true })) if (/\.(map|d\.ts|d\.mts|d\.cts)$/.test(f)) fs.rmSync(path.join(nm, f), { force: true });
let n = 0; for (const f of fs.readdirSync(out, { recursive: true, withFileTypes: true })) if (f.isFile()) n += fs.statSync(path.join(f.parentPath, f.name)).size; console.log(`server/dist: ${(n / 1e6).toFixed(0)} MB`);
