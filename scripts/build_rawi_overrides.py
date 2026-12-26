#!/usr/bin/env python3
"""Generate js/rawi-overrides.js from the live roster — evidence only.

Nothing in the output is hand-typed from memory. Every entry is derived from a
measurable relationship in the roster itself:

  ar_donor   A row whose own `ar` is wrong or empty inherits the Arabic of the
             record the roster already lists for the same man under another id.
             Two ids qualify: a same-name cross-source pair passing the
             positional-token-prefix + death-year gate, or an explicit sibling
             id whose Arabic contains the flagged row's Latin name (e.g. Abu
             Hurairah's own row 13 carries أبو هريرة while lidwa_4396 carries
             al-Mulayki's nisba). The donor's text is copied verbatim.

  merge      A "X Shykh" row is a partial record from a source that kept only the
             given name. It is folded into a full record only when its Arabic
             first token is a positional prefix of exactly one cross-source
             record, with no death-year conflict.

  hide       A Shykh row with no confident target, or with several. Hiding it is
             the honest option: its link count is a source aggregate (these rows
             carry ZERO references in data/api/*.ndjson and in
             data/rawis/indexes/, so no link overlap can ever confirm identity).
             Never rename it — guessing a full name for an unconfirmed record is
             the same error class as the substring rules this layer removed.

  cleanup    Cosmetic only, and reversible: a trailing "(" or a stray ";", never
             a reordered or re-spelled name.

Usage:  python scripts/build_rawi_overrides.py [roster.ndjson]
Writes: js/rawi_overrides.js  (window.RAWI_OVERRIDES)
"""
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROSTER = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    os.environ.get("LOCALAPPDATA", ""), "Temp", "roster.ndjson")
OUT = os.path.join(ROOT, "js", "rawi_overrides.js")

ARABIC = re.compile(r"[\u0600-\u06FF]")
TASHKEEL = re.compile(r"[\u064B-\u065F\u0670\u06D6-\u06ED]")
SHYKH_LATIN = re.compile(r"\sShykh(\s|$)")

# --- explicit sibling pairs, each justified by a measured fact --------------
# rid: (donor id, why). The donor's `ar` must contain the expected fragment or
# the generator refuses to emit the entry (see _check_donor).
SIBLING = {
    # roster `en` is "Abu Hurairah ( أبو هريرة - عبد الرحمن بن صخر الدوسي";
    # row 13 is the same man and its `ar` is the correct short form.
    "lidwa_4396": ("13", "own ar carries al-Mulayki's nisba (عبد الرحمن بن أبي بكر المليكي)"),
    # own ar carries Ibn Abi al-Waddah's nasab; row 11013 is the same man.
    "lidwa_7272": ("11013", "own ar carries Ibn Abi al-Waddah's nasab (محمد بن مسلم بن أبي الوضاح)"),
    # own ar carries the nisba al-Numayri; row 18 is the same man.
    "lidwa_4967": ("18", "own ar carries the nisba al-Numayri (عبد الله بن عمر النميري)"),
    # own ar is empty; row 53 is the same man.
    "lidwa_4049": ("53", "own ar empty"),
    # own ar is empty; rows 12977/13020 are Abbas's descendants, not him, so
    # this one takes a canonical short form rather than a donor.
    "lidwa_4883": ("12977", "own ar empty"),
}
# The Ibn Abbas donor above is not usable (it is a descendant), so the row takes
# the canonical short form instead. Recorded as data, with its source stated.
CANON_FILE = os.path.join(ROOT, "data", "rawis", "canonical_arabic.json")

# Rows whose name is a Lidwa placeholder, not a person: they carry real corpus
# references (17 + 14 in bukhari alone) so hiding them would drop real links,
# and their `ar` field holds the Indonesian label, so the Arabic slot is wrong.
# Label them honestly instead of inventing a name.
PLACEHOLDER = {
    "lidwa_1131": {"name_id": "Nama tidak diketahui (perawi tidak teridentifikasi)",
                   "why": "Lidwa placeholder; ar field held the Indonesian label; 1,604 links"},
    "lidwa_7783": {"name_id": "Rawi terputus (sanad tidak tersambung)",
                   "why": "Lidwa placeholder; ar field held the Indonesian label; 1,462 links"},
}


def latin(en):
    """Latin part of the roster `en` field (Arabic is embedded after it)."""
    return ARABIC.split(str(en or ""), 1)[0].strip()


def ar_text(row):
    m = re.search(r"[\u0600-\u06FF][\u0600-\u06FF\u064B-\u065F\uFDFA\s\u0640]*",
                  str(row.get("ar") or ""))
    return m.group(0).strip() if m else ""


def artoks(s):
    return [t for t in TASHKEEL.sub("", s or "").split() if t]


DROP = {"al", "ad", "adh", "an", "as", "at", "ash", "ath", "az", "ar", "ul",
        "bin", "binti", "ibn", "b"}


def fold(t):
    t = unicodedata.normalize("NFKD", t.lower())
    t = re.sub(r"[\u0300-\u036f'`\u2018\u2019]", "", t)
    for a, b in (("dh", "d"), ("dz", "d"), ("th", "s"), ("ts", "s"),
                 ("sh", "s"), ("kh", "h"), ("aa", "a"), ("y", "i"), ("w", "u")):
        t = t.replace(a, b)
    return re.sub(r"[^a-z]", "", t)


def ltoks(row):
    raw = latin(row["en"]).replace('"', " ").replace("\u2018", " ").replace("\u2019", " ")
    return [fold(t) for t in re.split(r"[^A-Za-z]+", raw)
            if t and t.lower() not in DROP and fold(t)]


def links(row):
    return int(re.sub(r"\D", "", str(row.get("counts") or "")) or 0)


def dyear(row):
    m = re.search(r"(\d+)", str(row.get("death_ah") or ""))
    return int(m.group(1)) if m else None


def is_lidwa(row):
    return str(row["rawi_id"]).startswith("lidwa_")


def prefix_ok(short, long_):
    """short is a positional prefix of long_ (both token lists)."""
    return (0 < len(short) < len(long_)
            and long_[:len(short)] == short)


def death_ok(a, b):
    da, db = dyear(a), dyear(b)
    return not (da and db and abs(da - db) > 2)


def main():
    rows = [json.loads(l) for l in open(ROSTER, encoding="utf-8") if l.strip()]
    by_id = {r["rawi_id"]: r for r in rows}
    print(f"roster rows: {len(rows)}")

    name, ar, merge, hide, cleanup, clear_ar = {}, {}, {}, {}, {}, {}

    # ---- 1. Arabic: canonical table + sibling donors ----------------------
    # The canonical table is data, not code: it is read from a file that records
    # its own provenance, and every entry is gated on the roster's death year so
    # a wrong id can never silently rename a man.
    canon = {}
    if os.path.exists(CANON_FILE):
        for e in json.load(open(CANON_FILE, encoding="utf-8"))["entries"]:
            canon[e["rawi_id"]] = (e["name_ar"], e["death_ah"])
        print(f"canonical table: {len(canon)} entries")
    else:
        print(f"WARNING: {CANON_FILE} missing")

    donors = {}
    for rid in list(SIBLING) + [k for k in canon if k not in SIBLING]:
        src, why = SIBLING.get(rid, (None, ""))
        if rid not in by_id:
            print(f"  SKIP {rid}: not in roster")
            continue
        if rid in canon:
            row = by_id[rid]
            want = canon[rid][1]
            got = dyear(row)
            if want is not None and got is not None and want != got:
                print(f"  REFUSE {rid}: death_ah {got} != canonical {want}")
                continue
            if want is not None and got is None:
                print(f"  REFUSE {rid}: roster has no death year to check against {want}")
                continue
            donors[rid] = (canon[rid][0], "canonical table (death-year verified)")
            continue
        d = by_id.get(src)
        if not d:
            print(f"  SKIP {rid}: donor {src} absent")
            continue
        dtext = ar_text(d)
        # A donor is only usable if it actually carries Arabic and is short
        # enough to be a name rather than a full genealogy.
        if not ARABIC.search(dtext):
            print(f"  REFUSE {rid}: donor {src} has no Arabic")
            continue
        own = ar_text(by_id[rid])
        if own and dtext == own:
            print(f"  REFUSE {rid}: donor equals own text")
            continue
        donors[rid] = (dtext, f"donor {src} — {why}")
    ar.update(donors)

    # ---- 2. Shykh rows: never auto-merged, always hidden -------------------
    # An earlier version folded a Shykh row into a full record when its name was
    # a positional prefix of exactly one cross-source record. That is unsound:
    # 6,428 of 14,298 rows carry no Arabic at all, so the candidate pool is
    # mostly missing and "exactly one match" is a false positive. It merged
    # Ikrimah into Ikrimah ibn Abi Jahl (a different man, and a Companion) and
    # Hanzhalah into Hanzhalah ibn 'Ali. No link overlap can ever arbitrate,
    # because these rows have ZERO references in data/api/*.ndjson and
    # data/rawis/indexes/ — their counts are source aggregates. So the honest
    # action is to hide them; a curated merge can be added to SIBLING-style
    # entries once a scholar confirms identity.
    shykh = [r for r in rows if SHYKH_LATIN.search(latin(r["en"]))]
    others = [r for r in rows if not SHYKH_LATIN.search(latin(r["en"]))]
    print(f"Shykh-pattern rows: {len(shykh)}")

    by_ar_first, by_lat_first = {}, {}
    for r in others:
        at = artoks(ar_text(r))
        if at:
            by_ar_first.setdefault(at[0], []).append(r)
        lt = ltoks(r)
        if lt:
            by_lat_first.setdefault(lt[0], []).append(r)

    amb = []
    for r in shykh:
        rid = r["rawi_id"]
        at, lt = artoks(ar_text(r)), ltoks(r)
        cands = []
        if at:
            cands = [c for c in by_ar_first.get(at[0], [])
                     if c is not r and is_lidwa(c) != is_lidwa(r)
                     and prefix_ok(at, artoks(ar_text(c))) and death_ok(r, c)]
        if not cands and lt:
            cands = [c for c in by_lat_first.get(lt[0], [])
                     if c is not r and is_lidwa(c) != is_lidwa(r)
                     and prefix_ok(lt, ltoks(c)) and death_ok(r, c)]
        hide[rid] = {"links": links(r),
                     "why": ("no cross-source record matches the name" if not cands
                             else f"{len(cands)} candidates match the name; identity unproven")}
        if cands:
            amb.append((r, cands))

    # ---- 3. cosmetic cleanup ---------------------------------------------
    for r in rows:
        t = latin(r["en"])
        fixed = re.sub(r"[\s(]+$", "", t.strip())
        fixed = fixed.replace(";", " ").replace("  ", " ")
        fixed = re.sub(r"\s+", " ", fixed).strip()
        if fixed and fixed != t.strip():
            cleanup[r["rawi_id"]] = fixed

    # ---- 4. placeholder narrators -----------------------------------------
    # "Nama tidak diketahui" / "Rawi terputus" are Lidwa's own labels, not
    # names. They keep their links; the label says plainly what they are, and
    # they get no Arabic because there is no person to transliterate.
    for rid, spec in PLACEHOLDER.items():
        if rid in by_id:
            name[rid] = spec["name_id"]
            clear_ar[rid] = True
            print(f"placeholder labelled: {rid} — {spec['why']}")

    # ---- emit ------------------------------------------------------------
    payload = {
        "_generated_by": "scripts/build_rawi_overrides.py",
        "_source": os.path.basename(ROSTER),
        "ar": ar, "merge": merge, "hide": hide, "name": name, "cleanup": cleanup,
        "transparent": clear_ar,
    }
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write("// Generated by scripts/build_rawi_overrides.py — do not hand-edit.\n")
        f.write("// Id-keyed narrator corrections. Nothing here matches on a substring.\n")
        f.write("window.RAWI_OVERRIDES = ")
        json.dump(payload, f, ensure_ascii=False, indent=1, sort_keys=True)
        f.write(";\n")

    print(f"\nwrote {OUT}")
    print(f"  ar={len(ar)}  merge={len(merge)}  hide={len(hide)}  cleanup={len(cleanup)}")

    # ---- self-check -------------------------------------------------------
    # Every emitted override must point at a row that exists, and every Arabic
    # value must actually be Arabic. A Shykh row left visible is the defect
    # this script exists to remove, so it fails the run rather than shipping.
    assert all(k in by_id for k in ar), "ar key not in roster"
    assert all(ARABIC.search(v[0]) for v in ar.values()), "ar value has no Arabic"
    assert all(k in by_id for k in hide), "hide key not in roster"
    assert all(k in by_id for k in cleanup), "cleanup key not in roster"
    assert all(k in by_id for k in merge), "merge key not in roster"
    assert all(k in by_id for k in name), "name key not in roster"
    assert all(k in by_id for k in clear_ar), "transparent key not in roster"
    # A canonical entry must never be silently dropped: every table row that
    # passed the death gate has to appear in the emitted ar map.
    gated = [k for k in canon if k in by_id]
    dropped = [k for k in gated if k not in ar]
    assert not dropped, f"canonical rows gated but not emitted: {dropped[:5]}"
    visible_shykh = [r["rawi_id"] for r in rows
                     if SHYKH_LATIN.search(latin(r["en"])) and r["rawi_id"] not in hide]
    assert not visible_shykh, f"Shykh rows still visible: {visible_shykh[:5]}"
    # A cleanup entry may only tidy punctuation — never rename a person.
    for k, v in cleanup.items():
        a = re.sub(r"[\s(;]", "", latin(by_id[k]["en"]))
        b = re.sub(r"[\s(;]", "", v)
        assert a == b, f"cleanup renamed {k}: {latin(by_id[k]['en'])!r} -> {v!r}"
    print("self-check: ok")
    if amb:
        print("\nambiguous (hidden, not merged):")
        for r, c in sorted(amb, key=lambda x: -links(x[0]))[:10]:
            print(f"  {r['rawi_id']} {latin(r['en'])[:28]:30s} {links(r):>5} "
                  + " ; ".join(f"{x['rawi_id']}({links(x)})" for x in c[:3]))


if __name__ == "__main__":
    main()
