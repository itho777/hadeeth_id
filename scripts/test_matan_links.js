// Exercise HadeethAPI.getMatanLinks against the REAL served update_v8 objects.
// Node 18+ has fetch, so no browser is needed: this is the same code the page runs.
const fs = require('fs');
const path = require('path');

global.window = global;
const apiSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'api.js'), 'utf8');
// api.js ends by exporting HadeethAPI on window; eval it in this global scope.
eval(apiSrc + '\n;global.HadeethAPI = HadeethAPI;');

function assert(cond, msg) {
  if (!cond) { console.error('FAIL: ' + msg); process.exitCode = 1; }
  else console.log('ok: ' + msg);
}

(async () => {
  const api = global.HadeethAPI;
  // Bukhari #2 is known to carry 10 targets, including a rematch edge.
  const links = await api.getMatanLinks('bukhari', '2');
  console.log('bukhari 2 ->', links.length, 'targets');
  assert(links.length === 10, 'bukhari 2 has 10 targets');
  assert(links.every(l => l.book && l.number), 'every target has book and number');
  assert(links.every(l => ['confirmed', 'probable', 'review'].includes(l.confidence)),
    'every target carries a real confidence level');
  assert(links.some(l => l.book === 'ahmad' && l.number === '25002'), 'known target ahmad 25002 present');

  // A row with no targets must return [], not throw.
  const empty = await api.getMatanLinks('bukhari', '1');
  assert(Array.isArray(empty) && empty.length === 0, 'bukhari 1 (empty row) returns []');

  // A number the book does not have must return [].
  const missing = await api.getMatanLinks('bukhari', '999999');
  assert(Array.isArray(missing) && missing.length === 0, 'missing number returns []');

  // A book with no links file must degrade to [].
  const noBook = await api.getMatanLinks('not_a_book', '1');
  assert(Array.isArray(noBook) && noBook.length === 0, 'unknown book returns []');

  // Every confidence level must be reachable somewhere in Bukhari.
  const seen = new Set();
  for (const n of ['2', '3', '5', '10', '100', '500']) {
    for (const l of await api.getMatanLinks('bukhari', n)) seen.add(l.confidence);
  }
  console.log('levels seen in sample:', [...seen].join(', '));
})();
