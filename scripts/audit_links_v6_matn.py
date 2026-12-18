#!/usr/bin/env python
"""Score every edge in the Muse v6 links package against source Arabic matn.

Run from the hadeeth_id repo root (g:/hadeeth_id):

  python scripts/audit_links_v6_matn.py                 # all 35 link files
  python scripts/audit_links_v6_matn.py bukhari muslim  # only these
  python scripts/audit_links_v6_matn.py --sample 500     # quick eyeball pass

Why: `confidence` in the links files is the builder's label (and `score` is
null), not a measurement. A `confirmed` edge can be a commentary paraphrase or
a plain mismatch. This resolves both ends to their serving rows and re-measures
the matn, so the map is gated on text rather than on its own claims.

Scoring, per the linkage skill:
  - normalize Arabic (tashkeel, tatweel, alef/ya/ta-marbuta, punctuation)
  - strip the isnad: cut everything before the LAST Prophet-speech marker
    (قال رسول الله / أن رسول الله / عن النبي / قال النبي), else keep the tail
    half -- raw containment punishes a good link when one side is isnad+matn
    and the other only a quoted matn
  - 4-word shingle containment, best direction (c4)
  - 2-word shingle recall, best direction (r2)

Buckets: keep c4 >= 0.5, demote 0.3 <= c4 < 0.5, drop c4 < 0.3.
Short matans (<8 tokens) are scored on r2 discounted, because one shared
4-shingle already yields c4 = 1.0 on a 5-token text.

Output: Map From Muse/matan-map-v6/Update/audit/
  scored_<dataset>.ndjson  one row per edge: source, target, c4, r2, bucket
  summary.json             per-file and per-bucket counts, score percentiles
Nothing in the existing map is modified -- this is read-only measurement.
"""
import json
import os
import re
import sys
from collections import Counter, defaultdict

LINKS_DIR = 'Map From Muse/matan-map-v6/Update/links'
OUT_DIR = 'Map From Muse/matan-map-v6/Update/audit'
API = 'export_site/api'
DATA_API = 'data/api'

DIAC = re.compile(r'[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]')
# Typographic variants of the same letter across Arabic-script languages
# (Urdu/Persian forms in the source rows, Arabic forms in the targets). Folding
# them is not transliteration: ک and ك are the same kaf, only a different font
# tradition. Letters that are genuinely distinct in Urdu (ٹ ڈ ڑ گ چ پ ژ) are
# left alone.
VARIANTS = str.maketrans({
    '\u06a9': '\u0643',  # ک -> ك
    '\u06aa': '\u0643',  # ڪ -> ك
    '\u06cc': '\u064a',  # ی -> ي
    '\u06d0': '\u064a',  # ې -> ي
    '\u06d2': '\u064a',  # ے -> ي
    '\u06c1': '\u0647',  # ہ -> ه
    '\u06be': '\u0647',  # ھ -> ه
    '\u06c3': '\u0647',  # ۃ -> ه
    '\u06ba': '\u0646',  # ں -> ن
    '\u06c0': '\u0647',  # ۀ -> ه
})
MARKERS = [
    ('قال', 'رسول', 'الله'),
    ('أن', 'رسول', 'الله'),
    ('عن', 'النبي'),
    ('قال', 'النبي'),
]

KEEP, DEMOTE = 0.5, 0.3
SHORT = 8
# Bigram recall alone is not enough: a shared opening formula ("عن النبي قال",
# "اذا حدث كذب") scores r2 high on unrelated hadiths, and two variants of the
# same narration can score c4 low because one side adds or reorders clauses.
# A row is kept only when it is strong on both, or clearly dominant on one.
STRONG = 0.5
WEAK_C4 = 0.3


def bucket_for(c4, r2):
    if c4 >= STRONG or (c4 >= WEAK_C4 and r2 >= 0.75):
        return 'keep'
    if c4 >= WEAK_C4 or r2 >= 0.6:
        return 'demote'
    return 'drop'


def norm(s):
    if not s:
        return ''
    s = DIAC.sub('', s).translate(VARIANTS)
    s = re.sub(r'[\u0625\u0623\u0622\u0671]', '\u0627', s)
    s = s.replace('\u0649', '\u064a').replace('\u0629', '\u0647')
    return ' '.join(re.sub(r'[^\w\s]', ' ', s).split())


# Boilerplate that inflates every score: the salawat after the Prophet's name.
SALAWAT = [
    ('صلي', 'الله', 'عليه', 'وسلم'),
    ('صلي', 'الله', 'عليه', 'و', 'سلم'),
    ('صل', 'الله', 'عليه', 'وسلم'),
]
# Trailing attribution = metadata, not matn (same strip v6 applies to matching).
TAKHRIJ = {'رواه', 'متفق', 'اخرجه', 'اخرجة', 'الحديث', 'اورد'}


def strip_takhrij(words):
    """Cut a trailing `رواه ...` / `متفق عليه ...` attribution sitting past the midpoint."""
    half = len(words) // 2
    for i in range(len(words) - 1, half - 1, -1):
        if words[i] in TAKHRIJ:
            return words[:i]
    return words


def drop_salawat(words):
    out, i = [], 0
    while i < len(words):
        for pat in SALAWAT:
            if tuple(words[i:i + len(pat)]) == pat:
                i += len(pat)
                break
        else:
            out.append(words[i])
            i += 1
    return out


def matn_words(text):
    """Normalized matn words: what follows the last Prophet-speech marker.

    The marker itself is dropped -- "ان رسول الله" is a formula every row
    shares and it inflates containment. With no marker (a Companion's report,
    a commentary quote) a short text is kept whole, and a long one is cut to
    its tail half to skip the leading isnad.
    """
    w = strip_takhrij(drop_salawat(text.split()))
    if not w:
        return w
    last = -1
    for marker in MARKERS:
        m = len(marker)
        for i in range(len(w) - m, -1, -1):
            if tuple(w[i:i + m]) == marker:
                last = max(last, i + m)
                break
    if last >= 0 and len(w) - last >= 4:
        return w[last:]
    if len(w) <= 10:
        return w
    return w[len(w) // 2:]


def shingles(words, n):
    if len(words) < n:
        return {tuple(words)} if words else set()
    return {tuple(words[i:i + n]) for i in range(len(words) - n + 1)}


class Row:
    __slots__ = ('words', 's4', 's2', 'ok')

    def __init__(self, words):
        self.words = words
        self.s4 = shingles(words, 4)
        self.s2 = shingles(words, 2)
        self.ok = len(words) >= 3


def path_for(book, dataset=None):
    if dataset and dataset.startswith('fawaz'):
        # The fawaz edition of a collection sits at api/fawaz/<book>.ndjson;
        # `book` may arrive as the dataset name itself (fawaz_bukhari).
        name = book[len('fawaz_'):] if book.startswith('fawaz_') else book
        p = f'{API}/fawaz/{name}.ndjson'
        return p if os.path.exists(p) else None
    p = f'{API}/{book}.ndjson'
    if os.path.exists(p):
        return p
    p = f'{DATA_API}/{book}.ndjson'
    return p if os.path.exists(p) else None


_files, _rows = {}, {}


def book_rows(dataset, book):
    key = (dataset, book)
    if key in _rows:
        return _rows[key]
    p = path_for(book, dataset)
    d = {}
    if p:
        with open(p, encoding='utf-8') as f:
            for line in f:
                if not line.strip():
                    continue
                r = json.loads(line)
                d[str(r.get('hadith_number'))] = r.get('text_ar') or ''
    _rows[key] = d
    return d


_row_cache = {}
_ROW_CACHE_MAX = 8000


def row(dataset, book, number):
    key = (dataset, book, str(number))
    hit = _row_cache.get(key)
    if hit is not None:
        # refresh recency: the source row of a block of edges stays hot
        _row_cache.pop(key, None)
        _row_cache[key] = hit
        return hit
    text = book_rows(dataset, book).get(str(number))
    r = Row(matn_words(norm(text))) if text else None
    _row_cache[key] = r
    if len(_row_cache) > _ROW_CACHE_MAX:
        _row_cache.pop(next(iter(_row_cache)))
    return r


def contain(a, b):
    return len(a & b) / len(a) if a else 0.0


def score(src, tgt):
    if src is None or tgt is None or not src.ok or not tgt.ok:
        return None, None, 'unresolved'
    c4 = max(contain(src.s4, tgt.s4), contain(tgt.s4, src.s4))
    r2 = max(contain(src.s2, tgt.s2), contain(tgt.s2, src.s2))
    if min(len(src.words), len(tgt.words)) < SHORT:
        # One shared 4-shingle already yields c4 = 1.0 on a 5-token text, so a
        # short matn is scored on bigram recall discounted, never promoted.
        eff = 0.6 * r2
        bucket = 'keep' if eff >= KEEP else ('demote' if eff >= DEMOTE else 'drop')
    else:
        bucket = bucket_for(c4, r2)
    return round(c4, 4), round(r2, 4), bucket


def pct(xs, f):
    return round(sum(1 for x in xs if x >= f) / len(xs), 4) if xs else None


def quartiles(xs):
    if not xs:
        return {}
    xs = sorted(xs)
    n = len(xs)
    return {
        'n': n,
        'min': xs[0],
        'p10': xs[n // 10],
        'p25': xs[n // 4],
        'median': xs[n // 2],
        'p75': xs[3 * n // 4],
        'p90': xs[9 * n // 10],
        'max': xs[-1],
        'ge_0.3': pct(xs, 0.3),
        'ge_0.5': pct(xs, 0.5),
        'ge_0.75': pct(xs, 0.75),
    }


def main(argv):
    only = [a for a in argv if not a.startswith('--')]
    sample = None
    if '--sample' in argv:
        sample = int(argv[argv.index('--sample') + 1])
        only = [a for a in only if a != str(sample)]
    os.makedirs(OUT_DIR, exist_ok=True)
    files = sorted(f for f in os.listdir(LINKS_DIR) if f.endswith('_v6.json'))
    if only:
        files = [f for f in files if any(o in f for o in only)]
    summary = {}
    for name in files:
        dataset = name[len('links_'):-len('_v6.json')]
        links = json.load(open(os.path.join(LINKS_DIR, name), encoding='utf-8'))
        out, scores = [], []
        counts = Counter()
        per_target = defaultdict(list)
        for k, targets in links.items():
            if not targets:
                continue
            src = row(dataset, dataset, k)
            for t in targets:
                c4, r2, bucket = score(src, row(t['dataset'], t['book'], t['hadith_number']))
                counts[bucket] += 1
                counts[f"conf:{t.get('confidence', '?')}"] += 1
                if bucket == 'unresolved':
                    counts[f"unresolved:{t['dataset']}"] += 1
                    continue
                scores.append(c4)
                per_target[t['dataset']].append(c4)
                out.append({
                    'src': f'{dataset}:{k}',
                    'tgt': f"{t['dataset']}:{t['book']}:{t['hadith_number']}",
                    'conf': t.get('confidence', ''),
                    'basis': t.get('basis', ''),
                    'c4': c4,
                    'r2': r2,
                    'bucket': bucket,
                })
                if sample and len(out) >= sample:
                    break
            if sample and len(out) >= sample:
                break
        p = os.path.join(OUT_DIR, f'scored_{dataset}.ndjson')
        with open(p, 'w', encoding='utf-8') as f:
            for r in out:
                f.write(json.dumps(r, ensure_ascii=False) + '\n')
        summary[dataset] = {
            'edges': sum(counts[b] for b in ('keep', 'demote', 'drop', 'unresolved')),
            'buckets': {b: counts[b] for b in ('keep', 'demote', 'drop', 'unresolved')},
            'by_confidence': {c.split(':', 1)[1]: counts[c] for c in counts if c.startswith('conf:')},
            'unresolved_by_target': {k.split(':', 1)[1]: v for k, v in counts.items() if k.startswith('unresolved:') and k != 'unresolved'},
            'score': quartiles(scores),
            'per_target_ge_0.3': {
                d: pct(v, 0.3) for d, v in sorted(per_target.items(), key=lambda kv: -len(kv[1]))
            },
        }
        s = summary[dataset]['score']
        print(f"{dataset:>14}  edges={summary[dataset]['edges']:>6}  "
              f"keep={counts['keep']:>6} demote={counts['demote']:>6} drop={counts['drop']:>6} "
              f"unres={counts['unresolved']:>5}  median={s.get('median')} >=0.5={s.get('ge_0.5')}",
              flush=True)
    with open(os.path.join(OUT_DIR, 'summary.json'), 'w', encoding='utf-8') as f:
        json.dump(summary, f, indent=1, ensure_ascii=False)
    print('wrote', os.path.join(OUT_DIR, 'summary.json'))


if __name__ == '__main__':
    main(sys.argv[1:])
