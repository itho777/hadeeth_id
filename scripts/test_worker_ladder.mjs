/**
 * Exercise the real tafsir search Worker in Node with a stubbed environment.
 *
 * Imports the worker module unchanged, replaces global fetch with fakes that
 * answer like Meilisearch / Supabase, and asserts on the ladder it chooses.
 * This is how the gibberish guard is verified without wrangler or a deploy.
 *
 * Run: node scripts/test_worker_ladder.mjs <path-to-worker.mjs>
 */
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const workerPath = process.argv[2];
if (!workerPath) {
  console.error('usage: node test_worker_ladder.mjs <hybrid-search-worker.mjs>');
  process.exit(2);
}
const worker = (await import(pathToFileURL(path.resolve(workerPath)).href)).default;

const ENV = {
  MEILI_URL: 'https://meili.test',
  MEILI_KEY: 'test-key',
  MEILI_INDEX: 'verses',
  SUPABASE_URL: 'https://sb.test',
  SUPABASE_ANON_KEY: 'anon',
  // AI deliberately absent: a keyword answer must never need it.
};

// ── fake upstreams ───────────────────────────────────────────────────────
// `meiliHits` controls what Meilisearch returns for the current scenario.
let meiliHits = 0;
let meiliCalls = 0;
let rpcCalls = 0;

globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.includes('/indexes/verses/search')) {
    meiliCalls++;
    const hits = Array.from({ length: meiliHits }, (_, i) => ({
      verse: `2:${i + 1}`, kind: 'quran', text: `ayat ${i + 1}`,
    }));
    return new Response(JSON.stringify({ hits, estimatedTotalHits: meiliHits }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  if (u.includes('/rest/v1/rpc/search_verses')) {
    rpcCalls++;
    const rows = meiliHits > 0 ? [] : [];
    return new Response(JSON.stringify(rows), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  throw new Error(`unexpected fetch: ${u}`);
};

async function run(body) {
  const req = new Request('https://worker.test/api/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const res = await worker.fetch(req, ENV);
  return res.json();
}

let failures = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`);
  if (!cond) failures++;
}

// ── scenario 1: gibberish, keyword mode, Meili returns nothing ───────────
meiliHits = 0; meiliCalls = 0; rpcCalls = 0;
const gib = await run({ query: 'zzzzqqqxxx', mode: 'keyword', lang: 'id' });
const methods = (gib.attempts || []).map(a => a.method);
check('gibberish keyword: semantic never tried', !methods.includes('semantic'), methods.join(','));
check('gibberish keyword: no rows returned', (gib.results || []).length === 0, `rows=${(gib.results || []).length}`);
check('gibberish keyword: searchMode is null (nothing answered)', gib.searchMode === null, String(gib.searchMode));

// ── scenario 2: real query, keyword mode, Meili answers ────────────────
meiliHits = 3; meiliCalls = 0; rpcCalls = 0;
const real = await run({ query: 'sabar', mode: 'keyword', lang: 'id' });
check('keyword hit: answered by meilisearch', real.searchMode === 'meilisearch', String(real.searchMode));
check('keyword hit: not labelled a fallback', real.fellBack === false, `fellBack=${real.fellBack}`);
check('keyword hit: rows kept', (real.results || []).length === 3, `rows=${(real.results || []).length}`);
check('keyword hit: only one meili call', meiliCalls === 1, `calls=${meiliCalls}`);

// ── scenario 3: semantic mode still reaches semantic first ─────────────
meiliHits = 0; meiliCalls = 0; rpcCalls = 0;
const sem = await run({ query: 'sabar', mode: 'semantic', lang: 'id' });
const semMethods = (sem.attempts || []).map(a => a.method);
check('semantic mode: semantic is the first rung', semMethods[0] === 'semantic', semMethods.join(','));
check('semantic mode: no embedder -> reports ai error honestly',
  sem.vectorGenerated === false && sem.aiError === 'workers_ai_binding_missing',
  `vectorGenerated=${sem.vectorGenerated} aiError=${sem.aiError}`);

// ── scenario 4: total is the returned row count, not an estimate ────────
check('total equals returned rows', real.total === (real.results || []).length, `total=${real.total}`);

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
