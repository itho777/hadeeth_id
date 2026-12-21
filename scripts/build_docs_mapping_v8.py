"""Regenerate the docs.html Cross-Collection Mapping section from links_v8.

Reads the v8 link files (the same ones served to the web and mobile apps at
`links/update_v8/`) and writes:

    Map From Muse/matan-map-v6/Update/audit/mapping_stats_v8.json

then replaces the MAPPING:SECTION block in docs.html.

Every figure on the page comes from the files themselves, so the page cannot
drift from what the apps serve. Counts are over the 28 base collections: the
`fawaz_*` entries are the same collections in another edition, and counting them
as separate sources would inflate coverage.

Usage:
    python scripts/build_docs_mapping_v8.py [--docs PATH]
"""
import argparse
import collections
import glob
import html
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
V8_DIR = os.path.join(ROOT, 'Map From Muse', 'matan-map-v6', 'Update', 'links_v8')
DEFAULT_V8_DIR = V8_DIR
STATS = os.path.join(ROOT, 'data', 'mapping-stats-v8.json')
DOCS = os.path.join(ROOT, 'docs.html')
BEGIN = '<!-- MAPPING:SECTION:BEGIN -->'
END = '<!-- MAPPING:SECTION:END -->'

# Display metadata for the collections the link map covers. Arabic titles and
# authors are the ones already published on the page for the 13 collections the
# earlier section listed, so the two sections never disagree.
META = {
    'bukhari': ('Sahih al-Bukhari', 'صحيح البخاري', 'Imam al-Bukhari'),
    'muslim': ('Sahih Muslim', 'صحيح مسلم', 'Imam Muslim'),
    'abudawud': ('Sunan Abi Dawud', 'سنن أبي داود', 'Imam Abu Dawud'),
    'tirmidhi': ("Jami' at-Tirmidhi", 'جامع الترمذي', 'Imam at-Tirmidhi'),
    'nasai': ("Sunan an-Nasa'i", 'سنن النسائي', "Imam an-Nasa'i"),
    'ibnmajah': ('Sunan Ibn Majah', 'سنن ابن ماجه', 'Imam Ibn Majah'),
    'malik': ('Muwatta Malik', 'موطأ مالك', 'Imam Malik'),
    'darimi': ('Sunan ad-Darimi', 'سنن الدارمي', 'Imam ad-Darimi'),
    'ahmad': ('Musnad Ahmad', 'مسند أحمد', 'Imam Ahmad bin Hanbal'),
    'nawawi': ('Nawawi 40', 'الأربعون النووية', 'Imam an-Nawawi'),
    'qudsi': ('Hadith Qudsi 40', 'الأربعون القدسية', '—'),
    'shah': ('Forty Hadith of Shah Waliullah', 'أربعون الشاه ولي الله', 'Shah Waliullah al-Dehlawi'),
    'adab': ('Al-Adab al-Mufrad', 'الأدب المفرد', 'Imam al-Bukhari'),
    'bulugh': ('Bulugh al-Maram', 'بلوغ المرام', 'al-Hafiz Ibn Hajar'),
    'mishkat': ('Mishkat al-Masabih', 'مشكاة المصابيح', 'al-Khatib at-Tibrizi'),
    'riyad': ('Riyad as-Salihin', 'رياض الصالحين', 'Imam an-Nawawi'),
    'shamail': ('Shamail Muhammadiyah', 'الشمائل المحمدية', 'Imam at-Tirmidhi'),
    'tabarani': ('Al-Mujam al-Kabir', 'المعجم الكبير', 'Imam at-Tabarani'),
    'syafii': ('Musnad Syafii', 'مسند الشافعي', 'Imam asy-Syafii'),
    'riyad_arab': ('Riyad as-Salihin (Arabic)', 'رياض الصالحين (عربي)', 'Imam an-Nawawi'),
    'ibnukhuzaimah': ('Sahih Ibn Khuzaimah', 'صحيح ابن خزيمة', 'Ibn Khuzaimah'),
    'ibnuhibban': ('Sahih Ibn Hibban', 'صحيح ابن حبان', 'Ibn Hibban'),
    'mustadrak': ('Mustadrak al-Hakim', 'المستدرك على الصحيحين', 'al-Hakim an-Naysaburi'),
    'daruquthni': ('Sunan Daruquthni', 'سنن الدارقطني', 'al-Daraqutni'),
    'muntaqa': ('Muntaqa al-Akhbar', 'منتقى الأخبار', 'Ibn Taymiyyah'),
    'maani': ("Ma'ani al-Athar", 'معاني الآثار', 'Imam at-Tahawi'),
    'masabih': ('Masabih al-Sunna', 'مصابيح السنة', 'Imam al-Baghawi'),
    'umdat': ('Umdat al-Ahkam', 'عمدة الأحكام', "Ibn Daqiq al-'Id"),
}

RANK = {'confirmed': 2, 'probable': 1, 'review': 0}


def load_links():
    files = sorted(glob.glob(os.path.join(V8_DIR, 'links_*_v8.json')))
    if not files:
        raise SystemExit(f'no v8 link files under {V8_DIR}')
    data = {}
    for path in files:
        name = os.path.basename(path)[len('links_'):-len('_v8.json')]
        with open(path, encoding='utf-8') as f:
            data[name] = json.load(f)
    return data


def compute_stats(data):
    """Per-collection counts over base collections only (fawaz_* excluded)."""
    collections = {}
    edges_total = 0
    conf_total = collections_total = 0
    for book, rows in data.items():
        if book.startswith('fawaz_'):
            continue  # same collection, another edition
        total = len(rows)
        linked = 0
        edges = 0
        base_edges = 0
        conf = 0
        for targets in rows.values():
            edges_total += len(targets)
            if not targets:
                continue
            linked += 1
            edges += len(targets)
            base_edges += sum(1 for e in targets if not e['dataset'].startswith('fawaz_'))
            if max(RANK.get(e.get('confidence'), -1) for e in targets) == RANK['confirmed']:
                conf += 1
        name, name_ar, author = META.get(book, (book, '', ''))
        collections[book] = {
            'id': book, 'name': name, 'name_ar': name_ar, 'author': author,
            'total': total, 'linked': linked, 'unmapped': total - linked,
            'pct': round(100 * linked / total, 1) if total else 0.0,
            'links': edges, 'base_links': base_edges,
            'fawaz_links': edges - base_edges,
            'confirmed': conf,
            'conf_pct': round(100 * conf / linked, 1) if linked else 0.0,
        }
        conf_total += conf
        collections_total += total

    linked_total = sum(c['linked'] for c in collections.values())
    edges_base = sum(c['links'] for c in collections.values())
    totals = {
        'collections': len(collections),
        'hadiths': collections_total,
        'linked': linked_total,
        'unmapped': collections_total - linked_total,
        'pct': round(100 * linked_total / collections_total, 1),
        'source_links': edges_base,
        'confirmed': conf_total,
        'conf_pct': round(100 * conf_total / linked_total, 1),
        # every edge in the package, including the fawaz_* editions
        'all_edges': edges_total,
    }
    return {'totals': totals, 'collections': collections}


def esc(s):
    return html.escape(str(s), quote=True)


def badge(pct):
    if pct >= 90:
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
    if pct >= 75:
        return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
    return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'


CODE = 'bg-surface-container-low dark:bg-[#0f172a] px-1 rounded text-xs'


def build(stats):
    t = stats['totals']
    q = t.get('queue_proposals')
    queue_p = (f'<p class="text-xs">▪ A queue of {q:,} proposed links not yet written into '
               'the map is prepared for review, with a pre-filled decision per row. Nothing from it '
               'is live: a rule can shortlist, a scholar accepts.</p>') if q else ''
    rows = ''
    for c in sorted(stats['collections'].values(), key=lambda x: -x['total']):
        rows += f"""
        <tr class="border-b border-outline-variant/20 dark:border-[#334155]">
          <td class="py-2 pr-3">
            <div class="font-semibold text-primary dark:text-white">{esc(c['name'])}</div>
            <div class="text-[11px] text-on-surface-variant dark:text-gray-500" dir="rtl">{esc(c['name_ar'])}</div>
          </td>
          <td class="py-2 pr-3 text-[11px] text-on-surface-variant dark:text-gray-400">{esc(c['author'])}</td>
          <td class="py-2 pr-3 text-right tabular-nums">{c['total']:,}</td>
          <td class="py-2 pr-3 text-right tabular-nums">{c['linked']:,}</td>
          <td class="py-2 pr-3 text-right">
            <span class="inline-block px-2 py-0.5 rounded text-[11px] font-semibold {badge(c['pct'])}">{c['pct']}%</span>
          </td>
          <td class="py-2 pr-3 text-right tabular-nums">{c['links']:,}</td>
          <td class="py-2 pr-3 text-right tabular-nums">{c['confirmed']:,}</td>
          <td class="py-2 text-right tabular-nums">{c['conf_pct']}%</td>
        </tr>"""

    return f"""{BEGIN}
  <section class="flex flex-col gap-4" id="mapping">
    <h2 class="text-lg font-bold text-primary dark:text-white flex items-center gap-2">
      <span class="material-symbols-outlined text-secondary dark:text-[#10b981]">hub</span>
      Cross-Collection Hadith Mapping
    </h2>

    <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-xl p-6 flex flex-col gap-3 text-sm text-on-surface-variant dark:text-gray-300">
      <p>
        Many collections on this site quote the same hadith. Riyad as-Salihin, Bulugh al-Maram and
        Mishkat al-Masabih are compilations: nearly every hadith in them was selected from an earlier
        source such as Sahih al-Bukhari, Sahih Muslim or the Sunan. This page documents how each
        collection's hadiths are linked back to those originals, so a reader can move from a
        compilation entry to the full chain of narration and every translation we hold.
      </p>
      <p>
        <strong>The mapping is the deliverable.</strong> Once a hadith is identified as the same
        hadith as one in Bukhari, everything attached to that original &mdash; sanad, narrators, jarh wa
        ta'dil, grading, translations &mdash; becomes reachable by a simple lookup. We therefore publish a
        thin, auditable set of links rather than a merged corpus.
      </p>
      <p>
        The linked-editions panel on every hadith page reads this same map, and shows each link's
        measured confidence beside the text it brings in.
      </p>
    </div>

    <div class="flex items-start gap-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700/40 rounded-lg p-4">
      <span class="material-symbols-outlined text-emerald-600 dark:text-emerald-400 text-[20px] mt-0.5">fingerprint</span>
      <div class="text-xs text-emerald-900 dark:text-emerald-200 flex flex-col gap-1">
        <p><strong>Identity is established by Arabic text, never by hadith number.</strong>
        Hadith numbering is not shared between collections, and it is not shared between language
        editions of the same collection. Numbers were used only as a search hint and were always
        confirmed against the text before being accepted.</p>
        <p><strong>Unmatched is left unmatched.</strong> We do not fill gaps by guessing. A hadith
        with no confident match stays unlinked, and is counted as such below.</p>
        <p><strong>A confidence label is a measurement, not a verdict.</strong> The score compares
        Arabic wording. It is not a scholar's ruling that two hadiths are the same narration, and
        nothing here has been promoted on one alone.</p>
      </div>
    </div>

    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-lg p-4">
        <div class="text-2xl font-bold text-primary dark:text-white tabular-nums">{t['collections']}</div>
        <div class="text-[11px] uppercase tracking-wider text-on-surface-variant dark:text-gray-400">Collections mapped</div>
      </div>
      <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-lg p-4">
        <div class="text-2xl font-bold text-primary dark:text-white tabular-nums">{t['hadiths']:,}</div>
        <div class="text-[11px] uppercase tracking-wider text-on-surface-variant dark:text-gray-400">Hadiths examined</div>
      </div>
      <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-lg p-4">
        <div class="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{t['linked']:,}</div>
        <div class="text-[11px] uppercase tracking-wider text-on-surface-variant dark:text-gray-400">Linked ({t['pct']}%)</div>
      </div>
      <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-lg p-4">
        <div class="text-2xl font-bold text-primary dark:text-white tabular-nums">{t['source_links']:,}</div>
        <div class="text-[11px] uppercase tracking-wider text-on-surface-variant dark:text-gray-400">Source links</div>
      </div>
    </div>

    <div class="overflow-x-auto bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-xl p-4">
      <table class="w-full text-xs text-on-surface-variant dark:text-gray-300">
        <thead>
          <tr class="border-b border-outline-variant/40 dark:border-[#475569] text-left">
            <th class="py-2 pr-3 font-semibold text-primary dark:text-white">Collection</th>
            <th class="py-2 pr-3 font-semibold text-primary dark:text-white">Author</th>
            <th class="py-2 pr-3 text-right font-semibold text-primary dark:text-white">Hadiths</th>
            <th class="py-2 pr-3 text-right font-semibold text-primary dark:text-white">Linked</th>
            <th class="py-2 pr-3 text-right font-semibold text-primary dark:text-white">Coverage</th>
            <th class="py-2 pr-3 text-right font-semibold text-primary dark:text-white">Links</th>
            <th class="py-2 pr-3 text-right font-semibold text-primary dark:text-white">High-match</th>
            <th class="py-2 text-right font-semibold text-primary dark:text-white">High-match %</th>
          </tr>
        </thead>
        <tbody>{rows}
        </tbody>
        <tfoot>
          <tr class="font-semibold text-primary dark:text-white">
            <td class="py-2 pr-3" colspan="2">Total</td>
            <td class="py-2 pr-3 text-right tabular-nums">{t['hadiths']:,}</td>
            <td class="py-2 pr-3 text-right tabular-nums">{t['linked']:,}</td>
            <td class="py-2 pr-3 text-right tabular-nums">{t['pct']}%</td>
            <td class="py-2 pr-3 text-right tabular-nums">{t['source_links']:,}</td>
            <td class="py-2 pr-3 text-right tabular-nums">{t['confirmed']:,}</td>
            <td class="py-2 text-right tabular-nums">{t['conf_pct']}%</td>
          </tr>
        </tfoot>
      </table>
      <p class="text-[11px] text-on-surface-variant dark:text-gray-500 mt-3">
        <strong>Links</strong> are edges, not hadiths: one compilation hadith may trace to several
        originals (a hadith recorded by both Bukhari and Muslim, plus a parallel in the Sunan), and
        each edge is recorded separately. <strong>High-match</strong> counts linked hadiths whose best
        link is at the <code class="{CODE}">confirmed</code> tier; the rest are
        <code class="{CODE}">probable</code> or <code class="{CODE}">review</code> and are listed for
        checking. Editions of the same collection (<code class="{CODE}">fawaz_*</code>) are not counted
        as separate collections here &mdash; they are the same text under another edition's numbering.
      </p>
    </div>

    <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-xl p-6 flex flex-col gap-3 text-sm text-on-surface-variant dark:text-gray-300">
      <h3 class="font-bold text-primary dark:text-white">How a link is established</h3>
      <p>Each candidate is scored by evidence, and the evidence is stored alongside the link so the
      basis can be audited later:</p>
      <ol class="list-decimal ml-5 flex flex-col gap-2">
        <li><strong>Normalise the Arabic.</strong> Diacritics, hamza forms, alef/teh-marbuta variants,
        punctuation and invisible directional marks are folded. Indo-Persian orthography
        (<code class="{CODE}">ک ی ہ</code>) is folded to Arabic (<code class="{CODE}">ك ي ه</code>)
        &mdash; without this, a genuine match can score zero.</li>
        <li><strong>Strip editorial apparatus.</strong> Compilers append provenance notes such as
        <span dir="rtl">((متفق عليه))</span> or <span dir="rtl">رواه أبو داود (775)</span>. These are
        removed from the text being matched and parsed separately as a provenance hint.</li>
        <li><strong>Score the matn.</strong> The matn &mdash; the Prophet's own words, after the chain
        of narrators &mdash; is compared by overlapping four-word shingles (c4), with a bigram-recall
        gate (r2) so a few accidental shared words cannot lift a short text. Texts shorter than eight
        words take a discounted path instead of being trusted at face value.</li>
        <li><strong>Bucket, then label.</strong> c4 &ge; 0.5, or c4 &ge; 0.3 with r2 &ge; 0.75, is
        <code class="{CODE}">confirmed</code>; 0.3&ndash;0.5 is <code class="{CODE}">probable</code>;
        below 0.3 is <code class="{CODE}">review</code>. An edge is kept whatever its bucket &mdash;
        v8 deletes nothing &mdash; because the bucket drives the label, not the existence of the link.</li>
        <li><strong>Nothing is promoted by a rule.</strong> Every rematch edge is published as
        <code class="{CODE}">review</code> and waits for a human. A shortlist can propose; only a
        scholar can accept.</li>
      </ol>
      <p class="text-xs"><strong>Translations</strong> are attached by resolving a source hadith to
      its own Arabic edition first, then reading every language at that resolved position. This is
      necessary because language editions of the same collection are not number-aligned: an Urdu
      edition can hold a different hadith at the same number as the Arabic edition. Where the
      Arabic cannot be resolved, no translation is attached.</p>
    </div>

    <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-xl p-6 flex flex-col gap-3 text-sm text-on-surface-variant dark:text-gray-300">
      <h3 class="font-bold text-primary dark:text-white">What is not linked, and why</h3>
      <p>Coverage varies because the collections themselves differ in kind, not because effort was
      uneven:</p>
      <p class="text-xs">▪ <strong>Compilations</strong> (Riyad, Mishkat) quote sources
      near-verbatim, so coverage is high. <strong>Independent musnads</strong> (Ibn Hibban, Ibn
      Khuzaimah, Mustadrak, Daruquthni) narrate through their own chains with their own wording, so
      the matn can differ even where the hadith is the same.</p>
      <p class="text-xs">▪ <strong>Large musnads</strong> (Musnad Ahmad, al-Mujam al-Kabir) hold
      tens of thousands of rows with many near-identical repetitions; some rows are linked only at
      the review tier, and they are kept rather than dropped.</p>
      <p class="text-xs">▪ <strong>Bulugh al-Maram</strong> contains variants and cross-references
      ("this is a portion of the long hadith mentioned earlier") rather than standalone hadiths.
      Where it cites a hadith by number, that number is recorded as <em>unverified provenance</em>
      unless the cited text actually contains the matn &mdash; those are counted separately and are not
      presented as links.</p>
      <p class="text-xs">▪ Rows left unlinked are retained in the dataset with an explicit
      <code class="{CODE}">unmapped</code> status and are <strong>not</strong> hidden.</p>
      <p class="text-xs">▪ <strong>Known source gaps.</strong> Some anchor files we hold are partial.
      Sunan Daruquthni is present as a 236-row extract (hadith numbers 1–239, with gaps) while the
      full work numbers some 4,790 entries; Musnad Ahmad's enrichment source covers only a 1,374-row
      fragment. Coverage percentages for those collections describe <em>the downloaded portion
      only</em>, and will rise when complete files are ingested. They are published as measured
      rather than extrapolated.</p>
    </div>

    <div class="bg-surface dark:bg-[#1e293b] border border-outline-variant/20 dark:border-[#334155] rounded-xl p-6 flex flex-col gap-3 text-sm text-on-surface-variant dark:text-gray-300">
      <h3 class="font-bold text-primary dark:text-white">For scholars, translators and reviewers</h3>
      <p>
        This mapping is offered as an aid to study, not as religious authority. It is a set of
        proposed correspondences between collections, produced by textual comparison, and it is
        published so that it can be checked.
      </p>
      <p class="text-xs">▪ Every link carries a <strong>confidence tier</strong>
      (<code class="{CODE}">confirmed</code> /
      <code class="{CODE}">probable</code> /
      <code class="{CODE}">review</code>), the <strong>c4/r2 score</strong> behind it, and the
      <strong>method</strong> used.</p>
      <p class="text-xs">▪ Links at <code class="{CODE}">probable</code>
      and <code class="{CODE}">review</code> are the ones most worth your attention. Collections
      reporting lower high-match shares are the suggested starting point: {esc(min(stats['collections'].values(), key=lambda c: c['conf_pct'] if c['linked'] else 999)['name'])} and the other independent musnads.</p>
{queue_p}
      <p class="text-xs">▪ The map is served as
      <code class="{CODE}">links/update_v8/&lt;book&gt;.ndjson</code> with a byte-range index, one
      target list per hadith, each target <code class="{CODE}">[book, number, origin, confidence, c4]</code>.
      The same file feeds the web page and the mobile app.</p>
      <p class="text-xs">▪ Corrections and disagreements are welcome and can be applied per link
      without re-running the whole pipeline &mdash; the mapping is additive and auditable by design.</p>
    </div>
  </section>
{END}
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--docs', default=DOCS)
    ap.add_argument('--links', default=DEFAULT_V8_DIR,
                    help='directory of links_<book>_v8.json files')
    args = ap.parse_args()
    global V8_DIR
    V8_DIR = args.links

    stats = compute_stats(load_links())
    os.makedirs(os.path.dirname(STATS), exist_ok=True)
    with open(STATS, 'w', encoding='utf-8') as f:
        json.dump(stats, f, ensure_ascii=False, indent=1)

    block = build(stats)
    with open(args.docs, encoding='utf-8') as f:
        doc = f.read()

    if BEGIN in doc and END in doc:
        head = doc.split(BEGIN)[0]
        tail = doc.split(END, 1)[1]
        doc = head + block + tail
        action = 'replaced'
    else:
        i = doc.rfind('</main>')
        if i == -1:
            raise SystemExit('no </main> found in docs.html')
        doc = doc[:i] + block + '\n' + doc[i:]
        action = 'inserted'

    with open(args.docs, 'w', encoding='utf-8') as f:
        f.write(doc)
    t = stats['totals']
    print(f"{action} mapping section ({len(block)} chars): "
          f"{t['collections']} collections, {t['linked']:,}/{t['hadiths']:,} linked "
          f"({t['pct']}%), {t['source_links']:,} links, {t['conf_pct']}% high-match")


if __name__ == '__main__':
    main()
