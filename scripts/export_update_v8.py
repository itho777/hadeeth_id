"""Export links_v8 into the indexed NDJSON pair the reader apps consume.

    links/update_v8/<book>.ndjson        {"n": "<number>", "t": [[book, number, origin, confidence, c4], ...]}
    links/update_v8/<book>_index.ndjson  {"n": "<number>", "s": start, "e": end}

Same contract as links/update_v6 (byte-range index + body), so a client reads
one small index and then one Range request per hadith. The target tuple keeps
its first three fields, so a client that ignores confidence still works; new
clients read t[3] (confirmed / probable / review) and t[4] (matn c4 score).

Usage: python scripts/export_update_v8.py [--out DIR]
"""
import argparse
import glob
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
V8 = os.path.join(ROOT, 'Map From Muse', 'matan-map-v6', 'Update', 'links_v8')
DEFAULT_OUT = os.path.join(ROOT, 'Map From Muse', 'matan-map-v6', 'Update', 'update_v8')


def book_of(path):
    name = os.path.basename(path)
    return name[len('links_'):-len('_v8.json')]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=DEFAULT_OUT)
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    files = sorted(glob.glob(os.path.join(V8, 'links_*_v8.json')))
    if not files:
        raise SystemExit(f'no v8 link files under {V8}')

    total_rows = total_targets = 0
    for path in files:
        book = book_of(path)
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
        body = bytearray()
        index = []
        for k, edges in data.items():
            if not edges:
                continue
            targets = [
                [
                    e['dataset'],
                    e['hadith_number'],
                    e.get('origin', ''),
                    e.get('confidence', ''),
                    e.get('score', 0.0),
                ]
                for e in edges
            ]
            line = json.dumps({'n': str(k), 't': targets},
                              ensure_ascii=False, separators=(',', ':')).encode('utf-8') + b'\n'
            start = len(body)
            body += line
            index.append({'n': str(k), 's': start, 'e': len(body) - 1})
            total_rows += 1
            total_targets += len(targets)
        with open(os.path.join(args.out, f'{book}.ndjson'), 'wb') as f:
            f.write(body)
        with open(os.path.join(args.out, f'{book}_index.ndjson'), 'w', encoding='utf-8') as f:
            for row in index:
                f.write(json.dumps(row, separators=(',', ':')) + '\n')

    print(f'{len(files)} books, {total_rows} rows, {total_targets} targets -> {args.out}')


if __name__ == '__main__':
    main()
