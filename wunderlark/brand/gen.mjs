// Generates every logo/icon file from one geometric definition. Run: node brand/gen.mjs (needs playwright for PNG)
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
export const C={yolk:'#FFCF24',ink:'#111315',paper:'#F6F6F3',dusk:'#4C5FE8'};
// 512 grid. The W is the lark: tail · wing · breast · head, beak = play.
export const mark=(fg,eye)=>`
<path fill="${fg}" d="M56 122 L132 172 V270 A50 50 0 0 0 232 270 V146 L308 196 V270 A44 44 0 0 0 396 270 V152 A70 70 0 0 1 466 82 C508 82 538 108 566 150 L472 186 V270 A120 120 0 0 1 270 357 A126 126 0 0 1 56 270 Z"/>
<circle cx="466" cy="137" r="14" fill="${eye}"/>`;
const svg=(inner,vb='0 0 512 512',extra='')=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${extra}>${inner}</svg>`;
const center=(s,k)=>`<g transform="translate(256 256) scale(${k}) translate(-308 -239)">${s}</g>`;
const files={
 'logo/mark-ink.svg':svg(center(mark(C.ink,C.paper),.9)),
 'logo/mark-yolk.svg':svg(center(mark(C.yolk,C.ink),.9)),
 'logo/mark-paper.svg':svg(center(mark(C.paper,C.ink),.9)),
 'icons/icon.svg':svg(`<rect width="512" height="512" rx="114" fill="${C.yolk}"/>`+center(mark(C.ink,C.yolk),.74)),
 'icons/icon-square.svg':svg(`<rect width="512" height="512" fill="${C.yolk}"/>`+center(mark(C.ink,C.yolk),.74)),
 'icons/icon-dark.svg':svg(`<rect width="512" height="512" rx="114" fill="${C.ink}"/>`+center(mark(C.yolk,C.ink),.74)),
};
if(process.argv[1]===fileURLToPath(import.meta.url)){ for(const [f,s] of Object.entries(files)) fs.writeFileSync(path.join(here,f),s); }
