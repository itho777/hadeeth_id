import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../models.dart';

/// Thin client over the hadeeth.id R2 bucket. The reader path is the same one
/// the web app uses: an NDJSON offset index plus one HTTP Range request per
/// contiguous run, because the bucket answers 206 with CORS open.
class R2Client {
  R2Client({http.Client? client}) : _client = client ?? http.Client();

  static const String baseUrl = 'https://cdn.hadeeth.id';
  static const String devFallback = 'https://pub-075ac3f4a31e4e85a876c26c815ae93d.r2.dev';

  final http.Client _client;
  final Map<String, List<Map<String, dynamic>>> _ndjsonCache = {};
  final Map<String, String> _textCache = {};
  final Map<String, int> _sizeCache = {};
  final Map<String, Map<String, dynamic>> _rowCache = {};
  final Map<String, (int, int)> _editionBounds = {};

  void clearCache() {
    _ndjsonCache.clear();
    _textCache.clear();
    _sizeCache.clear();
    _rowCache.clear();
    _editionBounds.clear();
  }

  Future<http.Response> _send(String url, {Map<String, String>? headers, Duration timeout = const Duration(seconds: 20)}) {
    return _client.get(Uri.parse(url), headers: headers).timeout(timeout);
  }

  Future<http.Response?> _get(String path, {Map<String, String>? headers, Duration timeout = const Duration(seconds: 20)}) async {
    for (final origin in [baseUrl, devFallback]) {
      try {
        final res = await _send('$origin/$path', headers: headers, timeout: timeout);
        if (res.statusCode == 200 || res.statusCode == 206) return res;
      } catch (_) {
        // try the mirror
      }
    }
    return null;
  }

  Future<String?> fetchText(String path, {Duration timeout = const Duration(seconds: 25)}) async {
    if (_textCache.containsKey(path)) return _textCache[path];
    final res = await _get(path, timeout: timeout);
    if (res == null) return null;
    final text = utf8.decode(res.bodyBytes, allowMalformed: true);
    _textCache[path] = text;
    return text;
  }

  Future<List<Map<String, dynamic>>> fetchNdjson(String path, {bool cache = true, Duration timeout = const Duration(seconds: 25)}) async {
    if (cache && _ndjsonCache.containsKey(path)) return _ndjsonCache[path]!;
    final text = await fetchText(path, timeout: timeout);
    if (text == null) return const [];
    final rows = parseNdjson(text).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
    if (cache) _ndjsonCache[path] = rows;
    return rows;
  }

  /// Byte range read. Returns the decoded slice; callers parse NDJSON rows.
  Future<String> fetchRange(String path, int start, int end, {Duration timeout = const Duration(seconds: 20)}) async {
    final res = await _get(path, headers: {'Range': 'bytes=$start-$end'}, timeout: timeout);
    if (res == null) throw Exception('Range request failed for $path');
    final bytes = res.bodyBytes;
    if (res.statusCode == 200) {
      final from = start.clamp(0, bytes.length);
      final to = (end + 1).clamp(from, bytes.length);
      return utf8.decode(bytes.sublist(from, to), allowMalformed: true);
    }
    return utf8.decode(bytes, allowMalformed: true);
  }

  /// Total size of an object, without downloading it.
  ///
  /// A 1-byte Range makes R2 answer `206` with `Content-Range: bytes 0-0/<total>`.
  /// Returns null when the server does not report a total (or the object is
  /// missing), which callers treat as "fall back to a whole read".
  Future<int?> fetchSize(String path, {Duration timeout = const Duration(seconds: 20)}) async {
    final key = 'size:$path';
    final cached = _sizeCache[key];
    if (cached != null) return cached;
    for (final origin in [baseUrl, devFallback]) {
      try {
        final res = await _send('$origin/$path', headers: const {'Range': 'bytes=0-0'}, timeout: timeout);
        if (res.statusCode != 206 && res.statusCode != 200) continue;
        final total = res.headers['content-range'] != null
            ? int.tryParse(res.headers['content-range']!.split('/').last)
            : res.contentLength;
        if (total != null && total > 0) {
          _sizeCache[key] = total;
          return total;
        }
      } catch (_) {
        // try the mirror
      }
    }
    return null;
  }

  /// Find one `{"n": ..., "s": ..., "e": ...}` row in a sorted NDJSON index
  /// without downloading the whole index.
  ///
  /// These indexes carry one row per hadith number in ascending order, so byte
  /// offset is nearly proportional to the number. That makes INTERPOLATION
  /// search the right tool: read the first and last window to learn the numeric
  /// range, estimate where the wanted number should sit, read one window there,
  /// refine. Two to four small Range reads replace a 262 KB download.
  ///
  /// If an index turns out to be gappy enough that interpolation misses, the
  /// search narrows and retries, then falls back to halving, so a strange file
  /// still resolves rather than returning null.
  ///
  /// Numbers are compared as integers: "7563" is greater than "779", and a
  /// lexical comparison would walk the search the wrong way.
  /// Row width of the fixed-width edition index at
  /// `editions_idx/{lang}-{book}.tsv`.
  /// Layout: key(6) start(8) end(8) newline = 23 bytes, no tabs, no JSON.
  static const int editionIndexRowWidth = 23;

  /// Direct-read a row from a fixed-width edition index.
  ///
  /// Every row is exactly 23 bytes and the keys are strictly increasing, so row
  /// `k` sits at byte `k * 23` — no search, no probing. One Range read of 23
  /// bytes answers any lookup, against ~260 KB for downloading the JSON index.
  ///
  /// `number` is the fawaz hadith number; it may carry a fraction (1132.2), so
  /// the stored key is round(number * 10).
  ///
  /// Returns a map with `n`, `s` and `e`, or null when the number is absent.
  Future<Map<String, dynamic>?> fetchEditionRow(String language, String bookId, String number) async {
    final key = 'ed:$language|$bookId|$number';
    final cached = _rowCache[key];
    if (cached != null) return cached.isEmpty ? null : cached;

    final wanted = ((double.tryParse(number) ?? double.nan) * 10).round();
    if (wanted.isNaN) return null;

    final path = 'editions_idx/$language-${bookId}_index.tsv';
    // The table is sorted and fixed width: binary search the 6-byte keys is not
    // needed, because we can interpolate the row index from the key range.
    final total = await fetchSize(path);
    if (total == null || total < editionIndexRowWidth) {
      _rowCache[key] = const {};
      return null;
    }
    final rowCount = total ~/ editionIndexRowWidth;

    // Read the first and last key once per file; cached, so it costs nothing
    // after the first lookup on the same book+language.
    final boundsKey = 'edb:$language|$bookId';
    var bounds = _editionBounds[boundsKey];
    if (bounds == null) {
      final headText = await fetchRange(path, 0, editionIndexRowWidth - 1).catchError((_) => '');
      final tailStart = (rowCount - 1) * editionIndexRowWidth;
      final tailText = await fetchRange(path, tailStart, tailStart + editionIndexRowWidth - 1)
          .catchError((_) => '');
      final headKey = int.tryParse(headText.substring(0, 6));
      final tailKey = int.tryParse(tailText.substring(0, 6));
      if (headKey == null || tailKey == null || tailKey <= headKey) {
        _rowCache[key] = const {};
        return null;
      }
      bounds = (headKey, tailKey);
      _editionBounds[boundsKey] = bounds;
    }
    final minKey = bounds.$1;
    final maxKey = bounds.$2;
    if (wanted < minKey || wanted > maxKey) {
      _rowCache[key] = const {};
      return null;
    }

    // Interpolate the row index, then walk to the exact key. The table is not
    // perfectly uniform, so a few steps are normal; the walk is bounded by the
    // number of rows and each step is one 23-byte read.
    var low = 0;
    var high = rowCount - 1;
    var guess = (((wanted - minKey) / (maxKey - minKey)) * (rowCount - 1)).round();
    guess = guess.clamp(0, rowCount - 1);

    Future<int?> keyAt(int index) async {
      final at = index * editionIndexRowWidth;
      final text = await fetchRange(path, at, at + editionIndexRowWidth - 1).catchError((_) => '');
      if (text.length < 6) return null;
      return int.tryParse(text.substring(0, 6));
    }

    Future<Map<String, dynamic>?> rowAt(int index) async {
      final at = index * editionIndexRowWidth;
      final text = await fetchRange(path, at, at + editionIndexRowWidth - 1).catchError((_) => '');
      if (text.length < editionIndexRowWidth - 1) return null;
      final start = int.tryParse(text.substring(6, 14));
      final end = int.tryParse(text.substring(14, 22));
      if (start == null || end == null || end < start) return null;
      final k = int.tryParse(text.substring(0, 6));
      if (k == null) return null;
      // Report the number in the same form the caller used.
      return <String, dynamic>{'n': number, 's': start, 'e': end, 'k': k};
    }

    var here = guess;
    var hereKey = await keyAt(here);
    var steps = 0;
    // Interpolation lands close; a short walk finishes. Fall back to bisection
    // so a lumpy table still resolves.
    //
    // The cap must exceed log2(rowCount) or bisection can exhaust it before
    // landing: Bukhari's Arabic index is 7,580 rows (a 13-step worst case) and
    // key 19170 sits at index 1924 while the first probe lands at 1920 with a
    // 1921..7579 bracket, so a 12-step cap returned null and silently hid the
    // edition. Each step is one 23-byte read, so a generous cap is cheap.
    while (hereKey != null && hereKey != wanted && steps < 40) {
      steps++;
      if (hereKey < wanted) {
        low = here + 1;
        if (low > high) return null;
        final next = high;
        final nextKey = await keyAt(next);
        if (nextKey == null) return null;
        if (nextKey < wanted) return null;
        here = ((low + high) ~/ 2).clamp(low, high);
      } else {
        high = here - 1;
        if (high < low) return null;
        here = ((low + high) ~/ 2).clamp(low, high);
      }
      hereKey = await keyAt(here);
    }
    if (hereKey != wanted) {
      _rowCache[key] = const {};
      return null;
    }
    final row = await rowAt(here);
    _rowCache[key] = row ?? const {};
    return row;
  }

  Future<Map<String, dynamic>?> searchText(String path) async {
    final text = await fetchText(path);
    if (text == null) return null;
    try {
      final decoded = jsonDecode(text);
      return decoded is Map<String, dynamic> ? decoded : null;
    } catch (_) {
      return null;
    }
  }
}
