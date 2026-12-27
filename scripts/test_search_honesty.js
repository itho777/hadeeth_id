// Live check for the hadeeth.id search changes. Proves the real code path
// (Meilisearch via meili-handoff-router, dedupe, totals, narrator matching)
// without a browser. Run: node scripts/test_search_honesty.js
global.window = global;
global.localStorage = { getItem: () => null, setItem: () => {} };
require('../js/api.js');

const API = window.HadeethAPI;
const CASES = [
  { q: 'niat', mode: 'keyword', expect: { min: 1 } },
  { q: 'sabar', mode: 'keyword', expect: { min: 1 } },
  { q: 'menuntut ilmu', mode: 'keyword', expect: { min: 1 } },
  { q: 'zzzzqqqxxx', mode: 'keyword', expect: { exactly: 0 } },
  { q: 'zzzzqqqxxx', mode: 'semantic', expect: { exactly: 0 } },
];

function summarize(rows) {
  const m = rows.searchMeta || {};
  return {
    n: rows.length,
    method: m.method,
    fellBack: m.fellBack,
    totalHits: m.totalHits,
    empty: !!m.empty,
    attempts: (m.attempts || []).map(a => `${a.tier}:${a.ok ? 'ok' : (a.note || 'no')}`),
  };
}

(async () => {
  let failures = 0;
  for (const c of CASES) {
    const rows = await API.search(c.q, 'all', 20, c.mode);
    const s = summarize(rows);
    let verdict = 'PASS';
    if (c.expect.exactly !== undefined && s.n !== c.expect.exactly) verdict = 'FAIL';
    if (c.expect.min !== undefined && s.n < c.expect.min) verdict = 'FAIL';
    if (verdict === 'FAIL') failures++;
    console.log(`\n[${verdict}] ${c.q} (${c.mode}) ->`, JSON.stringify(s));
    rows.slice(0, 3).forEach(r =>
      console.log(`   ${r.book_slug} #${r.hadith_number} :: ${(r.indonesian_text || r.primary_translation || '').slice(0, 70)}`));

    // Dedupe: no two rows may share a normalized matn.
    const keys = rows.map(r => normalizeForTest(r.arabic_text || r.primary_translation));
    const dupes = keys.length - new Set(keys).size;
    console.log(`   duplicate matns in page: ${dupes}`);
    if (dupes > 0) { verdict = 'FAIL'; failures++; }
  }

  // Narrator entity cards
  for (const name of ['Abu Hurairah', 'Abu']) {
    const cards = await API.matchRawis(name);
    console.log(`\nrawis "${name}" -> ${cards.length}:`,
      cards.map(c => `${c.name_en.slice(0, 34)} (${c.grade || '-'})`).join(' | ') || 'none');
  }

  console.log(`\n${failures === 0 ? 'ALL PASS' : failures + ' FAILURE(S)'}`);
  process.exit(failures === 0 ? 0 : 1);
})();

function normalizeForTest(t) {
  return String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
