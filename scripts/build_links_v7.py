#!/usr/bin/env python
"""Build v7 proposal link files from the matn-scored v6 audit.

Run from the hadeeth_id repo root, AFTER scripts/audit_links_v6_matn.py:

  python scripts/build_links_v7.py

What it does, per dataset:
  - reads Update/links/links_<dataset>_v6.json and the scored file beside it
  - DROPS an edge below the matn floor (bucket 'drop')
  - KEEPS the rest, carrying the measured c4/r2 and the bucket label so a
    consumer can gate display on 'keep' and treat 'demote' as review material
  - writes Update/links_v7/links_<dataset>_v7.json in the SAME shape as v6
    ({number: [{dataset, book, hadith_number, id, origin, basis, confidence,
    score, matn}]}) so a reader swaps the path, not the parser

It also measures what survived independently of the score:
  - reciprocal support: how many kept edges are echoed by the target's own
    file linking back (a one-sided edge is not proof, only a hint)
  - source rows left with no edge at all after filtering

The live v6 map is never modified. A v7 directory is a proposal until the
user decides to serve it.
"""
import json
import os
from collections import Counter, defaultdict

MAP_DIR = 'Map From Muse/matan-map-v6'
V6 = f'{MAP_DIR}/Update/links'
AUDIT = f'{MAP_DIR}/Update/audit'
V7 = f'{MAP_DIR}/Update/links_v7'


def main():
    os.makedirs(V7, exist_ok=True)
    report = {}
    for name in sorted(os.listdir(V6)):
        if not name.endswith('_v6.json'):
            continue
        dataset = name[len('links_'):-len('_v6.json')]
        links = json.load(open(os.path.join(V6, name), encoding='utf-8'))
        scored = {}
        sp = os.path.join(AUDIT, f'scored_{dataset}.ndjson')
        for line in open(sp, encoding='utf-8'):
            r = json.loads(line)
            scored[(r['src'], r['tgt'])] = r
        out = defaultdict(list)
        stats = Counter()
        for k, targets in links.items():
            for t in targets:
                key = (f'{dataset}:{k}', f"{t['dataset']}:{t['book']}:{t['hadith_number']}")
                r = scored.get(key)
                if r is None:
                    # never measured (empty text on one side): do not present
                    # it as verified; carry it only as review material.
                    row = dict(t, confidence='review', score=None, matn=None)
                    out[k].append(row)
                    stats['unmeasured'] += 1
                    continue
                if r['bucket'] == 'drop':
                    stats['dropped'] += 1
                    continue
                row = dict(t, score=r['c4'], matn={'c4': r['c4'], 'r2': r['r2'], 'bucket': r['bucket']})
                out[k].append(row)
                stats[r['bucket']] += 1
        p = os.path.join(V7, f'links_{dataset}_v7.json')
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(dict(out), f, ensure_ascii=False)

        # Reciprocal support: does the target's own file link back to us?
        # Measured on the kept edges only, after all files are written.
        report[dataset] = {'kept': stats['keep'] + stats['demote'],
                           'keep': stats['keep'], 'demote': stats['demote'],
                           'dropped': stats['dropped'], 'unmeasured': stats['unmeasured'],
                           'rows_with_edges': len(out),
                           'rows_total': len(links)}
        print(f'{dataset:>15} v6 edges={sum(len(v) for v in links.values()):>6} '
              f'-> v7 keep={stats["keep"]:>6} demote={stats["demote"]:>6} '
              f'dropped={stats["dropped"]:>6} unmeasured={stats["unmeasured"]:>4}', flush=True)

    # Second pass: reciprocity needs every v7 file written first. Compare rows
    # as (dataset, book, number) tuples on BOTH sides -- a source key is
    # `dataset:number` while a target is `dataset:book:number`, so comparing
    # the raw strings would always miss and report a fake 0%.
    def book_of(ds):
        return ds[len('fawaz_'):] if ds.startswith('fawaz_') else ds

    edges = set()
    for name in os.listdir(V7):
        ds = name[len('links_'):-len('_v7.json')]
        for k, targets in json.load(open(os.path.join(V7, name), encoding='utf-8')).items():
            for t in targets:
                edges.add(((ds, book_of(ds), str(k)),
                           (t['dataset'], t['book'], str(t['hadith_number']))))
    have = {n[len('links_'):-len('_v7.json')] for n in os.listdir(V7)}
    rec = Counter()
    for a, b in edges:
        if b[0] not in have:
            rec['reverse_unavailable'] += 1
        elif (b, a) in edges:
            rec['supported'] += 1
        else:
            rec['one_sided'] += 1
    report['_reciprocity'] = dict(rec)
    with open(os.path.join(AUDIT, 'v7_report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=1, ensure_ascii=False)
    tot = Counter()
    for k, v in report.items():
        if k.startswith('_'):
            continue
        for f2, n in v.items():
            tot[f2] += n
    print('totals', dict(tot))
    print('reciprocity', dict(rec))


if __name__ == '__main__':
    main()
