"""Build `assets/data/rawi_book_counts.json` from the CDN profiles export.

The per-book narration split lives in `rawis/profiles.ndjson` (`book_counts` on
each profile), which the app never loads — it only reads `rawis/rawis.ndjson`
(totals) and the profile by byte range. So the narrator page could only show
the total, never the 9-book breakdown the web renders.

This writes a compact { rawi_id: [9 ints in BOOKS order] } map, keyed exactly as
the roster ids the app uses. Profiles without `book_counts` are omitted rather
than zero-filled: a missing entry means "unknown", which the page prints as a
dash instead of pretending every book has zero narrations.

Usage (from the mobile repo root):
    python tool/build_rawi_book_counts.py
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
# Inputs are the CDN exports, not shipped in the repo. Point at them with
# RAWI_ROSTER / RAWI_PROFILES (default: alongside the output).
ROSTER = os.environ.get('RAWI_ROSTER') or os.path.join(ROOT, 'assets', 'data', 'rawis.ndjson')
PROFILES = os.environ.get('RAWI_PROFILES') or os.path.join(ROOT, 'assets', 'data', 'rawis_profiles.ndjson')
OUT = os.path.join(ROOT, 'assets', 'data', 'rawi_book_counts.json')

# Order the app renders. The web's book_counts keys.
BOOKS = ['bukhari', 'muslim', 'abudaud', 'tirmidzi', 'nasai', 'ibnumajah',
         'ahmad', 'malik', 'darimi']


def count_of(value):
    m = re.match(r'\d+', str(value or '').strip())
    return int(m.group(0)) if m else 0


def main():
    if not os.path.exists(PROFILES):
        raise SystemExit(f'missing {PROFILES} — pull it from the CDN first')

    profile = {}
    with open(PROFILES, encoding='utf-8') as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except ValueError:
                continue
            data = row.get('data') or {}
            books = data.get('book_counts')
            if isinstance(books, dict) and any(books.values()):
                profile[str(row.get('_key'))] = books

    out = {}
    roster = 0
    with open(ROSTER, encoding='utf-8') as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except ValueError:
                continue
            roster += 1
            rid = str(row.get('rawi_id'))
            books = profile.get(rid)
            if books is None:
                continue
            out[rid] = [int(books.get(b) or 0) for b in BOOKS]

    with open(OUT, 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))

    print(f'roster rows {roster}, profiles with book_counts {len(profile)}, written {len(out)}')
    print(f'bytes {os.path.getsize(OUT)}')


if __name__ == '__main__':
    main()
