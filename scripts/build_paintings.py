#!/usr/bin/env python3
"""Make the web copies of the fourteen paintings.

    python3 scripts/build_paintings.py --masters <folder with the original PNGs>
    python3 scripts/build_paintings.py --check

The originals are not kept in the repository: they are large, and their owner has them. This
script reads them, checks each against the checksum in paintings/paintings.json, applies the crop
given there once, scales the cropped picture down to each width and writes it as WebP to
paintings/web/. A portrait also gets its face: a square of the cropped picture, at two sizes, for
the small round faces in the game. The opening picture for wide screens is also written as the
page's preview for links (public/og.jpg).

With --check it reads only paintings/web/ and public/og.jpg, and says whether every file is there
at the size the list gives. Nothing is ever scaled up.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIST = ROOT / 'paintings' / 'paintings.json'
OUT = ROOT / 'paintings' / 'web'
OG = ROOT / 'public' / 'og.jpg'
OG_SIZE = (1200, 675)


def outputs(p: dict) -> list[tuple[str, int, int]]:
    """The files one painting gives: name, width, height."""
    c = p['crop']
    files = [(f"{p['id']}-{w}.webp", w, round(w * c['h'] / c['w'])) for w in p['widths']]
    if 'face' in p:
        files += [(f"{p['id']}-face-{w}.webp", w, w) for w in p['face']['widths']]
    return files


def webp(img, quality: int) -> bytes:
    buf = io.BytesIO()
    # method 6: the slowest encoder setting, and the smallest file for the quality
    img.save(buf, 'WEBP', quality=quality, method=6)
    return buf.getvalue()


def build(masters: Path) -> int:
    from PIL import Image  # only making the files needs Pillow; checking them does not

    doc = json.loads(LIST.read_text(encoding='utf-8'))
    OUT.mkdir(parents=True, exist_ok=True)
    wanted = set()
    total = 0
    for p in doc['paintings']:
        src = masters / p['master']
        raw = src.read_bytes()
        sha = hashlib.sha256(raw).hexdigest()
        if sha != p['sha256']:
            print(f"{p['master']}: this is not the painting the list names (sha256 {sha})", file=sys.stderr)
            return 1
        img = Image.open(io.BytesIO(raw))
        img.load()
        if list(img.size) != p['source']:
            print(f"{p['master']}: {img.size}, the list says {p['source']}", file=sys.stderr)
            return 1
        img = img.convert('RGB')
        c = p['crop']
        if c['x'] < 0 or c['y'] < 0 or c['x'] + c['w'] > img.width or c['y'] + c['h'] > img.height:
            print(f"{p['id']}: the crop runs off the picture", file=sys.stderr)
            return 1
        # the one crop
        cut = img.crop((c['x'], c['y'], c['x'] + c['w'], c['y'] + c['h']))
        for name, w, h in outputs(p):
            if '-face-' in name:
                continue
            if w > cut.width:
                print(f'{name}: would be scaled up', file=sys.stderr)
                return 1
            pic = cut if (w, h) == cut.size else cut.resize((w, h), Image.LANCZOS)
            data = webp(pic, p['quality'])
            (OUT / name).write_bytes(data)
            wanted.add(name)
            total += len(data)
            print(f'{name:28s} {w:5d} x {h:<5d} {len(data) / 1000:7.1f} kB')
        if 'face' in p:
            f = p['face']
            if f['x'] < 0 or f['y'] < 0 or f['x'] + f['size'] > cut.width or f['y'] + f['size'] > cut.height:
                print(f"{p['id']}: the face square runs off the cropped picture", file=sys.stderr)
                return 1
            face = cut.crop((f['x'], f['y'], f['x'] + f['size'], f['y'] + f['size']))
            for w in f['widths']:
                if w > face.width:
                    print(f"{p['id']}-face-{w}: would be scaled up", file=sys.stderr)
                    return 1
                data = webp(face.resize((w, w), Image.LANCZOS), f['quality'])
                name = f"{p['id']}-face-{w}.webp"
                (OUT / name).write_bytes(data)
                wanted.add(name)
                total += len(data)
                print(f'{name:28s} {w:5d} x {w:<5d} {len(data) / 1000:7.1f} kB')
        if p['id'] == 'hero-wide':
            og = cut.resize(OG_SIZE, Image.LANCZOS)
            og.save(OG, 'JPEG', quality=84, optimize=True, progressive=True)
            print(f'public/og.jpg {OG_SIZE[0]} x {OG_SIZE[1]} {OG.stat().st_size / 1000:.1f} kB')
    for old in OUT.glob('*.webp'):
        if old.name not in wanted:
            old.unlink()
            print(f'removed {old.name}, which the list no longer names')
    print(f'{len(wanted)} files, {total / 1e6:.2f} MB')
    return 0


def webp_size(data: bytes) -> tuple[int, int] | None:
    """Width and height from a WebP file's header."""
    if data[:4] != b'RIFF' or data[8:12] != b'WEBP':
        return None
    kind = data[12:16]
    if kind == b'VP8X':
        return 1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little')
    if kind == b'VP8 ':
        return int.from_bytes(data[26:28], 'little') & 0x3FFF, int.from_bytes(data[28:30], 'little') & 0x3FFF
    if kind == b'VP8L':
        b = int.from_bytes(data[21:25], 'little')
        return (b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1
    return None


def jpeg_size(data: bytes) -> tuple[int, int] | None:
    """Width and height from a JPEG file's frame header."""
    if data[:2] != b'\xff\xd8':
        return None
    i = 2
    while i + 9 < len(data):
        if data[i] != 0xFF:
            return None
        marker = data[i + 1]
        length = int.from_bytes(data[i + 2:i + 4], 'big')
        if marker in (0xC0, 0xC1, 0xC2):
            return int.from_bytes(data[i + 7:i + 9], 'big'), int.from_bytes(data[i + 5:i + 7], 'big')
        i += 2 + length
    return None


def check() -> int:
    doc = json.loads(LIST.read_text(encoding='utf-8'))
    bad = 0
    names = set()
    for p in doc['paintings']:
        for name, w, h in outputs(p):
            names.add(name)
            f = OUT / name
            if not f.exists():
                print(f'missing: paintings/web/{name}')
                bad += 1
                continue
            size = webp_size(f.read_bytes())
            if size != (w, h):
                print(f'paintings/web/{name} is {size}, the list says {(w, h)}')
                bad += 1
    extra = sorted(f.name for f in OUT.glob('*') if f.name not in names)
    for name in extra:
        print(f'not in the list: paintings/web/{name}')
        bad += 1
    if not OG.exists() or jpeg_size(OG.read_bytes()) != OG_SIZE:
        print(f'public/og.jpg is missing or not {OG_SIZE}')
        bad += 1
    print('All the paintings are in place.' if not bad else f'{bad} problem(s).')
    return 1 if bad else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--masters', type=Path, help='the folder that holds the original PNGs')
    ap.add_argument('--check', action='store_true', help='only check the files already made')
    a = ap.parse_args()
    if a.check:
        return check()
    if not a.masters:
        ap.error('give --masters, or --check')
    return build(a.masters)


if __name__ == '__main__':
    sys.exit(main())
