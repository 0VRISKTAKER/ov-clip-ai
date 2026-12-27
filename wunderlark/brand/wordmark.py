"""Outlines the wordmark from Bricolage Grotesque, so the logo never depends on an installed font. Needs fonttools. Run: python brand/wordmark.py"""
import pathlib, re
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
here = pathlib.Path(__file__).parent; f = TTFont(here / 'fonts/BricolageGrotesque.ttf'); axes = {a.axisTag: a for a in f['fvar'].axes}
f = instantiateVariableFont(f, {'wght': 760, **({'opsz': axes['opsz'].maxValue} if 'opsz' in axes else {}), **({'wdth': 100} if 'wdth' in axes else {})}); gs, cmap = f.getGlyphSet(), f.getBestCmap(); upm = f['head'].unitsPerEm; k = 300 / upm; x, out = 0, []
for ch in 'Wunderlark':
    g = gs[cmap[ord(ch)]]; pen = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); g.draw(TransformPen(pen, (k, 0, 0, -k, x, 0))); out.append(pen.getCommands()); x += (g.width - upm * .02) * k
word = ' '.join(out); mark = re.search(r'd="(M56[^"]+)"', (here / 'gen.mjs').read_text()).group(1)
for n, c, eye in (('ink', '#111315', '#F6F6F3'), ('paper', '#F6F6F3', '#111315'), ('on-yolk', '#111315', '#FFCF24')):
    (here / f'logo/wordmark-{n}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {x + 8:.0f} 256"><path fill="{c}" transform="translate(4 226)" d="{word}"/></svg>')
    (here / f'logo/lockup-{n}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {x + 408:.0f} 256"><g transform="translate(-18 -14) scale(.66)"><path fill="{c}" d="{mark}"/><circle cx="466" cy="137" r="14" fill="{eye}"/></g><path fill="{c}" transform="translate(396 226)" d="{word}"/></svg>')
