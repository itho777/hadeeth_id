#!/usr/bin/env python
"""Re-match rows whose v6 edges were all dropped by the matn audit.

Run from the hadeeth_id repo root, AFTER scripts/audit_links_v6_matn.py:

  python scripts/rematch_dropped_v6.py                 # all rows with only dropped edges
  python scripts/rematch_dropped_v6.py --limit 200     # quick pass
  python scripts/rematch_dropped_v6.py bukhari nasai   # only these source datasets

Why: dropping a bad edge is not the same as finding the right one. When every
edge of a row scored below 0.3, the row is unlinked rather than mislinked, and
the map's near/review tiers are where a better candidate may already sit.

Method:
  1. Read scored_<dataset>.ndjson; a source row qualifies when it has at least
     one scored edge and none in keep/demote.
  2. Candidate pool = every target the v6 near file proposed for that row
     (matan_map_review.ndjson is a separate file with its own tier; it is not
     silently promoted -- review-tier candidates can only reach 'demote').
  3. Score each candidate with the same matn scorer as the audit.
  4. Keep the best candidate per target row only when it is unambiguous: best
     score >= 0.5 and second best at least MARGIN below it. Two near-equal
     candidates mean the row is too generic to re-link ("the best is X" would
     be a guess).
  5. Write proposals, never the live map:
     Update/audit/rematch_<dataset>.ndjson  {src, tgt, c4, r2, bucket, old}
     and a _report section in rematch_report.json.

Nothing in Map From Muse/matan-map-v6/Update/links is modified.
"""
import json
import os
import sys
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import audit_links_v6_matn as m  # noqa: E402

MAP_DIR = 'Map From Muse/matan-map-v6'
NEAR = f'{MAP_DIR}/matan_map_near.ndjson'
AUDIT = f'{MAP_DIR}/Update/audit'
MARGIN = 0.15
FLOOR = 0.5


def load_pool():
    """(dataset, book, number) -> set of near-file candidate keys."""
    pool = defaultdict(set)
    with open(NEAR, encoding='utf-8') as f:
        for line in f:
            d = json.loads(line)
            a, b = d.get('a') or {}, d.get('b') or {}
            ka = (a.get('dataset'), a.get('book'), str(a.get('hadith_number')))
            kb = (b.get('dataset'), b.get('book'), str(b.get('hadith_number')))
            if not all(ka) or not all(kb):
                continue
            pool[ka].add(kb)
            pool[kb].add(ka)
    return pool


def main(argv):
    only = [a for a in argv if not a.startswith('--')]
    limit = None
    if '--limit' in argv:
        limit = int(argv[argv.index('--limit') + 1])
        only = [a for a in only if a != str(limit)]
    pool = load_pool()
    report = {}
    for name in sorted(os.listdir(AUDIT)):
        if not name.startswith('scored_') or not name.endswith('.ndjson'):
            continue
        dataset = name[len('scored_'):-len('.ndjson')]
        if only and dataset not in only:
            continue
        rows = [json.loads(l) for l in open(os.path.join(AUDIT, name), encoding='utf-8')]
        by_src = defaultdict(list)
        for r in rows:
            by_src[r['src']].append(r)
        orphans = [s for s, rs in by_src.items()
                   if not any(r['bucket'] in ('keep', 'demote') for r in rs)]
        if limit:
            orphans = orphans[:limit]
        out = []
        stats = Counter()
        for src in orphans:
            book, number = src.split(':', 1)
            src_row = m.row(dataset, book, number)
            if src_row is None:
                stats['src_unresolved'] += 1
                continue
            cands = []
            for key in pool.get((dataset, book, number), ()):
                ds, bk, n = key
                if ds == dataset and bk == book and n == number:
                    continue
                # fawaz_* is the same collection in another edition, never a
                # metadata source for this row (linkage skill, hard rules).
                if ds.startswith('fawaz_') and not dataset.startswith('fawaz_'):
                    continue
                c4, r2, bucket = m.score(src_row, m.row(ds, bk, n))
                if c4 is None:
                    continue
                # Cross-book targets first: a same-book hit is a repeat or a
                # variant inside the collection the reader is already in, which
                # is worth far less than a narration from another book.
                cross = 0 if ds == dataset else 1
                cands.append((cross, c4, r2, bucket, f'{ds}:{bk}:{n}'))
            if not cands:
                stats['no_candidates'] += 1
                continue
            cands.sort(reverse=True)
            best = cands[0]
            second = cands[1][1] if len(cands) > 1 else 0.0
            if best[1] < FLOOR:
                stats['best_below_floor'] += 1
                continue
            if best[1] - second < MARGIN:
                stats['ambiguous'] += 1
                continue
            stats['relinked'] += 1
            out.append({
                'src': src,
                'tgt': best[4],
                'c4': best[1],
                'r2': best[2],
                'bucket': best[3],
                # same-book hits are repeats/variants inside the collection the
                # reader already is in; cross-book is what linked data is for.
                'kind': 'cross_book' if best[0] else 'same_book',
                'old': sorted({r['tgt'] for r in by_src[src]}),
            })
        p = os.path.join(AUDIT, f'rematch_{dataset}.ndjson')
        with open(p, 'w', encoding='utf-8') as f:
            for r in out:
                f.write(json.dumps(r, ensure_ascii=False) + '\n')
        report[dataset] = {'orphans': len(orphans), **stats}
        print(f'{dataset:>15} orphans={len(orphans):>5} relinked={stats["relinked"]:>5} '
              f'ambiguous={stats["ambiguous"]:>4} below_floor={stats["best_below_floor"]:>4} '
              f'no_candidates={stats["no_candidates"]:>4}', flush=True)
    with open(os.path.join(AUDIT, 'rematch_report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=1, ensure_ascii=False)
    tot = Counter()
    for v in report.values():
        for k, n in v.items():
            if k != 'orphans':
                tot[k] += n
    print('total', dict(tot))


if __name__ == '__main__':
    main(sys.argv[1:])
