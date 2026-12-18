"""Dataset -> dataset relations from the scored pairs (pairs.csv).

Run from the hadeeth_id repo root after scripts/report_links_table.py:
  python scripts/report_dataset_relations.py

The v6 map is near-symmetric (ahmad->bukhari and bukhari->ahmad carry the
same edges), so each unordered pair is counted ONCE: the two directions are
merged and their edge counts added.
"""
import csv
import os
from collections import defaultdict

AUDIT = 'Map From Muse/matan-map-v6/Update/audit'


def main():
    # unordered pair -> [edges, keep, c4 weighted sum]
    pairs = defaultdict(lambda: [0, 0, 0.0])
    for r in csv.DictReader(open(os.path.join(AUDIT, 'pairs.csv'), encoding='utf-8')):
        s, t = r['source'], r['target']
        if s == t:
            continue
        key = tuple(sorted((s, t)))
        n = int(r['edges'])
        p = pairs[key]
        p[0] += n
        p[1] += int(r['keep'])
        p[2] += float(r['median_c4']) * n
    by_ds = defaultdict(list)
    for (a, b), (n, k, cw) in pairs.items():
        m = cw / n if n else 0.0
        by_ds[a].append((n, b, k, m))
        by_ds[b].append((n, a, k, m))
    print('| dataset | top linked datasets (edges, keep%, median c4) |')
    print('|---|---|')
    for ds in sorted(by_ds, key=lambda d: -sum(x[0] for x in by_ds[d])):
        top = sorted(by_ds[ds], reverse=True)[:5]
        cell = '; '.join(f'{t} {n} ({k / n:.0%}, {m:.2f})' for n, t, k, m in top)
        print(f'| {ds} | {cell} |')


if __name__ == '__main__':
    main()
