#!/usr/bin/env python3
"""Cut the Devanagari face down to the letters the home page uses.

The game loads the whole Devanagari face of Tiro (about 180 kB), because any of its thirty verses
may be shown. The home page prints only a few Sanskrit words and one verse, so it gets a face of
its own with just those letters and the shaping rules they need.

    python3 scripts/subset_site_font.py           write public/fonts/tiro-devanagari-site.woff2
    python3 scripts/subset_site_font.py --check   fail if the file on disk no longer covers the page

Needs fontTools, brotli and uharfbuzz:  pip install fonttools brotli uharfbuzz
The typeface is under the SIL Open Font License, which allows this (public/fonts/OFL.txt).
"""
from __future__ import annotations

import html
import io
import re
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / 'index.html'
FULL = ROOT / 'public' / 'fonts' / 'tiro-devanagari.woff2'
SITE = ROOT / 'public' / 'fonts' / 'tiro-devanagari-site.woff2'
# The block of Devanagari, and the joiners that conjuncts may need.
WANTED = re.compile(r'[ऀ-ॿ‌‍]')


def runs() -> list[str]:
    """Every unbroken stretch of Devanagari on the page, as it will be shaped."""
    text = html.unescape(re.sub(r'<[^>]+>', '\n', PAGE.read_text(encoding='utf-8')))
    return sorted(set(re.findall(r'[ऀ-ॿ‌‍]+', text)))


def sfnt(font: TTFont) -> bytes:
    out = io.BytesIO()
    flavor, font.flavor = font.flavor, None
    font.save(out)
    font.flavor = flavor
    return out.getvalue()


def shape(data: bytes, text: str, seen: set[int] | None = None) -> tuple[list[int], list[tuple[int, int, int, int]]]:
    """Shape `text`; return the glyphs and where each one sits. `seen` gathers every glyph met on the way."""
    font = hb.Font(hb.Face(data))
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    buf.language = 'sa'
    if seen is not None:
        def note(message: str) -> bool:
            if 'lookup' in message:  # by now the buffer holds glyphs, not characters
                seen.update(info.codepoint for info in buf.glyph_infos)
            return True
        buf.set_message_func(note)
    hb.shape(font, buf, {})
    glyphs = [info.codepoint for info in buf.glyph_infos]
    if seen is not None:
        seen.update(glyphs)
    return glyphs, [(info.cluster, pos.x_advance, pos.x_offset, pos.y_offset) for info, pos in zip(buf.glyph_infos, buf.glyph_positions)]


def same_shapes(full: TTFont, cut: TTFont) -> list[str]:
    """The stretches of text that the cut-down face would set differently from the full one."""
    a, b = sfnt(full), sfnt(cut)
    return [text for text in runs() if shape(a, text)[1] != shape(b, text)[1]]


def main() -> int:
    texts = runs()
    letters = ''.join(sorted(set(''.join(texts))))
    if not letters:
        print('The home page has no Devanagari on it.')
        return 1
    full = TTFont(FULL)
    lacking = [c for c in letters if ord(c) not in full.getBestCmap()]
    if lacking:
        print('The full face itself lacks: ' + ' '.join(f'U+{ord(c):04X}' for c in lacking))
        return 1

    if '--check' in sys.argv:
        if not SITE.exists():
            print(f'{SITE.relative_to(ROOT)} is missing: run this script without --check.')
            return 1
        cut = TTFont(SITE)
        lacking = [c for c in letters if ord(c) not in cut.getBestCmap()]
        differing = [] if lacking else same_shapes(full, cut)
        if lacking or differing:
            if lacking:
                print('The cut-down face lacks letters the home page now uses: ' + ' '.join(f'U+{ord(c):04X}' for c in lacking))
            for text in differing:
                print(f'The cut-down face would set this differently from the full face: {text}')
            print('Run scripts/subset_site_font.py again and commit the new file.')
            return 1
        print(f'{SITE.relative_to(ROOT)} sets all {len(texts)} stretches of Devanagari on the home page ({len(letters)} letters) exactly as the full face does.')
        return 0

    # Shape the page's own words with the full face and keep every glyph that takes part,
    # the half-forms and other steps on the way to a conjunct included.
    data = sfnt(full)
    seen: set[int] = set()
    for text in texts:
        shape(data, text, seen)
    order = full.getGlyphOrder()
    options = subset.Options()
    options.flavor = 'woff2'
    options.layout_features = ['*']
    options.layout_closure = False  # only the glyphs these words need, not every conjunct their letters could form
    options.name_IDs = ['*']  # keep the names and the licence text
    options.notdef_outline = True
    font = TTFont(FULL)
    cutter = subset.Subsetter(options)
    cutter.populate(glyphs=[order[g] for g in sorted(seen)], unicodes=[ord(c) for c in letters] + [0x25CC])
    cutter.subset(font)
    differing = same_shapes(full, font)
    if differing:
        print('The cut-down face would set these differently, so nothing was written: ' + ' | '.join(differing))
        return 1
    subset.save_font(font, str(SITE), options)
    print(f'{SITE.relative_to(ROOT)}: {len(texts)} stretches of text, {len(letters)} letters, {len(font.getGlyphOrder())} glyphs, {SITE.stat().st_size} bytes')
    return 0


if __name__ == '__main__':
    sys.exit(main())
