#!/usr/bin/env python
"""Search the WHOLE corpus for better matches of rows the v6 audit orphaned.

Run from the hadeeth_id repo root, after scripts/audit_links_v6_matn.py:

  python scripts/rematch_cross_corpus.py            # all orphan rows
  python scripts/rematch_cross_corpus.py --min-shared 2 --top 40

Why: scripts/rematch_dropped_v6.py can only re-check what v6's near pass
already proposed. If v6's index (df cap 400, >=2 shared 3-shingles) missed a
row, nothing in the pool will find it. This pass searches every serving row
for the orphans instead of trusting the old candidate set.

Bounded by design (memory stays small):
  1. Collect the sampled 3-word shingles of the ORPHAN rows only.
  2. One scan of the corpus keeps postings for those shingles only, with a
     df cap -- the index is sized by the questions, not the corpus.
  3. Per orphan: rows sharing >= min_shared shingles are candidates; the top
     N by shared count are scored with the same matn scorer as the audit.
  4. A proposal survives only when the best score >= 0.5 and the runner-up
     (a different target row) is at least 0.15 behind.

Cross-book candidates outrank same-book ones: a repeat inside the collection
the reader is already in is worth less than a narration from another book.

Output (nothing is modified in place):
  Map From Muse/matan-map-v6/Update/audit/rematch_corpus_<dataset>.ndjson
  Map From Muse/matan-map-v6/Update/audit/rematch_corpus_report.json
"""
import array
import json
import os
import sys
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import audit_links_v6_matn as m  # noqa: E402

MAP_DIR = 'Map From Muse/matan-map-v6'
AUDIT = f'{MAP_DIR}/Update/audit'
API = 'export_site/api'
DATA_API = 'data/api'
DF_CAP = 400
MARGIN = 0.15
FLOOR = 0.5

# Datasets as the map names them: (dataset, directory book name, file).
DATASETS = [
    ('abudawud', 'abudawud'), ('adab', 'adab'), ('ahmad', 'ahmad'),
    ('bukhari', 'bukhari'), ('bulugh', 'bulugh'), ('darimi', 'darimi'),
    ('daruquthni', 'daruquthni'), ('ibnmajah', 'ibnmajah'),
    ('ibnuhibban', 'ibnuhibban'), ('ibnukhuzaimah', 'ibnukhuzaimah'),
    ('maani', 'maani'), ('malik', 'malik'), ('masabih', 'masabih'),
    ('mishkat', 'mishkat'), ('muntaqa', 'muntaqa'), ('muslim', 'muslim'),
    ('mustadrak', 'mustadrak'), ('nasai', 'nasai'), ('nawawi', 'nawawi'),
    ('qudsi', 'qudsi'), ('riyad', 'riyad'), ('riyad_arab', 'riyad_arab'),
    ('shah', 'shah'), ('shamail', 'shamail'), ('syafii', 'syafii'),
    ('tabarani', 'tabarani'), ('tirmidhi', 'tirmidhi'), ('umdat', 'umdat'),
    ('fawaz_abudawud', 'abudawud'), ('fawaz_bukhari', 'bukhari'),
    ('fawaz_ibnmajah', 'ibnmajah'), ('fawaz_malik', 'malik'),
    ('fawaz_muslim', 'muslim'), ('fawaz_nasai', 'nasai'),
    ('fawaz_tirmidhi', 'tirmidhi'),
]


def path_for(dataset, book):
    if dataset.startswith('fawaz_'):
        p = f'{API}/fawaz/{book}.ndjson'
        return p if os.path.exists(p) else None
    p = f'{API}/{book}.ndjson'
    if os.path.exists(p):
        return p
    p = f'{DATA_API}/{book}.ndjson'
    return p if os.path.exists(p) else None


def sampled(words, stride=2):
    """Half the 3-word shingles, by position -- deterministic and cheap."""
    if len(words) < 3:
        return {tuple(words)} if words else set()
    return {tuple(words[i:i + 3]) for i in range(0, len(words) - 2, stride)}


def load_orphans(only):
    orphans = {}
    for name in sorted(os.listdir(AUDIT)):
        if not name.startswith('scored_') or not name.endswith('.ndjson'):
            continue
        dataset = name[len('scored_'):-len('.ndjson')]
        if only and dataset not in only:
            continue
        has = defaultdict(bool)
        for line in open(os.path.join(AUDIT, name), encoding='utf-8'):
            r = json.loads(line)
            if r['bucket'] in ('keep', 'demote'):
                has[r['src']] = True
        # A row qualifies when it appears only with dropped edges.
        rows = {}
        for line in open(os.path.join(AUDIT, name), encoding='utf-8'):
            r = json.loads(line)
            book, num = r['src'].split(':', 1)
            rows[(book, num)] = True
        for (book, num) in rows:
            if not has[f'{dataset}:{book}:{num}']:
                orphans[(dataset, book, num)] = None
    return orphans


def main(argv):
    only = [a for a in argv if not a.startswith('--')]
    min_shared = 2
    top = 40
    if '--min-shared' in argv:
        min_shared = int(argv[argv.index('--min-shared') + 1])
        only = [a for a in only if a != str(min_shared)]
    if '--top' in argv:
        top = int(argv[argv.index('--top') + 1])
        only = [a for a in only if a != str(top)]

    orphans = load_orphans(only)
    print(f'orphan rows: {len(orphans)}', flush=True)
    if not orphans:
        return

    # 1. Query shingles: only the orphan rows' own sampled shingles.
    queries = {}
    for key in orphans:
        dataset, book, num = key
        r = m.row(dataset, book, num)
        words = r.words if r is not None else []
        if len(words) < 8:
            # matn extraction may have failed on this row; the full text is a
            # fairer query than a 3-token fragment.
            full = m.norm(m.book_rows(dataset, book).get(num, ''))
            words = full.split()
        queries[key] = sampled(words)
    qset = set()
    for s in queries.values():
        qset |= s
    print(f'query shingles: {len(qset)}', flush=True)

    # 2. One corpus scan, postings for query shingles only, df-capped.
    postings = defaultdict(lambda: array.array('i'))
    ids = []
    for dataset, book in DATASETS:
        p = path_for(dataset, book)
        if not p:
            continue
        with open(p, encoding='utf-8') as f:
            for line in f:
                if not line.strip():
                    continue
                row = json.loads(line)
                num = str(row.get('hadith_number'))
                words = m.matn_words(m.norm(row.get('text_ar') or ''))
                idx = len(ids)
                ids.append((dataset, book, num))
                for sh in sampled(words):
                    if sh in qset:
                        arr = postings[sh]
                        if len(arr) < DF_CAP:
                            arr.append(idx)
        print(f'  indexed {dataset}', flush=True)

    # 3. Candidate rows per orphan by shared-shingle count.
    report = {}
    for dataset in sorted({k[0] for k in orphans}):
        mine = {k: v for k, v in queries.items() if k[0] == dataset}
        shared = defaultdict(int)
        for key, shs in mine.items():
            counts = defaultdict(int)
            for sh in shs:
                for idx in postings.get(sh, ()):
                    counts[idx] += 1
            cand = [(n, ids[i]) for i, n in counts.items() if n >= min_shared]
            cand.sort(reverse=True)
            shared[key] = cand[:top]
        out = []
        stats = Counter()
        for key, cand in shared.items():
            _, book, num = key
            src = m.row(dataset, book, num)
            if src is None:
                stats['src_unresolved'] += 1
                continue
            scored = []
            for n, (ds, bk, tnum) in cand:
                if ds == dataset and bk == book and tnum == num:
                    continue
                c4, r2, bucket = m.score(src, m.row(ds, bk, tnum))
                if c4 is None:
                    continue
                if ds.startswith('fawaz_') and not dataset.startswith('fawaz_'):
                    continue
                scored.append((0 if ds == dataset else 1, c4, r2, bucket, f'{ds}:{bk}:{tnum}', n))
            if not scored:
                stats['no_candidates'] += 1
                continue
            scored.sort(reverse=True)
            best = scored[0]
            second = next((s for s in scored[1:] if s[4] != best[4]), None)
            second_c4 = second[1] if second else 0.0
            if best[1] < FLOOR:
                stats['best_below_floor'] += 1
                continue
            if best[1] - second_c4 < MARGIN:
                stats['ambiguous'] += 1
                continue
            stats['relinked'] += 1
            out.append({
                'src': f'{dataset}:{book}:{num}',
                'tgt': best[4],
                'c4': best[1],
                'r2': best[2],
                'bucket': best[3],
                'shared': best[5],
                'kind': 'cross_book' if best[0] else 'same_book',
                'runner_up': second[4] if second else None,
                'runner_up_c4': second_c4 if second else None,
            })
        p = os.path.join(AUDIT, f'rematch_corpus_{dataset}.ndjson')
        with open(p, 'w', encoding='utf-8') as f:
            for r in out:
                f.write(json.dumps(r, ensure_ascii=False) + '\n')
        report[dataset] = {'orphans': len(mine), **stats}
        print(f'{dataset:>15} orphans={len(mine):>4} relinked={stats["relinked"]:>4} '
              f'ambiguous={stats["ambiguous"]:>3} below_floor={stats["best_below_floor"]:>4}', flush=True)
    with open(os.path.join(AUDIT, 'rematch_corpus_report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=1, ensure_ascii=False)
    tot = Counter()
    for v in report.values():
        for k, n in v.items():
            if k != 'orphans':
                tot[k] += n
    print('total', dict(tot))


if __name__ == '__main__':
    main(sys.argv[1:])
