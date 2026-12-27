// Makes site/dist: one page, no trackers, no outside requests. The story cards come from the same deck the writers' room uses.
import fs from 'node:fs'; import path from 'node:path';
const here = import.meta.dirname, out = path.join(here, 'dist'), root = path.join(here, '..'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
const deck = fs.readFileSync(path.join(root, 'server/src/story/deck.ts'), 'utf8'), pick = n => { const m = deck.match(new RegExp(`const ${n} = (\\[.*?\\]);`)); return m[1]; };
const mark = fs.readFileSync(path.join(root, 'brand/logo/lockup-ink.svg'), 'utf8').replace('<svg ', '<svg role="img" aria-label="Wunderlark" ');
let notes = []; try { notes = JSON.parse(fs.readFileSync(path.join(here, 'media/notes.json'), 'utf8')); } catch { }
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const html = fs.readFileSync(path.join(here, 'index.html'), 'utf8').replaceAll('{{LOGO}}', mark).replace('{{DECK}}', `{who:${pick('WHO')},thing:${pick('THING')},want:${pick('WANT')},snag:${pick('SNAG')}}`).replace('{{NOTES}}', notes.map(n => `<li><b>${esc(n.who)}</b><p>${esc(n.text)}</p></li>`).join('\n'));
fs.writeFileSync(path.join(out, 'index.html'), html); fs.cpSync(path.join(here, 'media'), path.join(out, 'media'), { recursive: true }); fs.rmSync(path.join(out, 'media/notes.json'), { force: true });
for (const f of ['BricolageGrotesque.ttf', 'HankenGrotesk.ttf']) fs.copyFileSync(path.join(root, 'brand/fonts', f), path.join(out, f)); fs.copyFileSync(path.join(root, 'brand/icons/icon.svg'), path.join(out, 'icon.svg')); console.log('site/dist ready');
