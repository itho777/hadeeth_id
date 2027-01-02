#!/usr/bin/env python3
"""Export the explicit-source takhrij map from the 6,917-row artifact.

Source: C:/Users/waverider/Downloads/takhrij6917/final-links-6917.ndjson
(6,917 rows, Smith-revalidated; the 6,944 v2 file must never ship).

Output (per book, byte-range readable like links/update_v8):
    links/takhrij_v1/<book>.ndjson        {"n": "<number>", "t": [[...], ...]}
    links/takhrij_v1/<book>_index.ndjson  {"n": "<number>", "s": start, "e": end}

Body row per target, positional so an old client ignoring the tail still works:
    [book, number, origin, confidence, c4, english_target_id, english_available, english_note, form, cited_number]
  - `origin` here is the row's `link_basis` (verified_both / verified_single_dataset / ...)
  - `confidence` is derived from c4 (>=0.5 confirmed, >=0.3 probable, else review)
  - english_target_id is the Fawaz number for the English edition, or null

Rows with no resolved target (status resolved_internal_cross_ref) are emitted under
their own book so the internal cross-reference still renders.

Usage: python scripts/export_takhrij_v1.py [--src FILE] [--out DIR] [--upload]
"""
import argparse
import json
import os
import sys
from collections import defaultdict
from pathlib import Path

SRC = Path(r"C:/Users/waverider/Downloads/takhrij6917/final-links-6917.ndjson")
# Hand-verified supplements: rows the 6,917 artifact omits although the source
# text names the book outright (Nawawi #1 says "في صحيحيهما", naming both
# imams, but the artifact carries only the Muslim half). Kept in a separate
# file so the 6,917 artifact stays byte-identical to what Smith validated.
SUPPLEMENT = Path(r"G:/hadeeth_id_main/data/takhrij_supplement.ndjson")
OUT = Path(r"G:/hadeeth_id_main/export_takhrij_v1")
BUCKET = "hadeeth-id-static"
ACCOUNT = "0f1e9510fccd3058326be7b5b5ee6802"
PREFIX = "links/takhrij_v1"

# books whose rows must be present even when they carry no link
BOOKS = ["nawawi", "mishkat", "riyad", "bulugh", "qudsi", "riyad_arab"]


def conf_from_c4(c4):
    try:
        c = float(c4)
    except (TypeError, ValueError):
        return "review"
    if c >= 0.5:
        return "confirmed"
    if c >= 0.3:
        return "probable"
    return "review"


def target_number(row):
    """The number the target row is addressed by, in its own numbering space."""
    tgt = row.get("target_id")
    if tgt is None or str(tgt).strip() == "":
        return None
    return str(tgt)


def build(rows):
    """Group rows into per-book maps keyed by the SOURCE hadith number."""
    by_book = defaultdict(lambda: defaultdict(list))
    for r in rows:
        book = r.get("source_book")
        num = r.get("source_id")
        tbook = r.get("target_book")
        if not book or num is None or not tbook:
            continue
        number = target_number(r)
        if number is None:
            continue
        basis = r.get("link_basis") or r.get("status") or ""
        c4 = r.get("verification_c4")
        eng_id = r.get("english_target_id")
        tup = [
            str(tbook),
            number,
            str(basis),
            conf_from_c4(c4),
            float(c4) if c4 is not None else 0.0,
            eng_id if eng_id is not None else None,
            bool(r.get("english_available")),
            r.get("english_note"),
            r.get("form") or "",
            r.get("cited_number"),
        ]
        by_book[book][str(num)].append(tup)
    return by_book


def emit(by_book, out_dir):
    out_dir.mkdir(parents=True, exist_ok=True)
    for book in sorted(set(by_book) | set(BOOKS)):
        entries = by_book.get(book, {})
        # numeric order so the index is readable
        keys = sorted(entries, key=lambda k: (int(k) if str(k).isdigit() else 10**9, str(k)))
        body = bytearray()
        index = []
        for k in keys:
            line = json.dumps({"n": k, "t": entries[k]}, ensure_ascii=False) + "\n"
            b = line.encode("utf-8")
            index.append({"n": k, "s": len(body), "e": len(body) + len(b) - 1})
            body += b
        (out_dir / f"{book}.ndjson").write_bytes(bytes(body))
        (out_dir / f"{book}_index.ndjson").write_bytes(
            ("\n".join(json.dumps(x, ensure_ascii=False) for x in index) + "\n").encode("utf-8")
        )
    return sorted(set(by_book) | set(BOOKS))


def upload(out_dir, books):
    import urllib.request
    import urllib.parse

    token = os.environ.get("CLOUDFLARE_API_TOKEN")
    if not token:
        for cand in (Path("G:/hadeeth_id_main/.env"), Path("G:/hadeeth_id/.env")):
            if cand.exists():
                for line in cand.read_text(encoding="utf-8", errors="replace").splitlines():
                    if line.startswith("CLOUDFLARE_API_TOKEN="):
                        token = line.split("=", 1)[1].strip()
                        break
            if token:
                break
    if not token:
        print("no CLOUDFLARE_API_TOKEN", file=sys.stderr)
        return 1
    base = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/r2/buckets/{BUCKET}/objects/"
    n = 0
    for book in books:
        for name in (f"{book}.ndjson", f"{book}_index.ndjson"):
            key = f"{PREFIX}/{name}"
            data = (out_dir / name).read_bytes()
            req = urllib.request.Request(
                base + urllib.parse.quote(key, safe=""),
                data=data,
                method="PUT",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/x-ndjson",
                },
            )
            with urllib.request.urlopen(req, timeout=60) as resp:
                ok = resp.status == 200
            n += 1
            print(("ok " if ok else "FAIL ") + key)
    print(f"uploaded {n} objects")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=str(SRC))
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--upload", action="store_true")
    args = ap.parse_args()

    rows = [json.loads(l) for l in open(args.src, encoding="utf-8") if l.strip()]
    print(f"rows {len(rows)}")
    if SUPPLEMENT.exists():
        sup = [json.loads(l) for l in open(SUPPLEMENT, encoding="utf-8") if l.strip()]
        have = {(r.get("source_book"), str(r.get("source_id")), r.get("target_book"),
                 str(r.get("target_id"))) for r in rows}
        added = [r for r in sup
                 if (r.get("source_book"), str(r.get("source_id")), r.get("target_book"),
                     str(r.get("target_id"))) not in have]
        rows += added
        print(f"supplement {len(sup)} rows, {len(added)} new")
    by_book = build(rows)
    books = emit(by_book, Path(args.out))
    total = sum(len(v) for v in by_book.values())
    print(f"books {len(books)} sources-with-links {total}")
    if args.upload:
        upload(Path(args.out), books)


if __name__ == "__main__":
    sys.exit(main() or 0)
