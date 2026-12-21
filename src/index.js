// Cloudflare Worker & Static Assets Entry Point
//
// The Worker serves the site shell only. The corpus (api, editions, links,
// commentaries, search indexes, syarah pages) lives in the R2 bucket behind
// cdn.hadeeth.id and is read from there by the client, so a request for one of
// those paths on this origin must not 404: it is answered with a redirect to
// the copy that actually exists.
//
// The redirect is path-for-path: R2 keys mirror the site's prefixes, so
// /api/bukhari.ndjson on this origin maps to cdn.hadeeth.id/api/bukhari.ndjson.
// A prefix not listed here is served from the local assets as before.

// Top-level path segments that are R2-served. Kept in step with
// .assetsignore, which stops the same trees from being staged as assets.
const R2_PREFIXES = new Set([
  'api',            // corpus rows and their byte-range indexes
  'editions',       // per-language translation editions
  'commentaries',   // matched commentary files
  'syarah',         // commentary passages and pages
  'links',          // numbering crosswalks and the matn link maps
  'chapters',       // chapter metadata
  'lidwa-chapters',
  'search',         // keyword and semantic indexes
  'sources',        // upstream source files
  'rawis',          // narrator profiles
  'map',
  'meta',
]);

const R2_ORIGIN = 'https://cdn.hadeeth.id';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const first = url.pathname.split('/')[1] || '';
    if (R2_PREFIXES.has(first)) {
      // 302, not 301: the corpus prefix set can change with a deploy, and a
      // permanent redirect would be cached in browsers long after it is wrong.
      // Query string is preserved so versioned asset reads keep working.
      return Response.redirect(R2_ORIGIN + url.pathname + url.search, 302);
    }
    let res;
    try {
      res = await env.ASSETS.fetch(request);
    } catch (e) {
      res = null;
    }
    // A missing asset can throw or come back as a bare 500 from the assets
    // binding; a reader (or a crawler) deserves the honest 404 instead.
    if (!res || res.status >= 500) {
      return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    return res;
  }
};
