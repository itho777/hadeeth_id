import 'dart:convert';

import 'package:http/http.dart' as http;

import '../models.dart';
import 'hadeeth_repository.dart';

/// Search tiers.
///
/// 1. `semantic` — `POST https://hadeeth.id/api/search`, the Cloudflare AI +
///    pgvector endpoint behind the web search box. Answers with ids plus a
///    similarity score, so hits are hydrated from the CDN afterwards.
/// 2. `keyword` — the Meilisearch index behind the web edition's keyword tier.
///    The router worker answers `Access-Control-Allow-Origin: *`, so the web
///    build reaches it from /app/ too. The key is the same public search-only
///    key the web edition ships in `js/api.js`; it grants search and nothing
///    else. A build-time override still wins:
///
///      flutter build web --dart-define=MEILI_KEY=<key>
///
/// 3. `offline` — local scan over downloaded collections, no network, no key.
class SearchService {
  SearchService({http.Client? client, String? meiliKey})
      : _client = client ?? http.Client(),
        _meiliKey = meiliKey ??
            const String.fromEnvironment(
              'MEILI_KEY',
              defaultValue: _publicSearchKey,
            );

  /// Search-only key published in the web edition's own `js/api.js`.
  static const _publicSearchKey =
      '5097f0a23f1728b653e9f31a8cefba073f47ab04e47fd3ed75348a46c8182a4e';

  final http.Client _client;
  final String _meiliKey;

  static const _semanticUrl = 'https://hadeeth.id/api/search';
  static const _meiliUrl = 'https://meili-handoff-router.irianto-suryoputro.workers.dev/indexes/hadiths/search';

  bool get _canMeili => _meiliKey.isNotEmpty;

  Future<List<SearchHit>> semantic(String query, {String bookFilter = 'all', int limit = 20}) async {
    final body = jsonEncode({'q': query, 'book': bookFilter, 'limit': limit.clamp(1, 20)});
    final res = await _client
        .post(Uri.parse(_semanticUrl), headers: const {'Content-Type': 'application/json'}, body: body)
        .timeout(const Duration(seconds: 25));
    if (res.statusCode != 200) throw Exception('Search HTTP ${res.statusCode}');
    final data = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
    final results = (data['results'] as List?) ?? const [];
    if (results.isEmpty) {
      final err = data['aiError'] ?? data['rpcError'];
      if (err != null) throw Exception(err.toString());
      return const [];
    }
    // The endpoint answers with ids plus a similarity score; matn and grade are
    // resolved later from the CDN by the search page.
    return results.whereType<Map>().map((r) {
      final j = r.cast<String, dynamic>();
      final bookId = _str(j['book_id']);
      return SearchHit(
        id: _str(j['id']),
        bookId: bookId,
        bookName: _str(j['book_title_en']).isNotEmpty ? _str(j['book_title_en']) : bookId.toUpperCase(),
        number: _str(j['hadith_number']),
        arabic: _str(j['text_ar']),
        translation: _str(j['text_id']).isNotEmpty ? _str(j['text_id']) : _str(j['text_en']),
        english: _str(j['text_en']),
        grade: _str(j['grade']),
        source: 'semantic',
      );
    }).toList();
  }

  /// Meilisearch keyword tier. Documents come back whole, so no hydration step.
  ///
  /// Returns the page plus `estimatedTotalHits` from the response, because a
  /// capped page of 20 rows is not "20 results" — the reader is owed the real
  /// total and a way to reach the next page.
  Future<MeiliPage> meiliPage(String query, {String bookFilter = 'all', int limit = 20, int offset = 0}) async {
    if (!_canMeili) throw StateError('meili key not configured');
    Future<Map<String, dynamic>> page(String strategy) async {
      final payload = <String, dynamic>{
        'q': query,
        'limit': limit.clamp(1, 50),
        // The web edition sends `all` first: Meili's default `last` strategy
        // splits the Arabic definite article `ال` and matches almost every
        // hadith as soon as that token hits (78k hits for "Abu Hurairah").
        'matchingStrategy': strategy,
        if (offset > 0) 'offset': offset,
      };
      if (bookFilter != 'all') payload['filter'] = 'collection = "$bookFilter"';
      final res = await _client
          .post(
            Uri.parse(_meiliUrl),
            headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $_meiliKey'},
            body: jsonEncode(payload),
          )
          .timeout(const Duration(seconds: 20));
      if (res.statusCode != 200) throw Exception('Keyword HTTP ${res.statusCode}');
      return jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
    }

    var data = await page('all');
    final firstHits = (data['hits'] as List?) ?? const [];
    // `all` is precise but unforgiving on a long query; `frequency` drops the
    // fewest words instead of falling back to `last`, which matches everything.
    if (firstHits.isEmpty && query.trim().split(RegExp(r'\s+')).length > 1) {
      data = await page('frequency');
    }
    final hits = (data['hits'] as List?) ?? const [];
    final total = data['estimatedTotalHits'] is num
        ? (data['estimatedTotalHits'] as num).toInt()
        : (data['totalHits'] is num ? (data['totalHits'] as num).toInt() : hits.length);
    return MeiliPage(
      hits: hits.whereType<Map>().map((r) {
        final j = r.cast<String, dynamic>();
        final bookId = _str(j['collection']).isNotEmpty ? _str(j['collection']) : _str(j['source']);
        final en = _str(j['book_title_en']);
        final id = _str(j['book_title_id']);
        return SearchHit(
          id: _str(j['id']),
          bookId: bookId,
          bookName: en.isNotEmpty ? en : (id.isNotEmpty ? id : bookId.toUpperCase()),
          number: _str(j['hadith_number']),
          arabic: _str(j['text_ar']),
          translation: _str(j['text_id']).isNotEmpty ? _str(j['text_id']) : _str(j['text_en']),
          english: _str(j['text_en']),
          grade: _str(j['grade']),
          source: 'keyword',
        );
      }).toList(),
      total: total,
    );
  }

  /// Meilisearch keyword tier, page only. Kept for callers that do not paginate.
  Future<List<SearchHit>> meili(String query, {String bookFilter = 'all', int limit = 20}) async {
    return (await meiliPage(query, bookFilter: bookFilter, limit: limit)).hits;
  }

  /// Exact substring search across downloaded collections only.
  Future<List<SearchHit>> keyword(HadeethRepository repo, String query, {String bookFilter = 'all', int limit = 30}) async {
    final q = query.trim().toLowerCase();
    if (q.length < 3) return const [];
    final out = <SearchHit>[];
    final ids = bookFilter == 'all' ? repo.downloaded.toList() : [if (repo.downloaded.contains(bookFilter)) bookFilter];
    for (final bookId in ids) {
      final book = await repo.book(bookId);
      final rows = await repo.allHadiths(bookId);
      for (final h in rows) {
        final haystack = '${h.textAr} ${h.textId} ${h.textEn} ${h.number}'.toLowerCase();
        if (!haystack.contains(q)) continue;
        out.add(SearchHit(
          id: h.id,
          bookId: h.bookId,
          bookName: book?.titleEn ?? bookId,
          number: h.number,
          arabic: h.textAr,
          translation: h.translationEnOrId,
          english: h.textEn,
          grade: h.grade,
          source: 'offline',
        ));
        if (out.length >= limit) return out;
      }
    }
    return out;
  }

  Future<SearchResultSet> search({
    required String query,
    required HadeethRepository repo,
    String bookFilter = 'all',
    int limit = 20,
    String method = 'keyword',
    int offset = 0,
  }) async {
    // Keyword is the default tier (matching the web edition). A keyword query
    // that finds no lexical match is an empty result, never a silent re-rank
    // as semantic: the page offers semantic as an explicit action instead.
    if (method == 'offline') {
      final hits = await keyword(repo, query, bookFilter: bookFilter, limit: limit);
      return SearchResultSet(hits: hits, method: 'offline', engine: 'Offline', fellBack: false);
    }

    if (method == 'keyword') {
      if (_canMeili) {
        try {
          final page = await meiliPage(query, bookFilter: bookFilter, limit: limit, offset: offset);
          return SearchResultSet(
            hits: page.hits,
            method: 'keyword',
            engine: 'Meilisearch',
            fellBack: false,
            notice: page.hits.isEmpty ? 'no lexical candidates' : '',
            total: page.total,
            offset: offset,
          );
        } catch (_) {/* fall through to the offline scan below */}
      }
      if (repo.downloaded.isNotEmpty) {
        final hits = await keyword(repo, query, bookFilter: bookFilter, limit: limit);
        return SearchResultSet(hits: hits, method: 'offline', engine: 'Offline', fellBack: false);
      }
      return SearchResultSet(
        hits: const [],
        method: 'keyword',
        engine: _canMeili ? 'Meilisearch' : 'Offline',
        fellBack: false,
        notice: _canMeili ? 'no lexical candidates' : 'no keyword index configured',
      );
    }

    try {
      final hits = await semantic(query, bookFilter: bookFilter, limit: limit);
      return SearchResultSet(hits: hits, method: 'semantic', engine: 'Cloudflare AI', fellBack: false);
    } catch (e) {
      if (_canMeili) {
        try {
          final hits = await meili(query, bookFilter: bookFilter, limit: limit);
          return SearchResultSet(hits: hits, method: 'keyword', engine: 'Meilisearch', fellBack: true);
        } catch (_) {/* report the first failure */}
      }
      if (repo.downloaded.isNotEmpty) {
        try {
          final hits = await keyword(repo, query, bookFilter: bookFilter, limit: limit);
          return SearchResultSet(hits: hits, method: 'offline', engine: 'Offline', fellBack: true);
        } catch (_) {/* report the first failure */}
      }
      return SearchResultSet(hits: const [], method: 'error', engine: e.toString(), fellBack: false);
    }
  }

  String _str(dynamic v) => v == null ? '' : v.toString();
}
