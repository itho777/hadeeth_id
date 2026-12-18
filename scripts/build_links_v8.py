#!/usr/bin/env python
"""Build v8 link files: every v6 edge kept, each scored, honestly labelled,
with re-match proposals folded in at review tier.

Run from the hadeeth_id repo root, after scripts/audit_links_v6_matn.py and
scripts/rematch_cross_corpus.py:

  python scripts/build_links_v8.py

Unlike v7 (a pruning of v6), v8 changes nothing that v6 asserted:
  - every v6 edge is kept, including the ones the matn score dislikes
  - every key of the v6 file is present, empty rows stay as [] (a consumer
    iterating all numbers still sees every number)
  - each edge carries its measured score: `score` = c4, and
    `matn: {c4, r2, bucket}` with bucket keep/demote/drop
  - `confidence` is RELABELLED from the measurement, not copied from v6:
      keep   (c4 >= 0.5, or c4 >= 0.3 with r2 >= 0.75) -> confirmed
      demote (c4 >= 0.3, or r2 >= 0.6)                  -> probable
      drop                                             -> review
    The builder's old label survives as `v6_confidence`, so nothing is lost
    and a consumer that only reads `confidence` now sees the weak edges for
    what they are instead of a blanket "confirmed".
  - unambiguous re-match proposals (rematch_corpus_<dataset>.ndjson, and the
    near-pool rematch_<dataset>.ndjson) are appended as NEW targets with
    `confidence: "review"`, `origin: "rematch"`, their own c4/r2, and never
    duplicate a target the row already has. A proposal stays `review` even
    when its score is high: it is a new assertion v6 never made, so the score
    is evidence, not a verdict.

Provenance and symmetry of proposals:
  - `source_origin` keeps the dataset-origin label (lidwa, fawaz,
    ahmedbaset, ...) that `origin` normally carries, because `origin:
    rematch` overwrites it. The label comes from MANIFEST.json origin_table,
    the same table v4-v6 used.
  - `symmetric` says whether the target row's own file links back. It is
    computed on the finished files, so it is a fact about the output, not a
    guess. When false, `reverse_status` says why:
      target_chose_other -- the target row has its own links, but none back
                            to this row (the target points somewhere else)
      target_unproposed  -- the target row has no edges at all
                            (below floor, ambiguous, or no candidates)
    A false value means a consumer showing the link from the target page
    would show nothing; it must not be wired as a two-way link.

Output: Map From Muse/matan-map-v6/Update/links_v8/links_<dataset>_v8.json
        Map From Muse/matan-map-v6/Update/links_v8/README.md  (method)
        Map From Muse/matan-map-v6/Update/audit/v8_report.json
"""
import json
import os
from collections import Counter

MAP_DIR = 'Map From Muse/matan-map-v6'
V6 = f'{MAP_DIR}/Update/links'
AUDIT = f'{MAP_DIR}/Update/audit'
V8 = f'{MAP_DIR}/Update/links_v8'

# Bucket -> honest confidence label. The bucket rule lives in
# scripts/audit_links_v6_matn.py (bucket_for); these are its names.
CONF = {'keep': 'confirmed', 'demote': 'probable', 'drop': 'review'}

README = '''# links_v8 -- v6 map, scored and honestly labelled

Built by `scripts/build_links_v8.py` from:

- v6 edges: `Map From Muse/matan-map-v6/Update/links/links_<dataset>_v6.json`
- matn scores: `Update/audit/scored_<dataset>.ndjson`
  (`scripts/audit_links_v6_matn.py`)
- re-match proposals: `Update/audit/rematch_corpus_<dataset>.ndjson`
  (`scripts/rematch_cross_corpus.py`) and `rematch_<dataset>.ndjson`
  (`scripts/rematch_dropped_v6.py`)

## Shape

Same as v6 -- `{number: [target, ...]}` -- with every v6 key present (empty
rows are `[]`). Each target:

| field | meaning |
|---|---|
| `origin` | unchanged from v6; `rematch` on appended proposals |
| `source_origin` | dataset-origin label (`lidwa`, `fawaz`, `ahmedbaset`, ...) from `MANIFEST.json origin_table`; present on proposals because `origin: rematch` replaces it |
| `basis` | unchanged from v6 (`exact`, `shingle_lcs`, ...); `matn_rematch` on proposals |
| `confidence` | RELABELLED from the measured score: `confirmed` / `probable` / `review` |
| `v6_confidence` | the builder's original label, preserved |
| `score` | measured 4-word shingle containment (c4); `null` for unmeasured |
| `matn` | `{c4, r2, bucket}` -- bucket is `keep` / `demote` / `drop` |
| `symmetric` | proposals only: does the target row's own file link back? |
| `reverse_status` | when `symmetric` is false: `target_chose_other` or `target_unproposed` |

## Scoring

Normalized Arabic (tashkeel, tatweel, alef/ya/ta-marbuta, Urdu/Persian letter
variants), salawat removed, trailing takhrij (`رواه ...`, `متفق عليه ...`)
stripped, isnad cut at the last Prophet-speech marker; 4-word shingle
containment (best direction) and 2-word shingle recall.

Buckets (both ends >= 8 matn words):

- keep: `c4 >= 0.5`, or `c4 >= 0.3` and `r2 >= 0.75`
- demote: `c4 >= 0.3`, or `r2 >= 0.6`
- drop: everything else

Short matns (< 8 words on either side) are scored on discounted bigram recall
(`0.6 * r2`) and never promoted on c4 alone.

## What this is not

The score measures TEXT similarity of the matn, not identity of the hadith.
A short or heavily paraphrased narration can score low while being the same
hadith (that is why nothing is deleted here), and a shared formula can score
high while being different. `review` means "needs a human or a better matcher",
not "wrong".
'''


def bucket_conf(bucket):
    return CONF.get(bucket, 'review')


def main():
    os.makedirs(V8, exist_ok=True)
    manifest = json.load(open(f'{MAP_DIR}/MANIFEST.json', encoding='utf-8'))
    origin_of = {d: v.get('origin', '') for d, v in manifest.get('origin_table', {}).items()}
    all_out = {}
    stats_by = {}
    for name in sorted(os.listdir(V6)):
        if not name.endswith('_v6.json'):
            continue
        dataset = name[len('links_'):-len('_v6.json')]
        v6 = json.load(open(os.path.join(V6, name), encoding='utf-8'))
        scored = {}
        for line in open(os.path.join(AUDIT, f'scored_{dataset}.ndjson'), encoding='utf-8'):
            r = json.loads(line)
            scored[(r['src'], r['tgt'])] = r
        proposals = []
        for fn in (f'rematch_corpus_{dataset}.ndjson', f'rematch_{dataset}.ndjson'):
            p = os.path.join(AUDIT, fn)
            if os.path.exists(p):
                proposals += [json.loads(l) for l in open(p, encoding='utf-8')]

        out = {}
        stats = Counter()
        for k, targets in v6.items():
            rows = []
            have = set()
            for t in targets:
                key = (t['dataset'], t['book'], str(t['hadith_number']))
                have.add(key)
                r = scored.get((f'{dataset}:{k}', f"{t['dataset']}:{t['book']}:{t['hadith_number']}"))
                row = dict(t)
                row['v6_confidence'] = t.get('confidence', '')
                if r is None:
                    # empty text on one side: unmeasurable, say so instead of
                    # inheriting the builder's claim
                    row['confidence'] = 'review'
                    row['score'] = None
                    row['matn'] = None
                    stats['unmeasured'] += 1
                else:
                    row['confidence'] = bucket_conf(r['bucket'])
                    row['score'] = r['c4']
                    row['matn'] = {'c4': r['c4'], 'r2': r['r2'], 'bucket': r['bucket']}
                    stats[f'matn_{r["bucket"]}'] += 1
                rows.append(row)
            for p in proposals:
                # Proposal files disagree on source shape: rematch_corpus
                # writes `dataset:book:number`, rematch_dropped writes
                # `dataset:number`. Compare on dataset + number only.
                p_ds, _, p_num = p['src'].rpartition(':')
                if p_ds.split(':')[0] != dataset or p_num != k:
                    continue
                ds, bk, n = p['tgt'].split(':', 2)
                if (ds, bk, n) in have:
                    continue
                rows.append({
                    'dataset': ds,
                    'book': bk,
                    'hadith_number': n,
                    'id': int(n) if n.isdigit() else n,
                    'origin': 'rematch',
                    # `origin: rematch` replaces the dataset-origin label every
                    # other row carries; keep it beside, not instead of.
                    'source_origin': origin_of.get(ds, ''),
                    'basis': 'matn_rematch',
                    'confidence': 'review',
                    'v6_confidence': '',
                    'score': p['c4'],
                    'matn': {'c4': p['c4'], 'r2': p['r2'], 'bucket': p['bucket']},
                })
                have.add((ds, bk, n))
                stats['rematch_added'] += 1
            out[k] = rows
        all_out[dataset] = out
        stats_by[dataset] = stats

    # Second pass: symmetry is a fact about the finished map, so it is decided
    # only after every dataset file is built. A proposal is symmetric when the
    # target row's own file links back to this row.
    def book_of(ds):
        return ds[len('fawaz_'):] if ds.startswith('fawaz_') else ds

    index = {}
    for ds, out in all_out.items():
        for k, rows in out.items():
            index[(ds, k)] = {(t['dataset'], t['book'], str(t['hadith_number'])) for t in rows}
    sym = Counter()
    for ds, out in all_out.items():
        for k, rows in out.items():
            mine = (ds, book_of(ds), str(k))
            for t in rows:
                if t.get('origin') != 'rematch':
                    continue
                others = index.get((t['dataset'], t['hadith_number']), set())
                if mine in others:
                    t['symmetric'] = True
                    sym['symmetric'] += 1
                else:
                    t['symmetric'] = False
                    # Distinguish "the target has links, but none back to this
                    # row" (a real conflict) from "the target has no edges at
                    # all" (nothing to disagree with).
                    t['reverse_status'] = 'target_chose_other' if others else 'target_unproposed'
                    sym[t['reverse_status']] += 1

    report = {}
    for ds, out in all_out.items():
        with open(os.path.join(V8, f'links_{ds}_v8.json'), 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False)
        stats = stats_by[ds]
        report[ds] = {'keys': len(out), 'edges': sum(len(v) for v in out.values()), **stats}
        print(f'{ds:>15} keys={len(out):>6} edges={sum(len(v) for v in out.values()):>6} '
              f'confirmed={stats["matn_keep"]:>6} probable={stats["matn_demote"]:>6} '
              f'review={stats["matn_drop"]:>6} rematch={stats["rematch_added"]:>5}', flush=True)
    report['_symmetry'] = dict(sym)
    with open(os.path.join(AUDIT, 'v8_report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=1, ensure_ascii=False)
    with open(os.path.join(V8, 'README.md'), 'w', encoding='utf-8') as f:
        f.write(README)
    tot = Counter()
    for k, v in report.items():
        if k.startswith('_'):
            continue
        for f2, n in v.items():
            if f2 != 'keys':
                tot[f2] += n
    print('totals', dict(tot))
    print('symmetry', dict(sym))


if __name__ == '__main__':
    main()
