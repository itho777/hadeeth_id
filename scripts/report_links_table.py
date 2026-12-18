#!/usr/bin/env python
"""Tabulate the matn-scored v6 link edges: which book links to which, how many
rows, and how confident the link is.

Run from the hadeeth_id repo root, after scripts/audit_links_v6_matn.py:

  python scripts/report_links_table.py

Reads Update/audit/scored_<dataset>.ndjson (one row per edge: c4, r2, bucket)
and prints:
  - per source book: edges, keep/demote/drop, median c4
  - per target book: edges, keep/demote/drop, median c4
  - the busiest source->target pairs
Writes the full pair-level table to Update/audit/pairs.md and pairs.csv.

Buckets are the confidence levels: keep = c4 >= 0.5 (or 0.3 with strong
bigram recall), demote = 0.3-0.5, drop = below 0.3.
"""
import json
import os
from collections import Counter, defaultdict

AUDIT = 'Map From Muse/matan-map-v6/Update/audit'


def median(xs):
    xs = sorted(xs)
    return xs[len(xs) // 2] if xs else None


def main():
    per_src = defaultdict(list)      # dataset -> c4s
    per_tgt = defaultdict(list)      # target dataset -> c4s
    pair = defaultdict(list)         # (src, tgt) -> c4s
    buckets = defaultdict(Counter)
    for name in sorted(os.listdir(AUDIT)):
        if not name.startswith('scored_') or not name.endswith('.ndjson'):
            continue
        src_ds = name[len('scored_'):-len('.ndjson')]
        for line in open(os.path.join(AUDIT, name), encoding='utf-8'):
            r = json.loads(line)
            tgt_ds = r['tgt'].split(':')[0]
            per_src[src_ds].append(r['c4'])
            per_tgt[tgt_ds].append(r['c4'])
            pair[(src_ds, tgt_ds)].append(r['c4'])
            buckets[src_ds][r['bucket']] += 1

    def row(label, xs):
        n = len(xs)
        k = sum(1 for x in xs if x >= 0.5)
        d = sum(1 for x in xs if 0.3 <= x < 0.5)
        dr = n - k - d
        return (f'| {label} | {n} | {k} ({k / n:.0%}) | {d} ({d / n:.0%}) '
                f'| {dr} ({dr / n:.0%}) | {median(xs):.3f} |')

    hdr = ['| book | edges | keep | demote | drop | median c4 |',
           '|---|---|---|---|---|---|']
    print('## By source book (what the map claims ABOUT this book)\n')
    print('\n'.join(hdr + [row(k, v) for k, v in
                           sorted(per_src.items(), key=lambda kv: -len(kv[1]))]))
    print('\n## By target book (what other books are cited FOR)\n')
    print('\n'.join(hdr + [row(k, v) for k, v in
                           sorted(per_tgt.items(), key=lambda kv: -len(kv[1]))]))

    with open(os.path.join(AUDIT, 'pairs.md'), 'w', encoding='utf-8') as f:
        f.write('# Source -> target link pairs, matn-scored\n\n')
        f.write('| source | target | edges | keep | demote | drop | median c4 |\n')
        f.write('|---|---|---|---|---|---|---|\n')
        for (s, t), xs in sorted(pair.items(), key=lambda kv: -len(kv[1])):
            n = len(xs)
            k = sum(1 for x in xs if x >= 0.5)
            d = sum(1 for x in xs if 0.3 <= x < 0.5)
            f.write(f'| {s} | {t} | {n} | {k} | {d} | {n - k - d} | {median(xs):.3f} |\n')
    with open(os.path.join(AUDIT, 'pairs.csv'), 'w', encoding='utf-8') as f:
        f.write('source,target,edges,keep,demote,drop,median_c4\n')
        for (s, t), xs in sorted(pair.items(), key=lambda kv: -len(kv[1])):
            n = len(xs)
            k = sum(1 for x in xs if x >= 0.5)
            d = sum(1 for x in xs if 0.3 <= x < 0.5)
            f.write(f'{s},{t},{n},{k},{d},{n - k - d},{median(xs):.3f}\n')

    print('\n## Busiest pairs\n')
    print('| source | target | edges | keep | median c4 |')
    print('|---|---|---|---|---|')
    for (s, t), xs in sorted(pair.items(), key=lambda kv: -len(kv[1]))[:25]:
        k = sum(1 for x in xs if x >= 0.5)
        print(f'| {s} | {t} | {len(xs)} | {k} | {median(xs):.3f} |')
    print(f'\nfull pair table: {AUDIT}/pairs.md, {AUDIT}/pairs.csv')


if __name__ == '__main__':
    main()
