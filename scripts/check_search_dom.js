/**
 * Headless DOM check for the hadeeth.id search changes, driven over CDP.
 *
 * Loads index.html from a local server in real Chrome, runs searches through
 * the page's own UI path, and asserts on the rendered DOM:
 *   - Keyword is the default mode
 *   - gibberish in keyword mode renders 0 results and the Semantik button
 *   - a real query renders highlight <mark> elements and "of N matches"
 *   - a narrator query renders entity cards above the hadith list
 *
 * Usage: node scripts/check_search_dom.js [baseUrl]
 */
const CDP_PORT = 9333;
const BASE = process.argv[2] || 'http://127.0.0.1:8898';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function cdpTargets() {
  const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
  return res.json();
}

async function main() {
  // Chrome is started by the caller; attach to the first page target.
  let target = null;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await cdpTargets();
      target = list.find(t => t.type === 'page');
      if (target) break;
    } catch (e) { /* not up yet */ }
    await sleep(250);
  }
  if (!target) throw new Error('no CDP page target');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pending = new Map();
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });

  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' :: ' + JSON.stringify(r.exceptionDetails.exception?.description || ''));
    return r.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: `${BASE}/index.html` });
  await sleep(2500);

  const results = [];
  const check = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`);
  };

  // 1. Default mode is Keyword.
  const defMode = await evaluate(`document.querySelector('input[name="search_type"]:checked')?.value`);
  check('default search mode is keyword', defMode === 'keyword', `got "${defMode}"`);

  // Helper that runs a search through the page's own controls.
  const runSearch = async (q) => {
    await evaluate(`(() => {
      const input = document.getElementById('search-input');
      input.value = ${JSON.stringify(q)};
      document.getElementById('search-btn').click();
      return true;
    })()`);
    // Wait for the spinner to be replaced by cards (or an empty state).
    for (let i = 0; i < 60; i++) {
      await sleep(250);
      const done = await evaluate(`(() => {
        const c = document.getElementById('search-results-container');
        if (!c) return false;
        const html = c.innerHTML || '';
        return !html.includes('progress_activity') && html.length > 40;
      })()`);
      if (done) break;
    }
  };

  // 2. Gibberish in keyword mode: 0 results, honest empty state, Semantik offer.
  await runSearch('zzzzqqqxxx');
  const gib = await evaluate(`(() => {
    const c = document.getElementById('search-results-container');
    const t = c.innerText || '';
    return {
      hasNoResults: t.includes('No results found'),
      offersSemantic: !!document.getElementById('search-try-semantic'),
      cards: c.querySelectorAll('a[href*="hadith.html"]').length,
    };
  })()`);
  check('gibberish keyword: 0 hadith cards', gib.cards === 0, `cards=${gib.cards}`);
  check('gibberish keyword: honest empty state', gib.hasNoResults, JSON.stringify(gib));
  check('gibberish keyword: offers Semantik button', gib.offersSemantic === true);

  // 3. Real query: highlights + true total + cards.
  await runSearch('niat');
  const real = await evaluate(`(() => {
    const c = document.getElementById('search-results-container');
    const t = c.innerText || '';
    return {
      cards: c.querySelectorAll('a[href*="hadith.html"]').length,
      marks: c.querySelectorAll('mark').length,
      saysOf: /of \\d+ matches/i.test(t),
      countLine: (t.match(/Found[^\\n]*/i) || [''])[0],
      badge: (t.match(/(Keyword|Semantic|Basic keyword)[^\\n]*/) || [''])[0],
    };
  })()`);
  check('niat: renders hadith cards', real.cards > 0, `cards=${real.cards}`);
  check('niat: renders highlight <mark>', real.marks > 0, `marks=${real.marks}`);
  check('niat: reports true total ("of N matches")', real.saysOf, real.countLine);
  check('niat: badge says Keyword', /Keyword/.test(real.badge) && !/Semantic/.test(real.badge), real.badge);

  // 4. Narrator query: entity cards above hadith results.
  await runSearch('Abu Hurairah');
  const narr = await evaluate(`(() => {
    const c = document.getElementById('search-results-container');
    const links = [...c.querySelectorAll('a[href*="profile-detail.html?id=rawi_"]')];
    return {
      cards: links.length,
      first: links[0] ? links[0].innerText.replace(/\\s+/g, ' ').slice(0, 80) : '',
      beforeHadith: links.length ? (links[0].compareDocumentPosition(c.querySelector('a[href*="hadith.html"]')) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 : false,
    };
  })()`);
  check('narrator query: entity cards render', narr.cards > 0, `${narr.cards} card(s) — ${narr.first}`);
  check('narrator query: cards precede hadith results', narr.beforeHadith === true);

  // 5. Semantic mode on the same gibberish still returns nothing.
  await evaluate(`document.querySelector('input[name="search_type"][value="semantic"]').checked = true`);
  await runSearch('zzzzqqqxxx');
  const semGib = await evaluate(`(() => {
    const c = document.getElementById('search-results-container');
    return { cards: c.querySelectorAll('a[href*="hadith.html"]').length };
  })()`);
  check('gibberish semantic: 0 hadith cards', semGib.cards === 0, `cards=${semGib.cards}`);

  const failed = results.filter(r => !r.ok).length;
  console.log(`\n${failed === 0 ? 'ALL PASS' : failed + ' FAILURE(S)'}`);
  ws.close();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(err => { console.error('ERROR:', err.message); process.exit(2); });
