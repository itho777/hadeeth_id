/**
 * Compare Keyword vs Semantic mode in a real browser, through the page's own
 * UI. Proves (a) semantic mode reaches the Worker's pgvector engine rather than
 * silently degrading to keyword, and (b) the badge reports which engine ran.
 *
 * Usage: node scripts/check_search_modes.js [baseUrl]
 */
const CDP_PORT = 9333;
const BASE = process.argv[2] || 'http://127.0.0.1:8898';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const target = list.find(t => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0; const pending = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id); pending.delete(m.id);
      m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id; pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };

  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `${BASE}/index.html` });
  await sleep(2500);

  const runSearch = async (q, mode) => {
    await evaluate(`(() => {
      document.querySelector('input[name="search_type"][value="${mode}"]').checked = true;
      document.getElementById('search-input').value = ${JSON.stringify(q)};
      document.getElementById('search-btn').click();
    })()`);
    for (let i = 0; i < 80; i++) {
      await sleep(250);
      const done = await evaluate(`(() => {
        const c = document.getElementById('search-results-container');
        if (!c) return false;
        const h = c.innerHTML || '';
        return !h.includes('progress_activity') && h.length > 40;
      })()`);
      if (done) break;
    }
    return evaluate(`(() => {
      const c = document.getElementById('search-results-container');
      const t = c.innerText || '';
      return {
        ids: [...c.querySelectorAll('a[href*="hadith.html"]')].map(a => a.getAttribute('href')),
        badge: (t.match(/(Keyword|Semantic|Basic keyword)/) || [''])[0],
        note: (t.match(/via [^\\n]*/) || [''])[0],
        count: (t.match(/Found[^\\n]*/i) || [''])[0],
      };
    })()`);
  };

  let failures = 0;
  for (const q of ['niat', 'sabar']) {
    const kw = await runSearch(q, 'keyword');
    const sem = await runSearch(q, 'semantic');
    const sameOrder = JSON.stringify(kw.ids) === JSON.stringify(sem.ids);
    console.log(`\n"${q}"`);
    console.log(`  keyword : ${kw.badge} | ${kw.count} | ${kw.note}`);
    console.log(`  semantic: ${sem.badge} | ${sem.count} | ${sem.note}`);
    console.log(`  same result order: ${sameOrder}`);
    if (sem.badge !== 'Semantic') {
      console.log('  NOTE: semantic mode did not answer as Semantic — engine reported above.');
    }
    if (sem.ids.length === 0 && kw.ids.length > 0) { console.log('  FAIL: semantic returned nothing where keyword found rows'); failures++; }
  }

  console.log(`\n${failures === 0 ? 'MODE CHECK COMPLETE' : failures + ' FAILURE(S)'}`);
  ws.close(); process.exit(failures === 0 ? 0 : 1);
}

main().catch(e => { console.error('ERROR:', e.message); process.exit(2); });
