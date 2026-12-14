#!/usr/bin/env python3
"""Check what the game quotes against the texts it quotes from.

    python3 scripts/check_sources.py              # fetches the reference texts into .cache/sources
    python3 scripts/check_sources.py --refs DIR   # use copies that are already in DIR
    python3 scripts/check_sources.py -v           # list every item, not only the failures

Five things are checked. Nothing else is: see "What this does not prove" in docs/SOURCES.md.

 1. Every Bhagavad Gita verse in src/campaign/verses.ts
      - its Devanagari, letter for letter, against an open dataset of the Gita;
      - its IAST transliteration against its own Devanagari.
 2. Every quotation from the Mahabharata in docs/SOURCES.md, which is anything written there
    between curly double quotes. It must stand word for word in K. M. Ganguli's translation,
    inside the book and section that the same line cites (for example "Droṇa §145").
 3. Every longer quotation shown inside the game: in the codex, src/campaign/codex.ts, and in
    the notes on the astras, src/combat/astras.ts. It must be found either in that translation
    or in the game's own English for a verse.
 4. The table of verses in docs/SOURCES.md must list exactly the verses the game holds.
 5. The home page, index.html, must say what the game says: its quotations must stand in the
    sections it cites, its verses must be the game's letter for letter, its chapters, stages and
    astras must carry the game's names, costs and descriptions, what it tells of the warriors
    outside quotation marks must be the game's own words, the days it marks must be the days of
    the chapters, the trailer must be as long as it says, and the numbers it gives must be the
    ones counted here.

Only the Python standard library is used.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import struct
import sys
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSES_TS = ROOT / 'src' / 'campaign' / 'verses.ts'
CODEX_TS = ROOT / 'src' / 'campaign' / 'codex.ts'
ASTRAS_TS = ROOT / 'src' / 'combat' / 'astras.ts'
SOURCES_MD = ROOT / 'docs' / 'SOURCES.md'
META_TS = ROOT / 'src' / 'campaign' / 'meta.ts'
CHAPTER_TS = [ROOT / 'src' / 'campaign' / f'ch{n}.ts' for n in range(1, 6)]
HOME_HTML = ROOT / 'index.html'
MEDIA = ROOT / 'public' / 'media'

GITENBERG = 'https://raw.githubusercontent.com/GITenberg/'
# name in the cache -> (where it comes from, sha256 of the copy this repository was last checked against)
REFERENCES = {
    'verse.json': (
        'https://raw.githubusercontent.com/gita/gita/main/data/verse.json',
        'bb599e666e552bd65080f1f8da6d488f067237f64091ab265978861cf3fadec7',
    ),
    '15474.txt': (
        GITENBERG + 'The-Mahabharata-of-Krishna-Dwaipayana-Vyasa-Volume-1Books-1-2-and-3_15474/master/15474.txt',
        'dac83b6ad1d2e3d31db4c4140005648622bc1e870853f71f1a907647f40ed5f3',
    ),
    '15475.txt': (
        GITENBERG + 'The-Mahabharata-of-Krishna-Dwaipayana-Vyasa-Volume-2Books-4-5-6-and-7_15475/master/15475.txt',
        'ddc7e278b5f3e805fb23d09d0a8f04e340d10f3a1f6681c7650c30440fb2cb74',
    ),
    '15476.txt': (
        GITENBERG + 'The-Mahabharata-of-Krishna-Dwaipayana-Vyasa-Volume-3Books-8-9-10-11-and-12_15476/master/15476.txt',
        '9993b95f9d82af5b03da0c392be3de205ff6b307c90ebe9487fd169a05d99b18',
    ),
    '15477.txt': (
        GITENBERG + 'The-Mahabharata-of-Krishna-Dwaipayana-Vyasa-Volume-4Books-13-14-15-16-17-and-18_15477/master/15477.txt',
        '2529661ce090e7b440a8a8e9eefa4b3980b8d83d6f159b072202281bea6ff013',
    ),
}
VOLUMES = ['15474.txt', '15475.txt', '15476.txt', '15477.txt']

# The eighteen books, as docs/SOURCES.md names them.
PARVAS = {
    'Ādi': 1, 'Sabhā': 2, 'Vana': 3, 'Virāṭa': 4, 'Udyoga': 5, 'Bhīṣma': 6, 'Droṇa': 7, 'Karṇa': 8, 'Śalya': 9,
    'Sauptika': 10, 'Strī': 11, 'Śānti': 12, 'Anuśāsana': 13, 'Āśvamedhika': 14, 'Āśramavāsika': 15,
    'Mausala': 16, 'Mahāprasthānika': 17, 'Svargārohaṇa': 18,
}
BOOK_NAMES = {n: name for name, n in PARVAS.items()}

# Three places where the dataset's spelling of a verse is not the received one. Each is
# (as the dataset has it, as the game has it, why the game's is right), on text with spaces removed.
DATASET_SPELLINGS = {
    '2.7': ('निश्िचतं', 'निश्चितं', 'the dataset has the vowel sign in the wrong place: niścitam'),
    '2.31': ('युद्धाछ्रेयो', 'युद्धाच्छ्रेयो', 'the dataset drops the doubled consonant of yuddhāc chreyaḥ'),
    '6.35': ('दुर्निग्रहंचलं', 'दुर्निग्रहंचलम्', 'the dataset writes the final m before the pause as an anusvara: calam'),
}


class Report:
    def __init__(self, verbose: bool) -> None:
        self.verbose = verbose
        self.failures = 0
        self.notes = 0

    def head(self, text: str) -> None:
        print('\n' + text)

    def ok(self, text: str) -> None:
        if self.verbose:
            print('  ok    ' + text)

    def note(self, text: str) -> None:
        self.notes += 1
        print('  note  ' + text)

    def fail(self, text: str) -> None:
        self.failures += 1
        print('  FAIL  ' + text)


# --- getting the reference texts ---------------------------------------------------------------


def fetch(name: str, refs: Path, download: bool) -> Path:
    path = refs / name
    if not path.exists():
        if not download:
            raise SystemExit(f'{path} is missing (and --offline was given)')
        url = REFERENCES[name][0]
        print(f'fetching {url}')
        request = urllib.request.Request(url, headers={'User-Agent': 'check-sources'})
        with urllib.request.urlopen(request, timeout=180) as response:
            data = response.read()
        refs.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return path


def fingerprint(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


# --- 1. the verses -----------------------------------------------------------------------------


def ts_string(s: str) -> str:
    """Undo the escapes TypeScript needs inside a quoted string."""
    return s.replace('\\n', '\n').replace("\\'", "'").replace('\\"', '"')


def read_verses(src: str) -> list[dict]:
    verses = []
    for m in re.finditer(r"(\w+): \{\s*ref: '([\d.]+)',(.*?)\n  \},", src, re.S):
        body = m.group(3)

        def field(name: str) -> str:
            found = re.search(name + r":\s*(['\"])(.*?)\1,(?:\n|$)", body, re.S)
            if not found:
                raise SystemExit(f'verses.ts: verse {m.group(2)} has no {name}')
            return ts_string(found.group(2))

        half = re.search(r"half: '(\w+)'", body)
        speaker = re.search(r"speaker: '([^']+)'", body)
        verses.append({
            'key': m.group(1), 'ref': m.group(2), 'half': half.group(1) if half else None,
            'speaker': speaker.group(1) if speaker else '',
            'deva': field('deva'), 'iast': field('iast'), 'en': field('en'),
        })
    return verses


SPEAKER_LINES = ['धृतराष्ट्र उवाच', 'सञ्जय उवाच', 'संजय उवाच', 'अर्जुन उवाच', 'श्री भगवानुवाच', 'श्रीभगवानुवाच']
# A class nasal written before a consonant of its own class is the same sound as an anusvara there.
CLASS_NASALS = {'ङ': 'कखगघ', 'ञ': 'चछजझ', 'ण': 'टठडढ', 'न': 'तथदध', 'म': 'पफबभ'}


def bare_devanagari(text: str) -> str:
    """Letters only: no speaker line, numbers, punctuation, spaces or avagraha; one spelling for nasals."""
    text = unicodedata.normalize('NFC', text)
    for line in SPEAKER_LINES:
        text = text.replace(line, '')
    text = re.sub(r'[0-9०-९.।॥|\s‌‍\-–—ऽ]', '', text)
    out = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch in CLASS_NASALS and i + 2 < len(text) and text[i + 1] == '्' and text[i + 2] in CLASS_NASALS[ch]:
            out.append('ं')
            i += 2
            continue
        out.append(ch)
        i += 1
    return ''.join(out)


VOWELS = {'अ': 'a', 'आ': 'ā', 'इ': 'i', 'ई': 'ī', 'उ': 'u', 'ऊ': 'ū', 'ऋ': 'ṛ', 'ॠ': 'ṝ', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au'}
SIGNS = {'ा': 'ā', 'ि': 'i', 'ी': 'ī', 'ु': 'u', 'ू': 'ū', 'ृ': 'ṛ', 'ॄ': 'ṝ', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au'}
CONSONANTS = {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ṅ', 'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'ñ',
    'ट': 'ṭ', 'ठ': 'ṭh', 'ड': 'ḍ', 'ढ': 'ḍh', 'ण': 'ṇ', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
    'श': 'ś', 'ष': 'ṣ', 'स': 's', 'ह': 'h',
}


def to_iast(deva: str) -> str:
    """Transliterate Devanagari to IAST, with no spaces."""
    text = unicodedata.normalize('NFC', deva)
    out = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch in CONSONANTS:
            out.append(CONSONANTS[ch])
            nxt = text[i + 1] if i + 1 < len(text) else ''
            if nxt == '्':
                i += 2
                continue
            if nxt in SIGNS:
                out.append(SIGNS[nxt])
                i += 2
                continue
            out.append('a')
        elif ch in VOWELS:
            out.append(VOWELS[ch])
        elif ch == 'ं':
            out.append('ṁ')
        elif ch == 'ः':
            out.append('ḥ')
        elif ch in 'ऽ।॥ \n‌‍':
            pass
        else:
            out.append('?' + ch + '?')
        i += 1
    return ''.join(out)


def check_verses(report: Report, verses: list[dict], dataset_path: Path) -> None:
    data = json.loads(dataset_path.read_text(encoding='utf-8'))
    by_ref = {f"{v['chapter_number']}.{v['verse_number']}": v for v in data}
    per_chapter: dict[int, int] = {}
    for v in data:
        per_chapter[v['chapter_number']] = max(per_chapter.get(v['chapter_number'], 0), v['verse_number'])
    report.head(f'Bhagavad Gita: {len(verses)} verses in the game, {len(data)} in the dataset '
                f'({per_chapter.get(1)} in chapter 1)')
    if len({v['ref'] for v in verses}) != len(verses):
        report.fail('a verse is listed twice in verses.ts')
    for v in verses:
        label = f"{v['ref']:6} {v['key']}" + (f" ({v['half']} half)" if v['half'] else '')
        theirs_raw = by_ref.get(v['ref'])
        if theirs_raw is None:
            report.fail(f'{label}: no such verse in the dataset')
            continue
        mine, theirs = bare_devanagari(v['deva']), bare_devanagari(theirs_raw['text'])
        spelling = DATASET_SPELLINGS.get(v['ref'])
        if spelling and spelling[0] in theirs:
            theirs = theirs.replace(spelling[0], spelling[1])
            report.note(f"{v['ref']}: {spelling[2]}; compared with that one spelling set right")
        if v['half'] == 'first':
            same = theirs.startswith(mine) and len(mine) < len(theirs)
        elif v['half'] == 'second':
            same = theirs.endswith(mine) and len(mine) < len(theirs)
        else:
            same = mine == theirs
        if not same:
            report.fail(f'{label}: the Devanagari differs from the dataset\n          game   : {mine}\n          dataset: {theirs}')
            continue
        from_deva = to_iast(v['deva'])
        written = re.sub(r"[\s\-'’]", '', unicodedata.normalize('NFC', v['iast']))
        if from_deva != written:
            at = next((k for k in range(min(len(from_deva), len(written))) if from_deva[k] != written[k]),
                      min(len(from_deva), len(written)))
            report.fail(f'{label}: the transliteration does not spell its Devanagari\n'
                        f'          from the Devanagari: …{from_deva[max(0, at - 14):at + 14]}…\n'
                        f'          as written         : …{written[max(0, at - 14):at + 14]}…')
            continue
        report.ok(label)


# --- 2. the quotations from the Mahabharata ----------------------------------------------------


def roman(numeral: str) -> int:
    values = {'I': 1, 'V': 5, 'X': 10, 'L': 50, 'C': 100, 'D': 500, 'M': 1000}
    total = 0
    for i, ch in enumerate(numeral):
        v = values[ch]
        total += -v if i + 1 < len(numeral) and values[numeral[i + 1]] > v else v
    return total


def plain(text: str) -> str:
    """One spelling for quotation marks, dashes and white space, so that line breaks do not matter."""
    text = text.replace('“', '"').replace('”', '"').replace('‘', "'").replace('’', "'")
    text = text.replace('—', '-').replace('–', '-').replace('_', '')
    text = re.sub(r'-{2,}', '-', text)
    return re.sub(r'\s+', ' ', text).strip()


def read_volumes(refs: Path, download: bool) -> dict[tuple[int, int], str]:
    """The translation, cut into its sections: (book, section) -> text."""
    sections: dict[tuple[int, int], list[str]] = {}
    for name in VOLUMES:
        lines = fetch(name, refs, download).read_text(encoding='utf-8', errors='replace').split('\n')
        book = 0
        key = None
        for i, line in enumerate(lines):
            t = line.strip()
            m = re.match(r'^BOOK (\d+)$', t)
            if m:
                book, key = int(m.group(1)), None
                continue
            if t.startswith('End of the Project Gutenberg') or t.startswith('*** END OF'):
                break
            if not book:
                continue
            m = re.match(r'^(?:SECTION|Section)\s+([IVXLCDM]+)\b', t)
            number = roman(m.group(1)) if m else None
            if number is None and re.match(r'^\d{1,3}$', t):
                alone = (i == 0 or not lines[i - 1].strip()) and (i + 1 >= len(lines) or not lines[i + 1].strip())
                number = int(t) if alone else None
            if number is not None:
                key = (book, number)
                sections.setdefault(key, [])
                continue
            if key:
                sections[key].append(line)
    return {key: plain(' '.join(body)) for key, body in sections.items()}


CITATION = re.compile(r'(' + '|'.join(PARVAS) + r')(?: Parva)?,? §\s?(\d+)(?:\s?[–-]\s?(\d+))?')


def read_quotations(markdown: str) -> list[dict]:
    """Every “…” in the file, with the first citation that follows it on the same line."""
    found = []
    for n, line in enumerate(markdown.split('\n'), 1):
        for m in re.finditer(r'“([^”]*)”', line):
            cite = CITATION.search(line, m.end())
            found.append({
                'line': n, 'text': m.group(1),
                'book': PARVAS[cite.group(1)] if cite else None,
                'first': int(cite.group(2)) if cite else None,
                'last': int(cite.group(3) or cite.group(2)) if cite else None,
                'cite': cite.group(0) if cite else '',
            })
    return found


def pieces_of(quotation: str) -> list[str]:
    """A quotation may leave words out with an ellipsis; what is left must still be there, in order."""
    parts = [plain(p) for p in re.split(r'…|\.\.\.', quotation)]
    return [p for p in parts if p]


def holds(text: str, pieces: list[str]) -> bool:
    at = 0
    for piece in pieces:
        at = text.find(piece, at)
        if at < 0:
            return False
        at += len(piece)
    return True


def where_else(sections: dict[tuple[int, int], str], pieces: list[str]) -> str:
    hits = [f'{BOOK_NAMES.get(b, b)} §{s}' for (b, s), text in sorted(sections.items()) if holds(text, pieces)]
    return ', '.join(hits[:4])


def check_quotations(report: Report, sections: dict[tuple[int, int], str]) -> None:
    quotations = read_quotations(SOURCES_MD.read_text(encoding='utf-8'))
    report.head(f'Mahabharata: {len(quotations)} quotations in docs/SOURCES.md, '
                f'{len(sections)} sections of the translation read')
    if not quotations:
        report.fail('no quotations found: has the way they are written changed?')
    for q in quotations:
        short = q['text'] if len(q['text']) <= 76 else q['text'][:73] + '…'
        label = f"line {q['line']}: “{short}” {q['cite']}".rstrip()
        pieces = pieces_of(q['text'])
        if not pieces:
            report.fail(f'{label}: empty quotation')
        elif q['book'] is None:
            report.fail(f'{label}: no citation follows it on its line (found in: {where_else(sections, pieces) or "nowhere"})')
        elif any(holds(sections.get((q['book'], s), ''), pieces) for s in range(q['first'], q['last'] + 1)):
            report.ok(label)
        else:
            elsewhere = where_else(sections, pieces)
            report.fail(f'{label}: not in the section cited' + (f'; it is in {elsewhere}' if elsewhere else ', nor anywhere in the translation'))


# --- 3. the words shown inside the game ---------------------------------------------------------


def ts_literals(src: str) -> list[str]:
    """The text of every string literal in a TypeScript source. Comments are left out."""
    out: list[str] = []
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        if src.startswith('//', i):
            j = src.find('\n', i)
            i = n if j < 0 else j
        elif src.startswith('/*', i):
            j = src.find('*/', i + 2)
            i = n if j < 0 else j + 2
        elif c in '\'"`':
            j, buf = i + 1, []
            while j < n and src[j] != c:
                if src[j] == '\\' and j + 1 < n:
                    e = src[j + 1]
                    if e == 'u' and re.fullmatch(r'[0-9a-fA-F]{4}', src[j + 2:j + 6] or ''):
                        buf.append(chr(int(src[j + 2:j + 6], 16)))
                        j += 6
                        continue
                    buf.append({'n': '\n', 't': '\t'}.get(e, e))
                    j += 2
                else:
                    buf.append(src[j])
                    j += 1
            out.append(''.join(buf))
            i = j + 1
        else:
            i += 1
    return out


def game_quotations(path: Path) -> list[str]:
    """What a source file of the game shows between double quotes, if it is four words or more."""
    quoted = [q for lit in ts_literals(path.read_text(encoding='utf-8')) for q in re.findall(r'"([^"]+)"', lit)]
    return [q for q in quoted if len(q.split()) >= 4]


def check_game_text(report: Report, sections: dict[tuple[int, int], str], verses: list[dict]) -> None:
    english = [plain(v['en']) for v in verses]
    for path in (CODEX_TS, ASTRAS_TS):
        longer = game_quotations(path)
        report.head(f'In the game: {len(longer)} quotations of four words or more in {path.relative_to(ROOT).as_posix()}')
        for q in longer:
            piece = plain(q).rstrip('.')
            if any(piece in text for text in english):
                report.ok(f'"{q}": the game\'s own English for a verse')
            elif where_else(sections, [piece]):
                report.ok(f'"{q}": {where_else(sections, [piece])}')
            else:
                report.fail(f'"{q}": neither in the translation nor in the game\'s verses')


# --- 4. the table of verses in the notes -------------------------------------------------------


def check_verse_table(report: Report, verses: list[dict]) -> None:
    in_game = sorted({v['ref'] for v in verses}, key=lambda r: [int(x) for x in r.split('.')])
    markdown = SOURCES_MD.read_text(encoding='utf-8')
    # the table stands under "## The verses" and ends at the next heading of any level
    section = re.search(r'^## The verses\n(.*?)(?=^#)', markdown, re.S | re.M)
    rows = re.findall(r'^\| (\d+\.\d+) \|', section.group(1) if section else '', re.M)
    report.head(f'Verse table in docs/SOURCES.md: {len(rows)} rows')
    listed = set(rows)
    for ref in in_game:
        if ref not in listed:
            report.fail(f'{ref} is in the game but not in the table')
    for ref in sorted(listed - set(in_game)):
        report.fail(f'{ref} is in the table but not in the game')
    if len(rows) != len(listed):
        report.fail('a verse is listed twice in the table')
    if listed == set(in_game) and len(rows) == len(listed):
        report.ok('the table lists exactly the verses the game holds')

# --- 5. the home page ---------------------------------------------------------------------------

NUMBER_WORDS = ('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen '
                'seventeen eighteen nineteen twenty').split() + [None] * 9 + ['thirty'] + [None] * 9 + ['forty']


def text_of(markup: str) -> str:
    """What a reader sees of a piece of HTML: no tags, entities resolved, runs of space made one."""
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', markup))).strip()


ORDINALS = ('first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth '
            'fifteenth sixteenth seventeenth eighteenth').split()


def common_spelling(deva: str) -> str:
    """A Sanskrit name as English usually spells it: kṛṣṇa becomes krishna, bhīṣma becomes bhishma."""
    iast = to_iast(deva).replace('ṛ', 'ri').replace('ṣ', 'sh').replace('ś', 'sh')
    return ''.join(c for c in unicodedata.normalize('NFD', iast) if not unicodedata.combining(c))


def mp4_seconds(path: Path) -> float:
    """How long an MP4 file plays, read from its movie header."""
    data = path.read_bytes()

    def boxes(start: int, end: int):
        i = start
        while i + 8 <= end:
            size, kind = struct.unpack('>I4s', data[i:i + 8])
            head = 8
            if size == 1:
                size, head = struct.unpack('>Q', data[i + 8:i + 16])[0], 16
            elif size == 0:
                size = end - i
            if size < head:
                break
            yield kind, i + head, i + size
            i += size

    for kind, a, b in boxes(0, len(data)):
        if kind != b'moov':
            continue
        for inner, c, _d in boxes(a, b):
            if inner == b'mvhd':
                if data[c] == 1:
                    scale, length = struct.unpack('>IQ', data[c + 20:c + 32])
                else:
                    scale, length = struct.unpack('>II', data[c + 12:c + 20])
                return length / scale
    raise ValueError(f'{path.name}: no movie header found')


def jpeg_shape(path: Path) -> tuple[int, int]:
    """How wide and how tall a JPEG is, read from its frame header."""
    data = path.read_bytes()
    if data[:2] != b'\xff\xd8':
        raise ValueError(f'{path.name}: not a JPEG')
    i = 2
    while i + 4 <= len(data):
        if data[i] != 0xFF:
            raise ValueError(f'{path.name}: lost the marker chain at byte {i}')
        marker = data[i + 1]
        if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
            i += 2
            continue
        length = struct.unpack('>H', data[i + 2:i + 4])[0]
        # every start-of-frame but the four that carry no size
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            height, width = struct.unpack('>HH', data[i + 5:i + 9])
            return width, height
        i += 2 + length
    raise ValueError(f'{path.name}: no frame header found')


def check_home_page(report: Report, sections: dict[tuple[int, int], str], verses: list[dict]) -> None:
    page = HOME_HTML.read_text(encoding='utf-8')
    body = page[page.index('<body'):]
    report.head('Home page, index.html')

    # its quotations: the same rule as in the notes, read off the page as a reader sees it
    seen = '\n'.join(text_of(line) for line in body.split('\n'))
    quotations = read_quotations(seen)
    if not quotations:
        report.fail('no quotations found on the page: has the way they are written changed?')
    for q in quotations:
        label = f"“{q['text']}” {q['cite']}".rstrip()
        pieces = pieces_of(q['text'])
        if q['book'] is None:
            report.fail(f'{label}: no citation follows it on its line')
        elif any(holds(sections.get((q['book'], n), ''), pieces) for n in range(q['first'], q['last'] + 1)):
            report.ok(label)
        else:
            elsewhere = where_else(sections, pieces)
            report.fail(f'{label}: not in the section cited' + (f'; it is in {elsewhere}' if elsewhere else ', nor anywhere in the translation'))

    # its verse: the page names the ones it prints, and each must be the game's own
    named = re.search(r'<meta\s+name="gandiva:verses"\s+content="([^"]*)"', page)
    refs = named.group(1).split() if named else []
    blocks = re.findall(r'<div class="verse">(.*?)</div>', body, re.S)
    if not refs or len(refs) != len(blocks):
        report.fail(f'the page names {len(refs)} verse(s) in its head and prints {len(blocks)}')
    by_ref = {v['ref']: v for v in verses if not v['half']}
    for ref, block in zip(refs, blocks):
        v = by_ref.get(ref)
        if v is None:
            report.fail(f'verse {ref} is printed on the page but the game does not hold it whole')
            continue

        def lines(cls: str) -> str:
            part = re.search(r'<p class="' + cls + r'"[^>]*>(.*?)</p>', block, re.S)
            if not part:
                return ''
            rows = re.findall(r'<span class="l">(.*?)</span>', part.group(1), re.S)
            return '\n'.join(text_of(r) for r in rows) if rows else text_of(part.group(1))

        label = text_of((re.search(r'<span class="label">(.*?)</span>', block, re.S) or [None, ''])[1])
        want_label = f"Bhagavad Gītā {ref} · {v['speaker']}"
        wrong = [what for what, got, want in (
            ('heading', label, want_label), ('Devanagari', lines('sk'), v['deva']),
            ('transliteration', lines('tr'), v['iast']), ('English', lines('en'), v['en'])) if got != want]
        if wrong:
            report.fail(f"verse {ref} on the page differs from the game's in its {', '.join(wrong)}")
        else:
            report.ok(f"verse {ref}: Devanagari, transliteration and English are the game's own")

    # its chapters, their stages, and the astras
    meta = META_TS.read_text(encoding='utf-8')
    chapters = []
    for m in re.finditer(r'\{\s*index: (\d+),(.*?)\n  \},', meta, re.S):
        fields = dict(re.findall(r"(\w+): '((?:[^'\\]|\\.)*)'", m.group(2)))
        stages = re.findall(r"""\{ name: (['"])((?:(?!\1)[^\\]|\\.)*)\1, run: \w+ \}""", CHAPTER_TS[int(m.group(1))].read_text(encoding='utf-8'))
        chapters.append({**{k: ts_string(val) for k, val in fields.items()}, 'stages': [ts_string(n) for _quote, n in stages]})
    shown = re.findall(r'<li>\s*<div>\s*<p class="when">(.*?)</p>\s*<h3>(.*?)</h3>\s*<p class="sa">(.*?)</p>\s*<p class="blurb">(.*?)</p>\s*<p class="from">(.*?)</p>', body, re.S)
    if len(shown) != len(chapters):
        report.fail(f'the page lists {len(shown)} chapters; the game has {len(chapters)}')
    for c, (when, title, names, blurb, origin) in zip(chapters, shown):
        stages_line, _, from_line = origin.partition('<br')
        got = {
            'numeral and day': text_of(when.replace('</span>', ' </span>')),
            'title': text_of(title),
            'Sanskrit name': text_of(names.replace('</span>', ' </span>')),
            'summary': text_of(blurb),
            'stages': text_of(stages_line),
            'book': text_of('<br' + from_line),
        }
        want = {
            'numeral and day': f"{c['numeral']} {c['day']}",
            'title': c['title'],
            'Sanskrit name': f"{c['deva']} {c['iast']}",
            'summary': c['blurb'],
            'stages': 'Stages: ' + ' '.join(n + '.' for n in c['stages']),
            'book': 'From the ' + c['parva'].replace(' · ', ' and the ') + '.',
        }
        wrong = [f'{k} ({got[k]!r}, the game has {want[k]!r})' for k in want if got[k] != want[k]]
        if wrong:
            report.fail(f"chapter {c['numeral']} on the page differs from the game's in its " + '; '.join(wrong))
        else:
            report.ok(f"chapter {c['numeral']}, {c['title']}: day, names, summary, stages and book are the game's own")

    # its astras: each card must give the game's name, Devanagari, gloss and effect, the chapter that
    # brings the weapon, and what it costs
    astras = []
    for m in re.finditer(r"\{\s*id: '\w+',(.*?)\n  \},", ASTRAS_TS.read_text(encoding='utf-8'), re.S):
        fields = {k: ts_string(val) for k, val in re.findall(r"(\w+): '((?:[^'\\]|\\.)*)'", m.group(1))}
        numbers = dict(re.findall(r'(\w+): (\d+),', m.group(1)))
        astras.append({**fields, 'cost': int(numbers['cost']), 'unlock': int(numbers['unlock'])})
    if not astras:
        report.fail('no astras could be read from src/combat/astras.ts')
    listing = (re.search(r'<ul class="astras">(.*?)</ul>', body, re.S) or [None, ''])[1]
    cards = re.findall(
        r'<li><span lang="sa-Latn">(.*?)</span><span class="dv" lang="sa">(.*?)</span>.*?<p class="gloss">(.*?)</p>\s*'
        r'<p class="does">(.*?)</p>\s*<p class="label">(.*?)</p>\s*</li>', listing, re.S)
    if len(cards) != len(astras):
        report.fail(f'the page lists {len(cards)} astras; the game has {len(astras)}')
    for a, card in zip(astras, cards):
        got = dict(zip(('name', 'Devanagari', 'gloss', 'effect', 'chapter and cost'), (text_of(part) for part in card)))
        opens = chapters[a['unlock']]['numeral'] if a['unlock'] < len(chapters) else '?'
        want = {'name': a['name'], 'Devanagari': a['deva'], 'gloss': a['gloss'], 'effect': a['effect'],
                'chapter and cost': f"From chapter {opens} · {a['cost']} tejas"}
        wrong = [f'{k} ({got[k]!r}, the game has {want[k]!r})' for k in want if got[k] != want[k]]
        if wrong:
            report.fail(f"the astra {a['name']} on the page differs from the game's in its " + '; '.join(wrong))
        else:
            report.ok(f"{a['name']}: name, Devanagari, gloss, effect, chapter and cost are the game's own")

    # its warriors: what stands outside quotation marks must be the game's own telling, word for word;
    # each name in Devanagari must spell the name beside it; and each day named must be a chapter's day
    spoken = [re.sub(r'\s+', ' ', lit) for path in (CODEX_TS, *CHAPTER_TS) for lit in ts_literals(path.read_text(encoding='utf-8'))]
    told = [text_of(passage) for passage in re.findall(r'<p data-told>(.*?)</p>', body, re.S)]
    if not told:
        report.fail("no passage on the page is marked as the game's own telling: has the way they are written changed?")
    for passage in told:
        # a card may open in the middle of one of the game's sentences, and so with a capital of its own
        if any(form in line for line in spoken for form in (passage, passage[:1].lower() + passage[1:])):
            report.ok(f"“{passage[:48]}…” is the game's own telling")
        else:
            report.fail(f"the page gives “{passage[:70]}…” as the game's own telling, and the game does not say it")
    cast = (re.search(r'<ul class="cast[^"]*">(.*?)</ul>', body, re.S) or [None, ''])[1]
    names = re.findall(r'<p class="label">(.*?)</p>\s*<h3>(.*?)<span lang="sa">(.*?)</span></h3>', cast, re.S)
    if len(names) != len(told):
        report.fail(f'the page shows {len(names)} warriors with a name and {len(told)} with a telling')
    days = {c['day'] for c in chapters}
    for kicker, name, deva in names:
        kicker, name, deva = text_of(kicker), text_of(name), text_of(deva)
        if common_spelling(deva) != name.lower():
            report.fail(f'{name} is written {deva} on the page, which reads {common_spelling(deva)}')
        elif kicker.endswith(' day') and kicker not in days:
            report.fail(f'{name} is placed on "{kicker}", which is not the day of any chapter')
        else:
            report.ok(f'{name} {deva}, {kicker}')

    # the days it marks on its line of eighteen are the days of the chapters
    marks = re.findall(r'<span(?: class="(on)")?>(\d*)</span>', (re.search(r'<div class="days"[^>]*>(.*?)</div>', body, re.S) or [None, ''])[1])
    marked = [int(n) for on, n in marks if on]
    played = [ORDINALS.index(c['day'].split()[1]) + 1 for c in chapters if c['day'].split()[1] in ORDINALS]
    if len(marks) != 18 or marked != played or any((on == '') != (n == '') for on, n in marks):
        report.fail(f'the line of days has {len(marks)} marks and picks out {marked}; the chapters are fought on days {played} of 18')
    else:
        report.ok(f'the line of eighteen days picks out {marked}')

    # the picture other sites show for this page is the size the page says it is
    og = {k: v for k, v in re.findall(r'<meta property="og:image:(width|height)" content="(\d+)"', page)}
    try:
        shape = jpeg_shape(ROOT / 'public' / 'og.jpg')
    except (OSError, ValueError, struct.error, IndexError) as err:
        report.fail(f'public/og.jpg: {err}')
    else:
        said_shape = (int(og.get('width', 0)), int(og.get('height', 0)))
        if said_shape != shape:
            report.fail(f'public/og.jpg is {shape[0]}x{shape[1]}; the page says {said_shape[0]}x{said_shape[1]}')
        else:
            report.ok(f'og.jpg: {shape[0]}x{shape[1]}, and the page says so')

    # the trailer is as long as the page says
    said = re.search(r'Play the trailer · (\d+) seconds', text_of(body))
    in_head = re.search(r'"duration": "PT(\d+)S"', page)
    for film in ('trailer-l.mp4', 'trailer-p.mp4'):
        try:
            length = mp4_seconds(MEDIA / film)
        except (OSError, ValueError, struct.error) as err:
            report.fail(f'public/media/{film}: {err}')
            continue
        if not said or not in_head or int(said.group(1)) != round(length) or int(in_head.group(1)) != round(length):
            report.fail(f'{film} plays for {length:.1f} s; the page says {said.group(1) if said else "nothing"} and its head says {in_head.group(1) if in_head else "nothing"}')
        else:
            report.ok(f'{film}: {length:.1f} s, and the page says {said.group(1)} seconds')

    # its numbers
    counted = {
        'chapters': len(chapters), 'stages': sum(len(c['stages']) for c in chapters), 'astras': len(astras),
        'verses of the Gita': len(verses), 'verses': len(verses),
        'quotations-notes': len(read_quotations(SOURCES_MD.read_text(encoding='utf-8'))),
        'quotations-game': sum(len(game_quotations(p)) for p in (CODEX_TS, ASTRAS_TS)),
    }
    given = [(label, int(n)) for n, label in re.findall(r'<li><b>(\d+)</b><span class="label">([^<]+)</span></li>', body)]
    given += [(key, int(n)) for key, n in re.findall(r'<dt data-count="([\w-]+)">(\d+)</dt>', body)]
    if len(given) < 7:
        report.fail(f'only {len(given)} of the numbers on the page could be read: has the way they are written changed?')
    for label, n in given:
        if label not in counted:
            report.fail(f'the page gives a number for "{label}", which is not counted here')
        elif counted[label] != n:
            report.fail(f'the page says {n} for "{label}"; the count is {counted[label]}')
        else:
            report.ok(f'{n} {label}')
    # and the same numbers where the page spells them out
    for word, noun in re.findall(r'\b([A-Z]?[a-z]+) (verses of the Gita|chapters|weapons called down by name)\b', text_of(body)):
        if word.lower() in NUMBER_WORDS:
            want = counted[{'verses of the Gita': 'verses', 'chapters': 'chapters', 'weapons called down by name': 'astras'}[noun]]
            if NUMBER_WORDS.index(word.lower()) != want:
                report.fail(f'the page says "{word} {noun}"; the count is {want}')
            else:
                report.ok(f'"{word} {noun}"')


def main() -> int:
    parser = argparse.ArgumentParser(description='Check the game\'s quotations against their sources.')
    parser.add_argument('--refs', type=Path, default=ROOT / '.cache' / 'sources', help='where the reference texts are kept')
    parser.add_argument('--offline', action='store_true', help='do not download anything')
    parser.add_argument('-v', '--verbose', action='store_true', help='list every item checked')
    args = parser.parse_args()
    download = not args.offline
    report = Report(args.verbose)

    for name in REFERENCES:
        path = fetch(name, args.refs, download)
        if fingerprint(path) != REFERENCES[name][1]:
            report.note(f'{name} is not the copy this repository was last checked against; the results below are for the copy at hand')

    verses = read_verses(VERSES_TS.read_text(encoding='utf-8'))
    if not verses:
        report.fail('no verses could be read from src/campaign/verses.ts')
    check_verses(report, verses, args.refs / 'verse.json')
    sections = read_volumes(args.refs, download)
    check_quotations(report, sections)
    check_game_text(report, sections, verses)
    check_verse_table(report, verses)
    check_home_page(report, sections, verses)

    print()
    if report.failures:
        print(f'{report.failures} problem(s) found.')
        return 1
    print('All quotations agree with their sources.' + (f' ({report.notes} note(s) above.)' if report.notes else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
